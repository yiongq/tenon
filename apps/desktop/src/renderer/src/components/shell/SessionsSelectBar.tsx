import { ArchiveIcon, ArchiveRestoreIcon, MailIcon, PinIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { BatchAction, BatchButton, HeaderCheck } from '@/lib/session-select'
import { SessionCheck } from './SessionCheck'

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
  readonly search: JSX.Element
  readonly count: number
  readonly check: HeaderCheck
  readonly buttons: readonly BatchButton[]
  readonly onToggleAll: () => void
  readonly onBatch: (action: BatchAction) => void
  readonly onExit: () => void
}): JSX.Element {
  const { t } = useTranslation()
  const box = useRef<HTMLInputElement>(null)
  // The Select button unmounts. Keep keyboard events on the page without stealing focus from
  // a row that opened selection from its own menu or a search input during a batch rollback.
  useLayoutEffect(() => {
    if (document.activeElement === document.body) box.current?.focus()
  }, [])
  // `indeterminate` is a property of the element, not an attribute; a press on the box resets it. Set
  // before the browser paints, so that what is read right after the press is the new state.
  useLayoutEffect(() => {
    if (box.current !== null) box.current.indeterminate = props.check === 'some'
  })
  return (
    <div
      data-testid="sessions-select-bar"
      className="-mx-2.5 flex flex-wrap items-center gap-2 rounded-[var(--t-radius-control,8px)] bg-alpha-1 px-2.5 py-1.5"
    >
      <label className="group/check relative -mx-1 grid size-6 shrink-0 place-items-center">
        <input
          ref={box}
          type="checkbox"
          data-testid="sessions-select-all"
          aria-label={t('session.page.selectAll')}
          checked={props.check === 'all'}
          onChange={props.onToggleAll}
          className="peer absolute inset-0 size-full opacity-0"
        />
        <SessionCheck state={props.check} testId="sessions-all-check" />
      </label>
      <output
        data-testid="sessions-select-count"
        className="mr-auto font-sans text-ui-sm whitespace-nowrap text-text-primary"
      >
        {t('session.page.selected', { count: props.count })}
      </output>
      <div className="ml-auto flex items-center gap-1 text-text-secondary">
        {props.search}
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
                    className="disabled:opacity-45"
                  />
                }
              >
                <Icon />
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          )
        })}
        <span aria-hidden className="mx-0.5 h-4 w-px bg-border-subtle" />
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
    </div>
  )
}
