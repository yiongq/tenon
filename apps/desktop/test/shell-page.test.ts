import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import { row } from './support/session-basics-ui.js'
// @ts-expect-error TS6142: rendered only, the node test project builds without JSX
import { AppShell } from '../src/renderer/src/components/shell/AppShell.tsx'

const rows = [row(1, { activeAt: 2 }), row(2, { activeAt: 1 })]
const ui = {
  list: { rows, status: 'ready', more: 'done' },
  rowOf: (id: string) => rows.find((item) => item.sessionId === id),
  folded: { pinned: false, recent: false },
  currentId: rows[0]!.sessionId,
  pageOpen: false,
  notice: null,
  boxOpen: false,
}
vi.mock('../src/renderer/src/runtime/run-state', () => ({
  useRunState: () => ({ running: false }),
}))
vi.mock('../src/renderer/src/runtime/session-ui', () => ({ useSessionUi: () => ui }))
vi.mock('../src/renderer/src/components/settings/SettingsModal', () => ({
  SettingsModal: () => null,
}))
afterEach(() => vi.unstubAllGlobals())

function current(html: string) {
  const matches = html.match(/<[^>]*aria-current="page"[^>]*>/g)
  expect(matches).toHaveLength(1)
  return matches![0]!
}

it('复现：list-and-model-menu 验收 3 · only View all is current while the page covers a conversation', async () => {
  vi.stubGlobal('window', { tenon: { platform: 'darwin' } })
  const i18n = await createI18n('en', (error) => {
    throw new Error(error)
  })
  function render(pageOpen: boolean, collapsed = false) {
    ui.pageOpen = pageOpen
    return renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(
          AppShell,
          {
            title: ui.rowOf(ui.currentId)?.firstText ?? '',
            collapsed,
            locale: 'en',
            onNewChat: () => {},
            onLocaleChange: () => {},
            onCollapsedChange: () => {},
            overlay: pageOpen ? 'All sessions' : null,
          },
          'Background message',
        ),
      ),
    )
  }
  const before = render(false)
  expect(current(before)).toContain(ui.currentId)
  expect(before).toContain('data-testid="thread-title-menu"')
  const page = render(true)
  expect(current(page)).toContain('data-testid="sidebar-view-all"')
  expect(page).toContain('Background message')
  for (const html of [page, render(true, true)]) {
    expect(html).toContain('data-testid="topbar"')
    expect(html).not.toMatch(/data-testid="(app-title|thread-title-menu|run-location)"/)
  }
  expect(render(true, true)).toContain('data-testid="sidebar-expand"')
  expect(current(render(false))).toContain(rows[0]!.sessionId)
  ui.currentId = rows[1]!.sessionId
  const next = render(false)
  expect(current(next)).toContain(ui.currentId)
  expect(next).toMatch(/data-testid="app-title"[^>]*>first text of 2</)
  ui.currentId = ''
  expect(current(render(true))).toContain('data-testid="sidebar-view-all"')
  expect(current(render(false))).toContain('data-testid="nav-item"')
})
