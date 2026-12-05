import { isEventChannel, isRouteChannel } from '@tenon-app/contracts'
import { contextBridge, ipcRenderer } from 'electron'

/**
 * The only surface the renderer sees. Channels not declared in @tenon-app/contracts are
 * refused here, before they reach main; payloads are validated by main (registerRoute)
 * and by the renderer (invokeRoute).
 */
const localeArg = process.argv.find((a) => a.startsWith('--tenon-locale='))
const renderThrowArg = process.argv.find((a) => a.startsWith('--tenon-render-throw='))
const renderThrow = renderThrowArg?.slice('--tenon-render-throw='.length)

const api = {
  /** Interface language resolved by main before this window was created. */
  initialLocale: localeArg ? localeArg.slice('--tenon-locale='.length) : 'en',
  /**
   * True when main opened this window FOR a new chat ("New Chat" with no window open). The
   * renderer then skips the startup restore instead of reopening the conversation just left.
   */
  startsNewChat: process.argv.includes('--tenon-new-chat'),
  /** The OS this window runs on: the renderer keeps the macOS title bar's corner clear on `darwin`. */
  platform: process.platform,
  /**
   * The e2e switch that makes the interface throw (session-basics §测试接缝): main sets the argument
   * only in a build that is not installed, and only for these two words; otherwise null.
   */
  e2eRenderThrow: (renderThrow === 'message' || renderThrow === 'window' ? renderThrow : null) as
    | 'message'
    | 'window'
    | null,
  invoke: (channel: string, ...args: unknown[]): Promise<unknown> => {
    if (!isRouteChannel(channel)) {
      return Promise.reject(new Error(`ipc: "${channel}" is not a declared route`))
    }
    return ipcRenderer.invoke(channel, ...args)
  },
  on: (channel: string, listener: (payload: unknown) => void): (() => void) => {
    if (!isEventChannel(channel)) {
      throw new Error(`ipc: "${channel}" is not a declared event`)
    }
    const wrapped = (_event: unknown, payload: unknown): void => listener(payload)
    ipcRenderer.on(channel, wrapped)
    return () => ipcRenderer.removeListener(channel, wrapped)
  },
} as const

export type TenonBridge = typeof api

contextBridge.exposeInMainWorld('tenon', api)
