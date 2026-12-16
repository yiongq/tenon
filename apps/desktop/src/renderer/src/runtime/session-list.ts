import {
  SESSION_BATCH_MAX,
  invokeRoute,
  sessionDelete,
  sessionDeletePreview,
  sessionList,
  sessionMark,
  sessionRename,
} from '@tenon-app/contracts'
import type { SessionListItem } from '@tenon-app/contracts'
import { applyMark, compareRows, mergePage, normalizeTitle } from '../lib/session-list'
import type { ListRow, MarkPatch } from '../lib/session-list'

/**
 * The part of `window.tenon` the list reads through. Written as the shape `invokeRoute` takes, so the
 * window's bridge and a test's fake both fit.
 */
export interface SessionListBridge {
  invoke(channel: string, ...args: unknown[]): Promise<unknown>
}

export interface SessionListSnapshot {
  /** The first page: being read, failed (「会话列表没读出来」), or read. */
  readonly status: 'loading' | 'failed' | 'ready'
  /** The pages after it: being read, one failed (「重试」 reads on from it), or all read. */
  readonly more: 'loading' | 'failed' | 'done'
  /** Everything read so far, newest activity first. */
  readonly rows: readonly ListRow[]
}

interface Cursor {
  readonly activeAt: number
  readonly sessionId: string
}

interface PageRead {
  /** When the read began: what `mergePage` compares a local change's time with. */
  readonly startedAt: number
  readonly items: readonly SessionListItem[]
  readonly next: Cursor | null
}

export interface DeleteAnswer {
  readonly deleted: readonly string[]
  readonly failed: readonly string[]
}

export interface DeletePreview {
  readonly withFolder: number
  readonly running: boolean
}

function* chunks<T>(items: readonly T[], size: number): Generator<T[]> {
  for (let at = 0; at < items.length; at += size) yield items.slice(at, at + size)
}

/**
 * The window's list of sessions (spec session-basics §渲染端 「数据」): the first page is read at once
 * and shown, the pages behind it are read in the background; the user's own operations change the
 * rows in place, before main has answered; a re-read of the first page is folded in by `mergePage`,
 * so a slow answer can neither bring back a session deleted here nor undo a change made here since.
 */
export class SessionListStore {
  readonly #bridge: SessionListBridge
  readonly #now: () => number
  readonly #listeners = new Set<() => void>()
  #snapshot: SessionListSnapshot = { status: 'loading', more: 'loading', rows: [] }
  /** Where the next page starts; null once the last page is in. */
  #cursor: Cursor | null = null
  #first: Promise<void> | null = null
  /** The background reader is running: a second one would read the same pages twice. */
  #reading = false
  #refreshing: Promise<void> | null = null
  #again = false
  /** Deletes under way, and deletes done, in this window: what a page read meanwhile must not bring back. */
  readonly #deleting = new Set<string>()
  readonly #deleted = new Set<string>()

  constructor(bridge: SessionListBridge, now: () => number = Date.now) {
    this.#bridge = bridge
    this.#now = now
  }

  getSnapshot = (): SessionListSnapshot => this.#snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  #set(next: Partial<SessionListSnapshot>): void {
    this.#snapshot = { ...this.#snapshot, ...next }
    for (const listener of this.#listeners) listener()
  }

  rowOf(sessionId: string): ListRow | undefined {
    return this.#snapshot.rows.find((row) => row.sessionId === sessionId)
  }

  /** Only a successful delete makes a visited session unreachable. */
  wasDeleted = (sessionId: string): boolean => this.#deleted.has(sessionId)

  #gone(sessionId: string): boolean {
    return this.#deleting.has(sessionId) || this.#deleted.has(sessionId)
  }

  async #page(after: Cursor | null): Promise<PageRead | null> {
    const startedAt = this.#now()
    try {
      const result = await invokeRoute(
        this.#bridge,
        sessionList,
        after === null ? { limit: SESSION_BATCH_MAX } : { limit: SESSION_BATCH_MAX, after },
      )
      return result.ok ? { startedAt, items: result.data.items, next: result.data.next } : null
    } catch {
      return null
    }
  }

  #merged(page: PageRead): ListRow[] {
    return mergePage(this.#snapshot.rows, page.items, {
      startedAt: page.startedAt,
      deleting: this.#deleting,
      deleted: this.#deleted,
    })
  }

  /** Opens the list: the first page, then the rest in the background. Settles when the first page is in. */
  start(): Promise<void> {
    this.#first ??= this.#loadFirst()
    return this.#first
  }

  async #loadFirst(): Promise<void> {
    this.#set({ status: 'loading' })
    const page = await this.#page(null)
    if (page === null) {
      this.#set({ status: 'failed' })
      return
    }
    this.#cursor = page.next
    this.#set({
      status: 'ready',
      more: page.next === null ? 'done' : 'loading',
      rows: this.#merged(page),
    })
    if (page.next !== null) void this.#readRest()
  }

  async #readRest(): Promise<void> {
    if (this.#reading) return
    this.#reading = true
    try {
      while (this.#cursor !== null) {
        this.#set({ more: 'loading' })
        // oxlint-disable-next-line no-await-in-loop -- each page names where the next one starts
        const page = await this.#page(this.#cursor)
        if (page === null) {
          this.#set({ more: 'failed' })
          return
        }
        this.#cursor = page.next
        this.#set({ rows: this.#merged(page), more: page.next === null ? 'done' : 'loading' })
      }
    } finally {
      this.#reading = false
    }
  }

  /** 「重试」: the first page when it failed, the page that failed when a later one did. */
  retry(): Promise<void> {
    if (this.#snapshot.status === 'failed') {
      this.#first = this.#loadFirst()
      return this.#first
    }
    if (this.#snapshot.more === 'failed') return this.#readRest()
    return Promise.resolve()
  }

  /**
   * Re-reads the first page and folds it in (a message, a Run's end, the window back in front). One
   * read at a time: what arrives while one is under way asks for one more after it.
   */
  refresh(): Promise<void> {
    if (this.#snapshot.status !== 'ready') return Promise.resolve()
    if (this.#refreshing !== null) {
      this.#again = true
      return this.#refreshing
    }
    this.#refreshing = this.#reread().finally(() => {
      this.#refreshing = null
    })
    return this.#refreshing
  }

  async #reread(): Promise<void> {
    do {
      this.#again = false
      // oxlint-disable-next-line no-await-in-loop -- a second read starts only after the first one
      const page = await this.#page(null)
      if (page !== null) this.#set({ rows: this.#merged(page) })
    } while (this.#again)
  }

  /** Changes rows in place and stamps them as changed here at `at`. */
  #touch(ids: readonly string[], change: (row: ListRow) => ListRow, at: number): void {
    const wanted = new Set(ids)
    this.#set({
      rows: this.#snapshot.rows.map((row) =>
        wanted.has(row.sessionId) ? { ...change(row), changedAt: at } : row,
      ),
    })
  }

  /** What main answered, taken as the rows' truth now (and stamped, so an older page cannot undo it). */
  #confirm(items: readonly SessionListItem[]): void {
    const at = this.#now()
    const rows = new Map(this.#snapshot.rows.map((row) => [row.sessionId, row]))
    for (const item of items) {
      if (!this.#gone(item.sessionId)) rows.set(item.sessionId, { ...item, changedAt: at })
    }
    this.#set({ rows: [...rows.values()].toSorted(compareRows) })
  }

  /** Puts rows back as they were, for the ones nobody changed since `at` (a change that did not go through). */
  #revert(before: ReadonlyMap<string, ListRow>, at: number): void {
    const now = this.#now()
    this.#set({
      rows: this.#snapshot.rows.map((row) => {
        const old = before.get(row.sessionId)
        return old !== undefined && row.changedAt === at ? { ...old, changedAt: now } : row
      }),
    })
    void this.refresh()
  }

  /** Pin, unread and archive for these sessions: shown at once, then asked of main, 200 at a time. */
  async mark(sessionIds: readonly string[], patch: MarkPatch): Promise<boolean> {
    const ids = sessionIds.filter((id) => !this.#gone(id))
    if (ids.length === 0) return true
    const at = this.#now()
    const before = new Map<string, ListRow>()
    for (const row of this.#snapshot.rows)
      if (ids.includes(row.sessionId)) before.set(row.sessionId, row)
    this.#touch(ids, (row) => applyMark(row, patch, at), at)
    let ok = true
    for (const batch of chunks(ids, SESSION_BATCH_MAX)) {
      let items: readonly SessionListItem[] | null = null
      try {
        // oxlint-disable-next-line no-await-in-loop -- the batches go one after another
        const result = await invokeRoute(this.#bridge, sessionMark, { sessionIds: batch, ...patch })
        if (result.ok) items = result.data.items
      } catch {
        items = null
      }
      if (items === null) {
        ok = false
        const old = new Map<string, ListRow>()
        for (const id of batch) {
          const row = before.get(id)
          if (row !== undefined) old.set(id, row)
        }
        this.#revert(old, at)
      } else {
        this.#confirm(items)
      }
    }
    return ok
  }

  /** Renames a session: the text is normalised as main will, shown at once, then asked of main. */
  async rename(sessionId: string, title: string): Promise<boolean> {
    if (this.#gone(sessionId)) return false
    const normalized = normalizeTitle(title)
    const at = this.#now()
    const old = this.rowOf(sessionId)
    this.#touch(
      [sessionId],
      (row) => ({ ...row, title: normalized === '' ? null : normalized }),
      at,
    )
    let item: SessionListItem | null = null
    try {
      const result = await invokeRoute(this.#bridge, sessionRename, {
        sessionId,
        title: normalized,
      })
      if (result.ok && result.data.ok) item = result.data.item
    } catch {
      item = null
    }
    if (item === null) {
      this.#revert(old === undefined ? new Map() : new Map([[sessionId, old]]), at)
      return false
    }
    this.#confirm([item])
    return true
  }

  /** What deleting these would take, for the confirmation's sentences; null when main did not say. */
  async preview(sessionIds: readonly string[]): Promise<DeletePreview | null> {
    let withFolder = 0
    let running = false
    for (const batch of chunks(sessionIds, SESSION_BATCH_MAX)) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- the batches go one after another
        const result = await invokeRoute(this.#bridge, sessionDeletePreview, { sessionIds: batch })
        if (!result.ok) return null
        withFolder += result.data.withFolder
        running ||= result.data.running
      } catch {
        return null
      }
    }
    return { withFolder, running }
  }

  /**
   * Deletes sessions for good: the rows leave the list at once and stay out (a page read meanwhile
   * cannot bring them back); the ones main did not delete are put back. 200 at a time, one batch after
   * another.
   */
  async remove(sessionIds: readonly string[]): Promise<DeleteAnswer> {
    const ids = [...new Set(sessionIds)]
    const saved = new Map<string, ListRow>()
    for (const row of this.#snapshot.rows)
      if (ids.includes(row.sessionId)) saved.set(row.sessionId, row)
    for (const id of ids) this.#deleting.add(id)
    this.#set({ rows: this.#snapshot.rows.filter((row) => !this.#deleting.has(row.sessionId)) })
    const deleted: string[] = []
    const failed: string[] = []
    for (const batch of chunks(ids, SESSION_BATCH_MAX)) {
      let answer: DeleteAnswer | null = null
      try {
        // oxlint-disable-next-line no-await-in-loop -- the batches go one after another
        const result = await invokeRoute(this.#bridge, sessionDelete, { sessionIds: batch })
        if (result.ok) answer = result.data
      } catch {
        answer = null
      }
      const done = new Set(answer?.deleted ?? [])
      for (const id of batch) {
        this.#deleting.delete(id)
        if (done.has(id)) {
          this.#deleted.add(id)
          deleted.push(id)
        } else {
          failed.push(id)
        }
      }
      const back = batch.flatMap((id) => (done.has(id) ? [] : [saved.get(id)]))
      const restored = back.filter((row): row is ListRow => row !== undefined)
      if (restored.length > 0) {
        this.#set({ rows: [...this.#snapshot.rows, ...restored].toSorted(compareRows) })
        void this.refresh()
      } else if (done.size > 0) {
        // The rows were hidden optimistically. History only skips them after this confirmation.
        this.#set({})
      }
    }
    return { deleted, failed }
  }
}

/** The window's list, reading through this bridge. */
export function createSessionList(
  bridge: SessionListBridge,
  now: () => number = Date.now,
): SessionListStore {
  return new SessionListStore(bridge, now)
}
