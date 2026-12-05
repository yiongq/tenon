/**
 * What may open over the window while something else is already open over it (spec session-basics
 * §改名、归档、删除): the rename box, the delete confirmation and the leave question are modal, and two
 * of them (or one over an open menu) fight over the focus and leave a second layer behind. So a box is
 * only opened by the user's own press, never by an answer arriving later.
 */

/**
 * Where a row's menu was opened: the sidebar's row, or the all-sessions page's. A box opened from a row
 * gives the focus back to that row, and each surface has its own.
 */
export type RowScope = 'sidebar' | 'page'

/** The delete confirmation (and the delete under way behind it, which closing the box leaves running). */
export interface DeleteFlow {
  /** The ids this box asks about; the same array stands for the box until it is done. */
  readonly ids: readonly string[]
  readonly open: boolean
  /** 「删除」 was pressed and main has not answered. */
  readonly working: boolean
  /** How many of the last try main did not delete; the box writes it while it is open. */
  readonly left: number
  /**
   * Whoever asked hears each answer: the ids main did not delete, and whether the box was still open
   * when it came (`boxStillOpen`). A box that asks again about the ones left keeps it, so the asker is
   * told about every try, and only the answers.
   */
  readonly onAnswer?: (failed: readonly string[], boxOpen: boolean) => void
  /** Where the box was opened from; the sidebar's when absent. */
  readonly from?: RowScope
}

/**
 * Whether the box that asked about `flow` is still the one on screen, and open, when its answer comes:
 * the user has not closed it (it asks again about what is left, or ends and hands the focus back).
 */
export function boxStillOpen(now: DeleteFlow | null, flow: DeleteFlow): boolean {
  return now !== null && now.ids === flow.ids && now.open
}

/**
 * What a delete's answer does to the screen. The rows main did not delete are already back in the
 * list. If the box that asked is still open it asks again about those and writes how many; if the
 * user closed it, it stays closed (it would open over whatever they are doing now and take the focus)
 * and `notice` says how many are left, where it takes no focus. Another box opened meanwhile is left
 * as it is.
 */
export function afterDelete(
  now: DeleteFlow | null,
  flow: DeleteFlow,
  failed: readonly string[],
): { readonly flow: DeleteFlow | null; readonly notice: number | null } {
  const same = now !== null && now.ids === flow.ids
  if (failed.length === 0) return { flow: same ? null : now, notice: null }
  if (same && now.open) {
    return {
      flow: {
        ids: failed,
        open: true,
        working: false,
        left: failed.length,
        ...(flow.onAnswer === undefined ? {} : { onAnswer: flow.onAnswer }),
        ...(flow.from === undefined ? {} : { from: flow.from }),
      },
      notice: null,
    }
  }
  return { flow: same ? null : now, notice: failed.length }
}

/** A modal layer is up: a menu does not open and a New Chat is not taken. */
export function boxOpen(on: {
  readonly renaming: string | null
  readonly deleteFlow: DeleteFlow | null
  readonly leaving: boolean
}): boolean {
  return on.renaming !== null || on.deleteFlow?.open === true || on.leaving
}
