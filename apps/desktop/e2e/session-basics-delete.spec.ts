import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import type { FixtureKey } from '../test/support/session-list-fixture.js'
import { endCodes, routeCalls, waitingSessions } from './helpers/navigation.js'
import {
  chooseFromRow,
  chooseFromTopBar,
  freshProfile,
  heldReply,
  heldRouteArrived,
  holdRoute,
  launchSessions,
  listLoaded,
  listedIds,
  rowOf,
  sidebarKeys,
  switchTo,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { makeFolderTree, recordPushes, send } from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * session-basics (docs/features/session-basics) segment 2, deleting: the confirmation box, with the
 * text it carries and the way it can be put away (验收 18), and deleting the session that is open
 * (验收 19). The sessions are the ten of `test/support/fixtures/session-list.db`.
 *
 * A session's own folder is `<home>/Tenon/workspaces/local/personal/<id>`; the app is given a `HOME`
 * of this test's, and the folder is made there before the box is opened, which is what the box's
 * 「专用文件夹会保留。」 asks main about (`session.deletePreview`). Platforms whose Electron does not
 * take its home from `HOME` skip those cases: e2e only runs in full on Linux.
 */
let fake: FakeAnthropic | undefined
let home: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  home?.dispose()
  home = undefined
})

/** A fake home for the app, and the dedicated folder of a fixture session made in it. */
function dedicatedFolder(folderOfHome: string, key: FixtureKey): string {
  const folder = join(folderOfHome, 'Tenon', 'workspaces', 'local', 'personal', FIXTURE[key].id)
  mkdirSync(folder, { recursive: true })
  return folder
}

async function followsHome(app: ElectronApplication, wanted: string): Promise<boolean> {
  const actual = await app.evaluate(({ app: electron }) => electron.getPath('home'))
  return actual === wanted
}

test('session-basics 验收 18: the delete confirmation shows its copy, defaults to cancel and can be dismissed', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  home = makeFolderTree('delete-copy-home', {})
  const userData = freshProfile('delete-copy')
  const { app, page } = await launchSessions(userData, {
    baseURL: fake.baseURL,
    env: { HOME: home.real },
  })
  try {
    test.skip(
      !(await followsHome(app, home.real)),
      'this Electron does not take its home from HOME',
    )
    await listLoaded(page)
    const folder = dedicatedFolder(home.real, 'MIDX')
    const confirm = page.getByTestId('delete-dialog')
    const cancel = page.getByTestId('delete-cancel')
    const remove = page.getByTestId('delete-confirm')
    const deletes = (): Promise<number> => routeCalls(app, 'session.delete')

    // The box: title, the one sentence of body, and the sentence about the dedicated folder.
    await chooseFromRow(page, 'MIDX', 'delete')
    await expect(confirm).toBeVisible()
    await expect(confirm).toContainText('删除这个会话？')
    await expect(confirm).toContainText('会永久删除，不能撤销。')
    await expect(confirm).toContainText('专用文件夹会保留。')
    await expect(confirm).not.toContainText('正在跑的任务会先停下。')
    // 「取消」 on the left, 「删除」 on the right, the focus on 「取消」, and no tick-box.
    await expect(cancel).toHaveText('取消')
    await expect(remove).toHaveText('删除')
    await expect(cancel).toBeFocused()
    const [left, right] = await Promise.all([cancel.boundingBox(), remove.boundingBox()])
    expect(left).not.toBeNull()
    expect(right).not.toBeNull()
    expect(left!.x).toBeLessThan(right!.x)
    await expect(confirm.getByRole('checkbox')).toHaveCount(0)

    // Esc, and 「取消」, put it away without deleting anything.
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    await chooseFromRow(page, 'MIDX', 'delete')
    await expect(confirm).toBeVisible()
    await cancel.click()
    await expect(confirm).toBeHidden()
    expect(await deletes()).toBe(0)
    await expect(rowOf(page, 'MIDX')).toBeVisible()
    expect(existsSync(folder)).toBe(true)

    // A session with no folder of its own has no sentence about it.
    await chooseFromRow(page, 'LONG', 'delete')
    await expect(confirm).toContainText('会永久删除，不能撤销。')
    await expect(confirm).not.toContainText('专用文件夹会保留。')
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()

    // A session whose task is running: the sentence that the task stops first.
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    await chooseFromRow(page, 'CUR', 'delete')
    await expect(confirm).toBeVisible()
    await expect(confirm).toContainText('正在跑的任务会先停下。')
    await expect(confirm).toContainText('会永久删除，不能撤销。')
    await expect(cancel).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(confirm).toBeHidden()
    expect(await deletes()).toBe(0)
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('session-basics 验收 18: the delete button shows the work under way, the box can be closed meanwhile, and the session is gone for good', async () => {
  home = makeFolderTree('delete-gone-home', {})
  const userData = freshProfile('delete-gone')
  let launched = await launchSessions(userData, { env: { HOME: home.real } })
  try {
    test.skip(
      !(await followsHome(launched.app, home.real)),
      'this Electron does not take its home from HOME',
    )
    let { page } = launched
    await listLoaded(page)
    const folder = dedicatedFolder(home.real, 'LONG')
    const confirm = page.getByTestId('delete-dialog')
    const cancel = page.getByTestId('delete-cancel')
    const remove = page.getByTestId('delete-confirm')

    // main answers the delete only when the test lets it, so that the box can be looked at meanwhile.
    const release = await holdRoute(launched.app, 'session.delete')
    await chooseFromRow(page, 'LONG', 'delete')
    await expect(confirm).toContainText('专用文件夹会保留。')
    await remove.click()
    await expect(remove).toHaveText('正在删除…')
    await expect(cancel).toHaveText('关闭')
    // 「关闭」 puts the box away; the delete goes on in the background.
    await cancel.click()
    await expect(confirm).toBeHidden()
    // The request is out and waiting in main before the test lets it through.
    await expect.poll(() => heldRouteArrived(launched.app)).toBe(true)
    await release()
    await expect.poll(() => routeCalls(launched.app, 'session.delete')).toBe(1)
    await expect(rowOf(page, 'LONG')).toHaveCount(0)
    expect(await listedIds(page)).not.toContain(FIXTURE.LONG.id)
    expect(await sidebarKeys(page)).not.toContain('LONG')
    // The folder the session made for itself is the user's: it is still there.
    expect(existsSync(folder)).toBe(true)
    expect(await routeCalls(launched.app, 'session.delete')).toBe(1)

    // Deleted for good: after a restart it is not listed, and the rest are.
    await launched.app.close()
    launched = await launchSessions(userData, { env: { HOME: home.real } })
    page = launched.page
    await listLoaded(page)
    expect(await listedIds(page)).not.toContain(FIXTURE.LONG.id)
    expect(await listedIds(page)).toHaveLength(9)
    expect(await sidebarKeys(page)).not.toContain('LONG')
    expect(existsSync(folder)).toBe(true)
  } finally {
    await launched.app.close()
  }
})

test('session-basics 验收 19: deleting the open session stops its run once without chat.stop and opens a blank session', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('delete-open')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    await recordPushes(app)
    const confirm = page.getByTestId('delete-dialog')

    // The session on screen has a Run going; it is deleted from its row.
    await expect.poll(async () => (await sidebarKeys(page)).includes('CUR')).toBe(true)
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    await chooseFromRow(page, 'CUR', 'delete')
    await expect(confirm).toContainText('正在跑的任务会先停下。')
    await page.getByTestId('delete-confirm').click()

    // The window gets one end for that Run, stopped by the user; main's chat.stop was never asked;
    // no question about leaving was put; the window shows a blank new session.
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(rowOf(page, 'CUR')).toHaveCount(0)
    await expect(confirm).toBeHidden()
    await expect.poll(() => endCodes(app)).toEqual(['user-stopped'])
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    await expect(page.getByTestId('leave-run')).toHaveCount(0)
    // What the held stream does afterwards ends nothing again.
    hold.resolve()
    await page.waitForTimeout(500)
    expect(await endCodes(app)).toEqual(['user-stopped'])
    expect(await listedIds(page)).not.toContain(FIXTURE.CUR.id)
    // The banner of sessions that wait does not have it.
    expect((await waitingSessions(page)).map((one) => one.sessionId)).not.toContain(FIXTURE.CUR.id)
    await expect(page.getByTestId('user-text')).toHaveCount(0)

    // An idle session deleted while it is open: the same blank new session, from the top bar's ▾.
    await switchTo(page, 'UNR')
    await chooseFromTopBar(page, 'delete')
    await expect(confirm).toBeVisible()
    await expect(confirm).not.toContainText('正在跑的任务会先停下。')
    await page.getByTestId('delete-confirm').click()
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(rowOf(page, 'UNR')).toHaveCount(0)
    await expect(confirm).toBeHidden()
    expect(await listedIds(page)).not.toContain(FIXTURE.UNR.id)
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    await expect(page.getByTestId('leave-run')).toHaveCount(0)
    expect(await endCodes(app)).toEqual(['user-stopped'])
  } finally {
    hold.resolve()
    await app.close()
  }
})
