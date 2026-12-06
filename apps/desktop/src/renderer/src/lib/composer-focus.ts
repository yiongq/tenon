import { takesFocus } from './error-focus'

/**
 * Whether a message box that has just been drawn takes the keyboard. It is drawn whenever the window
 * shows a session afresh (the window opening, a new conversation, another session: the provider that
 * holds it is keyed by the session), so this is the one place that decides where the keyboard lands
 * then. It lands on the message box only from nothing: the user is about to type, and the box is
 * where the next thing typed belongs. Anything that already holds it keeps it (a sidebar row a press
 * moved the focus to, an approval card, the top bar's title or a rename field being typed in, any
 * other input), and so does whatever owns it by being open.
 *
 * How the session was opened (`OpenedBy`) is the one thing that tells two presses of a row apart.
 * A pointer's press (a click, a tap) is a user who now wants to write: the box takes the keyboard by
 * the rule above. A key on a focused row (Enter, Space) is a user who is working the list with single
 * keys (U, P, R, A, D): the new current row takes the keyboard, and the box leaves it to the row.
 */
export interface FocusScene {
  /** Nothing holds the focus: it is on the page itself, or on nothing (`takesFocus`). */
  readonly idle: boolean
  /** A dialog or a menu is open: Base UI moves its focus in a moment after it opens, and it is theirs. */
  readonly popupOpen: boolean
  /** The all-sessions page covers the message area: its focus goes where `pageCloseFocus` says. */
  readonly pageOpen: boolean
}

/**
 * Dialogs and menus that are open. Base UI keeps a popup in the page while it plays its closing
 * transition and marks it `data-closed` then: one that is going away owns nothing.
 */
const OPEN_POPUP = ':is([role="dialog"], [role="alertdialog"], [role="menu"]):not([data-closed])'

/** How the press that opened a session was made; see the top of this file. */
export type OpenedBy = 'pointer' | 'keyboard'

/**
 * A click event's `detail` is its click count: 1 or more for a press of a pointer, 0 for the click that
 * a key or an assistive technology makes. A row's own Enter and Space are keys and say so themselves.
 */
export function openedBy(clickDetail: number): OpenedBy {
  return clickDetail === 0 ? 'keyboard' : 'pointer'
}

/**
 * `opened`: how a row opened the session this box is drawn for; null for any other way in (the window
 * opening, a new conversation, the banner's 「回去」), which follows the rule alone.
 */
export function composerMayTakeFocus(scene: FocusScene, opened: OpenedBy | null = null): boolean {
  if (opened === 'keyboard') return false
  return scene.idle && !scene.popupOpen && !scene.pageOpen
}

/** The part of the page `focusSceneOf` reads (a `Document` has all of it). */
export interface PageFocus {
  readonly body: Element | null
  readonly documentElement: Element
  readonly activeElement: Element | null
  querySelector(selectors: string): unknown
}

/** What the page looks like now, for `composerMayTakeFocus`. */
export function focusSceneOf(page: PageFocus): FocusScene {
  return {
    idle: takesFocus(page.activeElement, page),
    popupOpen: page.querySelector(OPEN_POPUP) !== null,
    pageOpen: page.querySelector('[data-testid="sessions-page"]') !== null,
  }
}
