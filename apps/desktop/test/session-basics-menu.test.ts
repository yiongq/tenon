/**
 * session-basics (docs/features/session-basics) segment 2, 验收 9: the three menus and what each item
 * stands for (`menuItems` of `lib/session-menu.ts`), and, from 验收 10, the single keys that reach the
 * same items (`shortcutAction`; what the keys do on screen is the e2e half, e2e/session-basics-
 * actions.spec.ts).
 *
 * Written from the spec's §行菜单与快捷键 alone. The table there is written out below, one literal
 * menu per case: sections (the spec's ｜), items in order, each with its action and its key. The
 * label of an item is the catalogue's and is not checked here; the two faces of a swapping item
 * (标为未读 / 标为已读, 置顶 / 取消置顶, 归档 / 取消归档) are two actions. The names of the new
 * exports are this segment's reading of the spec and live in support/session-basics-ui.ts.
 */
import { describe, expect, it } from 'vitest'
import { menuOf, shortcutKeysOf, shortcutOf } from './support/session-basics-ui.js'
import type { MenuRow, Press } from './support/session-basics-ui.js'

const READ: MenuRow = { archived: false, unread: false, pinnedAt: null }
const UNREAD: MenuRow = { archived: false, unread: true, pinnedAt: null }
const PINNED: MenuRow = { archived: false, unread: false, pinnedAt: 1000 }
const PINNED_UNREAD: MenuRow = { archived: false, unread: true, pinnedAt: 1000 }
const ARCHIVED: MenuRow = { archived: true, unread: false, pinnedAt: null }
const ARCHIVED_UNREAD: MenuRow = { archived: true, unread: true, pinnedAt: null }

describe('session-basics 验收 9: the three menus list their items, sections and keys', () => {
  it('session-basics 验收 9: a sidebar row that is not archived: 标为未读 U ｜ 置顶 P · 改名 R ｜ 归档 A · 删除 D', async () => {
    expect(await menuOf('sidebar', READ)).toEqual([
      [{ action: 'mark-unread', key: 'U' }],
      [
        { action: 'pin', key: 'P' },
        { action: 'rename', key: 'R' },
      ],
      [
        { action: 'archive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
  })

  it('session-basics 验收 9: an unread row offers 标为已读 in the place of 标为未读, and a pinned row 取消置顶 in the place of 置顶', async () => {
    expect(await menuOf('sidebar', UNREAD)).toEqual([
      [{ action: 'mark-read', key: 'U' }],
      [
        { action: 'pin', key: 'P' },
        { action: 'rename', key: 'R' },
      ],
      [
        { action: 'archive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
    expect(await menuOf('sidebar', PINNED)).toEqual([
      [{ action: 'mark-unread', key: 'U' }],
      [
        { action: 'unpin', key: 'P' },
        { action: 'rename', key: 'R' },
      ],
      [
        { action: 'archive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
    expect(await menuOf('sidebar', PINNED_UNREAD)).toEqual([
      [{ action: 'mark-read', key: 'U' }],
      [
        { action: 'unpin', key: 'P' },
        { action: 'rename', key: 'R' },
      ],
      [
        { action: 'archive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
  })

  it('session-basics 验收 9: an archived row is shorter: 标为未读 U ｜ 改名 R ｜ 取消归档 A · 删除 D, with no 置顶', async () => {
    expect(await menuOf('sidebar', ARCHIVED)).toEqual([
      [{ action: 'mark-unread', key: 'U' }],
      [{ action: 'rename', key: 'R' }],
      [
        { action: 'unarchive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
    // It swaps its first item like any other.
    expect(await menuOf('sidebar', ARCHIVED_UNREAD)).toEqual([
      [{ action: 'mark-read', key: 'U' }],
      [{ action: 'rename', key: 'R' }],
      [
        { action: 'unarchive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
  })

  it('session-basics 验收 9: the top bar menu has no 标为未读: 置顶 P · 改名 R ｜ 归档 A · 删除 D', async () => {
    const menu = [
      [
        { action: 'pin', key: 'P' },
        { action: 'rename', key: 'R' },
      ],
      [
        { action: 'archive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ]
    expect(await menuOf('topbar', READ)).toEqual(menu)
    // What the row's unread mark is makes no difference to it.
    expect(await menuOf('topbar', UNREAD)).toEqual(menu)
    expect(await menuOf('topbar', PINNED)).toEqual([
      [
        { action: 'unpin', key: 'P' },
        { action: 'rename', key: 'R' },
      ],
      [
        { action: 'archive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
  })

  it('session-basics 验收 9: the top bar menu of an archived session is shorter: 改名 R ｜ 取消归档 A · 删除 D', async () => {
    const menu = [
      [{ action: 'rename', key: 'R' }],
      [
        { action: 'unarchive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ]
    expect(await menuOf('topbar', ARCHIVED)).toEqual(menu)
    expect(await menuOf('topbar', ARCHIVED_UNREAD)).toEqual(menu)
  })

  it('session-basics 验收 9: a row of the all-sessions page has one more section, 选择 with no key, after the first', async () => {
    expect(await menuOf('page', READ)).toEqual([
      [{ action: 'mark-unread', key: 'U' }],
      [{ action: 'select', key: null }],
      [
        { action: 'pin', key: 'P' },
        { action: 'rename', key: 'R' },
      ],
      [
        { action: 'archive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
    expect(await menuOf('page', ARCHIVED_UNREAD)).toEqual([
      [{ action: 'mark-read', key: 'U' }],
      [{ action: 'select', key: null }],
      [{ action: 'rename', key: 'R' }],
      [
        { action: 'unarchive', key: 'A' },
        { action: 'delete', key: 'D' },
      ],
    ])
  })
})

const press = (key: string, extra: Omit<Press, 'key'> = {}): Press => ({ key, ...extra })

describe('session-basics 验收 10: the single keys stand for the items of the menu they are pressed in', () => {
  it('session-basics 验收 10: U, P, R, A and D stand for the items of a sidebar row, and a row that is already unread, pinned or archived gets the other face', async () => {
    expect(await shortcutOf(press('u'), 'sidebar', READ)).toBe('mark-unread')
    expect(await shortcutOf(press('p'), 'sidebar', READ)).toBe('pin')
    expect(await shortcutOf(press('r'), 'sidebar', READ)).toBe('rename')
    expect(await shortcutOf(press('a'), 'sidebar', READ)).toBe('archive')
    expect(await shortcutOf(press('d'), 'sidebar', READ)).toBe('delete')

    expect(await shortcutOf(press('u'), 'sidebar', UNREAD)).toBe('mark-read')
    expect(await shortcutOf(press('p'), 'sidebar', PINNED)).toBe('unpin')
    expect(await shortcutOf(press('a'), 'sidebar', ARCHIVED)).toBe('unarchive')
    expect(await shortcutOf(press('u'), 'sidebar', ARCHIVED_UNREAD)).toBe('mark-read')
  })

  it('session-basics 验收 10: a capital letter, with Shift or without, stands for the same item as the small one', async () => {
    expect(await shortcutOf(press('U', { shiftKey: true }), 'sidebar', READ)).toBe('mark-unread')
    expect(await shortcutOf(press('P', { shiftKey: true }), 'sidebar', READ)).toBe('pin')
    expect(await shortcutOf(press('R', { shiftKey: true }), 'sidebar', READ)).toBe('rename')
    expect(await shortcutOf(press('A', { shiftKey: true }), 'sidebar', READ)).toBe('archive')
    expect(await shortcutOf(press('D', { shiftKey: true }), 'sidebar', READ)).toBe('delete')
    // Caps Lock: a capital with no Shift held.
    expect(await shortcutOf(press('D'), 'sidebar', READ)).toBe('delete')
    expect(await shortcutOf(press('u', { shiftKey: true }), 'sidebar', READ)).toBe('mark-unread')
  })

  it('session-basics 验收 10: a key whose item the menu does not have stands for nothing: P on an archived row, U in the top bar, any letter on 选择, and every other key', async () => {
    expect(await shortcutOf(press('p'), 'sidebar', ARCHIVED)).toBeNull()
    expect(await shortcutOf(press('P', { shiftKey: true }), 'page', ARCHIVED)).toBeNull()
    expect(await shortcutOf(press('p'), 'topbar', ARCHIVED)).toBeNull()
    expect(await shortcutOf(press('u'), 'topbar', READ)).toBeNull()
    expect(await shortcutOf(press('s'), 'page', READ)).toBeNull()
    // Every other key: the answers that are not null are named in the failure.
    const others = [
      'x',
      'e',
      'Enter',
      'Escape',
      'ArrowDown',
      'Tab',
      ' ',
      '1',
      'Delete',
      'Backspace',
    ]
    const answered = await Promise.all(
      others.map(async (key) => [key, await shortcutOf(press(key), 'sidebar', READ)] as const),
    )
    expect(answered.filter(([, action]) => action !== null)).toEqual([])
  })

  it('session-basics 验收 10: the top bar menu answers P, R, A and D, and an archived session there answers R, A and D', async () => {
    expect(await shortcutOf(press('p'), 'topbar', READ)).toBe('pin')
    expect(await shortcutOf(press('p'), 'topbar', PINNED)).toBe('unpin')
    expect(await shortcutOf(press('r'), 'topbar', READ)).toBe('rename')
    expect(await shortcutOf(press('a'), 'topbar', READ)).toBe('archive')
    expect(await shortcutOf(press('d'), 'topbar', READ)).toBe('delete')
    expect(await shortcutOf(press('r'), 'topbar', ARCHIVED)).toBe('rename')
    expect(await shortcutOf(press('a'), 'topbar', ARCHIVED)).toBe('unarchive')
    expect(await shortcutOf(press('d'), 'topbar', ARCHIVED)).toBe('delete')
  })

  it('session-basics 验收 10: a row of the all-sessions page answers the same keys as a sidebar row', async () => {
    expect(await shortcutOf(press('u'), 'page', READ)).toBe('mark-unread')
    expect(await shortcutOf(press('p'), 'page', READ)).toBe('pin')
    expect(await shortcutOf(press('r'), 'page', READ)).toBe('rename')
    expect(await shortcutOf(press('a'), 'page', ARCHIVED)).toBe('unarchive')
    expect(await shortcutOf(press('d'), 'page', READ)).toBe('delete')
  })

  it('session-basics 验收 10: a key held down does the item once: the auto-repeats of it stand for nothing', async () => {
    // Held on A, an archived row's neighbour would be archived next, and the one after it.
    expect(await shortcutOf(press('a'), 'sidebar', READ)).toBe('archive')
    const repeated = await Promise.all(
      ['u', 'p', 'r', 'a', 'd', 'A', 'D'].flatMap((key) =>
        (['sidebar', 'topbar'] as const).map(
          async (where) =>
            [
              `${where}: ${key}`,
              await shortcutOf(press(key, { repeat: true }), where, READ),
            ] as const,
        ),
      ),
    )
    expect(repeated.filter(([, action]) => action !== null)).toEqual([])
  })

  it('session-basics 验收 10: with Cmd, Ctrl or Alt held, a key stands for nothing', async () => {
    const held = await Promise.all(
      ['u', 'p', 'r', 'a', 'd', 'U', 'D'].flatMap((key) =>
        (['metaKey', 'ctrlKey', 'altKey'] as const).map(
          async (modifier) =>
            [
              `${modifier}+${key}`,
              await shortcutOf(press(key, { [modifier]: true }), 'sidebar', READ),
            ] as const,
        ),
      ),
    )
    expect(held.filter(([, action]) => action !== null)).toEqual([])
    // Shift together with Cmd is still Cmd.
    expect(
      await shortcutOf(press('D', { shiftKey: true, metaKey: true }), 'topbar', READ),
    ).toBeNull()
  })

  it('session-basics 验收 10: typing in a text field, or being in select mode, stands for nothing, whatever the key', async () => {
    const answers = await Promise.all(
      ['u', 'p', 'r', 'a', 'd', 'D'].flatMap((key) => [
        shortcutOf(press(key), 'sidebar', READ, { typing: true }).then(
          (action) => [`typing in the sidebar: ${key}`, action] as const,
        ),
        shortcutOf(press(key), 'topbar', READ, { typing: true }).then(
          (action) => [`typing in the top bar: ${key}`, action] as const,
        ),
        shortcutOf(press(key), 'page', READ, { selecting: true }).then(
          (action) => [`select mode: ${key}`, action] as const,
        ),
      ]),
    )
    expect(answers.filter(([, action]) => action !== null)).toEqual([])
  })
})

describe('session-basics 验收 9: the keys a menu answers are named to assistive technology', () => {
  it('session-basics 验收 9: the keys are the letters of the menu items in order, none for an item without one', async () => {
    expect(await shortcutKeysOf('sidebar', READ)).toBe('u p r a d')
    expect(await shortcutKeysOf('sidebar', PINNED_UNREAD)).toBe('u p r a d')
    // An archived row has no P.
    expect(await shortcutKeysOf('sidebar', ARCHIVED)).toBe('u r a d')
    // The top bar's menu has no U.
    expect(await shortcutKeysOf('topbar', READ)).toBe('p r a d')
    expect(await shortcutKeysOf('topbar', ARCHIVED)).toBe('r a d')
    // 选择 has no key.
    expect(await shortcutKeysOf('page', READ)).toBe('u p r a d')
  })
})
