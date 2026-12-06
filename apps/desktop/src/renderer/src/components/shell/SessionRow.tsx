import { EllipsisIcon } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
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
  const unreadId = useId()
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
      aria-describedby={row.unread ? unreadId : undefined}
      aria-keyshortcuts={shortcutKeys('sidebar', row)}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn(
        'group/row ctl-h-compact flex cursor-default items-center gap-1 rounded-sm pr-1 pl-2 font-sans text-ui text-text-primary outline-none select-none hover:bg-shell-row-hover focus-visible:ring-3 focus-visible:ring-ring/50',
        current && 'bg-shell-row-selected',
      )}
    >
      <span
        id={titleId}
        data-testid="session-row-title"
        title={name}
        className="min-w-0 flex-1 truncate"
      >
        {name}
      </span>
      <span data-row-actions className="grid size-6 shrink-0 place-items-center">
        {row.unread ? (
          <span
            id={unreadId}
            data-testid="session-row-unread"
            className={cn(
              'pointer-events-none relative col-start-1 row-start-1 size-2 rounded-full bg-fill-accent group-has-[:focus-visible]/row:opacity-0 group-focus-visible/row:opacity-0 group-hover/row:opacity-0',
              menu.root.open && 'opacity-0',
            )}
          >
            <span className="sr-only">{t('session.unread')}</span>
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
                className="col-start-1 row-start-1 opacity-0 group-focus-visible/row:opacity-100 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100"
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
}
