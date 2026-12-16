import { EllipsisIcon } from 'lucide-react'
import { useContext, useEffect, useId, useRef } from 'react'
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
import type { ListRow } from '@/lib/session-list'
import { rowTitle } from '@/lib/session-list'
import { shortcutAction, shortcutKeys } from '@/lib/session-menu'
import type { MenuAction } from '@/lib/session-menu'
import { cn } from '@/lib/utils'
import { useSessionUi } from '@/runtime/session-ui'
import { useRunState } from '@/runtime/run-state'
import { ShellStateContext, rowSignal } from './shell-state'
import { useSessionMenu } from './session-menu'

export interface SessionRowProps {
  readonly row: ListRow
  /** The session the message area shows. */
  readonly current: boolean
  /** `by`: a click is a pointer's press, Enter and Space are the keyboard's (`openedBy`). */
  readonly onOpen: (sessionId: string, by: OpenedBy) => void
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
 * A row of the sidebar (spec session-basics §侧栏): the title on one line, the unread dot on the right
 * and, once the pointer or the keyboard focus is on the row, 「…」 in its place. The whole row is the
 * click target and can take the focus: pressing it opens the session, and a single key does what the
 * row's menu item with that key does (§行菜单与快捷键). A click leaves the keyboard in the message
 * box, Enter or Space on the row leaves it on the row (row-click-focus). The full name is the
 * title's `title`, which is the name a pointer resting on the row gets.
 */
export function SessionRow({ row, current, onOpen, onAct }: SessionRowProps): JSX.Element {
  const { t, i18n } = useTranslation()
  const name = rowTitle(row, i18n.language, t('session.untitled'))
  const { arrival } = useSessionUi()
  const titleId = useId()
  const descriptionId = useId()
  const state = useContext(ShellStateContext)
  const { running } = useRunState(row.sessionId)
  const signal = rowSignal(state?.waiting.has(row.sessionId) ?? false, running, row.unread)
  const description = [
    signal === 'waiting' ? t('session.waiting') : signal === 'running' ? t('session.running') : '',
    row.unread ? t('session.unread') : '',
  ]
    .filter(Boolean)
    .join(' ')
  const element = useRef<HTMLDivElement>(null)
  const menu = useSessionMenu('sidebar', row, (action, fromMenu) =>
    onAct(
      action,
      row.sessionId,
      fromMenu || element.current?.contains(document.activeElement) === true,
    ),
  )

  // Opening another session with a key draws the sidebar anew for it; the new row takes the focus.
  // A pointer's press does not: the message box takes it (`composerMayTakeFocus`).
  useEffect(() => {
    if (current && arrival(row.sessionId) === 'keyboard') element.current?.focus()
  }, [current, arrival, row.sessionId])

  const onClick = (event: MouseEvent): void => {
    if (!mine(event)) return
    if ((event.target as Element).closest('[data-row-actions]') !== null) return
    onOpen(row.sessionId, openedBy(event.detail))
  }

  /** A single key on the row (or on its 「…」): the item it stands for, if any; whether it did one. */
  const shortcut = (event: KeyboardEvent): boolean => {
    const action = shortcutAction(event, 'sidebar', row, { typing: false, selecting: false })
    if (action === null) return false
    event.preventDefault()
    // Through the menu's own handle: with its menu open, a key that arrives here (before the popup
    // has the focus) must close the menu like a key inside it, or the menu stays open under what the
    // key opened, over the whole page.
    menu.press(action)
    return true
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!mine(event)) return
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onOpen(row.sessionId, 'keyboard')
      return
    }
    shortcut(event)
  }

  return (
    <div
      ref={element}
      // A link to a session that holds a button (「…」): the row itself must take the focus (single
      // keys act on it) and a native `a` or `button` cannot hold another button.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- see above
      role="link"
      tabIndex={0}
      data-testid="session-row"
      data-session-id={row.sessionId}
      // Named by the title alone: the name a link takes from its content would add 「未读」 and the
      // 「…」 button's label. Being unread is its description.
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-keyshortcuts={shortcutKeys('sidebar', row)}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      data-menu-open={menu.root.open || undefined}
      className="shell-row group/row cursor-default gap-1 pr-1 pl-2"
    >
      {description ? (
        <span id={descriptionId} className="sr-only">
          {description}
        </span>
      ) : null}
      <span
        id={titleId}
        data-testid="session-row-title"
        title={name}
        className="min-w-0 flex-1 truncate"
      >
        {name}
      </span>
      <span data-row-actions className="grid size-6 shrink-0 place-items-center">
        {signal ? (
          <span
            aria-hidden
            data-testid={`session-row-${signal}`}
            className={cn(
              'pointer-events-none col-start-1 row-start-1 size-2 rounded-full forced-color-adjust-none group-hover/row:opacity-0 group-focus-within/row:opacity-0',
              menu.root.open && 'opacity-0',
              signal === 'waiting' && 'bg-fill-warning',
              signal === 'unread' && 'bg-fill-accent',
            )}
          >
            {signal === 'running' ? (
              <span className="block size-full animate-ebb rounded-full bg-text-muted [animation-duration:calc(2*var(--t-dur-slow))]" />
            ) : null}
          </span>
        ) : null}
        <DropdownMenu {...menu.root}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('session.moreActions')}
                data-testid="session-row-menu"
                // Base UI's trigger takes the keys pressed between the menu opening and its popup
                // getting the focus; the keys of the menu are the row's, so they are done here, once.
                onKeyDown={(event) => {
                  if (shortcut(event)) event.stopPropagation()
                }}
                className="col-start-1 row-start-1 opacity-0 transition-none group-focus-within/row:opacity-100 group-hover/row:opacity-100 data-popup-open:opacity-100"
              />
            }
          >
            <EllipsisIcon aria-hidden className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent {...menu.content}>{menu.items}</DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  )
}
