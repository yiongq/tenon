import { SESSION_TITLE_MAX } from '@tenon-app/contracts'
import { ArrowLeftIcon, SearchIcon, XIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { OpenedBy } from '@/lib/composer-focus'
import { neighborOf } from '@/lib/session-focus'
import { pageView, tabRows } from '@/lib/session-list'
import type { PageTab } from '@/lib/session-list'
import type { MenuAction } from '@/lib/session-menu'
import { deleteFocus, escStep, pageNotes, runBatch } from '@/lib/session-page'
import {
  batchButtons,
  clearPicks,
  headerCheck,
  startSelect,
  stopSelect,
  tickRow,
  toggleHeader,
  toggleRow,
} from '@/lib/session-select'
import type { BatchAction, Selection } from '@/lib/session-select'
import { useCoarseNow } from '@/runtime/clock'
import { focusAtRisk, rowElementOf, useSessionUi } from '@/runtime/session-ui'
import { SessionsPageRow } from './SessionsPageRow'
import { SessionsSelectBar } from './SessionsSelectBar'

const TABS: readonly PageTab[] = ['active', 'archived']

/**
 * The all-sessions page (spec session-basics §全部会话页): it covers the message area, which stays
 * mounted under it with its task running. The second line switches between tabs and selection
 * actions. The search field stays mounted across that switch and filters only the rows the
 * window has read, and asks main for nothing. What the page decides is in lib/session-page.ts.
 */
export function SessionsPage(): JSX.Element {
  const { t, i18n } = useTranslation()
  const ui = useSessionUi()
  const { open, act: actOn, mark, askDelete, closePage } = ui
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
  const refocusAfterDelete = useRef(false)

  const { rows } = ui.list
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
  const pickedIds = useMemo(() => new Set(picks.ids), [picks])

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
  /** The button the keyboard was on is gone (a bar button, the ×): 「选择」 takes the focus, else the page. */
  const landOnToggle = useCallback(() => {
    requestAnimationFrame(() => (selectToggle.current ?? root.current)?.focus())
  }, [])
  useLayoutEffect(() => {
    if (!refocusAfterDelete.current) return
    refocusAfterDelete.current = false
    // Wait for the selection update to mount its replacement toolbar before scheduling focus.
    landOnToggle()
  }, [selection, landOnToggle])
  const leaveSelect = (): void => {
    setSelection(stopSelect())
    landOnToggle()
  }

  /** Once the row the focus was on has left the tab: the row below it, else the one above, else the page. */
  const landFocus = useCallback((sessionId: string | null): void => {
    requestAnimationFrame(() => {
      const row = sessionId === null ? null : rowElementOf(sessionId, 'page')
      ;(row ?? root.current)?.focus()
    })
  }, [])
  const act = useCallback(
    (action: MenuAction, sessionId: string, held: boolean): void => {
      if (action === 'select') {
        setSelection((current) => tickRow(current, sessionId))
        landFocus(sessionId)
        return
      }
      if (held && (action === 'archive' || action === 'unarchive')) {
        landFocus(neighborOf(visibleIds, sessionId))
      }
      actOn(action, sessionId, false, 'page')
    },
    [actOn, landFocus, visibleIds],
  )
  const selecting = selection.on
  const press = useCallback(
    (sessionId: string, by: OpenedBy): void => {
      if (selecting) setSelection((current) => toggleRow(current, sessionId))
      else open(sessionId, by)
    },
    [selecting, open],
  )

  const batch = (action: BatchAction): void => {
    runBatch(
      action,
      picks,
      {
        mark,
        // Deleting asks first; select mode stays as it is until main has answered, whatever the box does.
        // The focus is looked at before the answer changes the page: what it is on then is what the
        // end of select mode may take away. An answer that finds the box closed is late news and
        // leaves the focus where the user has gone.
        askDelete: (ids, onAnswer) =>
          askDelete(
            ids,
            (failed, boxOpen) => {
              const step = deleteFocus({
                someLeft: failed.length > 0,
                boxOpen,
                focusAtRisk: focusAtRisk(),
              })
              if (step === 'toggle') refocusAfterDelete.current = true
              onAnswer(failed)
            },
            'page',
          ),
      },
      setSelection,
    )
    if (action !== 'delete') landOnToggle()
  }

  /**
   * Esc goes one layer at a time (`escStep`): the search box, then select mode, then the page. Taken on
   * the page's own element: a menu or a box drawn over it is not inside it, and keeps its Esc.
   */
  const latest = useRef({ selecting, closeSearch, leaveSelect, closePage })
  useEffect(() => {
    latest.current = { selecting, closeSearch, leaveSelect, closePage }
  })
  useEffect(() => {
    const page = root.current
    if (page === null) return
    const onEsc = (event: globalThis.KeyboardEvent): void => {
      // An Esc that ends an input method's composition is not meant for the page.
      if (event.key !== 'Escape' || event.isComposing) return
      const step = escStep({
        searchFocused: event.target === searchBox.current,
        selecting: latest.current.selecting,
        // Base UI marks the trigger of an open tooltip or menu; its own handler (on the document, so
        // after this one) closes it with this Esc.
        popupOpen: page.querySelector('[data-popup-open]') !== null,
      })
      if (step === 'popup') return
      event.preventDefault()
      if (step === 'close-search') latest.current.closeSearch()
      else if (step === 'leave-select') latest.current.leaveSelect()
      else latest.current.closePage()
    }
    page.addEventListener('keydown', onEsc)
    return () => page.removeEventListener('keydown', onEsc)
  }, [])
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

  // A page that is still being read may hold the first row: nothing is said to be empty before then.
  const notes = pageNotes(view.empty, ui.list)
  const searchButton = (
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
  )

  return (
    <section
      ref={root}
      tabIndex={-1}
      data-testid="sessions-page"
      aria-labelledby={headingId}
      className="absolute inset-0 z-[var(--t-z-sticky)] flex flex-col bg-surface-0 outline-none"
    >
      {/* Reserve matching scrollbar gutters so the title and rows stay aligned on classic scrollbars. */}
      <div className="shrink-0 overflow-hidden [scrollbar-gutter:stable_both-edges]">
        <div className="mx-auto w-full max-w-[864px] px-12">
          <header className="-ml-9 flex items-center gap-2 pt-6 pb-3">
            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="sessions-back"
              aria-label={t('session.page.back')}
              onClick={closePage}
            >
              <ArrowLeftIcon />
            </Button>
            <h2
              id={headingId}
              data-testid="sessions-page-title"
              className="min-w-0 flex-1 truncate font-sans text-h2 font-semibold text-text-primary"
            >
              {t('session.page.title')}
            </h2>
          </header>

          {selection.on ? (
            <SessionsSelectBar
              search={searchButton}
              count={picks.ids.length}
              check={headerCheck(picks, visibleIds)}
              buttons={batchButtons(tab, picks)}
              onToggleAll={() => setSelection(toggleHeader(picks, visibleIds))}
              onBatch={batch}
              onExit={leaveSelect}
            />
          ) : (
            <div
              data-testid="sessions-toolbar"
              className="flex flex-wrap items-center justify-between gap-x-3 border-b border-border-subtle"
            >
              <div role="tablist" aria-labelledby={headingId} className="flex items-center gap-3">
                {TABS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    data-testid="sessions-tab"
                    data-tab={name}
                    aria-selected={tab === name}
                    tabIndex={tab === name ? 0 : -1}
                    onClick={() => changeTab(name)}
                    onKeyDown={onTabKeys}
                    className="h-8 border-b-2 border-transparent px-0.5 font-sans text-ui font-medium whitespace-nowrap text-text-secondary transition-colors outline-none select-none hover:text-text-primary focus-visible:inset-ring-2 focus-visible:inset-ring-border-focus aria-selected:border-text-primary aria-selected:text-text-primary"
                  >
                    {name === 'active'
                      ? t('session.page.tabActive')
                      : t('session.page.tabArchived')}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2">
                {searchButton}
                {view.canSelect ? (
                  <Button
                    ref={selectToggle}
                    variant="outline"
                    size="sm"
                    data-testid="sessions-select-toggle"
                    onClick={() => setSelection(startSelect())}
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
              </div>
            </div>
          )}

          {searching ? (
            <div className="relative py-2">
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
                className="rounded-[var(--t-radius-control,8px)] px-8 font-sans"
              />
              <Button
                variant="ghost"
                size="icon-sm"
                data-testid="sessions-search-clear"
                aria-label={t('session.page.searchClear')}
                className="absolute top-1/2 right-1 -translate-y-1/2 active:not-aria-[haspopup]:-translate-y-1/2"
                onClick={closeSearch}
              >
                <XIcon />
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      <div
        data-testid="sessions-list"
        className="mt-1 min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]"
      >
        <div className="mx-auto flex min-h-full w-full max-w-[864px] flex-col px-12">
          {view.rows.map((row) => (
            <SessionsPageRow
              key={row.sessionId}
              row={row}
              now={now}
              selecting={selection.on}
              picked={pickedIds.has(row.sessionId)}
              onPress={press}
              onAct={act}
            />
          ))}
          {notes.empty ? (
            <p
              data-testid="sessions-empty"
              className="m-auto px-2 py-8 font-sans text-ui text-text-muted"
            >
              {tab === 'active' ? t('session.page.emptyActive') : t('session.page.emptyArchived')}
            </p>
          ) : null}
          {notes.noMatch ? (
            <p
              data-testid="sessions-no-match"
              className="px-3 py-8 text-center font-sans text-ui text-text-muted"
            >
              {t('session.page.noMatch', { query })}
            </p>
          ) : null}
          {notes.loading ? (
            <p
              data-testid="sessions-loading"
              className="px-3 py-2 font-sans text-micro text-text-muted"
            >
              {t('session.loading')}
            </p>
          ) : null}
          {notes.failed ? (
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
