import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import {
  countNavigations,
  flushRendererErrors,
  launchWithoutRoot,
  renderThrowEnv,
  rendererErrorLines,
  rendererThrowOf,
} from './helpers/history.js'
import { endCodes, routeCalls } from './helpers/navigation.js'
import {
  chooseFromRow,
  currentKeys,
  expectNoDialog,
  freshProfile,
  groupOf,
  heldReply,
  launchSessions,
  listLoaded,
  pageOf,
  rowOf,
  sidebarKeys,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { recordPushes, send } from './helpers/tools.js'

/**
 * session-basics (docs/features/session-basics) segment 4, the two error views (§渲染端 「错误边界」
 * and 「测试接缝」): what the window shows, and does, when the interface throws while it draws.
 * 验收 29 makes the message area throw once a run's first words have come in, with the rest of the
 * reply held; 验收 30 makes the whole window throw as soon as it draws. The switch is the e2e seam
 * `TENON_E2E_RENDER_THROW` (helpers/history.ts says what it does); that it is a switch only for what
 * is not installed and only for its two words is checked by test/session-basics-render-throw.test.ts.
 * The sessions are the ten of `test/support/fixtures/session-list.db`; CUR is the one the window
 * opens on.
 */
let fake: FakeAnthropic | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
})

test('dialogs-turn-end 验收 4、session-basics 验收 29: a message-area error during a held run keeps the sidebar, asks before reload, goes back to the list and logs one line', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('error-message')
  const { app, page } = await launchSessions(userData, {
    baseURL: fake.baseURL,
    env: renderThrowEnv('message'),
  })
  const navigations = countNavigations(page)
  const leave = page.getByTestId('leave-run')
  const view = page.getByTestId('error-message')
  try {
    await listLoaded(page)
    await recordPushes(app)
    expect(await rendererThrowOf(page)).toBe('message')
    await expect(view).toHaveCount(0)
    // A run of the same error from the start-up that has not been written is ended first, so that what
    // is counted from here is only what the throw adds.
    await flushRendererErrors(page, userData)
    const before = rendererErrorLines(userData).length

    // A run starts and its first words arrive: the message area, and only it, becomes the error view.
    await send(page, '继续写。')
    await expect(view).toBeVisible()
    await expect(view).toContainText('这个会话显示出错了')
    await expect(view.getByTestId('error-message-reload')).toHaveText('重新载入')
    await expect(view.getByTestId('error-message-list')).toHaveText('回到列表')
    // The input that had the keyboard went with the area: the heading takes it, so the keyboard and a
    // screen reader are where the error is, and the buttons are one Tab away.
    await expect(view.getByTestId('error-message-title')).toBeFocused()
    await expect(view.getByTestId('error-message-title')).toHaveCSS('font-size', '15px')
    await expect(view).toHaveCSS('gap', '12px')
    const buttons = view.getByRole('button')
    await expect(buttons).toHaveText(['回到列表', '重新载入'])
    await expect(buttons.first()).toHaveCSS('height', '28px')
    await expect(buttons.last()).toHaveCSS('height', '28px')
    const left = await buttons.first().boundingBox()
    const right = await buttons.last().boundingBox()
    expect(right!.x - left!.x - left!.width).toBe(8)
    await page.keyboard.press('Tab')
    await expect(view.getByTestId('error-message-list')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(view.getByTestId('error-message-reload')).toBeFocused()
    await expect(page.getByTestId('user-text')).toHaveCount(0)
    await expect(page.getByTestId('assistant-text')).toHaveCount(0)

    // The sidebar is as it was and answers: a group folds and opens again.
    await expect(page.getByTestId('error-window')).toHaveCount(0)
    await expect(rowOf(page, 'UNR')).toBeVisible()
    const toggle = groupOf(page, 'recent').getByTestId('sidebar-group-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(rowOf(page, 'UNR')).toBeVisible()

    // The log has one more `renderer.error` line than before: the error, once. A line that came twice
    // would show as a second one (the same words as a count that is written when the next one comes,
    // other words as a line of their own), so the run is ended before looking.
    await expect.poll(() => rendererErrorLines(userData).length).toBeGreaterThan(before)
    await flushRendererErrors(page, userData)
    expect(rendererErrorLines(userData)).toHaveLength(before + 1)

    // 「重新载入」 asks first, since a task is running; 「留在这里」 reloads nothing and stops nothing.
    await view.getByTestId('error-message-reload').click()
    await expect(leave).toBeVisible()
    await leave.getByTestId('leave-stay').click()
    await expect(leave).toBeHidden()
    await expect(view).toBeVisible()
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    expect(navigations()).toBe(0)

    // 「回到列表」 opens the all-sessions page over it, and stops nothing.
    await view.getByTestId('error-message-list').click()
    await expect(pageOf(page)).toBeVisible()
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    await expect(leave).toHaveCount(0)

    // The held reply is let go: the run ends as it would have, behind the error view and the page.
    hold.resolve()
    await expect.poll(() => endCodes(app)).toEqual(['completed'])
    expect(await routeCalls(app, 'chat.stop')).toBe(0)

    // Another session: the message area is back, and does not fail again.
    await rowOf(page, 'UNR').click()
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.UNR.firstText)
    await expect(view).toHaveCount(0)
    await expect(pageOf(page)).toBeHidden()
    expect(await currentKeys(page)).toEqual(['UNR'])
    // And the session that failed draws too, now: what the run said is in it.
    await rowOf(page, 'CUR').click()
    await expect(rowOf(page, 'CUR')).toHaveAttribute('aria-current', 'page')
    // The reply is two text blocks (the fake endpoint opens one for each step), so the message is
    // looked at as a whole, not its last block.
    const reply = page.getByTestId('assistant-message').last()
    await expect(reply).toContainText('还在写')
    await expect(reply).toContainText('，写完了。')
    await expect(view).toHaveCount(0)
    await page.waitForTimeout(500)
    await expect(view).toHaveCount(0)
    await flushRendererErrors(page, userData)
    expect(rendererErrorLines(userData)).toHaveLength(before + 1)
    expect(navigations()).toBe(0)
  } finally {
    hold.resolve()
    await app.close()
  }
})

/**
 * The message area's error comes from data (a run's first words), not from anything the user did, so
 * it must not take the keyboard from what the user is in the middle of (spec §渲染端 「错误边界」): the
 * top bar's title being edited saves on blur, so a heading that took the focus would save half a name
 * and send `session.rename`. The run is held before its first words, so the title is open and has
 * words typed in it when the words come and the area fails.
 */
test('session-basics 验收 29: an error that comes while the top bar title is being edited leaves the focus, the typed words and the name alone', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'wait', until: hold.promise },
          { type: 'text', text: '还在写' },
        ],
      },
    ],
  })
  const userData = freshProfile('error-title-edit')
  const { app, page } = await launchSessions(userData, {
    baseURL: fake.baseURL,
    env: renderThrowEnv('message'),
  })
  const view = page.getByTestId('error-message')
  const bar = page.getByTestId('app-title')
  const field = page.getByTestId('app-title-input')
  try {
    await listLoaded(page)
    await expect(bar).toHaveText(FIXTURE.CUR.title)
    await send(page, '继续写。')
    await expect(page.getByTestId('user-text').last()).toHaveText('继续写。')
    await expect(view).toHaveCount(0)

    // The title is open with half a name in it, and the run's first words are still to come.
    await bar.click()
    await expect(field).toBeFocused()
    await field.fill('改到一半')
    await expect(field).toHaveValue('改到一半')

    // They come: the message area becomes the error view, and the title keeps what it had.
    hold.resolve()
    await expect(view).toBeVisible()
    await expect(field).toBeFocused()
    await expect(field).toHaveValue('改到一半')
    await expect(view.getByTestId('error-message-title')).not.toBeFocused()
    await page.waitForTimeout(500)
    await expect(field).toBeFocused()
    await expect(field).toHaveValue('改到一半')
    expect(await routeCalls(app, 'session.rename')).toBe(0)

    // Esc puts the name back: nothing was saved on the way.
    await field.press('Escape')
    await expect(field).toHaveCount(0)
    await expect(bar).toHaveText(FIXTURE.CUR.title)
    expect(await routeCalls(app, 'session.rename')).toBe(0)
  } finally {
    hold.resolve()
    await app.close()
  }
})

/**
 * 「重新载入」 of the message area is the way back into the session by its id (spec §对 02 的增补, 02
 * §离开会话 第 4 条): after the leave question, the session that failed is opened again, tail read and
 * all, and the window is not loaded again. The session is CUR, archived first: it stays on screen, but
 * it is no longer what `session.latest` answers (the newest session that is not archived, UNR), so a
 * reload that fell back on a fresh window would show another session. `running` is whether the run
 * that made the area fail is still going when the button is pressed.
 */
async function reloadReopensTheSession(running: boolean): Promise<void> {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile(running ? 'error-reload-running' : 'error-reload-ended')
  const { app, page } = await launchSessions(userData, {
    baseURL: fake.baseURL,
    env: renderThrowEnv('message'),
  })
  const navigations = countNavigations(page)
  const leave = page.getByTestId('leave-run')
  const view = page.getByTestId('error-message')
  try {
    await listLoaded(page)
    await recordPushes(app)
    await chooseFromRow(page, 'CUR', 'archive')
    await expect(rowOf(page, 'CUR')).toHaveCount(0)
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.CUR.firstText)
    await flushRendererErrors(page, userData)
    const before = rendererErrorLines(userData).length

    await send(page, '继续写。')
    await expect(view).toBeVisible()
    if (!running) {
      hold.resolve()
      await expect.poll(() => endCodes(app)).toEqual(['completed'])
    }

    await view.getByTestId('error-message-reload').click()
    if (running) {
      // A task is going: the question comes first, and 「停止任务」 stops it, once.
      await expect(leave).toBeVisible()
      await leave.getByTestId('leave-stop').click()
      await expect(leave).toBeHidden()
      await expect.poll(() => routeCalls(app, 'chat.stop')).toBe(1)
    } else {
      await expect(leave).toHaveCount(0)
      expect(await routeCalls(app, 'chat.stop')).toBe(0)
    }

    // Back in the session that failed, not in the newest one that is not archived, and the window was
    // not loaded again.
    await expect(view).toHaveCount(0)
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.CUR.firstText)
    await expect(page.getByTestId('user-text').last()).toHaveText('继续写。')
    if (!running) {
      const reply = page.getByTestId('assistant-message').last()
      await expect(reply).toContainText('还在写')
      await expect(reply).toContainText('，写完了。')
    }
    await expect(page.getByTestId('composer-input')).toBeVisible()
    expect(navigations()).toBe(0)
    expect(await sidebarKeys(page)).not.toContain('CUR')

    // It does not fail again: the switch threw once and is spent.
    await page.waitForTimeout(500)
    await expect(view).toHaveCount(0)
    await flushRendererErrors(page, userData)
    expect(rendererErrorLines(userData)).toHaveLength(before + 1)
    expect(navigations()).toBe(0)
  } finally {
    hold.resolve()
    await app.close()
  }
}

test('session-basics 验收 29: 「重新载入」 while the task runs asks, stops it and opens the same session again', async () => {
  await reloadReopensTheSession(true)
})

test('session-basics 验收 29: 「重新载入」 after the task ended asks nothing and opens the same session again', async () => {
  await reloadReopensTheSession(false)
})

test('session-basics 验收 30: a window-wide error warns that reload stops the task, reloads once and does not throw again', async () => {
  const userData = freshProfile('error-window')
  const { app, page } = await launchWithoutRoot({
    userData,
    env: renderThrowEnv('window'),
  })
  const dialogs: string[] = []
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message())
    void dialog.dismiss()
  })
  const navigations = countNavigations(page)
  const view = page.getByTestId('error-window')
  try {
    // The whole window is the error view: the sentence, what a reload does, and the button. The
    // sidebar and the message area are not drawn.
    await expect(view).toBeVisible()
    await expect(view).toContainText('界面出错了')
    await expect(view).toContainText('重新载入会停下正在跑的任务。')
    await expect(view.getByTestId('error-window-reload')).toHaveText('重新载入')
    // The heading has the keyboard; 「重新载入」, which stops the task, is not what a stray key presses.
    await expect(view.getByTestId('error-window-title')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(view.getByTestId('error-window-reload')).toBeFocused()
    await expect(page.getByTestId('session-row')).toHaveCount(0)
    await expect(page.getByTestId('thread')).toHaveCount(0)
    await expect(page.getByTestId('error-message')).toHaveCount(0)
    expect(await rendererThrowOf(page)).toBe('window')
    // No box asks anything: the warning is the sentence on the view itself.
    await expectNoDialog(page)
    expect(dialogs).toEqual([])
    expect(navigations()).toBe(0)

    // The error is in the log, and a run of it is ended so that what follows can be told from it.
    await expect.poll(() => rendererErrorLines(userData).length).toBeGreaterThan(0)
    await flushRendererErrors(page, userData)
    const logged = rendererErrorLines(userData)

    // 「重新载入」: the window loads again, once, and what it draws is the interface.
    await view.getByTestId('error-window-reload').click()
    await expect.poll(() => navigations()).toBe(1)
    await expect(page.getByTestId('app-root')).toBeVisible()
    await listLoaded(page)
    await expect(view).toHaveCount(0)
    await expect(page.getByTestId('error-message')).toHaveCount(0)
    // Still the window the switch was set for, and it does not throw a second time: nothing reloads
    // again, no error view comes back, and the log has no new line of it.
    expect(await rendererThrowOf(page)).toBe('window')
    await page.waitForTimeout(1500)
    expect(navigations()).toBe(1)
    await expect(view).toHaveCount(0)
    await listLoaded(page)
    await flushRendererErrors(page, userData)
    expect(rendererErrorLines(userData)).toHaveLength(logged.length)
    expect(dialogs).toEqual([])
  } finally {
    await app.close()
  }
})
