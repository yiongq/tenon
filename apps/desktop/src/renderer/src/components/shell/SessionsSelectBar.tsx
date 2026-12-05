import { ArchiveIcon, ArchiveRestoreIcon, MailIcon, PinIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { BatchAction, BatchButton, HeaderCheck } from '@/lib/session-select'
import { cn } from '@/lib/utils'

const ICON = {
  pin: PinIcon,
  'mark-unread': MailIcon,
  archive: ArchiveIcon,
  unarchive: ArchiveRestoreIcon,
  delete: Trash2Icon,
} as const

const LABEL = {
  pin: 'session.menu.pin',
  'mark-unread': 'session.menu.markUnread',
  archive: 'session.menu.archive',
  unarchive: 'session.menu.unarchive',
  delete: 'session.menu.delete',
} as const

/**
 * What select mode puts where the tabs were (spec session-basics §全部会话页 「多选」): the header box
 * (empty, half or full over the rows drawn), 「N 项已选」, a row of icon buttons that cannot be pressed
 * while nothing is ticked, and × to leave. The count is every row ticked, the ones a search hides too.
 */
export function SessionsSelectBar(props: {
  readonly count: number
  readonly check: HeaderCheck
  readonly buttons: readonly BatchButton[]
  readonly onToggleAll: () => void
  readonly onBatch: (action: BatchAction) => void
  readonly onExit: () => void
}): JSX.Element {
  const { t } = useTranslation()
  const box = useRef<HTMLInputElement>(null)
  // `indeterminate` is a property of the element, not an attribute; a press on the box resets it. Set
  // before the browser paints, so that what is read right after the press is the new state.
  useLayoutEffect(() => {
    if (box.current !== null) box.current.indeterminate = props.check === 'some'
  })
  return (
    <div data-testid="sessions-select-bar" className="flex ctl-h items-center gap-2 px-3">
      <input
        ref={box}
        type="checkbox"
        data-testid="sessions-select-all"
        aria-label={t('session.page.selectAll')}
        checked={props.check === 'all'}
        onChange={props.onToggleAll}
        className="size-4 shrink-0 accent-primary"
      />
      <output
        data-testid="sessions-select-count"
        className="min-w-0 flex-1 truncate font-sans text-ui text-text-primary"
      >
        {t('session.page.selected', { count: props.count })}
      </output>
      {props.buttons.map((button) => {
        const Icon = ICON[button.action]
        const label = t(LABEL[button.action])
        return (
          <Tooltip key={button.action}>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  data-testid={`sessions-batch-${button.action}`}
                  aria-label={label}
                  disabled={!button.enabled}
                  onClick={() => props.onBatch(button.action)}
                  className={cn(button.action === 'delete' && 'text-text-danger')}
                />
              }
            >
              <Icon />
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        )
      })}
      <Button
        variant="ghost"
        size="icon-sm"
        data-testid="sessions-select-exit"
        aria-label={t('session.page.selectExit')}
        onClick={props.onExit}
      >
        <XIcon />
      </Button>
    </div>
  )
}
