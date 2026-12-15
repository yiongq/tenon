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
        state === 'none'
          ? 'inset-ring-[1.5px] inset-ring-border-strong group-hover/check:inset-ring-text-muted dark:inset-ring-border-default dark:group-hover/check:inset-ring-border-strong'
          : 'bg-fill-accent text-text-on-accent',
      )}
    >
      {state === 'some' && <MinusIcon className="size-3.5" strokeWidth={3} />}
      {state === 'all' && <CheckIcon className="size-3.5" strokeWidth={3} />}
    </span>
  )
}
