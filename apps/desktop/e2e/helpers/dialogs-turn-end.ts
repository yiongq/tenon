import type { Locator } from '@playwright/test'
import { expect } from './test.js'

/** Resolve the token in the active theme, in the browser's computed colour format. */
export async function tokenColor(el: Locator, name: string) {
  return el.evaluate((node, token) => {
    const probe = document.createElement('span')
    probe.style.color = `var(--t-${token})`
    node.ownerDocument.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  }, name)
}

export async function checkEndCard(card: Locator, border: string, primary: boolean) {
  await expect(card).toHaveCSS('border-radius', '12px')
  await expect(card).toHaveCSS('padding', '12px')
  await expect(card).toHaveCSS('gap', '8px')
  await expect(card).toHaveCSS('background-color', await tokenColor(card, 'surface-1'))
  await expect(card).toHaveCSS('border-color', await tokenColor(card, border))
  const reason = card.getByTestId(/^(failure-what|message-error-text)$/)
  await expect(reason).toHaveCSS('font-size', '14px')
  await expect(reason).toHaveCSS('line-height', '20px')
  await expect(reason).toHaveCSS('color', await tokenColor(card, 'text-primary'))
  const button = card.getByRole('button')
  await expect(button).toHaveCount(1)
  await expect(button).toHaveCSS('height', '28px')
  if (primary)
    await expect(button).toHaveCSS('background-color', await tokenColor(card, 'fill-accent'))
  else await expect(button).toHaveCSS('border-color', await tokenColor(card, 'border-default'))
  const bounds = (await card.boundingBox())!
  const action = (await button.boundingBox())!
  expect(bounds.width).toBeLessThanOrEqual(768)
  expect(bounds.x + bounds.width - action.x - action.width).toBeCloseTo(13)
  expect(bounds.y + bounds.height - action.y - action.height).toBeCloseTo(13)
}
