import { EllipsisIcon } from 'lucide-react'
import { memo, useId, useRef } from 'react'
import type { JSX, KeyboardEvent, MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { openedBy } from '@/lib/composer-focus'
import type { OpenedBy } from '@/lib/composer-focus'
import { relativeTime } from '@/lib/relative-time'
import { rowTitle } from '@/lib/session-list'
import type { ListRow } from '@/lib/session-list'
import { shortcutAction, shortcutKeys } from '@/lib/session-menu'
import type { MenuAction } from '@/lib/session-menu'
import { cn } from '@/lib/utils'
import { SessionCheck } from './SessionCheck'
import { useSessionMenu } from './session-menu'

export interface SessionsPageRowProps {
  readonly row: ListRow
  /** The coarse clock the time is counted from. */
  readonly now: number
  /** Select mode is on: a press ticks the row instead of opening it, and the single keys do nothing. */
  readonly selecting: boolean
  readonly picked: boolean
  /**
   * A press on the row, outside its 「…」: opens the session, or ticks the row in select mode. `by`: a
   * click is a pointer's press, Enter and Space are the keyboard's (`openedBy`).
   */
  readonly onPress: (sessionId: string, by: OpenedBy) => void
  /** `held`: the keyboard focus was on the row, or its menu open, when the action was taken. */
  readonly onAct: (action: MenuAction, sessionId: string, held: boolean) => void
}

/**
 * Whether the event happened inside this row's own element. A menu's popup is drawn in the document
 * body but is still the row's child for React: what happens inside it is not the row's.
 */
function mine(event: MouseEvent | KeyboardEvent): boolean {
  return event.currentTarget.contains(event.target as Node)
}

/**
 * A row of the all-sessions page (spec session-basics §全部会话页): the title at the left on one line,
 * the time at the right, a dot before the time when the session is unread; the pointer or the keyboard
 * focus on the row puts 「…」 in the time's place. A press opens the session; in select mode a box at
 * the row's left shows whether it is ticked and a press ticks it. The row is the one tab stop and
 * carries the single keys of its menu (§行菜单与快捷键), which select mode switches off. It is drawn
 * again only when its own row, time, ticks or callbacks change, so that a tick on one row of thousands
 * is not a render of all of them.
 */
export const SessionsPageRow = memo(function SessionsPageRow(
  props: SessionsPageRowProps,
): JSX.Element {
  const { row, now, selecting, picked, onPress, onAct } = props
  const { t, i18n } = useTranslation()
  const name = rowTitle(row, i18n.language, t('session.untitled'))
  const titleId = useId()
  const unreadId = useId()
  const element = useRef<HTMLDivElement>(null)
  const menu = useSessionMenu(
    'page',
    row,
    (action, fromMenu) =>
      onAct(
        action,
        row.sessionId,
        fromMenu || element.current?.contains(document.activeElement) === true,
      ),
    selecting,
  )

  const onClick = (event: MouseEvent): void => {
    if (!mine(event)) return
    if ((event.target as Element).closest('button') !== null) return
    onPress(row.sessionId, openedBy(event.detail))
  }

  /** A single key on the row (or on its 「…」): the item it stands for, if any; whether it did one. */
  const shortcut = (event: KeyboardEvent): boolean => {
    const action = shortcutAction(event, 'page', row, { typing: false, selecting })
    if (action === null) return false
    event.preventDefault()
    // Through the menu's own handle, as the sidebar's rows do: with the menu open, the key closes it.
    menu.press(action)
    return true
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!mine(event)) return
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onPress(row.sessionId, 'keyboard')
      return
    }
    shortcut(event)
  }

  return (
    // A row holds a button (「…」) and takes the keyboard focus itself (single keys act on it): a
    // native `a` or `button` cannot hold another button. In select mode it is a box that is ticked.
    // The rule cannot see a role that is chosen by a condition.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- see above
    <div
      ref={element}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- see above
      role={selecting ? 'checkbox' : 'link'}
      aria-checked={selecting ? picked : undefined}
      tabIndex={0}
      data-testid="sessions-row"
      data-session-id={row.sessionId}
      // Named by the title alone; being unread is its description.
      aria-labelledby={titleId}
      aria-describedby={row.unread ? unreadId : undefined}
      aria-keyshortcuts={selecting ? undefined : shortcutKeys('page', row)}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn(
        'group/row group/check relative -mx-2.5 flex h-[52px] shrink-0 cursor-default items-center gap-3 rounded-[var(--t-radius-control,8px)] px-2.5 font-sans text-ui text-text-primary transition-colors outline-none select-none active:bg-alpha-3 focus-visible:inset-ring-2 focus-visible:inset-ring-border-focus',
        'forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2 forced-colors:focus-visible:-outline-offset-2 forced-colors:focus-visible:outline-[Highlight]',
        picked ? 'bg-alpha-1' : 'hover:bg-alpha-2',
      )}
    >
      <span
        aria-hidden
        data-testid="sessions-row-divider"
        className="pointer-events-none absolute inset-x-2.5 bottom-0 h-px bg-border-subtle"
      />
      {selecting && <SessionCheck state={picked ? 'all' : 'none'} testId="sessions-row-check" />}
      <span
        id={titleId}
        data-testid="sessions-row-title"
        title={name}
        className="min-w-0 flex-1 truncate"
      >
        {name}
      </span>
      {row.unread ? (
        <span
          id={unreadId}
          data-testid="sessions-row-unread"
          className="pointer-events-none size-2 shrink-0 rounded-full bg-fill-accent"
        >
          <span className="sr-only">{t('session.unread')}</span>
        </span>
      ) : null}
      <span className="grid min-w-14 shrink-0 place-items-center">
        <time
          data-testid="sessions-row-time"
          dateTime={new Date(row.activeAt).toISOString()}
          className={cn(
            'pointer-events-none col-start-1 row-start-1 justify-self-end text-micro text-text-muted group-hover/row:invisible group-has-[:focus-visible]/row:invisible group-focus-visible/row:invisible',
            menu.root.open && 'invisible',
          )}
        >
          {relativeTime(row.activeAt, now, i18n.language, t('message.justNow'))}
        </time>
        <DropdownMenu {...menu.root}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('session.moreActions')}
                data-testid="sessions-row-menu"
                // Base UI's trigger takes the keys pressed between the menu opening and its popup
                // getting the focus; the keys of the menu are the row's, so they are done here, once.
                onKeyDown={(event) => {
                  if (shortcut(event)) event.stopPropagation()
                }}
                className="col-start-1 row-start-1 justify-self-end opacity-0 group-focus-visible/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100"
              />
            }
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-auto min-w-40 font-sans" {...menu.content}>
            {menu.items}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  )
})
