import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../src/i18n/create-instance.js'
import { THINKING_CLAMP, USER_MESSAGE_CLAMP, needsClamp } from '../src/renderer/src/lib/clamp.js'

// Load TSX through Vite, outside the Node-only typecheck project, as in renderer-streamdown-text.
const componentPath = '../src/renderer/src/components/ui/clamp-box.tsx'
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

describe('ClampBox before anything is measured', () => {
  it('shows the body whole, with no toggle and no clip, in both languages', async () => {
    const { ClampBox } = await import(componentPath)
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
