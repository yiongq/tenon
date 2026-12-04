/**
 * session-basics (docs/features/session-basics) segment 2, 验收 26: when a session becomes unread and
 * when it is read again (`lib/unread.ts`). The spec's rule: a root session's Run ending (done, error,
 * or stopped to wait for an approval) marks it unread when the window has no focus, when the message
 * area shows another session, or when the all-sessions page is open over it; it is marked read when
 * the user opens it in a window that has focus, or when the window returns to the foreground with it
 * on show; a session marked unread by hand while it is on show stays unread until the next open or
 * return; and nothing is sent for a session that is read already.
 *
 * Written from §渲染端「未读、上翻、错误边界」 alone. The function is asked in the shape support/
 * session-basics-ui.ts gives it (an event, the window's view, the one `session.mark` it calls for or
 * null); the spec names no function. Every case writes out its window and the mark it expects.
 * What happens on screen is the e2e half (e2e/session-basics-sidebar.spec.ts, the unread cases).
 */
import { describe, expect, it } from 'vitest'
import { sid, unreadOf } from './support/session-basics-ui.js'
import type { UnreadView } from './support/session-basics-ui.js'

const A = sid(1)
const B = sid(2)

/** A window with focus whose message area shows A and no all-sessions page: the quiet case. */
const WATCHING: UnreadView = { focused: true, shown: A, listOpen: false, unread: [] }

describe('session-basics 验收 26: unread is set when a run ends unseen and cleared on open or focus', () => {
  it('session-basics 验收 26: a Run that ends in a window with no focus marks its session unread, once', async () => {
    expect(
      await unreadOf({ type: 'run-ended', sessionId: A }, { ...WATCHING, focused: false }),
    ).toEqual({
      sessionId: A,
      unread: true,
    })
  })

  it('session-basics 验收 26: a Run that ends while the message area shows another session marks the ended session unread', async () => {
    expect(await unreadOf({ type: 'run-ended', sessionId: B }, WATCHING)).toEqual({
      sessionId: B,
      unread: true,
    })
  })

  it('session-basics 验收 26: a Run that ends while the all-sessions page covers its session marks it unread', async () => {
    expect(
      await unreadOf({ type: 'run-ended', sessionId: A }, { ...WATCHING, listOpen: true }),
    ).toEqual({
      sessionId: A,
      unread: true,
    })
  })

  it('session-basics 验收 26: a Run that ends in a focused window on its own session, with nothing over it, calls nothing', async () => {
    expect(await unreadOf({ type: 'run-ended', sessionId: A }, WATCHING)).toBeNull()
  })

  it('session-basics 验收 26: opening an unread session in a focused window marks it read', async () => {
    expect(
      await unreadOf({ type: 'opened', sessionId: B }, { ...WATCHING, shown: B, unread: [B] }),
    ).toEqual({ sessionId: B, unread: false })
  })

  it('session-basics 验收 26: opening a session that is read already sends nothing', async () => {
    expect(
      await unreadOf({ type: 'opened', sessionId: B }, { ...WATCHING, shown: B, unread: [A] }),
    ).toBeNull()
    expect(await unreadOf({ type: 'opened', sessionId: B }, { ...WATCHING, shown: B })).toBeNull()
  })

  it('session-basics 验收 26: opening an unread session in a window with no focus leaves it unread', async () => {
    expect(
      await unreadOf(
        { type: 'opened', sessionId: B },
        { focused: false, shown: B, listOpen: false, unread: [B] },
      ),
    ).toBeNull()
  })

  it('session-basics 验收 26: the window coming back to the foreground marks the session on show read', async () => {
    expect(await unreadOf({ type: 'returned' }, { ...WATCHING, unread: [A] })).toEqual({
      sessionId: A,
      unread: false,
    })
  })

  it('session-basics 验收 26: coming back to the foreground changes nothing when the session on show is read, or when another one is unread', async () => {
    expect(await unreadOf({ type: 'returned' }, WATCHING)).toBeNull()
    // B is unread but the message area shows A: B is not looked at, so it stays unread.
    expect(await unreadOf({ type: 'returned' }, { ...WATCHING, unread: [B] })).toBeNull()
  })

  it('session-basics 验收 26: coming back to the foreground with the all-sessions page open reads nothing: the message area is covered', async () => {
    expect(
      await unreadOf({ type: 'returned' }, { ...WATCHING, listOpen: true, unread: [A] }),
    ).toBeNull()
  })

  it('session-basics 验收 26: a session marked unread by hand while it is on show stays unread through a Run that ends meanwhile, until the next open or return', async () => {
    const view: UnreadView = { ...WATCHING, unread: [A] }
    // It is on show in a focused window: its Run ending neither reads it nor marks it again.
    expect(await unreadOf({ type: 'run-ended', sessionId: A }, view)).toBeNull()
    // The next time the window returns, or it is opened again, it is read.
    expect(await unreadOf({ type: 'returned' }, view)).toEqual({ sessionId: A, unread: false })
    expect(await unreadOf({ type: 'opened', sessionId: A }, view)).toEqual({
      sessionId: A,
      unread: false,
    })
  })
})
