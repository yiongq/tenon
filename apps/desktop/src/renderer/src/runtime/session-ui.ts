import { createContext, useContext } from 'react'
import type { OpenedBy } from '../lib/composer-focus'
import type { RowScope } from '../lib/session-boxes'
import type { ListRow, MarkPatch } from '../lib/session-list'
import type { HistoryDirection } from '../lib/window-history'
import type { MenuAction } from '../lib/session-menu'
import type { SessionListSnapshot } from './session-list'

export type GroupName = 'pinned' | 'recent'

/** Which groups are folded when the window opens: neither. */
export const INITIAL_FOLDED: Readonly<Record<GroupName, boolean>> = { pinned: false, recent: false }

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
  /** The rename box, the delete confirmation or the leave question is open: a menu does not open over it. */
  readonly boxOpen: boolean
  /** How many sessions a delete whose box was closed did not delete; null when there is nothing to say. */
  readonly notice: number | null
  /** The user closed the notice. */
  dismissNotice(): void
  /** Which of the two groups the user folded (not kept over a restart). */
  readonly folded: Readonly<Record<GroupName, boolean>>
  toggleGroup(group: GroupName): void
  rowOf(sessionId: string): ListRow | undefined
  /**
   * Moves the window to that session: through the leave question when its Run is in progress. `by` is
   * how the press was made (`openedBy`); it decides who takes the keyboard once the session is drawn,
   * and, with the all-sessions page over it, where the focus goes when the page is put away.
   */
  open(sessionId: string, by: OpenedBy): void
  /**
   * Asked by what is drawn for the session just moved to (its row in the sidebar, which is drawn anew
   * for every session, and its message box): how the press that moved there was made, null when
   * something else moved it. Kept until the commit that drew them has run, so every one of them is told.
   */
  arrival(sessionId: string): OpenedBy | null
  /**
   * A menu item or a shortcut: marks at once, or opens the rename box or the delete confirmation.
   * `held`: the keyboard focus was on the row (or its menu open), so it goes to where the row was.
   * `from`: the surface whose row it was, where a box it opens gives the focus back (the sidebar's by default).
   */
  act(action: MenuAction, sessionId: string, held?: boolean, from?: RowScope): void
  /** Renames, after the caller decided the new name changes something (`titleEdit`). */
  rename(sessionId: string, title: string): void
  /** 「重试」 of the list that did not load. */
  retry(): void
  /** The all-sessions page covers the message area (§全部会话页). */
  readonly pageOpen: boolean
  readonly canBack: boolean
  readonly canForward: boolean
  moveInHistory(direction: HistoryDirection): void
  openPage(): void
  closePage(): void
  /** 「新对话」 of the page: through the leave question when a task is running. */
  newChat(): void
  /** Pin, unread, archive for several sessions at once; true when main took all of it. */
  mark(sessionIds: readonly string[], patch: MarkPatch): Promise<boolean>
  /**
   * Opens the delete confirmation for these sessions. `onAnswer` hears each answer to it: the ids
   * main did not delete (none when all went), and whether the box was still open when it came.
   * Closing the box without deleting is no answer. `from` says whose focus the box gives back to (the
   * sidebar's by default).
   */
  askDelete(
    sessionIds: readonly string[],
    onAnswer?: (failed: readonly string[], boxOpen: boolean) => void,
    from?: RowScope,
  ): void
}

const NOT_LOADED: SessionListSnapshot = { status: 'loading', more: 'loading', rows: [] }

/** What a component sees outside `App` (a test's render): an empty list that does nothing. */
const NO_UI: SessionUi = {
  list: NOT_LOADED,
  currentId: '',
  boxOpen: false,
  notice: null,
  dismissNotice: () => {},
  folded: INITIAL_FOLDED,
  toggleGroup: () => {},
  rowOf: () => undefined,
  open: () => {},
  arrival: () => null,
  act: () => {},
  rename: () => {},
  retry: () => {},
  pageOpen: false,
  canBack: false,
  canForward: false,
  moveInHistory: () => {},
  openPage: () => {},
  closePage: () => {},
  newChat: () => {},
  mark: () => Promise.resolve(true),
  askDelete: () => {},
}

export const SessionUiContext = createContext<SessionUi>(NO_UI)

export function useSessionUi(): SessionUi {
  return useContext(SessionUiContext)
}

/**
 * The row of a session on one surface: where focus goes back to once a box opened from it closes, or
 * lands when the row it was on has gone. The page's rows are not the sidebar's, and the sidebar stays
 * usable with the page open, so a box opened from one surface does not take the focus to the other.
 */
export function rowElementOf(sessionId: string, scope: RowScope = 'sidebar'): HTMLElement | null {
  const row = scope === 'page' ? 'sessions-row' : 'session-row'
  return document.querySelector<HTMLElement>(
    `[data-testid="${row}"][data-session-id="${CSS.escape(sessionId)}"]`,
  )
}

/** The first group's name in the sidebar: where the focus goes when no row is left to take it. */
export function firstGroupToggle(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-group] > button')
}

/** The sidebar's 「新对话」: where the focus goes when not even a group name is left to take it. */
export function newChatButton(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="sidebar"] [data-testid="nav-item"]')
}

/** The sidebar's row of the session on screen. */
export function currentRowElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="session-row"][aria-current="page"]')
}

/** The sidebar's 「查看全部」, which opens the all-sessions page. */
export function viewAllButton(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="sidebar-view-all"]')
}

/** The message box of the session on screen. */
export function composerInput(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="composer-input"]')
}

/** The page's 「选择」 button, else the page itself: where its focus lands when the button it was on is gone. */
export function pageFocusTarget(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('[data-testid="sessions-select-toggle"]') ??
    document.querySelector<HTMLElement>('[data-testid="sessions-page"]')
  )
}

/**
 * Whether the focus is on something the end of select mode takes away (a button of the page's select
 * bar), or on nothing: where it would otherwise fall to the page body.
 */
export function focusAtRisk(): boolean {
  const on = document.activeElement
  if (on === null || on === document.body) return true
  const bar = document.querySelector('[data-testid="sessions-select-bar"]')
  return bar !== null && bar.contains(on)
}

/** The page's batch 「删除」 button, while the select bar is there. */
export function batchDeleteButton(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="sessions-batch-delete"]')
}
