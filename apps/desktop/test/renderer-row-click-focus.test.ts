/**
 * row-click-focus (docs/features/row-click-focus) 验收 3: where the keyboard goes when the all-sessions
 * page is put away. `pageCloseFocus` (lib/session-page.ts) is asked once the page has gone, with
 * what the page can see and whether a pointer's press on a row is what put it away. The page on screen
 * is e2e/row-click-focus.spec.ts; how a click is told from a key, and who takes the keyboard when a
 * session is drawn, is test/renderer-composer-focus.test.ts.
 */
import { describe, expect, it } from 'vitest'
import { pageCloseFocus } from '../src/renderer/src/lib/session-page.js'

/** Every state the sidebar can be in when the page goes: a row of the session, 「查看全部」, both, neither. */
const SIDEBARS = [
  { row: true, viewAll: true },
  { row: true, viewAll: false },
  { row: false, viewAll: true },
  { row: false, viewAll: false },
] as const

describe('pageCloseFocus', () => {
  it('row-click-focus 验收 3: a pointer’s press on a row of the page puts the keyboard in the message box, whatever the sidebar has', () => {
    for (const sidebar of SIDEBARS) {
      expect(pageCloseFocus({ ...sidebar, pointer: true })).toBe('composer')
    }
  })

  it('row-click-focus 验收 3: 「返回」 and Esc (no press on a row) still go to the sidebar’s row, else 「查看全部」, else the box', () => {
    // They name no row, so `pointer` is left out: the cases of session-basics 验收 20 are these.
    expect(pageCloseFocus({ row: true, viewAll: true })).toBe('row')
    expect(pageCloseFocus({ row: true, viewAll: false })).toBe('row')
    expect(pageCloseFocus({ row: false, viewAll: true })).toBe('view-all')
    expect(pageCloseFocus({ row: false, viewAll: false })).toBe('composer')
  })

  it('row-click-focus 验收 3: a row opened with the keyboard goes where 「返回」 and Esc go', () => {
    for (const sidebar of SIDEBARS) {
      expect(pageCloseFocus({ ...sidebar, pointer: false })).toBe(pageCloseFocus(sidebar))
    }
    expect(pageCloseFocus({ row: true, viewAll: true, pointer: false })).toBe('row')
    expect(pageCloseFocus({ row: false, viewAll: true, pointer: false })).toBe('view-all')
  })
})
