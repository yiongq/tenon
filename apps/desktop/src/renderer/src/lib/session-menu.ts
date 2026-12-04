import type { SessionListItem } from '@tenon-app/contracts'

/** Where a menu opens: a sidebar row, a row of the all-sessions page, the top bar's ▾. */
export type MenuWhere = 'sidebar' | 'page' | 'topbar'

/**
 * What a menu item stands for. 「标为未读 / 标为已读」, 「置顶 / 取消置顶」 and 「归档 / 取消归档」 are the
 * two faces of one item, swapped by the row's state. `delete` only opens the confirmation, and
 * `select` (the all-sessions page's, no key) enters select mode.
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

export type MenuKey = 'U' | 'P' | 'R' | 'A' | 'D'

export interface MenuItem {
  readonly action: MenuAction
  /** The single key that does it, shown beside the item; null for the item with none. */
  readonly key: MenuKey | null
}

/** What a menu needs to know of the row it opens on. */
export type MenuRow = Pick<SessionListItem, 'archived' | 'unread' | 'pinnedAt'>

/**
 * The menu as sections (the spec's ｜ between them), each a list of items (§行菜单与快捷键):
 *
 * - a row that is not archived: 标为未读 U ｜ 置顶 P · 改名 R ｜ 归档 A · 删除 D
 * - an archived row: 标为未读 U ｜ 改名 R ｜ 取消归档 A · 删除 D (no pin: an archived session has none)
 * - the top bar's ▾: the same without the first section (a session on show is not marked unread)
 * - a row of the all-sessions page: the row's, with 「选择」 after the first section
 */
export function menuItems(where: MenuWhere, row: MenuRow): MenuItem[][] {
  const mark: MenuItem[] = [{ action: row.unread ? 'mark-read' : 'mark-unread', key: 'U' }]
  const keep: MenuItem[] = row.archived
    ? [{ action: 'rename', key: 'R' }]
    : [
        { action: row.pinnedAt === null ? 'pin' : 'unpin', key: 'P' },
        { action: 'rename', key: 'R' },
      ]
  const away: MenuItem[] = [
    { action: row.archived ? 'unarchive' : 'archive', key: 'A' },
    { action: 'delete', key: 'D' },
  ]
  if (where === 'topbar') return [keep, away]
  if (where === 'page') return [mark, [{ action: 'select', key: null }], keep, away]
  return [mark, keep, away]
}

/** The fields of a `KeyboardEvent` a shortcut looks at. */
export interface Press {
  readonly key: string
  readonly shiftKey: boolean
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  /** The key is held down and this keydown is an auto-repeat of it. */
  readonly repeat?: boolean
}

export interface ShortcutContext {
  /** The press went to a text field (the composer, a rename box, the search box). */
  readonly typing: boolean
  /** The all-sessions page is in select mode. */
  readonly selecting: boolean
}

/**
 * The action a single key stands for in this menu, or null (§行菜单与快捷键): upper or lower case
 * alike, Shift or not; Cmd, Ctrl or Alt held, typing in a text field and select mode make it
 * nothing; a letter whose item the menu does not have (P on an archived row) does nothing; and a key
 * held down does its item once (its auto-repeats are nothing), or holding A would archive row after row.
 */
export function shortcutAction(
  press: Press,
  where: MenuWhere,
  row: MenuRow,
  context: ShortcutContext,
): MenuAction | null {
  if (press.metaKey || press.ctrlKey || press.altKey || press.repeat === true) return null
  if (context.typing || context.selecting) return null
  if (press.key.length !== 1) return null
  const letter = press.key.toUpperCase()
  for (const section of menuItems(where, row)) {
    for (const item of section) if (item.key === letter) return item.action
  }
  return null
}

/**
 * The keys of a menu's items as `aria-keyshortcuts` writes them: the letters in the menu's order,
 * lower case (`KeyboardEvent.key` without Shift; the capital works too), one space between; an item
 * without a key (「选择」) adds none.
 */
export function shortcutKeys(where: MenuWhere, row: MenuRow): string {
  return menuItems(where, row)
    .flat()
    .flatMap((item) => (item.key === null ? [] : [item.key.toLowerCase()]))
    .join(' ')
}
