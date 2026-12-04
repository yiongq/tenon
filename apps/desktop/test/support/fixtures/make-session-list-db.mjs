#!/usr/bin/env node
// Regenerates `session-list.db` next to this file: a `sessions.db` for the profile the e2e specs run
// as (user `local`, tenant `personal`) holding ten root sessions, written by the kernel's own session
// service over the desktop's real SQLite store, so every fact has the shape the app writes. The
// session-basics e2e cases of the sidebar (docs/features/session-basics, 验收 6–19, 26) copy it into a
// profile before they launch the app, so that they have a list to work on without sending messages.
//
// Usage: node apps/desktop/test/support/fixtures/make-session-list-db.mjs
// The same table is written out, as literals, in apps/desktop/e2e/helpers/session-list-fixture.ts, and
// test/session-basics-fixture.test.ts reads the file and compares the two, so a change here has to be
// made there as well.
//
// What is in it (newest activity first; times are minutes after T0 = 2026-11-20 08:00 UTC):
//   ARCH  +120  archived, and waiting on an approval card (WebFetch)
//   CUR   +110  the newest session that is not archived: what a window opens on
//   UNR   +100  unread
//   WAIT   +90  waiting on an approval card (WebFetch)
//   LONG   +80  a title too long for a sidebar row
//   BIG    +70  450 messages, the first user message far outside the last 200
//   MIDX   +60  an ordinary session
//   PIN1   +50  pinned (pinned second)
//   PIN2   +40  pinned (pinned last: it is the top of 「置顶」)
//   PINX   +10  pinned (pinned first), older than every ordinary session
//
// It only needs the store at migration 3 or later (the table `session_meta`); the clock of the
// session service only moves forward, so the sessions are written oldest first.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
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

const USER = 'local'
const TENANT = 'personal'
const T0 = Date.UTC(2026, 10, 20, 8, 0, 0)
const MINUTE = 60_000
const MODEL_ID = 'claude-sonnet-5-5'
const FETCH_URL = 'https://status.example.test/health'

const id = (n) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`

/** The session table, oldest first. `turns` are [user text, assistant text] pairs. */
const BIG_TURNS = [
  ['设计账单服务的迁移方案。需要覆盖回滚。', '迁移方案分三步：先双写，再切读，最后下线旧表。'],
]
for (let n = 2; n <= 225; n += 1) {
  BIG_TURNS.push([`第 ${n} 个补充问题：这一步要不要加开关？`, `第 ${n} 个回答：加开关，默认关闭。`])
}
const SESSIONS = [
  {
    key: 'PINX',
    n: 0xa,
    at: 10,
    turns: [['季度复盘的置顶草稿。放在最下面。', '好的，草稿放在最下面了。']],
    meta: { pinnedAt: T0 + 1000 },
  },
  {
    key: 'PIN2',
    n: 0x9,
    at: 40,
    turns: [['发布检查清单的置顶备忘。每次发版都看。', '已记下发布检查清单。']],
    meta: { pinnedAt: T0 + 3000 },
  },
  {
    key: 'PIN1',
    n: 0x8,
    at: 50,
    turns: [['入职资料的置顶备忘。随时要翻。', '已记下入职资料。']],
    meta: { pinnedAt: T0 + 2000 },
  },
  {
    key: 'MIDX',
    n: 0x7,
    at: 60,
    turns: [['写一封给客户的跟进邮件。语气要克制。', '邮件草稿已写好，语气保持克制。']],
    meta: {},
  },
  { key: 'BIG', n: 0x6, at: 62, turns: BIG_TURNS, meta: {} },
  {
    key: 'LONG',
    n: 0x5,
    at: 80,
    turns: [
      [
        '请把这个超长的会话标题完整地放进侧栏里然后检查它是不是只占一行并且在行尾用省略号收住悬停时能读到全名。再补一句话。',
        '好的，已经检查过了。',
      ],
    ],
    meta: {},
  },
  {
    key: 'WAIT',
    n: 0x4,
    at: 90,
    turns: [['检查预发环境的健康页。读取它的状态。', null]],
    meta: {},
  },
  {
    key: 'UNR',
    n: 0x3,
    at: 100,
    turns: [['梳理这次事故的复盘记录。重点写根因。', '根因是连接池耗尽。']],
    meta: { unread: true },
  },
  {
    key: 'CUR',
    n: 0x2,
    at: 110,
    turns: [['整理十二月周报的提纲。先列三个要点。', '提纲：进展、风险、下周计划。']],
    meta: {},
  },
  {
    key: 'ARCH',
    n: 0x1,
    at: 120,
    turns: [['归档的待批会话。它在等一张批准卡。', null]],
    meta: { archivedAt: T0 + 4000 },
  },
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

const work = mkdtempSync(join(tmpdir(), 'tenon-session-list-'))
try {
  const bundle = join(work, 'kit.mjs')
  await esbuild.build({
    stdin: {
      contents: [
        `export { createSqliteTapeStore, PROGRAM_SCHEMA_VERSION, SESSIONS_DB_FILE } from './apps/desktop/src/main/tape/sqlite-store.ts'`,
        `export { createMemoryHost } from './packages/kernel/src/index.ts'`,
        `export { createCounterIds, createScriptedProvider, createTestLoopPorts, createTestSessionService, scriptedTurn, stopEvent } from './packages/kernel/src/testing/index.ts'`,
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
  if (kit.PROGRAM_SCHEMA_VERSION < 3) {
    throw new Error(
      `this tree's store is at migration ${kit.PROGRAM_SCHEMA_VERSION}; session_meta needs 3 or later`,
    )
  }

  const MODEL = {
    id: MODEL_ID,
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
  const profile = join(work, 'profile')
  mkdirSync(profile, { recursive: true })
  const identity = { userId: USER, tenantId: TENANT, profileDir: profile }

  /** The kernel's own service over a store, with a provider whose replies a caller scripts. */
  function serviceOver(store, host, firstId) {
    const provider = kit.createScriptedProvider({ models: [MODEL] })
    const loop = kit.createTestLoopPorts({
      connector: { provider, model: MODEL, endpointOrigin: 'https://api.anthropic.com' },
    })
    const service = kit.createTestSessionService(
      {
        host,
        tape: store,
        ids: kit.createCounterIds({ start: firstId }),
        inspectors: [],
        connector: loop.connector,
        protectedFiles: [],
      },
      { tools: {} },
    )
    service.bindLoop(loop)
    return { provider, loop, service }
  }

  const host = kit.createMemoryHost({
    identity: { ...identity, profileDir: '/tenon/fixture' },
    now: T0,
  })
  const store = kit.createSqliteTapeStore({ identity, now: () => T0 })
  const { provider, loop, service } = serviceOver(store, host, 0x10000)

  const text = (words) => kit.scriptedTurn({ deltas: [words], usage: USAGE })
  const fetchCall = (words) => [
    { type: 'text-delta', index: 0, text: words },
    { type: 'tool-call-start', index: 1, id: 'toolu_fixture_0', name: 'WebFetch' },
    {
      type: 'tool-call-end',
      index: 1,
      id: 'toolu_fixture_0',
      name: 'WebFetch',
      input: { url: FETCH_URL },
    },
    { type: 'usage', usage: USAGE },
    kit.stopEvent('tool-use', 'tool_use'),
  ]

  for (const session of SESSIONS) {
    const sessionId = id(session.n)
    // The clock only moves forward: bring it to the minute this session starts at.
    const wanted = T0 + session.at * MINUTE
    if (host.clock.now() < wanted) host.advance(wanted - host.clock.now())
    for (const [user, assistant] of session.turns) {
      provider.script(assistant === null ? fetchCall('我先看一下状态页。') : text(assistant))
      // oxlint-disable-next-line no-await-in-loop -- one Run after another: the sessions are a history
      const sent = await service.send({ sessionId, origin: null, text: user })
      if (sent.status !== 'started')
        throw new Error(`${session.key}: send answered ${JSON.stringify(sent)}`)
      // oxlint-disable-next-line no-await-in-loop -- one Run after another
      const ended = await loop.runEnded({ runId: sent.runId })
      const expected = assistant === null ? 'paused' : 'completed'
      if (ended.reason.code !== expected) {
        throw new Error(`${session.key}: the Run ended ${ended.reason.code}, not ${expected}`)
      }
      host.advance(1000)
    }
    if (Object.keys(session.meta).length > 0) {
      // oxlint-disable-next-line no-await-in-loop -- see above
      const written = await store.writeSessionMeta(sessionId, session.meta, wanted)
      if (written === null) throw new Error(`${session.key}: the session has no head to mark`)
    }
  }
  await store.close()

  // Reopened as the app opens it: the same file, a service of its own, startup recovery. The two
  // approval cards must be listed, and the newest unarchived session must be the one with 2 messages.
  const second = kit.createSqliteTapeStore({ identity, now: () => T0 })
  const again = serviceOver(
    second,
    kit.createMemoryHost({
      identity: { ...identity, profileDir: '/tenon/fixture' },
      now: T0 + 1000 * MINUTE,
    }),
    0x20000,
  )
  await again.service.recover()
  const pending = await again.service.listPendingRoots({ limit: 20 })
  const waiting = pending
    .filter((row) => row.waitKind === 'approval')
    .map((row) => row.sessionId)
    .toSorted()
  const expectedWaiting = [id(0x1), id(0x4)]
  if (JSON.stringify(waiting) !== JSON.stringify(expectedWaiting)) {
    throw new Error(
      `the sessions waiting on a card are ${JSON.stringify(pending)}, not ${JSON.stringify(expectedWaiting)}`,
    )
  }
  const listed = await again.service.listRootSessions({ limit: 200 })
  if (listed.items.length !== SESSIONS.length) {
    throw new Error(`${listed.items.length} sessions are listed, not ${SESSIONS.length}`)
  }
  const big = await again.service.listMessages({ sessionId: id(0x6), limit: 1000 })
  if (big.length !== 450) throw new Error(`BIG has ${big.length} messages, not 450`)
  await second.close()

  const dbFile = join(profile, kit.SESSIONS_DB_FILE)
  if (existsSync(`${dbFile}-wal`) && readFileSync(`${dbFile}-wal`).length > 0) {
    throw new Error('the write-ahead log was not folded back on close')
  }
  copyFileSync(dbFile, join(here, 'session-list.db'))
  process.stdout.write(
    `wrote session-list.db: ${SESSIONS.length} sessions, ${waiting.length} waiting on a card\n`,
  )
} finally {
  rmSync(work, { recursive: true, force: true })
}
