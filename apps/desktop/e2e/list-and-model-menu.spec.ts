import type { ElectronApplication, Locator, Page } from '@playwright/test'
import type { SessionListItem } from '@tenon-app/contracts'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import { contrastOf } from './helpers/contrast.js'
import {
  batchButton,
  checkState,
  freshProfile,
  holdRoute,
  isShown,
  launchSessions,
  listLoaded,
  listedSessions,
  openAllSessions,
  openTab,
  pageKeys,
  pageOf,
  pageRow,
  pageTab,
  pickedKeys,
  rowOf,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'

async function bounds(target: Locator) {
  return target.evaluate((element) => {
    const { left, right, top, bottom, height, width } = element.getBoundingClientRect()
    return { left, right, top, bottom, height, width }
  })
}

/** Resolve the theme's actual colour to the same format as getComputedStyle. */
async function color(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const sample = document.createElement('span')
    sample.style.color = 'var(--t-' + name + ')'
    document.body.append(sample)
    const value = getComputedStyle(sample).color
    sample.remove()
    return value
  }, token)
}

test('list-and-model-menu 验收 1: 返回与标题独立成行，页签和操作并排，键盘同步焦点与下划线', async () => {
  const { app, page } = await launchSessions(freshProfile('list-tabs'))
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const back = page.getByTestId('sessions-back')
    const active = pageTab(page, 'active')
    const archived = pageTab(page, 'archived')
    const create = page.getByTestId('sessions-new-chat')
    await expect(back).toHaveAccessibleName('返回')
    await expect(create).toHaveCSS('background-color', await color(page, 'fill-accent'))
    await expect(page.getByTestId('sessions-toolbar')).toHaveCSS('border-bottom-width', '1px')
    const [arrow, title, first, second, search, select, chat] = await Promise.all([
      bounds(back),
      bounds(page.getByTestId('sessions-page-title')),
      bounds(active),
      bounds(archived),
      bounds(page.getByTestId('sessions-search-toggle')),
      bounds(page.getByTestId('sessions-select-toggle')),
      bounds(create),
    ])
    expect(arrow.right).toBeLessThan(title.left)
    expect(arrow.top).toBe(title.top)
    expect(title.bottom).toBeLessThan(first.top)
    expect(first.height).toBe(32)
    expect(second.left - first.right).toBe(12)
    expect(second.right).toBeLessThan(search.left)
    expect(search.right).toBeLessThan(select.left)
    expect(select.right).toBeLessThan(chat.left)
    for (const item of [second, search, select, chat]) {
      expect(item.top + item.height / 2).toBe(first.top + 16)
    }

    const primary = await color(page, 'text-primary')
    const clear = await page
      .getByRole('tablist')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    const selected = async (tab: Locator): Promise<void> => {
      await expect(tab).toBeFocused()
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByRole('tab', { selected: true })).toHaveCount(1)
      await expect(tab).toHaveCSS('border-bottom-color', primary)
      await expect(tab).toHaveCSS('border-bottom-width', '2px')
      await expect(tab).toHaveCSS('padding-inline', '2px')
      await expect(tab).toHaveCSS('background-color', clear)
      await expect(page.getByRole('tab', { selected: false })).toHaveCSS(
        'border-bottom-color',
        clear,
      )
    }
    await active.focus()
    await selected(active)
    await page.keyboard.press('ArrowRight')
    await selected(archived)
    await expect(pageRow(page, 'ARCH')).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await selected(active)
    await page.keyboard.press('End')
    await selected(archived)
    await page.keyboard.press('Home')
    await selected(active)
    await expect(pageRow(page, 'CUR')).toBeVisible()
  } finally {
    await app.close()
  }
})

// Same isolated Electron handler table as helpers/sessions.holdRoute. A second page can fail
// once, then finish on Retry. No extra routes or data in the application.
async function supplyList(
  app: ElectronApplication,
  page: Page,
  items: SessionListItem[],
  failNext = false,
) {
  await app.evaluate(
    ({ ipcMain }, fixture) => {
      const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
        string,
        (...args: unknown[]) => unknown
      >
      const last = fixture.items.at(-1)!
      const next = fixture.failNext ? { activeAt: last.activeAt, sessionId: last.sessionId } : null
      let fail = fixture.failNext
      table.set('session.list', (_, request) => {
        if (!(request as { after?: unknown }).after) {
          return { ok: true, data: { items: fixture.items, next } }
        }
        if (fail) {
          fail = false
          return { ok: false, error: { code: 'handler-failed', message: 'fixture' } }
        }
        return { ok: true, data: { items: [], next: null } }
      })
    },
    { items, failNext },
  )
  await page.reload()
  await openAllSessions(page)
}

test('list-and-model-menu 验收 2: 宽窄窗口滚动到中段，行间线对齐，悬停底两端可见', async () => {
  const { app, page } = await launchSessions(freshProfile('list-scroll'))
  try {
    await listLoaded(page)
    const items = await listedSessions(page)
    const current = items.find((item) => item.sessionId === FIXTURE.CUR.id)!
    const extra = Array.from({ length: 40 }, (_, index) => ({
      ...current,
      sessionId: '00000000-0000-4000-8000-' + String(100 + index).padStart(12, '0'),
      activeAt: FIXTURE.CUR.activeAt - index - 1,
    }))
    await supplyList(app, page, [...items, ...extra])
    const list = page.getByTestId('sessions-list')
    const row = page.getByTestId('sessions-row').nth(24)
    const verify = async (width: number, height: number): Promise<void> => {
      // Use CSS viewports throughout this layout-only case, including on small CI displays.
      await page.setViewportSize({ width, height })
      await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      await row.hover()
      await expect(row).toHaveCSS('background-color', await color(page, 'alpha-2'))
      await expect(row).toHaveCSS('border-radius', '8px')
      await expect(row.getByTestId('sessions-row-time')).toBeHidden()
      expect(await isShown(row.getByTestId('sessions-row-menu'))).toBe(true)
      const title = await bounds(page.getByTestId('sessions-page-title'))
      const line = row.getByTestId('sessions-row-divider')
      await expect(line).toHaveCSS('background-color', await color(page, 'border-subtle'))
      const rule = await bounds(line)
      const box = await bounds(row)
      if (width === 1440) expect(title.width).toBe(768)
      else expect(title.width).toBeLessThan(768)
      expect(box.height).toBe(52)
      expect((await bounds(row.getByTestId('sessions-row-title'))).left).toBe(title.left)
      expect([rule.left, rule.right, rule.height]).toEqual([title.left, title.right, 1])
      expect([title.left - box.left, box.right - title.right]).toEqual([10, 10])
      expect(
        await row.evaluate((el) => {
          const rect = el.getBoundingClientRect()
          return [rect.left + 1, rect.right - 1].every((x) =>
            el.contains(document.elementFromPoint(x, rect.top + rect.height / 2)),
          )
        }),
      ).toBe(true)
    }
    await verify(1440, 900)
    await verify(800, 520)
    await page.mouse.move(0, 0)
    await row.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(row).toBeFocused()
    await expect(row.getByTestId('sessions-row-time')).toBeHidden()
    expect(await isShown(row.getByTestId('sessions-row-menu'))).toBe(true)
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 3、4: 查看全部独占当前页，返回保留原会话，键盘和鼠标开行分别回焦', async () => {
  const { app, page } = await launchSessions(freshProfile('list-current'))
  try {
    await listLoaded(page)
    const message = page.getByTestId('user-text').first()
    const title = page.getByTestId('app-title')
    const viewAll = page.getByTestId('sidebar-view-all')
    const current = page.locator('[aria-current="page"]')
    const expectCurrent = async (target: Locator): Promise<void> => {
      await page.mouse.move(0, 0)
      await expect(current).toHaveCount(1)
      await expect(target).toHaveAttribute('aria-current', 'page')
      await expect(target).toHaveCSS('background-color', await color(page, 'alpha-3'))
    }
    await expectCurrent(rowOf(page, 'CUR'))
    await expect(rowOf(page, 'UNR')).toBeVisible()
    await expect(message).toHaveText(FIXTURE.CUR.firstText)
    await expect(title).toHaveText(FIXTURE.CUR.title)
    await openAllSessions(page)
    await expectCurrent(viewAll)
    await expect(rowOf(page, 'CUR')).not.toHaveCSS('background-color', await color(page, 'alpha-3'))
    await expect(title).toHaveCount(0)
    await expect(page.getByTestId('thread-title-menu')).toHaveCount(0)
    await expect(message).toHaveText(FIXTURE.CUR.firstText)
    await page.getByTestId('sidebar-collapse').click()
    const expand = page.getByTestId('sidebar-expand')
    await expect(expand).toBeVisible()
    if (process.platform === 'darwin') {
      await expect(page.getByTestId('topbar')).toHaveCSS('-webkit-app-region', 'drag')
      await expect(expand).toHaveCSS('-webkit-app-region', 'no-drag')
    }
    await expand.click()
    await page.getByTestId('sessions-select-toggle').click()
    await pageRow(page, 'UNR').click()
    await expectCurrent(viewAll)
    await expect(message).toHaveText(FIXTURE.CUR.firstText)
    await page.getByTestId('sessions-back').click()
    await expectCurrent(rowOf(page, 'CUR'))
    await expect(message).toHaveText(FIXTURE.CUR.firstText)
    await expect(title).toHaveText(FIXTURE.CUR.title)
    await openAllSessions(page)
    await pageRow(page, 'UNR').press('Enter')
    await expect(rowOf(page, 'UNR')).toBeFocused()
    await expect(message).toHaveText(FIXTURE.UNR.firstText)
    await expect(title).toHaveText(FIXTURE.UNR.title)
    await openAllSessions(page)
    await pageRow(page, 'CUR').click()
    await expect(page.getByTestId('composer-input')).toBeFocused()
    await expect(message).toHaveText(FIXTURE.CUR.firstText)
    await openAllSessions(page)
    await page.getByTestId('sidebar-collapse').click()
    await pageOf(page).press('Escape')
    await expect(pageOf(page)).toBeHidden()
    await expect(page.getByTestId('composer-input')).toBeFocused()
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 5: 多选栏、未读描述、键盘勾选与亮暗主题实际勾色', async () => {
  const { app, page } = await launchSessions(freshProfile('list-check'))
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const toggle = page.getByTestId('sessions-select-toggle')
    await toggle.click()
    const bar = page.getByTestId('sessions-select-bar')
    const all = bar.getByTestId('sessions-select-all')
    const row = pageRow(page, 'UNR')
    const mark = row.getByTestId('sessions-row-check')
    await expect(all).toBeFocused()
    await expect(bar).toHaveCSS('background-color', await color(page, 'alpha-1'))
    await expect(bar).toHaveCSS('height', '40px')
    await expect(bar).toHaveCSS('padding', '6px 10px')
    await expect(bar).toHaveCSS('border-radius', '8px')
    await expect(bar.getByTestId('sessions-search-toggle')).toBeEnabled()
    await expect(bar.getByTestId('sessions-select-exit')).toBeEnabled()
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await expect(toggle).toHaveCount(0)
    await expect(page.getByTestId('sessions-new-chat')).toHaveCount(0)
    await expect(row).toHaveRole('checkbox')
    await expect(row).toHaveAccessibleDescription('未读')
    await expect(row.locator('input, [role="checkbox"]')).toHaveCount(0)
    await expect(mark).toHaveCSS('box-shadow', /inset.*1\.5px|1\.5px.*inset/)
    await row.click()
    await expect(row).toBeChecked()
    await expect(row).toHaveCSS('background-color', await color(page, 'alpha-1'))
    await expect(row.getByTestId('sessions-row-unread')).toBeVisible()
    await expect(row).toHaveAccessibleDescription('未读')
    await row.press('Enter')
    await expect(row).not.toBeChecked()
    await expect(mark.locator('svg')).toHaveCount(0)
    await row.press('Space')
    await expect(row).toBeChecked()
    expect(await pickedKeys(page)).toEqual(['UNR'])
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.CUR.firstText)

    const checkAll = async (scheme: 'dark' | 'light'): Promise<void> => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
      await all.click()
      await expect(all).toBeChecked()
      await expect(bar.getByTestId('sessions-select-count')).toHaveText('9 项已选')
      const fill = await color(page, 'fill-accent')
      const ink = await color(page, 'text-on-accent')
      await Promise.all(
        [bar.getByTestId('sessions-all-check'), mark].map(async (box) => {
          await expect(box).toHaveCSS('width', '16px')
          await expect(box).toHaveCSS('height', '16px')
          await expect(box).toHaveCSS('border-radius', '4px')
          await expect(box).toHaveCSS('background-color', fill)
          await expect(box.locator('svg')).toHaveCSS('stroke', ink)
          await expect(box.locator('svg')).toBeVisible()
        }),
      )
      await all.click()
      await expect(all).not.toBeChecked()
    }
    await checkAll('light')
    await checkAll('dark')
  } finally {
    await app.close()
  }
})

test('复现：list-and-model-menu 验收 8: 按住搜索框内的 × 不偏移，原地松开清空并收起搜索', async () => {
  const { app, page } = await launchSessions(freshProfile('list-clear-press'))
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const open = page.getByTestId('sessions-search-toggle')
    const input = page.getByTestId('sessions-search')
    const clear = page.getByTestId('sessions-search-clear')
    await open.click()
    await input.fill('周报')
    await clear.hover()
    const before = await bounds(clear)
    await page.mouse.down()
    try {
      // Measure after the pressed transition, while the pointer is still at the original centre.
      await clear.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((animation) => animation.finished))
      })
      expect(await bounds(clear)).toEqual(before)
    } finally {
      await page.mouse.up()
    }
    await expect(input).toHaveCount(0)
    await expect(open).toBeFocused()
    await open.click()
    await expect(input).toHaveValue('')
  } finally {
    await app.close()
  }
})

test('复现：list-and-model-menu 验收 5: 强制颜色下表头和行的空框、键盘焦点及选中标识可见', async () => {
  const { app, page } = await launchSessions(freshProfile('list-forced-colors'))
  try {
    await page.emulateMedia({ forcedColors: 'active' })
    await listLoaded(page)
    await openAllSessions(page)
    await page.getByTestId('sessions-select-toggle').click()
    const header = page.getByTestId('sessions-all-check')
    const row = pageRow(page, 'CUR')
    const mark = row.getByTestId('sessions-row-check')
    await Promise.all(
      [header, mark].map(async (box) => {
        await expect(box).toHaveCSS('border-top-style', 'solid')
        await expect(box).toHaveCSS('border-top-width', '1px')
      }),
    )
    await page.getByTestId('sessions-search-toggle').focus()
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByTestId('sessions-select-all')).toBeFocused()
    await expect(header).toHaveCSS('outline-style', 'solid')
    await expect(header).toHaveCSS('outline-width', '2px')
    await page.getByTestId('sessions-select-exit').focus()
    await page.keyboard.press('Tab')
    await expect(row).toBeFocused()
    await expect(row).toHaveCSS('outline-style', 'solid')
    await expect(row).toHaveCSS('outline-width', '2px')
    await page.keyboard.press('Space')
    await expect(row).toBeChecked()
    await expect(mark).toHaveCSS('border-top-width', '2px')
    await expect(header).toHaveCSS('border-top-width', '2px')
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 2、5: 选中底优先于悬停，亮暗主题的时间文字对比度达标', async () => {
  const { app, page } = await launchSessions(freshProfile('list-selected-hover'))
  try {
    await listLoaded(page)
    await openAllSessions(page)
    await page.getByTestId('sessions-select-toggle').click()
    const row = pageRow(page, 'CUR')
    const time = row.getByTestId('sessions-row-time')
    await row.click()
    await expect(row).toBeChecked()
    const verify = async (scheme: 'light' | 'dark'): Promise<void> => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
      const selected = await color(page, 'alpha-1')
      await page.mouse.move(0, 0)
      await expect(time).toBeVisible()
      await expect(row).toHaveCSS('background-color', selected)
      // Composite the translucent row over the actual page surface before computing contrast.
      const background = await row.evaluate((el) => {
        const surface = el.closest('[data-testid="sessions-page"]')!
        const ctx = document.createElement('canvas').getContext('2d')!
        for (const layer of [surface, el]) {
          ctx.fillStyle = getComputedStyle(layer).backgroundColor
          ctx.fillRect(0, 0, 1, 1)
        }
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
        return `rgb(${r}, ${g}, ${b})`
      })
      const ink = await time.evaluate((el) => getComputedStyle(el).color)
      expect(contrastOf(ink, background)).toBeGreaterThanOrEqual(4.5)
      await row.hover()
      await expect(time).toBeHidden()
      await expect(row).toHaveCSS('background-color', selected)
    }
    await verify('light')
    await verify('dark')
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 6、8: 搜索和多选互切保留搜索行，三态全选只管匹配项，清除回焦', async () => {
  const { app, page } = await launchSessions(freshProfile('list-filter'))
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const input = page.getByTestId('sessions-search')
    const open = page.getByTestId('sessions-search-toggle')
    const clear = page.getByTestId('sessions-search-clear')
    const toggle = page.getByTestId('sessions-select-toggle')
    const bar = page.getByTestId('sessions-select-bar')
    const all = bar.getByTestId('sessions-select-all')
    const matches = ['PIN1', 'PIN2', 'PINX']
    const retained = async (toolbar: Locator): Promise<void> => {
      await expect(input).toHaveValue('置顶')
      expect(await pageKeys(page)).toEqual(matches)
      const field = await bounds(input)
      const cross = await bounds(clear)
      expect(field.top).toBeGreaterThan((await bounds(toolbar)).bottom)
      expect(field.bottom).toBeLessThan((await bounds(pageRow(page, 'PIN1'))).top)
      expect(cross.right).toBeLessThan(field.right)
      expect(cross.left).toBeGreaterThan(field.left + field.width / 2)
      expect(cross.top).toBeGreaterThan(field.top)
      expect(cross.bottom).toBeLessThan(field.bottom)
    }
    await open.click()
    await input.fill('置顶')
    const toolbar = page.getByTestId('sessions-toolbar')
    await retained(toolbar)
    await test
      .info()
      .attach('search', { body: await pageOf(page).screenshot(), contentType: 'image/png' })
    await toggle.click()
    await retained(bar)
    expect(await checkState(all)).toBe('false')
    await all.click()
    await retained(bar)
    expect(await pickedKeys(page)).toEqual(matches)
    await expect(bar.getByTestId('sessions-select-count')).toHaveText('3 项已选')
    await test.info().attach('search-selection', {
      body: await pageOf(page).screenshot(),
      contentType: 'image/png',
    })
    await bar.getByTestId('sessions-select-exit').click()
    await expect(toggle).toBeFocused()
    await retained(toolbar)
    await toggle.click()
    await retained(bar)
    expect(await pickedKeys(page)).toEqual([])
    await pageRow(page, 'PIN1').click()
    expect(await checkState(all)).toBe('mixed')
    const dash = bar.getByTestId('sessions-all-check').locator('svg')
    await expect(dash).toBeVisible()
    expect(await dash.evaluate((node) => (node as SVGSVGElement).getBBox().height)).toBe(0)
    await all.click()
    expect(await checkState(all)).toBe('true')
    expect(await pickedKeys(page)).toEqual(matches)
    await retained(bar)
    await all.click()
    expect(await checkState(all)).toBe('false')
    await all.click()
    await input.fill('周报')
    expect(await pickedKeys(page)).toEqual([])
    expect(await pageKeys(page)).toEqual(['CUR'])
    await clear.click()
    await expect(input).toHaveCount(0)
    await expect(bar.getByTestId('sessions-search-toggle')).toBeFocused()
    expect(await pageKeys(page)).toHaveLength(9)
    await open.click()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('')
    await input.fill('周报')
    await input.press('Escape')
    await expect(open).toBeFocused()
    await expect(input).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(toggle).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(pageOf(page)).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 7: 中性删除图标，取消保留选择，部分失败只重试失败项', async () => {
  const { app, page } = await launchSessions(freshProfile('list-delete'))
  try {
    await listLoaded(page)
    await openAllSessions(page)
    const toggle = page.getByTestId('sessions-select-toggle')
    await toggle.click()
    await pageRow(page, 'LONG').click()
    await pageRow(page, 'MIDX').click()
    const remove = batchButton(page, 'delete')
    const ink = await batchButton(page, 'archive')
      .locator('svg')
      .evaluate((el) => getComputedStyle(el).color)
    await expect(remove.locator('svg')).toHaveCSS('color', ink)
    await remove.click()
    const dialog = page.getByTestId('delete-dialog')
    await expect(dialog).toContainText('会永久删除，不能撤销。')
    const cancel = page.getByTestId('delete-cancel')
    await expect(cancel).toBeFocused()
    await cancel.click()
    await expect(dialog).toBeHidden()
    expect(await pickedKeys(page)).toEqual(['LONG', 'MIDX'])

    await app.evaluate(({ ipcMain }, failedId) => {
      const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
        string,
        (...args: unknown[]) => unknown
      >
      const calls: string[][] = []
      ;(globalThis as { deleteCalls?: string[][] }).deleteCalls = calls
      table.set('session.delete', (_, request) => {
        const { sessionIds } = request as { sessionIds: string[] }
        calls.push(sessionIds)
        const failed: string[] = calls.length === 1 ? [failedId] : []
        return {
          ok: true,
          data: { deleted: sessionIds.filter((id) => !failed.includes(id)), failed },
        }
      })
    }, FIXTURE.MIDX.id)
    await remove.click()
    await page.getByTestId('delete-confirm').click()
    await expect(dialog).toContainText('有 1 个没删掉')
    await expect(pageRow(page, 'LONG')).toHaveCount(0)
    expect(await pickedKeys(page)).toEqual(['MIDX'])
    await page.getByTestId('delete-confirm').click()
    await expect(dialog).toBeHidden()
    await expect(toggle).toBeFocused()
    await expect(pageRow(page, 'MIDX')).toHaveCount(0)
    expect(
      await app.evaluate(() => (globalThis as { deleteCalls?: string[][] }).deleteCalls),
    ).toEqual([[FIXTURE.LONG.id, FIXTURE.MIDX.id], [FIXTURE.MIDX.id]])
  } finally {
    await app.close()
  }
})

for (const tab of ['active', 'archived'] as const) {
  test(`list-and-model-menu 验收 8: ${tab} 分页失败、重试加载、读完为空和搜索无匹配`, async () => {
    const { app, page } = await launchSessions(freshProfile('list-retry'))
    try {
      await listLoaded(page)
      const items = await listedSessions(page)
      const archived = tab === 'archived'
      // Keep only the opposite tab on the first page. This tab may still have a later row.
      await supplyList(
        app,
        page,
        items.filter((item) => item.archived !== archived),
        true,
      )
      await openTab(page, tab)
      const failed = page.getByTestId('sessions-list-error')
      const loading = page.getByTestId('sessions-loading')
      const empty = page.getByTestId('sessions-empty')
      const absent = page.getByTestId('sessions-no-match')
      await expect(failed).toContainText('会话列表没读出来')
      await expect(loading.or(empty).or(absent)).toHaveCount(0)
      const release = await holdRoute(app, 'session.list')
      await page.getByTestId('sessions-list-retry').click()
      await expect(loading).toHaveText('正在加载…')
      await expect(failed.or(empty).or(absent)).toHaveCount(0)
      await release()
      await expect(empty).toHaveText(archived ? '还没有归档的会话' : '还没有对话')
      await expect(failed.or(loading).or(absent)).toHaveCount(0)
      await expect(page.getByTestId('sessions-select-toggle')).toHaveCount(0)
      await openTab(page, archived ? 'active' : 'archived')
      await page.getByTestId('sessions-search-toggle').click()
      await page.getByTestId('sessions-search').fill('zzz')
      await expect(absent).toHaveText('没有标题含“zzz”的会话')
      await expect(failed.or(loading).or(empty)).toHaveCount(0)
      await openTab(page, tab)
      await expect(page.getByTestId('sessions-search')).toHaveValue('zzz')
      await expect(empty).toBeVisible()
      await expect(absent).toHaveCount(0)
    } finally {
      await app.close()
    }
  })
}
