/**
 * session-basics (docs/features/session-basics) segment 2, review round 1: where the keyboard focus
 * goes when the row it is on leaves the sidebar (archiving with A, 验收 14). It stays in the sidebar
 * at the place the row was: the row below it, else the one above, else nothing (the caller then takes
 * the group's name). "Below" is the order the rows are drawn in: 「置顶」 then 「最近」, and a folded
 * group draws none of its rows.
 */
import { describe, expect, it } from 'vitest'
import { row, sid } from './support/session-basics-ui.js'

interface Focus {
  visibleOrder(
    groups: {
      pinned: readonly { sessionId: string }[]
      recent: readonly { sessionId: string }[]
    },
    folded: { pinned: boolean; recent: boolean },
  ): string[]
  neighborOf(order: readonly string[], sessionId: string): string | null
}

// A variable specifier, so a module that is not there yet fails the cases and not the type check.
const MODULE = '../src/renderer/src/lib/session-focus.ts'
const focus = (): Promise<Focus> => import(MODULE) as Promise<Focus>

describe('session-basics 验收 14: the focus stays in the sidebar where an archived row was', () => {
  it('session-basics 验收 14: the next row down takes it, else the one above, else nobody', async () => {
    const { neighborOf } = await focus()
    const order = [sid(1), sid(2), sid(3)]
    expect(neighborOf(order, sid(1))).toBe(sid(2))
    expect(neighborOf(order, sid(2))).toBe(sid(3))
    expect(neighborOf(order, sid(3))).toBe(sid(2))
    expect(neighborOf([sid(1)], sid(1))).toBeNull()
    expect(neighborOf([], sid(1))).toBeNull()
    expect(neighborOf(order, sid(9))).toBeNull()
  })

  it('session-basics 验收 14: the rows are in drawing order, pinned first, and a folded group has none', async () => {
    const { visibleOrder } = await focus()
    const groups = {
      pinned: [row(1, { activeAt: 10 }), row(2, { activeAt: 20 })],
      recent: [row(3, { activeAt: 30 }), row(4, { activeAt: 40 })],
    }
    expect(visibleOrder(groups, { pinned: false, recent: false })).toEqual([
      sid(1),
      sid(2),
      sid(3),
      sid(4),
    ])
    expect(visibleOrder(groups, { pinned: true, recent: false })).toEqual([sid(3), sid(4)])
    expect(visibleOrder(groups, { pinned: false, recent: true })).toEqual([sid(1), sid(2)])
  })
})
