import type { Locator } from '@playwright/test'
import { FIXTURE, SIDEBAR_AT_START } from '../test/support/session-list-fixture.js'
import { newChatFromSidebar, routeCalls } from './helpers/navigation.js'
import {
  chooseFromRow,
  chooseFromTopBar,
  expectNoDialog,
  freshProfile,
  groupKeys,
  isWhollySelected,
  launchSessions,
  listLoaded,
  listedRow,
  menuActions,
  openRowMenu,
  openTopBarMenu,
  rowOf,
  sidebarKeys,
  switchTo,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'

/**
 * session-basics (docs/features/session-basics) segment 2, the row menu and the two ways to rename:
 * single-key shortcuts (验收 10), the rename box of the menu (验收 11) and the title of the top bar
 * renamed in place (验收 12). The sessions are the ten of `test/support/fixtures/session-list.db`;
 * helpers/sessions.ts names the elements. A rename is read three ways: the sidebar row, the top bar,
 * and what `session.list` says is stored.
 */

test('shell-chrome 验收 12 · session-basics 验收 10: single-key shortcuts act on the focused row and D only opens the confirmation', async () => {
  const userData = freshProfile('actions-keys')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    const marks = (): Promise<number> => routeCalls(app, 'session.mark')
    const renames = (): Promise<number> => routeCalls(app, 'session.rename')
    const deletes = (): Promise<number> => routeCalls(app, 'session.delete')
    const row = rowOf(page, 'MIDX')
    const dot = row.getByTestId('session-row-unread')
    const rename = page.getByTestId('rename-dialog')
    const confirm = page.getByTestId('delete-dialog')

    // U: unread on, and off again (a capital letter, with Shift, is the same key).
    await row.focus()
    await page.keyboard.press('u')
    await expect(dot).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'MIDX')).unread).toBe(true)
    await row.focus()
    await page.keyboard.press('Shift+U')
    await expect(dot).toHaveCount(0)
    await expect.poll(async () => (await listedRow(page, 'MIDX')).unread).toBe(false)
    expect(await marks()).toBe(2)

    // P: pinned (it is the newest pin, so the top of 「置顶」), and unpinned again.
    await row.focus()
    await page.keyboard.press('p')
    await expect.poll(() => groupKeys(page, 'pinned')).toEqual(['MIDX', ...SIDEBAR_AT_START.pinned])
    expect((await listedRow(page, 'MIDX')).pinnedAt).not.toBeNull()
    await rowOf(page, 'MIDX').focus()
    await page.keyboard.press('Shift+P')
    await expect.poll(() => groupKeys(page, 'pinned')).toEqual([...SIDEBAR_AT_START.pinned])
    await expect.poll(() => groupKeys(page, 'recent')).toEqual([...SIDEBAR_AT_START.recent])
    expect((await listedRow(page, 'MIDX')).pinnedAt).toBeNull()
    expect(await marks()).toBe(4)

    // R opens the rename box; typing in it triggers nothing else.
    await rowOf(page, 'MIDX').focus()
    await page.keyboard.press('r')
    await expect(rename).toBeVisible()
    // The box takes the keyboard a frame after it shows; keys sent before that go nowhere.
    await expect(page.getByTestId('rename-input')).toBeFocused()
    await page.keyboard.type('upad')
    await expect(page.getByTestId('rename-input')).toHaveValue('upad')
    await page.keyboard.press('Escape')
    await expect(rename).toBeHidden()
    expect(await marks()).toBe(4)
    expect(await renames()).toBe(0)
    await expectNoDialog(page)

    // D opens the confirmation and deletes nothing; Esc closes it.
    await rowOf(page, 'MIDX').focus()
    await page.keyboard.press('Backspace')
    await expect(confirm).toHaveCount(0)
    await page.keyboard.press('d')
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    await rowOf(page, 'MIDX').focus()
    await page.keyboard.press('Shift+D')
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    expect(await deletes()).toBe(0)
    await expect(rowOf(page, 'MIDX')).toBeVisible()

    // With the row's menu open, the same keys act on that row.
    await openRowMenu(page, 'MIDX')
    await page.keyboard.press('u')
    await expect(dot).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'MIDX')).unread).toBe(true)
    expect(await marks()).toBe(5)
    // (Whatever the menu does after an action, it is closed before the next one is opened.)
    if (await page.getByTestId('session-menu').isVisible()) await page.keyboard.press('Escape')
    await openRowMenu(page, 'MIDX')
    await page.keyboard.press('d')
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    expect(await deletes()).toBe(0)

    // Cmd, Ctrl and Alt make a different key of it: nothing happens.
    const before = await sidebarKeys(page)
    for (const press of ['Meta+u', 'Control+p', 'Alt+a', 'Control+d', 'Alt+u', 'Meta+d']) {
      // oxlint-disable-next-line no-await-in-loop -- one key after another, each on the focused row
      await rowOf(page, 'MIDX').focus()
      // oxlint-disable-next-line no-await-in-loop -- see above
      await page.keyboard.press(press)
    }
    await page.waitForTimeout(300)
    await expectNoDialog(page)
    expect(await marks()).toBe(5)
    expect(await deletes()).toBe(0)
    expect(await sidebarKeys(page)).toEqual(before)

    // In a text field they are letters: the composer takes them, no row is touched.
    await page.getByTestId('composer-input').click()
    await page.keyboard.type('upad')
    await page.waitForTimeout(300)
    await expectNoDialog(page)
    expect(await marks()).toBe(5)
    expect(await deletes()).toBe(0)

    // A: archives the focused row, which leaves the sidebar; the session on screen stays on screen.
    await switchTo(page, 'LONG')
    await rowOf(page, 'LONG').focus()
    await page.keyboard.press('a')
    await expect(rowOf(page, 'LONG')).toHaveCount(0)
    // The focus stays in the sidebar, on the row that is now where LONG was.
    await expect(rowOf(page, 'BIG')).toBeFocused()
    await expect.poll(async () => (await listedRow(page, 'LONG')).archived).toBe(true)
    await expectNoDialog(page)
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.LONG.firstText)
    // The menu of an archived session has no pin: P does nothing there, and A takes it back.
    await openTopBarMenu(page)
    expect(await menuActions(page)).toEqual(['rename', 'unarchive', 'delete'])
    const marked = await marks()
    await page.keyboard.press('p')
    await page.keyboard.press('u')
    await page.waitForTimeout(300)
    expect(await marks()).toBe(marked)
    await expect(page.getByTestId('session-menu')).toBeVisible()
    await page.keyboard.press('a')
    await expect(rowOf(page, 'LONG')).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'LONG')).archived).toBe(false)
    expect((await listedRow(page, 'LONG')).pinnedAt).toBeNull()
  } finally {
    await app.close()
  }
})

test('session-basics 验收 10: a key pressed the moment 「…」 is clicked leaves one box and no layer behind it', async () => {
  const userData = freshProfile('actions-gap')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    const layers = page.locator('[role="dialog"], [role="alertdialog"]')
    const menu = page.getByTestId('session-menu')
    // The menu opens a moment after the click and takes the focus later still: a key that reaches the
    // button in that gap acts on the row. Whichever came first, the menu or the box, one box is what
    // is left: the menu does not open over it, or closes under it, and Esc takes away the only layer.
    const pressInGap = async (key: 'r' | 'd', box: 'rename-dialog' | 'delete-dialog') => {
      await expect(menu).toHaveCount(0)
      const row = rowOf(page, 'MIDX')
      await row.hover()
      const button = row.getByTestId('session-row-menu')
      await button.click()
      await button.dispatchEvent('keydown', { key })
      await expect(page.getByTestId(box)).toBeVisible()
      await page.waitForTimeout(500)
      await expect(layers).toHaveCount(1)
      await expect(menu).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId(box)).toBeHidden()
      await expect(layers).toHaveCount(0)
      await expect(page.locator('[data-base-ui-inert]')).toHaveCount(0)
      await page.getByTestId('composer-input').click({ timeout: 4000 })
    }
    await pressInGap('r', 'rename-dialog')
    await pressInGap('d', 'delete-dialog')
    expect(await routeCalls(app, 'session.delete')).toBe(0)
    expect(await routeCalls(app, 'session.rename')).toBe(0)
  } finally {
    await app.close()
  }
})

test('session-basics 验收 11: renaming from the menu dialog saves, cancels, persists and falls back to the default title', async () => {
  const userData = freshProfile('actions-rename-menu')
  let launched = await launchSessions(userData)
  try {
    let { app, page } = launched
    await listLoaded(page)
    // The session is the one on screen, so that its new name can be read in the top bar as well.
    await switchTo(page, 'MIDX')
    const renames = (): Promise<number> => routeCalls(app, 'session.rename')
    const rowTitle = (): Locator => rowOf(page, 'MIDX').getByTestId('session-row-title')
    const bar = page.getByTestId('app-title')
    const dialog = page.getByTestId('rename-dialog')
    const input = page.getByTestId('rename-input')

    // The box opens with the title that is shown, whole-selected, the focus in the input.
    await chooseFromRow(page, 'MIDX', 'rename')
    await expect(dialog).toBeVisible()
    await expect(input).toHaveValue(FIXTURE.MIDX.title)
    await expect(input).toBeFocused()
    expect(await isWhollySelected(input)).toBe(true)

    // Enter saves: the row, the top bar and the stored name all have it.
    await input.fill('客户跟进邮件')
    await input.press('Enter')
    await expect(dialog).toBeHidden()
    await expect(rowTitle()).toHaveText('客户跟进邮件')
    await expect(bar).toHaveText('客户跟进邮件')
    expect(await renames()).toBe(1)
    expect((await listedRow(page, 'MIDX')).title).toBe('客户跟进邮件')

    // 「保存」 saves too, and the box was opened with the new name.
    await chooseFromRow(page, 'MIDX', 'rename')
    await expect(input).toHaveValue('客户跟进邮件')
    await input.fill('客户跟进邮件二稿')
    await page.getByTestId('rename-save').click()
    await expect(dialog).toBeHidden()
    await expect(rowTitle()).toHaveText('客户跟进邮件二稿')
    await expect(bar).toHaveText('客户跟进邮件二稿')
    expect(await renames()).toBe(2)

    // Esc and 「取消」 give it up.
    await chooseFromRow(page, 'MIDX', 'rename')
    await input.fill('不要这个名字')
    await input.press('Escape')
    await expect(dialog).toBeHidden()
    await chooseFromRow(page, 'MIDX', 'rename')
    await input.fill('也不要这个')
    await page.getByTestId('rename-cancel').click()
    await expect(dialog).toBeHidden()
    await expect(rowTitle()).toHaveText('客户跟进邮件二稿')
    await expect(bar).toHaveText('客户跟进邮件二稿')
    expect(await renames()).toBe(2)

    // Saved without a change (or with only spaces added around it), nothing is asked of main.
    await chooseFromRow(page, 'MIDX', 'rename')
    await page.getByTestId('rename-save').click()
    await expect(dialog).toBeHidden()
    await chooseFromRow(page, 'MIDX', 'rename')
    await input.fill('  客户跟进邮件二稿  ')
    await input.press('Enter')
    await expect(dialog).toBeHidden()
    expect(await renames()).toBe(2)

    // Emptied and saved: the default title is back, and the stored name is cleared.
    await chooseFromRow(page, 'MIDX', 'rename')
    await input.fill('')
    await page.getByTestId('rename-save').click()
    await expect(dialog).toBeHidden()
    await expect(rowTitle()).toHaveText(FIXTURE.MIDX.title)
    await expect(bar).toHaveText(FIXTURE.MIDX.title)
    expect(await renames()).toBe(3)
    expect((await listedRow(page, 'MIDX')).title).toBeNull()
    // Emptied while it is the default title already: no change, no request.
    await chooseFromRow(page, 'MIDX', 'rename')
    await input.fill('')
    await page.getByTestId('rename-save').click()
    await expect(dialog).toBeHidden()
    expect(await renames()).toBe(3)

    // A name that is there after a restart.
    await chooseFromRow(page, 'MIDX', 'rename')
    await input.fill('重启后还在')
    await input.press('Enter')
    await expect(rowTitle()).toHaveText('重启后还在')
    await expect.poll(async () => (await listedRow(page, 'MIDX')).title).toBe('重启后还在')
    await launched.app.close()
    launched = await launchSessions(userData)
    app = launched.app
    page = launched.page
    await listLoaded(page)
    await expect(rowOf(page, 'MIDX').getByTestId('session-row-title')).toHaveText('重启后还在')
    expect((await listedRow(page, 'MIDX')).title).toBe('重启后还在')
    expect(await routeCalls(app, 'session.rename')).toBe(0)
  } finally {
    await launched.app.close()
  }
})

test('shell-chrome 验收 11 · session-basics 验收 12: the top bar title renames in place and matches the sidebar row', async () => {
  const userData = freshProfile('actions-rename-bar')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    const renames = (): Promise<number> => routeCalls(app, 'session.rename')
    const bar = page.getByTestId('app-title')
    const field = page.getByTestId('app-title-input')

    // Before the first sentence is sent there is no title to press and no ▾.
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(bar).toHaveCount(0)
    await expect(page.getByTestId('thread-title-menu')).toHaveCount(0)

    await switchTo(page, 'MIDX')
    await expect(bar).toHaveText(FIXTURE.MIDX.title)
    const rowTitle = rowOf(page, 'MIDX').getByTestId('session-row-title')

    // Pressing the title turns it into an input in its place, the text whole-selected.
    await bar.click()
    await expect(field).toBeVisible()
    await expect(field).toHaveValue(FIXTURE.MIDX.title)
    await expect(field).toBeFocused()
    expect(await isWhollySelected(field)).toBe(true)
    // Enter saves.
    await field.fill('原地改的名字')
    await field.press('Enter')
    await expect(field).toHaveCount(0)
    await expect(bar).toHaveText('原地改的名字')
    // The focus goes back to the title the input was made from.
    await expect(bar).toBeFocused()
    await expect(rowTitle).toHaveText('原地改的名字')
    expect(await renames()).toBe(1)
    expect((await listedRow(page, 'MIDX')).title).toBe('原地改的名字')

    // So does losing the focus.
    await bar.click()
    await field.fill('失焦时保存')
    await page.getByTestId('sidebar-head').click()
    await expect(field).toHaveCount(0)
    await expect(bar).toHaveText('失焦时保存')
    await expect(rowTitle).toHaveText('失焦时保存')
    expect(await renames()).toBe(2)

    // Esc puts the old title back and sends nothing.
    await bar.click()
    await field.fill('不要这个')
    await field.press('Escape')
    await expect(field).toHaveCount(0)
    await expect(bar).toHaveText('失焦时保存')
    await expect(bar).toBeFocused()
    expect(await renames()).toBe(2)

    // 「改名」 in the ▾ menu does the same, in the same place.
    await chooseFromTopBar(page, 'rename')
    await expect(field).toBeVisible()
    await expect(field).toHaveValue('失焦时保存')
    expect(await isWhollySelected(field)).toBe(true)
    await field.fill('菜单里改的名字')
    await field.press('Enter')
    await expect(bar).toHaveText('菜单里改的名字')
    await expect(rowTitle).toHaveText('菜单里改的名字')
    expect(await renames()).toBe(3)

    // A session of 450 messages, whose first one is far outside what is loaded: the top bar still
    // has the default title the row has.
    await rowOf(page, 'BIG').click()
    await expect(rowOf(page, 'BIG')).toHaveAttribute('aria-current', 'page')
    await expect(bar).toHaveText(FIXTURE.BIG.title)
    await expect(rowOf(page, 'BIG').getByTestId('session-row-title')).toHaveText(FIXTURE.BIG.title)
  } finally {
    await app.close()
  }
})
