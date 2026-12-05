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
 */
import { describe, expect, it } from 'vitest'
import { takesFocus } from '../src/renderer/src/lib/error-focus.js'

/** A stand-in for a DOM element: the decision only compares them. */
const element = (name: string): Element => ({ name }) as unknown as Element

describe('session-basics 验收 29: the message area error view takes the keyboard only from what it replaced', () => {
  const body = element('body')
  const root = element('html')
  const page = { body, documentElement: root }

  it('session-basics 验收 29: nothing has the focus: the view takes it', () => {
    expect(takesFocus(null, page)).toBe(true)
  })

  it('session-basics 验收 29: the focus fell to the page (the input that had it went with the area): the view takes it', () => {
    expect(takesFocus(body, page)).toBe(true)
    expect(takesFocus(root, page)).toBe(true)
  })

  it('session-basics 验收 29: the top bar title being edited, a sidebar row or a box has it: the view leaves it', () => {
    const titleInput = element('app-title-input')
    const sidebarRow = element('session-row')
    const boxButton = element('dialog button')
    expect(takesFocus(titleInput, page)).toBe(false)
    expect(takesFocus(sidebarRow, page)).toBe(false)
    expect(takesFocus(boxButton, page)).toBe(false)
  })

  it('session-basics 验收 29: a page without a body (none yet) takes it from nothing only', () => {
    const headless = { body: null, documentElement: root }
    expect(takesFocus(null, headless)).toBe(true)
    expect(takesFocus(element('anything'), headless)).toBe(false)
  })
})
