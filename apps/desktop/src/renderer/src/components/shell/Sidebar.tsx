import type { LocaleSetting } from '@tenon-app/contracts'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  MessageSquarePlusIcon,
  PanelLeftCloseIcon,
} from 'lucide-react'
import { useId } from 'react'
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

export interface SidebarProps {
  onCollapse: () => void
  onNewChat: () => void
  locale: LocaleSetting
  onLocaleChange: (next: LocaleSetting) => void
}

/** One of the two groups (spec session-basics §侧栏): its name folds it, its rows are `SessionRow`s. */
function Group(props: {
  readonly name: GroupName
  readonly label: string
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
        className="flex w-full items-center gap-1 rounded-sm px-2 py-1 text-left font-sans text-micro font-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Chevron className="size-3 shrink-0" aria-hidden />
        <span>{props.label}</span>
      </button>
      <div id={body} className="flex flex-col gap-0.5">
        {folded
          ? null
          : props.rows.map((row) => (
              <SessionRow
                key={row.sessionId}
                row={row}
                current={row.sessionId === ui.currentId}
                onOpen={ui.open}
                onAct={ui.act}
              />
            ))}
      </div>
    </div>
  )
}

/**
 * 264px, the shell's own background layer, from the top of the window down. On macOS the title bar
 * is hidden, so the traffic lights sit over the head row's left end (`mac:pl-18` keeps them clear)
 * and the row is the window's drag handle; it holds the collapse button and no name. Order follows
 * master-reference §8.5: head row ·
 * new chat · sessions (「置顶」 and 「最近」, then 「查看全部」, which opens the all-sessions page) ·
 * account row. The navigation rows for
 * projects, artifacts, scheduled tasks and skills and connectors (`sidebar.projects` ...
 * `sidebar.customize` in the catalogues) are not drawn: each was an inert button, and a row that does
 * nothing reads as a bug. They come back, one by one, with the page each opens.
 *
 * While the list is loading, did not load, or is empty, the section's heading stands over the one
 * thing there is to say; once there are sessions the two groups name themselves. With archived
 * sessions only there is nothing to say under the heading (「还没有对话」 would be false) but
 * 「查看全部」, which leads to them.
 */
export function Sidebar({
  onCollapse,
  onNewChat,
  locale,
  onLocaleChange,
}: SidebarProps): JSX.Element {
  const { t } = useTranslation()
  const ui = useSessionUi()
  const groups = sidebarGroups(ui.list.rows)
  const body = sidebarBody(ui.list.status, groups)
  return (
    <aside
      data-testid="sidebar"
      className="flex h-full w-[264px] shrink-0 flex-col gap-1 bg-shell-bg px-2 py-2 mac:pt-0"
    >
      {/* No name here: the window's title and the app's own menu already say whose window it is. */}
      <div
        data-testid="sidebar-head"
        className="app-drag flex items-center justify-end px-2 pt-1 pb-2 mac:ctl-h-lg mac:py-0 mac:pl-18"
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
      </div>

      <NavItem
        icon={<MessageSquarePlusIcon />}
        label={t('sidebar.newChat')}
        onClick={onNewChat}
        testId="nav-item"
      />

      <div className="mt-3 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {body === 'groups' ? (
          <>
            {groups.pinned.length > 0 ? (
              <Group name="pinned" label={t('session.groupPinned')} rows={groups.pinned} />
            ) : null}
            {groups.recent.length > 0 ? (
              <Group name="recent" label={t('session.groupRecent')} rows={groups.recent} />
            ) : null}
          </>
        ) : (
          <div className="flex flex-col">
            <h2
              data-testid="sidebar-section"
              className="px-2 py-1 font-sans text-micro font-medium text-text-secondary"
            >
              {t('sidebar.chats')}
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
              // Information, not a disabled control: muted (4.8:1 on the shell), not disabled (1.9:1).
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
        {/* The page that lists every session, archived ones too: drawn once there is a row to list
            (with archived rows alone it is the only way to them). */}
        {groups.viewAll && (body === 'groups' || body === 'archived') ? (
          <Button
            variant="ghost"
            size="sm"
            data-testid="sidebar-view-all"
            onClick={ui.openPage}
            className="w-full justify-start px-2 font-sans text-ui text-text-secondary hover:bg-shell-row-hover hover:text-text-primary"
          >
            <span className="truncate">{t('session.viewAll')}</span>
          </Button>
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
