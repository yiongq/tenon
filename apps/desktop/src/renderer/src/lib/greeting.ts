/** The part of the day a greeting speaks to. */
export type DayPart = 'morning' | 'afternoon' | 'evening'

/**
 * By the clock of the place the window is in: from 5:00 it is morning, from 12:00 afternoon, from
 * 18:00 evening, and the small hours still say evening (nobody wants 「上午好」 at 2:00). `now` is a
 * time in ms (`useCoarseNow`, or a fixed one in a test), never read here.
 */
export function dayPartAt(now: number): DayPart {
  const hour = new Date(now).getHours()
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'afternoon'
  return 'evening'
}
