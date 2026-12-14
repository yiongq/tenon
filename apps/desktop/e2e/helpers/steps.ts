/**
 * The step groups of a thread in the real shell (stream-progress §步骤组): a group of more than one
 * step (queued calls count), or with any thinking, or waiting on a card, is one line (`step-group-line`) that opens
 * a box of rows; a lone call is its own `tool-row`, opened by its own line. Everything in a row
 * (details, the answered line) shows only once the group and then the row are open.
 */
import type { Locator, Page } from '@playwright/test'
import en from '../../src/i18n/locales/en/common.json' with { type: 'json' }
import zh from '../../src/i18n/locales/zh-CN/common.json' with { type: 'json' }
import { expect, test } from './test.js'

type Scope = Page | Locator

/**
 * Opens every collapsed step group under `scope`. A lone call has no group line (its row opens
 * through `openToolRow`). A group opens with every row closed.
 */
export async function openStepGroups(scope: Scope): Promise<void> {
  // Called where groups are due: wait for the thread to draw one, or nothing would be opened.
  await expect(scope.getByTestId('step-group').first()).toBeVisible()
  const closed = scope.locator('[data-testid="step-group-line"][aria-expanded="false"]')
  // One group at a time: each click changes what `closed` matches.
  // oxlint-disable-next-line no-await-in-loop -- see above
  for (let tries = 0; tries < 50 && (await closed.count()) > 0; tries += 1) {
    // oxlint-disable-next-line no-await-in-loop -- see above
    await closed.first().click()
  }
  await expect(closed).toHaveCount(0)
  await expect(scope.getByTestId('step-group-box')).toHaveCount(
    await scope.getByTestId('step-group-line').count(),
  )
}

/** Opens a `tool-row`'s details if they are closed (one row of a group is open at a time). */
export async function openToolRow(row: Locator): Promise<Locator> {
  const line = row.getByTestId('tool-row-line')
  if ((await line.getAttribute('aria-expanded')) !== 'true') await line.click()
  const details = row.getByTestId('tool-row-details')
  await expect(details).toBeVisible()
  return details
}

/** The call's answered line (「已允许…」「已拒绝…」), which sits in its details: opens the row first. */
export async function answeredLine(row: Locator): Promise<Locator> {
  await openToolRow(row)
  return row.getByTestId('approval-answered')
}

/** A call's row by its key, wherever it is drawn: a lone call's own row, or a row of an open group. */
export function rowOf(scope: Scope, callKey: string): Locator {
  return scope.locator(`[data-testid="tool-row"][data-call-key="${callKey}"]`)
}

/**
 * A picture of the window for review against the prototype (stream-progress 第 3 步「看真画面」):
 * attached to the report, not compared, so it gates nothing.
 */
export async function attachShot(page: Page, name: string): Promise<void> {
  await test.info().attach(name, { body: await page.screenshot(), contentType: 'image/png' })
}

/**
 * The rotating word (stream-progress §状态行「轮换词」): which of a locale's 16 it is is random, so a
 * test reads it off the page and checks it is one of them, never a particular one.
 */
export const THINKING_WORDS = {
  en: Object.values(en.thinkingWord),
  'zh-CN': Object.values(zh.thinkingWord),
} as const

/** Matches exactly one of the locale's rotating words. */
export function thinkingWordPattern(locale: 'en' | 'zh-CN'): RegExp {
  return new RegExp(`^(${THINKING_WORDS[locale].join('|')})$`)
}

/**
 * Moves keyboard focus into the approval card from the message box under it (stream-progress
 * §审批卡的位置与排队: the card sits right above the composer), one Shift+Tab at a time: the way a
 * keyboard user reaches it. Where it lands is the card's own business (02 §最小审批卡).
 */
export async function tabIntoCardFromComposer(page: Page, card: Locator): Promise<void> {
  await page.getByTestId('composer-input').focus()
  for (let step = 0; step < 12; step += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one key at a time, until focus is in the card
    await page.keyboard.press('Shift+Tab')
    // oxlint-disable-next-line no-await-in-loop -- see above
    if (await card.evaluate((element) => element.contains(document.activeElement))) return
  }
  throw new Error('Shift+Tab from the message box never reached the card')
}

/** Focuses `start`, before the card in the page, and Tabs forward until the focus is in the card. */
export async function tabIntoCardFromBefore(start: Locator, card: Locator): Promise<void> {
  await start.focus()
  for (let step = 0; step < 30; step += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one key at a time, until focus is in the card
    await start.page().keyboard.press('Tab')
    // oxlint-disable-next-line no-await-in-loop -- see above
    if (await card.evaluate((element) => element.contains(document.activeElement))) return
  }
  throw new Error('Tab from before the card never reached it')
}
