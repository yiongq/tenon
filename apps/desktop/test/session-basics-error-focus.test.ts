/**
 * session-basics (docs/features/session-basics) 验收 29, whose keyboard the message area's error view
 * takes. The view is drawn by data (a run's first words), not by anything the user did, so it takes
 * the keyboard only from what it replaced: the area's own input went with the area, and the focus is
 * on the page or nowhere. Anywhere else (the top bar's title being edited, a sidebar row, a box that
 * is open) the user is in the middle of something and keeps it (§渲染端 「错误边界」). The window's
 * view, which replaces everything, always takes it and is not asked.
 *
 * The decision is `takesFocus(active, page)` of `lib/error-focus.ts`: `active` is
 * `document.activeElement` when the view has been drawn, `page` the document. That the view really
 * asks it, and that the heading lands where it should, needs a page and is in
 * e2e/session-basics-errors.spec.ts.
 *
 * A variable specifier, so a module that does not exist yet fails the cases that load it and not the
 * type check.
 */
import { describe, expect, it } from 'vitest'

const LIB_FOCUS = '../src/renderer/src/lib/error-focus.ts'

interface Page {
  readonly body: object | null
  readonly documentElement: object
}
type TakesFocus = (active: object | null, page: Page) => boolean

async function takesFocus(active: object | null, page: Page): Promise<boolean> {
  const loaded = (await import(LIB_FOCUS)) as { takesFocus?: unknown }
  if (typeof loaded.takesFocus !== 'function')
    throw new Error(`${LIB_FOCUS} does not export takesFocus`)
  return (loaded.takesFocus as TakesFocus)(active, page)
}

describe('session-basics 验收 29: the message area error view takes the keyboard only from what it replaced', () => {
  const body = { name: 'body' }
  const root = { name: 'html' }
  const page: Page = { body, documentElement: root }

  it('session-basics 验收 29: nothing has the focus: the view takes it', async () => {
    expect(await takesFocus(null, page)).toBe(true)
  })

  it('session-basics 验收 29: the focus fell to the page (the input that had it went with the area): the view takes it', async () => {
    expect(await takesFocus(body, page)).toBe(true)
    expect(await takesFocus(root, page)).toBe(true)
  })

  it('session-basics 验收 29: the top bar title being edited, a sidebar row or a box has it: the view leaves it', async () => {
    const titleInput = { name: 'app-title-input' }
    const sidebarRow = { name: 'session-row' }
    const boxButton = { name: 'dialog button' }
    expect(await takesFocus(titleInput, page)).toBe(false)
    expect(await takesFocus(sidebarRow, page)).toBe(false)
    expect(await takesFocus(boxButton, page)).toBe(false)
  })

  it('session-basics 验收 29: a page without a body (none yet) takes it from nothing only', async () => {
    const headless: Page = { body: null, documentElement: root }
    expect(await takesFocus(null, headless)).toBe(true)
    expect(await takesFocus({ name: 'anything' }, headless)).toBe(false)
  })
})
