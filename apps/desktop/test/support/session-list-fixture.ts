/**
 * The ten root sessions of `fixtures/session-list.db`, written out as literals
 * (docs/features/session-basics, segment 2's e2e data). The database is made by
 * `fixtures/make-session-list-db.mjs` and copied into a profile before a launch, so that the sidebar
 * has a list to show without a message being sent; `test/session-basics-fixture.test.ts` reads the
 * file and compares it with this table, so the two cannot drift apart.
 *
 * Every value is spelled out on purpose: an e2e case that reads its expectation from the fixture
 * would pass for whatever the file held. Times are epoch milliseconds; T0 is 2026-11-20 08:00 UTC and
 * the sessions' last messages sit at T0 plus the minutes the generator's table gives.
 */
import { fileURLToPath } from 'node:url'

/** The profile the fixture was written for: `local` / `personal`, as every e2e launch runs. */
export const FIXTURE_TENANT = 'personal'

/** Where the database lives; `e2e/helpers/sessions.ts` copies it to `<profile>/sessions.db`. */
export const SESSION_LIST_DB = fileURLToPath(new URL('./fixtures/session-list.db', import.meta.url))

export interface FixtureSession {
  readonly id: string
  /** The first user message, whole, as the generator wrote it. */
  readonly firstText: string
  /** What a row of the sidebar shows by default: the first sentence of `firstText`. */
  readonly title: string
  /** The assistant's reply, or null where the Run paused on an approval card (a WebFetch). */
  readonly reply: string | null
  /** The last message's time, which is the list's `activeAt`. */
  readonly activeAt: number
  readonly pinnedAt: number | null
  readonly archived: boolean
  readonly unread: boolean
  /** Rows of `message_projection`. */
  readonly messages: number
  /** The session waits on an approval card (a root `listPendingRoots` lists). */
  readonly waiting: boolean
}

export const FIXTURE = {
  /** Archived, and waiting on an approval card: the newest of all, which a window must not open on. */
  ARCH: {
    id: '00000000-0000-4000-8000-000000000001',
    firstText: '归档的待批会话。它在等一张批准卡。',
    title: '归档的待批会话。',
    reply: null,
    activeAt: 1795168800000,
    pinnedAt: null,
    archived: true,
    unread: false,
    messages: 2,
    waiting: true,
  },
  /** The newest session that is not archived: what a window opens on. */
  CUR: {
    id: '00000000-0000-4000-8000-000000000002',
    firstText: '整理十二月周报的提纲。先列三个要点。',
    title: '整理十二月周报的提纲。',
    reply: '提纲：进展、风险、下周计划。',
    activeAt: 1795168200000,
    pinnedAt: null,
    archived: false,
    unread: false,
    messages: 2,
    waiting: false,
  },
  /** Unread. */
  UNR: {
    id: '00000000-0000-4000-8000-000000000003',
    firstText: '梳理这次事故的复盘记录。重点写根因。',
    title: '梳理这次事故的复盘记录。',
    reply: '根因是连接池耗尽。',
    activeAt: 1795167600000,
    pinnedAt: null,
    archived: false,
    unread: true,
    messages: 2,
    waiting: false,
  },
  /** Waiting on an approval card. */
  WAIT: {
    id: '00000000-0000-4000-8000-000000000004',
    firstText: '检查预发环境的健康页。读取它的状态。',
    title: '检查预发环境的健康页。',
    reply: null,
    activeAt: 1795167000000,
    pinnedAt: null,
    archived: false,
    unread: false,
    messages: 2,
    waiting: true,
  },
  /** A first sentence far longer than a sidebar row. */
  LONG: {
    id: '00000000-0000-4000-8000-000000000005',
    firstText:
      '请把这个超长的会话标题完整地放进侧栏里然后检查它是不是只占一行并且在行尾用省略号收住悬停时能读到全名。再补一句话。',
    title:
      '请把这个超长的会话标题完整地放进侧栏里然后检查它是不是只占一行并且在行尾用省略号收住悬停时能读到全名。',
    reply: '好的，已经检查过了。',
    activeAt: 1795166400000,
    pinnedAt: null,
    archived: false,
    unread: false,
    messages: 2,
    waiting: false,
  },
  /** 450 messages: its first user message is far outside the last 200. */
  BIG: {
    id: '00000000-0000-4000-8000-000000000006',
    firstText: '设计账单服务的迁移方案。需要覆盖回滚。',
    title: '设计账单服务的迁移方案。',
    reply: '迁移方案分三步：先双写，再切读，最后下线旧表。',
    activeAt: 1795165544000,
    pinnedAt: null,
    archived: false,
    unread: false,
    messages: 450,
    waiting: false,
  },
  /** An ordinary session. */
  MIDX: {
    id: '00000000-0000-4000-8000-000000000007',
    firstText: '写一封给客户的跟进邮件。语气要克制。',
    title: '写一封给客户的跟进邮件。',
    reply: '邮件草稿已写好，语气保持克制。',
    activeAt: 1795165200000,
    pinnedAt: null,
    archived: false,
    unread: false,
    messages: 2,
    waiting: false,
  },
  /** Pinned second. */
  PIN1: {
    id: '00000000-0000-4000-8000-000000000008',
    firstText: '入职资料的置顶备忘。随时要翻。',
    title: '入职资料的置顶备忘。',
    reply: '已记下入职资料。',
    activeAt: 1795164600000,
    pinnedAt: 1795161602000,
    archived: false,
    unread: false,
    messages: 2,
    waiting: false,
  },
  /** Pinned last: the top of 「置顶」. */
  PIN2: {
    id: '00000000-0000-4000-8000-000000000009',
    firstText: '发布检查清单的置顶备忘。每次发版都看。',
    title: '发布检查清单的置顶备忘。',
    reply: '已记下发布检查清单。',
    activeAt: 1795164000000,
    pinnedAt: 1795161603000,
    archived: false,
    unread: false,
    messages: 2,
    waiting: false,
  },
  /** Pinned first, and older than every ordinary session. */
  PINX: {
    id: '00000000-0000-4000-8000-00000000000a',
    firstText: '季度复盘的置顶草稿。放在最下面。',
    title: '季度复盘的置顶草稿。',
    reply: '好的，草稿放在最下面了。',
    activeAt: 1795162200000,
    pinnedAt: 1795161601000,
    archived: false,
    unread: false,
    messages: 2,
    waiting: false,
  },
} as const satisfies Record<string, FixtureSession>

export type FixtureKey = keyof typeof FIXTURE

/**
 * What the sidebar lists on a fresh launch of the fixture, top to bottom, as the spec's rules give
 * it: 「置顶」 is the pinned rows that are not archived, the latest pin first; 「最近」 is the
 * unpinned, unarchived rows, newest activity first (six of them: under the cap of eight).
 */
export const SIDEBAR_AT_START = {
  pinned: ['PIN2', 'PIN1', 'PINX'],
  recent: ['CUR', 'UNR', 'WAIT', 'LONG', 'BIG', 'MIDX'],
} as const satisfies Record<'pinned' | 'recent', readonly FixtureKey[]>
