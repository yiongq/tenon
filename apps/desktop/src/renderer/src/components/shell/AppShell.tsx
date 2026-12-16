import type { LocaleSetting } from '@tenon-app/contracts'
import type { JSX, ReactNode } from 'react'
import { useState } from 'react'
import { useSessionUi } from '@/runtime/session-ui'
import { ReportShellState, ShellStateContext } from './shell-state'
import type { ShellState } from './shell-state'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

export interface AppShellProps {
  collapsed: boolean
  onCollapsedChange: (next: boolean) => void
  onNewChat: () => void
  locale: LocaleSetting
  onLocaleChange: (next: LocaleSetting) => void
  /** The session on screen, by its first message (lib/session-title.ts); empty while it has none. */
  title: string
  /**
   * What covers the message area, if anything (the all-sessions page). The area stays mounted under
   * it, task and scroll position as they were, and cannot be reached while it is covered.
   */
  overlay?: ReactNode
  children: ReactNode
}

/**
 * Sidebar + top bar + content column; the right panel is an empty, hidden shell in phase 0.
 *
 * `relative` on the root is the second line of defence against the `sr-only` escape fixed in
 * Thread.tsx: positioned, it is the containing block of last resort, so no absolutely
 * positioned descendant can extend the document past `overflow-hidden` and scroll the shell.
 */
export function AppShell(props: AppShellProps): JSX.Element {
  const {
    collapsed,
    onCollapsedChange,
    onNewChat,
    locale,
    onLocaleChange,
    title,
    overlay,
    children,
  } = props
  const { pageOpen } = useSessionUi()
  const [state, report] = useState<ShellState | null>(null)
  return (
    <ReportShellState value={report}>
      <ShellStateContext value={state}>
        <div
          data-testid="app-root"
          className="relative flex h-screen w-screen overflow-hidden bg-shell-bg"
        >
          {collapsed ? null : (
            <Sidebar
              pageOpen={pageOpen}
              home={title === ''}
              onCollapse={() => onCollapsedChange(true)}
              onNewChat={onNewChat}
              locale={locale}
              onLocaleChange={onLocaleChange}
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col bg-surface-0">
            <TopBar
              pageOpen={pageOpen}
              collapsed={collapsed}
              onExpand={() => onCollapsedChange(false)}
              title={title}
            />
            <main data-testid="content" className="relative flex min-h-0 flex-1">
              <div
                inert={overlay !== undefined && overlay !== null}
                className="flex min-w-0 flex-1 flex-col"
              >
                {children}
              </div>
              <aside
                data-testid="side-panel"
                hidden
                className="w-[400px] shrink-0 bg-surface-panel"
              />
              {overlay}
            </main>
          </div>
        </div>
      </ShellStateContext>
    </ReportShellState>
  )
}
