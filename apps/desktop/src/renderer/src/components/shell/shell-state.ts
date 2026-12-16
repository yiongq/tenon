import type { SessionFactsResponse } from '@tenon-app/contracts'
import type { TFunction } from 'i18next'
import { createContext } from 'react'
import type { SessionSnapshot } from '../../runtime/session-store'

export type BannerRow = {
  readonly sessionId: string
  readonly waitKind: 'approval' | 'question' | 'resume'
}

export interface ShellState {
  readonly waiting: ReadonlySet<string>
  readonly workspace: SessionFactsResponse['workspace']
}

// AppShell is keyed by session, outside ChatProvider. The mounted banner supplies just the
// confirmed values from its own read and the current snapshot, even with the sidebar folded.
export const ShellStateContext = createContext<ShellState | null>(null)
export const ReportShellState = createContext<(value: ShellState | null) => void>(() => {})

export function waitingRoots(
  current: string,
  read: SessionSnapshot['pendingRead'],
  kind: 'approval' | 'question' | undefined,
  rows: readonly BannerRow[],
): ReadonlySet<string> {
  const roots = new Set<string>()
  for (const row of rows) {
    if (row.sessionId !== current && row.waitKind !== 'resume') roots.add(row.sessionId)
  }
  if (read === 'ready' && kind !== undefined) roots.add(current)
  return roots
}

export function rowSignal(waiting: boolean, running: boolean, unread: boolean) {
  if (waiting) return 'waiting'
  if (running) return 'running'
  return unread ? 'unread' : null
}

export function folderLabel(workspace: ShellState['workspace'], t: TFunction): string | null {
  const first = workspace?.folders[0]
  if (workspace === null || first === undefined) return null
  const name =
    workspace.origin === 'picked'
      ? (first.split(/[\\/]/).findLast(Boolean) ?? first)
      : t('folder.dedicated')
  return workspace.folders.length > 1
    ? t('session.moreFolders', { name, count: workspace.folders.length - 1 })
    : name
}
