import { expect } from '@playwright/test'
import type { Locator } from '@playwright/test'

/** The change control has no visible text. Check its spoken label and the rendered arrow. */
export async function expectChangeArrow(card: Locator, locale: string, expanded: boolean) {
  const toggle = card.getByTestId('approval-change-toggle')
  const labels = locale === 'en' ? ['Show the change', 'Hide the change'] : ['展开改动', '收起改动']
  await expect(toggle).toHaveAccessibleName(labels[Number(expanded)]!)
  await expect(toggle).toHaveAttribute('aria-expanded', String(expanded))
  await expect(toggle).toBeVisible()
  const icon = toggle.locator('svg')
  await expect(icon).toBeVisible()
  await expect(icon).toBeInViewport({ ratio: 1 })
  const button = (await toggle.boundingBox())!
  const arrow = (await icon.boundingBox())!
  const title = (await card.getByTestId('approval-title').boundingBox())!
  expect(arrow.width).toBeGreaterThan(0)
  expect(arrow.height).toBeGreaterThan(0)
  expect(arrow.x).toBeGreaterThanOrEqual(button.x)
  expect(arrow.y).toBeGreaterThanOrEqual(button.y)
  expect(arrow.x + arrow.width).toBeLessThanOrEqual(button.x + button.width)
  expect(arrow.y + arrow.height).toBeLessThanOrEqual(button.y + button.height)
  expect(arrow.x).toBeGreaterThanOrEqual(title.x + title.width)
  expect(Math.abs(arrow.y + arrow.height / 2 - title.y - title.height / 2)).toBeLessThan(2)
}

export async function tokenColor(element: Locator, token: string) {
  return element.evaluate((el, name) => {
    if (!getComputedStyle(el).getPropertyValue(name)) throw new Error('Missing ' + name)
    const sample = document.createElement('span')
    sample.style.color = 'var(' + name + ')'
    el.append(sample)
    const color = getComputedStyle(sample).color
    sample.remove()
    return color
  }, token)
}

/** Check displayed keys, hit targets and actual colors at rest for each scope. */
export async function expectActions(card: Locator, irreversible = false) {
  const allow = card.getByTestId('approval-allow')
  const deny = card.getByTestId('approval-deny')
  await card.page().mouse.move(1, 1)
  await expect(deny.locator('kbd')).toHaveText(irreversible ? ['⏎', 'Esc'] : ['Esc'])
  await expect(allow.locator('kbd')).toHaveText(irreversible ? [] : ['⏎'])
  const left = (await deny.boundingBox())!
  const right = (await allow.boundingBox())!
  expect(left.x + left.width).toBeLessThan(right.x)
  expect(left.y).toBeCloseTo(right.y, 0)
  const keys = card.locator('kbd')
  await expect(keys).toHaveCount(2)
  expect(Math.abs(left.height - 28)).toBeLessThanOrEqual(0.02)
  expect(Math.abs(right.height - 28)).toBeLessThanOrEqual(0.02)
  for (const height of await keys.evaluateAll((elements) =>
    elements.map((el) => el.getBoundingClientRect().height),
  )) {
    expect(Math.abs(height - 18)).toBeLessThanOrEqual(0.02)
  }
  const danger = await tokenColor(card, '--t-text-danger')
  if (irreversible) {
    await expect(allow).toHaveCSS('color', danger)
    await expect(allow).toHaveCSS('border-top-color', danger)
    await expect(allow).toHaveCSS('border-top-width', '1px')
    const tint = await allow.evaluate((el) => {
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.fillStyle = getComputedStyle(el).backgroundColor
      ctx.fillRect(0, 0, 1, 1)
      return Array.from(ctx.getImageData(0, 0, 1, 1).data)
    })
    expect(tint[0]!).toBeGreaterThan(Math.max(tint[1]!, tint[2]!))
    expect(tint[3]!).toBeGreaterThan(0)
    expect(tint[3]!).toBeLessThan(128)
  } else {
    await expect(allow).toHaveCSS('background-color', await tokenColor(card, '--t-fill-accent'))
    await expect(allow).toHaveCSS('color', await tokenColor(card, '--t-text-on-accent'))
  }
  await expect(deny).not.toHaveCSS('color', danger)
  await expect(deny).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(deny).not.toHaveCSS('background-color', await tokenColor(card, '--t-fill-accent'))
}

/** Reveal text using only the outer card scroll. A hidden/clamped preview or sticky overlay fails. */
export async function expectReadable(target: Locator, phrase: string) {
  const metrics = await target.evaluate((element, needle) => {
    const shell = element.closest<HTMLElement>('[data-testid="composer-card"]')!
    const button = shell.querySelector('[data-testid="approval-allow"]')!
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const text = element.textContent ?? ''
    let offset = text.indexOf(needle)
    if (offset < 0) throw new Error('Missing text: ' + needle)
    const range = document.createRange()
    const visible = []
    let remaining = needle.length
    for (let node = walker.nextNode(); node && remaining; node = walker.nextNode()) {
      const length = node.textContent?.length ?? 0
      if (offset >= length) {
        offset -= length
        continue
      }
      const end = Math.min(offset + remaining, length)
      range.setStart(node, offset)
      range.setEnd(node, end)
      const viewport = shell.getBoundingClientRect()
      shell.scrollTop += range.getBoundingClientRect().top - viewport.top - 24
      for (const rect of range.getClientRects()) {
        if (!rect.width) continue
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        visible.push(
          element.contains(hit) &&
            rect.top >= viewport.top &&
            rect.bottom <= button.getBoundingClientRect().top &&
            rect.left >= viewport.left &&
            rect.right <= viewport.right,
        )
      }
      remaining -= end - offset
      offset = 0
    }
    return { visible, remaining, overflow: shell.scrollWidth - shell.clientWidth }
  }, phrase)
  expect(metrics.remaining).toBe(0)
  expect(metrics.visible.length).toBeGreaterThan(0)
  expect(metrics.visible).not.toContain(false)
  expect(metrics.overflow).toBeLessThanOrEqual(1)
}
