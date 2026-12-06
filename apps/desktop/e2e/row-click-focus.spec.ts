import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import { routeCalls } from './helpers/navigation.js'
import {
  currentKeys,
  freshProfile,
  heldReply,
  launchSessions,
  listLoaded,
  openAllSessions,
  pageOf,
  pageRow,
  rowOf,
  switchTo,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { send } from './helpers/tools.js'

/**
 * row-click-focus (docs/features/row-click-focus): where the keyboard lands once a session row is
 * opened. A pointer's press (a mouse click, a tap) puts it in the message box, so the next thing typed
 * is a message (验收 1, 3); a key on a focused row (Enter, Space) leaves it on the row that is now the
 * current one, where the single keys act (验收 2, 3); a press that is not taken (「留在这里」) moves
 * nothing (验收 4). The functions that decide it are checked by test/renderer-composer-focus.test.ts
 * and test/renderer-row-click-focus.test.ts. The sessions are the ten of
 * `test/support/fixtures/session-list.db`; no message is sent unless a case is about a running task.
 */
let fake: FakeAnthropic | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
})

test('row-click-focus 验收 1: a click on another row of the sidebar opens it with the keyboard in the message box', async () => {
  const userData = freshProfile('row-click-sidebar')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    const input = page.getByTestId('composer-input')
    await expect.poll(() => currentKeys(page)).toEqual(['CUR'])

    // The click moves the window and the sidebar is drawn anew; the box has the keyboard, not the row.
    await switchTo(page, 'MIDX')
    await expect(page.getByTestId('assistant-text').last()).toHaveText(FIXTURE.MIDX.reply)
    await expect(input).toBeFocused()
    await expect(rowOf(page, 'MIDX')).not.toBeFocused()

    // What is typed next goes into the box, with no click on it first.
    await page.keyboard.type('接着写')
    await expect(input).toHaveValue('接着写')
  } finally {
    await app.close()
  }
})

test('row-click-focus 验收 2: Enter on a focused row opens it and leaves the keyboard on the new current row, where the single keys act', async () => {
  const userData = freshProfile('row-key-sidebar')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    const marks = (): Promise<number> => routeCalls(app, 'session.mark')
    const dot = rowOf(page, 'UNR').getByTestId('session-row-unread')
    await expect(dot).toBeVisible()

    await rowOf(page, 'UNR').focus()
    await page.keyboard.press('Enter')
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    // The sidebar is drawn anew for the session: the row of it holds the keyboard, the box does not.
    await expect(rowOf(page, 'UNR')).toBeFocused()
    await expect(page.getByTestId('composer-input')).not.toBeFocused()

    // Opened in a window that has the focus, it is read; U on the row marks it unread again.
    await expect(dot).toHaveCount(0)
    await expect.poll(marks).toBe(1)
    await page.keyboard.press('u')
    await expect(dot).toBeVisible()
    await expect.poll(marks).toBe(2)

    // Space opens a row the same way.
    await rowOf(page, 'MIDX').focus()
    await page.keyboard.press(' ')
    await expect(rowOf(page, 'MIDX')).toHaveAttribute('aria-current', 'page')
    await expect(rowOf(page, 'MIDX')).toBeFocused()
    await expect(page.getByTestId('composer-input')).not.toBeFocused()
  } finally {
    await app.close()
  }
})

test('row-click-focus 验收 3: a click on a row of the all-sessions page closes it with the keyboard in the message box; 「返回」 and Esc go to the sidebar’s current row', async () => {
  const userData = freshProfile('row-click-page')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    const input = page.getByTestId('composer-input')
    const back = page.getByTestId('sessions-back')

    // Another session: the window moves to it, the page goes, and the box has the keyboard.
    await openAllSessions(page)
    await pageRow(page, 'UNR').click()
    await expect(pageOf(page)).toBeHidden()
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    await expect(input).toBeFocused()
    await page.keyboard.type('接着写')
    await expect(input).toHaveValue('接着写')

    // The row of the session on screen only returns to it: the box has the keyboard as well.
    await openAllSessions(page)
    await pageRow(page, 'UNR').click()
    await expect(pageOf(page)).toBeHidden()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('接着写')

    // 「返回」 and Esc are not a press on a row: the sidebar's row of the session on screen.
    await openAllSessions(page)
    await back.click()
    await expect(pageOf(page)).toBeHidden()
    await expect(rowOf(page, 'UNR')).toBeFocused()
    await openAllSessions(page)
    await page.keyboard.press('Escape')
    await expect(pageOf(page)).toBeHidden()
    await expect(rowOf(page, 'UNR')).toBeFocused()
  } finally {
    await app.close()
  }
})

test('row-click-focus 验收 3: Enter on a focused row of the all-sessions page closes it and leaves the keyboard on the sidebar’s current row', async () => {
  const userData = freshProfile('row-key-page')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    await openAllSessions(page)
    await pageRow(page, 'MIDX').focus()
    await page.keyboard.press('Enter')
    await expect(pageOf(page)).toBeHidden()
    await expect(rowOf(page, 'MIDX')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.MIDX.firstText)
    await expect(rowOf(page, 'MIDX')).toBeFocused()
    await expect(page.getByTestId('composer-input')).not.toBeFocused()

    // The row of the session on screen, opened with a key, only returns to it: the same place.
    await openAllSessions(page)
    await pageRow(page, 'MIDX').focus()
    await page.keyboard.press('Enter')
    await expect(pageOf(page)).toBeHidden()
    await expect(rowOf(page, 'MIDX')).toBeFocused()
    await expect(page.getByTestId('composer-input')).not.toBeFocused()
  } finally {
    await app.close()
  }
})

test('row-click-focus 验收 4: with a task running, 「留在这里」 after a click on another row moves nothing and leaves the keyboard off the message box', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('row-click-stay')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    const leave = page.getByTestId('leave-run')
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')

    // The click asks first; the session stays, the Run goes on, and the dialog gives the keyboard
    // back to the row that opened it, not to the box.
    await rowOf(page, 'UNR').click()
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stay').click()
    await expect(leave).toBeHidden()
    expect(await currentKeys(page)).toEqual(['CUR'])
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    await expect(rowOf(page, 'UNR')).toBeFocused()
    await expect(page.getByTestId('composer-input')).not.toBeFocused()

    // The press that was not taken leaves nothing behind. A click answered with 「停止任务」 is a
    // pointer's like any other: once the window has moved, the box has the keyboard.
    await rowOf(page, 'UNR').click()
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stop').click()
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    await expect(page.getByTestId('composer-input')).toBeFocused()
  } finally {
    hold.resolve()
    await app.close()
  }
})
