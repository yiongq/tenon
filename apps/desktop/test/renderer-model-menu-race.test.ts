/** Run the real menu callbacks with a controlled refresh, preflight and IPC response. */
import { isValidElement } from 'react'
import type * as React from 'react'
import type * as Contracts from '@tenon-app/contracts'
import { chatQueueEvent } from '@tenon-app/contracts'
import { afterEach, expect, it, vi } from 'vitest'
import type { TenonBridge } from '../src/preload/index.js'
import { listenForQueue } from '../src/renderer/src/runtime/queue-state.js'
import { SessionStore } from '../src/renderer/src/runtime/session-store.js'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as menu from '../src/renderer/src/components/composer/ModelMenu.tsx'

const state = vi.hoisted(() => ({
  sessionId: 'session-1',
  startSession: vi.fn<(sessionId: string) => void>(),
  slots: [] as unknown[],
  cursor: 0,
  effects: [] as React.EffectCallback[],
  refresh: vi.fn<() => Promise<void>>(),
  invoke: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}))
vi.mock('react', async (original) => ({
  ...(await original<typeof React>()),
  useCallback: (fn: unknown) => fn,
  useId: () => 'model-effort-note',
  useImperativeHandle: () => {},
  useEffect: (fn: React.EffectCallback) => state.effects.push(fn),
  useLayoutEffect: (fn: React.EffectCallback) => state.effects.push(fn),
  useRef: (current: unknown) => (state.slots[state.cursor++] ??= { current }),
  useState: (initial: unknown) => {
    const index = state.cursor++
    if (!(index in state.slots)) state.slots[index] = initial
    return [
      state.slots[index],
      (next: unknown) => {
        state.slots[index] = typeof next === 'function' ? next(state.slots[index]) : next
      },
    ]
  },
}))
vi.mock('@tenon-app/contracts', async (original) => ({
  ...(await original<typeof Contracts>()),
  invokeRoute: state.invoke,
}))
vi.mock('@assistant-ui/react', () => ({ useAuiState: () => true }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, args?: { host?: string; task?: string }) =>
      args?.task ? [args.task, args.host].join(' ') : (args?.host ?? key),
  }),
}))
vi.mock('../src/renderer/src/components/settings/SettingsModal', () => ({
  SettingsModal: () => null,
}))
vi.mock('../src/renderer/src/components/composer/TypeModelDialog', () => ({
  TypeModelDialog: () => null,
}))
vi.mock('../src/renderer/src/runtime/conversation', () => ({
  useConversation: () => ({ sessionId: state.sessionId, startSession: state.startSession }),
}))
const host = 'open.bigmodel.cn'
const snapshot = {
  running: false,
  pending: null as null | {
    waitKind: 'approval'
    card: { sessionId: string }
    anchorCallKey: string
  },
  model: {
    turns: [
      {
        parts: [
          {
            kind: 'tool',
            name: 'Agent',
            callKey: 'parent-call',
            input: { description: 'write task' },
          },
        ],
      },
    ],
  },
  heldSeq: 1,
  heldForSend: false,
  held: { host } as { host: string } | null,
  modelChoice: { providerId: 'zhipu', modelId: 'new', effort: null },
  providers: [
    {
      id: 'ollama',
      nameKey: 'local',
      endpoint: { host: 'localhost', reach: 'loopback' },
      configured: true,
      configKeys: [],
      models: [{ id: 'old', listing: 'main' }],
    },
    {
      id: 'zhipu',
      nameKey: 'remote',
      endpoint: { host, reach: 'public' },
      configured: true,
      configKeys: [],
      models: [{ id: 'new', listing: 'main' }],
    },
  ],
}
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionStore: () => ({
    getSnapshot: () => snapshot,
    refreshModel: state.refresh,
    refreshPending: async () => {},
  }),
  useSessionSnapshot: () => snapshot,
}))

function render() {
  state.cursor = 0
  const root = menu.ModelMenu({}) as React.ReactElement<{
    children: React.ReactElement<{
      open: boolean
      onOpenChange: (open: boolean) => void
      children: React.ReactNode
    }>[]
  }>
  return root.props.children[0]!.props
}
function find(tree: React.ReactNode, id: string): Record<string, unknown> | undefined {
  if (Array.isArray(tree)) return tree.map((child) => find(child, id)).find(Boolean)
  if (!isValidElement<Record<string, unknown>>(tree)) return undefined
  if (tree.props['data-testid'] === id) return tree.props
  return find(tree.props['children'] as React.ReactNode, id)
}
afterEach(() => {
  vi.unstubAllGlobals()
  state.sessionId = 'session-1'
  state.startSession.mockReset()
  snapshot.pending = null
  snapshot.heldForSend = false
  snapshot.heldSeq = 1
  snapshot.held = { host }
  snapshot.providers[1]!.endpoint.host = host
  state.slots = []
  state.effects = []
  state.refresh.mockReset()
  state.invoke.mockReset()
})

it.each(['提交前', '取消后', '成功', 'unknown-provider', 'needs-confirm', 'IPC 失败'] as const)(
  '复现：model-switch-confirm 验收 2 待发刷新期间的旧选择不能提交或关闭新确认页（%s）',
  async (step) => {
    vi.stubGlobal('window', { tenon: {} })
    snapshot.held = null
    snapshot.heldSeq = 0
    const refresh = Promise.withResolvers<void>()
    const facts = Promise.withResolvers<unknown>()
    const reply = Promise.withResolvers<unknown>()
    state.refresh
      .mockResolvedValueOnce(undefined)
      .mockReturnValueOnce(refresh.promise)
      .mockResolvedValue(undefined)
    state.invoke.mockReturnValueOnce(facts.promise).mockReturnValueOnce(reply.promise)
    const list = render()
    state.effects.forEach((effect) => effect())
    const click = find(list.children, 'model-row-ollama-old')!['onClick'] as () => void
    click()
    expect(state.invoke).toHaveBeenCalledTimes(1)
    const local = { ok: true, data: { lastEndpoint: { host: 'localhost', reach: 'loopback' } } }
    const beforeWrite = step === '提交前' || step === '取消后'
    if (!beforeWrite) facts.resolve(local)
    await vi.waitFor(() => expect(state.invoke).toHaveBeenCalledTimes(beforeWrite ? 1 : 2))

    snapshot.held = { host }
    snapshot.heldSeq++
    state.effects = []
    render()
    state.effects.at(-1)!()
    refresh.resolve()
    await refresh.promise
    const check = () => {
      const displayed = render()
      expect(displayed.open).toBe(true)
      const confirmation = find(displayed.children, 'model-confirm')
      expect(confirmation).toBeDefined()
      const label = (confirmation!['children'] as React.ReactElement<{ children: string }>[])[0]!
      expect(label.props.children).toBe(host)
    }
    check()
    if (step === '取消后') render().onOpenChange(false)
    facts.resolve(local)
    reply.resolve(
      step === 'IPC 失败'
        ? { ok: false }
        : {
            ok: true,
            data:
              step === '成功' ? { ok: true } : { ok: false, code: step, host: 'old.example.com' },
          },
    )
    await facts.promise
    await reply.promise
    expect(state.invoke).toHaveBeenCalledTimes(beforeWrite ? 1 : 2)
    if (step !== '取消后') check()
    expect(render().open).toBe(step !== '取消后')
    expect(state.refresh).toHaveBeenCalledTimes(2)
  },
)

it('max-effort-notice 验收 8：取消待发确认后同一序号的迟到补问不能重开', async () => {
  vi.stubGlobal('window', { tenon: {} })
  const reply = Promise.withResolvers<unknown>()
  state.refresh.mockResolvedValue(undefined)
  state.invoke.mockReturnValueOnce(reply.promise)
  render()
  state.effects.forEach((effect) => effect())
  await Promise.resolve()
  const confirmation = render()
  const click = find(confirmation.children, 'model-confirm-switch')!['onClick'] as () => void
  click()
  expect(state.invoke).toHaveBeenCalledTimes(1)
  confirmation.onOpenChange(false)

  reply.resolve({ ok: true, data: { ok: false, code: 'needs-confirm', host: 'old.example.com' } })
  await reply.promise
  expect(render().open).toBe(false)
  expect(find(render().children, 'model-confirm')).toBeUndefined()
  expect(state.invoke).toHaveBeenCalledTimes(1)
})

it.each([
  '提交前',
  '成功',
  'unknown-provider',
  'unknown-model',
  'unknown-key',
  'invalid-value',
  'key-host-binding',
  'official-host-only',
  'subscription-endpoint',
  'needs-confirm',
  'IPC 失败',
])('复现：model-switch-confirm 验收 2 另开会话的旧操作不得关闭新确认或跳走（%s）', async (step) => {
  vi.stubGlobal('window', { tenon: {} })
  const reply = Promise.withResolvers<unknown>()
  state.refresh.mockResolvedValue(undefined)
  state.invoke.mockReturnValueOnce(reply.promise)
  render()
  state.effects.forEach((effect) => effect())
  await Promise.resolve()
  const old = find(render().children, 'model-confirm-new-chat')!
  expect(old['closeOnClick']).toBe(false)
  const click = old['onClick'] as () => void
  const before = step === '提交前'
  if (!before) click()
  snapshot.heldSeq++
  snapshot.held = { host: 'next.example.com' }
  snapshot.providers[1]!.endpoint.host = snapshot.held.host
  state.effects = []
  render()
  state.effects.at(-1)!()
  await Promise.resolve()
  expect(find(render().children, 'model-confirm')).toBeDefined()
  if (before) click()
  reply.resolve(
    step === 'IPC 失败'
      ? { ok: false }
      : {
          ok: true,
          data:
            step === '成功' ? { ok: true } : { ok: false, code: step, host: 'other.example.com' },
        },
  )
  await reply.promise
  expect(state.invoke).toHaveBeenCalledTimes(before ? 0 : 1)
  expect(state.startSession).not.toHaveBeenCalled()
  expect(render().open).toBe(true)
  expect(find(render().children, 'model-confirm-switch')).toBeDefined()
  const next = find(render().children, 'model-confirm')!
  const label = (next['children'] as React.ReactElement<{ children: string }>[])[0]!
  expect(label.props.children).toBe('next.example.com')
})

it('复现：model-switch-confirm 验收 2 待发确认标明子任务和主机，只提交给该子会话', async () => {
  vi.stubGlobal('window', { tenon: {} })
  const child = 'child-session'
  snapshot.pending = {
    waitKind: 'approval',
    card: { sessionId: child },
    anchorCallKey: 'parent-call',
  }
  state.refresh.mockResolvedValue(undefined)
  state.invoke
    .mockResolvedValueOnce({
      ok: true,
      data: { ok: false, code: 'needs-confirm', host: 'moved.example.com' },
    })
    .mockResolvedValue({ ok: true, data: { ok: true } })
  render()
  state.effects.forEach((effect) => effect())
  await Promise.resolve()
  await Promise.resolve()
  const page = render()
  const confirmation = find(page.children, 'model-confirm')!
  const label = (confirmation['children'] as React.ReactElement<{ children: string }>[])[0]!
  expect(label.props.children).toContain('write task')
  expect(label.props.children).toContain(host)
  const click = find(page.children, 'model-confirm-switch')!['onClick'] as () => void
  click()
  expect(state.invoke).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    expect.objectContaining({ sessionId: child, intent: 'confirm', confirmedHost: host }),
  )
  await Promise.resolve()
  const moved = find(render().children, 'model-confirm')!
  const movedLabel = (moved['children'] as React.ReactElement<{ children: string }>[])[0]!
  expect(movedLabel.props.children).toContain('write task')
  expect(movedLabel.props.children).toContain('moved.example.com')
  const retry = find(render().children, 'model-confirm-switch')!['onClick'] as () => void
  retry()
  expect(state.invoke).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.anything(),
    expect.objectContaining({ sessionId: child, confirmedHost: 'moved.example.com' }),
  )
})

it.each(['卸载旧菜单', '复用菜单'] as const)(
  '复现：model-switch-confirm 验收 2 另开会话后切换会话，旧成功回包不能跳走（%s）',
  async (transition) => {
    vi.stubGlobal('window', { tenon: {} })
    const reply = Promise.withResolvers<unknown>()
    state.refresh.mockResolvedValue(undefined)
    state.invoke.mockReturnValueOnce(reply.promise)
    render()
    const cleanups = state.effects.map((effect) => effect())
    await Promise.resolve()
    const click = find(render().children, 'model-confirm-new-chat')!['onClick'] as () => void
    click()
    expect(state.invoke).toHaveBeenCalledTimes(1)

    // Keep the old view and heldSeq intact. Only the mounted session changes.
    cleanups.forEach((cleanup) => cleanup?.())
    if (transition === '卸载旧菜单') state.slots = []
    state.sessionId = 'session-2'
    state.effects = []
    state.refresh.mockReturnValue(new Promise<void>(() => {}))
    render()
    state.effects.forEach((effect) => effect())
    reply.resolve({ ok: true, data: { ok: true } })
    await reply.promise
    expect(state.startSession).not.toHaveBeenCalled()
  },
)

it('model-switch-confirm 验收 2 当前确认页另开空会话，成功后只跳转一次', async () => {
  vi.stubGlobal('window', { tenon: {} })
  state.refresh.mockResolvedValue(undefined)
  state.invoke.mockResolvedValue({ ok: true, data: { ok: true } })
  render()
  state.effects.forEach((effect) => effect())
  await Promise.resolve()
  const clicked = find(render().children, 'model-confirm-new-chat')!['onClick'] as () => void
  clicked()
  await Promise.resolve()
  const request = state.invoke.mock.calls[0]![2] as { sessionId: string }
  expect(request.sessionId).not.toBe('session-1')
  expect(request).not.toHaveProperty('confirmedHost')
  expect(state.startSession).toHaveBeenCalledExactlyOnceWith(request.sessionId)
  expect(render().open).toBe(false)
})

it('复现：model-switch-confirm 验收 2 子任务待批时切回根会话，重新挂载后仍确认根消息', async () => {
  const root = '3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b'
  state.sessionId = root
  const listeners = new Set<(payload: unknown) => void>()
  const bridge: TenonBridge = {
    initialLocale: 'en',
    startsNewChat: false,
    platform: 'linux',
    e2eRenderThrow: null,
    invoke: state.invoke,
    on(channel, listener) {
      if (channel === chatQueueEvent.channel) listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  vi.stubGlobal('window', { tenon: bridge })
  const stop = listenForQueue(bridge)
  const push = (text: string, held: { host: string } | null) => {
    const items = [{ queuedId: 'q1', text }]
    for (const listener of listeners) listener({ sessionId: root, items, ...(held && { held }) })
  }
  const original = new SessionStore(root, bridge, [])
  const detach = original.attach()
  state.invoke.mockImplementationOnce(async () => {
    push('root message', { host })
    return { ok: true, data: { accepted: true, status: 'held' } }
  })
  await original.send('root message')
  expect(original.getSnapshot().heldForSend).toBe(true)
  detach()
  push('edited', { host })
  const restored = new SessionStore(root, bridge, [])
  const detachAgain = restored.attach()
  const { held, heldSeq, heldForSend } = restored.getSnapshot()
  expect(held).toEqual({ host })
  snapshot.held = held!
  snapshot.heldSeq = heldSeq
  snapshot.heldForSend = heldForSend
  snapshot.pending = {
    waitKind: 'approval',
    card: { sessionId: 'child-session' },
    anchorCallKey: 'parent-call',
  }
  state.refresh.mockResolvedValue(undefined)
  state.invoke.mockResolvedValue({ ok: true, data: { ok: true } })
  render()
  state.effects.forEach((effect) => effect())
  await Promise.resolve()
  await Promise.resolve()
  const click = find(render().children, 'model-confirm-switch')!['onClick'] as () => void
  click()
  expect(state.invoke).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.anything(),
    expect.objectContaining({ sessionId: root, confirmedHost: host }),
  )
  detachAgain()
  push('edited', null)
  push('edited', { host })
  expect(new SessionStore(root, bridge, []).getSnapshot().heldForSend).toBe(false)
  stop()
})

it('复现：model-switch-confirm 验收 2 子任务待批时根会话的新消息仍由根会话确认', async () => {
  vi.stubGlobal('window', { tenon: {} })
  snapshot.pending = {
    waitKind: 'approval',
    card: { sessionId: 'child-session' },
    anchorCallKey: 'parent-call',
  }
  snapshot.heldForSend = true
  state.refresh.mockResolvedValue(undefined)
  state.invoke.mockResolvedValue({ ok: true, data: { ok: true } })
  render()
  state.effects.forEach((effect) => effect())
  await Promise.resolve()
  await Promise.resolve()
  const click = find(render().children, 'model-confirm-switch')!['onClick'] as () => void
  click()
  expect(state.invoke).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    expect.objectContaining({ sessionId: 'session-1', confirmedHost: host }),
  )
})
