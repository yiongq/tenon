import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import en from '../src/i18n/locales/en/common.json' with { type: 'json' }
import zh from '../src/i18n/locales/zh-CN/common.json' with { type: 'json' }
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import type { Locale } from './helpers/launch.js'
import { attachShot } from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
import {
  callsReply,
  makeFolderTree,
  providerEnv,
  readCall,
  send,
  startTask,
  textReply,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined
test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

async function gap(above: Locator, below: Locator): Promise<number> {
  const [a, b] = await Promise.all([above.boundingBox(), below.boundingBox()])
  if (!a || !b) throw new Error('Missing a reply box')
  return b.y - a.y - a.height
}

// The Chinese interface uses aliases for the same bundled faces, excluding CJK punctuation.
const serif = { en: /Source Serif 4/, 'zh-CN': /Tenon Serif Latin/ }
const sans = { en: /Inter/, 'zh-CN': /Tenon Sans Latin/ }

async function checkLayout(page: Page, locale: Locale, wide: boolean) {
  const line = page.getByTestId('step-group-line')
  const summary = line.getByTestId('step-group-summary')
  const paragraphs = page.getByTestId('assistant-text').locator('p')
  const first = paragraphs.first()
  const dark = locale === 'zh-CN'
  const primary = dark ? 'rgb(244, 245, 243)' : 'rgb(21, 25, 26)'
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
  await expect(page.locator('html')).toHaveAttribute('data-theme', dark ? 'dark' : 'light')
  await expect(first).toHaveCSS('font-family', serif[locale])
  await expect(first).toHaveCSS('font-size', '15px')
  await expect(first).toHaveCSS('line-height', locale === 'en' ? '21px' : '24px')
  await expect(first).toHaveCSS('color', primary)
  await expect(summary).toHaveCSS('font-family', sans[locale])
  await expect(summary).toHaveCSS('font-size', '14px')
  await expect(summary).toHaveCSS('line-height', '20px')
  await expect(summary).toHaveCSS('color', dark ? 'rgb(173, 175, 174)' : 'rgb(92, 95, 95)')
  await expect(line).toHaveCSS('padding-top', '4px')
  await expect(line).toHaveCSS('padding-bottom', '4px')
  await expect(line).toHaveCSS('height', '28px')
  const user = page.getByTestId('user-text')
  const composerInput = page.getByTestId('composer-input')
  await expect(user).toHaveCSS('font-family', sans[locale])
  await expect(user).toHaveCSS('font-size', '16px')
  await expect(user).toHaveCSS('line-height', '28px')
  await expect(user).toHaveCSS('color', primary)
  await expect(composerInput).toHaveCSS('font-family', sans[locale])
  await expect(composerInput).toHaveCSS('font-size', '14px')
  await expect(composerInput).toHaveCSS('line-height', '20px')
  await expect(composerInput).toHaveCSS('color', primary)
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const composer = (await page.getByTestId('composer').boundingBox())!
  if (wide) expect(composer.width).toBe(768)
  else expect(composer.width).toBeLessThan(768)
  const thread = (await page.getByTestId('thread').boundingBox())!
  if (!wide) {
    expect(composer.x - thread.x).toBe(24)
    expect(thread.width - composer.width).toBe(48)
  }
  const bubble = page.getByTestId('user-message-body').locator('..')
  const actions = page.getByTestId('user-actions')
  const inset = async (el: Locator) => {
    const rect = (await el.boundingBox())!
    return composer.x + composer.width - rect.x - rect.width
  }
  expect(await inset(bubble)).toBeCloseTo(16)
  expect(await inset(actions)).toBeCloseTo(16)
  await bubble.hover()
  await expect(actions).toHaveCSS('opacity', '1')
  await expect(actions.getByTestId('message-time')).toBeVisible()
  const body = (await first.boundingBox())!
  expect(body.x - composer.x).toBe(20)
  expect((await summary.boundingBox())!.x - composer.x).toBe(20)
  const column = (await page.getByTestId('assistant-message').boundingBox())!
  expect(body.width).toBe(Math.min(680, column.width - 36))
  // A thinking summary is short. Measure its real limit with enough words to wrap.
  const long = await line.evaluate((button) => {
    const clone = button.cloneNode(true) as HTMLElement
    const words = clone.querySelector('[data-testid="step-group-summary"]')!
    words.textContent = (words.textContent + ' ').repeat(80)
    button.after(clone)
    const rect = clone.getBoundingClientRect()
    const overflow = clone.scrollWidth - clone.clientWidth
    clone.remove()
    return { width: rect.width, height: rect.height, overflow }
  })
  expect(long.width).toBe(body.width)
  expect(long.height).toBeGreaterThan(28)
  expect(long.overflow).toBe(0)
  expect(await first.evaluate((p) => p.scrollWidth - p.clientWidth)).toBe(0)
  expect(await gap(line, first)).toBe(12)
  expect(await gap(first, paragraphs.nth(1))).toBe(11.25)
}

for (const contentSize of [
  { width: 1280, height: 800 },
  { width: 800, height: 520 },
]) {
  test(`shell-chrome 验收 13 · reply-parts 验收 1、2、14: same-message summary and prose follow a language switch at ${contentSize.width}×${contentSize.height}`, async () => {
    const userData = makeUserDataDir('reply-layout')
    seedConfig(userData, { locale: 'en' })
    fake = await startFakeAnthropic({
      replies: [
        {
          steps: [
            { type: 'thinking', thinking: 'Checking.', signature: 'sig-layout' },
            { type: 'text', text: 'Reply 正文 '.repeat(28) + '\n\nSecond paragraph.' },
          ],
          delayMs: 5,
        },
      ],
    })
    const { app, page } = await launchTenon({
      userData,
      env: providerEnv(fake.baseURL),
      contentSize,
    })
    try {
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
      await send(page, 'Layout')
      await expect(page.getByTestId('assistant-text').locator('p')).toHaveCount(2)
      await expect(page.getByTestId('composer-stop')).toHaveCount(0)
      await expect(page.getByTestId('assistant-message')).toHaveCount(1)
      await checkLayout(page, 'en', contentSize.width === 1280)
      await page.getByTestId('account-row').click()
      await page.getByTestId('account-language').focus()
      await page.keyboard.press('ArrowRight')
      await page.getByTestId('account-language-zh-CN').click()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('account-language-zh-CN')).toBeHidden()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('account-providers')).toBeHidden()
      await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
      await checkLayout(page, 'zh-CN', contentSize.width === 1280)
      await page.getByTestId('step-group-line').press('Enter')
      const box = page.getByTestId('step-group-box')
      await expect(box).toBeVisible()
      const composer = (await page.getByTestId('composer').boundingBox())!
      const expanded = (await box.boundingBox())!
      expect(expanded.x - composer.x).toBe(16)
      expect(expanded.width).toBe(composer.width - 32)
      expect(await gap(box, page.getByTestId('assistant-text').locator('p').first())).toBe(8)
    } finally {
      await app.close()
    }
  })
}

test('reply-parts 验收 2: cross-message summary skips empty turns and keeps a receipt above its details', async () => {
  const userData = makeUserDataDir('reply-layout-steps')
  seedConfig(userData, { locale: 'en' })
  tree = makeFolderTree('reply-layout', { 'ws/a.txt': 'alpha', 'ws/b.txt': 'beta' })
  const ws = join(tree.real, 'ws')
  const protectedFile = join(dirname(configPathIn(userData)), 'note.txt')
  writeFileSync(protectedFile, 'fixture')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(readCall('toolu_a', join(ws, 'a.txt'))),
      callsReply(readCall('toolu_b', join(ws, 'b.txt'))),
      textReply('First.'),
      callsReply(readCall('toolu_again', join(ws, 'a.txt'))),
      callsReply(readCall('toolu_note', protectedFile)),
      textReply('Second.'),
    ],
  })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'Read both files')
    const paragraphs = page.getByTestId('assistant-text').locator('p')
    await expect(paragraphs.first()).toHaveText('First.')
    await expect(page.getByTestId('composer-stop')).toHaveCount(0)
    const messages = page.getByTestId('assistant-message')
    await expect(messages).toHaveCount(3)
    await expect(messages.nth(1)).toBeHidden()
    const line = messages.first().getByTestId('step-group-line')
    expect(await gap(line, paragraphs.first())).toBe(12)
    await line.click()
    await expect(page.getByTestId('tool-row')).toHaveCount(2)
    expect(await gap(page.getByTestId('step-group-box'), paragraphs.first())).toBe(8)
    await line.click()
    expect(await gap(line, paragraphs.first())).toBe(12)

    await send(page, 'Read one more')
    await expect(paragraphs.nth(1)).toHaveText('Second.')
    const receipt = page.getByTestId('step-receipts')
    const last = page.getByTestId('step-group-line').last()
    await expect(receipt.getByTestId('blocked-notice')).toBeVisible()
    expect(await gap(last, receipt)).toBe(8)
    expect(await gap(receipt, paragraphs.nth(1))).toBe(8)
    await last.click()
    expect(await gap(last, receipt)).toBe(8)
    expect(await gap(receipt, page.getByTestId('step-group-box'))).toBe(8)
  } finally {
    await app.close()
  }
})

const guide = 'https://example.invalid/' + 'long-address-'.repeat(12)
const plain = 'http://example.invalid/info'
const mail = 'mailto:help@example.invalid'

// Layout and focus on screen 8.3 are observations for the owner, not pass/fail criteria.
async function recordDialog(page: Page, locale: Locale, trigger: Locator) {
  const dialog = page.locator('[data-streamdown="link-safety-modal"]')
  const words = locale === 'en' ? en.markdown : zh.markdown
  const close = dialog.getByTitle(words.close)
  const copy = dialog.getByRole('button', { name: words.copyLink })
  const open = dialog.getByRole('button', { name: words.openLink })
  await expect(dialog).toContainText(words.openExternalLink)
  await expect(dialog).toContainText(words.externalLinkWarning)
  await expect(copy).toBeVisible()
  await expect(open).toBeVisible()
  await expect(close).toBeVisible()
  await attachShot(page, 'reply-link-' + locale)
  const measures = await dialog.evaluate((overlay, address) => {
    const panel = overlay.firstElementChild!
    const box = panel.getBoundingClientRect()
    const url = Array.from(panel.children).find((child) => child.textContent === address)!
    const style = getComputedStyle(url)
    const title = getComputedStyle(panel.querySelector('span')!)
    const warning = getComputedStyle(panel.querySelector('p')!)
    return {
      width: box.width,
      centered: [box.left + box.right - innerWidth, box.top + box.bottom - innerHeight].every(
        (delta) => Math.abs(delta) <= 1,
      ),
      title: [title.fontSize, title.lineHeight, title.fontWeight],
      warning: [warning.fontSize, warning.lineHeight],
      address: {
        type: [style.fontFamily, style.fontSize, style.lineHeight],
        background: style.backgroundColor,
        radius: style.borderRadius,
        padding: style.padding,
        wrapped:
          url.scrollHeight >
          parseFloat(style.lineHeight) +
            parseFloat(style.paddingTop) +
            parseFloat(style.paddingBottom),
        fullyVisible: url.scrollWidth <= url.clientWidth && url.scrollHeight <= url.clientHeight,
      },
      actions: Array.from(
        panel.querySelectorAll('button'),
        (button) => button.title || button.textContent,
      ),
      initialFocusInside: overlay.contains(document.activeElement),
    }
  }, guide)
  const { address, actions } = measures
  const matchesPrototype = {
    centered: measures.centered,
    width: measures.width === 440,
    title: measures.title.join('/') === '16px/28px/500',
    warning: measures.warning.join('/') === '12px/16px',
    addressType:
      address.type[0]?.includes('Source Code Pro') &&
      address.type.slice(1).join('/') === '13px/20px',
    addressBackground:
      address.background ===
      (locale === 'en' ? 'rgba(21, 25, 26, 0.08)' : 'rgba(244, 245, 243, 0.1)'),
    addressRadius: address.radius === '8px',
    addressPadding: address.padding === '8px 12px',
    completeWrapping: address.wrapped && address.fullyVisible,
    copyBeforeOpen: actions.indexOf(words.copyLink) < actions.indexOf(words.openLink),
  }
  // Check Escape from the normal opening state, before the observational Tab probe
  // moves focus to the last control (Streamdown stops keydown inside the panel).
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  const focusReturned = await trigger.evaluate((el) => el === document.activeElement)
  await trigger.click()
  await expect(dialog).toContainText(guide)
  await open.focus()
  await page.keyboard.press('Tab')
  const tabStayedInside = await dialog.evaluate((el) => el.contains(document.activeElement))
  await page.keyboard.press('Escape')
  const escapeAfterTab = (await dialog.count()) === 0
  if (!escapeAfterTab) await close.click()
  await expect(dialog).toHaveCount(0)
  await test.info().attach('reply-link-layout-' + locale, {
    body: JSON.stringify(
      { matchesPrototype, ...measures, tabStayedInside, escapeAfterTab, focusReturned },
      null,
      2,
    ),
    contentType: 'application/json',
  })
}

for (const locale of ['en', 'zh-CN'] as const) {
  test(`reply-parts 验收 7、14: link states and three confirmations without navigation in ${locale}`, async () => {
    const userData = makeUserDataDir('reply-links')
    seedConfig(userData, { locale })
    const image = 'https://example.invalid/blocked.png'
    fake = await startFakeAnthropic({
      replies: [
        textReply(
          `[Guide](${guide}) [Info](${plain}) [Mail](${mail})\n\n` +
            `[Relative](./guide) [Other](tel:1234) ![Image](${image})`,
        ),
      ],
    })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await app.evaluate(({ shell }) => {
        const state = globalThis as { replyExternalUrls?: string[] }
        state.replyExternalUrls = []
        shell.openExternal = async (url) => {
          state.replyExternalUrls!.push(url)
        }
      })
      const before = page.url()
      const requests: string[] = []
      page.on('request', (request) => {
        if (request.url() === image) requests.push(request.url())
      })
      const dark = locale === 'zh-CN'
      await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' })
      await send(page, 'Links')
      const reply = page.getByTestId('assistant-text')
      await expect(reply).toHaveAttribute('data-streaming', 'false')
      await expect(reply.locator('a[href], img')).toHaveCount(0)
      await expect(reply.getByRole('button')).toHaveCount(3)
      const link = reply.getByRole('button', { name: 'Guide' })
      await page.mouse.move(0, 0)
      await expect(link).toHaveCSS('font-family', serif[locale])
      await expect(link).toHaveCSS('text-decoration-line', 'underline')
      await expect(link).toHaveCSS('color', dark ? 'rgb(146, 176, 165)' : 'rgb(28, 77, 62)')
      await expect(link).toHaveCSS('transition-duration', '0s')
      await link.hover()
      await expect(link).toHaveCSS('color', dark ? 'rgb(146, 176, 165)' : 'rgb(22, 60, 48)')
      await expect(link).toHaveCSS('text-decoration-line', 'underline')
      await expect(link).toHaveCSS('text-decoration-thickness', '2px')
      await page.mouse.down()
      await expect(link).toHaveCSS('color', dark ? 'rgb(244, 245, 243)' : 'rgb(21, 25, 26)')
      await expect(link).toHaveCSS('text-decoration-line', 'underline')
      await page.mouse.up()
      const dialog = page.locator('[data-streamdown="link-safety-modal"]')
      await expect(dialog).toContainText(guide)
      await recordDialog(page, locale, link)
      await link.focus()
      await page.keyboard.press('Tab')
      await expect(reply.getByRole('button', { name: 'Info' })).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(dialog).toContainText(plain)
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await reply.getByRole('button', { name: 'Mail' }).click()
      await expect(dialog).toContainText(mail)
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      expect(page.url()).toBe(before)
      expect(requests).toEqual([])
      expect(
        await app.evaluate(
          () => (globalThis as { replyExternalUrls?: string[] }).replyExternalUrls,
        ),
      ).toEqual([])
    } finally {
      await app.close()
    }
  })
}
