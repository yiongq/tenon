import { readFileSync } from 'node:fs'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import {
  applicationMenuLabels,
  configPathIn,
  launchTenon,
  makeUserDataDir,
  seedConfig,
} from './helpers/launch.js'
import type { Locale } from './helpers/launch.js'
import { expect, test } from './helpers/test.js'
import { expectSingleLineUnclipped } from './helpers/text-fit.js'
import { providerEnv } from './helpers/tools.js'

/**
 * Acceptance 12 - the bilingual shell regression. A 1280x800 screenshot per language is the
 * artifact; the DOM assertions are the gate. Acceptance 9 (switch + persist) and 11 (IME
 * Enter) ride on the same launch shape.
 */

/** Rows rendered today: newChat. The pages behind the other four do not exist yet, so they are not drawn. */
const NAV_ITEM_COUNT = 1

/** The renderer writes the full tag to `lang` and only the primary subtag to `data-lang`. */
const PRIMARY_SUBTAG: Record<Locale, string> = { 'zh-CN': 'zh', en: 'en' }

let fake: FakeAnthropic | undefined
test.afterEach(async () => {
  await fake?.close()
  fake = undefined
})

for (const locale of ['zh-CN', 'en'] as const satisfies readonly Locale[]) {
  test(`shell-chrome 验收 3、14 · shell fits at 1280x800 in ${locale}`, async () => {
    fake = await startFakeAnthropic({ chunks: ['ok'] })
    const testInfo = test.info()
    const userData = makeUserDataDir(`fit-${locale}`)
    seedConfig(userData, { locale })
    // Measure the normal shell: acceptance 11 now replaces the disclaimer when no key is usable.
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })

    try {
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      expect(await page.evaluate(() => document.documentElement.dataset['lang'])).toBe(
        PRIMARY_SUBTAG[locale],
      )

      // Every sidebar row and every Composer string: one line, nothing clipped.
      await expectSingleLineUnclipped(page.getByTestId('nav-item'), NAV_ITEM_COUNT)
      await expectSingleLineUnclipped(page.getByTestId('composer-input'))
      // The send button is an icon: no text to fit, but its name is in the language.
      await expect(page.getByTestId('composer-send')).toHaveAccessibleName(
        locale === 'zh-CN' ? '发送' : 'Send',
      )
      await expect(page.getByTestId('composer-disclaimer')).toBeVisible()
      await expectSingleLineUnclipped(page.getByTestId('composer-disclaimer'))
      await expectSingleLineUnclipped(page.getByTestId('account-row'))
      const nav = page.getByTestId('nav-item')
      await expect(nav).toHaveAttribute('aria-current', 'page')
      await expect(nav.locator('svg')).toHaveCSS('width', '16px')
      await expect(page.getByTestId('account-row')).toHaveCSS('height', '28px')
      await expect(page.getByTestId('sidebar-search')).toHaveAccessibleName(
        locale === 'en' ? 'Search' : '搜索',
      )
      await nav.hover()
      await expect(nav.locator('kbd')).toBeVisible()
      await expect(nav.locator('kbd')).toHaveText(process.platform === 'darwin' ? '⌘N' : 'Ctrl+N')
      await page.mouse.move(0, 0)

      // The baseline is a review artifact, not the gate - see maxDiffPixelRatio in the config.
      // Baselines are committed for darwin; other platforms attach the screenshot instead.
      if (process.platform === 'darwin') {
        await expect(page).toHaveScreenshot(`shell-${locale}.png`)
      } else {
        await testInfo.attach(`shell-${locale}`, {
          body: await page.screenshot(),
          contentType: 'image/png',
        })
      }
      await page.getByTestId('composer-input').fill('Menu')
      await page.getByTestId('composer-send').click()
      await expect(page.getByTestId('assistant-text')).toHaveText('ok')
      const checkMenu = async (width: number) => {
        await expectSingleLineUnclipped(page.getByTestId('sidebar-search'))
        await expectSingleLineUnclipped(page.getByTestId('sidebar-view-all'))
        await expectSingleLineUnclipped(page.getByTestId('account-row'))
        const tools = page.getByTestId('composer-tools')
        expect(
          await tools.evaluate(
            (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().height === 48,
          ),
        ).toBe(true)
        await page.getByTestId('thread-title-menu').click()
        const items = page.getByTestId('session-menu').getByRole('menuitem')
        await expect(items.first()).toBeVisible()
        await expectSingleLineUnclipped(items, await items.count())
        await testInfo.attach(`shell-menu-${locale}-${width}`, {
          body: await page.screenshot(),
          contentType: 'image/png',
        })
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('session-menu')).toHaveCount(0)
      }
      await checkMenu(1280)
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]!.setContentSize(800, 520),
      )
      await page.waitForFunction(() => innerWidth === 800 && innerHeight === 520)
      await page.emulateMedia({ colorScheme: 'dark' })
      await checkMenu(800)
    } finally {
      await app.close()
    }
  })
}

test('shell-chrome 验收 3 · acceptance 9: the account menu switches language and it survives a relaunch', async () => {
  const userData = makeUserDataDir('locale-persist')
  const first = await launchTenon({ userData, systemLanguages: ['en-US'] })

  try {
    expect(await applicationMenuLabels(first.app)).toContain('File')
    await expect(first.page.locator('html')).toHaveAttribute('lang', 'en')

    await first.page.getByTestId('account-row').click()
    await expect(first.page.getByTestId('account-connectors')).toBeVisible()
    await expect(first.page.getByTestId('account-providers')).toBeVisible()
    // Open the submenu from the keyboard: a mouse click races the trigger's own
    // open-on-hover and can toggle it shut again.
    await first.page.getByTestId('account-language').focus()
    await first.page.keyboard.press('ArrowRight')
    await first.page.getByTestId('account-language-zh-CN').click()

    // Main owns the switch: the application menu, the window title and the renderer all
    // follow one resolved value pushed over `config.locale`.
    await expect(first.page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expect.poll(async () => await applicationMenuLabels(first.app)).toContain('文件')
  } finally {
    await first.app.close()
  }

  // config.json does not exist until something writes it: a fresh launch alone leaves the
  // profile dir empty and readConfig falls back to schema defaults.
  expect(JSON.parse(readFileSync(configPathIn(userData), 'utf8'))).toMatchObject({
    locale: 'zh-CN',
  })

  // Same profile dir, new process, English system: the choice is read back, not re-derived.
  const second = await launchTenon({ userData, systemLanguages: ['en-US'] })
  try {
    await expect(second.page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    expect(await applicationMenuLabels(second.app)).toContain('文件')
    await expectSingleLineUnclipped(second.page.getByTestId('nav-item'), NAV_ITEM_COUNT)
  } finally {
    await second.app.close()
  }
})

test('acceptance 11: Enter during IME composition does not send; after the commit it does', async () => {
  fake = await startFakeAnthropic({ chunks: ['ok'] })
  const userData = makeUserDataDir('ime')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })

  try {
    const composer = page.getByTestId('composer-input')
    const messages = page.getByTestId('user-message')
    await expect(page.getByTestId('composer-disclaimer')).toBeVisible()
    await composer.click()

    // Drive Chromium's real input-method controller. keyboard.press cannot set isComposing;
    // this makes the next Enter arrive at React with nativeEvent.isComposing === true and
    // keyCode 13 - exactly what a Pinyin IME delivers.
    const cdp = await app.context().newCDPSession(page)
    await cdp.send('Input.imeSetComposition', { text: '你好', selectionStart: 2, selectionEnd: 2 })
    await expect(composer).toHaveValue('你好')
    await page.keyboard.press('Enter')
    // Both halves matter: nothing was sent AND the candidate is still in the box. The
    // count-0 assertion alone would pass even if the Enter had never been delivered.
    // `toContain`, not `toHaveValue`: a CDP-composed Enter still reaches the textarea, so
    // the value is '你好\n' unless the Composer also preventDefaults during composition
    // (measured) - a real IME swallows the key and leaves it at '你好'.
    await expect(messages).toHaveCount(0)
    expect(await composer.inputValue()).toContain('你好')

    // Commit the candidate the way the IME does, then press Enter for real.
    await cdp.send('Input.insertText', { text: '你好' })
    await cdp.send('Input.imeSetComposition', { text: '', selectionStart: -1, selectionEnd: -1 })
    await cdp.detach()

    await page.keyboard.press('Enter')
    await expect(messages).toHaveCount(1)
    await expect(messages.first().getByTestId('user-text')).toHaveText('你好')
    await expect(page.getByTestId('assistant-text')).toHaveText('ok')
    expect(fake.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})
