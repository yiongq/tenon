import {
  approvalCurrent,
  approvalList,
  approvalResume,
  providerList,
  sessionFacts,
  sessionModelChoice,
} from '@tenon-app/contracts'
import { createElement, startTransition, StrictMode, useEffect, useLayoutEffect } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
// @ts-expect-error TS6142: the Node test project builds without JSX
import { ChatProvider } from '../src/renderer/src/runtime/ChatProvider.tsx'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'zh-CN' } }) }))
vi.mock('@assistant-ui/react', () => ({
  useExternalStoreRuntime: () => ({}),
  AssistantRuntimeProvider: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../src/renderer/src/runtime/SnapshotProvider', () => ({
  useSnapshotRounds: () => ({ data: null }),
}))

// React checks the focused element with instanceof, even in an empty container.
function HTMLIFrameElement() {}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve))
afterEach(async () => {
  await settle()
  vi.unstubAllGlobals()
})

it('复现：session-basics 验收 8 · 新会话完成布局后，旧会话的待答查询返回不能触发续跑', async () => {
  const first = crypto.randomUUID()
  const next = crypto.randomUUID()
  const requested = Promise.withResolvers<void>()
  const current = Promise.withResolvers<void>()
  const resumed: string[] = []
  const invoke = async (channel: string, { sessionId }: { sessionId?: string }) => {
    switch (channel) {
      case approvalCurrent.channel:
        if (sessionId === first) {
          requested.resolve()
          await current.promise
        }
        return { ok: true, data: null }
      case approvalResume.channel:
        if (!sessionId) throw new Error('missing sessionId')
        resumed.push(sessionId)
        return { ok: true, data: { status: 'started' } }
      case approvalList.channel:
      case providerList.channel:
        return { ok: true, data: [] }
      case sessionFacts.channel:
        return {
          ok: true,
          data: { established: true, profile: 'chat', workspace: null, approvalMode: 'manual' },
        }
      case sessionModelChoice.channel:
        return {
          ok: true,
          data: {
            providerId: 'anthropic',
            modelId: 'claude-opus-5-5',
            effort: null,
            capabilitySource: 'builtin',
          },
        }
      default:
        throw new Error(channel)
    }
  }

  // Nothing renders DOM nodes. Let the real React root schedule layout and passive cleanup.
  const document = { addEventListener() {} }
  vi.stubGlobal('window', {
    document,
    HTMLIFrameElement,
    tenon: { invoke, on: () => () => {} },
    addEventListener() {},
    removeEventListener() {},
  })
  const root = createRoot({
    nodeType: 1,
    tagName: 'DIV',
    ownerDocument: document,
    addEventListener() {},
  } as unknown as Parameters<typeof createRoot>[0])

  let firstMounted = false
  function Phase({ id }: { id: string }) {
    useEffect(() => {
      if (id !== first) return
      firstMounted = true
      return () => {
        firstMounted = false
      }
    }, [id])
    useLayoutEffect(() => {
      if (id === next) current.resolve()
    }, [id])
    return null
  }
  const show = (id: string) =>
    root.render(
      createElement(
        StrictMode,
        null,
        createElement(
          ChatProvider,
          { key: id, sessionId: id, resumeOnOpen: true },
          createElement(Phase, { id }),
        ),
      ),
    )
  try {
    show(first)
    await requested.promise
    // Finish the other opening reads and their synchronous external-store updates.
    await settle()
    startTransition(() => show(next))
    await current.promise
    const beforePassiveCleanup = firstMounted
    await vi.waitFor(() => expect(resumed).toContain(next))
    expect(beforePassiveCleanup).toBe(true)
    expect(resumed).toEqual([next])
  } finally {
    root.unmount()
  }
})
