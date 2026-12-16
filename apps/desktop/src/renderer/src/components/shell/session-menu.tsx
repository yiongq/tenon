import { Archive, ArchiveRestore, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from '@/components/ui/dropdown-menu'
import { menuItems, shortcutAction } from '@/lib/session-menu'
import { useSessionUi } from '@/runtime/session-ui'
import type { MenuAction, MenuRow, MenuWhere } from '@/lib/session-menu'

const TITLE_ICONS = {
  pin: Pin,
  unpin: PinOff,
  rename: Pencil,
  archive: Archive,
  unarchive: ArchiveRestore,
  delete: Trash2,
} as const

/** What an item says. */
function labelOf(t: TFunction, action: MenuAction): string {
  switch (action) {
    case 'mark-unread':
      return t('session.menu.markUnread')
    case 'mark-read':
      return t('session.menu.markRead')
    case 'pin':
      return t('session.menu.pin')
    case 'unpin':
      return t('session.menu.unpin')
    case 'rename':
      return t('session.menu.rename')
    case 'archive':
      return t('session.menu.archive')
    case 'unarchive':
      return t('session.menu.unarchive')
    case 'delete':
      return t('session.menu.delete')
    case 'select':
      return t('session.menu.select')
  }
}

/** The actions that put something on screen (a box, an input): they wait until the menu is gone. */
const OPENS_SOMETHING: ReadonlySet<MenuAction> = new Set(['rename', 'delete', 'select'])

function SessionMenuItems(props: {
  readonly where: MenuWhere
  readonly row: MenuRow
  readonly onChoose: (action: MenuAction) => void
}): JSX.Element {
  const { t } = useTranslation()
  const sections = menuItems(props.where, props.row)
  return (
    <>
      {sections.map((section, index) => (
        <Fragment key={section.map((item) => item.action).join('+')}>
          {index > 0 ? <DropdownMenuSeparator /> : null}
          {section.map((item) => {
            const label = labelOf(t, item.action)
            const Icon =
              props.where === 'topbar' && item.action in TITLE_ICONS
                ? TITLE_ICONS[item.action as keyof typeof TITLE_ICONS]
                : null
            return (
              <DropdownMenuItem
                key={item.action}
                data-testid={`session-menu-${item.action}`}
                variant={item.action === 'delete' ? 'destructive' : 'default'}
                aria-keyshortcuts={item.key?.toLowerCase()}
                onClick={() => props.onChoose(item.action)}
              >
                {Icon ? <Icon className="size-4" aria-hidden /> : null}
                {label}
                {item.key === null ? null : <DropdownMenuShortcut>{item.key}</DropdownMenuShortcut>}
              </DropdownMenuItem>
            )
          })}
        </Fragment>
      ))}
    </>
  )
}

/** What a menu host spreads on its root and its content, and the items that go inside it. */
export interface SessionMenuHandle {
  readonly root: {
    readonly open: boolean
    readonly onOpenChange: (open: boolean) => void
    readonly onOpenChangeComplete: (open: boolean) => void
  }
  readonly content: {
    readonly sessionMenu: true
    readonly 'data-testid': string
    readonly onKeyDown: (event: KeyboardEvent) => void
    readonly finalFocus: () => boolean
  }
  readonly items: JSX.Element
  /**
   * A single key pressed on the host while the menu may be open (the menu's popup takes the focus a
   * moment after it opens, and until then the key goes to the host). With the menu open it is the
   * menu's item, so the menu closes as it does for a key inside it; with the menu closed, the action.
   */
  readonly press: (action: MenuAction) => void
}

/**
 * One session menu (spec session-basics §行菜单与快捷键): what to spread on the menu's root and on its
 * content, and its items. A single key does the item it stands for while the menu is open. An item
 * that opens a box or an input waits until the menu has closed completely and does not hand the focus
 * back to the trigger, so the box or the input gets it without a fight (and without the blur that
 * would save a rename on the spot). `onAct` is told whether the menu was open for the action.
 * `selecting`: the all-sessions page is in select mode, where the single keys do nothing.
 */
export function useSessionMenu(
  where: MenuWhere,
  row: MenuRow,
  onAct: (action: MenuAction, fromMenu: boolean) => void,
  selecting = false,
): SessionMenuHandle {
  const { boxOpen } = useSessionUi()
  const [open, setOpen] = useState(false)
  // A box that comes up while the menu is open (a key pressed in the gap, a New Chat that asks about
  // the Run, a delete that did not finish) takes the menu's place: it closes, it does not stay under.
  const pending = useRef<MenuAction | null>(null)
  /** The menu closed for an item that opens something: the focus is not handed back to the trigger. */
  const keepFocus = useRef(false)
  const [boxWas, setBoxWas] = useState(boxOpen)
  if (boxWas !== boxOpen) {
    setBoxWas(boxOpen)
    if (boxOpen) setOpen(false)
  }
  const choose = (action: MenuAction): void => {
    if (OPENS_SOMETHING.has(action)) {
      pending.current = action
      keepFocus.current = true
    } else {
      onAct(action, open)
    }
    setOpen(false)
  }
  return {
    root: {
      open,
      onOpenChange: (next) => {
        // Base UI opens a menu a moment after the click, and a key pressed in that gap acts on the row
        // and may open a box (R, D). The menu then does not open over the box: it would take the focus
        // from it, and Esc would close one of the two and leave the other over the whole page.
        if (next && boxOpen) return
        if (next) keepFocus.current = false
        setOpen(next)
      },
      onOpenChangeComplete: (opened) => {
        if (opened || pending.current === null) return
        const action = pending.current
        pending.current = null
        onAct(action, true)
      },
    },
    content: {
      sessionMenu: true,
      'data-testid': 'session-menu',
      onKeyDown: (event) => {
        const action = shortcutAction(event, where, row, { typing: false, selecting })
        if (action === null) return
        event.preventDefault()
        choose(action)
      },
      // Not while a box is up: the focus is the box's.
      finalFocus: () => !keepFocus.current && !boxOpen,
    },
    items: <SessionMenuItems where={where} row={row} onChoose={choose} />,
    press: (action) => (open ? choose(action) : onAct(action, false)),
  }
}
