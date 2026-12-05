/**
 * session-basics (docs/features/session-basics) 验收 30, the window's error view as it is drawn: it
 * replaces everything, the title bar's drag region included. The windows are `hiddenInset` on macOS
 * (main/window-theme.ts) and the only place that can be dragged is an element with `app-drag`
 * (styles/theme.css; it also takes its buttons out of the drag), so a view that has none cannot be
 * moved. The rest of what the two views do (the heading takes the focus, the buttons, the reload) needs
 * a real page and is in e2e/session-basics-errors.spec.ts.
 */
import { createElement } from 'react'
import type { FunctionComponent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import type { i18n as I18n } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'

let i18n: I18n
beforeAll(async () => {
  i18n = await createI18n('zh-CN', () => {})
})

const VIEWS = '../src/renderer/src/components/shell/ErrorBoundary.tsx'

async function windowErrorHtml(): Promise<string> {
  const { WindowError } = (await import(VIEWS)) as { WindowError: FunctionComponent }
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(WindowError)))
}

describe('session-basics 验收 30: the window error view can drag the window', () => {
  it('session-basics 验收 30: it has a drag region, and its button is not inside it', async () => {
    const html = await windowErrorHtml()
    expect(html).toContain('data-testid="error-window"')
    // An element with the `app-drag` class: the band the title bar's drag region is.
    const band = /<(\w+)[^>]*class="[^"]*\bapp-drag\b[^"]*"[^>]*>/.exec(html)
    expect(band, 'no element of the view has app-drag').not.toBeNull()
    // Whatever it holds, the button is not among it: it is drawn after the band, outside it.
    const start = band?.index ?? 0
    const tag = band?.[1] ?? 'div'
    const close = html.indexOf(`</${tag}>`, start)
    const inside = html.slice(start, close)
    expect(inside).not.toContain('<button')
    expect(html).toContain('data-testid="error-window-reload"')
  })
})
