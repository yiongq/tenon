/**
 * Where the keyboard lands when the message box is drawn (the window opening, a new conversation,
 * another session; components/thread/Composer.tsx asks `composerMayTakeFocus` once, on mount): on the
 * box, but only from nothing. What already holds the focus (a sidebar row a press moved it to, an
 * approval card, the top bar's title or a rename field being typed in, any other input) keeps it, and
 * so do an open dialog or menu and the all-sessions page. That the box really asks, and that the
 * focus lands, needs a window and is in e2e/composer.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import { composerMayTakeFocus, focusSceneOf } from '../src/renderer/src/lib/composer-focus.js'
import type { FocusScene, PageFocus } from '../src/renderer/src/lib/composer-focus.js'

const calm: FocusScene = { idle: true, popupOpen: false, pageOpen: false }

describe('composerMayTakeFocus', () => {
  it('takes the keyboard from nothing', () => {
    expect(composerMayTakeFocus(calm)).toBe(true)
  })

  it('leaves it to whatever holds it: a row, a card, a field', () => {
    expect(composerMayTakeFocus({ ...calm, idle: false })).toBe(false)
  })

  it('leaves it to an open dialog or menu, even before its own focus has moved in', () => {
    expect(composerMayTakeFocus({ ...calm, popupOpen: true })).toBe(false)
  })

  it('leaves it to the all-sessions page, whose own rules say where the focus goes', () => {
    expect(composerMayTakeFocus({ ...calm, pageOpen: true })).toBe(false)
  })
})

/** A stand-in for a DOM element: the decision only compares them. */
const element = (name: string): Element => ({ name }) as unknown as Element

/** A stand-in for the page: the elements are only compared, and a selector answers by what it names. */
function pageWith(on: {
  /** `page`: the focus fell to the page itself. */
  readonly active: 'page' | null | { readonly name: string }
  readonly popup?: boolean
  readonly sessions?: boolean
}): PageFocus {
  const body = element('body')
  return {
    body,
    documentElement: element('html'),
    activeElement:
      on.active === 'page' ? body : on.active === null ? null : element(on.active.name),
    querySelector: (selector: string) => {
      if (selector.includes('sessions-page')) return on.sessions === true ? {} : null
      if (selector.includes('role="dialog"')) return on.popup === true ? {} : null
      return null
    },
  }
}

describe('focusSceneOf', () => {
  it('is idle when the focus is on the page or on nothing, and not when an element has it', () => {
    expect(focusSceneOf(pageWith({ active: null })).idle).toBe(true)
    expect(focusSceneOf(pageWith({ active: 'page' })).idle).toBe(true)
    expect(focusSceneOf(pageWith({ active: { name: 'session-row' } })).idle).toBe(false)
  })

  it('sees an open popup and the all-sessions page', () => {
    expect(focusSceneOf(pageWith({ active: null, popup: true }))).toEqual({
      idle: true,
      popupOpen: true,
      pageOpen: false,
    })
    expect(focusSceneOf(pageWith({ active: null, sessions: true }))).toEqual({
      idle: true,
      popupOpen: false,
      pageOpen: true,
    })
  })

  it('does not count a popup that Base UI marks closed (its closing transition) as open', () => {
    // The selector itself says it: a dialog or menu that carries `data-closed` is on its way out.
    let asked = ''
    const page: PageFocus = {
      body: element('body'),
      documentElement: element('html'),
      activeElement: null,
      querySelector: (selector: string) => {
        if (selector.includes('role="dialog"')) asked = selector
        return null
      },
    }
    focusSceneOf(page)
    expect(asked).toContain(':not([data-closed])')
    expect(asked).toContain('role="menu"')
    expect(asked).toContain('role="alertdialog"')
  })
})
