import type { Page } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import type { FixtureKey } from '../test/support/session-list-fixture.js'
import { endCodes, routeCalls } from './helpers/navigation.js'
import {
  chooseFromRow,
  chooseFromTopBar,
  currentKeys,
  expectNoDialog,
  freshProfile,
  groupKeys,
  heldReply,
  keyOfId,
  launchSessions,
  listLoaded,
  listedRow,
  listedSessions,
  menuActions,
  openTopBarMenu,
  openWaitingFromBanner,
  rowOf,
  sidebarKeys,
  storedMessages,
  switchTo,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { recordPushes, send, textReply } from './helpers/tools.js'

/**
 * session-basics (docs/features/session-basics) segment 2, archiving: it acts at once (验收 14), a
 * session comes back where its activity puts it (验收 15), and an archived session can be opened and
 * written to (验收 16). The sessions are the ten of `test/support/fixtures/session-list.db`, of which
 * the newest, ARCH, is archived and waits on an approval card.
 *
 * The all-sessions page and its 「已归档」 tab are segment 3's. Until it exists, "in 「已归档」" is read
 * from `session.list` (`archived: true`), an archived session is opened from the pending banner or
 * kept on screen when it is archived, and it is taken back from the top bar's ▾.
 */
let fake: FakeAnthropic | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
})

async function archivedKeys(page: Page): Promise<string[]> {
  return (await listedSessions(page))
    .filter((row) => row.archived)
    .map((row) => keyOfId(row.sessionId))
    .toSorted()
}

test('session-basics 验收 14: archiving acts at once, unpins, keeps messages and leaves the open session running', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({ replies: [heldReply('还在写', hold.promise, '，写完了。')] })
  const userData = freshProfile('archive-acts')
  let launched = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    const { app } = launched
    let { page } = launched
    await listLoaded(page)
    await recordPushes(app)
    // The newest session of all is archived, and a window does not open on it.
    expect(await archivedKeys(page)).toEqual(['ARCH'])
    await expect.poll(() => currentKeys(page)).toEqual(['CUR'])

    // A pinned session, archived from its row's menu: no question, the row leaves the sidebar, and it
    // is not pinned any more; its messages are the ones it had.
    const messages = await storedMessages(page, FIXTURE.PIN1.id)
    await chooseFromRow(page, 'PIN1', 'archive')
    await expectNoDialog(page)
    await expect(rowOf(page, 'PIN1')).toHaveCount(0)
    await expect.poll(() => groupKeys(page, 'pinned')).toEqual(['PIN2', 'PINX'])
    expect(await sidebarKeys(page)).not.toContain('PIN1')
    const stored = await listedRow(page, 'PIN1')
    expect(stored.archived).toBe(true)
    expect(stored.pinnedAt).toBeNull()
    expect(await archivedKeys(page)).toEqual(['ARCH', 'PIN1'])
    expect(await storedMessages(page, FIXTURE.PIN1.id)).toEqual(messages)

    // The session on screen, with a Run going: archived, it stays where it is and the Run goes on.
    await send(page, '继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    await chooseFromRow(page, 'CUR', 'archive')
    await expect(rowOf(page, 'CUR')).toHaveCount(0)
    await expectNoDialog(page)
    await expect(page.getByTestId('leave-run')).toHaveCount(0)
    await expect(page.getByTestId('user-text').last()).toHaveText('继续写。')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写')
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    hold.resolve()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('还在写，写完了。')
    await expect.poll(() => endCodes(app)).toEqual(['completed'])
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    expect(await archivedKeys(page)).toEqual(['ARCH', 'CUR', 'PIN1'])

    // After a restart they are still archived, and the window opens on the newest session that is
    // not: UNR, since ARCH and CUR are both archived now.
    await launched.app.close()
    launched = await launchSessions(userData, { baseURL: fake.baseURL })
    page = launched.page
    await listLoaded(page)
    expect(await archivedKeys(page)).toEqual(['ARCH', 'CUR', 'PIN1'])
    await expect.poll(() => currentKeys(page)).toEqual(['UNR'])
    const keys = await sidebarKeys(page)
    for (const gone of ['ARCH', 'CUR', 'PIN1']) expect(keys).not.toContain(gone)
    expect(keys).toHaveLength(7)
  } finally {
    hold.resolve()
    await launched.app.close()
  }
})

test('session-basics 验收 14: archiving the last row puts the focus on 「新对话」, and archived rows alone leave only 「查看全部」 (shell-chrome 验收 4)', async () => {
  const userData = freshProfile('archive-last')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)
    // Every row that is drawn, one after another, with the keyboard: the focus stays in the sidebar.
    for (const key of (await sidebarKeys(page)) as FixtureKey[]) {
      // oxlint-disable-next-line no-await-in-loop -- one row after another, each on the focused row
      await rowOf(page, key).focus()
      // oxlint-disable-next-line no-await-in-loop -- see above
      await page.keyboard.press('a')
      // oxlint-disable-next-line no-await-in-loop -- see above
      await expect(rowOf(page, key)).toHaveCount(0)
    }
    // No row and no group name is left to take it: the first control under the sidebar's head row does.
    await expect(page.getByTestId('sidebar-group')).toHaveCount(0)
    await expect(page.getByTestId('nav-item').first()).toBeFocused()
    await expect(page.getByTestId('sidebar-section')).toHaveCount(0)
    await expect(page.getByTestId('sidebar-view-all')).toHaveText('查看全部')
    await expect(page.getByTestId('sidebar-chats-empty')).toHaveCount(0)
    expect((await archivedKeys(page)).length).toBe(10)
  } finally {
    await app.close()
  }
})

test('session-basics 验收 15: unarchiving returns the row at its old activity position, unpinned', async () => {
  const userData = freshProfile('archive-back')
  const { app, page } = await launchSessions(userData)
  try {
    await listLoaded(page)

    // LONG is older than CUR, UNR and WAIT: taken back, it is fourth in 「最近」, not the first.
    await switchTo(page, 'LONG')
    await chooseFromTopBar(page, 'archive')
    await expect(rowOf(page, 'LONG')).toHaveCount(0)
    expect(await archivedKeys(page)).toEqual(['ARCH', 'LONG'])
    await chooseFromTopBar(page, 'unarchive')
    await expect(rowOf(page, 'LONG')).toBeVisible()
    await expect
      .poll(() => groupKeys(page, 'recent'))
      .toEqual(['CUR', 'UNR', 'WAIT', 'LONG', 'BIG', 'MIDX'])
    const back = await listedRow(page, 'LONG')
    expect(back.archived).toBe(false)
    expect(back.pinnedAt).toBeNull()
    expect(back.activeAt).toBe(FIXTURE.LONG.activeAt)
    expect(await archivedKeys(page)).toEqual(['ARCH'])

    // A pinned session loses its pin on the way: it comes back among the recent ones, by its activity
    // (it is older than all of them), and 「置顶」 does not have it.
    await switchTo(page, 'PIN2')
    await chooseFromTopBar(page, 'archive')
    await expect(rowOf(page, 'PIN2')).toHaveCount(0)
    await expect.poll(() => groupKeys(page, 'pinned')).toEqual(['PIN1', 'PINX'])
    await chooseFromTopBar(page, 'unarchive')
    await expect(rowOf(page, 'PIN2')).toBeVisible()
    await expect.poll(() => groupKeys(page, 'pinned')).toEqual(['PIN1', 'PINX'])
    await expect
      .poll(() => groupKeys(page, 'recent'))
      .toEqual(['CUR', 'UNR', 'WAIT', 'LONG', 'BIG', 'MIDX', 'PIN2'])
    const unpinned = await listedRow(page, 'PIN2')
    expect(unpinned.archived).toBe(false)
    expect(unpinned.pinnedAt).toBeNull()
    expect(unpinned.activeAt).toBe(FIXTURE.PIN2.activeAt)
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
  } finally {
    await app.close()
  }
})

test('session-basics 验收 16: an archived session can be opened and sent to and stays archived（复现）', async () => {
  fake = await startFakeAnthropic({ replies: [textReply('接着写好了。')] })
  const userData = freshProfile('archive-open')
  const { app, page } = await launchSessions(userData, { baseURL: fake.baseURL })
  try {
    await listLoaded(page)
    await recordPushes(app)

    // The archived session that waits on a card is in the banner like any other that waits.
    await expect(page.getByTestId('pending-banner-row')).toHaveCount(2)
    await openWaitingFromBanner(page, 'ARCH')
    await expect(page.getByTestId('approval-card')).toHaveCount(1)
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.ARCH.firstText)
    await openTopBarMenu(page)
    expect(await menuActions(page)).toEqual(['rename', 'unarchive', 'delete'])
    await page.keyboard.press('Escape')
    expect((await listedRow(page, 'ARCH')).archived).toBe(true)
    expect(await sidebarKeys(page)).not.toContain('ARCH')

    // An archived session takes a message, and is archived after it, as before.
    await switchTo(page, 'MIDX')
    // Hold the closing menu until the editor has taken focus; releasing it must not steal Enter.
    await page.evaluate(() => {
      const style = document.createElement('style')
      style.textContent = `
        @keyframes hold-archive-menu { from { opacity: 1 } to { opacity: 0 } }
        [data-testid="session-menu"][data-ending-style] {
          animation: hold-archive-menu 1s paused;
        }
      `
      document.head.append(style)
    })
    await chooseFromTopBar(page, 'archive')
    await expect(rowOf(page, 'MIDX')).toHaveCount(0)
    const input = page.getByTestId('composer-input')
    await input.fill('接着写一封。')
    const menu = page.getByTestId('session-menu')
    await menu.evaluate((el) => {
      el.getAnimations().forEach((animation) => animation.finish())
    })
    await expect(menu).toHaveCount(0)
    await expect(input).toBeFocused()
    await page.keyboard.press('Enter')
    await expect.poll(() => routeCalls(app, 'chat.send')).toBe(1)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('接着写好了。')
    await expect.poll(() => endCodes(app)).toEqual(['completed'])
    await expect(rowOf(page, 'MIDX')).toHaveCount(0)
    const stored = await listedRow(page, 'MIDX')
    expect(stored.archived).toBe(true)
    expect(stored.activeAt).toBeGreaterThan(FIXTURE.MIDX.activeAt)
    expect(await archivedKeys(page)).toEqual(['ARCH', 'MIDX'])
    expect(await sidebarKeys(page)).not.toContain('MIDX')
    // The conversation is the old one with the new exchange after it: four rows, not two.
    expect(await storedMessages(page, FIXTURE.MIDX.id)).toHaveLength(4)
    await expectNoDialog(page)
  } finally {
    await app.close()
  }
})
