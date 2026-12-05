/**
 * session-basics (docs/features/session-basics) segment 4, the long conversation (§渲染端 上翻, 验收
 * 27 and 28): `SessionStore.loadEarlier` and the snapshot's `earlier`, driven through a bridge that
 * answers `session.messages` the way main does (support/session-basics-earlier.ts), and the two pure
 * decisions the thread makes at its top: when to ask for the page before it, and what to say while it
 * is on its way or when it failed. How the page lands in the viewport (the topmost message stays where
 * it was, ≤ 2px) is layout and is checked on screen, in e2e/session-basics-history.spec.ts.
 *
 * What a window shows is the stored history stitched together from pages: the tail it opens on (200
 * rows), then the 200 before it, then what is left (50). The history here has a tool call on one page
 * and its response on the next, and rows whose `entryId` moved when they were revised (their
 * `orderSeq`, the key the route pages by, did not), at exactly the rows a page starts with.
 */
import type { MessageRowContract } from '@tenon-app/contracts'
import { describe, expect, it, vi } from 'vitest'
import { SessionStore } from '../src/renderer/src/runtime/session-store.js'
import { threadFromRows } from '../src/renderer/src/runtime/thread-model.js'
import { toThreadMessages } from '../src/renderer/src/runtime/to-thread-messages.js'
import {
  PAGE,
  SESSION,
  earlierNote,
  earlierOf,
  fakeHistory,
  historyRows,
  loadEarlierOf,
  wantsEarlier,
} from './support/session-basics-earlier.js'

/** 450 rows: pages start at 250 and 50, where a tool exchange has its response and a row was revised. */
const ROWS = historyRows(450, { toolAt: [48, 248], revised: [50, 250] })

/** A store opened as a window opens one: on the last `PAGE` rows. */
function openOn(rows: readonly MessageRowContract[]) {
  const history = fakeHistory(rows)
  const store = new SessionStore(SESSION, history.bridge, rows.slice(rows.length - PAGE))
  return { history, store }
}

/** A sub-agent the assistant asks for: its own rows are another session's, read when the call is on screen. */
const CHILD = '0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'

/** `row` (an assistant row) as one that asks for the Agent tool, with the call's outcome and hand-off. */
function agentRow(row: MessageRowContract): MessageRowContract {
  return {
    ...row,
    role: 'assistant',
    content: [
      { type: 'text', text: 'handing this to a sub-agent' },
      { type: 'tool-request', id: 'tool-agent', name: 'Agent', input: { prompt: 'look' } },
    ],
    calls: [
      {
        callKey: '8d2c4b6a-1e3f-4a5b-9c7d-0e1f2a3b4c5d:agent:0',
        outcome: {
          state: 'completed',
          effect: 'read',
          isError: false,
          source: null,
          output: 'done',
          handoff: {
            outcome: 'completed',
            childEndReason: 'completed',
            childSessionId: CHILD,
            finalReply: 'done',
          },
        },
      },
    ],
  }
}

const idsOf = (store: SessionStore): string[] =>
  store.getSnapshot().model.turns.map((turn) => turn.id)
const messageIds = (rows: readonly MessageRowContract[]): string[] =>
  rows.map((row) => row.messageId)

describe('session-basics fixture: the history of the history cases is built as they say', () => {
  it('session-basics fixture: a tool call and its response are on two pages, and the rows a page starts with were revised', () => {
    expect(ROWS).toHaveLength(450)
    // The page boundaries are 250 (tail | second) and 50 (second | third).
    for (const boundary of [250, 50]) {
      expect(ROWS[boundary - 1]?.content.map((block) => block.type)).toEqual([
        'text',
        'tool-request',
      ])
      expect(ROWS[boundary]?.content.map((block) => block.type)).toEqual(['tool-response'])
      const first = ROWS[boundary]!
      expect(first.entryId).toBeGreaterThan(first.orderSeq + 1000)
    }
    // Strictly rising, with gaps: a row's position is not its `orderSeq`.
    const seqs = ROWS.map((row) => row.orderSeq)
    expect(seqs).toEqual(seqs.toSorted((left, right) => left - right))
    expect(new Set(seqs).size).toBe(450)
    expect(seqs.at(-1)).toBeGreaterThan(450 + 3)
  })
})

describe('session-basics 验收 28: the pages of a long conversation stitch together', () => {
  it('session-basics 验收 28: pages stitched in three reads match one read, and a failed page retries', async () => {
    const { history, store } = openOn(ROWS)
    const cursor = ROWS[250]!.orderSeq

    // The window opened on the tail; nothing before it was asked for.
    expect(idsOf(store)).toEqual(messageIds(ROWS.slice(250)))
    expect(history.requests()).toEqual([])

    // Read two: the page before it fails first, the thread stays as it was and says so.
    history.failNext('error')
    await loadEarlierOf(store)
    expect(earlierOf(store)).toBe('failed')
    expect(idsOf(store)).toEqual(messageIds(ROWS.slice(250)))

    // 「重试」 reads the same page: the same request, whole.
    await loadEarlierOf(store)
    const asked = history.earlierRequests()
    expect(asked).toHaveLength(2)
    expect(asked[1]).toEqual(asked[0])
    expect(asked[0]).toEqual({ sessionId: SESSION, limit: PAGE, beforeOrderSeq: cursor })
    expect(earlierOf(store)).toBe('idle')
    expect(store.getSnapshot().model.turns).toEqual(threadFromRows(ROWS.slice(50)).turns)

    // Read three: what is left, 50 rows. The thread now is the one read of the whole history.
    await loadEarlierOf(store)
    expect(earlierOf(store)).toBe('start')
    const model = store.getSnapshot().model
    expect(model.turns).toEqual(threadFromRows(ROWS).turns)
    // What the thread draws from it is the same too, the tool exchange across the old boundaries included.
    expect(toThreadMessages(model)).toEqual(toThreadMessages(threadFromRows(ROWS)))
  })

  it('session-basics 验收 28: the tool call and its response, on two pages, are one exchange in the thread', async () => {
    const { store } = openOn(ROWS)
    await loadEarlierOf(store)
    await loadEarlierOf(store)
    const turns = store.getSnapshot().model.turns
    // The assistant row that asks (index 249) and the user row that holds the response (250) are
    // neighbours again, and the call keeps the outcome the stored row carried.
    const asking = turns.findIndex((turn) => turn.id === ROWS[249]!.messageId)
    expect(turns[asking + 1]?.id).toBe(ROWS[250]!.messageId)
    const call = turns[asking]?.parts.find((part) => part.kind === 'tool')
    expect(call).toMatchObject({ kind: 'tool', name: 'Read', outcome: { state: 'completed' } })
    expect(turns.filter((turn) => turn.parts.some((part) => part.kind === 'tool'))).toHaveLength(2)
  })

  it('session-basics 验收 28: an Agent call on a page that comes in has its subtask read, as one in the tail does', async () => {
    const rows = [...ROWS]
    // Row 101 sits on the second page (rows 50 to 249): the assistant asks for a sub-agent there.
    rows[101] = agentRow(rows[101]!)
    const { history, store } = openOn(rows)
    expect(store.getSnapshot().model.childSessions?.has(CHILD) ?? false).toBe(false)

    await loadEarlierOf(store)
    await vi.waitFor(() =>
      expect(history.requests().filter((request) => request.sessionId === CHILD)).toHaveLength(1),
    )
    await vi.waitFor(() =>
      expect(store.getSnapshot().model.childSessions?.has(CHILD) ?? false).toBe(true),
    )
    // The subtask is read the way the tail's are: its own rows, up to 1000.
    expect(history.requests().filter((request) => request.sessionId === CHILD)).toEqual([
      { sessionId: CHILD, limit: 1000 },
    ])
    // The call is on the page, with the hand-off the stored row carried.
    const call = store
      .getSnapshot()
      .model.turns.flatMap((turn) => turn.parts)
      .find((part) => part.kind === 'tool' && part.name === 'Agent')
    expect(call).toMatchObject({ outcome: { handoff: { childSessionId: CHILD } } })
  })

  it.each(['error', 'reject'] as const)(
    'session-basics 验收 28: a read that fails (%s) leaves the thread as it was and 「重试」 reads the same page',
    async (how) => {
      const { history, store } = openOn(ROWS)
      const before = idsOf(store)
      history.failNext(how, 2)

      // It resolves: a failed read is the `failed` state, not an error for the caller to catch.
      await expect(loadEarlierOf(store)).resolves.toBeUndefined()
      expect(earlierOf(store)).toBe('failed')
      expect(idsOf(store)).toEqual(before)
      // A retry that fails too stays failed.
      await loadEarlierOf(store)
      expect(earlierOf(store)).toBe('failed')
      expect(idsOf(store)).toEqual(before)

      await loadEarlierOf(store)
      expect(earlierOf(store)).toBe('idle')
      expect(idsOf(store)).toEqual(messageIds(ROWS.slice(50)))
      // Every try asked for the page before the same row, and a reject never reached the route.
      const cursors = history.earlierRequests().map((request) => request.beforeOrderSeq)
      expect(new Set(cursors)).toEqual(new Set([ROWS[250]!.orderSeq]))
      expect(cursors).toHaveLength(how === 'error' ? 3 : 1)
    },
  )

  it('session-basics 验收 28: only one read is on its way at a time, and no row is shown twice', async () => {
    const { history, store } = openOn(ROWS)
    const release = history.hold()
    // The thread fires on every scroll event near the top: two calls before the first answers.
    const first = loadEarlierOf(store)
    const second = loadEarlierOf(store)
    await vi.waitFor(() => expect(history.requests().length).toBeGreaterThan(0))
    release()
    await Promise.all([first, second])

    expect(history.maxInFlight()).toBe(1)
    expect(['idle', 'start']).toContain(earlierOf(store))
    // Whatever a second call did (nothing, or the page after the first), what is shown is a plain
    // tail of the history: in order, nothing twice, nothing missing between.
    const shown = idsOf(store)
    expect(new Set(shown).size).toBe(shown.length)
    expect([400, 450]).toContain(shown.length)
    expect(shown).toEqual(messageIds(ROWS.slice(ROWS.length - shown.length)))
  })

  it('session-basics 验收 28: what is already in the thread stays after the earlier rows that come in front of it', async () => {
    const { history, store } = openOn(ROWS)
    const off = store.attach()
    try {
      const release = history.hold()
      const reading = loadEarlierOf(store)
      await vi.waitFor(() => expect(history.requests().length).toBeGreaterThan(0))
      // A reply starts streaming while the page is on its way.
      history.emit({ type: 'text-delta', sessionId: SESSION, delta: 'live words' })
      expect(store.getSnapshot().model.turns.at(-1)?.parts).toEqual([
        { kind: 'text', text: 'live words' },
      ])
      release()
      await reading

      const turns = store.getSnapshot().model.turns
      expect(turns.slice(0, -1).map((turn) => turn.id)).toEqual(messageIds(ROWS.slice(50)))
      expect(turns.at(-1)).toMatchObject({
        role: 'assistant',
        parts: [{ kind: 'text', text: 'live words' }],
      })
      expect(turns).toHaveLength(401)
    } finally {
      off()
    }
  })

  it('session-basics 验收 28: the store says it is reading while it reads, and says it is done', async () => {
    const { history, store } = openOn(ROWS)
    const seen: Array<string | undefined> = []
    store.subscribe(() => seen.push(earlierOf(store)))
    expect(earlierOf(store)).toBe('idle')

    const release = history.hold()
    const reading = loadEarlierOf(store)
    await vi.waitFor(() => expect(earlierOf(store)).toBe('loading'))
    // Still the tail while the page is on its way.
    expect(idsOf(store)).toEqual(messageIds(ROWS.slice(250)))
    release()
    await reading

    expect(earlierOf(store)).toBe('idle')
    // The listeners heard of both: the interface draws its note from them.
    expect(seen).toContain('loading')
    expect(seen.at(-1)).toBe('idle')
  })
})

describe('session-basics 验收 27: a window reads the 200 rows before the oldest it shows, until the start', () => {
  it('session-basics 验收 27: each read asks for 200 rows before the oldest row shown, by orderSeq, and 50 rows is the start', async () => {
    const { history, store } = openOn(ROWS)
    expect(earlierOf(store)).toBe('idle')
    // Opening a session reads nothing upward: the first read waits for the thread to ask.
    expect(history.earlierRequests()).toEqual([])

    await loadEarlierOf(store)
    expect(history.earlierRequests()).toEqual([
      { sessionId: SESSION, limit: PAGE, beforeOrderSeq: ROWS[250]!.orderSeq },
    ])
    expect(earlierOf(store)).toBe('idle')
    expect(idsOf(store)).toHaveLength(400)

    // The oldest row shown now is the first of the page that just came in, 50 rows into the history.
    // The cursor is its `orderSeq` — its `entryId` was moved far past it by a revision.
    await loadEarlierOf(store)
    expect(history.earlierRequests()).toHaveLength(2)
    expect(history.earlierRequests()[1]).toEqual({
      sessionId: SESSION,
      limit: PAGE,
      beforeOrderSeq: ROWS[50]!.orderSeq,
    })
    expect(earlierOf(store)).toBe('start')
    expect(idsOf(store)).toHaveLength(450)

    // Nothing is asked once the start is shown: not by the call, not by calling it again.
    const asked = history.requests().length
    await loadEarlierOf(store)
    await loadEarlierOf(store)
    expect(history.requests()).toHaveLength(asked)
    expect(earlierOf(store)).toBe('start')
    expect(idsOf(store)).toEqual(messageIds(ROWS))
  })

  it('session-basics 验收 27: a page of exactly 200 rows is not yet the start; the read after it, that finds nothing, is', async () => {
    const rows = historyRows(400)
    const { history, store } = openOn(rows)
    expect(earlierOf(store)).toBe('idle')

    await loadEarlierOf(store)
    expect(idsOf(store)).toEqual(messageIds(rows))
    // 200 of 200 asked: the history may go on before them.
    expect(earlierOf(store)).toBe('idle')

    await loadEarlierOf(store)
    expect(history.earlierRequests().map((request) => request.beforeOrderSeq)).toEqual([
      rows[200]!.orderSeq,
      rows[0]!.orderSeq,
    ])
    expect(earlierOf(store)).toBe('start')
    expect(idsOf(store)).toEqual(messageIds(rows))

    await loadEarlierOf(store)
    expect(history.earlierRequests()).toHaveLength(2)
  })

  it.each([0, 2, 120, 198])(
    'session-basics 验收 27: a window opened on %i rows (fewer than 200) already shows the start and reads nothing upward',
    async (total) => {
      const rows = historyRows(total)
      const history = fakeHistory(rows)
      const store = new SessionStore(SESSION, history.bridge, rows)
      expect(earlierOf(store)).toBe('start')
      await loadEarlierOf(store)
      await loadEarlierOf(store)
      expect(history.requests()).toEqual([])
      expect(earlierOf(store)).toBe('start')
      expect(idsOf(store)).toEqual(messageIds(rows))
    },
  )

  it('session-basics 验收 27: a window opened on exactly one full page of 200 rows may have more before it', () => {
    const full = historyRows(PAGE)
    expect(earlierOf(new SessionStore(SESSION, fakeHistory(full).bridge, full))).toBe('idle')
  })

  it.each([
    // Less than one screen from the top: ask.
    { earlier: 'idle', scrollTop: 0, clientHeight: 600, asks: true },
    { earlier: 'idle', scrollTop: 300, clientHeight: 600, asks: true },
    { earlier: 'idle', scrollTop: 599, clientHeight: 600, asks: true },
    // Exactly one screen is not less than one screen.
    { earlier: 'idle', scrollTop: 600, clientHeight: 600, asks: false },
    // The screen is the unit, not a number of pixels.
    { earlier: 'idle', scrollTop: 700, clientHeight: 900, asks: true },
    { earlier: 'idle', scrollTop: 700, clientHeight: 500, asks: false },
    // A screen or more from the top: no.
    { earlier: 'idle', scrollTop: 601, clientHeight: 600, asks: false },
    { earlier: 'idle', scrollTop: 1500, clientHeight: 600, asks: false },
    // Already on its way, or nothing is left: never, however near the top.
    { earlier: 'loading', scrollTop: 0, clientHeight: 600, asks: false },
    { earlier: 'start', scrollTop: 0, clientHeight: 600, asks: false },
  ] as const)(
    'session-basics 验收 27: the thread asks for the page before it only near its top: $earlier at $scrollTop of a $clientHeight screen asks $asks',
    async (state) => {
      const { asks, ...top } = state
      expect(await wantsEarlier(top)).toBe(asks)
    },
  )

  it.each([
    { earlier: 'failed', scrollTop: 0, clientHeight: 600 },
    { earlier: 'failed', scrollTop: 300, clientHeight: 600 },
    { earlier: 'failed', scrollTop: 599, clientHeight: 600 },
  ] as const)(
    'session-basics 验收 28: after a read failed the thread does not read again by scrolling: $earlier at $scrollTop of a $clientHeight screen',
    async (top) => {
      // Only 「重试」 reads the page again; the viewport at the very top asks for nothing.
      expect(await wantsEarlier(top)).toBe(false)
    },
  )

  it.each([
    { earlier: 'loading', note: 'loading' },
    { earlier: 'failed', note: 'failed' },
    { earlier: 'idle', note: null },
    { earlier: 'start', note: null },
  ] as const)(
    'session-basics 验收 28: the top of the thread says $note for a store that is $earlier',
    async ({ earlier, note }) => {
      expect(await earlierNote(earlier)).toBe(note)
    },
  )
})
