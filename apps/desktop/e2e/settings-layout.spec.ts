import type { Page } from '@playwright/test'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { expect, test } from './helpers/test.js'

async function checkWidth(page: Page) {
  const scroll = page.getByTestId('settings-scroll')
  expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  expect(
    await page.getByTestId('provider-settings').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0)
}

for (const locale of ['zh-CN', 'en'] as const) {
  for (const contentSize of [
    { width: 1280, height: 900 },
    { width: 800, height: 520 },
  ]) {
    test(`settings-pages 验收 7、13: ${locale} ${contentSize.width} 两页滚动、长说明与键鼠选档`, async () => {
      const userData = makeUserDataDir('settings-size')
      seedConfig(userData, { locale })
      const { app, page } = await launchTenon({ userData, contentSize })
      try {
        await page.getByTestId('account-row').click()
        await page.getByTestId('account-providers').click()
        const card = page.getByTestId('provider-settings')
        await page.getByTestId('provider-switch-zhipu').press('Enter')
        await expect(page.getByTestId('provider-current')).toHaveAttribute('data-provider', 'zhipu')
        await expect(page.getByTestId('provider-current')).toBeFocused()
        await expect(page.getByTestId('provider-config-apiKey')).toHaveAccessibleDescription(
          locale === 'en' ? /configuration file/ : /配置文件/,
        )
        const last = page.getByTestId('custom-vendor-new')
        await last.scrollIntoViewIfNeeded()
        await expect(last).toBeInViewport({ ratio: 1 })
        await expect(page.getByTestId('provider-save')).toBeInViewport({ ratio: 1 })
        await checkWidth(page)
        await page.getByTestId('provider-cancel').press('Enter')
        await expect(card).toBeHidden()
        await page.getByTestId('account-row').click()
        await page.getByTestId('account-permissions').click()
        const trigger = page.getByTestId('approval-default-trigger')
        const menu = page.getByTestId('approval-default-menu')
        const auto = page.getByTestId('approval-default-auto')
        const manual = page.getByTestId('approval-default-manual')
        await expect(trigger).toHaveCSS('height', '32px')
        await expect(trigger).toHaveCSS('min-width', '150px')
        await trigger.click()
        await expect(menu).toHaveCSS('width', '180px')
        await expect(menu.getByRole('menuitemradio')).toHaveCount(2)
        await expect(manual).toBeChecked()
        await expect(auto).not.toBeChecked()
        await expect(auto).toHaveCSS('min-height', '44px')
        await expect(manual).toHaveCSS('min-height', '44px')
        await expect(auto).toContainText(
          locale === 'en' ? 'Blocked actions stay blocked.' : '禁止的操作仍会被拦下。',
        )
        await expect
          .poll(async () => {
            const [a, b] = await Promise.all([trigger.boundingBox(), menu.boundingBox()])
            if (!a || !b) return false
            return (
              Math.abs(a.x + a.width - b.x - b.width) < 1 && Math.abs(b.y - a.y - a.height - 4) < 1
            )
          })
          .toBe(true)
        expect(await menu.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
        await menu.hover()
        await page.mouse.wheel(0, 1000)
        await expect
          .poll(() => menu.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
          .toBeLessThan(1)
        await auto.click()
        await expect(trigger).toHaveText(locale === 'en' ? 'Auto' : '自动')
        await expect(menu).toBeHidden()
        await trigger.press('Enter')
        await expect(auto).toBeChecked()
        // The saved value can be checked while keyboard focus is still on the trigger.
        await expect(manual).toBeFocused()
        await page.keyboard.press('End')
        await expect(auto).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
        await expect(trigger).toBeFocused()
        await expect(card).toBeVisible()
        await trigger.press('ArrowDown')
        await expect(menu).toBeVisible()
        await expect(manual).toBeFocused()
        await page.keyboard.press('End')
        await expect(auto).toBeFocused()
        await page.keyboard.press('Home')
        await expect(manual).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(trigger).toHaveText(locale === 'en' ? 'Manual' : '手动')
        await expect(menu).toBeHidden()
        const advanced = page.getByTestId('sandbox-advanced')
        await advanced.locator('summary').press('Enter')
        const lastOption = advanced.locator('input[value="read-only"]')
        await lastOption.scrollIntoViewIfNeeded()
        await expect(lastOption).toBeInViewport({ ratio: 1 })
        await checkWidth(page)
        await page.keyboard.press('Escape')
        await expect(card).toBeHidden()
      } finally {
        await app.close()
      }
    })
  }
}
