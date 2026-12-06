import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../src/i18n/create-instance.js'
// A literal specifier, so that `vitest related` reaches this file; the test project sets no `--jsx`,
// so the type check does not resolve a .tsx module (as in session-basics-error-views.test.ts).
// @ts-expect-error TS6142: the module is only rendered, never type-checked from here
import { ClampBox } from '../src/renderer/src/components/ui/clamp-box.tsx'
import {
  THINKING_CLAMP,
  USER_MESSAGE_CLAMP,
  focusOpensClamp,
  needsClamp,
} from '../src/renderer/src/lib/clamp.js'
import type { ClampRule } from '../src/renderer/src/lib/clamp.js'

const errors: string[] = []

describe('needsClamp', () => {
  it('a long message stops only when it is taller than 300px, and then shows 200px', () => {
    expect(USER_MESSAGE_CLAMP).toEqual({ threshold: 300, height: 200 })
    expect(needsClamp(0, USER_MESSAGE_CLAMP)).toBe(false)
    expect(needsClamp(300, USER_MESSAGE_CLAMP)).toBe(false)
    expect(needsClamp(301, USER_MESSAGE_CLAMP)).toBe(true)
  })

  it('a thinking text is left whole until hiding it saves more than a few lines', () => {
    expect(THINKING_CLAMP.height).toBe(200)
    expect(THINKING_CLAMP.threshold).toBeGreaterThan(THINKING_CLAMP.height)
    expect(needsClamp(THINKING_CLAMP.threshold, THINKING_CLAMP)).toBe(false)
    expect(needsClamp(THINKING_CLAMP.threshold + 1, THINKING_CLAMP)).toBe(true)
  })
})

// The body's content starts at y = 100 on the screen; a user message shows 200px of it.
const at = (elementBottom: number, focusVisible = true): boolean =>
  focusOpensClamp({ focusVisible, elementBottom, contentTop: 100 }, USER_MESSAGE_CLAMP)
const opensWith = (rule: ClampRule): boolean =>
  focusOpensClamp({ focusVisible: true, elementBottom: 250, contentTop: 100 }, rule)

describe('focusOpensClamp', () => {
  it('keyboard focus below the part that is shown opens it, and so does focus that is half below', () => {
    expect(at(100 + 200 + 1)).toBe(true)
    expect(at(100 + 500)).toBe(true)
  })

  it('focus inside the part that is shown leaves it, even from the keyboard', () => {
    expect(at(100 + 20)).toBe(false)
    // Ends exactly where the shown part ends: nothing of it is out of sight.
    expect(at(100 + 200)).toBe(false)
  })

  it('a click on a control below the shown part (focus that is not focus-visible) does not open it', () => {
    expect(at(100 + 500, false)).toBe(false)
    expect(at(100 + 20, false)).toBe(false)
  })

  it('measures from the content, so a box the browser scrolled to the control still opens', () => {
    // Scrolled by 400: the content now starts at y = -300 and the control is on screen near the top.
    const scrolled = { focusVisible: true, elementBottom: 120, contentTop: -300 }
    expect(focusOpensClamp(scrolled, USER_MESSAGE_CLAMP)).toBe(true)
  })

  it('uses the height of the rule it is given', () => {
    expect(opensWith({ threshold: 300, height: 200 })).toBe(false)
    expect(opensWith({ threshold: 200, height: 100 })).toBe(true)
  })
})

describe('ClampBox before anything is measured', () => {
  it('shows the body whole, with no toggle and no clip, in both languages', async () => {
    const zh = await createI18n('zh-CN', (message) => errors.push(message))
    const en = await createI18n('en', (message) => errors.push(message))
    for (const i18n of [zh, en]) {
      const html = renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n },
          createElement(
            ClampBox,
            { rule: USER_MESSAGE_CLAMP, testId: 'body' },
            createElement('p', null, 'hello'),
          ),
        ),
      )
      expect(html).toContain('hello')
      expect(html).toContain('data-testid="body"')
      expect(html).toContain('data-clipped="false"')
      expect(html).not.toContain('more-toggle')
      expect(html).not.toContain('max-height')
    }
    expect(errors).toEqual([])
  })
})

describe('the toggle words', () => {
  it('exist in both languages for the two states', async () => {
    const zh = await createI18n('zh-CN', (message) => errors.push(message))
    const en = await createI18n('en', (message) => errors.push(message))
    expect([zh.t('clamp.showMore'), zh.t('clamp.showLess')]).toEqual(['显示更多', '收起'])
    expect([en.t('clamp.showMore'), en.t('clamp.showLess')]).toEqual(['Show more', 'Show less'])
  })
})
