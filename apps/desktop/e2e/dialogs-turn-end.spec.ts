import { tokenColor } from './helpers/dialogs-turn-end.js'
import type { Locator } from '@playwright/test'
import { routeCalls } from './helpers/navigation.js'
import {
  chooseFromRow,
  freshProfile,
  heldRouteArrived,
  holdRoute,
  launchSessions,
  listLoaded,
  rowOf,
} from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'

async function checkBox(box: Locator, kind: 'rename' | 'delete') {
  await expect.poll(async () => (await box.boundingBox())?.width).toBe(440)
  await expect(box).toHaveCSS('padding', '24px')
  await expect(box).toHaveCSS('border-radius', '18px')
  await expect(box).toHaveCSS('gap', '12px')
  await expect(box).toHaveCSS('box-shadow', /0px 10px 24px -4px/)
  const prefix = kind === 'rename' ? 'dialog' : 'alert-dialog'
  const overlay = box.page().locator(`[data-slot="${prefix}-overlay"]`)
  await expect(overlay).toHaveCSS('backdrop-filter', 'none')
  await expect(overlay).toHaveCSS('background-color', await tokenColor(box, 'scrim'))
  const dark = await box.evaluate(
    (el) =>
      el.closest('[data-theme]')?.getAttribute('data-theme') === 'dark' ||
      (!el.closest('[data-theme]') && matchMedia('(prefers-color-scheme: dark)').matches),
  )
  await expect(box).toHaveCSS(
    'background-color',
    await tokenColor(box, dark ? 'surface-2' : 'surface-overlay'),
  )
  const title = box.locator(`[data-slot="${prefix}-title"]`)
  await expect(title).toHaveCSS('font-size', '16px')
  await expect(title).toHaveCSS('line-height', '28px')
  const footer = box.locator(`[data-slot="${prefix}-footer"]`)
  await expect(footer).toHaveCSS('margin-top', '8px')
  await expect(footer).toHaveCSS('border-top-width', '0px')
  await expect(footer).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(footer).toHaveCSS('gap', '8px')
  const buttons = footer.getByRole('button')
  await expect(buttons).toHaveCount(2)
  await expect(buttons.first()).toHaveCSS('height', '36px')
  await expect(buttons.last()).toHaveCSS('height', '36px')
  await expect(buttons.first()).toHaveCSS('background-color', await tokenColor(box, 'alpha-2'))
  if (kind === 'delete') {
    await expect(buttons.last()).toHaveCSS('color', await tokenColor(box, 'text-danger'))
    await expect(buttons.last()).toHaveCSS('border-color', await tokenColor(box, 'text-danger'))
  } else
    await expect(buttons.last()).toHaveCSS('background-color', await tokenColor(box, 'fill-accent'))
  const position = await box.evaluate((el) => {
    const bounds = el.getBoundingClientRect()
    const last = el.querySelectorAll('button')[1]!.getBoundingClientRect()
    return [
      bounds.left + bounds.right - innerWidth,
      bounds.top + bounds.bottom - innerHeight,
      bounds.right - last.right,
    ]
  })
  expect(position).toEqual([0, 0, 24])
  await box.page().keyboard.press('Shift+Tab')
  await expect(buttons.last()).toBeFocused()
  await box.page().keyboard.press('Tab')
  await expect(box.getByTestId(kind === 'rename' ? 'rename-input' : 'delete-cancel')).toBeFocused()
}

test('dialogs-turn-end 验收 1、2、3: session dialogs keep focus, wait for preview and fit narrow viewports', async () => {
  const { app, page } = await launchSessions(freshProfile('session-dialogs'))
  try {
    await listLoaded(page)
    const row = rowOf(page, 'MIDX')
    await row.focus()
    await page.keyboard.press('r')
    const input = page.getByTestId('rename-input')
    await expect(input).toBeFocused()
    expect(
      await input.evaluate((el: HTMLInputElement) =>
        el.value.slice(el.selectionStart!, el.selectionEnd!),
      ),
    ).toBe(await input.inputValue())
    await checkBox(page.getByTestId('rename-dialog'), 'rename')
    await page.setViewportSize({ width: 400, height: 520 })
    await expect(page.getByTestId('rename-dialog')).toHaveCSS('width', '376px')
    await page.keyboard.press('Escape')
    await expect(row).toBeFocused()
    await page.setViewportSize({ width: 1280, height: 800 })
    const release = await holdRoute(app, 'session.deletePreview')
    await chooseFromRow(page, 'MIDX', 'delete')
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    const confirm = page.getByTestId('delete-confirm')
    await expect(confirm).toBeDisabled()
    await expect(page.getByTestId('delete-cancel')).toBeFocused()
    await release()
    await expect(confirm).toBeEnabled()
    const box = page.getByTestId('delete-dialog')
    await expect(box.locator('[data-slot="alert-dialog-description"]')).toHaveCSS(
      'font-size',
      '12px',
    )
    await checkBox(box, 'delete')
    await page.setViewportSize({ width: 400, height: 520 })
    await expect(box).toHaveCSS('width', '376px')
    await page.keyboard.press('Escape')
    await expect(row).toBeFocused()
    expect(await routeCalls(app, 'session.delete')).toBe(0)
    expect(await routeCalls(app, 'session.rename')).toBe(0)
  } finally {
    await app.close()
  }
})

test('dialogs-turn-end 验收 9: a delayed and failed settings read keeps the same frame and a way out', async () => {
  const { app, page } = await launchSessions(freshProfile('settings-read'), {
    env: { TENON_E2E_FAIL_ROUTES: 'provider.list' },
  })
  try {
    await listLoaded(page)
    const release = await holdRoute(app, 'provider.list')
    await page.getByTestId('account-row').click()
    await page.getByTestId('account-providers').click()
    const box = page.getByTestId('provider-settings')
    await expect(box.getByTestId('provider-loading')).toBeVisible()
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    await expect.poll(async () => (await box.boundingBox())?.width).toBe(980)
    const height = await box.evaluate((el) => el.clientHeight)
    await release()
    await expect(box.getByTestId('provider-error')).toHaveAttribute(
      'data-error-code',
      'unavailable',
    )
    expect(await box.evaluate((el) => el.clientHeight)).toBe(height)
    await box.getByTestId('provider-cancel').click()
    await expect(box).toBeHidden()
  } finally {
    await app.close()
  }
})
