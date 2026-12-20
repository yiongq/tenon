import type { Locator, Page } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import { contrastOf } from './helpers/contrast.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { newChatFromMenu, routeCalls } from './helpers/navigation.js'
import {
  freshProfile,
  heldRouteArrived,
  holdRoute,
  launchSessions,
  listLoaded,
  menuActions,
  menuItem,
  openAllSessions,
  openPageRowMenu,
  openRowMenu,
  openTopBarMenu,
  openWaitingFromBanner,
  quietRouteCalls,
  rowOf,
  switchTo,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { expectSingleLineUnclipped } from './helpers/text-fit.js'
import { callsReply, providerEnv, send } from './helpers/tools.js'

const center = async (element: Locator) =>
  element.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    return [rect.x + rect.width / 2, rect.y + rect.height / 2]
  })

async function color(el: Locator, token: string, property = 'background-color') {
  await expect
    .poll(() =>
      el.evaluate(
        (node, options) => {
          const sample = document.createElement('span')
          sample.style.backgroundColor = 'var(--t-' + options.token + ')'
          node.append(sample)
          const expected = getComputedStyle(sample).backgroundColor
          sample.remove()
          return (
            expected !== 'rgba(0, 0, 0, 0)' &&
            getComputedStyle(node).getPropertyValue(options.property) === expected
          )
        },
        { token, property },
      ),
    )
    .toBe(true)
}

async function narrow(page: Page) {
  await page.waitForFunction(() => innerWidth === 800 && innerHeight === 520)
}

test('shell-chrome 验收 1、2、6、7、14 · fixed edges, row states and theme contrast', async () => {
  const { app, page } = await launchSessions(freshProfile('chrome-sidebar'))
  try {
    await listLoaded(page)
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]!.setContentSize(800, 520),
    )
    await narrow(page)
    const sidebar = page.getByTestId('sidebar')
    await expect(sidebar).toHaveCSS('width', '288px')
    expect(await sidebar.boundingBox()).toMatchObject({ x: 0, y: 0, height: 520 })
    await expect(page.getByTestId('sidebar-head')).toHaveCSS('height', '44px')
    await expect(page.getByTestId('topbar')).toHaveCSS('height', '44px')
    const edges = () =>
      Promise.all(
        ['nav-item', 'sidebar-search', 'account-row'].map((id) =>
          page.getByTestId(id).boundingBox(),
        ),
      )
    const before = await edges()
    const list = page.getByTestId('sidebar-list')
    expect(
      await list.evaluate((el) => (el.scrollTop = el.scrollHeight - el.clientHeight)),
    ).toBeGreaterThan(0)
    expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    expect(await edges()).toEqual(before)
    await page.getByTestId('sidebar-collapse').click()
    await expect(sidebar).toHaveCount(0)
    await page.getByTestId('sidebar-expand').click()
    await expect(sidebar).toHaveCSS('width', '288px')

    const unread = rowOf(page, 'UNR')
    const dot = unread.getByTestId('session-row-unread')
    const more = unread.getByTestId('session-row-menu')
    const waiting = rowOf(page, 'WAIT').getByTestId('session-row-waiting')
    const current = rowOf(page, 'CUR')
    await expect(current.locator('[data-row-actions] > span[aria-hidden]')).toHaveCount(0)
    await expect(waiting).toHaveCSS('height', '8px')
    await expect(dot).toHaveCSS('width', '8px')
    const theme = async (colorScheme: 'light' | 'dark') => {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await color(sidebar, 'surface-2')
      await color(sidebar, 'shell-bg')
      // Translucent row colours must reach the sidebar through the scroll and group wrappers.
      const backdrops = await sidebar.getByTestId('session-row').evaluateAll((rows) =>
        rows.map((row) => {
          for (let el = row.parentElement; el; el = el.parentElement) {
            const style = getComputedStyle(el)
            if (style.backgroundImage !== 'none' || style.backgroundColor !== 'rgba(0, 0, 0, 0)') {
              return el.dataset.testid
            }
          }
          return undefined
        }),
      )
      expect([...new Set(backdrops)]).toEqual(['sidebar'])
      await current.hover()
      await color(current, 'alpha-3')
      await page.mouse.down()
      try {
        await color(current, 'alpha-3')
      } finally {
        await page.mouse.up()
      }
      await color(dot, 'fill-accent')
      await color(waiting, 'fill-warning')
      await unread.hover()
      await color(unread, 'alpha-2')
      if (colorScheme === 'dark') await color(unread, 'text-secondary', 'color')
      await expect(dot).toHaveCSS('opacity', '0')
      await expect(more).toHaveCSS('opacity', '1')
      expect(await center(more)).toEqual(await center(dot))
      await page.mouse.move(0, 0)
      await expect(dot).toHaveCSS('opacity', '1')
    }
    await theme('light')
    await theme('dark')
    const account = page.getByTestId('account-row')
    await account.hover()
    await color(account, 'alpha-2')
    // Inspect the pressed style independently of the modal menu the pointer press opens.
    const cdp = await page.context().newCDPSession(page)
    try {
      await cdp.send('DOM.enable')
      await cdp.send('CSS.enable')
      const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
      const { nodeId } = await cdp.send('DOM.querySelector', {
        nodeId: root.nodeId,
        selector: '[data-testid="account-row"]',
      })
      expect(nodeId).toBeGreaterThan(0)
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] })
      try {
        await color(account, 'alpha-3')
      } finally {
        await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] })
      }
    } finally {
      await cdp.detach()
    }
    // Base UI opens its modal menu on mouse-down. Once open, it owns pointer interaction.
    await page.mouse.down()
    try {
      await expect(page.getByTestId('account-providers')).toBeVisible()
      await color(account, 'alpha-2')
    } finally {
      await page.mouse.up()
    }
    await page.mouse.move(0, 0)
    await color(account, 'alpha-2')
    await page.keyboard.press('Escape')
    await expect(account).toBeFocused()
    await page.keyboard.press('Tab')
    await unread.focus()
    await expect(unread).toHaveCSS('outline-width', '2px')
    await expect(dot).toHaveCSS('opacity', '0')
    await openRowMenu(page, 'UNR')
    await page.mouse.move(0, 0)
    await color(unread, 'alpha-2')
    await expect(more).toHaveCSS('opacity', '1')
    await expect(unread).toHaveAccessibleDescription('未读')
    await expect(menuItem(page, 'mark-read')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await page.emulateMedia({ forcedColors: 'active' })
    await expect(current).toHaveCSS('outline-width', '2px')
    await expect(waiting).toHaveCSS('forced-color-adjust', 'none')
    await expect(page.getByTestId('sidebar-collapse')).toHaveCSS('outline-style', 'solid')
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 3、4、5、9 · zero sessions, page search and draft', async () => {
  const userData = makeUserDataDir('chrome-empty')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchSessions(userData)
  try {
    await expect(page.getByTestId('sidebar-list')).toHaveText('最近还没有对话查看全部')
    await expect(page.getByTestId('topbar')).toHaveCSS('border-bottom-width', '0px')
    await expect(page.getByTestId('run-location')).toHaveCount(0)
    await expect(page.getByTestId('sidebar').getByRole('textbox')).toHaveCount(0)
    const draft = page.getByTestId('composer-input')
    await draft.fill('草稿')
    await openAllSessions(page)
    await expect(page.getByTestId('sessions-search')).toHaveCount(0)
    await page.getByTestId('sessions-back').click()
    await page.getByTestId('sidebar-search').click()
    const search = page.getByTestId('sessions-search')
    await expect(search).toBeFocused()
    await search.fill('保留')
    await page.getByTestId('sidebar-search').click()
    await expect(search).toBeFocused()
    await expect(search).toHaveValue('保留')
    await page.getByTestId('sessions-back').click()
    await expect(draft).toHaveValue('草稿')
    const calls = await quietRouteCalls(app, 'session.facts')
    await newChatFromMenu(app)
    await expect(draft).toHaveValue('')
    expect(await quietRouteCalls(app, 'session.facts')).toBe(calls + 1)
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 7、8 · another question, approval, resume and a late full list', async () => {
  const { app, page } = await launchSessions(freshProfile('chrome-wait'))
  try {
    await listLoaded(page)
    const dots = page.getByTestId('session-row-waiting')
    await expect(dots).toHaveCount(1)
    // Startup can also mount a temporary session before restoring CUR. Recreating all nine
    // sidebar rows must not cause another list read.
    const calls = await quietRouteCalls(app, 'approval.list')
    expect(calls).toBeLessThanOrEqual(4)
    await page.getByTestId('sidebar-collapse').click()
    await page.getByTestId('sidebar-expand').click()
    await expect(dots).toHaveCount(1)
    expect(await quietRouteCalls(app, 'approval.list')).toBe(calls)
    await openWaitingFromBanner(page, 'WAIT')
    await expect(rowOf(page, 'WAIT')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('approval-card')).toBeVisible()
    await expect(rowOf(page, 'WAIT').getByTestId('session-row-waiting')).toBeVisible()
    await app.evaluate(
      ({ ipcMain }, ids) => {
        const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<string, () => unknown>
        handlers.set('approval.list', () => ({
          ok: true,
          data: [
            { sessionId: ids.question, waitKind: 'question' },
            { sessionId: ids.approval, waitKind: 'approval' },
            { sessionId: ids.resume, waitKind: 'resume' },
            ...Array.from({ length: 17 }, (_, i) => ({
              sessionId: '00000000-0000-4000-8000-' + String(i + 100).padStart(12, '0'),
              waitKind: 'resume',
            })),
          ],
        }))
      },
      { question: FIXTURE.UNR.id, approval: FIXTURE.WAIT.id, resume: FIXTURE.LONG.id },
    )
    await switchTo(page, 'LONG')
    await expect(dots).toHaveCount(2)
    await expect(rowOf(page, 'UNR')).toHaveAccessibleDescription('等待处理 未读')
    await expect(rowOf(page, 'WAIT').getByTestId('session-row-waiting')).toHaveCount(1)
    await expect(rowOf(page, 'LONG').getByTestId('session-row-waiting')).toHaveCount(0)
    await expect(page.getByTestId('pending-banner-row')).toHaveCount(19)
    const release = await holdRoute(app, 'approval.list')
    await switchTo(page, 'MIDX')
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    await expect(dots).toHaveCount(0)
    await app.evaluate(({ ipcMain }) => {
      const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<string, () => unknown>
      handlers.set('approval.list', () => ({
        ok: false,
        error: { code: 'handler-failed', message: 'unavailable' },
      }))
    })
    await switchTo(page, 'CUR')
    await release()
    await expect(dots).toHaveCount(0)
    await expect(page.getByTestId('pending-banner-row')).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 9 · late workspace facts, keyboard location and dedicated folder', async () => {
  const { app, page } = await launchSessions(freshProfile('chrome-location'))
  try {
    await listLoaded(page)
    const location = page.getByTestId('run-location')
    await expect(location).toHaveAccessibleName('在本机运行')
    await expect(location).toHaveCSS('width', '28px')
    await expect(location.locator('svg')).toHaveCSS('width', '16px')
    await expect(location.locator('span')).toHaveCSS('width', '6px')
    await color(location.locator('span'), 'text-success')
    await color(page.getByTestId('topbar'), 'border-subtle', 'border-bottom-color')
    await expect(page.getByTestId('topbar')).toHaveCSS('border-bottom-width', '1px')
    await expect(
      page.locator('h1 + [data-testid=run-location] + [data-testid=thread-title-menu]'),
    ).toHaveCount(1)
    await app.evaluate(
      ({ ipcMain }, ids) => {
        const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<
          string,
          (event: unknown, request: { sessionId: string }) => unknown
        >
        handlers.set('session.facts', (_event, { sessionId }) => {
          if (sessionId === ids.fail)
            return { ok: false, error: { code: 'handler-failed', message: 'unavailable' } }
          const workspace =
            sessionId === ids.dedicated
              ? { origin: 'dedicated', folders: ['/private/hidden'] }
              : {
                  origin: 'picked',
                  folders: sessionId === ids.single ? ['/a/notes-app'] : ['/a/project', '/b', '/c'],
                }
          return {
            ok: true,
            data: { established: true, profile: 'cowork', workspace, approvalMode: 'manual' },
          }
        })
      },
      { fail: FIXTURE.CUR.id, dedicated: FIXTURE.LONG.id, single: FIXTURE.UNR.id },
    )
    const release = await holdRoute(app, 'session.facts')
    await switchTo(page, 'UNR')
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    await expect(location).toHaveAccessibleName('在本机运行')
    await switchTo(page, 'LONG')
    await expect(location).toHaveAccessibleName('在本机运行')
    await location.evaluate((el) => {
      const target = window as Window & { locationLabels?: string[] }
      const labels: string[] = []
      target.locationLabels = labels
      new MutationObserver((changes) => {
        for (const change of changes) labels.push(change.oldValue ?? '')
        labels.push(el.getAttribute('aria-label') ?? '')
      }).observe(el, { attributes: true, attributeFilter: ['aria-label'], attributeOldValue: true })
    })
    await release()
    await expect(location).toHaveAccessibleName('在本机运行，文件夹 专用文件夹')
    await quietRouteCalls(app, 'session.facts')
    const seen = await page.evaluate(
      () => (window as Window & { locationLabels?: string[] }).locationLabels,
    )
    expect(seen).toContain('在本机运行，文件夹 专用文件夹')
    expect(seen).not.toContain('在本机运行，文件夹 notes-app')
    await switchTo(page, 'MIDX')
    await expect(location).toHaveAccessibleName('在本机运行，文件夹 project +2')
    await page.getByTestId('app-title').focus()
    await page.keyboard.press('Tab')
    await expect(location).toBeFocused()
    await expect(page.getByRole('tooltip')).toContainText('project +2')
    await switchTo(page, 'UNR')
    await location.hover()
    await expect(page.getByRole('tooltip')).toContainText('notes-app')
    await switchTo(page, 'CUR')
    await expect(location).toHaveAccessibleName('在本机运行')
  } finally {
    await app.close()
  }
})

// Resolve computed CSS (including color-mix) to sRGB over the actual popup surface.
async function checkMenuInk(
  item: Locator,
  kind: 'pin' | 'delete',
  state: 'idle' | 'hover' | 'pressed',
) {
  const danger = kind === 'delete'
  const shortcut = item.locator('[data-slot=dropdown-menu-shortcut]')
  await color(item, danger ? 'text-danger' : 'text-primary', 'color')
  const keyTone = { idle: 'text-muted', hover: 'text-secondary', pressed: 'text-primary' }
  await color(shortcut, danger ? 'text-danger' : keyTone[state], 'color')
  const expected =
    state === 'idle'
      ? 'transparent'
      : danger
        ? `color-mix(in srgb, var(--t-fill-danger) ${state === 'hover' ? 18 : 28}%, transparent)`
        : state === 'hover'
          ? 'var(--t-alpha-2)'
          : 'var(--t-alpha-3)'
  const result = await item.evaluate((node, background) => {
    const popup = node.closest('[role=menu]')!
    const sample = document.createElement('span')
    sample.style.backgroundColor = background
    node.append(sample)
    const expectedFill = getComputedStyle(sample).backgroundColor
    sample.remove()
    const style = getComputedStyle(node)
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.fillStyle = getComputedStyle(popup).backgroundColor
    ctx.fillRect(0, 0, 1, 1)
    ctx.fillStyle = style.backgroundColor
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return {
      expectedFill,
      fill: style.backgroundColor,
      surface: `rgb(${r}, ${g}, ${b})`,
      text: style.color,
      key: getComputedStyle(node.querySelector('[data-slot=dropdown-menu-shortcut]')!).color,
    }
  }, expected)
  expect(result.fill).toBe(result.expectedFill)
  for (const ink of [result.text, result.key]) {
    expect(
      contrastOf(ink, result.surface),
      `${kind} ${state}: ${ink} on ${result.surface}`,
    ).toBeGreaterThanOrEqual(4.5)
  }
}

test('shell-chrome 验收 10、14 · menu hover, press, shadow and composited text contrast in both themes', async () => {
  const { app, page } = await launchSessions(freshProfile('chrome-menu-contrast'))
  try {
    await listLoaded(page)
    const menu = page.getByTestId('session-menu')
    const checkTheme = async (colorScheme: 'light' | 'dark') => {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await openTopBarMenu(page)
      await color(menu, 'surface-overlay')
      await expect(menu).toHaveCSS('opacity', '1')
      const shadow = await menu.evaluate((node) => {
        const sample = document.createElement('span')
        sample.style.boxShadow = 'var(--t-shadow-md)'
        node.append(sample)
        const value = getComputedStyle(sample).boxShadow
        sample.remove()
        return value
      })
      expect(shadow).not.toBe('none')
      expect(await menu.evaluate((node) => getComputedStyle(node).boxShadow)).toContain(shadow)
      const padding = (await menu.boundingBox())!
      const checkAction = async (action: 'pin' | 'delete') => {
        const item = menuItem(page, action)
        await menuItem(page, 'rename').hover()
        await checkMenuInk(item, action, 'idle')
        await item.hover()
        await expect(item).toHaveAttribute('data-highlighted')
        await checkMenuInk(item, action, 'hover')
        await page.mouse.down()
        try {
          await checkMenuInk(item, action, 'pressed')
        } finally {
          // Release on the popup padding so neither action is invoked.
          await page.mouse.move(padding.x + 2, padding.y + padding.height / 2)
          await page.mouse.up()
        }
        await expect(menu).toBeVisible()
      }
      await checkAction('pin')
      await checkAction('delete')
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
    }
    await checkTheme('light')
    await checkTheme('dark')
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 10、11、12 · shared row menus, title actions, keyboard and record', async () => {
  const { app, page } = await launchSessions(freshProfile('chrome-menu'))
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await listLoaded(page)
    const menu = page.getByTestId('session-menu')
    const remove = menuItem(page, 'delete')
    const geometry = async () => {
      await expect(menu).toHaveCSS('width', '200px')
      await expect(menu).toHaveCSS('padding', '4px')
      await expect(menu).toHaveCSS('border-radius', '14px')
      await expect(menu).toHaveCSS('transition-property', 'opacity')
      await expect(menu).toHaveCSS('transition-duration', '0.16s')
      await color(menu, 'surface-overlay')
      await expect(remove).toHaveCSS('height', '28px')
      await expect(remove).toHaveCSS('border-radius', '8px')
      await color(remove, 'text-danger', 'color')
      await expect(remove.locator('[data-slot=dropdown-menu-shortcut]')).toHaveText('D')
      await expectSingleLineUnclipped(
        menu.getByRole('menuitem'),
        await menu.getByRole('menuitem').count(),
      )
    }
    await openRowMenu(page, 'UNR')
    await geometry()
    expect(await menuActions(page)).toEqual(['mark-read', 'pin', 'rename', 'archive', 'delete'])
    await expect(menu.locator('svg')).toHaveCount(0)
    await expect(menu.locator('[data-slot=dropdown-menu-separator]')).toHaveCount(2)
    await page.keyboard.press('ArrowDown')
    await expect(menu.locator('[data-highlighted]')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(rowOf(page, 'UNR').getByTestId('session-row-menu')).toBeFocused()
    // The fixture opens a chat. Only a successful task snapshot read enables the record.
    await openTopBarMenu(page)
    await expect(menu.getByText('查看本次记录')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await app.evaluate(({ ipcMain }) => {
      const routes = Reflect.get(ipcMain, '_invokeHandlers') as Map<string, () => unknown>
      routes.set('snapshot.rounds', () => ({
        ok: true,
        data: { ok: true, status: 'tree', rounds: [], incompleteRestores: [] },
      }))
    })
    await switchTo(page, 'MIDX')
    await openTopBarMenu(page)
    await geometry()
    expect(await menuActions(page)).toEqual(['pin', 'rename', 'archive', 'delete'])
    await expect(menu.locator('svg')).toHaveCount(4)
    await expect(remove.locator('svg')).toHaveCSS('width', '16px')
    const record = menu.getByText('查看本次记录', { exact: true })
    await expect(record).toBeVisible()
    await expect(record.locator('svg')).toHaveCount(0)
    await expect(menu.locator('hr + [role=menuitem]')).toHaveText('查看本次记录')
    await remove.hover()
    await expect(remove).toHaveAttribute('data-highlighted')
    await checkMenuInk(remove, 'delete', 'hover')
    await expect(menu).toHaveCSS('opacity', '1')
    await menu.evaluate((el) => {
      const observer = new MutationObserver(() => {
        if (!el.hasAttribute('data-ending-style')) return
        const style = getComputedStyle(el)
        document.documentElement.dataset['menuExit'] =
          style.transitionProperty + ' ' + style.transitionDuration
        observer.disconnect()
      })
      observer.observe(el, { attributes: true, attributeFilter: ['data-ending-style'] })
    })
    await page.keyboard.press('Escape')
    await expect(page.locator('html')).toHaveAttribute('data-menu-exit', 'opacity 0.08s')
    await expect(page.getByTestId('thread-title-menu')).toBeFocused()
    await openTopBarMenu(page)
    await expect(menu).toHaveCSS('opacity', '1')
    await page.keyboard.press('Backspace')
    await expect(page.getByTestId('delete-dialog')).toHaveCount(0)
    await expect(menu).toBeVisible()
    await page.keyboard.press('d')
    await expect(page.getByTestId('delete-dialog')).toHaveCount(1)
    await expect(menu).toHaveCount(0)
    expect(await routeCalls(app, 'session.delete')).toBe(0)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('delete-dialog')).toHaveCount(0)
    await openAllSessions(page)
    await openPageRowMenu(page, 'LONG')
    await geometry()
    await expect(menu.locator('svg')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await page.getByTestId('account-row').click()
    await expect(page.getByTestId('account-language')).toBeVisible()
    await expect(page.getByRole('menu')).not.toHaveClass(/session-menu/)
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 7、13、14 · waiting line, running dot and queued bubble align independently', async () => {
  const hold = deferred()
  const fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'wait', until: hold.promise },
          { type: 'text', text: 'ok' },
        ],
      },
    ],
  })
  const userData = makeUserDataDir('chrome-queue')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await send(page, 'First')
    const line = page.getByTestId('status-line')
    const running = page.getByTestId('session-row-running')
    await expect(line).toBeVisible()
    await expect(running).toHaveCSS('width', '8px')
    const pulse = running.locator('span')
    await color(pulse, 'text-muted')
    await expect(pulse).toHaveCSS('animation-duration', '0.96s')
    await expect(pulse).toHaveCSS('animation-direction', 'alternate')
    await expect(page.getByTestId('session-row')).toHaveAccessibleDescription('Running')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(pulse).toHaveCSS('animation-name', 'none')
    await send(page, 'Second')
    const queued = page.getByTestId('queued-bubble')
    await expect(queued).toContainText('Second')
    const composer = (await page.getByTestId('composer').boundingBox())!
    const wait = (await line.boundingBox())!
    expect(wait.x - composer.x).toBe(20)
    expect(wait.width).toBeLessThanOrEqual(680)
    const bubble = (await queued.boundingBox())!
    expect(composer.x + composer.width - bubble.x - bubble.width).toBeCloseTo(16)
    await page.getByTestId('queued-withdraw').click()
    await expect(queued).toHaveCount(0)
    await page.getByTestId('thread-title-menu').click()
    await expect(page.getByTestId('session-menu')).toHaveCSS('transition-property', 'none')
  } finally {
    hold.resolve()
    await app.close()
    await fake.close()
  }
})

test('shell-chrome 验收 7、8、13 · question-cards 验收 13 · a question follows its root through the banner and back', async () => {
  const fake = await startFakeAnthropic({
    replies: [
      callsReply({
        type: 'tool_use',
        id: 'toolu_ask',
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
  const userData = makeUserDataDir('chrome-question')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await send(page, 'Pick a view')
    const widget = page.getByTestId('ask-widget')
    await expect(widget).toBeVisible()
    const composer = (await page.getByTestId('composer').boundingBox())!
    await expect(page.getByTestId('composer-slots')).toHaveCount(0)
    await expect(page.getByTestId('tool-row').getByTestId('ask-widget')).toHaveCount(1)
    const card = (await widget.boundingBox())!
    expect(card.x).toBe(composer.x + 16)
    expect(card.width).toBe(Math.min(508, composer.width - 32))
    expect(card.y + card.height).toBeLessThanOrEqual(composer.y)
    const root = page.getByRole('link', { name: 'Pick a view' })
    await expect(root).toHaveAttribute('aria-current', 'page')
    await expect(root.getByTestId('session-row-waiting')).toHaveCount(1)
    await expect(page.getByTestId('composer-stop')).toBeVisible()
    await page.getByTestId('nav-item').click()
    const banner = page.getByTestId('pending-banner-row')
    await expect(banner).toHaveAttribute('data-wait-kind', 'question')
    await expect(root.getByTestId('session-row-waiting')).toHaveCount(1)
    await banner.getByTestId('pending-banner-go').click()
    await expect(widget).toBeVisible()
    await expect(root).toHaveAttribute('aria-current', 'page')
    await expect(root.getByTestId('session-row-waiting')).toHaveCount(1)
    await expect(banner).toHaveCount(0)
  } finally {
    await app.close()
    await fake.close()
  }
})
