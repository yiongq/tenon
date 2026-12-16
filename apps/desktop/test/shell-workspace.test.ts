import { sessionFacts } from '@tenon-app/contracts'
import type { IpcResult, SessionFactsResponse } from '@tenon-app/contracts'
import { createElement } from 'react'
import type * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import {
  ReportShellState,
  ShellStateContext,
} from '../src/renderer/src/components/shell/shell-state.js'
import type { ShellState } from '../src/renderer/src/components/shell/shell-state.js'
import { SessionStore } from '../src/renderer/src/runtime/session-store.js'
// @ts-expect-error TS6142: rendered only, the node test project builds without JSX
import { PendingApprovalBanner } from '../src/renderer/src/components/thread/ThreadExtras.tsx'
// @ts-expect-error TS6142: rendered only, the node test project builds without JSX
import { TopBar } from '../src/renderer/src/components/shell/TopBar.tsx'

const SESSION = '3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b'
const layoutEffects: React.EffectCallback[] = []
let store: SessionStore

vi.mock('react', async (original) => ({
  ...(await original<typeof React>()),
  useLayoutEffect: (effect: React.EffectCallback) => {
    layoutEffects.push(effect)
  },
}))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionStore: () => store,
  useSessionSnapshot: () => store.getSnapshot(),
}))
vi.mock('../src/renderer/src/runtime/session-ui', () => ({
  useSessionUi: () => ({ currentId: SESSION, rowOf: () => undefined }),
}))

function workspaceRead(folder: string): IpcResult<SessionFactsResponse> {
  return {
    ok: true,
    data: {
      established: true,
      profile: 'cowork',
      workspace: { origin: 'picked', folders: [`/a/${folder}`] },
      approvalMode: 'manual',
    },
  }
}

it('shell-chrome 验收 9 · shows a folder only after the latest read confirms it in the same session', async () => {
  const stale = Promise.withResolvers<IpcResult<SessionFactsResponse>>()
  const failed = Promise.withResolvers<IpcResult<SessionFactsResponse>>()
  const recovery = Promise.withResolvers<IpcResult<SessionFactsResponse>>()
  const invoke = vi
    .fn<(channel: string, ...args: unknown[]) => Promise<unknown>>()
    .mockResolvedValueOnce(workspaceRead('previous'))
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(failed.promise)
    .mockReturnValueOnce(recovery.promise)
  store = new SessionStore(
    SESSION,
    {
      initialLocale: 'zh-CN',
      startsNewChat: false,
      platform: 'linux',
      e2eRenderThrow: null,
      invoke,
      on: () => () => {},
    },
    [],
  )
  const i18n = await createI18n('zh-CN', (error) => {
    throw new Error(error)
  })
  function label(): string | undefined {
    const report = vi.fn<(state: ShellState | null) => void>()
    renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(ReportShellState, { value: report }, createElement(PendingApprovalBanner)),
      ),
    )
    // Node rendering does not commit effects. Run the banner's report before rendering the top bar.
    for (const effect of layoutEffects.splice(0)) effect()
    const html = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(
          ShellStateContext,
          { value: report.mock.lastCall?.[0] ?? null },
          createElement(TopBar, {
            pageOpen: false,
            collapsed: false,
            onExpand: () => {},
            title: 'A session',
          }),
        ),
      ),
    )
    layoutEffects.length = 0
    const button = html.match(/<button[^>]*data-testid="run-location"[^>]*>/)?.[0]
    return button?.match(/aria-label="([^"]*)"/)?.[1]
  }

  expect(label()).toBe('在本机运行')
  await store.refreshFacts()
  expect(label()).toBe('在本机运行，文件夹 previous')
  const lastGood = store.getSnapshot().facts
  const staleRead = store.refreshFacts()
  expect.soft(label(), 'while rereading').toBe('在本机运行')
  const failedRead = store.refreshFacts()
  failed.resolve({ ok: false, error: { code: 'handler-failed', message: 'unavailable' } })
  await failedRead
  expect.soft(label(), 'after a failed reread').toBe('在本机运行')
  expect(store.getSnapshot().facts).toBe(lastGood)

  const recoveredRead = store.refreshFacts()
  stale.resolve(workspaceRead('stale'))
  await staleRead
  expect.soft(label(), 'after a superseded success').toBe('在本机运行')
  expect(store.getSnapshot().facts).toBe(lastGood)
  recovery.resolve(workspaceRead('current'))
  await recoveredRead
  expect(label()).toBe('在本机运行，文件夹 current')
  expect(invoke.mock.calls).toEqual(
    Array.from({ length: 4 }, () => [sessionFacts.channel, { sessionId: SESSION }]),
  )
})
