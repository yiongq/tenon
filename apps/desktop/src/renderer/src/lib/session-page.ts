import type { MarkPatch } from './session-list'
import { afterBatchDelete, batchPatch, stopSelect } from './session-select'
import type { BatchAction, Selection } from './session-select'

/**
 * What the all-sessions page decides (spec session-basics §全部会话页), as functions of what it sees,
 * so that the rules which no screen would show a mutation of can be checked: the way out of the page,
 * the focus it gives back, what a batch does to select mode and to the requests, and what is said
 * where the rows would be while the list is still being read.
 */

/**
 * What Esc does on the page, once no menu and no box is open (those are not inside it, and take their
 * own). `popup`: nothing, the Esc is a popup's.
 */
export type EscStep = 'popup' | 'close-search' | 'leave-select' | 'close-page'

/**
 * Esc goes one layer at a time. A tooltip or a menu that one of the page's own buttons opened
 * (`popupOpen`) takes it first: its handler closes it, and the page must not also act on the same key.
 * Then, in the search box it puts the search away; else, in select mode, it leaves select mode; else it
 * closes the page and returns to the session on screen.
 */
export function escStep(on: {
  readonly searchFocused: boolean
  readonly selecting: boolean
  readonly popupOpen?: boolean
}): EscStep {
  if (on.popupOpen === true) return 'popup'
  if (on.searchFocused) return 'close-search'
  if (on.selecting) return 'leave-select'
  return 'close-page'
}

/** What a press on a row of the page does. */
export type RowPressStep = 'switch' | 'return' | 'nothing'

/**
 * A row of another session moves the window to it (through the leave question). The row of the session
 * on screen, with the page over it, only returns to it and reads it (a Run that ended behind the page
 * left it unread); with no page there is nothing to do.
 */
export function rowPress(sessionId: string, shown: string, pageOpen: boolean): RowPressStep {
  if (sessionId !== shown) return 'switch'
  return pageOpen ? 'return' : 'nothing'
}

/** Where the keyboard focus goes when the page is put away. */
export type PageCloseTarget = 'row' | 'view-all' | 'composer'

/**
 * The page the focus was on is gone: it goes to the sidebar's row of the session on screen, else to
 * 「查看全部」 (which opened the page), else to the message box. `pointer`: a pointer's press on a row
 * put the page away (row-click-focus), and the user is about to write, so it goes to the message box.
 * 「返回」, Esc and a row opened with a key leave it out.
 */
export function pageCloseFocus(has: {
  readonly row: boolean
  readonly viewAll: boolean
  readonly pointer?: boolean
}): PageCloseTarget {
  if (has.pointer === true) return 'composer'
  if (has.row) return 'row'
  if (has.viewAll) return 'view-all'
  return 'composer'
}

/**
 * Select mode once `session.mark` answered a batch. A batch ends select mode at once, with the rows
 * changed on screen; when main did not take it the rows go back and so does select mode, with the same
 * rows ticked, unless the user turned select mode on again meanwhile.
 */
export function afterBatchMark(current: Selection, ticked: Selection, ok: boolean): Selection {
  return ok || current.on ? current : ticked
}

/** What a batch reaches: the window's list (`session.mark`, 200 at a time) and the delete confirmation. */
export interface BatchSink {
  mark(ids: readonly string[], patch: MarkPatch): Promise<boolean>
  askDelete(ids: readonly string[], onAnswer: (failed: readonly string[]) => void): void
}

/**
 * A batch button was pressed with `picks` ticked; `update` applies a change to the page's selection.
 * A mark is asked for all of them (the store cuts it in batches of 200) and select mode ends at once;
 * 「删除」 opens the confirmation instead, and select mode follows what main answers to it.
 */
export function runBatch(
  action: BatchAction,
  picks: Selection,
  sink: BatchSink,
  update: (change: (current: Selection) => Selection) => void,
): void {
  if (picks.ids.length === 0) return
  const patch = batchPatch(action)
  if (patch === null) {
    sink.askDelete([...picks.ids], (failed) =>
      update((current) => afterBatchDelete(current, failed)),
    )
    return
  }
  update(() => stopSelect())
  void sink.mark(picks.ids, patch).then((ok) => {
    update((current) => afterBatchMark(current, picks, ok))
  })
}

/** Where the keyboard focus goes once main answered a batch delete the page asked for. */
export type DeleteFocusStep = 'toggle' | 'stay'

/**
 * `someLeft`: main did not delete all of them; select mode stays and the focus is not moved. `boxOpen`:
 * the confirmation was still open when the answer came, so its end hands the focus back and 「选择」
 * takes it. If the user had closed it, the answer is late news: the focus is wherever they are now
 * (typing in the search box, in the sidebar) and stays there, unless it was on a button the end of
 * select mode takes away, or on nothing (`focusAtRisk`).
 */
export function deleteFocus(on: {
  readonly someLeft: boolean
  readonly boxOpen: boolean
  readonly focusAtRisk: boolean
}): DeleteFocusStep {
  if (on.someLeft) return 'stay'
  return on.boxOpen || on.focusAtRisk ? 'toggle' : 'stay'
}

/** What the page says where the rows would be, and at the end of the list. */
export interface PageNotes {
  /** The tab's own sentence: 「还没有对话」 or 「还没有归档的会话」. */
  readonly empty: boolean
  /** 「没有标题含“…”的会话」. */
  readonly noMatch: boolean
  /** 「正在加载…」. */
  readonly loading: boolean
  /** 「会话列表没读出来」 with 「重试」. */
  readonly failed: boolean
}

/**
 * `empty` is what `pageView` found for the tab and the search word. A later page may hold the rows of a
 * tab that has none yet, so the tab is only said to be empty once every page has been read; the search
 * only looks at the rows read so far (验收 23), so it says at once that none matches.
 */
export function pageNotes(
  empty: 'tab' | 'search' | null,
  list: {
    readonly status: 'loading' | 'failed' | 'ready'
    readonly more: 'loading' | 'failed' | 'done'
  },
): PageNotes {
  const settled = list.status === 'ready' && list.more === 'done'
  return {
    empty: empty === 'tab' && settled,
    noMatch: empty === 'search',
    loading: list.status === 'loading' || (list.status === 'ready' && list.more === 'loading'),
    failed: list.status === 'failed' || (list.status === 'ready' && list.more === 'failed'),
  }
}
