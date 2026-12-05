/**
 * Shared pieces for the session-basics segment 2 renderer tests (docs/features/session-basics,
 * §渲染端): the list data layer, the pure functions under `lib/`, and the row data they work on.
 *
 * Nothing here is a second implementation of anything under test. What it does hold is this file's
 * READING of the spec's names, because §渲染端 names the modules and some of the functions but gives
 * few signatures. Every guess is in one of the adapters below (`createListView`, `groupsOf`,
 * `titleOf`, `mergeInto`, `menuOf`, `shortcutOf`, `unreadOf`) and nowhere else; the implementer
 * adapts that one function if the code lands on other names or shapes. The behaviour the tests ask
 * of them is the spec's, not the adapter's.
 *
 * The modules are imported statically now that they exist, so that `vitest related <module>` reaches
 * the cases that use them (`--mutants` runs only those first); an export that is missing fails the one
 * case that asks for it.
 */
import type { SessionListItem } from '@tenon-app/contracts'
import * as libList from '../../src/renderer/src/lib/session-list.js'
import * as libMenu from '../../src/renderer/src/lib/session-menu.js'
import * as libUnread from '../../src/renderer/src/lib/unread.js'
import * as runtimeList from '../../src/renderer/src/runtime/session-list.js'

// -------------------------------------------------------------------------------------------------
// Rows
// -------------------------------------------------------------------------------------------------

export type ListRow = SessionListItem

/** A canonical session id; `n` is spelled in hex, so a failure names the same row on every run. */
export const sid = (n: number): string =>
  `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`

/** A list row as `session.list` answers it. Only what a case varies is given. */
export function row(
  n: number,
  fields: Partial<Omit<ListRow, 'sessionId'>> & { readonly activeAt: number },
): ListRow {
  return {
    sessionId: sid(n),
    title: null,
    firstText: `first text of ${String(n)}`,
    pinnedAt: null,
    archived: false,
    unread: false,
    ...fields,
  }
}

/** The ids of rows, in the order given. */
export const idsOf = (rows: readonly { readonly sessionId: string }[]): string[] =>
  rows.map((one) => one.sessionId)

// -------------------------------------------------------------------------------------------------
// Loading the modules
// -------------------------------------------------------------------------------------------------

const LIB_LIST = '../../src/renderer/src/lib/session-list.ts'
const LIB_MENU = '../../src/renderer/src/lib/session-menu.ts'
const LIB_UNREAD = '../../src/renderer/src/lib/unread.ts'
const RUNTIME_LIST = '../../src/renderer/src/runtime/session-list.ts'

const MODULES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  [LIB_LIST]: libList,
  [LIB_MENU]: libMenu,
  [LIB_UNREAD]: libUnread,
  [RUNTIME_LIST]: runtimeList,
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
// lib/session-list.ts
// -------------------------------------------------------------------------------------------------

/** What the sidebar's two groups and its footer are made of, as ids. */
export interface Groups {
  /** 「置顶」: pinned and not archived, newest pin first. */
  readonly pinned: readonly string[]
  /** 「最近」: not pinned, not archived, the 8 with the latest activity. */
  readonly recent: readonly string[]
  /** 「查看全部」 is drawn. */
  readonly viewAll: boolean
  /** Nothing to list at all: 「还没有对话」 (once loading is over). */
  readonly empty: boolean
}

/**
 * `sidebarGroups(rows)`: assumed to answer `{ pinned, recent, viewAll, empty }`, the first two as
 * lists of rows. `rows` is every row read so far, in any order.
 */
export async function groupsOf(rows: readonly ListRow[]): Promise<Groups> {
  const sidebarGroups = await exported<
    (rows: readonly ListRow[]) => {
      pinned: readonly ListRow[]
      recent: readonly ListRow[]
      viewAll: boolean
      empty: boolean
    }
  >(LIB_LIST, 'sidebarGroups')
  const groups = sidebarGroups(rows)
  return {
    pinned: idsOf(groups.pinned),
    recent: idsOf(groups.recent),
    viewAll: groups.viewAll,
    empty: groups.empty,
  }
}

/** What the sidebar's session section is made of while the all-sessions page is not there yet. */
export type SidebarBody = 'loading' | 'failed' | 'groups' | 'empty' | 'archived'

/**
 * `sidebarBody(status, rows)`: assumed to take the list's status and the rows read so far and answer
 * what the section draws: the loading line, the failed line with 「重试」, the two groups, 「还没有对话」
 * (no row at all), or only the heading (every row archived).
 */
export async function bodyOf(
  status: 'loading' | 'failed' | 'ready',
  rows: readonly ListRow[],
): Promise<SidebarBody> {
  const sidebarGroups = await exported<(rows: readonly ListRow[]) => unknown>(
    LIB_LIST,
    'sidebarGroups',
  )
  const sidebarBody = await exported<(status: string, groups: unknown) => SidebarBody>(
    LIB_LIST,
    'sidebarBody',
  )
  return sidebarBody(status, sidebarGroups(rows))
}

/**
 * `rowTitle(row, locale, untitled)`: the title a row shows: the name the user gave it, else the first
 * sentence of `firstText` (as `lib/session-title.ts` cuts it), else `untitled` (the catalogue's
 * 「未命名对话」, which the caller translates).
 */
export async function titleOf(
  one: Pick<ListRow, 'title' | 'firstText'>,
  locale: string,
  untitled: string,
): Promise<string> {
  const rowTitle = await exported<
    (row: Pick<ListRow, 'title' | 'firstText'>, locale: string, untitled: string) => string
  >(LIB_LIST, 'rowTitle')
  return rowTitle(one, locale, untitled)
}

/**
 * The time a row was last changed in this window by the user. §渲染端 says 「行带本地改动时刻」 and gives
 * no name; this is the one place that reads it.
 */
export const LOCAL_CHANGE_FIELD = 'changedAt'

/** A row with a local change made at `at`. */
export const changedLocally = (one: ListRow, at: number): ListRow =>
  ({ ...one, [LOCAL_CHANGE_FIELD]: at }) as ListRow

export interface MergeContext {
  /** When the re-read that brought `page` began. */
  readonly startedAt: number
  /** Ids a delete is under way for. */
  readonly deleting: readonly string[]
  /** Ids this window deleted. */
  readonly deleted: readonly string[]
}

/**
 * `mergePage(rows, page, { startedAt, deleting, deleted })`: `rows` is what the window holds, `page`
 * the rows a re-read of the first page brought, `deleting` and `deleted` sets of ids. Answers the
 * rows after the merge, newest activity first.
 */
export async function mergeInto(
  rows: readonly ListRow[],
  page: readonly ListRow[],
  context: MergeContext,
): Promise<ListRow[]> {
  const mergePage = await exported<
    (
      rows: readonly ListRow[],
      page: readonly ListRow[],
      context: {
        startedAt: number
        deleting: ReadonlySet<string>
        deleted: ReadonlySet<string>
      },
    ) => ListRow[]
  >(LIB_LIST, 'mergePage')
  return mergePage(rows, page, {
    startedAt: context.startedAt,
    deleting: new Set(context.deleting),
    deleted: new Set(context.deleted),
  })
}

// -------------------------------------------------------------------------------------------------
// lib/session-menu.ts
// -------------------------------------------------------------------------------------------------

/** Where a menu is opened: a sidebar row, a row of the all-sessions page, the top bar's ▾. */
export type MenuWhere = 'sidebar' | 'page' | 'topbar'

/**
 * The actions a menu item stands for. `mark-unread` and `mark-read`, `pin` and `unpin`, `archive`
 * and `unarchive` are the two faces of one item: the label swaps with the row's state (§行菜单与快捷
 * 键). `delete` only opens the confirmation. Spelled out here so that a test names an action by a
 * literal.
 */
export type MenuAction =
  | 'mark-unread'
  | 'mark-read'
  | 'pin'
  | 'unpin'
  | 'rename'
  | 'archive'
  | 'unarchive'
  | 'delete'
  | 'select'

export interface MenuEntry {
  readonly action: MenuAction
  /** The shortcut shown beside the item, upper case; null when it has none. */
  readonly key: 'U' | 'P' | 'R' | 'A' | 'D' | null
}

/** What a menu is opened for: the row's state. */
export type MenuRow = Pick<ListRow, 'archived' | 'unread'> & { readonly pinnedAt: number | null }

/**
 * `menuItems(where, row)`: assumed to answer the menu as sections, each a list of items with an
 * `action` and a `key`. The dividing lines of the spec's table (｜) are the section boundaries.
 */
export async function menuOf(where: MenuWhere, one: MenuRow): Promise<MenuEntry[][]> {
  const menuItems = await exported<
    (
      where: MenuWhere,
      row: MenuRow,
    ) => readonly (readonly { action: MenuAction; key: string | null }[])[]
  >(LIB_MENU, 'menuItems')
  return menuItems(where, one).map((section) =>
    section.map((item) => ({ action: item.action, key: item.key as MenuEntry['key'] })),
  )
}

/** A key press as `shortcutAction` reads it: the fields of a `KeyboardEvent` it looks at. */
export interface Press {
  readonly key: string
  readonly shiftKey?: boolean
  readonly metaKey?: boolean
  readonly ctrlKey?: boolean
  readonly altKey?: boolean
  /** The key is being held down: this keydown is an auto-repeat, not a new press. */
  readonly repeat?: boolean
}

export interface ShortcutContext {
  /** The press went to a text field (the composer, a rename box, the search box). */
  readonly typing?: boolean
  /** The all-sessions page is in select mode. */
  readonly selecting?: boolean
}

/**
 * `shortcutAction(press, where, row, context)`: the action a single key stands for in this menu, or
 * null when it stands for nothing there (a letter the menu has no item for, a modifier held, typing,
 * select mode).
 */
export async function shortcutOf(
  press: Press,
  where: MenuWhere,
  one: MenuRow,
  context: ShortcutContext = {},
): Promise<MenuAction | null> {
  const shortcutAction = await exported<
    (
      press: Required<Press>,
      where: MenuWhere,
      row: MenuRow,
      context: Required<ShortcutContext>,
    ) => MenuAction | null
  >(LIB_MENU, 'shortcutAction')
  return shortcutAction(
    {
      key: press.key,
      shiftKey: press.shiftKey ?? false,
      metaKey: press.metaKey ?? false,
      ctrlKey: press.ctrlKey ?? false,
      altKey: press.altKey ?? false,
      repeat: press.repeat ?? false,
    },
    where,
    one,
    { typing: context.typing ?? false, selecting: context.selecting ?? false },
  )
}

/**
 * `shortcutKeys(where, row)`: the keys of the menu's items as `aria-keyshortcuts` writes them: the
 * letters in the menu's order, lower case (what `KeyboardEvent.key` is without Shift), separated by
 * one space; an item with no key (选择) adds none.
 */
export async function shortcutKeysOf(where: MenuWhere, one: MenuRow): Promise<string> {
  const shortcutKeys = await exported<(where: MenuWhere, row: MenuRow) => string>(
    LIB_MENU,
    'shortcutKeys',
  )
  return shortcutKeys(where, one)
}

// -------------------------------------------------------------------------------------------------
// lib/unread.ts
// -------------------------------------------------------------------------------------------------

/** What happened that may change a session's unread mark. */
export type UnreadEvent =
  /** A root session's Run ended (done, error, or stopped to wait for an approval). */
  | { readonly type: 'run-ended'; readonly sessionId: string }
  /** The user opened this session (the message area now shows it). */
  | { readonly type: 'opened'; readonly sessionId: string }
  /** The window came back to the foreground. */
  | { readonly type: 'returned' }

/** What the window looks like when it happens. */
export interface UnreadView {
  /** The window has focus. */
  readonly focused: boolean
  /** The session the message area shows. */
  readonly shown: string
  /** The all-sessions page is open over the message area. */
  readonly listOpen: boolean
  /** The ids of the sessions that are unread now. */
  readonly unread: readonly string[]
}

/** One `session.mark` the event asks for: `unread` is the value to set. */
export interface UnreadMark {
  readonly sessionId: string
  readonly unread: boolean
}

/**
 * `unreadAction(event, view)`: the one mark the event calls for, or null for none. §渲染端 puts the
 * rule in `lib/unread.ts` and names no function; this is the shape it is asked in.
 */
export async function unreadOf(event: UnreadEvent, view: UnreadView): Promise<UnreadMark | null> {
  const unreadAction = await exported<
    (
      event: UnreadEvent,
      view: {
        focused: boolean
        shown: string
        listOpen: boolean
        unread: ReadonlySet<string>
      },
    ) => UnreadMark | null
  >(LIB_UNREAD, 'unreadAction')
  return unreadAction(event, {
    focused: view.focused,
    shown: view.shown,
    listOpen: view.listOpen,
    unread: new Set(view.unread),
  })
}

// -------------------------------------------------------------------------------------------------
// runtime/session-list.ts
// -------------------------------------------------------------------------------------------------

/** The part of `window.tenon` the list reads through: what `invokeRoute` takes. */
export interface ListBridge {
  invoke(channel: string, request: unknown): Promise<unknown>
}

export interface ListSnapshot {
  /** The first page: being read, failed (「会话列表没读出来」), or read. */
  readonly status: 'loading' | 'failed' | 'ready'
  /** The pages after it: being read, one failed (「重试」 reads on from it), or all read. */
  readonly more: 'loading' | 'failed' | 'done'
  /** Everything read so far. */
  readonly rows: readonly ListRow[]
}

export interface ListView {
  /** Opens the list: first page, then the rest in the background. Does not wait for the rest. */
  start(): Promise<void>
  /** 「重试」: from the first page when it failed, from the failed page when a later one did. */
  retry(): Promise<void>
  snapshot(): ListSnapshot
}

/**
 * `createSessionList(bridge)` of `runtime/session-list.ts`, assumed to answer an object with
 * `start()`, `retry()` and `getSnapshot()`; the snapshot is assumed to carry `status`, `more` and
 * `rows` as `ListSnapshot` says.
 */
export async function createListView(bridge: ListBridge): Promise<ListView> {
  const createSessionList = await exported<
    (bridge: ListBridge) => {
      start(): Promise<void>
      retry(): Promise<void>
      getSnapshot(): ListSnapshot
    }
  >(RUNTIME_LIST, 'createSessionList')
  const list = createSessionList(bridge)
  return {
    start: () => list.start(),
    retry: () => list.retry(),
    snapshot: () => list.getSnapshot(),
  }
}

/** A page of `session.list` the fake answers: the rows, and where the next page starts. */
export interface FakePage {
  readonly items: readonly ListRow[]
  /** The cursor the answer carries: the last row of the page, or null for the last page. */
  readonly next: { readonly activeAt: number; readonly sessionId: string } | null
}

export interface FakeListBridge extends ListBridge {
  /** Every `session.list` request received, in order. */
  readonly requests: { limit: number; after?: { activeAt: number; sessionId: string } }[]
  /** Settles the nth (0-based) request: with a page, or with a failure when given null. */
  answer(n: number, page: FakePage | null): void
}

/**
 * A bridge whose `session.list` answers only when a test says so, so that a case can look at the
 * window while a page is still on its way. It answers like main does: the envelope `invokeRoute`
 * validates, `{ ok: true, data: { items, next } }`, or `{ ok: false, error }` for a failed page.
 */
export function fakeListBridge(): FakeListBridge {
  const waiting: Array<PromiseWithResolvers<unknown>> = []
  const requests: FakeListBridge['requests'] = []
  return {
    requests,
    invoke(channel, request) {
      if (channel !== 'session.list') {
        return Promise.reject(new Error(`unexpected route ${channel}`))
      }
      requests.push(request as FakeListBridge['requests'][number])
      const pending = Promise.withResolvers<unknown>()
      waiting.push(pending)
      return pending.promise
    },
    answer(n, page) {
      const pending = waiting[n]
      if (pending === undefined) throw new Error(`session.list request ${String(n)} was not made`)
      pending.resolve(
        page === null
          ? { ok: false, error: { code: 'handler-failed', message: 'session.list failed' } }
          : { ok: true, data: { items: [...page.items], next: page.next } },
      )
    },
  }
}

/** Lets what a settled answer started run: a few turns of the event loop. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    // oxlint-disable-next-line no-await-in-loop -- each turn lets the previous one's follow-ups run
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
  }
}
