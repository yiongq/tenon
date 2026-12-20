import { ThreadPrimitive } from '@assistant-ui/react'
import { ArrowDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { JSX, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useSessionSnapshot } from '@/runtime/ChatProvider'
import { isFarFromEnd } from '@/lib/scroll-latest'

/**
 * 「回到最新」: a round arrow centred over the top edge of the composer, on the transcript. It takes
 * no room of its own (it is positioned against the composer's column, so the thread above and the
 * box below are where they were without it), and it is there only while the viewport is well away
 * from the end (lib/scroll-latest.ts): otherwise it is `disabled` and invisible, so it can be neither
 * clicked nor focused, and it fades in and out between the two.
 *
 * Whether the thread follows its end, and what lets go of it, is assistant-ui's
 * `ThreadPrimitive.ScrollToBottom` and its viewport; this adds only the distance rule and the look.
 * The `disabled` it already had at the very end is what keeps it off there.
 */
export function ScrollToLatest(props: {
  readonly viewport: RefObject<HTMLElement | null>
}): JSX.Element {
  const { t } = useTranslation()
  const { viewport } = props
  const { pending, pendingRead } = useSessionSnapshot()
  const question = pending?.waitKind === 'question' && pendingRead !== 'failed' ? pending : null
  const [outside, setOutside] = useState<HTMLElement | null>(null)
  const [far, setFar] = useState(false)
  useEffect(() => {
    const el = viewport.current
    if (el === null) return undefined
    const update = (): void => {
      setFar(isFarFromEnd(el))
      const card = question && el.querySelector<HTMLElement>('[data-testid="ask-widget"]')
      if (!card) {
        setOutside(null)
        return
      }
      const view = el.getBoundingClientRect()
      const rect = card.getBoundingClientRect()
      setOutside(rect.bottom <= view.top || rect.top >= view.bottom ? card : null)
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    // The thread grows or the window changes shape without a scroll event: the distance moves anyway.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(el)
    if (el.firstElementChild !== null) observer?.observe(el.firstElementChild)
    // The call can arrive after approval.current and a page change can move the card.
    const changes = question ? new MutationObserver(update) : null
    changes?.observe(el, { childList: true, subtree: true })
    return () => {
      changes?.disconnect()
      el.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [viewport, question])
  if (question && outside?.isConnected) {
    return (
      <button
        type="button"
        data-testid="ask-return"
        className="absolute inset-x-0 bottom-full mx-auto mb-2 flex h-9 w-fit items-center gap-2 rounded-pill border border-fill-warning bg-surface-0 px-3 font-sans text-ui-sm text-text-primary shadow-sm focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => {
          const heading = outside.querySelector<HTMLElement>('[data-testid="ask-question"]')
          heading?.scrollIntoView({ block: 'center' })
          heading?.focus({ preventScroll: true })
        }}
      >
        <span aria-hidden className="size-1.5 rounded-pill bg-fill-warning" />
        {t('ask.needsYou')}
      </button>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <ThreadPrimitive.ScrollToBottom
            data-testid="scroll-to-bottom"
            aria-label={t('thread.scrollToBottom')}
            disabled={!far}
            className="absolute inset-x-0 bottom-full mx-auto mb-2 flex size-8 items-center justify-center rounded-pill border border-border-default bg-surface-0 text-text-secondary shadow-sm transition-[opacity,visibility] duration-[var(--t-dur-snap)] outline-none hover:bg-surface-1 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:invisible disabled:opacity-0"
          />
        }
      >
        <ArrowDown aria-hidden className="size-4" />
      </TooltipTrigger>
      <TooltipContent>{t('thread.scrollToBottom')}</TooltipContent>
    </Tooltip>
  )
}
