/** Run the real menu callbacks with a controlled refresh, preflight and IPC response. */
import { isValidElement } from 'react'
import type * as React from 'react'
import type * as Contracts from '@tenon-app/contracts'
import { afterEach, expect, it, vi } from 'vitest'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as menu from '../src/renderer/src/components/composer/ModelMenu.tsx'

const state = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  effects: [] as React.EffectCallback[],
  refresh: vi.fn<() => Promise<void>>(),
  invoke: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}))
vi.mock('react', async (original) => ({
  ...(await original<typeof React>()),
  useCallback: (fn: unknown) => fn,
  useImperativeHandle: () => {},
  useEffect: (fn: React.EffectCallback) => state.effects.push(fn),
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
  useTranslation: () => ({ t: (key: string, args?: { host?: string }) => args?.host ?? key }),
}))
vi.mock('../src/renderer/src/components/settings/SettingsModal', () => ({
  SettingsModal: () => null,
}))
vi.mock('../src/renderer/src/components/composer/TypeModelDialog', () => ({
  TypeModelDialog: () => null,
}))
vi.mock('../src/renderer/src/runtime/conversation', () => ({
  useConversation: () => ({ sessionId: 'session-1' }),
}))
const host = 'open.bigmodel.cn'
const snapshot = {
  running: false,
  pending: null,
  heldSeq: 1,
  held: { host },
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
  useSessionStore: () => ({ getSnapshot: () => snapshot, refreshModel: state.refresh }),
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
  state.slots = []
  state.effects = []
  state.refresh.mockReset()
  state.invoke.mockReset()
})

it.each(['提交前', '取消后', '成功', 'unknown-provider', 'needs-confirm', 'IPC 失败'] as const)(
  '复现：model-switch-confirm 验收 2 待发刷新期间的旧选择不能提交或关闭新确认页（%s）',
  async (step) => {
    vi.stubGlobal('window', { tenon: {} })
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
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(state.invoke).toHaveBeenCalledTimes(beforeWrite ? 1 : 2)
    if (step !== '取消后') check()
    expect(render().open).toBe(step !== '取消后')
    expect(state.refresh).toHaveBeenCalledTimes(2)
  },
)
