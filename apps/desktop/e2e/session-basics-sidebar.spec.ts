import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { FIXTURE, SIDEBAR_AT_START } from '../test/support/session-list-fixture.js'
import { endCodes, newChatFromMenu, newChatFromSidebar, routeCalls } from './helpers/navigation.js'
import {
  currentKeys,
  freshProfile,
  fullNameOnHover,
  groupKeys,
  groupOf,
  heldReply,
  isShown,
  launchSessions,
  listLoaded,
  listedRow,
  openRowMenu,
  quietRouteCalls,
  rowOf,
  sidebarKeys,
  switchTo,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { recordPushes, send, textReply } from './helpers/tools.js'

/**
 * session-basics (docs/features/session-basics) segment 2, the sidebar: its two groups and rows
 * (验收 6 and 7), switching sessions from them (验收 8) and the unread mark (验收 26). The sessions
 * are the ten of `test/support/fixtures/session-list.db` (helpers/sessions.ts names the elements
 * these cases look for); no message is sent unless a case is about one.
 */
let fake: FakeAnthropic | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
})

test('session-basics 验收 6: a first page that cannot be read says so and 「重试」 asks again', async () => {
  const userData = freshProfile('sidebar-failed')
  const { app, page } = await launchSessions(userData, {
    env: { TENON_E2E_FAIL_ROUTES: 'session.list' },
  })
  try {
    const failed = page.getByTestId('sidebar-list-error')
    await expect(failed).toContainText('会话列表没读出来')
    // Nothing is listed: no group, no row, and not the empty hint of a profile with no session.
    await expect(page.getByTestId('sidebar-group')).toHaveCount(0)
    await expect(page.getByTestId('session-row')).toHaveCount(0)
    await expect(page.getByTestId('sidebar-chats-empty')).toHaveCount(0)

    const asked = await routeCalls(app, 'session.list')
    const retry = page.getByTestId('sidebar-list-retry')
    await expect(retry).toHaveText('重试')
    await retry.click()
    // The route still fails, so the failure stays; what 「重试」 does is ask main again.
    await expect.poll(() => routeCalls(app, 'session.list')).toBeGreaterThan(asked)
    await expect(failed).toContainText('会话列表没读出来')
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 4、6 · session-basics 验收 7: sidebar rows truncate, mark the current and unread rows, reveal the menu button and collapse', async () => {
  fake = await startFakeAnthropic({ replies: [textReply('记下了。')] })
  const userData = freshProfile('sidebar-rows')
  let launched = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    let { page } = launched
    await listLoaded(page)

    // The two groups: 「置顶」 on top, 「最近」 under it, and 「查看全部」 at the end of the list (it comes
    // with the all-sessions page of segment 3, which is checked in session-basics-page.spec.ts).
    await expect(groupOf(page, 'pinned').getByTestId('sidebar-group-toggle')).toHaveText('置顶')
    await expect(groupOf(page, 'recent').getByTestId('sidebar-group-toggle')).toHaveText('最近')
    await expect.poll(() => groupKeys(page, 'pinned')).toEqual([...SIDEBAR_AT_START.pinned])
    await expect.poll(() => groupKeys(page, 'recent')).toEqual([...SIDEBAR_AT_START.recent])
    await expect(page.getByTestId('sidebar-view-all')).toHaveText('查看全部')
    // An archived session (ARCH, the newest of all) is in neither group.
    expect(await sidebarKeys(page)).not.toContain('ARCH')

    // The window opened on the newest session that is not archived, and its row is the current one.
    await expect.poll(() => currentKeys(page)).toEqual(['CUR'])
    await expect(rowOf(page, 'CUR')).toHaveAttribute('aria-current', 'page')

    // Only the unread session has a dot.
    await expect(page.getByTestId('session-row-unread')).toHaveCount(1)
    await expect(rowOf(page, 'UNR').getByTestId('session-row-unread')).toBeVisible()
    // A row is named by its title alone; being unread is its description, and the keys it answers
    // are named (an archived row has no P; the sidebar has none of those).
    await expect(rowOf(page, 'UNR')).toHaveAccessibleName(FIXTURE.UNR.title)
    await expect(rowOf(page, 'UNR')).toHaveAccessibleDescription('未读')
    await expect(rowOf(page, 'CUR')).toHaveAccessibleName(FIXTURE.CUR.title)
    await expect(rowOf(page, 'CUR')).toHaveAccessibleDescription('')
    await expect(rowOf(page, 'CUR')).toHaveAttribute('aria-keyshortcuts', 'u p r a d')

    // A long title is one line that ends in an ellipsis; the whole name shows when the pointer is on it.
    const long = rowOf(page, 'LONG')
    const longTitle = long.getByTestId('session-row-title')
    await expect(longTitle).toHaveText(FIXTURE.LONG.title)
    expect(
      await longTitle.evaluate((element) => ({
        overflowing: element.scrollWidth > element.clientWidth,
        textOverflow: getComputedStyle(element).textOverflow,
        whiteSpace: getComputedStyle(element).whiteSpace,
      })),
    ).toEqual({ overflowing: true, textOverflow: 'ellipsis', whiteSpace: 'nowrap' })
    const heights = await Promise.all(
      [long, rowOf(page, 'CUR')].map(async (row) => (await row.boundingBox())?.height ?? 0),
    )
    expect(heights[0]).toBe(32)
    const recent = groupOf(page, 'recent')
    const toggleParts = recent.getByTestId('sidebar-group-toggle')
    await expect(toggleParts.locator('span + svg')).toHaveCount(1)
    const rows = recent.getByTestId('session-row')
    const tops = await rows.evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().top),
    )
    expect(tops[1]! - tops[0]!).toBe(34)
    await expect(long).toHaveCSS('border-radius', '8px')
    expect(heights[0]).toBe(heights[1])
    await expect.poll(() => fullNameOnHover(page, long)).toBe(FIXTURE.LONG.title)

    // 「…」 is not there until the pointer, or the keyboard focus, is on the row.
    const middle = rowOf(page, 'MIDX')
    const dots = middle.getByTestId('session-row-menu')
    await page.mouse.move(0, 0)
    expect(await isShown(dots)).toBe(false)
    await middle.hover()
    await expect.poll(() => isShown(dots)).toBe(true)
    await page.mouse.move(0, 0)
    await expect.poll(() => isShown(dots)).toBe(false)
    // The keyboard was the last thing used, so that the focus ring is the one a keyboard user gets.
    await page.keyboard.press('Shift')
    await middle.focus()
    await expect.poll(() => isShown(dots)).toBe(true)
    await middle.blur()

    // A new session that has sent its first sentence is the top of 「最近」, and the current row.
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await send(page, '新的第一句。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('记下了。')
    const top = groupOf(page, 'recent').getByTestId('session-row').first()
    await expect(top.getByTestId('session-row-title')).toHaveText('新的第一句。')
    await expect(top).toHaveAttribute('aria-current', 'page')
    await expect(rowOf(page, 'CUR')).not.toHaveAttribute('aria-current', 'page')
    expect(await currentKeys(page)).toHaveLength(1)

    // A group folds when its name is pressed, and opens again; after a restart it is open.
    const pinnedRows = groupOf(page, 'pinned').getByTestId('session-row')
    const toggle = groupOf(page, 'pinned').getByTestId('sidebar-group-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(pinnedRows.filter({ visible: true })).toHaveCount(0)
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(pinnedRows.filter({ visible: true })).toHaveCount(3)
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await launched.app.close()
    launched = await launchSessions(userData, { baseURL: fake.baseURL })
    page = launched.page
    await listLoaded(page)
    const reopened = groupOf(page, 'pinned').getByTestId('sidebar-group-toggle')
    await expect(reopened).toHaveAttribute('aria-expanded', 'true')
    await expect(
      groupOf(page, 'pinned').getByTestId('session-row').filter({ visible: true }),
    ).toHaveCount(3)
  } finally {
    await launched.app.close()
  }
})

test('session-basics 验收 8: clicking another row switches, asking first while a run is live, and resumes a resumable session', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('sidebar-switch')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    await recordPushes(app)
    const leave = page.getByTestId('leave-run')

    // Idle: the click switches at once, the message area shows the tail of the other session, and
    // the highlight follows.
    await expect.poll(() => currentKeys(page)).toEqual(['CUR'])
    await switchTo(page, 'MIDX')
    await expect(page.getByTestId('assistant-text').last()).toHaveText(FIXTURE.MIDX.reply)
    expect(await currentKeys(page)).toEqual(['MIDX'])
    await expect(leave).toHaveCount(0)
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    // The sidebar is drawn anew for the session; the press was a click, so the keyboard is in the
    // message box (row-click-focus 验收 1). A key on a row leaves it on the row: row-click-focus 验收 2.
    await expect(page.getByTestId('composer-input')).toBeFocused()
    await expect(rowOf(page, 'MIDX')).not.toBeFocused()

    // A Run in progress: the click asks first.
    await send(page, '再补一段。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    await rowOf(page, 'UNR').click()
    await expect(leave).toBeVisible()
    // 「留在这里」: nothing moves, nothing is stopped, and the Run goes on.
    await leave.getByTestId('leave-stay').click()
    await expect(leave).toBeHidden()
    expect(await currentKeys(page)).toEqual(['MIDX'])
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    // 「停止任务」: exactly one chat.stop, the Run ends stopped by the user, and then the window moves.
    await rowOf(page, 'UNR').click()
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stop').click()
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    expect(await routeCalls(app, 'chat.stop')).toBe(1)
    await expect.poll(() => endCodes(app)).toEqual(['user-stopped'])
    hold.resolve()

    // Idle again, and a session paused on a card: no question either.
    await rowOf(page, 'CUR').click()
    await expect(rowOf(page, 'CUR')).toHaveAttribute('aria-current', 'page')
    await expect(leave).toHaveCount(0)

    // A session that can go on: opening it resumes it, once. Every switch asks for a resume (main
    // answers nothing for a session that cannot), the one into CUR among them, and its request
    // arrives after the highlight has moved: it is waited for before the count is taken.
    const resumed = await quietRouteCalls(app, 'approval.resume')
    await rowOf(page, 'WAIT').click()
    await expect(rowOf(page, 'WAIT')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('approval-card')).toHaveCount(1)
    await expect.poll(async () => (await routeCalls(app, 'approval.resume')) - resumed).toBe(1)
    await page.waitForTimeout(300)
    expect((await routeCalls(app, 'approval.resume')) - resumed).toBe(1)
    await expect(leave).toHaveCount(0)
    expect(await routeCalls(app, 'chat.stop')).toBe(1)
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('session-basics 验收 8: New Chat from the menu bar asks once over an open menu and not at all over a box', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('sidebar-newchat-layers')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    const leave = page.getByTestId('leave-run')
    const rename = page.getByTestId('rename-dialog')
    const layers = page.locator('[role="dialog"], [role="alertdialog"]')
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')

    // A row's menu is open when Cmd+N comes: the question stands alone and the menu is gone.
    await openRowMenu(page, 'MIDX')
    await newChatFromMenu(app)
    await expect(leave).toBeVisible()
    await expect(page.getByTestId('session-menu')).toHaveCount(0)
    await expect(layers).toHaveCount(1)
    // A second Cmd+N while it is up does not ask again.
    await newChatFromMenu(app)
    await page.waitForTimeout(300)
    await expect(layers).toHaveCount(1)
    await leave.getByTestId('leave-stay').click()
    await expect(leave).toBeHidden()
    await expect(layers).toHaveCount(0)
    await expect(page.locator('[data-base-ui-inert]')).toHaveCount(0)
    expect(await routeCalls(app, 'chat.stop')).toBe(0)

    // The rename box is open: Cmd+N is not taken, and what is being typed stays.
    await rowOf(page, 'MIDX').focus()
    await page.keyboard.press('r')
    await expect(rename).toBeVisible()
    // The box takes the keyboard a moment after it shows; keys sent before that go nowhere.
    await expect(page.getByTestId('rename-input')).toBeFocused()
    await page.keyboard.type('abc')
    await expect(page.getByTestId('rename-input')).toHaveValue('abc')
    await newChatFromMenu(app)
    await page.waitForTimeout(400)
    await expect(leave).toHaveCount(0)
    await expect(layers).toHaveCount(1)
    await expect(page.getByTestId('rename-input')).toHaveValue('abc')
    await page.keyboard.press('Escape')
    await expect(rename).toBeHidden()
    // With nothing open it asks again.
    await newChatFromMenu(app)
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stay').click()
    await expect(leave).toBeHidden()
    expect(await currentKeys(page)).toEqual(['CUR'])
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('session-basics 验收 26: opening an unread session reads it, and one marked unread by hand stays unread until the next open', async () => {
  fake = await startFakeAnthropic({ replies: [textReply('补好了。')] })
  const userData = freshProfile('sidebar-unread')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    await recordPushes(app)
    const marks = (): Promise<number> => routeCalls(app, 'session.mark')
    const dot = rowOf(page, 'UNR').getByTestId('session-row-unread')
    await expect(dot).toBeVisible()
    expect((await listedRow(page, 'UNR')).unread).toBe(true)
    expect(await marks()).toBe(0)

    // Opened in a window that has the focus: read, with one request.
    await switchTo(page, 'UNR')
    await expect(dot).toHaveCount(0)
    await expect.poll(marks).toBe(1)
    expect((await listedRow(page, 'UNR')).unread).toBe(false)

    // Opening a session that is read already sends nothing.
    await switchTo(page, 'CUR')
    await switchTo(page, 'UNR')
    await page.waitForTimeout(300)
    expect(await marks()).toBe(1)

    // Marked unread by hand while it is on show: the dot comes, and stays through a Run that ends.
    await rowOf(page, 'UNR').focus()
    await page.keyboard.press('u')
    await expect(dot).toBeVisible()
    await expect.poll(marks).toBe(2)
    expect((await listedRow(page, 'UNR')).unread).toBe(true)
    await send(page, '补一句。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('补好了。')
    await expect.poll(() => endCodes(app)).toEqual(['completed'])
    await expect(dot).toBeVisible()
    expect(await marks()).toBe(2)
    expect((await listedRow(page, 'UNR')).unread).toBe(true)

    // The next time it is opened, it is read.
    await switchTo(page, 'CUR')
    await switchTo(page, 'UNR')
    await expect(dot).toHaveCount(0)
    await expect.poll(marks).toBe(3)
    expect((await listedRow(page, 'UNR')).unread).toBe(false)
  } finally {
    await app.close()
  }
})
