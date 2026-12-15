import type { Locator, Page } from '@playwright/test'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import type { Locale } from './helpers/launch.js'
import { expect, test } from './helpers/test.js'
import { providerEnv, send, textReply } from './helpers/tools.js'

const code = (label: string) => '`' + label + '`'
const face = (button: Locator) => button.locator('[data-slot="reply-file-face"]')
const file = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true, includeHidden: true })

async function inOrder<T>(values: Iterable<T>, check: (value: T) => Promise<void>) {
  // oxlint-disable-next-line no-await-in-loop -- each action owns the same pointer, focus and menu
  for (const value of values) await check(value)
}

async function withReply(
  markdown: string,
  body: (page: Page, writes: () => Promise<string[]>) => Promise<void>,
  locale: Locale = 'en',
  width = 1280,
) {
  const fake = await startFakeAnthropic({ replies: [textReply(markdown)] })
  try {
    const userData = makeUserDataDir('reply-file')
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({
      userData,
      env: providerEnv(fake.baseURL),
      contentSize: { width, height: width === 800 ? 520 : 800 },
    })
    try {
      await page.emulateMedia({
        reducedMotion: 'reduce',
        colorScheme: width === 800 ? 'dark' : 'light',
      })
      const writes = await page.evaluateHandle(() => {
        const copied: string[] = []
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: async (text: string) => {
              if (document.body.hasAttribute('data-fail-copy'))
                throw new Error('clipboard unavailable')
              copied.push(text)
            },
          },
        })
        return copied
      })
      await send(page, 'list files')
      await expect(page.getByTestId('assistant-text')).toHaveAttribute('data-streaming', 'false')
      await page.evaluate(async () => {
        await document.fonts.ready
      })
      await body(page, () => writes.jsonValue())
    } finally {
      await app.close()
    }
  } finally {
    await fake.close()
  }
}

// Electron traces don't always include DOM snapshots. Capture the stack at the first
// missed pixel in the same evaluation as the grid, before a transient popup can move.
function probeFile(node: Element, point: { x: number; y: number } | null) {
  function describe(el: Element) {
    const { x, y, width, height } = el.getBoundingClientRect()
    const { clipPath, pointerEvents } = getComputedStyle(el)
    return {
      tag: el.tagName,
      slot: el.getAttribute('data-slot'),
      target: node.contains(el),
      file: el.closest('[data-reply-file]')?.getAttribute('aria-label')?.slice(0, 16),
      x,
      y,
      width,
      height,
      clipPath,
      pointerEvents,
    }
  }
  const r = node.getBoundingClientRect()
  let hits = 0
  let sample = point
  if (!point) {
    const left = r.left + r.width / 2 - 12
    const top = r.top + r.height / 2 - 12
    for (let row = 0; row < 24; row++) {
      for (let column = 0; column < 24; column++) {
        const x = left + column + 0.5
        const y = top + row + 0.5
        if (node.contains(document.elementFromPoint(x, y))) hits++
        else sample ??= { x, y }
      }
    }
  }
  const details = sample && {
    sample,
    button: describe(node),
    face: describe(node.querySelector('[data-slot="reply-file-face"]')!),
    stack: document.elementsFromPoint(sample.x, sample.y).slice(0, 6).map(describe),
  }
  return { width: r.width, height: r.height, hits, details }
}

async function checkHits(button: Locator) {
  await button.scrollIntoViewIfNeeded()
  const result = await button.evaluate(probeFile, null)
  expect(result.width).toBeGreaterThanOrEqual(24)
  expect(result.height).toBe(24)
  expect(result.hits, JSON.stringify(result.details)).toBe(576)
  await expect(face(button)).toHaveCSS('height', '20px')
}

async function copyFromMenu(page: Page, locale: Locale = 'en') {
  const menu = page.getByRole('menu')
  await expect(menu).toHaveCount(1)
  await expect(menu).toHaveCSS('width', '200px')
  await expect(menu).toHaveCSS('animation-name', 'none')
  const item = menu.getByRole('menuitem')
  await expect(item).toHaveCount(1)
  await expect(item).toHaveText(locale === 'en' ? 'Copy path' : '复制路径')
  await expect(item).toHaveCSS('height', '28px')
  expect(
    await item.evaluate(
      (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    ),
  ).toBe(true)
  await item.click()
  await expect(menu).toHaveCount(0)
}

test('reply-parts 验收 8 · 只增强正文中独立的行内路径，菜单定位、取消和写入结果', async () => {
  const label = './src/store/index.ts:14'
  const plain = 'src/store/cart.ts'
  const markdown = [
    'Files',
    code(label) + ' and ' + code(plain),
    'raw/a.ts ' +
      code('src/../a.ts') +
      ' ' +
      code('a + b') +
      ' ' +
      code('a/' + 'z'.repeat(1020) + '.js'),
    '[`linked/file.ts`](https://example.com)',
    '```\nfenced/file.ts\n```',
  ].join('\n\n')
  await withReply(markdown, async (page, writes) => {
    const text = page.getByTestId('assistant-text')
    await expect(text.locator('[data-reply-file]')).toHaveCount(2)
    await expect(text).toContainText('src/../a.ts')
    await expect(text).toContainText('a + b')
    await expect(text).toContainText('fenced/file.ts')
    await expect(text.locator('[data-streamdown="link"]')).toHaveText('linked/file.ts')
    const button = file(page, label)
    await expect(button).toHaveText(label)
    await expect(file(page, plain)).toHaveText(plain)
    const chip = face(button)
    await expect(chip.locator('svg')).toHaveCSS('width', '12px')
    await expect(chip).toHaveCSS('gap', '4px')
    await expect(chip).toHaveCSS('padding-left', '6px')
    await expect(chip).toHaveCSS('padding-right', '6px')
    await expect(chip).toHaveCSS('font-size', '13px')
    await expect(chip).toHaveCSS('line-height', '20px')
    await expect(chip).toHaveCSS('border-radius', '4px')
    expect(
      await chip.evaluate((el) => {
        const style = getComputedStyle(el)
        const sample = document.createElement('span')
        sample.style.backgroundColor = 'var(--t-alpha-2)'
        el.append(sample)
        const matches = style.backgroundColor === getComputedStyle(sample).backgroundColor
        sample.remove()
        return matches
      }),
    ).toBe(true)
    await button.click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    const f = (await chip.boundingBox())!
    const m = (await menu.boundingBox())!
    expect(Math.abs(m.x - f.x)).toBeLessThan(1)
    expect(Math.abs(m.y - f.y - f.height - 4)).toBeLessThan(1)
    await page.keyboard.press('Escape')
    await expect(button).toBeFocused()
    expect(await writes()).toEqual([])
    await button.press('Enter')
    await expect(menu.getByRole('menuitem')).toHaveCount(1)
    await expect(menu.getByRole('menuitem')).toHaveAccessibleName('Copy path')
    await page.keyboard.press('ArrowDown')
    await expect(menu.getByRole('menuitem')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(menu).toHaveCount(0)
    await expect(page.getByRole('tooltip')).toHaveText('Copied')
    expect(await writes()).toEqual([label])
    await page.evaluate(() => document.body.setAttribute('data-fail-copy', ''))
    await button.click()
    await copyFromMenu(page)
    await expect(page.getByRole('tooltip').getByRole('alert')).toHaveText(
      'Couldn’t copy. Try again.',
    )
    expect(await writes()).toEqual([label])
  })
})

test('reply-parts 验收 8 · 四边外 1–4px 可点，5px 不开，邻字、拖选和链接让位', async () => {
  const label = 'src/only.ts'
  const nearby = 'a/b.ts'
  const markdown = [
    'Above',
    code(label),
    'Below',
    '邻字' + code(nearby) + '[link](https://example.com)',
  ].join('\n\n')
  await withReply(markdown, async (page, writes) => {
    const button = file(page, label)
    const menu = page.getByRole('menu')
    const { x, y, width, height } = (await face(button).boundingBox())!
    await inOrder([1, 2, 3, 4, 5], async (d) => {
      await inOrder(
        [
          [x - d, y + height / 2],
          [x + width + d, y + height / 2],
          [x + width / 2, y - d],
          [x + width / 2, y + height + d],
        ] as const,
        async ([cx, cy]) => {
          await page.mouse.click(cx, cy)
          if (d < 5) {
            await expect(menu).toBeVisible()
            await expect(button).toHaveAttribute('aria-expanded', 'true')
            await page.keyboard.press('Escape')
          }
          await expect(menu).toHaveCount(0)
        },
      )
    })
    const r = (await file(page, nearby).boundingBox())!
    const mid = r.y + r.height / 2
    await page.mouse.click(r.x - 2, mid)
    await expect(menu).toHaveCount(0)
    await page.mouse.move(r.x - 20, mid)
    await page.mouse.down()
    await page.mouse.move(r.x + 12, mid, { steps: 6 })
    await page.mouse.up()
    await expect(menu).toHaveCount(0)
    expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('字')
    await page.mouse.click(r.x + r.width + 2, mid)
    await expect(page.locator('[data-streamdown="link-safety-modal"]')).toBeVisible()
    await expect(menu).toHaveCount(0)
    await page.keyboard.press('Escape')
    expect(await writes()).toEqual([])
  })
})

const paths = ['a', 'b', 'c'].map((c) => './src/' + c.repeat(200) + '.ts:14')
const middle = paths[1]!
const first = 'a/1.ts'
const second = 'b/2.ts'

async function checkLines(page: Page, locale: Locale) {
  const paragraph = page.getByTestId('assistant-text').locator('p').first()
  const line = locale === 'en' ? 21 : 24
  await expect(paragraph).toHaveCSS('line-height', line + 'px')
  const rect = (await paragraph.boundingBox())!
  expect(rect.height).toBe(line * 2 + 24 * 3)
  await inOrder(paths.entries(), async ([i, label]) => {
    const button = file(page, label)
    const box = (await button.boundingBox())!
    expect(box.y - rect.y).toBe(line + i * 24)
    expect(box.x).toBe(rect.x)
    expect(box.width).toBe(rect.width)
    await checkHits(button)
  })
  const adjacent = page.getByTestId('assistant-text').locator('p').nth(1)
  expect((await adjacent.boundingBox())!.height).toBe(24)
  await inOrder([first, second], async (short) => {
    const button = file(page, short)
    await expect(button).toHaveText(short)
    await checkHits(button)
  })
}

async function checkMarginSharing(page: Page, writes: () => Promise<string[]>, locale: Locale) {
  const expected: string[] = []
  const mid = (await file(page, middle).boundingBox())!
  await inOrder([mid.y + 0.5, mid.y + mid.height - 0.5], async (y) => {
    await page.mouse.click(mid.x + mid.width / 2, y)
    await expect(file(page, middle)).toHaveAttribute('aria-expanded', 'true')
    await copyFromMenu(page, locale)
    expected.push(middle)
    expect(await writes()).toEqual(expected)
  })
  const a = (await file(page, first).boundingBox())!
  const b = (await file(page, second).boundingBox())!
  expect(a.y).toBe(b.y)
  const gap = b.x - a.x - a.width
  expect(gap).toBeGreaterThan(0)
  expect(gap).toBeLessThan(8)
  await inOrder(
    [
      [first, a.x + a.width + 1],
      [second, b.x - 1],
    ] as const,
    async ([name, x]) => {
      const button = file(page, name)
      const y = a.y + a.height / 2
      const { details } = await button.evaluate(probeFile, { x, y })
      await page.mouse.click(x, y)
      await expect(button, JSON.stringify(details)).toHaveAttribute('aria-expanded', 'true')
      await copyFromMenu(page, locale)
      expected.push(name)
      expect(await writes()).toEqual(expected)
    },
  )
}

async function checkFullText(page: Page, label: string) {
  const button = file(page, label)
  await expect(button).toHaveAccessibleName(label)
  await expect(button).toHaveCSS('transition-duration', '0s')
  await expect(button).toHaveText(/^\.\/.*….*\.ts:14$/)
  await expect(button).toHaveCSS('height', '24px')
  const tooltip = page.getByRole('tooltip').filter({ hasText: label })
  await button.hover()
  await expect(tooltip).toHaveText(label)
  await expect(tooltip).toHaveCSS('animation-name', 'none')
  expect(
    await tooltip.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const path = el.firstElementChild!
      return (
        r.left >= 0 &&
        r.right <= window.innerWidth &&
        r.top >= 0 &&
        r.bottom <= window.innerHeight &&
        path.scrollWidth <= path.clientWidth &&
        path.getBoundingClientRect().height > 16
      )
    }),
  ).toBe(true)
  await page.mouse.move(1, 1)
  await expect(tooltip).toHaveCount(0)
  await button.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(button).toBeFocused()
  await expect(tooltip).toHaveText(label)
}

for (const locale of ['en', 'zh-CN'] as const) {
  for (const width of [1280, 800]) {
    test(`reply-parts 验收 8、14 · 连续三行与相邻路径逐块 576 点、换行和完整原文 ${locale} ${width}`, async () => {
      const prefix = './目录/'
      const suffix = '.ts:14'
      const boundary = prefix + '文'.repeat(1024 - prefix.length - suffix.length) + suffix
      const short = 'src/store/product/checkout/shopping-cart.ts:42'
      const markdown = [
        ['Before', ...paths.map(code), 'After'].join('  \n'),
        code(first) + ' ' + code(second),
        code(boundary),
        'W'.repeat(24) + ' ' + code(short),
      ].join('\n\n')
      await withReply(
        markdown,
        async (page, writes) => {
          await checkLines(page, locale)
          await checkMarginSharing(page, writes, locale)
          const text = page.getByTestId('assistant-text')
          const wrapped = file(page, short)
          await expect(wrapped).toHaveText(short)
          const last = (await text.locator('p').last().boundingBox())!
          const box = (await wrapped.boundingBox())!
          expect(box.y).toBeGreaterThan(last.y)
          expect(box.x).toBe(last.x)
          expect(box.width).toBeLessThan(last.width)
          await checkHits(wrapped)
          expect(
            await text.evaluate((el) =>
              [el, ...el.querySelectorAll('p')].every(
                (node) => node.scrollWidth <= node.clientWidth,
              ),
            ),
          ).toBe(true)
          await inOrder([paths[0]!, boundary], async (label) => {
            await checkFullText(page, label)
            await page.keyboard.press('Enter')
            await copyFromMenu(page, locale)
            expect((await writes()).at(-1)).toBe(label)
            await expect(
              page.getByRole('tooltip').filter({ hasText: locale === 'en' ? 'Copied' : '已复制' }),
            ).toBeVisible()
          })
        },
        locale,
        width,
      )
    })
  }
}

test('reply-parts 验收 8、14 复现：首行文件上边缘外 1–4px 可点，5px 不开', async () => {
  const label = 'src/first.ts'
  await withReply(code(label), async (page, writes) => {
    const button = file(page, label)
    const menu = page.getByRole('menu')
    await expect(page.getByTestId('assistant-actions')).toBeVisible()
    await inOrder([1, 2, 3, 4, 5], async (distance) => {
      const rect = (await face(button).boundingBox())!
      await page.mouse.click(rect.x + rect.width / 2, rect.y - distance)
      if (distance <= 4) {
        await expect(menu).toBeVisible()
        await expect(button).toHaveAttribute('aria-expanded', 'true')
        await page.keyboard.press('Escape')
      }
      await expect(menu).toHaveCount(0)
    })
    expect(await writes()).toEqual([])
  })
})
