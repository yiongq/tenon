// Probe C, the data half (docs/features/session-basics, the render of the all-sessions page): writes a
// `sessions.db` of N root sessions for the profile the e2e specs run as (user `local`, tenant
// `personal`), the way `test/support/fixtures/make-session-list-db.mjs` writes its ten: the kernel's
// own session service over the desktop's real SQLite store, one scripted Run per turn, so every fact
// has the shape the app writes and nothing is invented for the probe. Nothing binary is committed: the
// spec bundles this file (`probe-bundle.ts`), runs it in a child process and copies what it wrote.
//
// Argument (JSON): { out: <empty directory>, roots: 5000 }. Output: one JSON line on stdout.
//
// What the sessions are: 1 to 3 turns each (by index), the newest session last, one minute apart; one
// in seven has a title of its own, one in eleven is unread, one in five hundred is pinned. None is
// archived, so all N are in the page's 「进行中」 tab.
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createMemoryHost } from '@tenon-app/kernel'
import {
  createCounterIds,
  createScriptedProvider,
  createTestLoopPorts,
  createTestSessionService,
  scriptedTurn,
} from '@tenon-app/kernel/testing'
import { SESSIONS_DB_FILE, createSqliteTapeStore } from '../../src/main/tape/sqlite-store.ts'

const args = JSON.parse(process.argv[2] ?? '{}')
const ROOTS = Number(args.roots ?? 5000)
const OUT = String(args.out)
const started = performance.now()

const USER = 'local'
const TENANT = 'personal'
const T0 = Date.UTC(2026, 10, 20, 8, 0, 0)
const MINUTE = 60_000
const MODEL = {
  id: 'claude-sonnet-5-5',
  providerId: 'anthropic',
  contextLimit: 200_000,
  maxOutputTokens: 1024,
  reasoning: false,
  supportsToolCalling: true,
  supportsStreamingToolCalls: true,
  supportsVision: false,
  supportsCacheControl: false,
  thinkingPreservationFormat: 'drop',
  usageNeedsOptIn: false,
}
const USAGE = {
  inputTokens: 7,
  outputTokens: 3,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 0,
  final: true,
}
const id = (n) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`

mkdirSync(OUT, { recursive: true })
const identity = { userId: USER, tenantId: TENANT, profileDir: OUT }
const host = createMemoryHost({
  identity: { ...identity, profileDir: '/tenon/probe' },
  now: T0,
})
const store = createSqliteTapeStore({ identity, now: () => T0 })
const provider = createScriptedProvider({ models: [MODEL] })
const loop = createTestLoopPorts({
  connector: { provider, model: MODEL, endpointOrigin: 'https://api.anthropic.com' },
})
const service = createTestSessionService(
  {
    host,
    tape: store,
    ids: createCounterIds({ start: 0x100000 }),
    inspectors: [],
    connector: loop.connector,
    protectedFiles: [],
  },
  { tools: {} },
)
service.bindLoop(loop)

let turns = 0
let titled = 0
let unread = 0
let pinned = 0
for (let i = 0; i < ROOTS; i += 1) {
  const sessionId = id(i + 1)
  // The clock of the session service only moves forward: bring it to the minute this session starts.
  const wanted = T0 + i * MINUTE
  if (host.clock.now() < wanted) host.advance(wanted - host.clock.now())
  const count = 1 + (i % 3)
  for (let k = 0; k < count; k += 1) {
    provider.script(scriptedTurn({ deltas: [`第 ${i} 号会话的第 ${k} 个回答。`], usage: USAGE }))
    // oxlint-disable-next-line no-await-in-loop -- one Run after another: the sessions are a history
    const sent = await service.send({
      sessionId,
      origin: null,
      text: `第 ${i} 号会话的第 ${k} 个问题：这一步要不要加开关？`,
    })
    if (sent.status !== 'started') throw new Error(`send answered ${JSON.stringify(sent)}`)
    // oxlint-disable-next-line no-await-in-loop -- one Run after another
    const ended = await loop.runEnded({ runId: sent.runId })
    if (ended.reason.code !== 'completed') throw new Error(`the Run ended ${ended.reason.code}`)
    host.advance(1000)
    turns += 1
  }
  const meta = {}
  if (i % 7 === 3) meta.title = `项目复盘 ${i}`
  if (i % 11 === 5) meta.unread = true
  if (i % 500 === 250) meta.pinnedAt = wanted + 1000
  if (Object.keys(meta).length > 0) {
    // oxlint-disable-next-line no-await-in-loop -- see above
    const written = await store.writeSessionMeta(sessionId, meta, wanted + 1000)
    if (written === null) throw new Error(`session ${i} has no head to mark`)
    if (meta.title !== undefined) titled += 1
    if (meta.unread === true) unread += 1
    if (meta.pinnedAt !== undefined) pinned += 1
  }
}
await store.close()

// Read back as the app reads it: a store of its own over the same file, every page of the list.
const second = createSqliteTapeStore({ identity, now: () => T0 })
const again = createTestSessionService(
  {
    host: createMemoryHost({
      identity: { ...identity, profileDir: '/tenon/probe' },
      now: T0 + ROOTS * 2 * MINUTE,
    }),
    tape: second,
    ids: createCounterIds({ start: 0x900000 }),
    inspectors: [],
    connector: loop.connector,
    protectedFiles: [],
  },
  { tools: {} },
)
let listed = 0
let after
for (;;) {
  // oxlint-disable-next-line no-await-in-loop -- each page names where the next one starts
  const page = await again.listRootSessions({
    limit: 200,
    ...(after === undefined ? {} : { after }),
  })
  listed += page.items.length
  if (page.next === null) break
  after = page.next
}
await second.close()
if (listed !== ROOTS) throw new Error(`${listed} roots are listed, not ${ROOTS}`)

const file = join(OUT, SESSIONS_DB_FILE)
if (existsSync(`${file}-wal`) && readFileSync(`${file}-wal`).length > 0) {
  throw new Error('the write-ahead log was not folded back on close')
}
process.stdout.write(
  `${JSON.stringify({
    probe: 'roots',
    roots: ROOTS,
    listed,
    turns,
    titled,
    unread,
    pinned,
    dbBytes: statSync(file).size,
    seconds: Number(((performance.now() - started) / 1000).toFixed(1)),
  })}\n`,
)
