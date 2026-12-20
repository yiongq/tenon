import type { LocaleSetting } from '@tenon-app/contracts'
import { ChevronDownIcon, ChevronRightIcon, PanelLeftCloseIcon } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { sidebarBody, sidebarGroups } from '@/lib/session-list'
import type { ListRow } from '@/lib/session-list'
import { useSessionUi } from '@/runtime/session-ui'
import type { GroupName } from '@/runtime/session-ui'
import { AccountMenu } from './AccountMenu'
import { NavItem } from './NavItem'
import { SessionRow } from './SessionRow'
import { ShellIcon } from './ShellIcon'

export interface SidebarProps {
  pageOpen: boolean
  home: boolean
  onCollapse: () => void
  onNewChat: () => void
  locale: LocaleSetting
  onLocaleChange: (next: LocaleSetting) => void
}

/** One of the two groups (spec session-basics §侧栏): its name folds it, its rows are `SessionRow`s. */
function Group(props: {
  readonly name: GroupName
  readonly label: string
  readonly currentId: string | null
  readonly rows: readonly ListRow[]
}): JSX.Element {
  const ui = useSessionUi()
  const body = useId()
  const folded = ui.folded[props.name]
  const Chevron = folded ? ChevronRightIcon : ChevronDownIcon
  return (
    <div data-testid="sidebar-group" data-group={props.name} className="flex flex-col gap-0.5">
      <button
        type="button"
        data-testid="sidebar-group-toggle"
        aria-expanded={!folded}
        aria-controls={body}
        onClick={() => ui.toggleGroup(props.name)}
        className="flex w-full items-center gap-1 rounded-sm px-2 py-1 text-left font-sans text-micro font-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span>{props.label}</span>
        <Chevron className="size-3 shrink-0" aria-hidden />
      </button>
      <div id={body} className="flex flex-col gap-0.5">
        {folded
          ? null
          : props.rows.map((row) => (
              <SessionRow
                key={row.sessionId}
                row={row}
                current={row.sessionId === props.currentId}
                onOpen={ui.open}
                onAct={ui.act}
              />
            ))}
      </div>
    </div>
  )
}

// The page owns the search input, query and focus. Activate its own button once mounted.
const search = (): void =>
  document.querySelector<HTMLButtonElement>('[data-testid="sessions-search-toggle"]')?.click()

export function Sidebar({
  pageOpen,
  home,
  onCollapse,
  onNewChat,
  locale,
  onLocaleChange,
}: SidebarProps): JSX.Element {
  const { t } = useTranslation()
  const ui = useSessionUi()
  const currentId = pageOpen ? null : ui.currentId
  const groups = sidebarGroups(ui.list.rows)
  const body = sidebarBody(ui.list.status, groups)
  const searchRequested = useRef(false)
  useEffect(() => {
    if (pageOpen && searchRequested.current) {
      searchRequested.current = false
      search()
    }
  }, [pageOpen])
  return (
    <aside
      data-testid="sidebar"
      className="flex h-full w-[288px] shrink-0 flex-col gap-0.5 bg-shell-bg px-2 pb-2"
    >
      {/* No name here: the window's title and the app's own menu already say whose window it is. */}
      <div
        data-testid="sidebar-head"
        className="app-drag ctl-h-lg flex shrink-0 items-center px-2 mac:pl-18"
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                data-testid="sidebar-collapse"
                aria-label={t('sidebar.collapse')}
                onClick={onCollapse}
              />
            }
          >
            <PanelLeftCloseIcon />
          </TooltipTrigger>
          <TooltipContent>{t('sidebar.collapse')}</TooltipContent>
        </Tooltip>
        <div className="ml-auto flex">
          <HistoryButton
            direction="back"
            disabled={!ui.canBack}
            onClick={() => ui.moveInHistory(-1)}
          />
          <HistoryButton
            direction="forward"
            disabled={!ui.canForward}
            onClick={() => ui.moveInHistory(1)}
          />
        </div>
      </div>

      <NavItem
        icon={<ShellIcon name="Plus" />}
        current={home && !pageOpen && !ui.rowOf(ui.currentId)}
        shortcut={t('sidebar.newChatShortcut', { platform: window.tenon.platform })}
        label={t('sidebar.newChat')}
        onClick={onNewChat}
        testId="nav-item"
      />

      <NavItem
        testId="sidebar-search"
        icon={<ShellIcon name="Search" />}
        label={t('sidebar.search')}
        onClick={() => {
          if (pageOpen) search()
          else {
            searchRequested.current = true
            ui.openPage()
          }
        }}
      />
      <div
        data-testid="sidebar-list"
        className="mt-3 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto"
      >
        {body === 'groups' ? (
          <>
            {groups.pinned.length > 0 ? (
              <Group
                currentId={currentId}
                name="pinned"
                label={t('session.groupPinned')}
                rows={groups.pinned}
              />
            ) : null}
            {groups.recent.length > 0 ? (
              <Group
                currentId={currentId}
                name="recent"
                label={t('session.groupRecent')}
                rows={groups.recent}
              />
            ) : null}
          </>
        ) : body === 'archived' || (body === 'empty' && ui.list.more !== 'done') ? null : (
          <div className="flex flex-col">
            <h2
              data-testid="sidebar-section"
              className="px-2 py-1 font-sans text-micro font-medium text-text-secondary"
            >
              {t('session.groupRecent')}
            </h2>
            {body === 'loading' ? (
              <p
                data-testid="sidebar-loading"
                className="px-2 py-1 font-sans text-micro text-text-muted"
              >
                {t('session.loading')}
              </p>
            ) : null}
            {body === 'failed' ? (
              <div
                data-testid="sidebar-list-error"
                role="alert"
                className="flex flex-col items-start"
              >
                <p className="px-2 py-1 font-sans text-micro text-text-muted">
                  {t('session.listFailed')}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid="sidebar-list-retry"
                  onClick={ui.retry}
                  className="px-2 font-sans text-ui"
                >
                  {t('session.retry')}
                </Button>
              </div>
            ) : null}
            {body === 'empty' ? (
              // Under the heading, not level with it: the heading is darker, the hint no larger.
              <p
                data-testid="sidebar-chats-empty"
                className="px-2 py-1 font-sans text-micro text-text-muted"
              >
                {t('sidebar.chatsEmpty')}
              </p>
            ) : null}
          </div>
        )}
        {pageOpen || (groups.viewAll && ui.list.status === 'ready') ? (
          <NavItem
            current={pageOpen}
            testId="sidebar-view-all"
            label={t('session.viewAll')}
            onClick={ui.openPage}
          />
        ) : null}
      </div>

      {/* A delete whose box was closed did not delete them all: a line that takes no focus. The live
          region is always there, so the line is announced when it appears. */}
      <output data-testid="sidebar-notice-region" className="block">
        {ui.notice === null ? null : (
          <div
            data-testid="sidebar-notice"
            className="flex items-center justify-between gap-2 px-2 py-1 font-sans text-micro text-text-danger"
          >
            <span>{t('session.delete.left', { count: ui.notice })}</span>
            <Button
              variant="ghost"
              size="sm"
              data-testid="sidebar-notice-close"
              onClick={ui.dismissNotice}
              className="px-2 font-sans text-micro"
            >
              {t('session.delete.close')}
            </Button>
          </div>
        )}
      </output>

      <AccountMenu locale={locale} onLocaleChange={onLocaleChange} />
    </aside>
  )
}

function HistoryButton({
  direction,
  disabled,
  onClick,
}: {
  readonly direction: 'back' | 'forward'
  readonly disabled: boolean
  readonly onClick: () => void
}): JSX.Element {
  const { t } = useTranslation()
  const label = t(direction === 'back' ? 'sidebar.historyBack' : 'sidebar.historyForward')
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="app-no-drag size-7 rounded-[8px] text-text-secondary hover:bg-alpha-2 hover:text-text-primary active:bg-alpha-3 active:text-text-primary active:not-aria-[haspopup]:translate-y-0 dark:hover:bg-alpha-2 dark:active:bg-alpha-3 motion-reduce:transition-none disabled:opacity-45 focus-visible:ring-2 focus-visible:ring-ring forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-[Highlight]"
            data-testid={direction === 'back' ? 'history-back' : 'history-forward'}
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        <ShellIcon name={direction === 'back' ? 'ChevronLeft' : 'ChevronRight'} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
