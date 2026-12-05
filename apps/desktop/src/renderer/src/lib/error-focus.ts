/**
 * Whether the message area's error view takes the keyboard when it is drawn (session-basics §渲染端
 * 「错误边界」). The view comes from data (a run's first words, a read), not from anything the user
 * did, so it takes the keyboard only from what it replaced: the area's own input went with the area,
 * and the focus is then on the page (`body`) or nowhere. Anywhere else (the top bar's title being
 * edited, which saves on blur; a sidebar row; a box that is open) the user is in the middle of
 * something and keeps it. The window's view replaces everything and does not ask.
 *
 * `active` is `document.activeElement` once the view is in the page, so what had the keyboard inside
 * the area is already gone from it.
 */
export function takesFocus(
  active: Element | null,
  page: { readonly body: Element | null; readonly documentElement: Element },
): boolean {
  return active === null || active === page.body || active === page.documentElement
}
