/**
 * When a body that may run long stops at a fixed height with a 「显示更多」 beside it (a long message
 * of the user's, the open text of a thinking block): taller than `threshold` px, it shows the first
 * `height` px of itself, fading out. Below it the body is shown whole and has no toggle, so a body
 * only a little past the height never hides a few lines behind a button.
 */
export interface ClampRule {
  readonly threshold: number
  readonly height: number
}

export const USER_MESSAGE_CLAMP: ClampRule = { threshold: 300, height: 200 }
export const THINKING_CLAMP: ClampRule = { threshold: 240, height: 200 }

/** The decision, apart from the measuring: `contentHeight` is the body's own height, clipped or not. */
export function needsClamp(contentHeight: number, rule: ClampRule): boolean {
  return contentHeight > rule.threshold
}

/**
 * Whether focus that has just landed inside a clipped body should open it: only the keyboard (the
 * element matches `:focus-visible`) and only when the element reaches below the part that is shown,
 * so a control in the folded-away part is not left where nobody can see it. A click on a link or
 * button in the part already shown, or a Tab onto one there, leaves the body as it is.
 * `elementBottom` and `contentTop` are viewport coordinates (`getBoundingClientRect()`), the second
 * being the top of the body's content, not of the clipped box: the browser may scroll the box to
 * bring the focused element into view, which moves the content and not the box.
 */
export function focusOpensClamp(
  focus: {
    readonly focusVisible: boolean
    readonly elementBottom: number
    readonly contentTop: number
  },
  rule: ClampRule,
): boolean {
  return focus.focusVisible && focus.elementBottom - focus.contentTop > rule.height
}
