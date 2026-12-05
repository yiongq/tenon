/**
 * session-basics (docs/features/session-basics) segment 3, review round 1: what the all-sessions page
 * decides, as the functions that decide it. The page on screen is checked by
 * e2e/session-basics-page.spec.ts; these cases hold the rules that a mutation would bend without
 * any screen noticing: the way out of the page (Esc's order, the focus it gives back), a batch's
 * request and what it leaves of select mode, what stands where the rows would be while the list is
 * still being read, and a row's menu 「选择」 over ticks already made.
 *
 * The functions are `lib/session-page.ts` and `tickRow` of `lib/session-select.ts`; their shapes are
 * support/session-basics-page-flow.ts's. Cases that go through `createSessionList` run the real batches
 * of 200 of the window's store.
 */
import { describe, expect, it } from 'vitest'
import { createSessionList } from '../src/renderer/src/runtime/session-list.js'
import type { BatchSink } from './support/session-basics-page-flow.js'
import {
  afterBatchMarkOf,
  deleteFocusOf,
  escStepOf,
  pageCloseFocusOf,
  pageNotesOf,
  rowPressOf,
  runBatchOf,
  tickRowOf,
} from './support/session-basics-page-flow.js'
import type { Selection } from './support/session-basics-page.js'
import { headerCheckOf, startSelect, toggleHeader } from './support/session-basics-page.js'
import { sid } from './support/session-basics-ui.js'

const [A, B, C, D] = [sid(1), sid(2), sid(3), sid(4)]

describe('session-basics 验收 20: the way out of the page', () => {
  it('session-basics 验收 20: Esc in the search box puts the search away, select mode or not', async () => {
    expect(await escStepOf({ searchFocused: true, selecting: false })).toBe('close-search')
    expect(await escStepOf({ searchFocused: true, selecting: true })).toBe('close-search')
  })

  it('session-basics 验收 20: Esc outside the search box leaves select mode, and with it off closes the page', async () => {
    expect(await escStepOf({ searchFocused: false, selecting: true })).toBe('leave-select')
    expect(await escStepOf({ searchFocused: false, selecting: false })).toBe('close-page')
  })

  it('session-basics 验收 20: a tooltip or menu the page’s own button opened takes the Esc, and the page does nothing', async () => {
    for (const searchFocused of [true, false]) {
      for (const selecting of [true, false]) {
        // oxlint-disable-next-line no-await-in-loop -- four small cases
        expect(await escStepOf({ searchFocused, selecting, popupOpen: true })).toBe('popup')
      }
    }
    // Nothing open: the order is unchanged.
    expect(await escStepOf({ searchFocused: false, selecting: true, popupOpen: false })).toBe(
      'leave-select',
    )
  })

  it('session-basics 验收 20: a press on the row of the session on screen returns to it and reads it; another row moves the window', async () => {
    expect(await rowPressOf(A, A, true)).toBe('return')
    expect(await rowPressOf(B, A, true)).toBe('switch')
    expect(await rowPressOf(B, A, false)).toBe('switch')
    // No page over it: the row of the session on screen has nothing to do.
    expect(await rowPressOf(A, A, false)).toBe('nothing')
  })

  it('session-basics 验收 20: the focus goes back to the sidebar’s row of the session on screen, else 「查看全部」, else the message box', async () => {
    expect(await pageCloseFocusOf({ row: true, viewAll: true })).toBe('row')
    expect(await pageCloseFocusOf({ row: true, viewAll: false })).toBe('row')
    expect(await pageCloseFocusOf({ row: false, viewAll: true })).toBe('view-all')
    expect(await pageCloseFocusOf({ row: false, viewAll: false })).toBe('composer')
  })
})

// -------------------------------------------------------------------------------------------------
// A batch: what it asks, what it leaves of select mode
// -------------------------------------------------------------------------------------------------

type Handler = (request: unknown) => unknown

function bridgeOf(handlers: Record<string, Handler>) {
  const calls: { channel: string; request: unknown }[] = []
  return {
    calls,
    invoke(channel: string, request: unknown): Promise<unknown> {
      calls.push({ channel, request })
      const handler = handlers[channel]
      if (handler === undefined) return Promise.reject(new Error(`unexpected route ${channel}`))
      return Promise.resolve(handler(request))
    },
  }
}

const ok = (data: unknown) => ({ ok: true, data })

/** A selection the page holds, changed the way `setState` does. */
function holder(first: Selection) {
  const box = { state: first }
  return {
    get state(): Selection {
      return box.state
    },
    set(next: Selection): void {
      box.state = next
    },
    update(change: (current: Selection) => Selection): void {
      box.state = change(box.state)
    },
  }
}

/** A sink that records what it was asked and answers `answer` to a mark. */
function sinkOf(answer: boolean | Promise<boolean> = true) {
  const marks: { ids: readonly string[]; patch: Record<string, boolean> }[] = []
  const asked: { ids: readonly string[]; onAnswer: (failed: readonly string[]) => void }[] = []
  const sink: BatchSink = {
    mark: (ids, patch) => {
      marks.push({ ids, patch })
      return Promise.resolve(answer)
    },
    askDelete: (ids, onAnswer) => {
      asked.push({ ids, onAnswer })
    },
  }
  return { marks, asked, sink }
}

const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0))

describe('session-basics 验收 24: a batch button asks main for a mark and ends select mode', () => {
  it('session-basics 验收 24: the ticked rows are asked for, in the order ticked, with the value the button sets; select mode ends at once', async () => {
    const page = holder({ on: true, ids: [C, A, B] })
    const { marks, sink } = sinkOf(true)
    await runBatchOf('pin', page.state, sink, page.update)
    expect(marks).toEqual([{ ids: [C, A, B], patch: { pinned: true } }])
    // The answer has not been awaited yet: select mode is over before main says anything.
    expect(page.state).toEqual({ on: false, ids: [] })
    await settle()
    expect(page.state).toEqual({ on: false, ids: [] })
  })

  it('session-basics 验收 24: a batch that main did not take puts select mode back with the same rows ticked', async () => {
    const ticked = { on: true, ids: [B, D] }
    const page = holder(ticked)
    // An answer that arrives later, as main's does: an already-settled one is taken in the same turn.
    const answer = Promise.withResolvers<boolean>()
    const { sink } = sinkOf(answer.promise)
    await runBatchOf('archive', ticked, sink, page.update)
    expect(page.state).toEqual({ on: false, ids: [] })
    answer.resolve(false)
    await settle()
    expect(page.state).toEqual({ on: true, ids: [B, D] })
  })

  it('session-basics 验收 24: select mode the user turned on again meanwhile is not overwritten by a late failure', async () => {
    const ticked = { on: true, ids: [B, D] }
    const page = holder(ticked)
    const late = Promise.withResolvers<boolean>()
    const { sink } = sinkOf(late.promise)
    await runBatchOf('mark-unread', ticked, sink, page.update)
    // 「选择」 pressed again while main is still working, one other row ticked.
    page.set({ on: true, ids: [C] })
    late.resolve(false)
    await settle()
    expect(page.state).toEqual({ on: true, ids: [C] })
  })

  it('session-basics 验收 24: nothing ticked asks for nothing', async () => {
    const page = holder(await startSelect())
    const { marks, asked, sink } = sinkOf(true)
    await runBatchOf('archive', page.state, sink, page.update)
    await runBatchOf('delete', page.state, sink, page.update)
    expect(marks).toEqual([])
    expect(asked).toEqual([])
    expect(page.state).toEqual({ on: true, ids: [] })
  })

  it('session-basics 验收 24: 450 ticked rows are all handed to the store, which sends 200, 200 and 50', async () => {
    const many = Array.from({ length: 450 }, (_, n) => sid(n + 1))
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [], next: null }),
      'session.mark': () => ok({ items: [] }),
    })
    const list = createSessionList(bridge)
    await list.start()
    const page = holder({ on: true, ids: many })
    const sink: BatchSink = {
      mark: (ids, patch) => list.mark(ids, patch),
      askDelete: () => {},
    }
    await runBatchOf('archive', page.state, sink, page.update)
    await settle()
    const sent = bridge.calls
      .filter((call) => call.channel === 'session.mark')
      .map((call) => (call.request as { sessionIds: string[] }).sessionIds)
    expect(sent.map((ids) => ids.length)).toEqual([200, 200, 50])
    expect(sent.flat()).toEqual(many)
  })
})

describe('session-basics 验收 25: a batch delete asks first and hears every answer', () => {
  it('session-basics 验收 25: 「删除」 opens the confirmation for the ticked rows and sets no mark; select mode stays until main answers', async () => {
    const ticked = { on: true, ids: [A, C] }
    const page = holder(ticked)
    const { marks, asked, sink } = sinkOf(true)
    await runBatchOf('delete', ticked, sink, page.update)
    expect(marks).toEqual([])
    expect(asked.map((one) => one.ids)).toEqual([[A, C]])
    expect(page.state).toEqual(ticked)
  })

  it('session-basics 验收 25: every answer to the box changes select mode: only the rows not deleted stay ticked, then none', async () => {
    const ticked = { on: true, ids: [A, B, C] }
    const page = holder(ticked)
    const { asked, sink } = sinkOf(true)
    await runBatchOf('delete', ticked, sink, page.update)
    // The first try: B did not go.
    asked[0]?.onAnswer([B])
    expect(page.state).toEqual({ on: true, ids: [B] })
    // The box asked again about B and it went.
    asked[0]?.onAnswer([])
    expect(page.state).toEqual({ on: false, ids: [] })
  })
})

// -------------------------------------------------------------------------------------------------
// What stands where the rows would be
// -------------------------------------------------------------------------------------------------

describe('session-basics 验收 25: where the focus goes when main answers a batch delete', () => {
  it('session-basics 验收 25: an answer that finds the box open puts the focus on 「选择」, wherever the focus was', async () => {
    expect(await deleteFocusOf({ someLeft: false, boxOpen: true, focusAtRisk: false })).toBe(
      'toggle',
    )
    expect(await deleteFocusOf({ someLeft: false, boxOpen: true, focusAtRisk: true })).toBe(
      'toggle',
    )
  })

  it('session-basics 验收 25: an answer after the user closed the box does not take the focus from where they are, unless it was lost with the bar', async () => {
    // Typing in the search box, or on a row, or in the sidebar: it stays there.
    expect(await deleteFocusOf({ someLeft: false, boxOpen: false, focusAtRisk: false })).toBe(
      'stay',
    )
    // On the button the end of select mode takes away, or on nothing: 「选择」 takes it.
    expect(await deleteFocusOf({ someLeft: false, boxOpen: false, focusAtRisk: true })).toBe(
      'toggle',
    )
  })

  it('session-basics 验收 25: when some were not deleted select mode stays and the focus is not moved', async () => {
    for (const boxOpen of [true, false]) {
      for (const focusAtRisk of [true, false]) {
        // oxlint-disable-next-line no-await-in-loop -- four small cases
        expect(await deleteFocusOf({ someLeft: true, boxOpen, focusAtRisk })).toBe('stay')
      }
    }
  })
})

describe('session-basics 验收 22: an empty tab is only said to be empty once the whole list has been read', () => {
  it('session-basics 验收 22: with every page read, a tab without a row says its own sentence', async () => {
    expect(await pageNotesOf('tab', { status: 'ready', more: 'done' })).toEqual({
      empty: true,
      noMatch: false,
      loading: false,
      failed: false,
    })
  })

  it('session-basics 验收 22: while the first or a later page is being read, nothing is said to be empty; the list says it is loading', async () => {
    for (const list of [
      { status: 'loading', more: 'loading' },
      { status: 'ready', more: 'loading' },
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one list state after another
      expect(await pageNotesOf('tab', list)).toEqual({
        empty: false,
        noMatch: false,
        loading: true,
        failed: false,
      })
    }
  })

  it('session-basics 验收 22: a page that failed to read says so and does not say the tab is empty', async () => {
    for (const list of [
      { status: 'failed', more: 'loading' },
      { status: 'ready', more: 'failed' },
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one list state after another
      expect(await pageNotesOf('tab', list)).toEqual({
        empty: false,
        noMatch: false,
        loading: false,
        failed: true,
      })
    }
  })

  it('session-basics 验收 23: no match among the rows read so far is said at once, loading or not', async () => {
    expect(await pageNotesOf('search', { status: 'ready', more: 'loading' })).toMatchObject({
      noMatch: true,
      empty: false,
    })
    expect(await pageNotesOf('search', { status: 'ready', more: 'done' })).toMatchObject({
      noMatch: true,
      empty: false,
    })
    expect(await pageNotesOf(null, { status: 'ready', more: 'done' })).toEqual({
      empty: false,
      noMatch: false,
      loading: false,
      failed: false,
    })
  })
})

// -------------------------------------------------------------------------------------------------
// Select mode over a search that hides a ticked row, and a row's menu 「选择」
// -------------------------------------------------------------------------------------------------

describe('session-basics 验收 24: the header over rows ticked and not drawn, and a row’s menu 「选择」', () => {
  it('session-basics 验收 24: a press on the header with every row drawn ticked unticks those and keeps a tick on a row not drawn', async () => {
    // A is ticked and not drawn (its row was renamed to something the search no longer matches).
    const selection = { on: true, ids: [A, B, D] }
    const shown = [B, D]
    expect(await headerCheckOf(selection, shown)).toBe('all')
    expect(await toggleHeader(selection, shown)).toEqual({ on: true, ids: [A] })
  })

  it('session-basics 验收 24: 「选择」 of a row’s menu turns select mode on with that row ticked', async () => {
    expect(await tickRowOf({ on: false, ids: [] }, B)).toEqual({ on: true, ids: [B] })
  })

  it('session-basics 验收 24: 「选择」 of a row’s menu in select mode adds that row and keeps the ticks already made', async () => {
    expect(await tickRowOf({ on: true, ids: [A, B] }, C)).toEqual({ on: true, ids: [A, B, C] })
    // A row already ticked stays ticked, once.
    expect(await tickRowOf({ on: true, ids: [A, B] }, B)).toEqual({ on: true, ids: [A, B] })
  })

  it('session-basics 验收 24: after a batch mark that went through, nothing changes; the late answer never undoes a select mode the user has on', async () => {
    const ticked = { on: true, ids: [A] }
    expect(await afterBatchMarkOf({ on: false, ids: [] }, ticked, true)).toEqual({
      on: false,
      ids: [],
    })
    expect(await afterBatchMarkOf({ on: false, ids: [] }, ticked, false)).toEqual(ticked)
    expect(await afterBatchMarkOf({ on: true, ids: [C] }, ticked, false)).toEqual({
      on: true,
      ids: [C],
    })
  })
})
