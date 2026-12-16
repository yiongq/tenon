import { CheckIcon, MinusIcon } from 'lucide-react'
import type { JSX } from 'react'
import type { HeaderCheck } from '@/lib/session-select'
import { cn } from '@/lib/utils'

/** Only the mark. The native header input or the row itself owns focus and the checked state. */
export function SessionCheck({
  state,
  testId,
}: {
  state: HeaderCheck
  testId: string
}): JSX.Element {
  return (
    <span
      aria-hidden
      data-testid={testId}
      className={cn(
        'pointer-events-none grid size-4 shrink-0 place-items-center rounded-[4px] peer-focus-visible:ring-2 peer-focus-visible:ring-border-focus peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface-0',
        // Forced colours suppress the shadows that normally draw the box and its focus ring.
        'forced-colors:forced-color-adjust-none forced-colors:[box-shadow:none]! forced-colors:border-solid forced-colors:peer-focus-visible:outline-solid forced-colors:peer-focus-visible:outline-2 forced-colors:peer-focus-visible:outline-offset-2 forced-colors:peer-focus-visible:outline-[Highlight]',
        state === 'none'
          ? 'inset-ring-[1.5px] inset-ring-border-strong group-hover/check:inset-ring-text-muted dark:inset-ring-border-default dark:group-hover/check:inset-ring-border-strong forced-colors:border forced-colors:border-[CanvasText]'
          : 'bg-fill-accent text-text-on-accent forced-colors:border-2 forced-colors:border-[Highlight] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText] forced-colors:[&_svg]:size-3',
      )}
    >
      {state === 'some' && <MinusIcon className="size-3.5" strokeWidth={3} />}
      {state === 'all' && <CheckIcon className="size-3.5" strokeWidth={3} />}
    </span>
  )
}
