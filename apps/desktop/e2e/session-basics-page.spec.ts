import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import type { FixtureKey } from '../test/support/session-list-fixture.js'
import { endCodes, newChatFromSidebar, routeCalls } from './helpers/navigation.js'
import {
  allRouteCalls,
  batchActions,
  batchButton,
  checkState,
  chooseFromRow,
  currentKeys,
  expectNoDialog,
  freshProfile,
  groupKeys,
  groupOf,
  heldReply,
  heldRouteArrived,
  holdRoute,
  isShown,
  launchSessions,
  listLoaded,
  listedIds,
  listedRow,
  menuActions,
  menuItem,
  openAllSessions,
  openPageRowMenu,
  openTab,
  pageKeys,
  pageOf,
  pageRow,
  pickedKeys,
  rowOf,
  sidebarKeys,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { makeFolderTree, recordPushes, send } from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * session-basics (docs/features/session-basics) segment 3, the all-sessions page (§全部会话页): what
 * it draws and what a click on a row does (验收 20), what an empty tab says (验收 22), the search of
 * titles (验收 23), select mode and the batch actions (验收 24) and the batch delete (验收 25). The
 * sessions are the ten of `test/support/fixtures/session-list.db`; helpers/sessions.ts names the
 * elements. The functions that decide what a tab holds, what the search finds and how the ticks move
 * are checked by test/session-basics-{page,select}.test.ts; these cases look at the page on screen.
 *
 * Of the ten sessions ARCH is archived, so 「进行中」 has nine rows and 「已归档」 one. The page lists
 * 「进行中」 by activity, the pinned ones among the others: their order is not the sidebar's.
 */
let fake: FakeAnthropic | undefined
let home: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  home?.dispose()
  home = undefined
})

/** 「进行中」 of the fixture, top to bottom: newest activity first, the pinned three at their places. */
const ACTIVE_ORDER = ['CUR', 'UNR', 'WAIT', 'LONG', 'BIG', 'MIDX', 'PIN1', 'PIN2', 'PINX']

/** What the time of a row can read: 「刚刚」, minutes, hours, 「昨天」, 「前天」, days, or a date. */
const TIME_TEXT = /^(刚刚|\d+分钟前|\d+小时前|昨天|前天|\d+天前|(\d{4}年)?\d{1,2}月\d{1,2}日)$/

/** A session's own folder is `<home>/Tenon/workspaces/local/personal/<id>` (as session-basics-delete does). */
function dedicatedFolder(folderOfHome: string, key: FixtureKey): string {
  const folder = join(folderOfHome, 'Tenon', 'workspaces', 'local', 'personal', FIXTURE[key].id)
  mkdirSync(folder, { recursive: true })
  return folder
}

async function followsHome(app: ElectronApplication, wanted: string): Promise<boolean> {
  const actual = await app.evaluate(({ app: electron }) => electron.getPath('home'))
  return actual === wanted
}

// The sidebar marks the page. The message under it identifies the actual session.
async function expectPageOverCurrent(page: Page): Promise<void> {
  await expect(pageOf(page)).toBeVisible()
  await expect(page.getByTestId('sidebar-view-all')).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('[aria-current="page"]')).toHaveCount(1)
  expect(await currentKeys(page)).toEqual([])
  await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.CUR.firstText)
}

test('session-basics 验收 20: the all-sessions page lists rows with times and dots, switches and returns to the open session', async () => {
  const userData = freshProfile('page-rows')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)

    // 「查看全部」 is in the sidebar; the page is not there until it is pressed.
    await expect(page.getByTestId('sidebar-view-all')).toHaveText('查看全部')
    await expect(pageOf(page)).toHaveCount(0)
    await openAllSessions(page)
    await expect(pageOf(page)).toBeVisible()

    // The heading row: the title, the two tabs, the search icon, 「选择」 and 「新对话」.
    await expect(page.getByTestId('sessions-page-title')).toHaveText('全部会话')
    await expect(page.locator('[data-testid="sessions-tab"][data-tab="active"]')).toHaveText(
      '进行中',
    )
    await expect(page.locator('[data-testid="sessions-tab"][data-tab="archived"]')).toHaveText(
      '已归档',
    )
    await expect(page.locator('[data-testid="sessions-tab"][aria-selected="true"]')).toHaveText(
      '进行中',
    )
    await expect(page.getByTestId('sessions-search-toggle')).toBeVisible()
    await expect(page.getByTestId('sessions-select-toggle')).toHaveText('选择')
    await expect(page.getByTestId('sessions-new-chat')).toHaveText('新对话')
    // The box of the search is closed until the icon is pressed.
    await expect(page.getByTestId('sessions-search')).toBeHidden()

    // 「进行中」: every session that is not archived, newest activity first; the pinned ones are in
    // among the others (the sidebar's order, PIN2 before PIN1, is not the page's).
    await expect.poll(() => pageKeys(page)).toEqual(ACTIVE_ORDER)
    for (const key of ['CUR', 'UNR', 'WAIT', 'MIDX'] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one row after another
      await expect(pageRow(page, key).getByTestId('sessions-row-title')).toHaveText(
        FIXTURE[key].title,
      )
    }

    // A row: the title at the left on one line, the time at the right; a dot before the time on the
    // unread row only.
    const row = pageRow(page, 'CUR')
    const title = row.getByTestId('sessions-row-title')
    const time = row.getByTestId('sessions-row-time')
    await expect(time).toHaveText(TIME_TEXT)
    const [titleBox, timeBox] = await Promise.all([title.boundingBox(), time.boundingBox()])
    expect(titleBox).not.toBeNull()
    expect(timeBox).not.toBeNull()
    expect(titleBox!.x + titleBox!.width).toBeLessThanOrEqual(timeBox!.x + 1)
    expect(
      Math.abs(titleBox!.y + titleBox!.height / 2 - (timeBox!.y + timeBox!.height / 2)),
    ).toBeLessThan(12)
    await expect(page.getByTestId('sessions-row-unread')).toHaveCount(1)
    const dot = pageRow(page, 'UNR').getByTestId('sessions-row-unread')
    await expect(dot).toBeVisible()
    const [dotBox, unreadTime] = await Promise.all([
      dot.boundingBox(),
      pageRow(page, 'UNR').getByTestId('sessions-row-time').boundingBox(),
    ])
    expect(dotBox!.x + dotBox!.width).toBeLessThanOrEqual(unreadTime!.x + 1)

    // A long title is one line that ends in an ellipsis.
    const longTitle = pageRow(page, 'LONG').getByTestId('sessions-row-title')
    await expect(longTitle).toHaveText(FIXTURE.LONG.title)
    expect(
      await longTitle.evaluate((element) => ({
        overflowing: element.scrollWidth > element.clientWidth,
        textOverflow: getComputedStyle(element).textOverflow,
        whiteSpace: getComputedStyle(element).whiteSpace,
      })),
    ).toEqual({ overflowing: true, textOverflow: 'ellipsis', whiteSpace: 'nowrap' })

    // The pointer on a row: the time gives its place to 「…」, and takes it back.
    const middle = pageRow(page, 'MIDX')
    const middleTime = middle.getByTestId('sessions-row-time')
    const middleDots = middle.getByTestId('sessions-row-menu')
    await page.mouse.move(0, 0)
    await expect.poll(() => isShown(middleTime)).toBe(true)
    expect(await isShown(middleDots)).toBe(false)
    await middle.hover()
    await expect.poll(() => isShown(middleDots)).toBe(true)
    await expect.poll(() => isShown(middleTime)).toBe(false)
    await page.mouse.move(0, 0)
    await expect.poll(() => isShown(middleTime)).toBe(true)

    // 「已归档」 has the archived session only.
    await openTab(page, 'archived')
    await expect.poll(() => pageKeys(page)).toEqual(['ARCH'])
    await openTab(page, 'active')

    // A row of an idle session's neighbour: the window moves to it, the page is put away, and nothing
    // was asked.
    await pageRow(page, 'UNR').click()
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    await expect(pageOf(page)).toBeHidden()
    expect(await currentKeys(page)).toEqual(['UNR'])
    await expect(page.getByTestId('leave-run')).toHaveCount(0)
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 4 · session-basics 验收 20: with a task running the page asks before a row of another session or 「新对话」 moves the window, and the open session’s own row only returns to it', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('page-leave')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    await recordPushes(app)
    const leave = page.getByTestId('leave-run')
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')

    // The row of the session that is open: back to the message area, no question, the task goes on.
    await openAllSessions(page)
    await pageRow(page, 'CUR').click()
    await expect(pageOf(page)).toBeHidden()
    await expect(leave).toHaveCount(0)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    // The page the focus was on is gone, and the press was a click: the message box has it
    // (row-click-focus 验收 3). 「返回」 and Esc still go to the sidebar's row, as the case below says.
    await expect(page.getByTestId('composer-input')).toBeFocused()

    // The row of another session asks; 「留在这里」 moves nothing and stops nothing.
    await openAllSessions(page)
    await pageRow(page, 'UNR').click()
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stay').click()
    await expect(leave).toBeHidden()
    await expectPageOverCurrent(page)
    expect(await routeCalls(app, 'chat.stop')).toBe(0)

    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')

    // The page's own 「新对话」 asks the same.
    await openAllSessions(page)
    await page.getByTestId('sessions-new-chat').click()
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stay').click()
    await expect(leave).toBeHidden()
    await expectPageOverCurrent(page)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    expect(await routeCalls(app, 'chat.stop')).toBe(0)

    // 「停止任务」: exactly one chat.stop, the task ends stopped by the user, and then the window
    // moves to the row that was pressed.
    await openAllSessions(page)
    await pageRow(page, 'UNR').click()
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stop').click()
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    await expect(pageOf(page)).toBeHidden()
    expect(await routeCalls(app, 'chat.stop')).toBe(1)
    await expect.poll(() => endCodes(app)).toEqual(['user-stopped'])

    // Idle now: 「新对话」 of the page opens a blank session without asking.
    await openAllSessions(page)
    await page.getByTestId('sessions-new-chat').click()
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(pageOf(page)).toBeHidden()
    await expect(leave).toHaveCount(0)
    expect(await routeCalls(app, 'chat.stop')).toBe(1)
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('shell-chrome 验收 5 · session-basics 验收 20: a task keeps running while the page is open', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('page-running')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    await recordPushes(app)
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')

    // Search opens the same page over the running task and keeps the draft.
    await page.getByTestId('composer-input').fill('下一个问题')
    await openAllSessions(page)
    await expect(page.getByTestId('sessions-search')).toBeHidden()
    await page.getByTestId('sessions-back').click()
    await expect(pageOf(page)).toBeHidden()
    await page.getByTestId('sidebar-search').click()
    await expect(page.getByTestId('sessions-search')).toBeFocused()
    hold.resolve()
    await expect.poll(() => endCodes(app)).toEqual(['completed'])
    await expect(pageOf(page)).toBeVisible()
    expect(await routeCalls(app, 'chat.stop')).toBe(0)

    // The Run ended where nobody was looking (the page was over it): the session is unread, on the
    // page, in the sidebar and in what main stores (验收 26: 「全部会话页开着」 marks unread).
    await expect(pageRow(page, 'CUR').getByTestId('sessions-row-unread')).toBeVisible()
    await expect(rowOf(page, 'CUR').getByTestId('session-row-unread')).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'CUR')).unread).toBe(true)

    // Back at the session, the whole reply is there, the session is read again (the user opened it),
    // and the focus is in the message box (the press was a click: row-click-focus 验收 3).
    await pageRow(page, 'CUR').click()
    await expect(pageOf(page)).toBeHidden()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写，写完了。')
    await expect(page.getByTestId('composer-input')).toHaveValue('下一个问题')
    await expect(rowOf(page, 'CUR').getByTestId('session-row-unread')).toHaveCount(0)
    await expect.poll(async () => (await listedRow(page, 'CUR')).unread).toBe(false)
    await expect(page.getByTestId('composer-input')).toBeFocused()
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('session-basics 验收 26: a Run that ended behind the page is read once 「返回」 or Esc takes the user back to it', async () => {
  const first = deferred()
  const second = deferred()
  fake = await startFakeAnthropic({
    replies: [
      heldReply('还在写', first.promise, '，写完了。'),
      heldReply('又在写', second.promise, '，又写完了。'),
    ],
  })
  const userData = freshProfile('page-back-read')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    await recordPushes(app)
    const sidebarDot = rowOf(page, 'CUR').getByTestId('session-row-unread')

    // The Run ends under the page; 「返回」 shows the session again, and the user has seen it: read.
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    await openAllSessions(page)
    first.resolve()
    await expect.poll(() => endCodes(app)).toEqual(['completed'])
    await expect(pageRow(page, 'CUR').getByTestId('sessions-row-unread')).toBeVisible()
    await expect(sidebarDot).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'CUR')).unread).toBe(true)
    await page.getByTestId('sessions-back').click()
    await expect(pageOf(page)).toBeHidden()
    await expect(sidebarDot).toHaveCount(0)
    await expect.poll(async () => (await listedRow(page, 'CUR')).unread).toBe(false)

    // The same with Esc, for a second Run.
    await send(page, '再写一段。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('又在写')
    await openAllSessions(page)
    second.resolve()
    await expect.poll(() => endCodes(app)).toEqual(['completed', 'completed'])
    await expect(sidebarDot).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'CUR')).unread).toBe(true)
    await page.keyboard.press('Escape')
    await expect(pageOf(page)).toBeHidden()
    await expect(sidebarDot).toHaveCount(0)
    await expect.poll(async () => (await listedRow(page, 'CUR')).unread).toBe(false)
  } finally {
    first.resolve()
    second.resolve()
    await app.close()
  }
})

test('list-and-model-menu 验收 4 · session-basics 验收 20: a session the sidebar does not list, switched to from the page, leaves the focus on 「查看全部」', async () => {
  const userData = freshProfile('page-focus')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    // Both groups folded: the sidebar draws no row, as it does for a session outside its eight.
    await groupOf(page, 'pinned').getByTestId('sidebar-group-toggle').click()
    await groupOf(page, 'recent').getByTestId('sidebar-group-toggle').click()
    await expect(page.getByTestId('session-row')).toHaveCount(0)
    await openAllSessions(page)
    // Opened with the keyboard: a click would put the keyboard in the message box (row-click-focus
    // 验收 3), and only a key leaves the focus to where `pageCloseFocus` says.
    await pageRow(page, 'UNR').focus()
    await page.keyboard.press('Enter')
    await expect(pageOf(page)).toBeHidden()
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    // No row of the session to take it: not the page body, 「查看全部」 which opened the page.
    await expect(page.getByTestId('sidebar-view-all')).toBeFocused()
  } finally {
    await app.close()
  }
})

test('session-basics 验收 20: with the page open, what is done on a row of the sidebar keeps its focus in the sidebar', async () => {
  const userData = freshProfile('page-sidebar-focus')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)

    // 「改名」 opened from the sidebar's row and put away: the focus goes back to that row, not to
    // the page's row of the same session.
    await chooseFromRow(page, 'MIDX', 'rename')
    await page.getByTestId('rename-cancel').click()
    await expect(page.getByTestId('rename-dialog')).toBeHidden()
    await expect(rowOf(page, 'MIDX')).toBeFocused()

    // A on a sidebar row archives it; the focus goes to the sidebar row below, and the page stays.
    await rowOf(page, 'LONG').focus()
    await page.keyboard.press('a')
    await expect(rowOf(page, 'LONG')).toHaveCount(0)
    await expect(rowOf(page, 'BIG')).toBeFocused()
    await expect(pageOf(page)).toBeVisible()
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 4、8 · session-basics 验收 20: the page has a way out: 「返回」 and Esc go back to the open session, its draft kept, Esc taking search and select mode first', async () => {
  const userData = freshProfile('page-exit')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    const back = page.getByTestId('sessions-back')
    const toggle = page.getByTestId('sessions-select-toggle')
    const search = page.getByTestId('sessions-search')

    // 「返回」: back to the session on screen, the focus on its row in the sidebar.
    await openAllSessions(page)
    await expect(back).toBeVisible()
    await expect(back).toHaveAccessibleName('返回')
    await back.click()
    await expect(pageOf(page)).toBeHidden()
    await expect(rowOf(page, 'CUR')).toBeFocused()

    // A new conversation with a draft nobody sent is in no list: no row leads back to it, and a
    // way out of the page that is not a row is the only one.
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    const draft = page.getByTestId('composer-input')
    await draft.fill('写到一半的草稿')
    await openAllSessions(page)
    await back.click()
    await expect(pageOf(page)).toBeHidden()
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(draft).toHaveValue('写到一半的草稿')
    // The session has no row to take the focus: 「查看全部」, which opened the page, does.
    await expect(page.getByTestId('sidebar-view-all')).toBeFocused()

    // Esc with nothing on the page to put away does the same.
    await openAllSessions(page)
    await page.keyboard.press('Escape')
    await expect(pageOf(page)).toBeHidden()
    await expect(draft).toHaveValue('写到一半的草稿')
    await expect(page.getByTestId('sidebar-view-all')).toBeFocused()

    // A menu open on a row takes the Esc: it closes, the page stays.
    await openAllSessions(page)
    await openPageRowMenu(page, 'MIDX')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('session-menu')).toHaveCount(0)
    await expect(pageOf(page)).toBeVisible()

    // The search box takes it first (it puts the search away), then the page's own Esc closes.
    await page.getByTestId('sessions-search-toggle').click()
    await search.fill('周报')
    await expect.poll(() => pageKeys(page)).toEqual(['CUR'])
    await search.press('Escape')
    await expect(search).toBeHidden()
    await expect(pageOf(page)).toBeVisible()
    await expect.poll(() => pageKeys(page)).toEqual(ACTIVE_ORDER)

    // Select mode takes it next: it leaves select mode, the page stays.
    await toggle.click()
    await pageRow(page, 'UNR').click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('sessions-select-bar')).toBeHidden()
    await expect(pageOf(page)).toBeVisible()
    // With the box and select mode both there, the search box (focus in it) goes before select mode.
    await page.getByTestId('sessions-search-toggle').click()
    await toggle.click()
    await search.press('Escape')
    await expect(search).toBeHidden()
    await expect(page.getByTestId('sessions-select-bar')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('sessions-select-bar')).toBeHidden()
    await expect(pageOf(page)).toBeVisible()

    await expect(toggle).toBeFocused()
    // Nothing left to put away: the page closes, and the draft is still there.
    await page.keyboard.press('Escape')
    await expect(pageOf(page)).toBeHidden()
    await expect(draft).toHaveValue('写到一半的草稿')
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 8 · session-basics 验收 20: a tooltip on a batch button takes the Esc: it closes, select mode and the page stay', async () => {
  const userData = freshProfile('page-tooltip-esc')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const bar = page.getByTestId('sessions-select-bar')
    const open = page.locator('[data-popup-open]')
    await page.getByTestId('sessions-select-toggle').click()
    await pageRow(page, 'UNR').click()

    // The keyboard reaches a batch button and its tooltip opens; the focus is inside the page, so
    // its Esc would also reach the page's own handler.
    await batchButton(page, 'pin').focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(batchButton(page, 'pin')).toBeFocused()
    await expect(open).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(open).toHaveCount(0)
    await expect(bar).toBeVisible()
    await expect(pageOf(page)).toBeVisible()

    // With nothing open the next Esc is the page's: select mode first, then the page.
    await page.keyboard.press('Escape')
    await expect(bar).toBeHidden()
    await expect(pageOf(page)).toBeVisible()
    // The focus comes back to 「选择」 a frame after the bar goes; the page takes its Esc from inside.
    await expect(page.getByTestId('sessions-select-toggle')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(pageOf(page)).toBeHidden()
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 6、8 · session-basics 验收 22: both empty tabs say so on screen and hide Select', async () => {
  const userData = freshProfile('page-empty')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const select = page.getByTestId('sessions-select-toggle')
    const empty = page.getByTestId('sessions-empty')

    // 「已归档」 has one session and offers 「选择」; with it taken back the tab says so, and has none.
    await openTab(page, 'archived')
    await expect.poll(() => pageKeys(page)).toEqual(['ARCH'])
    await expect(select).toBeVisible()
    await expect(empty).toHaveCount(0)
    await openPageRowMenu(page, 'ARCH')
    await menuItem(page, 'unarchive').click()
    await expect(pageRow(page, 'ARCH')).toHaveCount(0)
    await expect(empty).toHaveText('还没有归档的会话')
    await expect(select).toHaveCount(0)

    // 「进行中」 has the ten; a word that matches none says so, and 「选择」 stays: the tab has rows.
    await openTab(page, 'active')
    await expect.poll(() => pageKeys(page)).toEqual(['ARCH', ...ACTIVE_ORDER])
    await expect(empty).toHaveCount(0)
    await page.getByTestId('sessions-search-toggle').click()
    await page.getByTestId('sessions-search').fill('zzz')
    await expect(page.getByTestId('sessions-no-match')).toHaveText('没有标题含“zzz”的会话')
    await expect(empty).toHaveCount(0)
    await expect(select).toBeVisible()
    await page.getByTestId('sessions-search-clear').click()

    // Everything archived at once: 「进行中」 says 「还没有对话」 and has no 「选择」; the sidebar keeps
    // 「查看全部」 (the sessions are there) and does not say there are none.
    await select.click()
    await page.getByTestId('sessions-select-all').click()
    await expect(page.getByTestId('sessions-select-count')).toHaveText('10 项已选')
    await batchButton(page, 'archive').click()
    await expect(empty).toHaveText('还没有对话')
    await expect(pageOf(page)).toBeFocused()
    await expect(select).toHaveCount(0)
    await expect(page.getByTestId('sidebar-group')).toHaveCount(0)
    await expect(page.getByTestId('sidebar-chats-empty')).toHaveCount(0)
    await expect(page.getByTestId('sidebar-view-all')).toBeVisible()

    // The ten are in 「已归档」 now, which offers 「选择」 again.
    await openTab(page, 'archived')
    await expect.poll(async () => (await pageKeys(page)).length).toBe(10)
    await expect(empty).toHaveCount(0)
    await expect(select).toBeVisible()
  } finally {
    await app.close()
  }
})

test('session-basics 验收 23: search filters the current tab by title without IPC', async () => {
  const userData = freshProfile('page-search')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const toggle = page.getByTestId('sessions-search-toggle')
    const input = page.getByTestId('sessions-search')
    const clear = page.getByTestId('sessions-search-clear')
    const none = page.getByTestId('sessions-no-match')

    // The icon opens a row under the tabs: a box with its hint, and a × at its right.
    await expect(input).toBeHidden()
    await toggle.click()
    await expect(input).toBeVisible()
    await expect(input).toHaveAttribute('placeholder', '搜索标题…')
    await expect(clear).toBeVisible()

    // Typing filters as it goes, on the title only (「要点」 is in the second sentence of the first
    // message of CUR, not in its title), and asks main for nothing: not one route is received.
    const before = await allRouteCalls(app)
    await input.pressSequentially('周报')
    await expect.poll(() => pageKeys(page)).toEqual(['CUR'])
    await input.fill('要点')
    await expect(none).toHaveText('没有标题含“要点”的会话')
    await expect.poll(() => pageKeys(page)).toEqual([])
    await input.fill('周报')
    await expect.poll(() => pageKeys(page)).toEqual(['CUR'])
    expect(await allRouteCalls(app)).toEqual(before)
    // The sidebar has no box for it.
    await expect(page.getByTestId('sidebar').locator('input')).toHaveCount(0)

    // A name the user gave counts, whatever its case, and the title it replaced does not.
    await chooseFromRow(page, 'MIDX', 'rename')
    await page.getByTestId('rename-input').fill('Weekly Digest')
    await page.getByTestId('rename-save').click()
    await expect(page.getByTestId('rename-dialog')).toBeHidden()
    await input.fill('WEEKLY')
    await expect.poll(() => pageKeys(page)).toEqual(['MIDX'])
    await input.fill('写一封')
    await expect(none).toHaveText('没有标题含“写一封”的会话')
    await expect.poll(() => pageKeys(page)).toEqual([])

    // The word stays over a change of tab, and filters the other tab.
    await input.fill('周报')
    await openTab(page, 'archived')
    await expect(input).toHaveValue('周报')
    await expect(none).toHaveText('没有标题含“周报”的会话')
    await input.fill('归档')
    await expect.poll(() => pageKeys(page)).toEqual(['ARCH'])
    await openTab(page, 'active')
    await expect(input).toHaveValue('归档')
    await expect(none).toHaveText('没有标题含“归档”的会话')

    // × clears the word and puts the box away; every row of the tab is back.
    await clear.click()
    await expect(input).toBeHidden()
    await expect.poll(() => pageKeys(page)).toEqual(ACTIVE_ORDER)

    await expect(toggle).toBeFocused()
    // Esc does the same from inside the box.
    await toggle.click()
    await input.fill('周报')
    await expect.poll(() => pageKeys(page)).toEqual(['CUR'])
    await input.press('Escape')
    await expect(input).toBeHidden()
    await expect.poll(() => pageKeys(page)).toEqual(ACTIVE_ORDER)
    await toggle.click()
    await expect(input).toHaveValue('')
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 5、6 · session-basics 验收 24: select mode checks rows, has a tri-state header and sets batch actions', async () => {
  const userData = freshProfile('page-select')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const toggle = page.getByTestId('sessions-select-toggle')
    const bar = page.getByTestId('sessions-select-bar')
    const count = page.getByTestId('sessions-select-count')
    const all = page.getByTestId('sessions-select-all')
    const boxes = page.getByTestId('sessions-row-check')

    // 「选择」: the bar says none are ticked, every row has a box, the header is empty, and the
    // buttons of 「进行中」 cannot be pressed yet.
    await expect(bar).toBeHidden()
    await expect(boxes).toHaveCount(0)
    await toggle.click()
    await expect(bar).toBeVisible()
    await expect(count).toHaveText('0 项已选')
    await expect(boxes).toHaveCount(9)
    expect(await checkState(all)).toBe('false')
    expect(await batchActions(page)).toEqual([
      { action: 'pin', enabled: false },
      { action: 'mark-unread', enabled: false },
      { action: 'archive', enabled: false },
      { action: 'delete', enabled: false },
    ])

    // A press on a row only ticks it: the window does not move, the page stays, the header is half.
    await pageRow(page, 'UNR').click()
    await expect(count).toHaveText('1 项已选')
    expect(await pickedKeys(page)).toEqual(['UNR'])
    await expectPageOverCurrent(page)
    await expect(pageOf(page)).toBeVisible()
    expect(await checkState(all)).toBe('mixed')
    expect((await batchActions(page)).map((button) => button.enabled)).toEqual([
      true,
      true,
      true,
      true,
    ])
    await pageRow(page, 'WAIT').click()
    await expect(count).toHaveText('2 项已选')
    expect(await pickedKeys(page)).toEqual(['UNR', 'WAIT'])
    await pageRow(page, 'UNR').click()
    await expect(count).toHaveText('1 项已选')
    expect(await pickedKeys(page)).toEqual(['WAIT'])

    // The header: from half, every row; from every row, none.
    await all.click()
    await expect(count).toHaveText('9 项已选')
    expect(await checkState(all)).toBe('true')
    expect(await pickedKeys(page)).toEqual(ACTIVE_ORDER)
    await all.click()
    await expect(count).toHaveText('0 项已选')
    expect(await checkState(all)).toBe('false')
    expect(await pickedKeys(page)).toEqual([])

    // Esc leaves select mode, and what was ticked is forgotten.
    await pageRow(page, 'CUR').click()
    await expect(count).toHaveText('1 项已选')
    await page.keyboard.press('Escape')
    await expect(bar).toBeHidden()
    await expect(boxes).toHaveCount(0)
    await toggle.click()
    await expect(count).toHaveText('0 项已选')

    // The × leaves it too; 「已归档」 has its own buttons, and ARCH ticked makes them pressable.
    await page.getByTestId('sessions-select-exit').click()
    await expect(bar).toBeHidden()
    await expect(toggle).toBeFocused()
    await openTab(page, 'archived')
    await toggle.click()
    expect(await batchActions(page)).toEqual([
      { action: 'mark-unread', enabled: false },
      { action: 'unarchive', enabled: false },
      { action: 'delete', enabled: false },
    ])
    await pageRow(page, 'ARCH').click()
    await expect(count).toHaveText('1 项已选')
    expect((await batchActions(page)).map((button) => button.enabled)).toEqual([true, true, true])
    await page.getByTestId('sessions-select-exit').click()
    await openTab(page, 'active')

    // A row's menu on the page has 「选择」 after the first section; it turns select mode on with
    // that row ticked.
    await openPageRowMenu(page, 'MIDX')
    expect(await menuActions(page)).toEqual([
      'mark-unread',
      'select',
      'pin',
      'rename',
      'archive',
      'delete',
    ])
    await menuItem(page, 'select').click()
    await expect(bar).toBeVisible()
    await expect(count).toHaveText('1 项已选')
    expect(await pickedKeys(page)).toEqual(['MIDX'])
    // In select mode the same item adds its row to the ticks already made and keeps them.
    await pageRow(page, 'UNR').click()
    await expect(count).toHaveText('2 项已选')
    await openPageRowMenu(page, 'WAIT')
    await menuItem(page, 'select').click()
    await expect(count).toHaveText('3 项已选')
    expect(await pickedKeys(page)).toEqual(['UNR', 'WAIT', 'MIDX'])
    await page.getByTestId('sessions-select-exit').click()

    // A change of the search word forgets the ticks, and the header then speaks for the rows left.
    await page.getByTestId('sessions-search-toggle').click()
    const input = page.getByTestId('sessions-search')
    await input.fill('周报')
    await expect.poll(() => pageKeys(page)).toEqual(['CUR'])
    await toggle.click()
    await pageRow(page, 'CUR').click()
    await expect(count).toHaveText('1 项已选')
    await input.fill('十二月')
    await expect.poll(() => pageKeys(page)).toEqual(['CUR'])
    await expect(count).toHaveText('0 项已选')
    expect(await pickedKeys(page)).toEqual([])
    await all.click()
    await expect(count).toHaveText('1 项已选')
    expect(await pickedKeys(page)).toEqual(['CUR'])
  } finally {
    await app.close()
  }
})

test('session-basics 验收 24: the batch actions set the mark on every ticked row and leave select mode', async () => {
  const userData = freshProfile('page-batch')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const toggle = page.getByTestId('sessions-select-toggle')
    const bar = page.getByTestId('sessions-select-bar')
    const archivedKeys = async (): Promise<string[]> => {
      await openTab(page, 'archived')
      const keys = await pageKeys(page)
      await openTab(page, 'active')
      return keys
    }

    // 标为未读 on a row that is unread already and one that is not: both are unread, none flipped.
    await toggle.click()
    await pageRow(page, 'UNR').click()
    await pageRow(page, 'MIDX').click()
    await batchButton(page, 'mark-unread').click()
    await expect(bar).toBeHidden()
    await expect(toggle).toBeFocused()
    await expect(page.getByTestId('sessions-row-unread')).toHaveCount(2)
    await expect(pageRow(page, 'UNR').getByTestId('sessions-row-unread')).toBeVisible()
    await expect(pageRow(page, 'MIDX').getByTestId('sessions-row-unread')).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'UNR')).unread).toBe(true)
    await expect.poll(async () => (await listedRow(page, 'MIDX')).unread).toBe(true)
    await expect(rowOf(page, 'MIDX').getByTestId('session-row-unread')).toBeVisible()

    // 置顶 on a row that is pinned already and one that is not: both pinned, and the page's order
    // is still the order of activity.
    await toggle.click()
    await pageRow(page, 'PIN1').click()
    await pageRow(page, 'WAIT').click()
    await batchButton(page, 'pin').click()
    await expect(bar).toBeHidden()
    await expect(toggle).toBeFocused()
    await expect.poll(async () => (await listedRow(page, 'PIN1')).pinnedAt).not.toBeNull()
    await expect.poll(async () => (await listedRow(page, 'WAIT')).pinnedAt).not.toBeNull()
    await expect
      .poll(async () => (await groupKeys(page, 'pinned')).toSorted())
      .toEqual(['PIN1', 'PIN2', 'PINX', 'WAIT'])
    expect(await pageKeys(page)).toEqual(ACTIVE_ORDER)

    // 归档: the two leave 「进行中」 and the sidebar and are in 「已归档」, a pinned one unpinned.
    await toggle.click()
    await pageRow(page, 'LONG').click()
    await pageRow(page, 'PINX').click()
    await batchButton(page, 'archive').click()
    await expect(bar).toBeHidden()
    await expect(toggle).toBeFocused()
    await expect
      .poll(() => pageKeys(page))
      .toEqual(ACTIVE_ORDER.filter((key) => key !== 'LONG' && key !== 'PINX'))
    const sidebar = await sidebarKeys(page)
    expect(sidebar).not.toContain('LONG')
    expect(sidebar).not.toContain('PINX')
    await expect.poll(async () => (await listedRow(page, 'LONG')).archived).toBe(true)
    await expect.poll(async () => (await listedRow(page, 'PINX')).archived).toBe(true)
    expect((await listedRow(page, 'PINX')).pinnedAt).toBeNull()
    expect(await archivedKeys()).toEqual(['ARCH', 'LONG', 'PINX'])

    // 取消归档 in 「已归档」: the two are back in 「进行中」 where their activity puts them, and
    // not pinned.
    await openTab(page, 'archived')
    await toggle.click()
    await pageRow(page, 'LONG').click()
    await pageRow(page, 'PINX').click()
    await batchButton(page, 'unarchive').click()
    await expect(bar).toBeHidden()
    await expect(toggle).toBeFocused()
    await expect.poll(() => pageKeys(page)).toEqual(['ARCH'])
    await openTab(page, 'active')
    await expect.poll(() => pageKeys(page)).toEqual(ACTIVE_ORDER)
    await expect.poll(async () => (await listedRow(page, 'LONG')).archived).toBe(false)
    await expect.poll(async () => (await listedRow(page, 'PINX')).archived).toBe(false)
    expect((await listedRow(page, 'PINX')).pinnedAt).toBeNull()
  } finally {
    await app.close()
  }
})

test('session-basics 验收 10: single keys on a row of the page act outside select mode and do nothing inside it', async () => {
  const userData = freshProfile('page-keys')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const row = pageRow(page, 'MIDX')
    const dot = row.getByTestId('sessions-row-unread')

    // Outside select mode U marks the focused row unread, as in the sidebar.
    await row.focus()
    await expect(row).toBeFocused()
    await page.keyboard.press('u')
    await expect(dot).toBeVisible()
    await expect.poll(async () => (await listedRow(page, 'MIDX')).unread).toBe(true)
    const marks = await routeCalls(app, 'session.mark')

    // In select mode the same keys, either case, ask for nothing.
    await page.getByTestId('sessions-select-toggle').click()
    await row.focus()
    await expect(row).toBeFocused()
    for (const key of [
      'u',
      'p',
      'r',
      'a',
      'd',
      'Shift+U',
      'Shift+P',
      'Shift+R',
      'Shift+A',
      'Shift+D',
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one key after another
      await page.keyboard.press(key)
    }
    await page.waitForTimeout(300)
    await expectNoDialog(page)
    await expect(dot).toBeVisible()
    expect(await routeCalls(app, 'session.mark')).toBe(marks)
    expect(await routeCalls(app, 'session.rename')).toBe(0)
    expect(await routeCalls(app, 'session.delete')).toBe(0)
    const stored = await listedRow(page, 'MIDX')
    expect(stored).toMatchObject({ unread: true, pinnedAt: null, archived: false })
    await expect(page.getByTestId('sessions-select-count')).toHaveText('0 项已选')
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 7 · session-basics 验收 25: batch delete confirms N sessions, deletes them in one request and keeps the folder', async () => {
  home = makeFolderTree('page-delete-home', {})
  const userData = freshProfile('page-delete')
  let launched = await launchSessions(userData, { env: { HOME: home.real } })
  try {
    test.skip(
      !(await followsHome(launched.app, home.real)),
      'this Electron does not take its home from HOME',
    )
    let { page } = launched
    await listLoaded(page)
    const folder = dedicatedFolder(home.real, 'MIDX')
    await openAllSessions(page)
    const confirm = page.getByTestId('delete-dialog')
    const gone: FixtureKey[] = ['MIDX', 'LONG', 'PINX']

    // Three ticked rows, 「删除」: the box says how many, and what the single box says, with the
    // sentence about the dedicated folder (MIDX has one). The focus is on 「取消」; no tick-box.
    await page.getByTestId('sessions-select-toggle').click()
    for (const key of gone) {
      // oxlint-disable-next-line no-await-in-loop -- one row after another
      await pageRow(page, key).click()
    }
    await expect(page.getByTestId('sessions-select-count')).toHaveText('3 项已选')
    await batchButton(page, 'delete').click()
    await expect(confirm).toBeVisible()
    await expect(confirm).toContainText('删除 3 个会话？')
    await expect(confirm).toContainText('会永久删除，不能撤销。')
    await expect(confirm).toContainText('专用文件夹会保留。')
    await expect(confirm).not.toContainText('正在跑的任务会先停下。')
    await expect(page.getByTestId('delete-cancel')).toBeFocused()
    await expect(confirm.getByRole('checkbox')).toHaveCount(0)
    // Nothing is deleted until 「删除」.
    expect(await routeCalls(launched.app, 'session.delete')).toBe(0)

    // Pressed: the three rows go from the page and the sidebar, one request was made for the three,
    // select mode is over, the folder the session made for itself is still there.
    await page.getByTestId('delete-confirm').click()
    await expect(confirm).toBeHidden()
    await expect
      .poll(() => pageKeys(page))
      .toEqual(ACTIVE_ORDER.filter((key) => !gone.includes(key as FixtureKey)))
    const sidebar = await sidebarKeys(page)
    for (const key of gone) expect(sidebar).not.toContain(key)
    await expect(page.getByTestId('sessions-select-bar')).toBeHidden()
    // The button that was pressed is gone with the bar: the focus is on 「选择」, not on the body.
    await expect(page.getByTestId('sessions-select-toggle')).toBeFocused()
    const ids = await listedIds(page)
    for (const key of gone) expect(ids).not.toContain(FIXTURE[key].id)
    await expect.poll(() => routeCalls(launched.app, 'session.delete')).toBe(1)
    expect(existsSync(folder)).toBe(true)

    // Deleted for good: after a restart the three are not listed, the other seven are.
    await launched.app.close()
    launched = await launchSessions(userData, { env: { HOME: home.real } })
    page = launched.page
    await listLoaded(page)
    await openAllSessions(page)
    await expect
      .poll(() => pageKeys(page))
      .toEqual(ACTIVE_ORDER.filter((key) => !gone.includes(key as FixtureKey)))
    expect(await listedIds(page)).toHaveLength(7)
  } finally {
    await launched.app.close()
  }
})

test('list-and-model-menu 验收 7 · session-basics 验收 25: a batch delete answered after the user closed its box leaves the focus where the user is', async () => {
  const userData = freshProfile('page-delete-late')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const toggle = page.getByTestId('sessions-select-toggle')
    const bar = page.getByTestId('sessions-select-bar')
    const search = page.getByTestId('sessions-search')
    const confirm = page.getByTestId('delete-dialog')
    // The rAF that puts the focus on 「选择」 runs a frame or two after the answer; looking sooner
    // would see the focus where the user left it even if the page was about to take it.
    const afterFrames = (): Promise<void> =>
      page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      )
    const startDelete = async (keys: FixtureKey[]): Promise<() => Promise<void>> => {
      // main answers the delete only when the test lets it, so that the user can go on meanwhile.
      const release = await holdRoute(app, 'session.delete')
      await toggle.click()
      for (const key of keys) {
        // oxlint-disable-next-line no-await-in-loop -- one row after another
        await pageRow(page, key).click()
      }
      await batchButton(page, 'delete').click()
      await page.getByTestId('delete-confirm').click()
      await expect(page.getByTestId('delete-cancel')).toHaveText('关闭')
      // 「关闭」 puts the box away; the delete goes on in the background.
      await page.getByTestId('delete-cancel').click()
      await expect(confirm).toBeHidden()
      await expect.poll(() => heldRouteArrived(app)).toBe(true)
      return release
    }

    // The focus fell with the box and the bar's button: 「选择」 takes it when the answer comes.
    const first = await startDelete(['BIG', 'LONG'])
    await first()
    await expect(bar).toBeHidden()
    await expect(pageRow(page, 'BIG')).toHaveCount(0)
    await afterFrames()
    await expect(toggle).toBeFocused()

    // The user is typing in the search box when the answer comes: the focus stays there, and the
    // keys go on landing in it.
    const second = await startDelete(['MIDX', 'UNR'])
    await page.getByTestId('sessions-search-toggle').click()
    await expect(search).toBeFocused()
    await search.fill('周报')
    await second()
    await expect(bar).toBeHidden()
    await expect.poll(async () => (await listedIds(page)).includes(FIXTURE.MIDX.id)).toBe(false)
    await afterFrames()
    await expect(search).toBeFocused()
    await page.keyboard.type('x')
    await expect(search).toHaveValue('周报x')
    expect(await routeCalls(app, 'session.delete')).toBe(2)
  } finally {
    await app.close()
  }
})
