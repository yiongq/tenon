export type ConversationPage = 'new' | { readonly sessionId: string }
export type WindowPage = ConversationPage | 'all'
export type HistoryDirection = -1 | 1

export interface WindowHistory {
  readonly entries: readonly WindowPage[]
  readonly position: number
  /** The message area now covered by the list, if the current stop is the list. */
  readonly covered?: ConversationPage
}

export const EMPTY_HISTORY: WindowHistory = { entries: [], position: -1 }

export function conversationPage(history: WindowHistory): ConversationPage {
  const page = history.entries[history.position]
  return page === 'all' ? (history.covered ?? 'new') : (page ?? 'new')
}

export function samePage(left: WindowPage | undefined, right: WindowPage): boolean {
  return typeof left === 'object' && typeof right === 'object'
    ? left.sessionId === right.sessionId
    : left === right
}

/** A different visit from the present page starts a new forward branch. */
export function visit(history: WindowHistory, page: WindowPage): WindowHistory {
  if (samePage(history.entries[history.position], page)) return history
  const entries = [...history.entries.slice(0, history.position + 1), page]
  return arrive(history, entries.length - 1, entries)
}

/** A history traversal keeps the original branch. The list covers whichever conversation is now up. */
export function arrive(
  history: WindowHistory,
  position: number,
  entries = history.entries,
): WindowHistory {
  return entries[position] === 'all'
    ? { entries, position, covered: conversationPage(history) }
    : { entries, position }
}

/** The first stored message promotes the draft, including when the list has just covered it. */
export function establish(history: WindowHistory, sessionId: string): WindowHistory {
  if (conversationPage(history) !== 'new') return history
  const page = { sessionId }
  if (history.entries[history.position] !== 'all') return visit(history, page)
  // The first message belongs to the conversation already under the list. Record it as if its
  // confirmation had arrived before the list covered it, keeping the list and its forward stops.
  return {
    entries: history.entries.toSpliced(history.position, 0, page),
    position: history.position + 1,
    covered: page,
  }
}

export function historyTarget(
  history: WindowHistory,
  direction: HistoryDirection,
  wasDeleted: (sessionId: string) => boolean,
  from = history.position,
): { readonly position: number; readonly page: WindowPage } | null {
  for (let position = from + direction; ; position += direction) {
    const page = history.entries[position]
    if (page === undefined) return null
    if (typeof page !== 'object' || !wasDeleted(page.sessionId)) return { position, page }
  }
}
