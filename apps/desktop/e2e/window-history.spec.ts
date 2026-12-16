import type { Page } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import { RESTORE_LIMIT } from '../src/renderer/src/runtime/restore.js'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import type { FixtureKey } from '../test/support/session-list-fixture.js'
import { newChatFromSidebar, routeCalls } from './helpers/navigation.js'
import {
  chooseFromRow,
  freshProfile,
  heldReply,
  heldRouteArrived,
  holdRoute,
  launchSessions,
  listLoaded,
  openAllSessions,
  rowOf,
  switchTo,
} from './helpers/sessions.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { expect, test } from './helpers/test.js'
import { callsReply, send, textReply } from './helpers/tools.js'
import { traceHistoryCalls } from './helpers/window-history.js'

const back = (page: Page) => page.getByTestId('history-back')
const forward = (page: Page) => page.getByTestId('history-forward')

async function shown(page: Page, key: FixtureKey): Promise<void> {
  await expect(rowOf(page, key)).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE[key].firstText)
}

async function remove(page: Page, key: FixtureKey): Promise<void> {
  await chooseFromRow(page, key, 'delete')
  await page.getByTestId('delete-confirm').click()
  await expect(page.getByTestId('delete-dialog')).toBeHidden()
  await expect(rowOf(page, key)).toHaveCount(0)
}

test('window-history 验收 1 · restored startup, two arrow controls, collapse and relaunch', async () => {
  const userData = freshProfile('history-relaunch')
  const first = await launchSessions(userData)
  try {
    const { page } = first
    await shown(page, 'CUR')
    const head = page.getByTestId('sidebar-head')
    const controls = head.locator('button')
    await expect(head).toHaveCSS('height', '44px')
    await expect(back(page)).toHaveAccessibleName('后退')
    await expect(forward(page)).toHaveAccessibleName('前进')
    await expect(controls.nth(1)).toHaveAccessibleName('后退')
    await expect(controls.nth(2)).toHaveAccessibleName('前进')
    await expect(back(page)).toHaveCSS('width', '28px')
    await expect(back(page)).toHaveCSS('height', '28px')
    await expect(back(page)).toHaveCSS('border-radius', '8px')
    await expect(back(page).locator('svg')).toHaveCSS('width', '16px')
    await expect(back(page)).toHaveCSS('opacity', '0.45')
    await expect(back(page).locator('svg')).toHaveCSS('opacity', '1')
    await expect(back(page)).toBeDisabled()
    await expect(forward(page)).toBeDisabled()
    await back(page).evaluate((button: HTMLButtonElement) => button.click())
    await back(page).press('Enter')
    await shown(page, 'CUR')

    await switchTo(page, 'LONG')
    await page.getByTestId('sidebar-collapse').click()
    await expect(back(page)).toHaveCount(0)
    await page.getByTestId('sidebar-expand').click()
    await back(page).click()
    await shown(page, 'CUR')
    await expect(forward(page)).toBeEnabled()
  } finally {
    await first.app.close()
  }

  const second = await launchSessions(userData)
  try {
    await shown(second.page, 'CUR')
    await expect(back(second.page)).toBeDisabled()
    await expect(forward(second.page)).toBeDisabled()
  } finally {
    await second.app.close()
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`复现 · window-history 验收 1 · arrow hover and pressed colors in ${colorScheme}`, async () => {
    const { app, page } = await launchSessions(freshProfile(`history-states-${colorScheme}`))
    try {
      await shown(page, 'CUR')
      await switchTo(page, 'LONG')
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      const button = back(page)
      await expect(button).toBeEnabled()
      const [hover, pressed, restingIcon, activeIcon] = await button.evaluate((node) => {
        const swatch = document.createElement('span')
        node.append(swatch)
        const colors = ['alpha-2', 'alpha-3', 'text-secondary', 'text-primary'].map((token) => {
          swatch.style.backgroundColor = `var(--t-${token})`
          return getComputedStyle(swatch).backgroundColor
        })
        swatch.remove()
        return colors
      })
      const arrow = button.locator('svg')
      await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(arrow).toHaveCSS('fill', restingIcon!)
      expect(hover).not.toBe(pressed)
      await button.hover()
      await expect.soft(button).toHaveCSS('background-color', hover!)
      await expect(arrow).toHaveCSS('fill', activeIcon!)
      await page.mouse.down()
      try {
        await expect(button).toHaveCSS('background-color', pressed!)
        await expect(arrow).toHaveCSS('fill', activeIcon!)
      } finally {
        await page.mouse.move(400, 100)
        await page.mouse.up()
      }
    } finally {
      await app.close()
    }
  })
}

test('window-history 验收 1、5 · blank startup in English, reduced motion and forced colors', async () => {
  const userData = makeUserDataDir('history-blank')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData })
  try {
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(back(page)).toHaveAccessibleName('Back')
    await expect(forward(page)).toHaveAccessibleName('Forward')
    await expect(back(page)).toBeDisabled()
    await expect(forward(page)).toBeDisabled()
    const draft = page.getByTestId('composer-input')
    await draft.fill('draft left in New Chat')
    await page.getByTestId('sidebar-search').click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()
    await page.emulateMedia({
      reducedMotion: 'reduce',
      colorScheme: 'dark',
      forcedColors: 'active',
    })
    await back(page).press('Tab')
    await back(page).focus()
    await expect(back(page)).toHaveCSS('outline-width', '2px')
    await back(page).press('Enter')
    await expect(draft).toHaveValue('draft left in New Chat')
    await forward(page).click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('window-history 验收 2、5 · ordered visits after search and rename, and real underlying draft', async () => {
  const { app, page } = await launchSessions(freshProfile('history-pages'))
  try {
    await listLoaded(page)
    await shown(page, 'CUR')
    await switchTo(page, 'LONG')
    await openAllSessions(page)
    await page.getByTestId('sidebar-search').click()
    await page.getByTestId('sessions-search').fill('two searches')
    await back(page).click()
    await shown(page, 'LONG')
    await chooseFromRow(page, 'LONG', 'rename')
    await page.getByTestId('rename-input').fill('Renamed during navigation')
    await page.getByTestId('rename-save').click()
    await expect(rowOf(page, 'LONG').getByTestId('session-row-title')).toHaveText(
      'Renamed during navigation',
    )
    await back(page).click()
    await shown(page, 'CUR')
    await forward(page).click()
    await shown(page, 'LONG')
    await forward(page).click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()

    await switchTo(page, 'MIDX')
    const draft = page.getByTestId('composer-input')
    await draft.fill('B draft')
    await back(page).click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()
    const reads = await routeCalls(app, 'session.messages')
    await page.getByTestId('sessions-back').click()
    await shown(page, 'MIDX')
    await expect(draft).toHaveValue('B draft')
    await expect(page.locator('[data-testid="session-row"][aria-current="page"]')).toBeFocused()
    await back(page).click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()
    await page.getByTestId('sessions-page').press('Escape')
    await shown(page, 'MIDX')
    await expect(draft).toHaveValue('B draft')
    expect(await routeCalls(app, 'session.messages')).toBe(reads)
  } finally {
    await app.close()
  }
})

test('window-history 验收 4 · deleted sessions are skipped in both directions', async () => {
  const { app, page } = await launchSessions(freshProfile('history-delete'))
  try {
    await shown(page, 'CUR')
    await switchTo(page, 'LONG')
    await switchTo(page, 'UNR')
    await switchTo(page, 'MIDX')
    await remove(page, 'LONG')
    await remove(page, 'UNR')
    await back(page).click()
    await shown(page, 'CUR')
    await forward(page).click()
    await shown(page, 'MIDX')
    await remove(page, 'CUR')
    await expect(back(page)).toBeDisabled()
    await remove(page, 'MIDX')
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(back(page)).toBeDisabled()
  } finally {
    await app.close()
  }
})

for (const interruption of ['delete', 'new'] as const) {
  test(`window-history 验收 ${interruption === 'delete' ? '4' : '9'} · late target read after ${interruption}`, async () => {
    const { app, page } = await launchSessions(freshProfile(`history-read-${interruption}`))
    try {
      await shown(page, 'CUR')
      await switchTo(page, 'LONG')
      await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(1)
      const trace = await traceHistoryCalls(app, {
        channel: 'session.messages',
        sessionId: FIXTURE.CUR.id,
      })
      await trace.arm()
      await back(page).click()
      await expect
        .poll(
          async () =>
            (await trace.calls()).find(
              (call) => call.channel === 'session.messages' && call.sessionId === FIXTURE.CUR.id,
            )?.held,
        )
        .toBe(true)
      if (interruption === 'delete') await remove(page, 'CUR')
      else await newChatFromSidebar(page)
      await trace.release()
      await expect
        .poll(
          async () =>
            (await trace.calls()).find(
              (call) => call.channel === 'session.messages' && call.sessionId === FIXTURE.CUR.id,
            )?.done,
        )
        .toBe(true)
      await settleRenderer(page)
      if (interruption === 'delete') {
        await shown(page, 'LONG')
        await expect(back(page)).toBeDisabled()
      } else {
        await expect(page.getByTestId('thread-empty')).toBeVisible()
      }
      expect(await routeCalls(app, 'approval.resume')).toBe(1)
      if (interruption === 'new') {
        await back(page).click()
        await shown(page, 'LONG')
      }
    } finally {
      await app.close()
    }
  })
}

test('window-history 验收 2 · sending the first message is a visit from the blank chat', async () => {
  const fake = await startFakeAnthropic({ replies: [textReply('OK')] })
  const { app, page } = await launchSessions(freshProfile('history-first-send'), {
    baseURL: fake.baseURL,
  })
  try {
    await shown(page, 'CUR')
    await newChatFromSidebar(page)
    await send(page, 'first history message')
    await expect(page.getByTestId('assistant-text')).toHaveText('OK')
    await back(page).click()
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await forward(page).click()
    await expect(page.getByTestId('user-text')).toHaveText('first history message')
    expect(fake.requests).toHaveLength(1)
  } finally {
    await app.close()
    await fake.close()
  }
})

for (const timing of ['before', 'after'] as const) {
  test(`复现 · window-history 验收 2、5 · first message arrives ${timing} opening the list`, async () => {
    const holdRun = deferred()
    const fake = await startFakeAnthropic({ replies: [heldReply('Working', holdRun.promise, '.')] })
    const { app, page } = await launchSessions(freshProfile(`history-first-message-${timing}`), {
      baseURL: fake.baseURL,
    })
    try {
      await shown(page, 'CUR')
      await newChatFromSidebar(page)
      const release = timing === 'after' ? await holdRoute(app, 'chat.send') : undefined
      await send(page, 'start under the list')
      await expect(page.getByTestId('user-text')).toHaveText('start under the list')
      const reply = page.getByTestId('assistant-text').last()
      if (release !== undefined) {
        await expect.poll(() => heldRouteArrived(app)).toBe(true)
        expect(fake.requests).toHaveLength(0)
      } else {
        await expect(reply).toHaveText('Working')
      }

      const draft = page.getByTestId('composer-input')
      await draft.fill('draft during first send')
      await openAllSessions(page)
      await release?.()
      await expect(reply).toHaveText('Working')
      await back(page).click()
      await expect(page.getByTestId('leave-run')).toHaveCount(0)
      await expect(page.getByTestId('sessions-page')).toHaveCount(0)
      await expect(draft).toHaveValue('draft during first send')
      await expect(page.getByTestId('composer-stop')).toBeVisible()
      expect(await routeCalls(app, 'chat.stop')).toBe(0)
      expect(await routeCalls(app, 'approval.resume')).toBe(0)
      await forward(page).click()
      await expect(page.getByTestId('sessions-page')).toBeVisible()
    } finally {
      holdRun.resolve()
      await app.close()
      await fake.close()
    }
  })
}

test('window-history 验收 4 · a failed message read still opens the requested session', async () => {
  const { app, page } = await launchSessions(freshProfile('history-read-failed'), {
    env: { TENON_E2E_FAIL_ROUTES: 'session.messages' },
  })
  try {
    await shown(page, 'CUR')
    const trace = await traceHistoryCalls(app)
    const open = async (key: FixtureKey) => {
      await rowOf(page, key).click()
      await expect(rowOf(page, key)).toHaveAttribute('aria-current', 'page')
    }
    await open('LONG')
    await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(1)
    await back(page).click()
    await expect(rowOf(page, 'CUR')).toHaveAttribute('aria-current', 'page')
    await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(2)
    await expect(back(page)).toBeDisabled()
    await open('LONG')
    await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(3)
    await open('CUR')
    await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(4)
    const calls = await trace.calls()
    expect(
      calls
        .filter((call) => call.channel === 'session.messages' && call.limit === RESTORE_LIMIT)
        .map((call) => call.sessionId),
    ).toEqual([FIXTURE.LONG.id, FIXTURE.CUR.id, FIXTURE.LONG.id, FIXTURE.CUR.id])
    expect(
      calls.filter((call) => call.channel === 'approval.resume').map((call) => call.sessionId),
    ).toEqual([FIXTURE.LONG.id, FIXTURE.CUR.id, FIXTURE.LONG.id, FIXTURE.CUR.id])
  } finally {
    await app.close()
  }
})

test('window-history 验收 4、7 · archive survives navigation and an approval stays pending', async () => {
  const { app, page } = await launchSessions(freshProfile('history-paused'))
  try {
    await shown(page, 'CUR')
    await switchTo(page, 'WAIT')
    await expect(page.getByTestId('approval-card')).toBeVisible()
    await back(page).click()
    await shown(page, 'CUR')
    await expect(page.getByTestId('leave-run')).toHaveCount(0)
    await forward(page).click()
    await shown(page, 'WAIT')
    await expect(page.getByTestId('approval-card')).toBeVisible()
    await chooseFromRow(page, 'WAIT', 'archive')
    await expect(rowOf(page, 'WAIT')).toHaveCount(0)
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.WAIT.firstText)
    await back(page).click()
    await shown(page, 'CUR')
    await forward(page).click()
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.WAIT.firstText)
    await expect(page.getByTestId('approval-card')).toBeVisible()
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    expect(await routeCalls(app, 'approval.respond')).toBe(0)
  } finally {
    await app.close()
  }
})

/** An IPC reply and the pair of paints give the renderer a task boundary after the released handler. */
async function settleRenderer(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await window.tenon.invoke('config.get', {})
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })
  })
}

async function recordVisiblePages(page: Page): Promise<void> {
  await page.evaluate(() => {
    const visits: string[] = []
    Object.assign(window, { windowHistoryVisits: visits })
    const observe = () => {
      const row = document.querySelector('[data-testid="session-row"][aria-current="page"]')
      const pageId =
        row?.getAttribute('data-session-id') ??
        (document.querySelector('[data-testid="thread-empty"]') === null ? null : 'new')
      if (pageId !== null && visits.at(-1) !== pageId) visits.push(pageId)
    }
    const observer = new MutationObserver(observe)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true })
    observe()
  })
}

interface Trial {
  readonly visits: readonly string[]
  readonly resumes: Readonly<Record<string, number>>
  readonly finalBack: string | null
  readonly hasForward: boolean
}

async function comparedVisit(
  direction: 'back' | 'forward',
  entry: 'arrow' | 'row',
  race: 'approval.current' | 'chat.stop',
): Promise<Trial> {
  const holdRun = deferred()
  const fake =
    race === 'chat.stop'
      ? await startFakeAnthropic({ replies: [heldReply('Still running', holdRun.promise, '.')] })
      : null
  const { app, page } = await launchSessions(
    freshProfile(`history-${entry}-${direction}`),
    fake === null ? undefined : { baseURL: fake.baseURL },
  )
  try {
    const target = FIXTURE.CUR.id
    const from = FIXTURE.LONG.id
    const heldSession = race === 'chat.stop' ? from : target
    await shown(page, 'CUR')
    const trace = await traceHistoryCalls(app, { channel: race, sessionId: heldSession })
    await switchTo(page, 'LONG')
    if (direction === 'forward') {
      await switchTo(page, 'CUR')
      await back(page).click()
      await shown(page, 'LONG')
    }
    await expect
      .poll(
        async () =>
          (await trace.calls()).filter((call) => call.channel === 'approval.resume' && call.done)
            .length,
      )
      .toBe(direction === 'forward' ? 3 : 1)
    if (race === 'chat.stop') {
      await send(page, 'keep writing')
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Still running')
    }
    await recordVisiblePages(page)
    const baseline = (await trace.calls()).length
    const calls = async () => (await trace.calls()).slice(baseline)
    const gate = async () =>
      (await calls()).find((call) => call.channel === race && call.sessionId === heldSession)
    await trace.arm()

    const arrow = direction === 'back' ? back(page) : forward(page)
    await (entry === 'arrow' ? arrow : rowOf(page, 'CUR')).click()
    if (race === 'chat.stop') {
      await expect(page.getByTestId('leave-run')).toHaveCount(1)
      await page.getByTestId('leave-stop').click()
      await expect(page.getByTestId('composer-stop')).toHaveCount(0)
      await shown(page, 'LONG')
    } else {
      await shown(page, 'CUR')
    }
    await expect.poll(async () => (await gate())?.held).toBe(true)
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await trace.release()
    await expect.poll(async () => (await gate())?.done).toBe(true)
    await settleRenderer(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()

    const visits = await page.evaluate(
      () =>
        (
          window as unknown as {
            windowHistoryVisits: string[]
          }
        ).windowHistoryVisits,
    )
    const resumes: Record<string, number> = {}
    const complete = await calls()
    for (const call of complete) {
      if (call.channel === 'approval.resume')
        resumes[call.sessionId] = (resumes[call.sessionId] ?? 0) + 1
    }
    if (race === 'chat.stop') {
      expect(complete.filter((call) => call.channel === 'chat.stop')).toHaveLength(1)
      expect(complete.filter((call) => call.channel === 'session.messages')).toHaveLength(0)
    }
    const hasForward = await forward(page).isEnabled()
    await back(page).click()
    await shown(page, race === 'chat.stop' ? 'LONG' : 'CUR')
    const finalBack = await page
      .locator('[data-testid="session-row"][aria-current="page"]')
      .getAttribute('data-session-id')
    return { visits, resumes, finalBack, hasForward }
  } finally {
    holdRun.resolve()
    await app.close()
    await fake?.close()
  }
}

for (const direction of ['back', 'forward'] as const) {
  test(`window-history 验收 9、10 · 待答查询返回前切走 · ${direction} versus sidebar row`, async () => {
    const row = await comparedVisit(direction, 'row', 'approval.current')
    const arrow = await comparedVisit(direction, 'arrow', 'approval.current')
    expect(arrow.visits).toEqual([FIXTURE.LONG.id, FIXTURE.CUR.id, 'new'])
    expect(arrow).toEqual(row)
    expect(arrow.resumes).toEqual({})
    expect(arrow.finalBack).toBe(FIXTURE.CUR.id)
  })

  test(`window-history 验收 7、11 · 停止请求返回前新建 · ${direction} versus sidebar row`, async () => {
    const row = await comparedVisit(direction, 'row', 'chat.stop')
    const arrow = await comparedVisit(direction, 'arrow', 'chat.stop')
    expect(arrow.visits).toEqual([FIXTURE.LONG.id, 'new'])
    expect(arrow).toEqual(row)
    expect(arrow.resumes).toEqual({})
    expect(arrow.finalBack).toBe(FIXTURE.LONG.id)
    expect(arrow.hasForward).toBe(false)
  })
}

for (const direction of ['back', 'forward'] as const) {
  test(`window-history 验收 6、7 · leave once, stay, then stop and go ${direction}`, async () => {
    const holdRun = deferred()
    const fake = await startFakeAnthropic({ replies: [heldReply('Working', holdRun.promise, '.')] })
    const { app, page } = await launchSessions(freshProfile(`history-confirm-${direction}`), {
      baseURL: fake.baseURL,
    })
    try {
      await shown(page, 'CUR')
      await switchTo(page, 'LONG')
      await switchTo(page, 'MIDX')
      await back(page).click()
      await shown(page, 'LONG')
      await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(3)
      await send(page, 'resume the task')
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Working')

      await back(page).click()
      await expect(page.getByTestId('leave-run')).toHaveCount(1)
      await page.getByTestId('leave-stay').click()
      await shown(page, 'LONG')
      await expect(page.getByTestId('composer-stop')).toBeVisible()
      await expect(back(page)).toBeEnabled()
      await expect(forward(page)).toBeEnabled()
      expect(await routeCalls(app, 'chat.stop')).toBe(0)
      expect(await routeCalls(app, 'approval.resume')).toBe(3)

      const trace = await traceHistoryCalls(app, {
        channel: 'chat.stop',
        sessionId: FIXTURE.LONG.id,
      })
      await trace.arm()
      await (direction === 'back' ? back(page) : forward(page)).click()
      await expect(page.getByTestId('leave-run')).toHaveCount(1)
      await page.getByTestId('leave-stop').click()
      await expect(page.getByTestId('composer-stop')).toHaveCount(0)
      await shown(page, 'LONG')
      await trace.release()
      await shown(page, direction === 'back' ? 'CUR' : 'MIDX')
      await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(4)
      expect(await routeCalls(app, 'chat.stop')).toBe(1)
    } finally {
      holdRun.resolve()
      await app.close()
      await fake.close()
    }
  })
}

test('window-history 验收 6、7 · forward to New Chat asks, preserves the branch on cancel, then stops once', async () => {
  const holdRun = deferred()
  const fake = await startFakeAnthropic({ replies: [heldReply('Working', holdRun.promise, '.')] })
  const { app, page } = await launchSessions(freshProfile('history-forward-new'), {
    baseURL: fake.baseURL,
  })
  try {
    await shown(page, 'CUR')
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await back(page).click()
    await shown(page, 'CUR')
    await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(1)
    await send(page, 'stay before going forward')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Working')

    await forward(page).click()
    await expect(page.getByTestId('leave-run')).toHaveCount(1)
    await page.getByTestId('leave-stay').click()
    await shown(page, 'CUR')
    await expect(page.getByTestId('composer-stop')).toBeVisible()
    await expect(forward(page)).toBeEnabled()
    expect(await routeCalls(app, 'chat.stop')).toBe(0)

    await forward(page).click()
    await expect(page.getByTestId('leave-run')).toHaveCount(1)
    await page.getByTestId('leave-stop').click()
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(forward(page)).toBeDisabled()
    await expect(back(page)).toBeEnabled()
    expect(await routeCalls(app, 'chat.stop')).toBe(1)
    expect(await routeCalls(app, 'approval.resume')).toBe(1)
    expect(fake.requests).toHaveLength(1)
  } finally {
    holdRun.resolve()
    await app.close()
    await fake.close()
  }
})

test('window-history 验收 5、6 · opening the list keeps a run and draft, cancellation keeps the list', async () => {
  const holdRun = deferred()
  const fake = await startFakeAnthropic({ replies: [heldReply('Working', holdRun.promise, '.')] })
  const { app, page } = await launchSessions(freshProfile('history-running-list'), {
    baseURL: fake.baseURL,
  })
  try {
    await shown(page, 'CUR')
    await openAllSessions(page)
    await switchTo(page, 'LONG')
    await expect.poll(() => routeCalls(app, 'approval.resume')).toBe(1)
    await send(page, 'continue the task')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Working')
    const draft = page.getByTestId('composer-input')
    await draft.fill('draft beside the run')
    await openAllSessions(page)
    await back(page).click()
    await shown(page, 'LONG')
    await expect(draft).toHaveValue('draft beside the run')
    await expect(page.getByTestId('composer-stop')).toBeVisible()
    await forward(page).click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()
    await back(page).click()
    await shown(page, 'LONG')
    await back(page).click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()
    await back(page).click()
    await expect(page.getByTestId('leave-run')).toHaveCount(1)
    await page.getByTestId('leave-stay').click()
    await expect(page.getByTestId('sessions-page')).toBeVisible()
    await forward(page).click()
    await shown(page, 'LONG')
    await expect(draft).toHaveValue('draft beside the run')
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    expect(await routeCalls(app, 'approval.resume')).toBe(1)
  } finally {
    holdRun.resolve()
    await app.close()
    await fake.close()
  }
})

test('window-history 验收 7 · leaving and returning while waiting for an answer keeps the question', async () => {
  const fake = await startFakeAnthropic({
    replies: [
      callsReply({
        type: 'tool_use',
        id: 'toolu_history_question',
        name: 'AskUserQuestion',
        input: {
          questions: [
            {
              question: 'Which view?',
              header: 'View',
              multiSelect: false,
              options: [
                { label: 'List', description: 'See rows' },
                { label: 'Grid', description: 'See tiles' },
              ],
            },
          ],
        },
      }),
    ],
  })
  const { app, page } = await launchSessions(freshProfile('history-question'), {
    baseURL: fake.baseURL,
  })
  try {
    await shown(page, 'CUR')
    await switchTo(page, 'LONG')
    await send(page, 'ask about the view')
    await expect(page.getByTestId('ask-widget')).toBeVisible()
    await back(page).click()
    await shown(page, 'CUR')
    await expect(page.getByTestId('leave-run')).toHaveCount(0)
    await forward(page).click()
    await shown(page, 'LONG')
    await expect(page.getByTestId('ask-widget')).toBeVisible()
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
    expect(await routeCalls(app, 'approval.respond')).toBe(0)
    expect(fake.requests).toHaveLength(1)
  } finally {
    await app.close()
    await fake.close()
  }
})
