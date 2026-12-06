/**
 * What a conversation with no message shows (components/thread/EmptyThread.tsx): a greeting for the
 * part of the day and three starters, in both languages, from the clock the component is given. While
 * the last conversation is still being restored it says only the one muted line it always said.
 * Clicking a starter fills the message box and moves the keyboard there, which needs a window and is
 * in e2e/empty-thread.spec.ts.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import type { Locale } from '../src/i18n/resources.js'
// A literal specifier, so that `vitest related` reaches this file; the test project sets no `--jsx`,
// so the type check does not resolve a .tsx module (as in session-basics-error-views.test.ts).
// @ts-expect-error TS6142: the module is only rendered, never type-checked from here
import { EmptyThread } from '../src/renderer/src/components/thread/EmptyThread.tsx'

const scene = vi.hoisted(() => ({ canSend: true, now: 0 }))

vi.mock('@assistant-ui/react', () => ({ useAui: () => ({}) }))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionSnapshot: () => ({ canSend: scene.canSend }),
}))
vi.mock('../src/renderer/src/runtime/clock', () => ({ useCoarseNow: () => scene.now }))

const at = (hour: number): number => new Date(2026, 11, 6, hour, 0).getTime()

async function html(locale: Locale): Promise<string> {
  const i18n = await createI18n(locale, (message) => {
    throw new Error(message)
  })
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(EmptyThread)))
}

const text = (markup: string, testId: string): string[] =>
  [...markup.matchAll(new RegExp(`data-testid="${testId}"[^>]*>([^<]*)<`, 'g'))].map(
    (match) => match[1] ?? '',
  )

describe('EmptyThread', () => {
  beforeEach(() => {
    scene.canSend = true
    scene.now = at(9)
  })

  it.each([
    ['zh-CN', 9, '上午好，想做点什么？'],
    ['zh-CN', 14, '下午好，想做点什么？'],
    ['zh-CN', 21, '晚上好，想做点什么？'],
    ['en', 9, 'Good morning. What would you like to do?'],
    ['en', 14, 'Good afternoon. What would you like to do?'],
    ['en', 21, 'Good evening. What would you like to do?'],
  ] as const)('greets by the clock it is given (%s, %i:00)', async (locale, hour, greeting) => {
    scene.now = at(hour)
    const markup = await html(locale)
    expect(text(markup, 'thread-greeting')).toEqual([greeting])
    // The greeting is the serif the assistant speaks in, at a heading size.
    expect(markup).toMatch(/data-testid="thread-greeting"[^>]*class="[^"]*font-serif[^"]*text-h1/)
  })

  it.each([
    ['zh-CN', ['帮我梳理一下这个文件夹里有什么', '把下面这段话改得更清楚', '解释一个我不懂的概念']],
    [
      'en',
      [
        'Help me see what is in this folder',
        'Make the text below clearer',
        'Explain a concept I do not understand',
      ],
    ],
  ] as const)('offers three starters in order (%s)', async (locale, starters) => {
    const markup = await html(locale)
    expect(text(markup, 'thread-starter')).toEqual(starters)
    expect([...markup.matchAll(/data-starter="(\w+)"/g)].map((match) => match[1])).toEqual([
      'folder',
      'rewrite',
      'explain',
    ])
  })

  it.each([
    ['zh-CN', '开始对话'],
    ['en', 'Start a conversation'],
  ] as const)(
    'while the last conversation is restored it says only its one muted line (%s)',
    async (locale, line) => {
      scene.canSend = false
      const markup = await html(locale)
      expect(text(markup, 'thread-empty')).toEqual([line])
      expect(markup).not.toContain('thread-greeting')
      expect(markup).not.toContain('thread-starter')
    },
  )

  it('keeps the one test id the specs wait on, whichever it shows', async () => {
    expect(await html('en')).toContain('data-testid="thread-empty"')
    scene.canSend = false
    expect(await html('en')).toContain('data-testid="thread-empty"')
  })
})
