/**
 * The greeting of an empty conversation speaks to the part of the day (components/thread/EmptyThread.tsx):
 * 上午好 from 5:00, 下午好 from 12:00, 晚上好 from 18:00 and through the night. The time is a value
 * passed in, which the component takes from the coarse clock (runtime/clock.ts); nothing here reads it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dayPartAt } from '../src/renderer/src/lib/greeting.js'
import { coarseNow } from '../src/renderer/src/runtime/clock.js'

/** A local time on a day in December: the hours are the user's, whatever zone the machine is in. */
const at = (hour: number, minute = 0): number => new Date(2026, 11, 6, hour, minute).getTime()

describe('dayPartAt', () => {
  it('is morning from 5:00 to 11:59', () => {
    expect(dayPartAt(at(5, 0))).toBe('morning')
    expect(dayPartAt(at(9, 30))).toBe('morning')
    expect(dayPartAt(at(11, 59))).toBe('morning')
  })

  it('is afternoon from 12:00 to 17:59', () => {
    expect(dayPartAt(at(12, 0))).toBe('afternoon')
    expect(dayPartAt(at(15, 0))).toBe('afternoon')
    expect(dayPartAt(at(17, 59))).toBe('afternoon')
  })

  it('is evening from 18:00 through the night to 4:59', () => {
    expect(dayPartAt(at(18, 0))).toBe('evening')
    expect(dayPartAt(at(23, 59))).toBe('evening')
    expect(dayPartAt(at(0, 0))).toBe('evening')
    expect(dayPartAt(at(4, 59))).toBe('evening')
  })
})

describe('the greeting follows the coarse clock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('moves on at the hour the clock does', () => {
    vi.setSystemTime(at(11, 59))
    expect(dayPartAt(coarseNow())).toBe('morning')
    vi.setSystemTime(at(12, 1))
    expect(dayPartAt(coarseNow())).toBe('afternoon')
  })
})
