import { SESSION_TITLE_MAX } from '@tenon-app/contracts'
import { ThreadTitleMenu } from '../thread/ThreadTitleMenu'
import { PanelLeftOpenIcon } from 'lucide-react'
import { useContext, useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { titleDraft, titleEdit, topBarTitle } from '@/lib/session-list'
import type { ListRow } from '@/lib/session-list'
import { cn } from '@/lib/utils'
import { useSessionUi } from '@/runtime/session-ui'
import { folderLabel, ShellStateContext } from './shell-state'
import { useSessionMenu } from './session-menu'
import { ShellIcon } from './ShellIcon'

export interface TopBarProps {
  pageOpen: boolean
  collapsed: boolean
  onExpand: () => void
  /** The session on screen named by its loaded messages: used until the list has its row. */
  title: string
}

function RunLocation(): JSX.Element {
  const { t } = useTranslation()
  const workspace = useContext(ShellStateContext)?.workspace ?? null
  const folder = folderLabel(workspace, t)
  const label = folder === null ? t('session.localRun') : t('session.localFolder', { folder })
  return (
    <Tooltip>
      <TooltipTrigger
        render={<button type="button" aria-label={label} />}
        data-testid="run-location"
        className="relative grid size-7 shrink-0 place-items-center rounded-[8px] text-text-secondary"
      >
        <ShellIcon name="Laptop" />
        <span
          aria-hidden
          className="absolute right-1 bottom-1 size-1.5 rounded-full bg-text-success forced-color-adjust-none"
        />
      </TooltipTrigger>
      <TooltipContent side="bottom" className="font-sans wrap-anywhere">
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** The title turned into an input (§改名、归档、删除): Enter or losing focus saves, Esc puts it back. */
function TitleInput(props: {
  readonly initial: string
  /** `byKey`: Enter saved it, and the focus goes back to the title; losing the focus took it elsewhere. */
  readonly onSave: (typed: string, byKey: boolean) => void
  readonly onCancel: () => void
}): JSX.Element {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  // Enter unmounts the input, which blurs it in some engines: the first way out is the only one.
  const settled = useRef(false)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  const finish = (save: boolean, byKey: boolean): void => {
    if (settled.current) return
    settled.current = true
    if (save) props.onSave(input.current?.value ?? props.initial, byKey)
    else props.onCancel()
  }
  return (
    <input
      ref={input}
      data-testid="app-title-input"
      aria-label={t('session.rename.label')}
      defaultValue={props.initial}
      maxLength={SESSION_TITLE_MAX}
      autoComplete="off"
      className="app-no-drag h-7 w-80 max-w-full rounded-sm border border-input bg-transparent px-2 font-sans text-ui font-medium text-text-primary outline-none selection:bg-primary selection:text-primary-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          finish(true, true)
        } else if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          finish(false, true)
        }
      }}
      onBlur={() => finish(true, false)}
    />
  )
}

/**
 * The title of a session the list has a row for: pressing it renames in place, and the … beside it
 * is the session's menu (without 「标为未读」: the session on show is not marked unread by a click).
 */
function SessionTitle({
  row,
  loaded,
}: {
  readonly row: ListRow
  /** The session's first sentence by the messages the window holds: kept whole when it is the row's. */
  readonly loaded: string
}): JSX.Element {
  const { t, i18n } = useTranslation()
  const ui = useSessionUi()
  const [editing, setEditing] = useState(false)
  const title = useRef<HTMLButtonElement>(null)
  /** The input ended by a key: the title it was made from is drawn again and takes the focus back. */
  const refocus = useRef(false)
  useEffect(() => {
    if (editing || !refocus.current) return
    refocus.current = false
    title.current?.focus()
  }, [editing])
  const shown = topBarTitle(row, loaded, i18n.language, t('session.untitled'))
  const menu = useSessionMenu('topbar', row, (action) => {
    if (action === 'rename') setEditing(true)
    else ui.act(action, row.sessionId)
  })
  const save = (typed: string, byKey: boolean): void => {
    refocus.current = byKey
    setEditing(false)
    const edit = titleEdit(row, typed, i18n.language, t('session.untitled'), shown)
    if (edit.send) ui.rename(row.sessionId, edit.title)
  }
  return (
    <>
      <h1 className="min-w-0">
        {editing ? (
          <TitleInput
            initial={titleDraft(shown)}
            onSave={save}
            onCancel={() => {
              refocus.current = true
              setEditing(false)
            }}
          />
        ) : (
          <button
            ref={title}
            type="button"
            data-testid="app-title"
            title={shown}
            onClick={() => setEditing(true)}
            className="app-no-drag -ml-1.5 block max-w-full truncate rounded-sm px-1.5 py-0.5 text-left font-sans text-ui font-medium text-text-primary outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {shown}
          </button>
        )}
      </h1>
      <RunLocation />
      <ThreadTitleMenu session={menu} />
    </>
  )
}

/**
 * No background of its own: left the current session's title (nothing while there is none),
 * right actions (empty in phase 0). On macOS it is the window's drag handle, and with the sidebar
 * folded away it keeps the traffic lights' corner clear.
 */
export function TopBar({ pageOpen, collapsed, onExpand, title }: TopBarProps): JSX.Element {
  const { t } = useTranslation()
  const ui = useSessionUi()
  // The list's row carries the name the user gave; without one the session is named by the whole
  // first sentence of the messages the window holds, and a new session the list has not caught up
  // with yet, by those alone.
  const row = pageOpen ? undefined : ui.rowOf(ui.currentId)
  const hasTitle = !pageOpen && (row !== undefined || title !== '')
  return (
    <header
      data-testid="topbar"
      className={cn(
        'app-drag ctl-h-lg flex shrink-0 items-center gap-2 px-3',
        collapsed && 'mac:pl-20',
        hasTitle && 'border-b border-border-subtle',
      )}
    >
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                data-testid="sidebar-expand"
                aria-label={t('sidebar.expand')}
                onClick={onExpand}
              />
            }
          >
            <PanelLeftOpenIcon />
          </TooltipTrigger>
          <TooltipContent>{t('sidebar.expand')}</TooltipContent>
        </Tooltip>
      ) : null}
      {row !== undefined ? (
        <SessionTitle row={row} loaded={title} />
      ) : !hasTitle ? null : (
        <>
          <h1
            data-testid="app-title"
            title={title}
            className="truncate font-sans text-ui font-medium text-text-primary"
          >
            {title}
          </h1>
          <RunLocation />
          <ThreadTitleMenu />
        </>
      )}
    </header>
  )
}
