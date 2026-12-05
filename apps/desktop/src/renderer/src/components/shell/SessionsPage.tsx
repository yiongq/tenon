import { SESSION_TITLE_MAX } from '@tenon-app/contracts'
import { SearchIcon, XIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { neighborOf } from '@/lib/session-focus'
import { pageView, tabRows } from '@/lib/session-list'
import type { PageTab } from '@/lib/session-list'
import type { MenuAction } from '@/lib/session-menu'
import {
  afterBatchDelete,
  batchButtons,
  batchPatch,
  clearPicks,
  headerCheck,
  startSelect,
  stopSelect,
  toggleHeader,
  toggleRow,
} from '@/lib/session-select'
import type { BatchAction, Selection } from '@/lib/session-select'
import { cn } from '@/lib/utils'
import { useCoarseNow } from '@/runtime/clock'
import { rowElementOf, useSessionUi } from '@/runtime/session-ui'
import { SessionsPageRow } from './SessionsPageRow'
import { SessionsSelectBar } from './SessionsSelectBar'

const TABS: readonly PageTab[] = ['active', 'archived']

/**
 * The all-sessions page (spec session-basics §全部会话页): it covers the message area, which stays
 * mounted under it with its task running. A heading row (title, search, 「选择」, 「新对话」), the two
 * tabs or, in select mode, the bar that replaces them, the search box when it is open, and the rows of
 * the tab that match the search. All of it is the window's own state: the search filters the rows the
 * window has read, and asks main for nothing.
 */
export function SessionsPage(): JSX.Element {
  const { t, i18n } = useTranslation()
  const ui = useSessionUi()
  const now = useCoarseNow()
  const untitled = t('session.untitled')
  const headingId = useId()
  const root = useRef<HTMLElement>(null)
  const searchBox = useRef<HTMLInputElement>(null)
  const searchToggle = useRef<HTMLButtonElement>(null)
  const selectToggle = useRef<HTMLButtonElement>(null)
  const [tab, setTab] = useState<PageTab>('active')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [selection, setSelection] = useState<Selection>(stopSelect)

  const { rows, status, more } = ui.list
  const view = useMemo(
    () => pageView(rows, tab, query, i18n.language, untitled),
    [rows, tab, query, i18n.language, untitled],
  )
  const visibleIds = useMemo(() => view.rows.map((row) => row.sessionId), [view])
  // What is ticked is what is still in this tab: a row that was archived, unarchived or deleted has
  // gone from it (and comes back ticked if a batch that took it away did not go through).
  const tabIds = useMemo(() => new Set(tabRows(rows, tab).map((row) => row.sessionId)), [rows, tab])
  const picks = useMemo<Selection>(
    () => ({ on: selection.on, ids: selection.ids.filter((id) => tabIds.has(id)) }),
    [selection, tabIds],
  )

  useEffect(() => {
    root.current?.focus()
  }, [])
  useEffect(() => {
    if (searching) searchBox.current?.focus()
  }, [searching])

  const changeTab = (next: PageTab): void => {
    if (next === tab) return
    setTab(next)
    setSelection(clearPicks)
  }
  const changeQuery = (next: string): void => {
    if (next === query) return
    setQuery(next)
    setSelection(clearPicks)
  }
  const closeSearch = (): void => {
    setSearching(false)
    changeQuery('')
    searchToggle.current?.focus()
  }
  const leaveSelect = (): void => {
    setSelection(stopSelect())
    // The × the keyboard was on is gone: the page's own start of select mode takes the focus.
    requestAnimationFrame(() => (selectToggle.current ?? root.current)?.focus())
  }

  /** Once the row the focus was on has left the tab: the row below it, else the one above, else the page. */
  const landFocus = (sessionId: string | null): void => {
    requestAnimationFrame(() => {
      const row = sessionId === null ? null : rowElementOf(sessionId)
      ;(row ?? root.current)?.focus()
    })
  }
  const act = (action: MenuAction, sessionId: string, held: boolean): void => {
    if (action === 'select') {
      setSelection(startSelect(sessionId))
      landFocus(sessionId)
      return
    }
    if (held && (action === 'archive' || action === 'unarchive')) {
      landFocus(neighborOf(visibleIds, sessionId))
    }
    ui.act(action, sessionId)
  }
  const press = (sessionId: string): void => {
    if (selection.on) setSelection((current) => toggleRow(current, sessionId))
    else ui.open(sessionId)
  }

  const batch = (action: BatchAction): void => {
    if (picks.ids.length === 0) return
    const patch = batchPatch(action)
    if (patch === null) {
      // Deleting asks first; select mode stays as it is until main has answered, whatever the box does.
      ui.askDelete([...picks.ids], (failed) =>
        setSelection((current) => afterBatchDelete(current, failed)),
      )
      return
    }
    // The rows change at once and the mode ends; if main did not take it all they come back, and so
    // does select mode, with the same rows ticked.
    const ticked = picks
    setSelection(stopSelect())
    void ui.mark(ticked.ids, patch).then((ok) => {
      if (!ok) setSelection((current) => (current.on ? current : ticked))
    })
  }

  /**
   * Esc leaves select mode, unless the search box has it (that closes the search, §全部会话页). Taken
   * on the page's own element: a menu or a box drawn over it is not inside it, and keeps its Esc.
   */
  const selecting = selection.on
  const leave = useRef(leaveSelect)
  useEffect(() => {
    leave.current = leaveSelect
  })
  useEffect(() => {
    const page = root.current
    if (page === null || !selecting) return
    const onEsc = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.target === searchBox.current) return
      event.preventDefault()
      leave.current()
    }
    page.addEventListener('keydown', onEsc)
    return () => page.removeEventListener('keydown', onEsc)
  }, [selecting])
  const onTabKeys = (event: KeyboardEvent): void => {
    const at = TABS.indexOf(tab)
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowLeft'
        ? TABS[(at + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]
        : event.key === 'Home'
          ? TABS[0]
          : event.key === 'End'
            ? TABS.at(-1)
            : undefined
    if (next === undefined) return
    event.preventDefault()
    changeTab(next)
    root.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus()
  }

  const loading = status === 'loading' || (status === 'ready' && more === 'loading')
  const failed = status === 'failed' || (status === 'ready' && more === 'failed')
  // A page that is still being read may hold the first row: nothing is said to be empty before then.
  const settled = status === 'ready' && more === 'done'

  return (
    <section
      ref={root}
      tabIndex={-1}
      data-testid="sessions-page"
      aria-labelledby={headingId}
      className="absolute inset-0 z-[var(--t-z-sticky)] flex flex-col bg-surface-0 outline-none"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col px-6">
        <header className="flex items-center gap-2 pt-6 pb-3">
          <h2
            id={headingId}
            data-testid="sessions-page-title"
            className="min-w-0 flex-1 truncate font-sans text-h2 font-semibold text-text-primary"
          >
            {t('session.page.title')}
          </h2>
          <Button
            ref={searchToggle}
            variant="ghost"
            size="icon-sm"
            data-testid="sessions-search-toggle"
            aria-label={t('session.page.search')}
            aria-expanded={searching}
            onClick={() => {
              if (searching) searchBox.current?.focus()
              else setSearching(true)
            }}
          >
            <SearchIcon />
          </Button>
          {view.canSelect ? (
            <Button
              ref={selectToggle}
              variant="outline"
              size="sm"
              data-testid="sessions-select-toggle"
              aria-pressed={selection.on}
              onClick={() => (selection.on ? leaveSelect() : setSelection(startSelect()))}
              className="font-sans text-ui"
            >
              {t('session.page.select')}
            </Button>
          ) : null}
          <Button
            size="sm"
            data-testid="sessions-new-chat"
            onClick={ui.newChat}
            className="font-sans text-ui"
          >
            {t('sidebar.newChat')}
          </Button>
        </header>

        {selection.on ? (
          <SessionsSelectBar
            count={picks.ids.length}
            check={headerCheck(picks, visibleIds)}
            buttons={batchButtons(tab, picks)}
            onToggleAll={() => setSelection(toggleHeader(picks, visibleIds))}
            onBatch={batch}
            onExit={leaveSelect}
          />
        ) : (
          <div role="tablist" aria-labelledby={headingId} className="flex ctl-h items-center gap-1">
            {TABS.map((name) => (
              <Button
                key={name}
                variant="ghost"
                size="sm"
                role="tab"
                data-testid="sessions-tab"
                data-tab={name}
                aria-selected={tab === name}
                tabIndex={tab === name ? 0 : -1}
                onClick={() => changeTab(name)}
                onKeyDown={onTabKeys}
                className={cn(
                  'font-sans text-ui',
                  tab === name
                    ? 'bg-shell-row-selected text-text-primary'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                {name === 'active' ? t('session.page.tabActive') : t('session.page.tabArchived')}
              </Button>
            ))}
          </div>
        )}

        {searching ? (
          <div className="flex items-center gap-2 py-2">
            <div className="relative min-w-0 flex-1">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                ref={searchBox}
                data-testid="sessions-search"
                aria-label={t('session.page.searchPlaceholder')}
                placeholder={t('session.page.searchPlaceholder')}
                value={query}
                maxLength={SESSION_TITLE_MAX}
                autoComplete="off"
                onChange={(event) => changeQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape') return
                  event.preventDefault()
                  event.stopPropagation()
                  closeSearch()
                }}
                className="pl-8 font-sans"
              />
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="sessions-search-clear"
              aria-label={t('session.page.searchClear')}
              onClick={closeSearch}
            >
              <XIcon />
            </Button>
          </div>
        ) : null}

        <div className="mt-1 flex min-h-0 flex-1 flex-col overflow-y-auto">
          {view.rows.map((row) => (
            <SessionsPageRow
              key={row.sessionId}
              row={row}
              now={now}
              current={row.sessionId === ui.currentId}
              selecting={selection.on}
              picked={picks.ids.includes(row.sessionId)}
              onPress={press}
              onAct={act}
            />
          ))}
          {view.empty === 'tab' && settled ? (
            <p
              data-testid="sessions-empty"
              className="m-auto px-2 py-8 font-sans text-ui text-text-muted"
            >
              {tab === 'active' ? t('session.page.emptyActive') : t('session.page.emptyArchived')}
            </p>
          ) : null}
          {view.empty === 'search' ? (
            <p
              data-testid="sessions-no-match"
              className="px-3 py-8 text-center font-sans text-ui text-text-muted"
            >
              {t('session.page.noMatch', { query })}
            </p>
          ) : null}
          {loading ? (
            <p
              data-testid="sessions-loading"
              className="px-3 py-2 font-sans text-micro text-text-muted"
            >
              {t('session.loading')}
            </p>
          ) : null}
          {failed ? (
            <div
              data-testid="sessions-list-error"
              role="alert"
              className="flex items-center gap-2 px-3 py-2"
            >
              <p className="font-sans text-micro text-text-muted">{t('session.listFailed')}</p>
              <Button
                variant="ghost"
                size="sm"
                data-testid="sessions-list-retry"
                onClick={ui.retry}
                className="font-sans text-ui"
              >
                {t('session.retry')}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
