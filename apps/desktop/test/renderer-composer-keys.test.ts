/**
 * A held Enter does not send over and over (components/thread/Composer.tsx `onKeyDown` asks
 * `isHeldSend`): the key repeats while it is down, and only its first press may send or send now. The
 * repeats are swallowed, so they type no new lines into the box the first press emptied either;
 * Shift+Enter is a new line, and stays one while held. The real keys in the real box are in
 * e2e/composer.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import { isHeldSend } from '../src/renderer/src/lib/composer-keys.js'
import type { PressedKey } from '../src/renderer/src/lib/composer-keys.js'

const enter: PressedKey = {
  key: 'Enter',
  repeat: true,
  shiftKey: false,
  metaKey: false,
  ctrlKey: false,
}

describe('isHeldSend', () => {
  it('holds back the repeats of a plain Enter and of Cmd/Ctrl+Enter', () => {
    expect(isHeldSend(enter)).toBe(true)
    expect(isHeldSend({ ...enter, metaKey: true })).toBe(true)
    expect(isHeldSend({ ...enter, ctrlKey: true })).toBe(true)
  })

  it('lets the first press through, to send as it always did', () => {
    expect(isHeldSend({ ...enter, repeat: false })).toBe(false)
    expect(isHeldSend({ ...enter, repeat: false, metaKey: true })).toBe(false)
    expect(isHeldSend({ ...enter, repeat: false, ctrlKey: true })).toBe(false)
  })

  it('leaves Shift+Enter to type new lines while it is held', () => {
    expect(isHeldSend({ ...enter, shiftKey: true })).toBe(false)
  })

  it('holds back Cmd/Ctrl+Shift+Enter like the other sends', () => {
    expect(isHeldSend({ ...enter, shiftKey: true, metaKey: true })).toBe(true)
    expect(isHeldSend({ ...enter, shiftKey: true, ctrlKey: true })).toBe(true)
  })

  it('is about Enter only: a held letter types on', () => {
    expect(isHeldSend({ ...enter, key: 'a' })).toBe(false)
    expect(isHeldSend({ ...enter, key: 'Backspace' })).toBe(false)
  })
})
