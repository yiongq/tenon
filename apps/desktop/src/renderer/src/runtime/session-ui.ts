import { createContext, useContext } from 'react'
import type { ListRow } from '../lib/session-list'
import type { MenuAction } from '../lib/session-menu'
import type { SessionListSnapshot } from './session-list'

export type GroupName = 'pinned' | 'recent'

/**
 * What the sidebar and the top bar need of the session list (spec session-basics §渲染端): the rows
 * read so far, the session on screen, and what the user can do to a row. `App` owns the list and the
 * dialogs the actions open, above the shell that remounts with every session, so none of this is lost
 * when the window moves from one session to another.
 */
export interface SessionUi {
  readonly list: SessionListSnapshot
  /** The session the message area shows. */
  readonly currentId: string
  /** The rename box or the delete confirmation is open: a menu does not open over it. */
  readonly boxOpen: boolean
  /** Which of the two groups the user folded (not kept over a restart). */
  readonly folded: Readonly<Record<GroupName, boolean>>
  toggleGroup(group: GroupName): void
  rowOf(sessionId: string): ListRow | undefined
  /** Moves the window to that session: through the leave question when its Run is in progress. */
  open(sessionId: string): void
  /** A menu item or a shortcut: marks at once, or opens the rename box or the delete confirmation. */
  act(action: MenuAction, sessionId: string): void
  /** Renames, after the caller decided the new name changes something (`titleEdit`). */
  rename(sessionId: string, title: string): void
  /** 「重试」 of the list that did not load. */
  retry(): void
}

const NOT_LOADED: SessionListSnapshot = { status: 'loading', more: 'loading', rows: [] }

/** What a component sees outside `App` (a test's render): an empty list that does nothing. */
const NO_UI: SessionUi = {
  list: NOT_LOADED,
  currentId: '',
  boxOpen: false,
  folded: { pinned: false, recent: false },
  toggleGroup: () => {},
  rowOf: () => undefined,
  open: () => {},
  act: () => {},
  rename: () => {},
  retry: () => {},
}

export const SessionUiContext = createContext<SessionUi>(NO_UI)

export function useSessionUi(): SessionUi {
  return useContext(SessionUiContext)
}

/** The `data-session-id` of a row: where focus goes back to once a dialog opened from it closes. */
export function rowElementOf(sessionId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-session-id="${CSS.escape(sessionId)}"]`)
}
