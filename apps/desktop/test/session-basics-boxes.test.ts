/**
 * session-basics (docs/features/session-basics) segment 2, review round 2: what may open over the
 * window while something else is already open over it. A delete the user closed the box on and that
 * then fails must not bring the box back (it would stack on an open menu or rename box and take the
 * focus from whatever is being typed): the rows go back to the list and a notice that does not take
 * the focus says how many are left. And the leave question counts as an open box, so a menu under it
 * closes and a second New Chat does not stack another one.
 */
import { describe, expect, it } from 'vitest'
import * as sessionBoxes from '../src/renderer/src/lib/session-boxes.js'
import { sid } from './support/session-basics-ui.js'

interface DeleteFlow {
  ids: readonly string[]
  open: boolean
  working: boolean
  left: number
  /** Whoever asked (the all-sessions page's batch) hears each answer. */
  onAnswer?: (failed: readonly string[]) => void
  /** Where the box was opened from: the page's rows have their own focus to go back to. */
  from?: 'sidebar' | 'page'
}

interface Boxes {
  afterDelete(
    now: DeleteFlow | null,
    flow: DeleteFlow,
    failed: readonly string[],
  ): { flow: DeleteFlow | null; notice: number | null }
  boxOpen(on: { renaming: string | null; deleteFlow: DeleteFlow | null; leaving: boolean }): boolean
  /** Whether the box that asked about `flow` is still the one on screen and open when its answer comes. */
  boxStillOpen(now: DeleteFlow | null, flow: DeleteFlow): boolean
}

// Imported statically, so that `vitest related <session-boxes.ts>` reaches these cases.
const boxes = (): Promise<Boxes> => Promise.resolve(sessionBoxes as unknown as Boxes)

const IDS = [sid(1), sid(2), sid(3)]
const flow = (open: boolean): DeleteFlow => ({ ids: IDS, open, working: true, left: 0 })

describe('session-basics 验收 25: what main did not delete comes back to the list, and the box only if it is still open', () => {
  it('session-basics 验收 25: all deleted leaves no box and no notice, open or closed', async () => {
    const { afterDelete } = await boxes()
    for (const open of [true, false]) {
      const now = flow(open)
      expect(afterDelete(now, now, [])).toEqual({ flow: null, notice: null })
    }
  })

  it('session-basics 验收 25: the box still open asks again about the ones left and writes how many', async () => {
    const { afterDelete } = await boxes()
    const now = flow(true)
    const left = [sid(2), sid(3)]
    expect(afterDelete(now, now, left)).toEqual({
      flow: { ids: left, open: true, working: false, left: 2 },
      notice: null,
    })
  })

  it('session-basics 验收 25: a box the user closed stays closed, and a notice says how many are left', async () => {
    const { afterDelete } = await boxes()
    const now = flow(false)
    expect(afterDelete(now, now, [sid(3)])).toEqual({ flow: null, notice: 1 })
  })

  it('session-basics 验收 25: the box that asks again about the ones left still reports to whoever asked, and still knows where it was opened from', async () => {
    const { afterDelete } = await boxes()
    const heard: (readonly string[])[] = []
    const asked: DeleteFlow = {
      ...flow(true),
      onAnswer: (failed) => heard.push(failed),
      from: 'page',
    }
    const again = afterDelete(asked, asked, [sid(2)]).flow
    expect(again?.ids).toEqual([sid(2)])
    expect(again?.onAnswer).toBe(asked.onAnswer)
    expect(again?.from).toBe('page')
    again?.onAnswer?.([])
    expect(heard).toEqual([[]])
  })

  it('session-basics 验收 25: an answer finds its box open only while it is the same box and not closed', async () => {
    const { boxStillOpen } = await boxes()
    const mine = flow(true)
    expect(boxStillOpen(mine, mine)).toBe(true)
    // Closed while the delete went on.
    expect(boxStillOpen(flow(false), mine)).toBe(false)
    // Gone, or another box stands in its place.
    expect(boxStillOpen(null, mine)).toBe(false)
    expect(boxStillOpen({ ids: [sid(9)], open: true, working: false, left: 0 }, mine)).toBe(false)
  })

  it('session-basics 验收 25: another box opened meanwhile is left as it is, the notice speaks', async () => {
    const { afterDelete } = await boxes()
    const mine = flow(false)
    const other: DeleteFlow = { ids: [sid(9)], open: true, working: false, left: 0 }
    expect(afterDelete(other, mine, [sid(1), sid(2)])).toEqual({ flow: other, notice: 2 })
    expect(afterDelete(other, mine, [])).toEqual({ flow: other, notice: null })
    // Nothing stands any more (the user closed a box that was not working): a notice, no box.
    expect(afterDelete(null, mine, [sid(1)])).toEqual({ flow: null, notice: 1 })
  })
})

describe('session-basics 验收 10: the leave question counts as an open box', () => {
  it('session-basics 验收 10: the rename box, the open delete confirmation and the leave question each count', async () => {
    const { boxOpen } = await boxes()
    const none = { renaming: null, deleteFlow: null, leaving: false }
    expect(boxOpen(none)).toBe(false)
    expect(boxOpen({ ...none, renaming: sid(1) })).toBe(true)
    expect(boxOpen({ ...none, deleteFlow: flow(true) })).toBe(true)
    expect(boxOpen({ ...none, leaving: true })).toBe(true)
  })

  it('session-basics 验收 10: a delete the user closed the box on, still running, is not a box', async () => {
    const { boxOpen } = await boxes()
    expect(boxOpen({ renaming: null, deleteFlow: flow(false), leaving: false })).toBe(false)
  })
})
