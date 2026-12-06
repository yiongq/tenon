/**
 * When 「回到最新」 shows: the viewport is more than `FAR_FROM_END_PX` from the end of the thread. A
 * few lines up is still reading the end; the button is for having gone somewhere else. Presentation
 * only: following the end and letting go of it are assistant-ui's, and do not read this.
 */
export const FAR_FROM_END_PX = 200

export interface ScrollMetrics {
  readonly scrollHeight: number
  readonly clientHeight: number
  readonly scrollTop: number
}

/** What is left below the visible part, in px. */
export function distanceFromEnd(metrics: ScrollMetrics): number {
  return metrics.scrollHeight - metrics.clientHeight - metrics.scrollTop
}

export function isFarFromEnd(metrics: ScrollMetrics): boolean {
  return distanceFromEnd(metrics) > FAR_FROM_END_PX
}
