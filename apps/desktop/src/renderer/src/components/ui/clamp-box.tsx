import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { focusOpensClamp, needsClamp } from '@/lib/clamp'
import type { ClampRule } from '@/lib/clamp'
import { cn } from '@/lib/utils'

/**
 * A body that stops at one height when it is longer than its rule allows (lib/clamp.ts): the part that
 * is shown fades out at the bottom, and a 「显示更多」 below it opens the rest; 「收起」 puts it back.
 * A body that fits has neither. The body's height is measured (it follows the column's width and the
 * text it holds); the decision is `needsClamp`.
 *
 * Keyboard focus landing in the clipped part opens it: the focused control would otherwise sit where
 * nobody can see it. A click on something in the part that is shown does not (`focusOpensClamp`).
 *
 * `className` and `testId` belong to the part that is clipped; the toggle is the line after it.
 */
export function ClampBox(props: {
  readonly rule: ClampRule
  readonly children: ReactNode
  readonly className?: string
  readonly testId?: string
  readonly toggleClassName?: string
}): JSX.Element {
  const { t } = useTranslation()
  const { rule } = props
  const regionId = useId()
  const body = useRef<HTMLDivElement | null>(null)
  const [tall, setTall] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const measure = useCallback(() => {
    const el = body.current
    if (el !== null) setTall(needsClamp(el.getBoundingClientRect().height, rule))
  }, [rule])
  useLayoutEffect(measure, [measure, props.children])
  useEffect(() => {
    const el = body.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    // A narrower column wraps the same text onto more lines, and a body that is still arriving grows.
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])
  const clipped = tall && !expanded
  return (
    <>
      <div
        id={regionId}
        data-testid={props.testId}
        data-clipped={clipped}
        style={clipped ? { maxHeight: rule.height } : undefined}
        className={cn(props.className, clipped && 'overflow-hidden edge-mask-end')}
        onFocus={(event) => {
          const content = body.current
          if (!clipped || content === null) return
          const focused = event.target as HTMLElement
          const open = focusOpensClamp(
            {
              focusVisible: focused.matches(':focus-visible'),
              elementBottom: focused.getBoundingClientRect().bottom,
              contentTop: content.getBoundingClientRect().top,
            },
            rule,
          )
          if (open) setExpanded(true)
        }}
      >
        <div ref={body}>{props.children}</div>
      </div>
      {tall ? (
        <button
          type="button"
          data-testid="more-toggle"
          aria-expanded={expanded}
          aria-controls={regionId}
          className={cn(
            'self-start font-sans text-micro text-text-secondary underline',
            props.toggleClassName,
          )}
          onClick={() => setExpanded((was) => !was)}
        >
          {expanded ? t('clamp.showLess') : t('clamp.showMore')}
        </button>
      ) : null}
    </>
  )
}
