/** What `isHeldSend` reads of a key press (a `KeyboardEvent` has all of it). */
export interface PressedKey {
  readonly key: string
  readonly repeat: boolean
  readonly shiftKey: boolean
  readonly metaKey: boolean
  readonly ctrlKey: boolean
}

/**
 * An Enter that is only the key being held down: the operating system repeats the key press, and a
 * message box must not send, or send now, once for every repeat. The first press sends; the repeats
 * are swallowed by the caller (default prevented), so they do not type new lines into the emptied
 * box either. Shift+Enter is a new line and keeps being one while held; with Cmd or Ctrl as well it is
 * the send of the message box's own handler, so it is held like the rest.
 */
export function isHeldSend(press: PressedKey): boolean {
  return (
    press.key === 'Enter' && press.repeat && (!press.shiftKey || press.metaKey || press.ctrlKey)
  )
}
