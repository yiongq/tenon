/**
 * session-basics (docs/features/session-basics) segment 2, review round 1 (CI's e2e of 验收 10): a
 * box opened from a row (rename, delete) is never taken off the page while it is open. The window
 * used to mount it only while it was wanted, so closing it unmounted a Base UI dialog that was still
 * open: its close never ran, and what it had put on the page (an overlay that takes every click)
 * stayed. The window now keeps the box mounted, turns `open` off to close it, and drops it only
 * once the box says it has closed completely. These cases are that rule as the state moves.
 */
import { describe, expect, it } from 'vitest'
import { sid } from './support/session-basics-ui.js'

interface RenameFlow {
  readonly sessionId: string
  readonly open: boolean
  readonly key: number
}
interface DeleteFlow {
  readonly ids: readonly string[]
  readonly open: boolean
  readonly working: boolean
  readonly left: number
  readonly key: number
}
interface Flows {
  openRename(sessionId: string, key: number): RenameFlow
  closeRename(flow: RenameFlow | null): RenameFlow | null
  settleRename(flow: RenameFlow | null): RenameFlow | null
  openDelete(ids: readonly string[], key: number): DeleteFlow
  startDelete(flow: DeleteFlow): DeleteFlow
  closeDelete(flow: DeleteFlow | null): DeleteFlow | null
  settleDelete(flow: DeleteFlow | null): DeleteFlow | null
  deleteAnswered(
    now: DeleteFlow | null,
    started: DeleteFlow,
    failed: readonly string[],
    key: number,
  ): DeleteFlow | null
}

// A variable specifier, so a module that is not there yet fails the cases and not the type check.
const MODULE = '../src/renderer/src/lib/session-dialogs.ts'
const flows = (): Promise<Flows> => import(MODULE) as Promise<Flows>

describe('session-basics 验收 10: closing a box turns it off and keeps it mounted until it has closed', () => {
  it('session-basics 验收 10: closing the rename box keeps it, closed, and only the closed box is dropped', async () => {
    const { openRename, closeRename, settleRename } = await flows()
    const flow = openRename(sid(7), 1)
    expect(flow).toEqual({ sessionId: sid(7), open: true, key: 1 })
    // An open box is not dropped, whatever reports on it.
    expect(settleRename(flow)).toEqual(flow)
    const closed = closeRename(flow)
    expect(closed).toEqual({ sessionId: sid(7), open: false, key: 1 })
    expect(settleRename(closed)).toBeNull()
    expect(closeRename(null)).toBeNull()
    expect(settleRename(null)).toBeNull()
  })

  it('session-basics 验收 10: closing the delete box keeps it, and a delete under way outlives the box', async () => {
    const { openDelete, startDelete, closeDelete, settleDelete } = await flows()
    const flow = openDelete([sid(7)], 1)
    expect(flow).toEqual({ ids: [sid(7)], open: true, working: false, left: 0, key: 1 })
    expect(settleDelete(flow)).toEqual(flow)
    const closed = closeDelete(flow)
    expect(closed).toEqual({ ...flow, open: false })
    expect(settleDelete(closed)).toBeNull()
    // 「正在删除…」, then 「关闭」: the box goes, the delete (and what it will answer to) stays.
    const working = startDelete(flow)
    expect(working).toEqual({ ...flow, working: true })
    const away = closeDelete(working)
    expect(away).toEqual({ ...working, open: false })
    expect(settleDelete(away)).toEqual(away)
    expect(closeDelete(null)).toBeNull()
  })
})

describe('session-basics 验收 25: what main answers to a delete', () => {
  it('session-basics 验收 25: every row deleted closes the open box without dropping it', async () => {
    const { openDelete, startDelete, deleteAnswered } = await flows()
    const started = startDelete(openDelete([sid(1), sid(2)], 1))
    const after = deleteAnswered(started, started, [], 2)
    expect(after).toEqual({ ...started, open: false, working: false })
  })

  it('session-basics 验收 25: a box the user already closed stays closed when the delete is done', async () => {
    const { openDelete, startDelete, closeDelete, deleteAnswered } = await flows()
    const started = startDelete(openDelete([sid(1)], 1))
    const away = closeDelete(started)
    expect(deleteAnswered(away, started, [], 2)).toEqual({
      ...started,
      open: false,
      working: false,
    })
  })

  it('session-basics 验收 25: rows main did not delete are asked about again, in the same box when it is still up', async () => {
    const { openDelete, startDelete, deleteAnswered } = await flows()
    const started = startDelete(openDelete([sid(1), sid(2), sid(3)], 1))
    expect(deleteAnswered(started, started, [sid(2), sid(3)], 2)).toEqual({
      ids: [sid(2), sid(3)],
      open: true,
      working: false,
      left: 2,
      key: 1,
    })
  })

  it('session-basics 验收 25: a box the user closed meanwhile is opened again for the ones left', async () => {
    const { openDelete, startDelete, closeDelete, deleteAnswered } = await flows()
    const started = startDelete(openDelete([sid(1), sid(2)], 1))
    const away = closeDelete(started)
    expect(deleteAnswered(away, started, [sid(2)], 2)).toEqual({
      ids: [sid(2)],
      open: true,
      working: false,
      left: 1,
      key: 2,
    })
    // Nobody has a box at all (it was settled away meanwhile): the same.
    expect(deleteAnswered(null, started, [sid(2)], 2)).toMatchObject({
      open: true,
      left: 1,
      key: 2,
    })
  })

  it('session-basics 验收 25: a box opened for something else meanwhile is not taken over', async () => {
    const { openDelete, startDelete, deleteAnswered } = await flows()
    const started = startDelete(openDelete([sid(1), sid(2)], 1))
    const other = openDelete([sid(9)], 2)
    expect(deleteAnswered(other, started, [sid(2)], 3)).toEqual(other)
    expect(deleteAnswered(other, started, [], 3)).toEqual(other)
  })
})
