import { SESSION_FIRST_TEXT_MAX, SESSION_TITLE_MAX } from '@tenon-app/contracts'
import type { SessionListItem } from '@tenon-app/contracts'
import { firstSentence } from './first-sentence'

/**
 * A row of the session list as this window holds it (session-basics §渲染端 「数据」): what
 * `session.list` answered, and `changedAt`, the moment the user last changed it HERE (a local edit
 * or the answer to one), which `mergePage` reads to keep a newer local value over an older page.
 */
export type ListRow = SessionListItem & { readonly changedAt?: number }

/** The 「最近」 group shows this many rows (spec §侧栏). */
export const RECENT_MAX = 8

/** The list's own order: latest activity first, equal times by id (the order `session.list` has). */
export function compareRows(a: SessionListItem, b: SessionListItem): number {
  if (a.activeAt !== b.activeAt) return b.activeAt - a.activeAt
  if (a.sessionId === b.sessionId) return 0
  return a.sessionId < b.sessionId ? -1 : 1
}

/**
 * What a row is called: the name the user gave it, else the first sentence of its first text on one
 * line (as `lib/session-title.ts` cuts it), else `untitled`, which the caller translates.
 */
export function rowTitle(
  row: Pick<SessionListItem, 'title' | 'firstText'>,
  locale: string,
  untitled: string,
): string {
  if (row.title !== null) return row.title
  const sentence = firstSentence(row.firstText ?? '', locale).replaceAll(/\s+/g, ' ')
  return sentence === '' ? untitled : sentence
}

/**
 * What the top bar calls the session on screen. The name the user gave is the row's. Without one the
 * title is the whole first sentence (docs/ux/components.md 「顶栏标题」: kept whole, shortened on
 * screen only by the bar's width), which the row does not have when the sentence is longer than
 * `firstText` (cut to 200 units): then, and only then, the sentence of the messages the window holds
 * is taken, when it is the one the row starts. Otherwise the row's own default is used: a short first
 * line is all the row has, and what the window holds may be the tail of a long session, whose earliest
 * loaded message merely begins with the same letters.
 */
export function topBarTitle(
  row: Pick<SessionListItem, 'title' | 'firstText'>,
  loaded: string,
  locale: string,
  untitled: string,
): string {
  const own = rowTitle(row, locale, untitled)
  if (row.title !== null) return own
  const text = (row.firstText ?? '').trim()
  // Cut by main (199 or 200 units, a pair never halved), and the cut text is one sentence: it goes on.
  const cut = text.length >= SESSION_FIRST_TEXT_MAX - 1 && own === text.replaceAll(/\s+/g, ' ')
  return cut && loaded.startsWith(own) ? loaded : own
}

/**
 * The text a title box starts with: the title shown, cut to what a title can be (`SESSION_TITLE_MAX`
 * UTF-16 units), a surrogate pair never halved.
 */
export function titleDraft(shown: string): string {
  if (shown.length <= SESSION_TITLE_MAX) return shown
  const end =
    shown.codePointAt(SESSION_TITLE_MAX - 1)! > 0xffff ? SESSION_TITLE_MAX - 1 : SESSION_TITLE_MAX
  return shown.slice(0, end)
}

/**
 * A title as main stores it (`normalizeTitle` of the main process's session.ts, the same rule): control
 * characters become spaces, runs of white space become one, the ends are trimmed. Nothing left means
 * no name of its own. The window needs it to tell a save that changes nothing from one that does.
 */
export function normalizeTitle(title: string): string {
  return title
    .replaceAll(/\p{Cc}/gu, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
}

/**
 * What saving a typed title does (spec §改名、归档、删除): nothing, when the normalised result is the
 * title shown already (or is empty on a row that has no name of its own); otherwise a rename to the
 * normalised text, where the empty text clears the name.
 */
export function titleEdit(
  row: Pick<SessionListItem, 'title' | 'firstText'>,
  typed: string,
  locale: string,
  untitled: string,
  /** The title on screen when it is not `rowTitle` (the top bar's whole sentence). */
  shown: string = rowTitle(row, locale, untitled),
): { readonly send: false } | { readonly send: true; readonly title: string } {
  const title = normalizeTitle(typed)
  // The box opens on `titleDraft(shown)`: saving it as it opened (trimmed as any save is) is no change.
  if (title === shown || title === normalizeTitle(titleDraft(shown))) return { send: false }
  if (title === '' && row.title === null) return { send: false }
  return { send: true, title }
}

/** What pin, unread and archive can be set to at once (`session.mark`'s request, less the ids). */
export interface MarkPatch {
  readonly pinned?: boolean
  readonly unread?: boolean
  readonly archived?: boolean
}

/**
 * A row as `session.mark` will leave it, for the window to show before main has answered (§改名、归档、
 * 删除): archiving drops the pin, an archived row takes no pin (main ignores that part of a batch).
 */
export function applyMark(row: ListRow, patch: MarkPatch, now: number): ListRow {
  let next: ListRow = row
  if (patch.unread !== undefined) next = { ...next, unread: patch.unread }
  if (patch.archived !== undefined) {
    next = { ...next, archived: patch.archived, ...(patch.archived ? { pinnedAt: null } : {}) }
  }
  if (patch.pinned !== undefined && !next.archived) {
    next = { ...next, pinnedAt: patch.pinned ? now : null }
  }
  return next
}

/** The two tabs of the all-sessions page: 「进行中」 (not archived) and 「已归档」. */
export type PageTab = 'active' | 'archived'

/**
 * The rows of one tab of the all-sessions page (spec session-basics §全部会话页), newest activity first,
 * equal times by id. 「进行中」 is every row that is not archived, a pinned one among the others and not
 * grouped: the page is for finding, and the pinned rows have their group in the sidebar. Nothing handed
 * in is changed.
 */
export function tabRows(rows: readonly ListRow[], tab: PageTab): ListRow[] {
  return rows.filter((row) => row.archived === (tab === 'archived')).toSorted(compareRows)
}

/**
 * Whether the title a row SHOWS (`rowTitle`: the name the user gave it, else the first sentence of its
 * first text, else `untitled`) contains `query`, whatever the case. An empty query matches every row;
 * nothing but the shown title is looked at.
 */
export function matchTitle(
  row: Pick<SessionListItem, 'title' | 'firstText'>,
  query: string,
  locale: string,
  untitled: string,
): boolean {
  if (query === '') return true
  return rowTitle(row, locale, untitled)
    .toLocaleLowerCase(locale)
    .includes(query.toLocaleLowerCase(locale))
}

/** What the all-sessions page draws for a tab and a search word (spec session-basics §全部会话页). */
export interface PageView {
  /** The rows drawn: the tab's rows whose shown title matches, newest first. */
  readonly rows: readonly ListRow[]
  /**
   * What stands where the rows would be: `tab` when the tab has no row at all (its own sentence,
   * whatever the word), `search` when it has rows and none matches, null when there are rows to draw.
   */
  readonly empty: 'tab' | 'search' | null
  /** 「选择」 is drawn: the tab has any row, looking at no search word. */
  readonly canSelect: boolean
}

export function pageView(
  rows: readonly ListRow[],
  tab: PageTab,
  query: string,
  locale: string,
  untitled: string,
): PageView {
  const inTab = tabRows(rows, tab)
  const shown = inTab.filter((row) => matchTitle(row, query, locale, untitled))
  return {
    rows: shown,
    empty: inTab.length === 0 ? 'tab' : shown.length === 0 ? 'search' : null,
    canSelect: inTab.length > 0,
  }
}

export interface SidebarGroups {
  /** 「置顶」: pinned and not archived, the latest pin first. */
  readonly pinned: readonly ListRow[]
  /** 「最近」: neither pinned nor archived, the `RECENT_MAX` with the latest activity. */
  readonly recent: readonly ListRow[]
  /** 「查看全部」 is drawn: there is any row at all. */
  readonly viewAll: boolean
  /** There is none: 「还没有对话」. */
  readonly empty: boolean
}

/** The sidebar's two groups and its footer, from every row read so far in any order. */
export function sidebarGroups(rows: readonly ListRow[]): SidebarGroups {
  const open = rows.filter((row) => !row.archived)
  const pinned = open
    .filter((row) => row.pinnedAt !== null)
    .toSorted(
      (a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0) || (a.sessionId < b.sessionId ? -1 : 1),
    )
  const recent = open
    .filter((row) => row.pinnedAt === null)
    .toSorted(compareRows)
    .slice(0, RECENT_MAX)
  return { pinned, recent, viewAll: rows.length > 0, empty: rows.length === 0 }
}

/** What the sidebar's session section draws (spec §侧栏). */
export type SidebarBody = 'loading' | 'failed' | 'groups' | 'empty' | 'archived'

/**
 * The section's body from the list's status and its groups: the two groups when any holds a row;
 * 「还没有对话」 only when there is no row at all; with archived rows alone the heading stands by
 * itself, because the sessions exist and the page that lists them is segment 3's.
 */
export function sidebarBody(
  status: 'loading' | 'failed' | 'ready',
  groups: SidebarGroups,
): SidebarBody {
  if (status !== 'ready') return status
  if (groups.pinned.length > 0 || groups.recent.length > 0) return 'groups'
  return groups.empty ? 'empty' : 'archived'
}

export interface MergeContext {
  /** When the re-read that brought `page` began. */
  readonly startedAt: number
  /** Ids a delete is under way for. */
  readonly deleting: ReadonlySet<string>
  /** Ids this window deleted. */
  readonly deleted: ReadonlySet<string>
}

/**
 * Folds a page just read into the rows the window holds (spec §渲染端 「数据」). A read is slow and
 * the user keeps working, so its answer can describe a world that is gone: the rows deleted here, or
 * being deleted, never come back; a row the user changed here after the read began keeps its title,
 * pin, archive and unread mark and takes only the page's `activeAt` and `firstText`; a row the page
 * does not have stays. The result is in list order. Nothing handed in is changed.
 */
export function mergePage(
  rows: readonly ListRow[],
  page: readonly ListRow[],
  context: MergeContext,
): ListRow[] {
  const gone = (sessionId: string): boolean =>
    context.deleting.has(sessionId) || context.deleted.has(sessionId)
  const merged = new Map<string, ListRow>()
  for (const row of rows) if (!gone(row.sessionId)) merged.set(row.sessionId, row)
  for (const incoming of page) {
    if (gone(incoming.sessionId)) continue
    const held = merged.get(incoming.sessionId)
    if (held?.changedAt !== undefined && held.changedAt >= context.startedAt) {
      merged.set(incoming.sessionId, {
        ...held,
        activeAt: incoming.activeAt,
        firstText: incoming.firstText,
      })
    } else {
      merged.set(incoming.sessionId, incoming)
    }
  }
  return [...merged.values()].toSorted(compareRows)
}
