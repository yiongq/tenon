import { useSyncExternalStore } from 'react'

/**
 * Coarse shared clocks for labels that age or count: one timer per clock for every label on screen,
 * running only while some label is mounted. The value is the time rounded down to the tick, so it is
 * the same on every read between two ticks (what `useSyncExternalStore` requires) and a label that
 * mounts mid-tick is still right to within the tick.
 *
 * Two clocks: the 30 s one for "5 minutes ago" labels, the 1 s one for a count that runs while a
 * Run waits (the status line's seconds). Components read the time through these, never `Date`.
 */
function makeClock(tickMs: number): {
  readonly subscribe: (listener: () => void) => () => void
  readonly now: () => number
} {
  const listeners = new Set<() => void>()
  let timer: ReturnType<typeof setInterval> | undefined
  return {
    subscribe(listener) {
      listeners.add(listener)
      timer ??= setInterval(() => {
        for (const each of listeners) each()
      }, tickMs)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && timer !== undefined) {
          clearInterval(timer)
          timer = undefined
        }
      }
    },
    now: () => Math.floor(Date.now() / tickMs) * tickMs,
  }
}

export const TICK_MS = 30_000
export const SECOND_MS = 1_000
const coarse = makeClock(TICK_MS)
const second = makeClock(SECOND_MS)

/** Exported with `coarseNow` for test/renderer-clock.test.ts: the hook is these two and nothing else. */
export const subscribeCoarseNow = coarse.subscribe
export const coarseNow = coarse.now

export function useCoarseNow(): number {
  return useSyncExternalStore(subscribeCoarseNow, coarseNow)
}

/** The same, once a second: `subscribeSecondNow` and `secondNow` are the hook, as above. */
export const subscribeSecondNow = second.subscribe
export const secondNow = second.now

export function useSecondNow(): number {
  return useSyncExternalStore(subscribeSecondNow, secondNow)
}
