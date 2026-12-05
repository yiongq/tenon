/**
 * Shared pieces for the session-basics segment 3 review-round-1 cases (docs/features/session-basics,
 * §全部会话页): what the page decides, written out as functions so a unit case can reach it: the order
 * Esc takes, what a press on a row of the open session does, where the focus goes when the page closes,
 * what a batch does to select mode and to `session.mark`, and what stands where the rows would be.
 *
 * Like support/session-basics-page.ts, the modules are imported statically (so that `vitest related
 * <module>` reaches the cases that use them); an export that is missing fails the one case that asks
 * for it. The shapes below are the contract the cases hold the code to:
 *
 *   lib/session-page.ts (new module)
 *     escStep({ searchFocused, selecting, popupOpen? }):
 *       'popup' | 'close-search' | 'leave-select' | 'close-page'   (popupOpen: review round 2)
 *     rowPress(sessionId, shown, pageOpen): 'switch' | 'return' | 'nothing'
 *     pageCloseFocus({ row, viewAll }): 'row' | 'view-all' | 'composer'
 *     afterBatchMark(current, ticked, ok): Selection
 *     runBatch(action, picks, sink, update): void
 *     pageNotes(empty, list): { empty, noMatch, loading, failed }
 *     deleteFocus({ someLeft, boxOpen, focusAtRisk }): 'toggle' | 'stay'   (review round 2)
 *   lib/session-select.ts (new export)
 *     tickRow(selection, id): Selection
 */
import * as libPage from '../../src/renderer/src/lib/session-page.js'
import * as libSelect from '../../src/renderer/src/lib/session-select.js'
import type { BatchAction, Selection } from './session-basics-page.js'

const LIB_PAGE = '../../src/renderer/src/lib/session-page.ts'
const LIB_SELECT = '../../src/renderer/src/lib/session-select.ts'

const MODULES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  [LIB_PAGE]: libPage,
  [LIB_SELECT]: libSelect,
}

/** The module behind each path above: imported statically (see the head of this file). */
function exported<T>(path: string, name: string): Promise<T> {
  const found = MODULES[path]?.[name]
  if (typeof found !== 'function') {
    return Promise.reject(new Error(`${path} does not export ${name}`))
  }
  return Promise.resolve(found as T)
}

export type EscStep = 'popup' | 'close-search' | 'leave-select' | 'close-page'

/**
 * What Esc does on the page. A menu or a box drawn over it is not inside it and takes its own Esc; a
 * tooltip or a menu opened by one of the page's own buttons (`popupOpen`) takes it too, and the page
 * does nothing. Else: in the search box it puts the search away; else it leaves select mode; else it
 * closes the page.
 */
export async function escStepOf(on: {
  searchFocused: boolean
  selecting: boolean
  popupOpen?: boolean
}): Promise<EscStep> {
  return (
    await exported<
      (on: { searchFocused: boolean; selecting: boolean; popupOpen?: boolean }) => EscStep
    >(LIB_PAGE, 'escStep')
  )(on)
}

export type RowPressStep = 'switch' | 'return' | 'nothing'

/**
 * A press on a row of the page: another session moves the window; the session on screen, with the
 * page open, only returns to it (and reads it); with no page open there is nothing to do.
 */
export async function rowPressOf(
  sessionId: string,
  shown: string,
  pageOpen: boolean,
): Promise<RowPressStep> {
  return (
    await exported<(id: string, shown: string, open: boolean) => RowPressStep>(LIB_PAGE, 'rowPress')
  )(sessionId, shown, pageOpen)
}

export type PageCloseTarget = 'row' | 'view-all' | 'composer'

/**
 * Where the keyboard focus goes when the page is put away: the sidebar's row of the session on screen,
 * else 「查看全部」, else the message box.
 */
export async function pageCloseFocusOf(has: {
  row: boolean
  viewAll: boolean
}): Promise<PageCloseTarget> {
  return (
    await exported<(has: { row: boolean; viewAll: boolean }) => PageCloseTarget>(
      LIB_PAGE,
      'pageCloseFocus',
    )
  )(has)
}

/** `afterBatchMark(current, ticked, ok)`: select mode once `session.mark` answered the batch. */
export async function afterBatchMarkOf(
  current: Selection,
  ticked: Selection,
  ok: boolean,
): Promise<Selection> {
  return (
    await exported<(current: Selection, ticked: Selection, ok: boolean) => Selection>(
      LIB_PAGE,
      'afterBatchMark',
    )
  )(current, ticked, ok)
}

/** What a batch reaches: `session.mark` (the store, 200 at a time) and the delete confirmation. */
export interface BatchSink {
  mark(ids: readonly string[], patch: Record<string, boolean>): Promise<boolean>
  askDelete(ids: readonly string[], onAnswer: (failed: readonly string[]) => void): void
}

/**
 * `runBatch(action, picks, sink, update)`: a batch button was pressed with `picks` ticked. `update`
 * applies a change to the page's selection, as `setState` does.
 */
export async function runBatchOf(
  action: BatchAction,
  picks: Selection,
  sink: BatchSink,
  update: (change: (current: Selection) => Selection) => void,
): Promise<void> {
  const run = await exported<
    (
      action: BatchAction,
      picks: Selection,
      sink: BatchSink,
      update: (change: (current: Selection) => Selection) => void,
    ) => void
  >(LIB_PAGE, 'runBatch')
  run(action, picks, sink, update)
}

/** What the page says where the rows would be, and at the end of the list. */
export interface PageNotes {
  /** The tab's own sentence: 「还没有对话」 or 「还没有归档的会话」. */
  readonly empty: boolean
  /** 「没有标题含“…”的会话」. */
  readonly noMatch: boolean
  /** 「正在加载…」: the first page or a later one is being read. */
  readonly loading: boolean
  /** 「会话列表没读出来」 with 「重试」. */
  readonly failed: boolean
}

export interface ListState {
  readonly status: 'loading' | 'failed' | 'ready'
  readonly more: 'loading' | 'failed' | 'done'
}

export async function pageNotesOf(
  empty: 'tab' | 'search' | null,
  list: ListState,
): Promise<PageNotes> {
  return (
    await exported<(empty: 'tab' | 'search' | null, list: ListState) => PageNotes>(
      LIB_PAGE,
      'pageNotes',
    )
  )(empty, list)
}

/** `tickRow(selection, id)`: 「选择」 of a row's menu: select mode on, that row ticked, others kept. */
export async function tickRowOf(selection: Selection, id: string): Promise<Selection> {
  return (await exported<(sel: Selection, id: string) => Selection>(LIB_SELECT, 'tickRow'))(
    selection,
    id,
  )
}

export type DeleteFocusStep = 'toggle' | 'stay'

/**
 * Where the focus goes once main answered a batch delete the page asked for. `someLeft`: main did not
 * delete all of them (select mode stays, the focus is not moved). `boxOpen`: the confirmation was still
 * open when the answer came (its end hands the focus back, so 「选择」 takes it). `focusAtRisk`: the
 * focus is on a button the end of select mode takes away, or on nothing. A box the user closed has
 * made the answer late news: the focus is wherever the user is now and stays there unless it is lost.
 */
export async function deleteFocusOf(on: {
  someLeft: boolean
  boxOpen: boolean
  focusAtRisk: boolean
}): Promise<DeleteFocusStep> {
  return (
    await exported<
      (on: { someLeft: boolean; boxOpen: boolean; focusAtRisk: boolean }) => DeleteFocusStep
    >(LIB_PAGE, 'deleteFocus')
  )(on)
}
