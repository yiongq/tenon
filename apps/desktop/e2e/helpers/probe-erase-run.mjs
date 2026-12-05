// Probe P2, the Node-mode half (docs/features/session-basics, evidence P2): does a deleted session's
// text survive in `sessions.db`, `-wal` or `-shm`, when the REAL store (`createSqliteTapeStore`, its own
// `append`, `writeSessionMeta`, `deleteSession`) runs on the SQLite that Electron loads?
//
// It is bundled by `probe-bundle.ts` (the store and the kernel come from source; `better-sqlite3` is
// replaced by a stand-in that keeps every connection the store opens, so that this script can read
// `PRAGMA secure_delete` on the store's OWN connection) and run by the spec twice-over: by the Electron
// binary as plain Node (`ELECTRON_RUN_AS_NODE=1`) and by the runner's Node, for comparison. It prints
// one JSON line on stdout and nothing else there.
//
// Arms, as in the 2026-12-04 probe: `shipped` writes as the store opens (secure_delete on from the
// open); `control` turns it off while writing and on for the delete only (what the first plan was), which
// is what proves that the layouts here can leave old copies behind. A layout is a target session with
// plain, big, edited (two revisions) and retracted messages and three titles, written among the writes of
// three other sessions, then deleted; the three files are scanned for every sentinel while the store is
// open and again once it is closed.
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  createEntryWriter,
  messageRetractedKey,
  messageRevisionKey,
  profileSetKey,
  sessionStartKey,
} from '@tenon-app/kernel'
import Database, { connections } from 'better-sqlite3'
import { SESSIONS_DB_FILE, createSqliteTapeStore } from '../../src/main/tape/sqlite-store.ts'

const args = JSON.parse(process.argv[2] ?? '{}')
const LAYOUTS = Number(args.layouts ?? 40)
const NOW = 1_700_000_000_000
const started = performance.now()

// ---------------------------------------------------------------------------------------------------
// Small tools
// ---------------------------------------------------------------------------------------------------

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let counter = 0x1000
const uuid = () => `00000000-0000-4000-8000-${(counter += 1).toString(16).padStart(12, '0')}`

/** `head` followed by filler up to `size` characters. */
const body = (head, size) =>
  `${head} ${'lorem ipsum dolor '.repeat(Math.ceil(size / 18))}`.slice(0, size)

function startFact(sessionId, incarnationId, at) {
  return createEntryWriter('session')('session/start', {
    sourceType: 'session',
    sourceId: sessionId,
    sourceSeq: 0,
    provenanceKey: sessionStartKey(incarnationId),
    payload: { incarnationId },
    createdAt: at,
  })
}

function profileFact(sessionId, incarnationId, at) {
  return createEntryWriter('session')('session/profile_set', {
    sourceType: 'session',
    sourceId: sessionId,
    provenanceKey: profileSetKey(incarnationId),
    payload: { profile: 'cowork' },
    createdAt: at,
  })
}

function messageFact(role, messageId, revision, text, at) {
  return createEntryWriter('message')(role === 'user' ? 'message/user' : 'message/assistant', {
    sourceType: 'message',
    sourceId: messageId,
    sourceSeq: revision,
    provenanceKey: messageRevisionKey(messageId, revision),
    payload: {
      messageId,
      revision,
      role,
      content: [{ type: 'text', text }],
      status: 'complete',
      ...(role === 'assistant' ? { runId: '00000000-0000-4000-8000-00000000ff00' } : {}),
    },
    createdAt: at,
  })
}

function retractFact(messageId, at) {
  return createEntryWriter('message')('message/retracted', {
    sourceType: 'message',
    sourceId: messageId,
    provenanceKey: messageRetractedKey(messageId),
    payload: { messageId, reason: 'user-deleted' },
    createdAt: at,
  })
}

/** A store on a fresh directory, and the store's own read-write connection. */
function openFresh() {
  const dir = mkdtempSync(join(tmpdir(), 'tenon-probe-p2-'))
  return openAt(dir, 'probe-tenant')
}

function openAt(dir, tenantId) {
  const before = connections.length
  const logs = []
  const store = createSqliteTapeStore({
    identity: { userId: 'probe-user', tenantId, profileDir: dir },
    now: () => NOW,
    log: (line) => logs.push(line),
  })
  const own = connections.slice(before).filter((entry) => !entry.readonly)
  if (own.length !== 1) throw new Error(`the store opened ${own.length} read-write connections`)
  return { dir, file: join(dir, SESSIONS_DB_FILE), store, conn: own[0].db, logs }
}

/** Which of `tokens` are found, whole, in each of the three files, and how big each file is. */
function scan(file, tokens) {
  const found = { db: [], wal: [], shm: [] }
  const bytes = { db: null, wal: null, shm: null }
  for (const [name, path] of [
    ['db', file],
    ['wal', `${file}-wal`],
    ['shm', `${file}-shm`],
  ]) {
    if (!existsSync(path)) continue
    const content = readFileSync(path)
    bytes[name] = content.length
    for (const token of tokens) if (content.includes(token)) found[name].push(token)
  }
  return { found, bytes }
}

const count = (found) => found.db.length + found.wal.length + found.shm.length

// ---------------------------------------------------------------------------------------------------
// One layout
// ---------------------------------------------------------------------------------------------------

async function layout(seed, secureWhileWriting) {
  const r = rng(seed)
  const run = openFresh()
  const kinds = new Map()
  let serial = 0
  const token = (kind) => {
    serial += 1
    const text = `SENTINEL-${kind}-${seed}-${serial}-${Math.floor(r() * 0xffffffff).toString(16)}`
    kinds.set(text, kind)
    return text
  }
  if (!secureWhileWriting) run.conn.pragma('secure_delete = OFF')

  let at = 1000
  const tick = () => (at += 1)
  const make = () => ({ sessionId: uuid(), inc: uuid() })
  const target = make()
  const others = [make(), make(), make()]
  const append = (session, entries) =>
    run.store.append({ sessionId: session.sessionId, incarnationId: session.inc, entries })
  for (const session of [target, ...others]) {
    // oxlint-disable-next-line no-await-in-loop -- one write after another, as the app does
    await append(session, [
      startFact(session.sessionId, session.inc, tick()),
      profileFact(session.sessionId, session.inc, tick()),
    ])
  }
  const noise = async (most) => {
    for (let n = Math.floor(r() * (most + 1)); n > 0; n -= 1) {
      const session = others[Math.floor(r() * others.length)]
      // oxlint-disable-next-line no-await-in-loop -- one write after another
      await append(session, [messageFact('user', uuid(), 0, body(`bystander ${at}`, 300), tick())])
    }
  }
  const mine = (role, id, revision, text) =>
    append(target, [messageFact(role, id, revision, text, tick())])

  const plain = 5 + Math.floor(r() * 36)
  const bigs = 1 + Math.floor(r() * 3)
  const edited = Math.floor(r() * 16)
  const gone = Math.floor(r() * 16)
  for (let i = 0; i < plain; i += 1) {
    // oxlint-disable-next-line no-await-in-loop -- the target's writes are spread among the others'
    await mine(i % 2 === 0 ? 'user' : 'assistant', uuid(), 0, body(token('plain'), 600))
    // oxlint-disable-next-line no-await-in-loop
    await noise(3)
  }
  for (let i = 0; i < bigs; i += 1) {
    const head = token('big')
    const lines = Array.from({ length: 64 }, (_, k) => `line ${k} of ${head} and some more words`)
    // oxlint-disable-next-line no-await-in-loop
    await mine('user', uuid(), 0, `${head}\n${lines.join('\n')}`)
    // oxlint-disable-next-line no-await-in-loop
    await noise(3)
  }
  const editedIds = []
  for (let i = 0; i < edited; i += 1) {
    const id = uuid()
    editedIds.push(id)
    // oxlint-disable-next-line no-await-in-loop
    await mine('user', id, 0, body(token('editOld'), 600))
    // oxlint-disable-next-line no-await-in-loop
    await noise(3)
  }
  const goneIds = []
  for (let i = 0; i < gone; i += 1) {
    const id = uuid()
    goneIds.push(id)
    // oxlint-disable-next-line no-await-in-loop
    await mine('user', id, 0, body(token('retracted'), 600))
    // oxlint-disable-next-line no-await-in-loop
    await noise(3)
  }
  for (const id of editedIds) {
    // oxlint-disable-next-line no-await-in-loop -- the new revision, written after the old one
    await mine('user', id, 1, body(token('editNew'), 600))
    // oxlint-disable-next-line no-await-in-loop
    await noise(2)
  }
  for (const id of goneIds) {
    // oxlint-disable-next-line no-await-in-loop
    await append(target, [retractFact(id, tick())])
    // oxlint-disable-next-line no-await-in-loop
    await noise(2)
  }
  for (let k = 0; k < 3; k += 1) {
    // oxlint-disable-next-line no-await-in-loop -- the same row, rewritten in place three times
    await run.store.writeSessionMeta(target.sessionId, { title: token('title') }, tick())
    // oxlint-disable-next-line no-await-in-loop
    await noise(2)
  }
  await noise(20)

  const tokens = [...kinds.keys()]
  const before = scan(run.file, tokens)
  if (!secureWhileWriting) run.conn.pragma('secure_delete = ON')
  const readback = run.conn.pragma('secure_delete', { simple: true })
  await run.store.deleteSession(target.sessionId)
  const open = scan(run.file, tokens)
  const stillThere = (await run.store.listMessages({ sessionId: others[0].sessionId, limit: 1000 }))
    .length
  await run.store.close()
  const closed = scan(run.file, tokens)
  rmSync(run.dir, { recursive: true, force: true })

  const byKind = {}
  for (const left of [...open.found.db, ...open.found.wal, ...open.found.shm]) {
    const kind = kinds.get(left)
    byKind[kind] = (byKind[kind] ?? 0) + 1
  }
  return {
    tokens: tokens.length,
    foundBeforeDelete: count(before.found),
    readback,
    open: {
      remnants: count(open.found),
      files: open.bytes,
      byKind,
      inFile: { db: open.found.db.length, wal: open.found.wal.length, shm: open.found.shm.length },
    },
    closed: { remnants: count(closed.found) },
    othersIntact: stillThere > 0,
    logs: run.logs.length,
  }
}

async function arm(secureWhileWriting) {
  const rows = []
  for (let i = 0; i < LAYOUTS; i += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one layout after another
    rows.push(await layout(1000 + i, secureWhileWriting))
  }
  const byKind = {}
  for (const row of rows)
    for (const [kind, n] of Object.entries(row.open.byKind)) byKind[kind] = (byKind[kind] ?? 0) + n
  return {
    layouts: rows.length,
    tokens: rows.reduce((sum, row) => sum + row.tokens, 0),
    sentinelsFoundBeforeDelete: rows.reduce((sum, row) => sum + row.foundBeforeDelete, 0),
    readbackBeforeDelete: [...new Set(rows.map((row) => row.readback))],
    layoutsWithRemnantsStoreOpen: rows.filter((row) => row.open.remnants > 0).length,
    layoutsWithRemnantsStoreClosed: rows.filter((row) => row.closed.remnants > 0).length,
    remnantsStoreOpen: rows.reduce((sum, row) => sum + row.open.remnants, 0),
    remnantsByKind: byKind,
    remnantsInDb: rows.reduce((sum, row) => sum + row.open.inFile.db, 0),
    remnantsInWal: rows.reduce((sum, row) => sum + row.open.inFile.wal, 0),
    remnantsInShm: rows.reduce((sum, row) => sum + row.open.inFile.shm, 0),
    layoutsWithWalBytesAfterDelete: rows.filter((row) => (row.open.files.wal ?? 0) > 0).length,
    largestWalAfterDelete: Math.max(...rows.map((row) => row.open.files.wal ?? 0)),
    layoutsWithLoggedCheckpointProblem: rows.filter((row) => row.logs > 0).length,
    layoutsWhereOthersWereLost: rows.filter((row) => !row.othersIntact).length,
  }
}

// ---------------------------------------------------------------------------------------------------
// A checkpoint a reader blocks; a database from before migration 3
// ---------------------------------------------------------------------------------------------------

async function blockedCheckpoint() {
  const run = openFresh()
  const make = () => ({ sessionId: uuid(), inc: uuid() })
  const target = make()
  const spare = make()
  const secrets = []
  let at = 5000
  for (const session of [target, spare]) {
    const text = `SENTINEL-blocked-${session.sessionId}`
    secrets.push(text)
    // oxlint-disable-next-line no-await-in-loop
    await run.store.append({
      sessionId: session.sessionId,
      incarnationId: session.inc,
      entries: [
        startFact(session.sessionId, session.inc, (at += 1)),
        profileFact(session.sessionId, session.inc, (at += 1)),
        messageFact('user', uuid(), 0, body(text, 400), (at += 1)),
      ],
    })
  }
  const reader = new Database(run.file)
  reader.exec('BEGIN')
  reader.prepare('SELECT count(*) FROM tape_entry').get()
  const logged = run.logs.length
  const t0 = performance.now()
  await run.store.deleteSession(target.sessionId)
  const deleteMs = performance.now() - t0
  const whileBlocked = {
    deleteMs: Math.round(deleteMs),
    loggedLines: run.logs.length - logged,
    walBytes: existsSync(`${run.file}-wal`) ? statSync(`${run.file}-wal`).size : 0,
  }
  reader.exec('ROLLBACK')
  reader.close()
  await run.store.deleteSession(spare.sessionId)
  const after = scan(run.file, secrets)
  await run.store.close()
  const closed = scan(run.file, secrets)
  rmSync(run.dir, { recursive: true, force: true })
  return {
    ...whileBlocked,
    remnantsAfterNextDelete: count(after.found),
    remnantsAfterClose: count(closed.found),
  }
}

async function upgradeFromV2() {
  const fixtures = args.fixtures
  if (typeof fixtures !== 'string') return null
  const manifest = JSON.parse(readFileSync(join(fixtures, 'sessions-v2.json'), 'utf8'))
  const dir = mkdtempSync(join(tmpdir(), 'tenon-probe-p2-v2-'))
  const file = join(dir, SESSIONS_DB_FILE)
  copyFileSync(join(fixtures, 'sessions-v2.db'), file)
  const before = scan(file, manifest.sentinels)
  const run = openAt(dir, manifest.tenantId)
  const versions = run.conn.prepare('SELECT version FROM schema_version ORDER BY version').all()
  const sessions = (await run.store.listSessions({ limit: 100 })).length
  const open = scan(file, manifest.sentinels)
  await run.store.close()
  const closed = scan(file, manifest.sentinels)
  rmSync(dir, { recursive: true, force: true })
  return {
    sentinelsInTheOldFile: count(before.found),
    versionsAfterOpen: versions.map((row) => row.version),
    sessionsLeft: sessions,
    sessionsExpected: manifest.sessionsLeft,
    remnantsStoreOpen: count(open.found),
    remnantsStoreClosed: count(closed.found),
  }
}

// ---------------------------------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------------------------------

async function driverFacts() {
  const probe = openFresh()
  const sqlite = probe.conn.prepare('SELECT sqlite_version() AS version').get().version
  const options = probe.conn.pragma('compile_options').map((row) => row.compile_options)
  const fresh = probe.conn.pragma('secure_delete', { simple: true })
  await probe.store.close()
  rmSync(probe.dir, { recursive: true, force: true })
  let binding = null
  if (typeof args.driverLib === 'string') {
    const file = join(
      dirname(args.driverLib),
      '..',
      'prebuilds',
      `${process.platform}-${process.arch}.node`,
    )
    if (existsSync(file)) {
      const content = readFileSync(file)
      binding = {
        bytes: content.length,
        sha256: createHash('sha256').update(content).digest('hex'),
      }
    }
  }
  return {
    sqlite,
    secureDeleteOnAFreshStoreConnection: fresh,
    secureDeleteCompileOption: options.filter((name) => name.includes('SECURE_DELETE')),
    binding,
  }
}

const result = {
  probe: 'P2',
  route: 'node-process',
  runtime: {
    node: process.versions.node,
    electron: process.versions.electron ?? null,
    modules: process.versions.modules,
    napi: process.versions.napi,
    v8: process.versions.v8,
    platform: process.platform,
    arch: process.arch,
  },
  driver: await driverFacts(),
  control: await arm(false),
  shipped: await arm(true),
  blockedCheckpoint: await blockedCheckpoint(),
  upgradeFromV2: await upgradeFromV2(),
}
result.seconds = Number(((performance.now() - started) / 1000).toFixed(1))
process.stdout.write(`${JSON.stringify(result)}\n`)
