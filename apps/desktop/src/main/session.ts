import { stat } from 'node:fs/promises'
import {
  SESSION_BATCH_MAX,
  registerRoute,
  sessionDelete,
  sessionDeletePreview,
  sessionLatest,
  sessionList,
  sessionMark,
  sessionMessages,
  sessionRename,
} from '@tenon-app/contracts'
import type {
  ContentBlockContract,
  IpcMainLike,
  MessageRowContract,
  SessionListItem,
} from '@tenon-app/contracts'
import { firstTextOf } from '@tenon-app/kernel'
import type {
  AbsolutePath,
  ContentBlock,
  LatestSession,
  SessionListCursor,
  SessionMessageRow,
  SessionMetaPatch,
  SessionMetaRow,
  SessionService,
  TapeStore,
} from '@tenon-app/kernel'
import type { RunRegistry } from './chat.js'
import type { DesktopQueue } from './queue.js'
import type { SessionRemoval } from './session-removal.js'

/**
 * Reading the stored conversation back (spec 01 §desktop 接线): what the renderer opens on after a
 * restart, and one page of a session's messages. Both are reads — appending to the tape happens
 * only through `chat.send`, and both routes go through the contracts registry, never through a
 * bare `ipcMain.handle`.
 *
 * `limit` is bounded by the schema, so an unbounded read cannot even be expressed on this
 * boundary (invariant 16 says the same thing one layer down).
 *
 * session-basics adds the list of conversations and what is done to it: `session.list`, `session.rename`,
 * `session.mark`, `session.deletePreview` and `session.delete`. The renderer only gives ids; which of
 * them is a root session, which folders exist and what is swept is decided here, from main's own data.
 */
export interface SessionRoutesDeps {
  ipcMain: IpcMainLike
  /** `null` when `sessions.db` could not be opened: there is nothing to restore, honestly. */
  sessions: SessionService | null
  /** Startup recovery: what the restore reads waits for it (spec 02 §启动恢复与发送防护). */
  gate?: Promise<void>
  /**
   * The store `sessions` writes through: where `session_meta` lives, and whether an id still has a
   * head. Absent or null, the five list routes answer as for an empty store.
   */
  tape?: Pick<TapeStore, 'head' | 'listMessages' | 'readSessionMeta' | 'writeSessionMeta'> | null
  /** What `session.delete` stops, waits for and removes with (session-removal.ts). */
  removal?: Pick<SessionRemoval, 'delete' | 'reserve'> | null
  /** The queued messages of a root that is deleted go with it. */
  queue?: Pick<DesktopQueue, 'dropRoot'> | null
  /**
   * The roots this run has deleted: shared with `refuseWhileRemoving`, so a send to one of them is
   * refused and cannot create it again (E2).
   */
  deleted?: Set<string>
  /** The orphan sweep (session-removal.ts), run once at the end of every `session.delete`. */
  sweep?: () => Promise<void>
  /** Read per call: main makes the registry after the routes' dependencies. */
  runs?: () => Pick<RunRegistry, 'running'> | null
  /** A session's dedicated folder, as `workspace.ts` places it; `deletePreview` only looks, never makes. */
  dedicatedFolder?: (sessionId: string) => AbsolutePath
  /** One line per delete that failed; the renderer only learns which ids. */
  log?: (line: string) => void
}

/**
 * A title as it is stored: control characters become spaces, runs of white space become one space, and
 * the ends are trimmed. Nothing is left means no title of its own (the caller stores null).
 */
export function normalizeTitle(title: string): string {
  return title
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function registerSessionRoutes(deps: SessionRoutesDeps): void {
  const { ipcMain, sessions, gate } = deps
  registerSessionListRoutes(deps)
  registerRoute(ipcMain, sessionLatest, async ({ limit }) => {
    await gate
    if (sessions === null) return null
    const kernelPick = await sessions.latestSession({ limit })
    if (kernelPick === null) return null
    const latest = await unarchivedLatest(deps, kernelPick, limit)
    // Copied out of the readonly view the kernel hands back: the response schema owns what
    // crosses, and a shared array would let a handler hold a reference into the kernel's answer.
    return latest === null
      ? null
      : { sessionId: latest.sessionId, messages: latest.messages.map(projectedRow) }
  })

  registerRoute(ipcMain, sessionMessages, async (query) => {
    if (sessions === null) return []
    // Rebuilt key by key: an optional property that is PRESENT and undefined is not the same as
    // an absent one under exactOptionalPropertyTypes, and the cursors are optional on both sides.
    const rows = await sessions.listMessages({
      sessionId: query.sessionId,
      limit: query.limit,
      ...(query.afterOrderSeq === undefined ? {} : { afterOrderSeq: query.afterOrderSeq }),
      ...(query.beforeOrderSeq === undefined ? {} : { beforeOrderSeq: query.beforeOrderSeq }),
    })
    return rows.map(projectedRow)
  })
}

/** What the five list routes need; each is absent in a test that only reads. */
interface ListDeps {
  readonly sessions: SessionService
  readonly tape: NonNullable<SessionRoutesDeps['tape']>
}

function listDepsOf(deps: SessionRoutesDeps): ListDeps | null {
  return deps.sessions === null || deps.tape === undefined || deps.tape === null
    ? null
    : { sessions: deps.sessions, tape: deps.tape }
}

/** A list row from what the kernel read of the session and what `session_meta` holds for it. */
function itemOf(
  row: { readonly sessionId: string; readonly activeAt: number; readonly firstText: string | null },
  meta: SessionMetaRow | undefined,
): SessionListItem {
  return {
    sessionId: row.sessionId,
    title: meta?.title ?? null,
    firstText: row.firstText,
    activeAt: row.activeAt,
    pinnedAt: meta?.pinnedAt ?? null,
    archived: meta?.archivedAt != null,
    unread: meta?.unread ?? false,
  }
}

/** Every id's row, read in one query; `readSessionMeta` takes at least one id. */
async function metaOf(
  tape: ListDeps['tape'],
  sessionIds: readonly string[],
): Promise<ReadonlyMap<string, SessionMetaRow>> {
  return sessionIds.length === 0 ? new Map() : tape.readSessionMeta(sessionIds)
}

/**
 * The newest root that is not archived, with the tail of its conversation: `session.latest`'s answer
 * when the kernel's pick is archived (an archived conversation is put away, not what a restart opens
 * on). Roots come back newest first with messages only; none left means everything is archived.
 */
async function unarchivedLatest(
  deps: SessionRoutesDeps,
  kernelPick: LatestSession,
  limit: number,
): Promise<LatestSession | null> {
  const listed = listDepsOf(deps)
  if (listed === null) return kernelPick
  const { sessions, tape } = listed
  const picked = await metaOf(tape, [kernelPick.sessionId])
  if (picked.get(kernelPick.sessionId)?.archivedAt == null) return kernelPick
  let after: SessionListCursor | undefined
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- the next page starts where this one ended
    const page = await sessions.listRootSessions({
      limit: SESSION_BATCH_MAX,
      ...(after === undefined ? {} : { after }),
    })
    // oxlint-disable-next-line no-await-in-loop -- the marks of this page, before the next is read
    const marks = await metaOf(
      tape,
      page.items.map((row) => row.sessionId),
    )
    const open = page.items.find((row) => marks.get(row.sessionId)?.archivedAt == null)
    if (open !== undefined) {
      return {
        sessionId: open.sessionId,
        // oxlint-disable-next-line no-await-in-loop -- one read, then the loop is over
        messages: await sessions.listMessages({ sessionId: open.sessionId, limit }),
      }
    }
    if (page.next === null) return null
    after = page.next
  }
}

/** How many of the list's rows one step of `rowsOf` reads while it looks for the sessions asked about. */
const ROWS_STEP = 50

/**
 * The rows `session.rename` and `session.mark` answer with, found where `session.list` finds them: by
 * walking its own pages (`listRootSessions`), so `activeAt` and `firstText` are the list's, to the
 * unit, whatever the head has seen since (a fact that does not move the session projection). The
 * Tape has no query by session id, so the walk starts where the newest of the asked sessions can
 * first appear — a row is not later than its head, unless a clock that went back stamped the last
 * fact before the last message — and stops when all are found. One the walk does not find has the
 * head's time and the first text the list would show. A root with no message is not in the list at
 * all: its row has the head's time and no first text.
 */
async function rowsOf(
  { sessions, tape }: ListDeps,
  sessionIds: readonly string[],
): Promise<Map<string, { readonly activeAt: number; readonly firstText: string | null }>> {
  const rows = new Map<string, { readonly activeAt: number; readonly firstText: string | null }>()
  const heads = await Promise.all(sessionIds.map((id) => tape.head(id)))
  const speakers = await Promise.all(
    sessionIds.map(async (id) => (await tape.listMessages({ sessionId: id, limit: 1 })).length > 0),
  )
  const wanted = new Set<string>()
  let newest = -Infinity
  sessionIds.forEach((id, index) => {
    const head = heads[index]
    if (head === null || head === undefined) return
    // A root without a message is not listed: it has nothing to look for.
    if (speakers[index] === true) {
      wanted.add(id)
      newest = Math.max(newest, head.updatedAt)
    } else {
      rows.set(id, { activeAt: head.updatedAt, firstText: null })
    }
  })
  let after: SessionListCursor | undefined =
    wanted.size === 0 ? undefined : { activeAt: newest, sessionId: '' }
  while (after !== undefined && wanted.size > 0) {
    // oxlint-disable-next-line no-await-in-loop -- the next page starts where this one ended
    const page = await sessions.listRootSessions({ limit: ROWS_STEP, after })
    for (const row of page.items) {
      if (!wanted.delete(row.sessionId)) continue
      rows.set(row.sessionId, { activeAt: row.activeAt, firstText: row.firstText })
    }
    after = page.next ?? undefined
  }
  // Not found by the walk: the list row is later than the head (a clock that went back stamped the
  // last fact before the last message) or the session left the list meanwhile. The head's time stands
  // in for `activeAt`; the text is the one the list would show, read from the first message.
  await Promise.all(
    [...wanted].map(async (id) => {
      const head = heads[sessionIds.indexOf(id)]
      if (head === null || head === undefined) return
      rows.set(id, { activeAt: head.updatedAt, firstText: await firstTextOf(tape, id) })
    }),
  )
  return rows
}

/** One id once, in the order given. */
function distinct(ids: readonly string[]): string[] {
  return [...new Set(ids)]
}

async function folderExists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

function registerSessionListRoutes(deps: SessionRoutesDeps): void {
  const { ipcMain, gate } = deps
  const listed = (): ListDeps | null => listDepsOf(deps)

  registerRoute(ipcMain, sessionList, async ({ limit, after }) => {
    await gate
    const store = listed()
    if (store === null) return { items: [], next: null }
    const page = await store.sessions.listRootSessions({
      limit,
      ...(after === undefined ? {} : { after }),
    })
    const marks = await metaOf(
      store.tape,
      page.items.map((row) => row.sessionId),
    )
    return {
      items: page.items.map((row) => itemOf(row, marks.get(row.sessionId))),
      next:
        page.next === null
          ? null
          : { activeAt: page.next.activeAt, sessionId: page.next.sessionId },
    }
  })

  // Rename and mark write `session_meta` only, never a fact: they do not wait for startup recovery.
  registerRoute(ipcMain, sessionRename, async ({ sessionId, title }) => {
    const store = listed()
    if (store === null || !(await store.sessions.rootSessionIds([sessionId])).has(sessionId)) {
      return { ok: false as const, code: 'unknown-session' as const }
    }
    const normalized = normalizeTitle(title)
    const written = await store.tape.writeSessionMeta(
      sessionId,
      { title: normalized === '' ? null : normalized },
      Date.now(),
    )
    const row = written === null ? undefined : (await rowsOf(store, [sessionId])).get(sessionId)
    return written === null || row === undefined
      ? { ok: false as const, code: 'unknown-session' as const }
      : { ok: true as const, item: itemOf({ sessionId, ...row }, written) }
  })

  registerRoute(ipcMain, sessionMark, async (request) => {
    const store = listed()
    if (store === null) return { items: [] }
    const roots = await store.sessions.rootSessionIds(request.sessionIds)
    const ids = distinct(request.sessionIds).filter((id) => roots.has(id))
    const before = await metaOf(store.tape, ids)
    const now = Date.now()
    const answered: Array<{ sessionId: string; meta: SessionMetaRow | undefined }> = []
    for (const sessionId of ids) {
      const current = before.get(sessionId)
      const patch = markPatch(request, current, now)
      // A patch with nothing in it (a pin on an archived row, alone) writes nothing: the row is
      // answered as it is.
      const written =
        Object.keys(patch).length === 0
          ? current
          : // oxlint-disable-next-line no-await-in-loop -- one session at a time keeps a batch's writes in order
            await store.tape.writeSessionMeta(sessionId, patch, now)
      // The session is gone since the roots were read: nothing to answer for it.
      if (written !== null) answered.push({ sessionId, meta: written })
    }
    // One walk over the list's pages for the whole batch.
    const rows = await rowsOf(
      store,
      answered.map((one) => one.sessionId),
    )
    return {
      items: answered.flatMap(({ sessionId, meta }) => {
        const row = rows.get(sessionId)
        return row === undefined ? [] : [itemOf({ sessionId, ...row }, meta)]
      }),
    }
  })

  registerRoute(ipcMain, sessionDeletePreview, async ({ sessionIds }) => {
    const store = listed()
    if (store === null) return { withFolder: 0, running: false }
    const roots = distinct([...(await store.sessions.rootSessionIds(sessionIds))])
    const live = new Set(deps.runs?.()?.running() ?? [])
    const folders = await Promise.all(
      roots.map((id) =>
        deps.dedicatedFolder === undefined ? false : folderExists(deps.dedicatedFolder(id)),
      ),
    )
    return {
      withFolder: folders.filter(Boolean).length,
      running: roots.some((id) => live.has(id)),
    }
  })

  registerRoute(ipcMain, sessionDelete, async ({ sessionIds }) => {
    await gate
    const store = listed()
    const { removal } = deps
    const asked = distinct(sessionIds)
    if (store === null || removal === undefined || removal === null) {
      return { deleted: [], failed: asked }
    }
    // Every asked id takes no send from here on; the ones that turn out not to be roots are let go
    // again below, and each root is let go when its own delete is over (the removal marks it again
    // for as long as that runs).
    const release = removal.reserve(asked)
    const outcome = new Map<string, 'deleted' | 'failed'>()
    try {
      const roots = await store.sessions.rootSessionIds(asked)
      for (const id of asked) {
        if (roots.has(id)) continue
        release(id)
        // Not there any more counts as deleted (a repeat is how a half delete is finished); a
        // sub-agent session is not something this route deletes.
        // oxlint-disable-next-line no-await-in-loop -- one id at a time
        outcome.set(id, (await store.tape.head(id)) === null ? 'deleted' : 'failed')
      }
      const rootIds = asked.filter((id) => roots.has(id))
      // One walk over every session finds the children of the whole batch.
      let children: ReadonlyMap<string, readonly string[]> | null = null
      try {
        children = rootIds.length === 0 ? new Map() : await store.sessions.childSessionsOf(rootIds)
      } catch (error) {
        deps.log?.(`[session] children of the roots to delete were not found: ${describe(error)}`)
      }
      for (const id of rootIds) {
        try {
          if (children === null) throw new Error('children were not found')
          // oxlint-disable-next-line no-await-in-loop -- serial: each waits for its Run to stop
          await removal.delete(id, children.get(id) ?? [])
          deps.queue?.dropRoot(id)
          deps.deleted?.add(id)
          outcome.set(id, 'deleted')
        } catch (error) {
          deps.log?.(`[session] ${id} was not deleted: ${describe(error)}`)
          outcome.set(id, 'failed')
        } finally {
          release(id)
        }
      }
    } finally {
      for (const id of asked) release(id)
    }
    try {
      await deps.sweep?.()
    } catch (error) {
      deps.log?.(`[session] the orphan sweep failed: ${describe(error)}`)
    }
    return {
      deleted: asked.filter((id) => outcome.get(id) === 'deleted'),
      failed: asked.filter((id) => outcome.get(id) !== 'deleted'),
    }
  })
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * What one `session.mark` writes for one row. The pin of an archived row is left out (an archived
 * session has no pin, and a store refuses one): the rest of the request still applies.
 */
function markPatch(
  request: {
    pinned?: boolean | undefined
    unread?: boolean | undefined
    archived?: boolean | undefined
  },
  current: SessionMetaRow | undefined,
  now: number,
): SessionMetaPatch {
  const patch: { -readonly [K in keyof SessionMetaPatch]: SessionMetaPatch[K] } = {}
  if (request.archived !== undefined) patch.archivedAt = request.archived ? now : null
  if (request.unread !== undefined) patch.unread = request.unread
  if (request.pinned !== undefined) {
    const archivedAfter =
      request.archived === undefined ? current?.archivedAt != null : request.archived
    if (!archivedAfter || !request.pinned) patch.pinnedAt = request.pinned ? now : null
  }
  return patch
}

/**
 * A stored message as it may leave the main process (spec 02 plan, step 6: 原样块取乙). The kernel
 * keeps what the vendor sent verbatim — `vendor` blocks and the `vendorFields` of known blocks
 * (01 修补 2), with the `vendorSource` the guard judges text and tool-request fields by (s6-spec-2)
 * — for the Tape and for replay; none of it is for the renderer, and the contracts' block union
 * does not have it. It is taken out HERE, before the response schema sees the row, so
 * that schema stays exactly what it was; showing vendor blocks one day is an addition to contracts
 * (甲), not a change.
 *
 * A row whose content was nothing but vendor blocks keeps its place with empty content, so paging
 * by `limit` and `orderSeq` means the same thing on both sides of the boundary.
 */
export function projectedRow(row: SessionMessageRow): MessageRowContract {
  const { calls, ...rest } = row
  return {
    ...rest,
    content: row.content.flatMap(projectedBlock),
    // The calls a redraw needs (spec 02 01 修补 6), copied out of the kernel's answer.
    ...(calls === undefined
      ? {}
      : { calls: calls.map((call) => ({ callKey: call.callKey, outcome: call.outcome })) }),
  }
}

function projectedBlock(block: ContentBlock): ContentBlockContract[] {
  switch (block.type) {
    case 'vendor':
      return []
    case 'text':
      return [{ type: 'text', text: block.text }]
    case 'thinking':
      return [
        {
          type: 'thinking',
          text: block.text,
          signature: block.signature,
          provider: block.provider,
          providerModel: block.providerModel,
        },
      ]
    case 'redacted-thinking':
      return [
        {
          type: 'redacted-thinking',
          data: block.data,
          provider: block.provider,
          providerModel: block.providerModel,
        },
      ]
    case 'tool-request':
      return [{ type: 'tool-request', id: block.id, name: block.name, input: block.input }]
    case 'tool-response':
      return [
        {
          type: 'tool-response',
          id: block.id,
          content: block.content.map((part) =>
            part.type === 'text' ? { type: 'text', text: part.text } : part,
          ),
          isError: block.isError,
        },
      ]
    case 'image':
      return [block]
  }
}
