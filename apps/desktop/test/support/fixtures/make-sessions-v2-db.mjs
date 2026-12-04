#!/usr/bin/env node
// Regenerates `sessions-v2.db` and `sessions-v2.json` next to this file: a `sessions.db` written by
// the store as it was at migration 2 (the ladder 1, 2), in which one session with sentinel words was
// written, rewritten, retracted and then deleted, and whose words are still in the file. The
// session-basics 验收 4 「老库」 case upgrades a copy of it and scans for the sentinels.
//
// It only works on a tree whose store tops out at migration 2: it bundles
// `apps/desktop/src/main/tape/sqlite-store.ts` as that tree has it and refuses to run when the
// bundled store's PROGRAM_SCHEMA_VERSION is not 2, because a file written by a newer store is not
// the thing under test. To regenerate after migration 3 has landed, check out a commit before it
// (the fixture in the repo was made at 4224e48) in a separate worktree and run this script there.
//
// Usage: node apps/desktop/test/support/fixtures/make-sessions-v2-db.mjs
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = fileURLToPath(new URL('../../../../../', import.meta.url))
// esbuild is a devDependency of the kernel package, so it is resolved from there.
const esbuild = createRequire(join(root, 'packages/kernel/package.json'))('esbuild')
const betterSqlite3 = createRequire(join(root, 'apps/desktop/package.json')).resolve(
  'better-sqlite3',
)

const TENANT = 'tenant-a'
const NOW = 1_700_000_000_000
const SENTINELS = [
  'OLDDB-SENTINEL-question-0f3a91c2d4b5',
  'OLDDB-SENTINEL-answer-77be10a8c9d2',
  'OLDDB-SENTINEL-large-5e21d6f08a3b',
  'OLDDB-SENTINEL-retracted-b94c2e7a1f60',
  'OLDDB-SENTINEL-edited-first-3d8a5c19e7f4',
  'OLDDB-SENTINEL-edited-large-c6f02b84a1d9',
]

const rawPlugin = {
  name: 'raw',
  setup(build) {
    build.onResolve({ filter: /\?raw$/ }, (args) => ({
      path: join(args.resolveDir, args.path.replace(/\?raw$/, '')),
      namespace: 'raw',
    }))
    build.onLoad({ filter: /.*/, namespace: 'raw' }, (args) => ({
      contents: `export default ${JSON.stringify(readFileSync(args.path, 'utf8'))}`,
      loader: 'js',
    }))
    // The native module is loaded from where the desktop app resolves it.
    build.onResolve({ filter: /^better-sqlite3$/ }, () => ({ path: betterSqlite3, external: true }))
  },
}

const work = mkdtempSync(join(tmpdir(), 'tenon-sessions-v2-'))
try {
  const bundle = join(work, 'store.mjs')
  await esbuild.build({
    stdin: {
      contents: [
        `export { createSqliteTapeStore, PROGRAM_SCHEMA_VERSION, SESSIONS_DB_FILE } from './apps/desktop/src/main/tape/sqlite-store.ts'`,
        `export { createEntryWriter, messageRetractedKey, messageRevisionKey, sessionStartKey } from './packages/kernel/src/index.ts'`,
      ].join('\n'),
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile: bundle,
    plugins: [rawPlugin],
    logLevel: 'error',
    banner: {
      js: `import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);`,
    },
  })
  const kit = await import(pathToFileURL(bundle).href)
  if (kit.PROGRAM_SCHEMA_VERSION !== 2) {
    throw new Error(
      `this tree's store is at migration ${kit.PROGRAM_SCHEMA_VERSION}; the fixture needs a store at 2 ` +
        '(see the comment at the top of this file)',
    )
  }

  const profile = join(work, 'profile')
  mkdirSync(profile, { recursive: true })
  const store = kit.createSqliteTapeStore({
    identity: { userId: 'u', tenantId: TENANT, profileDir: profile },
    now: () => NOW,
  })
  const write = kit.createEntryWriter('message')
  const session = kit.createEntryWriter('session')
  let counter = 0
  const uuid = () => `00000000-0000-4000-8000-${String((counter += 1)).padStart(12, '0')}`
  let at = 1000

  const open = async (label) => {
    const sessionId = uuid()
    const incarnationId = uuid()
    await store.append({
      sessionId,
      incarnationId,
      entries: [
        session('session/start', {
          sourceType: 'session',
          sourceId: sessionId,
          sourceSeq: 0,
          provenanceKey: kit.sessionStartKey(incarnationId),
          payload: { incarnationId },
          createdAt: (at += 1),
        }),
      ],
    })
    return { sessionId, incarnationId, label }
  }
  const say = (target, messageId, revision, text) =>
    store.append({
      sessionId: target.sessionId,
      incarnationId: target.incarnationId,
      entries: [
        write('message/user', {
          sourceType: 'message',
          sourceId: messageId,
          sourceSeq: revision,
          provenanceKey: kit.messageRevisionKey(messageId, revision),
          payload: {
            messageId,
            revision,
            role: 'user',
            content: [{ type: 'text', text }],
            status: 'complete',
          },
          createdAt: (at += 1),
        }),
      ],
    })
  const retract = (target, messageId) =>
    store.append({
      sessionId: target.sessionId,
      incarnationId: target.incarnationId,
      entries: [
        write('message/retracted', {
          sourceType: 'message',
          sourceId: messageId,
          provenanceKey: kit.messageRetractedKey(messageId),
          payload: { messageId, reason: 'user-deleted' },
          createdAt: (at += 1),
        }),
      ],
    })
  const bystanders = async (target, count) => {
    for (let k = 0; k < count; k += 1) {
      // oxlint-disable-next-line no-await-in-loop -- one after another
      await say(
        target,
        uuid(),
        0,
        `bystander ${target.label} ${k} ${'b'.repeat(280)}`.slice(0, 300),
      )
    }
  }

  const keepOne = await open('keep-one')
  const keepTwo = await open('keep-two')
  const doomed = await open('doomed')
  const [first, reply, large, retracted] = [uuid(), uuid(), uuid(), uuid()]
  await say(doomed, first, 0, `question ${SENTINELS[0]}`)
  await bystanders(keepOne, 12)
  await say(doomed, reply, 0, `answer ${SENTINELS[1]}`)
  await bystanders(keepTwo, 12)
  await say(doomed, large, 0, `${SENTINELS[2]} ${'x'.repeat(5000)}`)
  await bystanders(keepOne, 12)
  await say(doomed, retracted, 0, `soon retracted ${SENTINELS[3]}`)
  await bystanders(keepTwo, 12)
  await say(doomed, first, 1, `edited ${SENTINELS[4]}`)
  await say(doomed, large, 1, `edited ${SENTINELS[5]}`)
  await bystanders(keepOne, 12)
  await retract(doomed, retracted)
  await bystanders(keepTwo, 12)
  await store.deleteSession(doomed.sessionId)
  await store.close()

  const dbFile = join(profile, kit.SESSIONS_DB_FILE)
  if (existsSync(`${dbFile}-wal`) && readFileSync(`${dbFile}-wal`).length > 0) {
    throw new Error('the write-ahead log was not folded back on close')
  }
  const bytes = readFileSync(dbFile)
  const found = SENTINELS.filter((token) => bytes.includes(token))
  if (found.length === 0) {
    throw new Error('no sentinel survived the delete: change the layout above until some do')
  }

  const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root })
    .toString()
    .trim()
  copyFileSync(dbFile, join(here, 'sessions-v2.db'))
  writeFileSync(
    join(here, 'sessions-v2.json'),
    `${JSON.stringify(
      {
        note: 'written by make-sessions-v2-db.mjs; see the comment at the top of that file',
        madeAt: head,
        schemaVersions: [1, 2],
        tenantId: TENANT,
        sessionsLeft: 2,
        sentinels: SENTINELS,
        stillInFile: found,
      },
      null,
      2,
    )}\n`,
  )
  process.stdout.write(
    `wrote sessions-v2.db (${bytes.length} bytes); ${found.length} sentinels still in it\n`,
  )
} finally {
  rmSync(work, { recursive: true, force: true })
}
