/**
 * Shared pieces for the session-basics segment 4 unit tests (docs/features/session-basics, §渲染端
 * 「未读、上翻、错误边界」, 验收 27 and 28): a stored history to page through, the `session.messages`
 * route as main answers it, and the names the cases reach the code under.
 *
 * Nothing here is a second implementation of anything under test. §渲染端 names `SessionStore.loadEarlier`
 * and the snapshot field `earlier` and not much else, so this file's READING of the spec is written out
 * once, as the contract the implementer builds to. Every guess is in an adapter below, and the cases
 * call the adapters only; if the code lands on other names or shapes, that one function is changed.
 * What the cases ask of them is the spec's.
 *
 * What the implementer builds (all under apps/desktop/src/renderer/src):
 *
 *   runtime/session-store.ts   `SessionStore` (the class that is there), only added to:
 *       loadEarlier(): Promise<void>
 *           Reads `session.messages` { sessionId, limit: 200, beforeOrderSeq } where `beforeOrderSeq`
 *           is the `orderSeq` (not the `entryId`, which a revision moves) of the oldest stored row the
 *           store shows, and puts what comes back in front of what the thread shows, in order. A page
 *           of fewer than 200 rows is the start. It resolves whatever happens: a failed read is the
 *           `failed` state, never a rejection. `idle` → `loading` → `idle` | `start` | `failed`.
 *           Called in `failed` it reads the same page again (that is 「重试」); in `start` it reads
 *           nothing; in `loading` it starts no second read.
 *       snapshot.earlier: 'idle' | 'loading' | 'failed' | 'start'   (`SessionSnapshot`)
 *           `idle` for a store opened on a full page of 200 rows (there may be more before it).
 *   lib/earlier.ts   (new, pure)
 *       wantsEarlier({ earlier, scrollTop, clientHeight }): boolean
 *           Whether the thread asks for the page before it now: `earlier` is `idle` and the top of
 *           the viewport is less than one screen from the top of the thread (`scrollTop <
 *           clientHeight`, spec 「离顶部不到一屏」).
 *       earlierNote(earlier): 'loading' | 'failed' | null
 *           What stands at the top of the thread: `loading` is 「正在加载更早的消息…」, `failed` is
 *           「更早的消息没读出来」 with 「重试」; `idle` and `start` say nothing.
 *
 * What the implementer builds in the main process (apps/desktop/src/main):
 *
 *   render-throw-seam.ts   (new, pure, in the style of compaction-test-seam.ts)
 *       renderThrowArguments(isPackaged, env): string[]
 *           `['--tenon-render-throw=message']` or `['--tenon-render-throw=window']` when the
 *           installed build is off and `env.TENON_E2E_RENDER_THROW` is exactly that word; `[]` for
 *           anything else, and an installed build does not read the variable at all. The preload,
 *           the boundaries and the throwing component are e2e's (e2e/helpers/history.ts).
 *
 * Both are also in the thread (e2e/helpers/history.ts names the elements); the viewport pin (the
 * message that was topmost stays where it was, ≤ 2px) is a layout matter and is only checked there.
 *
 * The modules are imported statically now that they exist, so that `vitest related <module>` reaches the
 * cases that use them (`--mutants` runs only those first); an export that is missing fails the one case
 * that asks for it. `loadEarlier` and `earlier` of the store are still read through `unknown`.
 */
import {
  chatEvent,
  isEventChannel,
  isRouteChannel,
  registerRoute,
  sessionMessages,
} from '@tenon-app/contracts'
import type {
  ChatEvent,
  MessageRowContract,
  RouteRequest,
  ToolOutcomeViewContract,
} from '@tenon-app/contracts'
import * as mainSeam from '../../src/main/render-throw-seam.js'
import * as libEarlier from '../../src/renderer/src/lib/earlier.js'
import type { SessionStore } from '../../src/renderer/src/runtime/session-store.js'
import type { TenonBridge } from '../../src/preload/index.js'

// -------------------------------------------------------------------------------------------------
// A stored history
// -------------------------------------------------------------------------------------------------

/** The session of every case. */
export const SESSION = '5b0f3a7e-2c1d-4e9a-8f6b-0a1b2c3d4e5f'
const RUN = '8d2c4b6a-1e3f-4a5b-9c7d-0e1f2a3b4c5d'

/** The page size of the spec: what a window opens on and what each read upward asks for. */
export const PAGE = 200

const COMPLETED: ToolOutcomeViewContract = {
  state: 'completed',
  effect: 'read',
  isError: false,
  source: null,
  output: 'file text',
  permission: { verdict: 'allow', code: 'workspace-read', facts: { toolName: 'Read' } },
}

export interface HistoryOptions {
  /**
   * Where a four-row tool exchange starts (an even index): the question, the assistant row that asks
   * for the tool (with the call's outcome in `calls`), the user row that holds the tool's response,
   * the assistant's answer. Put one across a page boundary and the request and its response are on
   * two pages.
   */
  readonly toolAt?: readonly number[]
  /**
   * Rows whose content was revised after they were first written: their `entryId` moved far past
   * their `orderSeq`, which a revision never moves (contracts `messageRowSchema`). A cursor taken from
   * `entryId` instead of `orderSeq` is wrong exactly there.
   */
  readonly revised?: readonly number[]
}

/**
 * `total` rows (an even number) of one conversation, oldest first, as `session.messages` stores them.
 * `orderSeq` rises with gaps of one to four (other facts take the numbers between), so no row's
 * position in the list is its `orderSeq`. Rows alternate user / assistant except in a tool exchange.
 */
export function historyRows(total: number, options: HistoryOptions = {}): MessageRowContract[] {
  if (total % 2 !== 0) throw new Error('historyRows: an even number of rows')
  const tools = options.toolAt ?? []
  const revised = new Set(options.revised ?? [])
  for (const start of tools) {
    if (start % 2 !== 0 || start + 4 > total)
      throw new Error(`historyRows: no tool exchange at ${String(start)}`)
  }
  const rows: MessageRowContract[] = []
  let orderSeq = 3
  for (let index = 0; index < total; index += 1) {
    orderSeq += 1 + ((index * 7) % 4)
    const start = tools.find((at) => index >= at && index < at + 4)
    const slot = start === undefined ? index % 2 : index - start
    const base = {
      sessionId: SESSION,
      messageId: `msg-${String(index).padStart(4, '0')}`,
      orderSeq,
      status: 'complete' as const,
      entryId: revised.has(index) ? orderSeq + 1_000_000 : orderSeq,
      createdAt: 1_700_000_000_000 + index * 1000,
      updatedAt: 1_700_000_000_000 + index * 1000,
    }
    if (start !== undefined && slot === 1) {
      rows.push({
        ...base,
        role: 'assistant',
        content: [
          { type: 'text', text: `answer ${String(index)} before the tool` },
          {
            type: 'tool-request',
            id: `tool-${String(start)}`,
            name: 'Read',
            input: { file_path: '/a' },
          },
        ],
        calls: [{ callKey: `${RUN}:${String(start)}:0`, outcome: COMPLETED }],
      })
    } else if (start !== undefined && slot === 2) {
      rows.push({
        ...base,
        role: 'user',
        content: [
          {
            type: 'tool-response',
            id: `tool-${String(start)}`,
            content: [{ type: 'text', text: 'file text' }],
            isError: false,
          },
        ],
      })
    } else if (index % 2 === 0) {
      rows.push({
        ...base,
        role: 'user',
        content: [{ type: 'text', text: `question ${String(index)}` }],
      })
    } else {
      rows.push({
        ...base,
        role: 'assistant',
        content: [{ type: 'text', text: `answer ${String(index)}` }],
      })
    }
  }
  return rows
}

/** What `session.messages` answers: the rows before `beforeOrderSeq`, the last `limit` of them, oldest first. */
function pageOf(
  rows: readonly MessageRowContract[],
  request: MessagesRequest,
): MessageRowContract[] {
  const before = request.beforeOrderSeq
  const older = rows.filter((row) => before === undefined || row.orderSeq < before)
  return older.slice(Math.max(0, older.length - request.limit))
}

// -------------------------------------------------------------------------------------------------
// The route, as main answers it
// -------------------------------------------------------------------------------------------------

export type MessagesRequest = RouteRequest<typeof sessionMessages>

export interface FakeHistory {
  /** What the store is given as its bridge. */
  readonly bridge: TenonBridge
  /** Every `session.messages` request, parsed by the route's schema, in the order it arrived. */
  requests(): MessagesRequest[]
  /** The ones that ask for rows before another: they carry a `beforeOrderSeq`. */
  earlierRequests(): MessagesRequest[]
  /**
   * The next `times` (default 1) reads fail: `error` is a handler that throws (the route answers
   * `ok: false`), `reject` is an invoke that rejects, as a channel that is gone does.
   */
  failNext(how: 'error' | 'reject', times?: number): void
  /** From now on every read waits until the returned function is called. */
  hold(): () => void
  /** The most reads that were on their way at the same moment. */
  maxInFlight(): number
  /** A `chat.event` of the session, as main pushes it; the store must be attached. */
  emit(event: ChatEvent): void
}

type Handler = (event: unknown, raw: unknown) => unknown

/**
 * The `session.messages` route over `rows`, through contracts' `registerRoute`, so the store's request
 * and the answer it reads both pass the route's schemas. Any other route is not there: a store that
 * calls one fails its case by name. The bridge is cast at the end: it only needs `invoke` and `on`
 * for these cases, and `TenonBridge` also carries fields the preload adds (the e2e switch of segment 4
 * is one) that a case about paging has no use for.
 */
export function fakeHistory(rows: readonly MessageRowContract[]): FakeHistory {
  const handlers = new Map<string, Handler>()
  const listeners = new Map<string, Set<(payload: unknown) => void>>()
  const received: MessagesRequest[] = []
  const failures: Array<'error' | 'reject'> = []
  let gate: Promise<void> | null = null
  let inFlight = 0
  let most = 0

  const ipcMain = {
    handle: (channel: string, listener: Handler) => handlers.set(channel, listener),
  }
  registerRoute(ipcMain, sessionMessages, async (request) => {
    received.push(request)
    inFlight += 1
    most = Math.max(most, inFlight)
    try {
      const wait = gate
      if (wait !== null) await wait
      if (failures[0] === 'error') {
        failures.shift()
        throw new Error('the read failed')
      }
      return request.sessionId === SESSION ? pageOf(rows, request) : []
    } finally {
      inFlight -= 1
    }
  })

  const bridge = {
    initialLocale: 'en',
    startsNewChat: false,
    platform: 'linux',
    invoke: (channel: string, ...args: unknown[]): Promise<unknown> => {
      if (!isRouteChannel(channel)) return Promise.reject(new Error(`not a route: ${channel}`))
      const handler = handlers.get(channel)
      if (handler === undefined) return Promise.reject(new Error(`no handler for ${channel}`))
      if (channel === sessionMessages.channel && failures[0] === 'reject') {
        failures.shift()
        return Promise.reject(new Error('ipc: the channel is gone'))
      }
      return Promise.resolve(handler({}, args[0]))
    },
    on: (channel: string, listener: (payload: unknown) => void): (() => void) => {
      if (!isEventChannel(channel)) throw new Error(`not an event: ${channel}`)
      const set = listeners.get(channel) ?? new Set()
      set.add(listener)
      listeners.set(channel, set)
      return () => set.delete(listener)
    },
  }

  return {
    bridge: bridge as unknown as TenonBridge,
    requests: () => [...received],
    earlierRequests: () => received.filter((request) => request.beforeOrderSeq !== undefined),
    failNext(how, times = 1) {
      for (let count = 0; count < times; count += 1) failures.push(how)
    },
    hold() {
      const { promise, resolve } = Promise.withResolvers<void>()
      gate = promise
      return () => {
        gate = null
        resolve()
      }
    },
    maxInFlight: () => most,
    emit(event) {
      for (const listener of listeners.get(chatEvent.channel) ?? []) listener(event)
    },
  }
}

// -------------------------------------------------------------------------------------------------
// The names the code is reached under
// -------------------------------------------------------------------------------------------------

/**
 * `store.loadEarlier()`. A store without it throws here, at the call, and not by a rejected promise a
 * case may never get to await.
 */
export function loadEarlierOf(store: SessionStore): Promise<void> {
  const found = (store as unknown as { loadEarlier?: unknown }).loadEarlier
  if (typeof found !== 'function') {
    throw new Error('SessionStore has no loadEarlier(): segment 4 is not built yet')
  }
  return (found as () => Promise<void>).call(store)
}

/** The snapshot's `earlier`; `undefined` while the store has none. */
export function earlierOf(store: SessionStore): string | undefined {
  const found = (store.getSnapshot() as unknown as { earlier?: unknown }).earlier
  return typeof found === 'string' ? found : undefined
}

const LIB_EARLIER: string = '../../src/renderer/src/lib/earlier.ts'
const MAIN_SEAM: string = '../../src/main/render-throw-seam.ts'

const MODULES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  [LIB_EARLIER]: libEarlier,
  [MAIN_SEAM]: mainSeam,
}

/** The module behind each path above: imported statically (see the head of this file). */
function exported<T>(path: string, name: string): Promise<T> {
  const found = MODULES[path]?.[name]
  if (typeof found !== 'function') {
    return Promise.reject(new Error(`${path} does not export ${name}`))
  }
  return Promise.resolve(found as T)
}

export interface TopOfThread {
  readonly earlier: 'idle' | 'loading' | 'failed' | 'start'
  /** `scrollTop` of the thread's viewport: how far its top is from the top of the thread. */
  readonly scrollTop: number
  /** `clientHeight` of the viewport: one screen. */
  readonly clientHeight: number
}

/** `wantsEarlier(…)`: does the thread read the page before it now. */
export async function wantsEarlier(state: TopOfThread): Promise<boolean> {
  return (await exported<(state: TopOfThread) => boolean>(LIB_EARLIER, 'wantsEarlier'))(state)
}

/** `earlierNote(earlier)`: what stands at the top of the thread, `null` for nothing. */
export async function earlierNote(earlier: TopOfThread['earlier']): Promise<string | null> {
  return (
    await exported<(earlier: TopOfThread['earlier']) => string | null>(LIB_EARLIER, 'earlierNote')
  )(earlier)
}

/**
 * `renderThrowArguments(isPackaged, env)`: the `additionalArguments` main adds to a window for the
 * e2e render-throw switch (spec §测试接缝): `['--tenon-render-throw=message']` or `…=window`, nothing
 * otherwise. Like `compactionTestOptions` of main/compaction-test-seam.ts, which it follows.
 */
export async function renderThrowArguments(
  isPackaged: boolean,
  env: Readonly<Record<string, string | undefined>>,
): Promise<string[]> {
  return (
    await exported<
      (isPackaged: boolean, env: Readonly<Record<string, string | undefined>>) => string[]
    >(MAIN_SEAM, 'renderThrowArguments')
  )(isPackaged, env)
}
