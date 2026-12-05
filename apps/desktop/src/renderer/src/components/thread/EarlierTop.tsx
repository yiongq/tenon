import { useAuiState, useThreadViewportStore } from '@assistant-ui/react'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { earlierNote, wantsEarlier } from '@/lib/earlier'
import type { EarlierState } from '@/lib/earlier'
import { useSessionSnapshot, useSessionStore } from '@/runtime/ChatProvider'

/** The message that was topmost in the viewport, and where: what a page joined on must leave alone. */
interface Pin {
  readonly element: HTMLElement
  /** How far its top is below the viewport's top. */
  readonly offset: number
  /** The first message of the thread when the pin was taken: a page joined on changes it. */
  readonly firstId: string | null
}

/**
 * The topmost message: the first whose bottom edge is below the viewport's top (§上翻「视口钉在读之前
 * 视口里最上面那条消息」). Messages are the direct children of the transcript that carry `data-role`.
 */
function topmostOf(viewport: HTMLElement, firstId: string | null): Pin | null {
  const top = viewport.getBoundingClientRect().top
  for (const element of viewport.querySelectorAll<HTMLElement>('[data-role]')) {
    const rect = element.getBoundingClientRect()
    if (rect.bottom > top) return { element, offset: rect.top - top, firstId }
  }
  return null
}

/**
 * The top of a long conversation (session-basics §渲染端 「上翻」, 验收 27 and 28): scrolled to less than
 * one screen from the top, the thread reads the 200 messages before the oldest it has; while that is
 * on its way the first line says so, when it failed it says that and offers 「重试」, and when it is
 * read the message that was topmost stays where it was. Nothing is read once the first message of the
 * conversation is shown. It draws the one line (in the transcript, before its first message) and does
 * the rest from inside the viewport: scrolls to ask, and sets the viewport right after a page joins.
 */
export function EarlierTop(): JSX.Element | null {
  const { t } = useTranslation()
  const store = useSessionStore()
  const { earlier } = useSessionSnapshot()
  const viewportStore = useThreadViewportStore()
  /** The id of the first message the thread draws: it changes when a page is joined on. */
  const firstId = useAuiState((state) => state.thread.messages[0]?.id ?? null)

  const now = useRef({ earlier, firstId })
  useLayoutEffect(() => {
    now.current = { earlier, firstId }
  })
  const pin = useRef<Pin | null>(null)
  /**
   * A read has started and its page is not in the thread yet. The store says `idle` a moment before
   * the thread draws the page (assistant-ui takes the new messages on in a later render), and a
   * scroll event that lands in that gap would see a viewport near the top and ask for the next page.
   */
  const joining = useRef(false)

  /** Takes the pin, then reads the page: the thread is where it is when the read starts. */
  const read = useCallback(() => {
    const viewport = viewportStore.getState().element.viewport
    pin.current = viewport === null ? null : topmostOf(viewport, now.current.firstId)
    joining.current = true
    void store.loadEarlier()
  }, [store, viewportStore])

  useEffect(() => {
    const viewport = viewportStore.getState().element.viewport
    if (viewport === null) return
    const near = (state: EarlierState): boolean =>
      wantsEarlier({
        earlier: state,
        scrollTop: viewport.scrollTop,
        clientHeight: viewport.clientHeight,
      })
    let frame: number | null = null
    const onScroll = (): void => {
      const { earlier: state, firstId: first } = now.current
      // Scrolled again while the page is on its way: it is joined on where the user is by then.
      if (state === 'loading') {
        pin.current = topmostOf(viewport, first)
        return
      }
      // A read that has started has its page on the way to the thread: the viewport is not yet where
      // it will be. And not in this event: the thread's own scroll handling must see it first (it
      // decides whether the thread keeps following the bottom), before the line above the first
      // message changes the page and its resize handler runs.
      if (joining.current || frame !== null || !near(state)) return
      frame = requestAnimationFrame(() => {
        frame = null
        if (!joining.current && near(now.current.earlier)) read()
      })
    }
    viewport.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      viewport.removeEventListener('scroll', onScroll)
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [viewportStore, read])

  // The page is in the thread (the first message is another one): its height is above the pinned
  // message now, so the viewport moves down by what the message moved, and no more — the browser may
  // have held the place by itself already, in which case nothing moves.
  useLayoutEffect(() => {
    const taken = pin.current
    if (taken === null || taken.firstId === firstId) return
    pin.current = null
    joining.current = false
    const viewport = viewportStore.getState().element.viewport
    if (viewport === null || !taken.element.isConnected) return
    const moved =
      taken.element.getBoundingClientRect().top -
      viewport.getBoundingClientRect().top -
      taken.offset
    if (moved !== 0) viewport.scrollTop += moved
  }, [firstId, viewportStore])

  // A read that brought no page (it failed, or there was nothing before) has nothing to join.
  useEffect(() => {
    if (earlier === 'failed' || earlier === 'start') joining.current = false
  }, [earlier])

  const note = earlierNote(earlier)
  if (note === 'loading') {
    return (
      <output
        data-testid="earlier-loading"
        className="block text-center font-sans text-micro text-text-muted"
      >
        {t('thread.earlierLoading')}
      </output>
    )
  }
  if (note === 'failed') {
    return (
      <div
        data-testid="earlier-failed"
        role="alert"
        className="flex items-center justify-center gap-2"
      >
        <p className="font-sans text-micro text-text-muted">{t('thread.earlierFailed')}</p>
        <Button
          variant="ghost"
          size="sm"
          data-testid="earlier-retry"
          onClick={read}
          className="font-sans text-ui"
        >
          {t('thread.earlierRetry')}
        </Button>
      </div>
    )
  }
  return null
}
