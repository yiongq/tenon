/**
 * What a session LIST needs from the Tape (docs/features/session-basics §kernel): which sessions are
 * roots, a page of them newest first with the start of their first message, and which sessions are a
 * root's sub-agent sessions. All of it is read through the Tape facade, so the memory store and the
 * SQLite store answer the same way; nothing here writes.
 *
 * One rule decides "root": the `session/profile_set` of a session's own source carries no `subagentOf`
 * (a 01-era session has no such fact at all and is a root too). A sub-agent session always opens with
 * `[session/start, session/profile_set]` in one batch (`loop/mailbox.ts`, the `opening` of a child), so
 * only the first TWO rows of its own source are read: more is wasted I/O, because the first row is the
 * start and the system prompt that follows it is large (P3: the rest of the 8 rows was 84–89% of the
 * time a full listing took).
 *
 * The store port has no "children of" query and no unbounded read, so a scan is a walk over
 * `listSessions` pages (`sessionRows`), newest first, with a cursor that can stand inside a run of
 * sessions with one `updatedAt`.
 */
import { readSessionEntries } from '../loop/batch.js'
import type { ContentBlock } from '../provider/types.js'
import type { SessionSummary } from '../tape/store.js'
import { MAX_READ_LIMIT, assertReadLimit } from '../tape/store.js'
import type { Tape } from '../tape/tape.js'

/** How much of a conversation's first message a list row carries (UTF-16 units). */
export const FIRST_TEXT_MAX = 200

/** Where the next page of `listRootSessions` starts: strictly after this row in list order. */
export interface SessionListCursor {
  readonly activeAt: number
  readonly sessionId: string
}

export interface RootSessionRow {
  readonly sessionId: string
  /** The session projection's `updatedAt`. */
  readonly activeAt: number
  /** The first user message's text, cut at `FIRST_TEXT_MAX`; null when it has none. */
  readonly firstText: string | null
}

type ListingTape = Pick<Tape, 'listMessages' | 'listSessions' | 'readBySource' | 'readRange'>

/**
 * Whether the session exists, and the id of its parent when it is a sub-agent's. Two rows of its own
 * source (`session/start`, then `session/profile_set` in the same batch); an empty read is a session
 * this store has no facts for.
 */
export async function parentOf(
  tape: Pick<Tape, 'readBySource'>,
  sessionId: string,
): Promise<{ readonly exists: boolean; readonly parent: string | null }> {
  const first = await tape.readBySource({
    sessionId,
    sourceType: 'session',
    sourceId: sessionId,
    limit: 2,
  })
  const profile = first.find((entry) => entry.name === 'session/profile_set')
  const parent = (profile?.payload['subagentOf'] as { sessionId?: unknown } | undefined)?.sessionId
  return { exists: first.length > 0, parent: typeof parent === 'string' ? parent : null }
}

/** Whether `row` comes strictly after `cursor` in list order (`updatedAt` descending, id ascending). */
function isAfter(
  row: { updatedAt: number; sessionId: string },
  cursor: SessionListCursor,
): boolean {
  return (
    row.updatedAt < cursor.activeAt ||
    (row.updatedAt === cursor.activeAt && row.sessionId > cursor.sessionId)
  )
}

/**
 * Every session of the store, sub-agent sessions and empty ones included, in `listSessions` order,
 * starting strictly after `after`. The port's own cursor is "`updatedAt` strictly below", which cannot
 * stand inside a run of sessions with one `updatedAt`; so each page is read from `activeAt + 1` and the
 * rows up to the cursor are skipped. A run of more than `MAX_READ_LIMIT` sessions with one `updatedAt`
 * cannot be passed — the walk would read the same page again — and ends there instead of looping.
 */
async function* sessionRows(
  tape: Pick<Tape, 'listSessions'>,
  after?: SessionListCursor,
): AsyncGenerator<SessionSummary> {
  let cursor = after
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- the next page starts where this one ended
    const page = await tape.listSessions({
      limit: MAX_READ_LIMIT,
      ...(cursor === undefined ? {} : { updatedBefore: cursor.activeAt + 1 }),
    })
    for (const row of page) {
      if (cursor === undefined || isAfter(row, cursor)) yield row
    }
    const last = page.at(-1)
    if (page.length < MAX_READ_LIMIT || last === undefined) return
    const next = { activeAt: last.updatedAt, sessionId: last.sessionId }
    if (cursor !== undefined && !isAfter(last, cursor)) return
    cursor = next
  }
}

function isHigh(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff
}

function isLow(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff
}

/** At most `FIRST_TEXT_MAX` units, one fewer when the cut would split a surrogate pair. */
function cutFirstText(text: string): string {
  if (text.length <= FIRST_TEXT_MAX) return text
  let cut = FIRST_TEXT_MAX
  if (isHigh(text.charCodeAt(cut - 1)) && isLow(text.charCodeAt(cut))) cut -= 1
  return text.slice(0, cut)
}

/**
 * The first message row, when it is the user's and has a text block: those blocks, joined by `\n`, cut
 * at `FIRST_TEXT_MAX`. A list row carries it, and so does the one row `session.rename` and
 * `session.mark` answer with when the walk over the list does not reach it.
 */
export async function firstTextOf(
  tape: Pick<Tape, 'listMessages'>,
  sessionId: string,
): Promise<string | null> {
  // `afterOrderSeq` makes the read ascending: the head of the conversation, not its tail.
  const [first] = await tape.listMessages({ sessionId, limit: 1, afterOrderSeq: 0 })
  if (first === undefined || first.role !== 'user') return null
  const texts = first.content
    .filter((block): block is Extract<ContentBlock, { type: 'text' }> => block.type === 'text')
    .map((block) => block.text)
  return texts.length === 0 ? null : cutFirstText(texts.join('\n'))
}

/** `SessionService.listRootSessions`. */
export async function listRootSessions(
  tape: ListingTape,
  q: { readonly limit: number; readonly after?: SessionListCursor },
): Promise<{ items: readonly RootSessionRow[]; next: SessionListCursor | null }> {
  assertReadLimit(q.limit, 'limit')
  const items: RootSessionRow[] = []
  let more = false
  for await (const row of sessionRows(tape, q.after)) {
    // `lastMessageAt` is written by `message/*` facts only: a session without one has nothing to show.
    if (row.lastMessageAt === null) continue
    // oxlint-disable-next-line no-await-in-loop -- one session's two rows at a time
    if ((await parentOf(tape, row.sessionId)).parent !== null) continue
    if (items.length === q.limit) {
      // One more listed session exists, so the page has a successor.
      more = true
      break
    }
    items.push({
      sessionId: row.sessionId,
      activeAt: row.updatedAt,
      // oxlint-disable-next-line no-await-in-loop -- one session's first message at a time
      firstText: await firstTextOf(tape, row.sessionId),
    })
  }
  const last = items.at(-1)
  return {
    items,
    next:
      more && last !== undefined ? { activeAt: last.activeAt, sessionId: last.sessionId } : null,
  }
}

/** `SessionService.rootSessionIds`. */
export async function rootSessionIds(
  tape: Pick<Tape, 'readBySource'>,
  sessionIds: readonly string[],
): Promise<ReadonlySet<string>> {
  assertReadLimit(sessionIds.length, 'sessionIds')
  const roots = new Set<string>()
  for (const sessionId of new Set(sessionIds)) {
    // oxlint-disable-next-line no-await-in-loop -- one session's two rows at a time
    const { exists, parent } = await parentOf(tape, sessionId)
    if (exists && parent === null) roots.add(sessionId)
  }
  return roots
}

/** `SessionService.childSessionsOf`: one walk over every session, whatever the number of roots. */
export async function childSessionsOf(
  tape: Pick<Tape, 'listSessions' | 'readBySource'>,
  rootIds: readonly string[],
): Promise<ReadonlyMap<string, readonly string[]>> {
  assertReadLimit(rootIds.length, 'rootIds')
  const children = new Map<string, string[]>(
    [...new Set(rootIds)].map((rootId) => [rootId, []] as const),
  )
  for await (const row of sessionRows(tape)) {
    if (children.has(row.sessionId)) continue
    // oxlint-disable-next-line no-await-in-loop -- one session's two rows at a time
    const { parent } = await parentOf(tape, row.sessionId)
    if (parent !== null) children.get(parent)?.push(row.sessionId)
  }
  return children
}

/**
 * The sub-agent sessions the root's CURRENT incarnation names in its `session/parent_link` facts. A
 * child started before the last clear is not here — its link went with the old facts — which is why a
 * delete also takes the scan's answer.
 */
export async function linkedChildren(
  tape: Pick<Tape, 'readRange'>,
  rootId: string,
): Promise<readonly string[]> {
  const entries = await readSessionEntries(tape, rootId)
  const ids: string[] = []
  for (const entry of entries) {
    if (entry.name !== 'session/parent_link') continue
    const child = (entry.payload['child'] as { sessionId?: unknown } | undefined)?.sessionId
    if (typeof child === 'string') ids.push(child)
  }
  return ids
}
