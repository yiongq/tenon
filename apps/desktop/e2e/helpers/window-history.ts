import type { ElectronApplication } from '@playwright/test'

interface TracedCall {
  readonly channel: string
  readonly sessionId: string
  readonly limit: number | undefined
  held: boolean
  done: boolean
}

/** Playwright-only instrumentation around the existing main handlers. The held call runs first,
 * so chat.stop can end the run while its IPC reply is still withheld. */
export async function traceHistoryCalls(
  app: ElectronApplication,
  gate?: { readonly channel: string; readonly sessionId: string },
): Promise<{
  calls: () => Promise<TracedCall[]>
  arm: () => Promise<void>
  release: () => Promise<void>
}> {
  await app.evaluate(({ ipcMain }, held) => {
    const handlers = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
      string,
      (...args: unknown[]) => unknown
    >
    const trace = { calls: [] as TracedCall[], arm: () => {}, release: () => {} }
    Object.assign(globalThis, { windowHistoryTrace: trace })
    let hold: Promise<void> | undefined
    trace.arm = () => {
      hold = new Promise<void>((resolve) => {
        trace.release = resolve
      })
    }
    for (const name of ['approval.current', 'approval.resume', 'chat.stop', 'session.messages']) {
      const original = handlers.get(name)
      if (original === undefined) throw new Error(`Missing ${name}`)
      handlers.set(name, async (...args) => {
        const payload = args[1] as { sessionId: string; limit?: number }
        const call = {
          channel: name,
          sessionId: payload.sessionId,
          limit: payload.limit,
          held: false,
          done: false,
        }
        trace.calls.push(call)
        const result = await original(...args)
        if (name === held?.channel && payload.sessionId === held.sessionId && hold !== undefined) {
          call.held = true
          await hold
        }
        call.done = true
        return result
      })
    }
  }, gate)
  return {
    calls: () =>
      app.evaluate(
        () =>
          (
            globalThis as unknown as {
              windowHistoryTrace: { calls: TracedCall[] }
            }
          ).windowHistoryTrace.calls,
      ),
    arm: () =>
      app.evaluate(() =>
        (
          globalThis as unknown as {
            windowHistoryTrace: { arm: () => void }
          }
        ).windowHistoryTrace.arm(),
      ),
    release: () =>
      app.evaluate(() =>
        (
          globalThis as unknown as {
            windowHistoryTrace: { release: () => void }
          }
        ).windowHistoryTrace.release(),
      ),
  }
}
