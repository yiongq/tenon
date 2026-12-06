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
