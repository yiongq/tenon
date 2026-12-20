import { chatStop, sessionMessages } from '@tenon-app/contracts'
import { createElement } from 'react'
import type * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import type { TenonBridge } from '../src/preload/index.js'
// @ts-expect-error TS6142: the Node test project builds without JSX
import { App } from '../src/renderer/src/App.tsx'

// The session UI module also has browser-only DOM helpers, outside this Node project's lib.
const { useSessionUi } = await vi.importActual<{
  useSessionUi(): {
    currentId: string
    open(id: string, by: 'pointer'): void
    newChat(): void
    openPage(): void
    closePage(): void
    pageOpen: boolean
    canBack: boolean
    moveInHistory(direction: -1 | 1): void
  }
}>('../src/renderer/src/runtime/session-ui.js')

// Keep App's state and refs between server renders. Drive the same callbacks as a row, the
// leave dialog and New Chat, without mounting the desktop or starting any background reads.
const slots: unknown[] = []
let index = 0
let running = true
let ui: ReturnType<typeof useSessionUi>
let stop: (() => void) | null

vi.mock('react', async (original) => {
  const actual = await original<typeof React>()
  return {
    ...actual,
    useState(initial: unknown) {
      const slot = index++
      if (!(slot in slots)) slots[slot] = typeof initial === 'function' ? initial() : initial
      return [
        slots[slot],
        (next: unknown) => {
          slots[slot] = typeof next === 'function' ? next(slots[slot]) : next
        },
      ]
    },
    useRef(initial: unknown) {
      return (slots[index++] ??= { current: initial })
    },
    useLayoutEffect: (syncRefs: React.EffectCallback) => syncRefs(),
    useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
  }
})
vi.mock('react-i18next', () => ({ useTranslation: () => ({}) }))
vi.mock('../src/renderer/src/runtime/run-state', () => ({ runStateOf: () => ({ running }) }))
vi.mock('../src/renderer/src/runtime/SnapshotProvider', () => ({
  SnapshotProvider: ({ children }: React.PropsWithChildren) => children,
}))
vi.mock('../src/renderer/src/components/shell/AppShell', () => ({
  AppShell: ({ children }: React.PropsWithChildren) => children,
}))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({ ChatProvider: () => null }))
vi.mock('../src/renderer/src/components/thread/Thread', () => ({ Thread: () => null }))
vi.mock('../src/renderer/src/components/shell/LeaveRunDialog', () => ({
  LeaveRunDialog({ open, onStop }: { open: boolean; onStop: () => void }) {
    ui = useSessionUi()
    stop = open ? onStop : null
    return null
  },
}))

function render() {
  index = 0
  renderToStaticMarkup(createElement(App))
  return ui
}

afterEach(() => {
  slots.length = 0
  running = true
  vi.unstubAllGlobals()
})

const settle = () => new Promise<void>((resolve) => setImmediate(resolve))

function switchDuringRun() {
  const target = crypto.randomUUID()
  const stopped = Promise.withResolvers<void>()
  const messages = Promise.withResolvers<void>()
  const invoke = vi.fn<TenonBridge['invoke']>(async (channel) => {
    if (channel === chatStop.channel) {
      await stopped.promise
      return { ok: true, data: { stopped: true } }
    }
    if (channel === sessionMessages.channel) {
      await messages.promise
      return { ok: true, data: [] }
    }
    throw new Error(channel)
  })
  vi.stubGlobal('window', { tenon: { startsNewChat: true, invoke } })
  const original = render()
  original.open(target, 'pointer')
  render()
  expect(stop).toBeTypeOf('function')
  stop?.()
  expect(invoke.mock.calls).toEqual([[chatStop.channel, { sessionId: original.currentId }]])
  running = false
  return { original, target, stopped, messages, invoke }
}

it('复现：session-basics 验收 8 · 离开会话等待停止时新建对话，迟到的停止答复不能打开旧目标', async () => {
  const { original, stopped, messages, invoke } = switchDuringRun()
  render().newChat()
  const fresh = render().currentId
  expect(fresh).not.toBe(original.currentId)
  messages.resolve()
  stopped.resolve()
  await settle()
  expect(render().currentId).toBe(fresh)
  expect(invoke).toHaveBeenCalledTimes(1)
})

it('session-basics 验收 8 · 没有后续导航时，停止答复后打开原目标', async () => {
  const { target, stopped, messages } = switchDuringRun()
  stopped.resolve()
  messages.resolve()
  await settle()
  expect(render().currentId).toBe(target)
})

it('复现：session-basics 验收 8 · 等待停止时点侧栏当前行，取消切换且不重载', async () => {
  const { original, stopped, messages, invoke } = switchDuringRun()
  const sidebar = render()
  expect(sidebar.pageOpen).toBe(false)
  sidebar.open(original.currentId, 'pointer')
  messages.resolve()
  stopped.resolve()
  await settle()
  expect(render().currentId).toBe(original.currentId)
  expect(invoke).toHaveBeenCalledTimes(1)
})

it('session-basics 验收 8 · 没有在途切换时点侧栏当前行，不询问、不读取也不续跑', async () => {
  const invoke = vi.fn<TenonBridge['invoke']>()
  vi.stubGlobal('window', { tenon: { startsNewChat: true, invoke } })
  const original = render()
  original.open(original.currentId, 'pointer')
  await settle()
  expect(render().currentId).toBe(original.currentId)
  expect(stop).toBeNull()
  expect(invoke).not.toHaveBeenCalled()
})

it('session-basics 验收 8 · 停止答复前点另一行，只读取并打开最后选中的会话', async () => {
  const { stopped, messages, invoke } = switchDuringRun()
  const latest = crypto.randomUUID()
  render().open(latest, 'pointer')
  stopped.resolve()
  await settle()
  expect(invoke.mock.calls.slice(1)).toEqual([
    [sessionMessages.channel, expect.objectContaining({ sessionId: latest })],
  ])
  messages.resolve()
  await settle()
  expect(render().currentId).toBe(latest)
})

it.each(['点当前行', '返回或 Esc'])(
  'session-basics 验收 8、20 · 等待停止时在全部会话%s，留在原会话',
  async (back) => {
    vi.stubGlobal('document', { hasFocus: () => true })
    const { original, stopped, messages, invoke } = switchDuringRun()
    render().openPage()
    expect(render().pageOpen).toBe(true)
    if (back === '点当前行') ui.open(original.currentId, 'pointer')
    else ui.closePage()
    expect(render().pageOpen).toBe(false)
    messages.resolve()
    stopped.resolve()
    await settle()
    expect(render().currentId).toBe(original.currentId)
    expect(invoke).toHaveBeenCalledTimes(1)
  },
)

it('session-basics 验收 8 · 停止答复后才读目标，读消息期间新建对话仍以新对话为准', async () => {
  const { target, stopped, messages, invoke } = switchDuringRun()
  stopped.resolve()
  await settle()
  expect(invoke.mock.calls.slice(1)).toEqual([
    [sessionMessages.channel, expect.objectContaining({ sessionId: target })],
  ])
  render().newChat()
  const fresh = render().currentId
  messages.resolve()
  await settle()
  expect(render().currentId).toBe(fresh)
})

it('window-history 验收 9 · late history read cannot take the window back after New Chat', async () => {
  const prior = crypto.randomUUID()
  const shown = crypto.randomUUID()
  const late = Promise.withResolvers<void>()
  let holdPrior = false
  running = false
  const invoke = vi.fn<TenonBridge['invoke']>(async (channel, input) => {
    if (channel !== sessionMessages.channel) throw new Error(channel)
    if (holdPrior && (input as { sessionId: string }).sessionId === prior) await late.promise
    return { ok: true, data: [] }
  })
  vi.stubGlobal('window', { tenon: { startsNewChat: true, invoke } })
  render().open(prior, 'pointer')
  await settle()
  render().open(shown, 'pointer')
  await settle()
  expect(render().currentId).toBe(shown)

  holdPrior = true
  render().moveInHistory(-1)
  expect(invoke.mock.calls.at(-1)).toEqual([
    sessionMessages.channel,
    expect.objectContaining({ sessionId: prior }),
  ])
  render().newChat()
  const newId = render().currentId
  expect(newId).not.toBe(shown)
  late.resolve()
  await settle()
  expect(render().currentId).toBe(newId)
  expect(render().canBack).toBe(true)
  render().moveInHistory(-1)
  await settle()
  expect(render().currentId).toBe(shown)
})
