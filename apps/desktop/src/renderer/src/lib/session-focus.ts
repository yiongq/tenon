/**
 * Where the keyboard focus goes when the row it is on leaves the sidebar (spec session-basics
 * §行菜单与快捷键, 验收 14): archiving with the keyboard must not drop it on the page body. It stays in
 * the sidebar at the place the row was.
 */

/** The ids of the rows as the sidebar draws them: 「置顶」 then 「最近」; a folded group draws none. */
export function visibleOrder(
  groups: {
    readonly pinned: readonly { readonly sessionId: string }[]
    readonly recent: readonly { readonly sessionId: string }[]
  },
  folded: { readonly pinned: boolean; readonly recent: boolean },
): string[] {
  const ids: string[] = []
  if (!folded.pinned) for (const row of groups.pinned) ids.push(row.sessionId)
  if (!folded.recent) for (const row of groups.recent) ids.push(row.sessionId)
  return ids
}

/** The row the focus goes to once `sessionId` is gone: the one below it, else the one above, else none. */
export function neighborOf(order: readonly string[], sessionId: string): string | null {
  const at = order.indexOf(sessionId)
  if (at < 0) return null
  return order[at + 1] ?? order[at - 1] ?? null
}
