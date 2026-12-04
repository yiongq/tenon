/**
 * When a session becomes unread and when it is read again (session-basics §渲染端 「未读」). The
 * window decides, because it alone knows whether it has the focus and what the message area shows;
 * main only stores the mark.
 */
export type UnreadEvent =
  /**
   * A root session's Run ended (done, error, or stopped to wait for an approval). `userStopped`: the
   * user stopped it themselves (leaving through 「停止任务」): they were there, so it is not news.
   */
  | { readonly type: 'run-ended'; readonly sessionId: string; readonly userStopped?: boolean }
  /** The user opened this session (the message area shows it now). */
  | { readonly type: 'opened'; readonly sessionId: string }
  /** The window came back to the foreground. */
  | { readonly type: 'returned' }

/** What the window looks like when it happens. */
export interface UnreadView {
  /** The window has the focus. */
  readonly focused: boolean
  /** The session the message area shows. */
  readonly shown: string
  /** The all-sessions page is open over the message area. */
  readonly listOpen: boolean
  /** The ids of the sessions that are unread now. */
  readonly unread: ReadonlySet<string>
}

/** The one `session.mark` an event asks for; `unread` is the value to set. */
export interface UnreadMark {
  readonly sessionId: string
  readonly unread: boolean
}

/**
 * The one mark the event calls for, or null for none. A Run that ends where nobody is looking (no
 * focus, another session on show, the all-sessions page over it) marks its session unread; opening an
 * unread session in a window that has the focus, or the window coming back with it on show, reads it.
 * A mark that would not change anything is not asked for, so a session marked unread by hand while it
 * is on show stays so until the next open or return.
 */
export function unreadAction(event: UnreadEvent, view: UnreadView): UnreadMark | null {
  switch (event.type) {
    case 'run-ended': {
      if (event.userStopped === true) return null
      const seen = view.focused && view.shown === event.sessionId && !view.listOpen
      if (seen || view.unread.has(event.sessionId)) return null
      return { sessionId: event.sessionId, unread: true }
    }
    case 'opened':
      return view.focused && view.unread.has(event.sessionId)
        ? { sessionId: event.sessionId, unread: false }
        : null
    case 'returned':
      return !view.listOpen && view.unread.has(view.shown)
        ? { sessionId: view.shown, unread: false }
        : null
  }
}
