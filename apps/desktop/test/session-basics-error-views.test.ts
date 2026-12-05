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

async function windowErrorHtml(): Promise<string> {
  // A literal specifier, so that `vitest related <ErrorBoundary.tsx>` reaches this case; the test
  // project sets no `--jsx`, so the type check does not resolve a .tsx module.
  // @ts-expect-error TS6142: the module is only rendered, never type-checked from here
  const loaded = (await import('../src/renderer/src/components/shell/ErrorBoundary.tsx')) as {
    WindowError: FunctionComponent
  }
  return renderToStaticMarkup(
    createElement(I18nextProvider, { i18n }, createElement(loaded.WindowError)),
  )
}

/** The element that opens at `start` of `html`, through its own closing tag (same-name tags nest). */
function elementAt(html: string, start: number, tag: string): string {
  const tags = new RegExp(`<${tag}[\\s>/]|</${tag}>`, 'g')
  tags.lastIndex = start
  let depth = 0
  for (let found = tags.exec(html); found !== null; found = tags.exec(html)) {
    depth += found[0].startsWith('</') ? -1 : 1
    if (depth === 0) return html.slice(start, found.index + found[0].length)
  }
  return html.slice(start)
}

describe('session-basics 验收 30: the window error view can drag the window', () => {
  it('session-basics 验收 30: it has a drag region, and its button is not inside any', async () => {
    const html = await windowErrorHtml()
    expect(html).toContain('data-testid="error-window"')
    expect(html).toContain('data-testid="error-window-reload"')
    // Every element with the `app-drag` class: the band the title bar's drag region is.
    const regions = [...html.matchAll(/<(\w+)[^>]*class="[^"]*\bapp-drag\b[^"]*"[^>]*>/g)]
    expect(regions.length, 'no element of the view has app-drag').toBeGreaterThan(0)
    for (const region of regions) {
      // Whatever it holds, the button is not among it: it is drawn after the band, outside it.
      expect(elementAt(html, region.index, region[1] ?? 'div')).not.toContain('<button')
    }
  })
})
