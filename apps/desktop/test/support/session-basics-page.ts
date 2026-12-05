/**
 * Shared pieces for the session-basics segment 3 renderer tests (docs/features/session-basics,
 * §全部会话页): the rows of one tab, the title search, what an empty page says, and the select mode's
 * state machine with the batch buttons.
 *
 * Nothing here is a second implementation of anything under test. §渲染端 names the modules and a few
 * of the functions (`tabRows`, `matchTitle` of `lib/session-list.ts`, and a `lib/session-select.ts`)
 * and gives no signatures, so the shapes are this file's READING of the spec. They are written out
 * here, once, as the contract the implementer builds to; every guess lives in the adapters below and
 * nowhere else, so that if the code lands on other names the one adapter is changed. What the tests ask
 * of them is the spec's, not the adapters'.
 *
 * The modules are imported statically now that they exist, so that `vitest related <module>` reaches the
 * cases that use them (`--mutants` runs only those first); an export that is missing fails the one case
 * that asks for it.
 *
 *   lib/session-list.ts (new exports)
 *     type PageTab = 'active' | 'archived'                  「进行中」 | 「已归档」
 *     tabRows(rows, tab): ListRow[]
 *     matchTitle(row, query, locale, untitled): boolean
 *     pageView(rows, tab, query, locale, untitled): { rows, empty, canSelect }
 *   lib/session-select.ts (new module)
 *     type Selection = { on: boolean; ids: readonly string[] }
 *     startSelect(firstId?), stopSelect(), toggleRow(sel, id), headerCheck(sel, visibleIds),
 *     toggleHeader(sel, visibleIds), clearPicks(sel), batchButtons(tab, sel), batchPatch(action),
 *     afterBatchDelete(sel, failed)
 */
import * as libList from '../../src/renderer/src/lib/session-list.js'
import * as libSelect from '../../src/renderer/src/lib/session-select.js'
import type { ListRow } from './session-basics-ui.js'

const LIB_LIST = '../../src/renderer/src/lib/session-list.ts'
const LIB_SELECT = '../../src/renderer/src/lib/session-select.ts'

const MODULES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  [LIB_LIST]: libList,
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

// -------------------------------------------------------------------------------------------------
// lib/session-list.ts: the page's rows
// -------------------------------------------------------------------------------------------------

/** The page's two tabs: 「进行中」 (not archived) and 「已归档」. */
export type PageTab = 'active' | 'archived'

/** What `matchTitle` and `pageView` are told the interface language is, unless a case says other. */
export const ZH = { locale: 'zh-CN', untitled: '未命名对话' } as const
export const EN = { locale: 'en', untitled: 'Untitled chat' } as const

/**
 * `tabRows(rows, tab)`: the rows of one tab, newest activity first (equal times by session id). The
 * 「进行中」 tab is every row that is not archived, a pinned one among the others and not grouped
 * (§全部会话页 and decisions.md: the page is for finding, the pinned ones are in the sidebar).
 */
export async function tabRowsOf(rows: readonly ListRow[], tab: PageTab): Promise<ListRow[]> {
  const tabRows = await exported<(rows: readonly ListRow[], tab: PageTab) => ListRow[]>(
    LIB_LIST,
    'tabRows',
  )
  return tabRows(rows, tab)
}

/**
 * `matchTitle(row, query, locale, untitled)`: whether the title the row SHOWS (the name the user gave
 * it, else the first sentence of its first text, else `untitled`; `rowTitle`) contains `query`, any
 * case. An empty query matches every row. Nothing but the shown title is looked at.
 */
export async function matchesTitle(
  one: Pick<ListRow, 'title' | 'firstText'>,
  query: string,
  language: { readonly locale: string; readonly untitled: string } = ZH,
): Promise<boolean> {
  const matchTitle = await exported<
    (
      row: Pick<ListRow, 'title' | 'firstText'>,
      query: string,
      locale: string,
      untitled: string,
    ) => boolean
  >(LIB_LIST, 'matchTitle')
  return matchTitle(one, query, language.locale, language.untitled)
}

/** What the page draws for a tab, a search word and the rows read so far. */
export interface View {
  /** The ids of the rows drawn: the tab's rows that match the query, newest first. */
  readonly ids: readonly string[]
  /**
   * What stands where the rows would be: `tab` when the tab has no row at all (the tab's own sentence,
   * 「还没有对话」 or 「还没有归档的会话」, whatever the query), `search` when it has rows and none
   * matches (「没有标题含“…”的会话」), null when there are rows to draw.
   */
  readonly empty: 'tab' | 'search' | null
  /** 「选择」 is drawn: the tab has any row, not looking at the query. */
  readonly canSelect: boolean
}

/**
 * `pageView(rows, tab, query, locale, untitled)`: answers `{ rows, empty, canSelect }`, `rows` being
 * the rows drawn; this adapter turns them into ids.
 */
export async function viewOf(
  rows: readonly ListRow[],
  tab: PageTab,
  query: string,
  language: { readonly locale: string; readonly untitled: string } = ZH,
): Promise<View> {
  const pageView = await exported<
    (
      rows: readonly ListRow[],
      tab: PageTab,
      query: string,
      locale: string,
      untitled: string,
    ) => {
      rows: readonly { sessionId: string }[]
      empty: 'tab' | 'search' | null
      canSelect: boolean
    }
  >(LIB_LIST, 'pageView')
  const view = pageView(rows, tab, query, language.locale, language.untitled)
  return {
    ids: view.rows.map((one) => one.sessionId),
    empty: view.empty,
    canSelect: view.canSelect,
  }
}

// -------------------------------------------------------------------------------------------------
// lib/session-select.ts: select mode
// -------------------------------------------------------------------------------------------------

/**
 * Select mode as a value: whether it is on, and the ids ticked, in the order they were ticked (the
 * order a batch is cut in). Exactly these two fields.
 */
export interface Selection {
  readonly on: boolean
  readonly ids: readonly string[]
}

/** The three faces of the header checkbox: nothing ticked, some of the visible rows, all of them. */
export type HeaderCheck = 'none' | 'some' | 'all'

/** The batch buttons' actions; `delete` opens the confirmation, the others set a mark. */
export type BatchAction = 'pin' | 'mark-unread' | 'archive' | 'unarchive' | 'delete'

export interface BatchButton {
  readonly action: BatchAction
  /** At 0 ticked the button cannot be pressed. */
  readonly enabled: boolean
}

/** What `session.mark` is asked besides the ids. */
export interface Patch {
  readonly pinned?: boolean
  readonly unread?: boolean
  readonly archived?: boolean
}

/** `startSelect(firstId?)`: 「选择」 turns select mode on; from a row's menu it ticks that row. */
export async function startSelect(firstId?: string): Promise<Selection> {
  const start = await exported<(first?: string) => Selection>(LIB_SELECT, 'startSelect')
  return firstId === undefined ? start() : start(firstId)
}

/** `stopSelect()`: ×, Esc, or a batch that went through: off, nothing ticked. */
export async function stopSelect(): Promise<Selection> {
  return (await exported<() => Selection>(LIB_SELECT, 'stopSelect'))()
}

/** `toggleRow(selection, id)`: a press on a row while select mode is on ticks it, or unticks it. */
export async function toggleRow(selection: Selection, id: string): Promise<Selection> {
  return (await exported<(sel: Selection, id: string) => Selection>(LIB_SELECT, 'toggleRow'))(
    selection,
    id,
  )
}

/** `headerCheck(selection, visibleIds)`: how the header checkbox looks over the rows that are drawn. */
export async function headerCheckOf(
  selection: Selection,
  visibleIds: readonly string[],
): Promise<HeaderCheck> {
  return (
    await exported<(sel: Selection, visible: readonly string[]) => HeaderCheck>(
      LIB_SELECT,
      'headerCheck',
    )
  )(selection, visibleIds)
}

/**
 * `toggleHeader(selection, visibleIds)`: a press on the header checkbox: with none or some of the
 * visible rows ticked, all of them; with all of them, none of them.
 */
export async function toggleHeader(
  selection: Selection,
  visibleIds: readonly string[],
): Promise<Selection> {
  return (
    await exported<(sel: Selection, visible: readonly string[]) => Selection>(
      LIB_SELECT,
      'toggleHeader',
    )
  )(selection, visibleIds)
}

/** `clearPicks(selection)`: the tab or the search word changed: nothing ticked, select mode as it was. */
export async function clearPicks(selection: Selection): Promise<Selection> {
  return (await exported<(sel: Selection) => Selection>(LIB_SELECT, 'clearPicks'))(selection)
}

/** `batchButtons(tab, selection)`: the row of icon buttons, left to right, and which can be pressed. */
export async function batchButtonsOf(tab: PageTab, selection: Selection): Promise<BatchButton[]> {
  return (
    await exported<(tab: PageTab, sel: Selection) => readonly BatchButton[]>(
      LIB_SELECT,
      'batchButtons',
    )
  )(tab, selection).map((button) => ({ action: button.action, enabled: button.enabled }))
}

/**
 * `batchPatch(action)`: what a batch button sets, as `session.mark` takes it: always a value to set,
 * never a flip. `delete` is no mark: null.
 */
export async function patchOf(action: BatchAction): Promise<Patch | null> {
  return (await exported<(action: BatchAction) => Patch | null>(LIB_SELECT, 'batchPatch'))(action)
}

/**
 * `afterBatchDelete(selection, failed)`: select mode after a batch delete came back: off when all of
 * it went; on, with only the sessions that were not deleted ticked, when some did not.
 */
export async function afterBatchDelete(
  selection: Selection,
  failed: readonly string[],
): Promise<Selection> {
  return (
    await exported<(sel: Selection, failed: readonly string[]) => Selection>(
      LIB_SELECT,
      'afterBatchDelete',
    )
  )(selection, failed)
}
