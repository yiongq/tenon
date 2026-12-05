/**
 * The top of a long conversation (session-basics §渲染端 「上翻」): a window opens on the last 200
 * messages, and the page before them is read when the thread is scrolled up to it.
 *
 * `earlier` is the store's word for where that stands: `idle` (a full page is shown, there may be more
 * before it), `loading` (the read is on its way), `failed` (it did not come back, 「重试」 reads it
 * again), `start` (the first message is shown, nothing is left to read).
 */
export type EarlierState = 'idle' | 'loading' | 'failed' | 'start'

/** How the thread's viewport sits: how far its top is from the top of the thread, and one screen. */
export interface TopOfThread {
  readonly earlier: EarlierState
  readonly scrollTop: number
  readonly clientHeight: number
}

/**
 * Whether the thread asks for the page before it now: only while nothing is on its way or failed (a
 * failed read waits for 「重试」, it is never tried again by scrolling) and less than one screen is
 * left above the viewport. A screen is the unit, not a number of pixels.
 */
export function wantsEarlier(top: TopOfThread): boolean {
  return top.earlier === 'idle' && top.scrollTop < top.clientHeight
}

/** What stands at the top of the thread: while the page is read, or when it was not; else nothing. */
export function earlierNote(earlier: EarlierState): 'loading' | 'failed' | null {
  return earlier === 'loading' || earlier === 'failed' ? earlier : null
}
