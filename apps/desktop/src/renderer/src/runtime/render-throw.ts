import { chatEvent, chatEventSchema } from '@tenon-app/contracts'
import { useSyncExternalStore } from 'react'

/**
 * The e2e switch that makes the interface throw while it draws (session-basics 验收 29 and 30, §渲染端
 * 「测试接缝」). Main only hands a window the switch in a build that is not installed (`--tenon-render-
 * throw=`), the preload shows it as `window.tenon.e2eRenderThrow`; without it nothing here does
 * anything.
 *
 * `window`: the top component throws as soon as it draws. `message`: the message area throws from the
 * window's first assistant text delta on, so the Run that sent it is still going. Once armed, EVERY
 * render throws (React retries a render that threw once, synchronously, and a throw that went away on
 * the retry would never reach the boundary) until the boundary of its layer has caught it; that marks
 * the window's `sessionStorage`, so a reload of this window does not throw again: one round only.
 */
export type RenderThrowLayer = 'message' | 'window'

const DONE = 'tenon.e2e.renderThrown'

let layer: RenderThrowLayer | null = null
let armed = false
const listeners = new Set<() => void>()

function arm(): void {
  if (armed) return
  armed = true
  for (const listener of listeners) listener()
}

interface SwitchBridge {
  readonly e2eRenderThrow: RenderThrowLayer | null
  on(channel: string, listener: (payload: unknown) => void): () => void
}

/** Once, before the first render. */
export function startRenderThrow(bridge: SwitchBridge): void {
  layer = null
  armed = false
  if (bridge.e2eRenderThrow === null || sessionStorage.getItem(DONE) !== null) return
  layer = bridge.e2eRenderThrow
  if (layer === 'window') {
    armed = true
    return
  }
  bridge.on(chatEvent.channel, (payload) => {
    const parsed = chatEventSchema.safeParse(payload)
    if (parsed.success && parsed.data.type === 'text-delta') arm()
  })
}

/** The boundary of this layer has the error: the switch is spent, here and after a reload. */
export function renderThrowCaught(caught: RenderThrowLayer): void {
  if (layer !== caught || !armed) return
  armed = false
  layer = null
  sessionStorage.setItem(DONE, '1')
}

/** Rendered inside the boundary of `at`: throws on every render while the switch is armed for it. */
export function RenderThrow({ at }: { readonly at: RenderThrowLayer }): null {
  const throwing = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => armed && layer === at,
  )
  if (throwing) throw new Error(`e2e render-throw (${at})`)
  return null
}
