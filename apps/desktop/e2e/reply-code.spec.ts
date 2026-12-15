import type { Locator, Page } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { expect, test } from './helpers/test.js'
import { providerEnv, send, textReply } from './helpers/tools.js'

let fake: FakeAnthropic | undefined
test.afterEach(async () => {
  await fake?.close()
  fake = undefined
})

const source =
  "export function pick(size: number): string {\n  if (size < 10) return 'first'  \n}\n"
const fenced = '```TS\n' + source + '```'
const block = '[data-streamdown="code-block"]'
const actions = '[data-streamdown="code-block-actions"]'
const body = '[data-streamdown="code-block-body"]'

async function measure(frame: Locator): Promise<void> {
  const layout = await frame.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const header = el.querySelector('header')!
    const label = header.querySelector('span')!
    const [view, copy] = [...header.querySelectorAll('button')].map((b) =>
      b.getBoundingClientRect(),
    )
    const box = header.getBoundingClientRect()
    const text = label.getBoundingClientRect()
    const scroller = el.querySelector('[data-streamdown="code-block-body"]')!
    const code = el.querySelector('pre')!
    const font = getComputedStyle(code)
    const padding = getComputedStyle(scroller)
    const composer = document.querySelector('[data-testid="composer"]')!.getBoundingClientRect()
    const probe = document.createElement('div')
    el.append(probe)
    probe.style.border = '0.5px solid var(--t-border-subtle)'
    probe.style.backgroundColor = 'var(--t-surface-1)'
    probe.style.color = 'var(--t-text-muted)'
    const expected = getComputedStyle(probe)
    const matches = {
      border: style.border === expected.border,
      fill: style.backgroundColor === expected.backgroundColor,
      label: getComputedStyle(label).color === expected.color,
    }
    probe.remove()
    return {
      matches,
      radius: style.borderRadius,
      fromComposer: rect.left - composer.left,
      width: rect.width,
      baseline: composer.width,
      padding: [padding.paddingLeft, padding.paddingRight, padding.paddingBottom],
      header: box.height,
      label: [getComputedStyle(label).fontSize, getComputedStyle(label).lineHeight],
      left: text.left - box.left,
      right: box.right - copy!.right,
      gap: copy!.left - view!.right,
      centered: [text, view!, copy!].every((r) => r.top + r.height / 2 === box.top + 16),
      inset: code.getBoundingClientRect().top - box.top,
      belowHeader: code.getBoundingClientRect().top - box.bottom,
      font: [font.fontSize, font.lineHeight, font.whiteSpace],
      single: [...el.querySelectorAll('*')].every(
        (child) => getComputedStyle(child).borderTopWidth === '0px',
      ),
      scrollY: scroller.scrollHeight - scroller.clientHeight,
    }
  })
  expect(layout).toMatchObject({
    matches: { border: true, fill: true, label: true },
    radius: '12px',
    fromComposer: 16,
    width: Math.min(layout.baseline - 32, 736),
    padding: ['16px', '16px', '16px'],
    header: 32,
    label: ['12px', '16px'],
    left: 16,
    right: 4,
    gap: 2,
    centered: true,
    inset: 40,
    belowHeader: 8,
    font: ['14px', '23px', 'pre'],
    single: true,
    scrollY: 0,
  })
  if (layout.baseline === 768) expect(layout.width).toBe(736)
}

async function checkPalette(frame: Locator): Promise<void> {
  const code = frame.locator('code')
  await expect(code.locator('span').first()).toHaveText('export')
  expect(await code.textContent()).toBe(source)
  const colors = await code.evaluate((el) => {
    const swatch = document.createElement('span')
    const parts = [...el.querySelectorAll('span')]
    el.append(swatch)
    const role = (node: Element) => {
      for (const value of ['primary', 'success', 'accent', 'warning']) {
        swatch.style.color = `var(--t-text-${value})`
        if (getComputedStyle(node).color === getComputedStyle(swatch).color) return value
      }
      return null
    }
    const result = [role(el), ...parts.map((part) => [part.textContent, role(part)])]
    swatch.remove()
    return result
  })
  expect(colors).toEqual([
    'primary',
    ['export', 'success'],
    ['function', 'success'],
    ['number', 'success'],
    ['string', 'success'],
    ['if', 'success'],
    ['10', 'accent'],
    ['return', 'success'],
    ["'first'", 'warning'],
  ])
}

// Electron loads the built renderer via file://, which Resource Timing doesn't list.
// Enabling Debugger reports already parsed modules, including imports made before this probe.
async function highlightResources(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const scripts = new Set<string>()
    cdp.on('Debugger.scriptParsed', ({ url }) => scripts.add(url))
    await cdp.send('Debugger.enable')
    const entry = await page
      .locator('script[type="module"][src]')
      .first()
      .evaluate((el) => el.getAttribute('src')!)
    expect(scripts.has(new URL(entry, page.url()).href)).toBe(true)
    return [...scripts].filter((name) =>
      /\/(reply-highlight\.worker|typescript|javascript|shellscript|json|python)-[^/]+\.js$/.test(
        name,
      ),
    )
  } finally {
    await cdp.detach()
  }
}

async function expectTypeScriptOnly(page: Page) {
  const loaded = await highlightResources(page)
  expect(loaded).toContainEqual(expect.stringMatching(/reply-highlight\.worker-/))
  expect(loaded).toContainEqual(expect.stringMatching(/typescript-/))
  expect(loaded).not.toContainEqual(
    expect.stringMatching(/\/(javascript|shellscript|python|json)-/),
  )
}

test('reply-parts 验收 5、6 复现：引用列表里的流式围栏闭合后才加载着色器', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'text', text: '> - ```ts\n>   const n = 1' },
          { type: 'wait', until: hold.promise },
          { type: 'text', text: '\n>   ```' },
        ],
      },
    ],
  })
  const { app, page } = await launchTenon({
    userData: makeUserDataDir('reply-code-nested'),
    env: providerEnv(fake.baseURL),
  })
  try {
    await send(page, 'Show a nested block')
    const frame = page.getByTestId('assistant-text').locator(block)
    await expect(frame).toHaveAttribute('data-incomplete', 'true')
    await expect(frame.locator('code')).toHaveText('const n = 1')
    expect(await highlightResources(page)).toEqual([])
    hold.resolve()
    await expect(frame).not.toHaveAttribute('data-incomplete', 'true')
    await expect(frame.locator('code span').first()).toBeVisible()
    await expectTypeScriptOnly(page)
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('reply-parts 验收 3、5: one frame, two themes, lazy colours and unchanged whitespace', async () => {
  const long = 'a'.repeat(250) + '\n' + 'next\n'.repeat(45)
  fake = await startFakeAnthropic({ replies: [textReply(fenced + '\n\n```\n' + long + '```')] })
  const userData = makeUserDataDir('reply-code-theme')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    expect(await highlightResources(page)).toEqual([])
    await send(page, 'Show examples')
    const frames = page.getByTestId('assistant-text').locator(block)
    await expect(frames).toHaveCount(2)
    await expect(frames.first().locator('header > span')).toHaveText('TS')
    await expect(frames.last().locator('header > span')).toHaveText('')
    const scroller = frames.last().locator(body)
    expect(await scroller.textContent()).toBe(long)
    expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
    await expect(scroller).toHaveCSS('overflow-x', 'auto')
    async function checkTheme(theme: 'light' | 'dark') {
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value
      }, theme)
      await measure(frames.first())
      await measure(frames.last())
      await checkPalette(frames.first())
    }
    await checkTheme('light')
    const workerStarts: string[] = []
    page.on('worker', (worker) => workerStarts.push(worker.url()))
    await checkTheme('dark')
    expect(workerStarts).toEqual([])
    await expectTypeScriptOnly(page)
  } finally {
    await app.close()
  }
})

const labels = {
  en: {
    view: 'View code',
    hint: 'Not available yet',
    copy: 'Copy code',
    done: 'Copied',
    failed: 'Couldn’t copy. Try again.',
  },
  'zh-CN': {
    view: '查看代码',
    hint: '暂未开放',
    copy: '复制代码',
    done: '已复制',
    failed: '没能复制，请再试。',
  },
}

async function checkTools(page: Page, frame: Locator, names: typeof labels.en): Promise<void> {
  const tools = frame.locator(actions)
  const view = frame.getByRole('button', { name: names.view })
  const copy = frame.getByRole('button', { name: names.copy })
  await page.mouse.move(1, 1)
  await expect(tools).toHaveCSS('opacity', '0')
  const before = await frame.boundingBox()
  await frame.locator('pre').hover()
  await expect(tools).toHaveCSS('opacity', '1')
  await expect(tools.locator('button')).toHaveCount(2)
  await Promise.all(
    [view, copy].map(async (button) => {
      await expect(button).toHaveCSS('width', '24px')
      await expect(button).toHaveCSS('height', '24px')
      await expect(button.locator('svg')).toHaveCSS('width', '14px')
      await expect(button).toHaveCSS('transition-duration', '0s')
    }),
  )
  await expect(view).toHaveAttribute('aria-disabled', 'true')
  await view.evaluate((el: HTMLButtonElement) => el.click())
  await page.mouse.move(1, 1)
  await expect(tools).toHaveCSS('opacity', '0')
  await copy.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(view).toBeFocused()
  await expect(tools).toHaveCSS('opacity', '1')
  const hint = page.getByRole('tooltip').filter({ hasText: names.hint })
  await expect(hint).toBeVisible()
  expect(
    await hint.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return (
        el.scrollWidth <= el.clientWidth &&
        getComputedStyle(el).whiteSpace === 'nowrap' &&
        rect.left >= 0 &&
        rect.right <= innerWidth
      )
    }),
  ).toBe(true)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(copy).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(tools).toHaveCSS('opacity', '0')
  expect((await frame.boundingBox())?.height).toBe(before?.height)
}

for (const locale of ['zh-CN', 'en'] as const) {
  for (const contentSize of [
    { width: 1280, height: 800 },
    { width: 800, height: 520 },
  ]) {
    test(`reply-parts 验收 4、14: focus, placeholder and block-only copy (${locale}, ${contentSize.width})`, async () => {
      const hold = deferred()
      fake = await startFakeAnthropic({
        replies: [
          {
            steps: [
              { type: 'text', text: 'Start\n\n' + fenced + '\n\nEnd' },
              { type: 'wait', until: hold.promise },
            ],
          },
        ],
      })
      const userData = makeUserDataDir('reply-code-tools')
      seedConfig(userData, { locale })
      const { app, page } = await launchTenon({
        userData,
        env: providerEnv(fake.baseURL),
        contentSize,
      })
      try {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.evaluate(() => {
          const writes: string[] = []
          Object.defineProperty(navigator, 'clipboard', {
            value: {
              writeText(text: string) {
                if (writes.length) return Promise.reject(new Error('denied'))
                writes.push(text)
                return Promise.resolve()
              },
              readText: () => Promise.resolve(writes.join('')),
            },
          })
        })
        const read = () => page.evaluate(() => navigator.clipboard.readText())
        await send(page, 'Show one block')
        const frame = page.locator(block)
        const names = labels[locale]
        const copy = frame.getByRole('button', { name: names.copy })
        await expect(copy).toBeDisabled()
        hold.resolve()
        await expect(copy).toBeEnabled()
        await checkTools(page, frame, names)
        expect(await read()).toBe('')
        const icon = copy.locator('path')
        const original = await icon.getAttribute('d')
        const status = frame.locator('output')
        await page.clock.install({ time: new Date('2026-12-15T00:00:00Z') })
        await page.clock.pauseAt(new Date('2026-12-15T00:01:00Z'))
        await copy.press('Enter')
        await expect(status).toHaveText(names.done)
        expect(await read()).toBe(source)
        await page.clock.fastForward(1399)
        await expect(icon).not.toHaveAttribute('d', original!)
        await page.clock.fastForward(1)
        await expect(icon).toHaveAttribute('d', original!)
        await expect(status).toHaveText('')
        await copy.press('Enter')
        await expect(status).toHaveText(names.failed)
        await expect(icon).toHaveAttribute('d', original!)
        expect(await read()).toBe(source)
      } finally {
        hold.resolve()
        await app.close()
      }
    })
  }
}
