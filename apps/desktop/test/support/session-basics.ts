/**
 * Shared fixtures for the session-basics tests (docs/features/session-basics, segment 1).
 *
 * Nothing here is a second implementation of anything under test. Facts are built with the kernel's
 * own slice writers and key builders, so a test cannot assemble a fact the store would be right to
 * refuse; sessions are written straight through `TapeStore.append`, which is how the existing store
 * tests seed a tape.
 *
 * The spec adds members to `TapeStore`, `SessionService`, `SessionRemoval`, `DesktopQueue` and
 * `registerSessionRoutes`' dependencies. None of them exists when the tests are written, and the
 * spec names the new methods but not every new dependency, so each new member is reached through
 * ONE of the narrow views below (a cast to a local interface). A missing member then fails the one
 * case that calls it with "is not a function" instead of failing the type check for the whole run.
 * The route dependency names in `mountSessionRoutes` are this file's reading of §主进程; the
 * implementer adapts that one function if the spec's wording lands on other names.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { chatSend, registerRoute } from '@tenon-app/contracts'
import type { IpcMainLike } from '@tenon-app/contracts'
import type {
  AbsolutePath,
  ContentBlock,
  HostIdentity,
  MemoryTapeBacking,
  ModelInfo,
  NewEntry,
  SessionService,
  TapeStore,
} from '@tenon-app/kernel'
import {
  absolutePath,
  createEntryWriter,
  createMemoryHost,
  createMemoryTapeBacking,
  createMemoryTapeStore,
  messageRevisionKey,
  parentLinkKey,
  permissionDecidedKey,
  profileSetKey,
} from '@tenon-app/kernel'
import {
  createCounterIds,
  createScriptedProvider,
  createTestConnector,
  createTestSessionService,
} from '@tenon-app/kernel/testing'
import type { Database as SqliteDatabase } from 'better-sqlite3'
import * as removalModule from '../../src/main/session-removal.js'
import { createRunQueue } from '../../src/main/queue.js'
import type { DesktopQueue } from '../../src/main/queue.js'
import { registerSessionRoutes } from '../../src/main/session.js'
import { createSqliteTapeStore } from '../../src/main/tape/sqlite-store.js'
import { dbFile, openStore, rawConnection, startFact } from '../tape/fixtures.js'

// -------------------------------------------------------------------------------------------------
// The two stores
// -------------------------------------------------------------------------------------------------

export const STORE_KINDS = ['memory', 'sqlite'] as const
export type StoreKind = (typeof STORE_KINDS)[number]

export interface KindStore {
  readonly kind: StoreKind
  readonly store: TapeStore
  readonly identity: HostIdentity
  /** The profile directory: a real temporary one for SQLite, a name only for the memory store. */
  readonly profileDir: string
  /** SQLite's `sessions.db`; null for the memory store. */
  readonly file: string | null
  /** A store for another tenant over the same backing (the server shape the conformance suite uses). */
  second(tenantId: string): TapeStore
  /** A plain connection onto the file, for raw statements; SQLite only. */
  raw(): SqliteDatabase
  close(): Promise<void>
}

const closers: Array<() => Promise<void>> = []

/** Call from `afterEach`: closes every store a test opened, then the caller removes the profiles. */
export async function closeAllStores(): Promise<void> {
  for (const close of closers.splice(0)) {
    // oxlint-disable-next-line no-await-in-loop -- one store after another
    await close()
  }
}

/**
 * A store of either kind for one test. Both are bound to tenant `tenant-a` unless told otherwise; the
 * SQLite one lives in a profile directory of its own.
 */
export function openKind(kind: StoreKind, label: string, tenantId = 'tenant-a'): KindStore {
  if (kind === 'memory') {
    const backing: MemoryTapeBacking = createMemoryTapeBacking()
    const identity: HostIdentity = { userId: 'u', tenantId, profileDir: `/tenon/${label}` }
    const store = createMemoryTapeStore({ identity, backing })
    const opened: KindStore = {
      kind,
      store,
      identity,
      profileDir: identity.profileDir,
      file: null,
      second: (other) => {
        const next = createMemoryTapeStore({ identity: { ...identity, tenantId: other }, backing })
        closers.push(() => next.close())
        return next
      },
      raw: () => {
        throw new Error('the memory store has no file')
      },
      close: () => store.close(),
    }
    closers.push(opened.close)
    return opened
  }
  const sqlite = openStore({ label, tenantId })
  const opened: KindStore = {
    kind,
    store: sqlite.store,
    identity: sqlite.identity,
    profileDir: sqlite.profileDir,
    file: sqlite.file,
    second: (other) => {
      // The tenant is compared only when a store opens (`tape_meta`), so the owner row is swapped for
      // that one open and put back; from then on each store binds its OWN tenant on every statement.
      const handle = rawConnection(dbFile(sqlite.profileDir))
      const owner = (
        handle.prepare('SELECT tenant_id FROM tape_meta WHERE id = 1').get() as {
          tenant_id: string
        }
      ).tenant_id
      handle.prepare('UPDATE tape_meta SET tenant_id = ? WHERE id = 1').run(other)
      try {
        const next = createSqliteTapeStore({
          identity: { ...sqlite.identity, tenantId: other },
          now: () => 1_700_000_000_000,
        })
        closers.push(() => next.close())
        return next
      } finally {
        handle.prepare('UPDATE tape_meta SET tenant_id = ? WHERE id = 1').run(owner)
        handle.close()
      }
    },
    raw: () => {
      const handle = rawConnection(sqlite.file)
      closers.push(() => {
        if (handle.open) handle.close()
        return Promise.resolve()
      })
      return handle
    },
    close: () => sqlite.store.close(),
  }
  closers.push(opened.close)
  return opened
}

// -------------------------------------------------------------------------------------------------
// Facts: roots, sub-agent sessions, messages
// -------------------------------------------------------------------------------------------------

export interface SeedMessage {
  readonly role: 'user' | 'assistant'
  /** A string is one text block. */
  readonly content: string | readonly ContentBlock[]
  readonly at: number
}

export interface Seeded {
  readonly sessionId: string
  readonly incarnationId: string
  /** The message ids in the order given. */
  readonly messageIds: readonly string[]
}

function blocksOf(content: SeedMessage['content']): ContentBlock[] {
  return typeof content === 'string' ? [{ type: 'text', text: content }] : [...content]
}

/** A `message/user` or `message/assistant` fact, revision `revision` of `messageId`. */
export function messageFact(
  role: 'user' | 'assistant',
  messageId: string,
  revision: number,
  content: string | readonly ContentBlock[],
  at: number,
  runId = '00000000-0000-4000-8000-00000000ff00',
): NewEntry {
  return createEntryWriter('message')(role === 'user' ? 'message/user' : 'message/assistant', {
    sourceType: 'message',
    sourceId: messageId,
    sourceSeq: revision,
    provenanceKey: messageRevisionKey(messageId, revision),
    payload: {
      messageId,
      revision,
      role,
      content: blocksOf(content),
      status: 'complete',
      ...(role === 'assistant' ? { runId } : {}),
    },
    createdAt: at,
  })
}

function profileSetFact(
  sessionId: string,
  incarnationId: string,
  payload: Record<string, unknown>,
  at: number,
): NewEntry {
  return createEntryWriter('session')('session/profile_set', {
    sourceType: 'session',
    sourceId: sessionId,
    provenanceKey: profileSetKey(incarnationId),
    payload,
    createdAt: at,
  })
}

function parentLinkFact(
  child: { sessionId: string; incarnationId: string },
  runId: string,
  ordinal: number,
  at: number,
): NewEntry {
  return createEntryWriter('session')('session/parent_link', {
    sourceType: 'runtime_event',
    sourceId: runId,
    sourceSeq: 0,
    provenanceKey: parentLinkKey(runId, 0, ordinal),
    payload: {
      ordinal,
      providerToolCallId: `agent-${ordinal}`,
      child: { sessionId: child.sessionId, incarnationId: child.incarnationId },
      tools: [],
      stepLimit: 30,
      deadlineMs: 300_000,
    },
    createdAt: at,
  })
}

/**
 * One `tool/permission_decided` that waits on an approval: a `pending_approval` row, so the session
 * shows in `listPendingRoots` while its tree is live. Built from the kernel's own key and writer.
 */
export function pendingApprovalFact(runId: string, at: number): NewEntry {
  const call = { ordinal: 0, providerToolCallId: 'toolu_1_0' }
  return createEntryWriter('tool')('tool/permission_decided', {
    sourceType: 'runtime_event',
    sourceId: runId,
    sourceSeq: 0,
    provenanceKey: permissionDecidedKey(runId, 0, 0),
    payload: {
      ...call,
      argsHash: 'd'.repeat(64),
      reversibility: 'unknown',
      record: {
        verdict: 'ask',
        decidedBy: 'default',
        steps: [{ by: 'default', said: 'ask', status: 'ok' }],
      },
      summary: { verdict: 'ask', code: 'default-ask', facts: { toolName: 'Write' } },
      policyVersion: 'empty',
      confirm: {
        reason: 'default',
        facts: { toolName: 'Write' },
        kind: 'file',
        target: { type: 'path', path: absolutePath('/work/a.txt') },
      },
      awaits: 'approval',
      writer: { by: 'run', runId },
    },
    createdAt: at,
  })
}

export interface Seeder {
  /** Ids drawn so far come from this counter, so a failure names the same row on every run. */
  uuid(): string
  /**
   * A root session: `session/start` at `at`, then (unless `profile` is null, the 01-era shape that has
   * no `session/profile_set`) its profile, then the messages.
   */
  root(options: {
    readonly sessionId?: string
    readonly at: number
    readonly messages?: readonly SeedMessage[]
    readonly profile?: 'chat' | 'cowork' | null
  }): Promise<Seeded>
  /**
   * A sub-agent session of `parent`: the parent's `session/parent_link` (in the parent's CURRENT
   * incarnation, at `linkAt`) and the child's own opening, which is exactly `[session/start,
   * session/profile_set { subagentOf }]` followed by its messages.
   */
  child(
    parent: Seeded,
    options: {
      readonly sessionId?: string
      readonly at: number
      readonly linkAt?: number
      readonly messages?: readonly SeedMessage[]
    },
  ): Promise<Seeded>
}

const at = (n: number) => (): number => n

export function createSeeder(store: TapeStore, firstId = 1): Seeder {
  const seq = createCounterIds({ start: firstId })
  let ordinal = 0

  async function messages(
    sessionId: string,
    incarnationId: string,
    list: readonly SeedMessage[],
  ): Promise<string[]> {
    const messageIds: string[] = []
    const entries: NewEntry[] = []
    for (const message of list) {
      const messageId = seq.uuid()
      messageIds.push(messageId)
      entries.push(messageFact(message.role, messageId, 0, message.content, message.at))
    }
    if (entries.length > 0) await store.append({ sessionId, incarnationId, entries })
    return messageIds
  }

  return {
    uuid: () => seq.uuid(),
    async root(options) {
      const sessionId = options.sessionId ?? seq.uuid()
      const incarnationId = seq.uuid()
      const opening: NewEntry[] = [startFact(sessionId, incarnationId, at(options.at))]
      if (options.profile !== null) {
        opening.push(
          profileSetFact(
            sessionId,
            incarnationId,
            { profile: options.profile ?? 'cowork' },
            options.at,
          ),
        )
      }
      await store.append({ sessionId, incarnationId, entries: opening })
      const messageIds = await messages(sessionId, incarnationId, options.messages ?? [])
      return { sessionId, incarnationId, messageIds }
    },
    async child(parent, options) {
      const sessionId = options.sessionId ?? seq.uuid()
      const incarnationId = seq.uuid()
      const runId = seq.uuid()
      const here = ordinal
      ordinal += 1
      await store.append({
        sessionId: parent.sessionId,
        incarnationId: parent.incarnationId,
        entries: [parentLinkFact({ sessionId, incarnationId }, runId, here, options.linkAt ?? 1)],
      })
      await store.append({
        sessionId,
        incarnationId,
        entries: [
          startFact(sessionId, incarnationId, at(options.at)),
          profileSetFact(
            sessionId,
            incarnationId,
            {
              profile: 'cowork',
              subagentOf: { sessionId: parent.sessionId, linkKey: parentLinkKey(runId, 0, here) },
            },
            options.at,
          ),
        ],
      })
      const messageIds = await messages(sessionId, incarnationId, options.messages ?? [])
      return { sessionId, incarnationId, messageIds }
    },
  }
}

// -------------------------------------------------------------------------------------------------
// The new members, as narrow views (see the file header)
// -------------------------------------------------------------------------------------------------

/** `SessionMetaRow` of spec §kernel. */
export interface SessionMetaRow {
  readonly sessionId: string
  readonly title: string | null
  readonly pinnedAt: number | null
  readonly archivedAt: number | null
  readonly unread: boolean
}
export type SessionMetaPatch = Partial<Omit<SessionMetaRow, 'sessionId'>>

/** `TapeStore`'s two new members. */
export interface MetaStore {
  readSessionMeta(sessionIds: readonly string[]): Promise<ReadonlyMap<string, SessionMetaRow>>
  writeSessionMeta(
    sessionId: string,
    patch: SessionMetaPatch,
    now: number,
  ): Promise<SessionMetaRow | null>
}
export const metaOf = (store: TapeStore): MetaStore => store as unknown as MetaStore

export interface SessionListCursor {
  readonly activeAt: number
  readonly sessionId: string
}
export interface RootSessionRow {
  readonly sessionId: string
  readonly activeAt: number
  readonly firstText: string | null
}

/** `SessionService`'s three new members, and `deleteSession`'s new optional argument. */
export interface ListingService {
  listRootSessions(q: {
    limit: number
    after?: SessionListCursor
  }): Promise<{ items: readonly RootSessionRow[]; next: SessionListCursor | null }>
  rootSessionIds(sessionIds: readonly string[]): Promise<ReadonlySet<string>>
  childSessionsOf(rootIds: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>>
  deleteSession(rootId: string, children?: readonly string[]): Promise<void>
}
export const listingOf = (service: SessionService): ListingService =>
  service as unknown as ListingService

export const MODEL: ModelInfo = {
  id: 'claude-session-basics-1',
  providerId: 'anthropic',
  contextLimit: 200_000,
  maxOutputTokens: 1024,
  reasoning: false,
  supportsToolCalling: true,
  supportsStreamingToolCalls: true,
  supportsVision: false,
  supportsCacheControl: false,
  thinkingPreservationFormat: 'drop',
  usageNeedsOptIn: false,
}

/** A real kernel service over `store`; the listing and deletion tests never start a Run. */
export function serviceOver(opened: KindStore, firstId = 9_000): SessionService {
  const provider = createScriptedProvider({ models: [MODEL] })
  return createTestSessionService(
    {
      host: createMemoryHost({ identity: opened.identity }),
      tape: opened.store,
      ids: createCounterIds({ start: firstId }),
      inspectors: [],
      connector: createTestConnector({ provider, model: MODEL }),
      protectedFiles: [],
    },
    { tools: {} },
  )
}

// -------------------------------------------------------------------------------------------------
// IPC and the route dependencies
// -------------------------------------------------------------------------------------------------

export interface FakeIpc {
  readonly ipcMain: IpcMainLike
  call(channel: string, payload: unknown): Promise<unknown>
  has(channel: string): boolean
}

export function fakeIpc(): FakeIpc {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  return {
    ipcMain: { handle: (channel, listener) => void handlers.set(channel, listener) },
    has: (channel) => handlers.has(channel),
    async call(channel, payload) {
      const handler = handlers.get(channel)
      if (handler === undefined) throw new Error(`no handler for ${channel}`)
      return handler({}, payload)
    },
  }
}

/**
 * What §主进程 has `registerSessionRoutes` reach: the service, the store for the metadata, the removal
 * and the queue the delete flow drives, the orphan sweep that follows it, the run registry and the
 * dedicated-folder path `deletePreview` reads, and the set of ids deleted during this run (the
 * set `refuseWhileRemoving` consults next to the removal's own count).
 */
export interface SessionRouteDeps {
  readonly ipcMain: IpcMainLike
  readonly sessions: SessionService | null
  readonly tape?: TapeStore | null
  readonly gate?: Promise<void>
  readonly removal?: unknown
  readonly queue?: unknown
  readonly deleted?: Set<string>
  readonly sweep?: () => Promise<void>
  readonly runs?: () => { running(): readonly string[] } | null
  readonly dedicatedFolder?: (sessionId: string) => AbsolutePath
}

export function mountSessionRoutes(deps: SessionRouteDeps): void {
  registerSessionRoutes(deps as unknown as Parameters<typeof registerSessionRoutes>[0])
}

/** A promise that settles when `release` is called; `pending` says whether a call is still waiting. */
export function gateOf(): { promise: Promise<void>; release(): void } {
  const gate = Promise.withResolvers<void>()
  return { promise: gate.promise, release: () => gate.resolve() }
}

/** Whether `promise` has settled after a few turns of the event loop; it does not wait for it. */
export async function settledSoon(promise: Promise<unknown>, ms = 60): Promise<boolean> {
  let settled = false
  void promise.then(
    () => {
      settled = true
    },
    () => {
      settled = true
    },
  )
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })
  return settled
}

/** A folder with one file in it, for the "both folders stay" checks. */
export function folderWithFile(folder: string, name: string, text: string): string {
  mkdirSync(folder, { recursive: true })
  const file = join(folder, name)
  writeFileSync(file, text)
  return file
}

export const exists = existsSync
export { absolutePath }

// -------------------------------------------------------------------------------------------------
// The orphan sweep
// -------------------------------------------------------------------------------------------------

/**
 * What `sweepOrphanFolders` (session-removal.ts) is handed. The spec names the function and what it
 * reads and calls, not its signature: this is this file's reading of §主进程, and
 * `runSweep` is the one place the tests call it from.
 */
export interface SweepDeps {
  readonly tape: Pick<TapeStore, 'head'>
  readonly profileDir: AbsolutePath
  /** The snapshot host: `DesktopSnapshots`' `ready` and `removeSession`. */
  readonly snapshots: {
    readonly ready?: Promise<void>
    removeSession(sessionId: string): Promise<void>
  }
  readonly log: (line: string) => void
}

export function runSweep(deps: SweepDeps): Promise<void> {
  const sweep = (removalModule as unknown as Record<string, unknown>)['sweepOrphanFolders'] as
    | ((given: SweepDeps) => Promise<void>)
    | undefined
  if (sweep === undefined) return Promise.reject(new Error('sweepOrphanFolders is not exported'))
  return sweep(deps)
}

/** `<profileDir>/snapshots/<id>`: where 05 keeps a session's snapshots. */
export const snapshotDirOf = (profileDir: string, sessionId: string): string =>
  join(profileDir, 'snapshots', sessionId)

// -------------------------------------------------------------------------------------------------
// Main's wiring for the session routes
// -------------------------------------------------------------------------------------------------

/** The RunRegistry as the removal and the routes use it, recording what they do to it. */
export interface FakeRuns {
  readonly aborts: Array<{ readonly rootSessionId: string; readonly cause: string }>
  /** Roots that have a live Run: what `running()` answers. */
  readonly live: string[]
  /** Awaited inside `settledRoot`, after the abort: a test holds a root there or adds a child. */
  hooks: { settle?: (rootSessionId: string) => Promise<void> }
  running(): readonly string[]
  snapshot(): readonly { rootSessionId: string; runId: string | null; aborted: boolean }[]
  abort(target: { rootSessionId: string } | { origin: object } | 'all', cause: string): boolean
  settledRoot(rootSessionId: string): Promise<void>
}

export function fakeRuns(live: string[] = []): FakeRuns {
  const runs: FakeRuns = {
    aborts: [],
    live,
    hooks: {},
    running: () => live,
    snapshot: () => live.map((rootSessionId) => ({ rootSessionId, runId: null, aborted: false })),
    abort(target, cause) {
      if (typeof target === 'object' && 'rootSessionId' in target) {
        runs.aborts.push({ rootSessionId: target.rootSessionId, cause })
      }
      return true
    },
    settledRoot: (rootSessionId) => runs.hooks.settle?.(rootSessionId) ?? Promise.resolve(),
  }
  return runs
}

export interface RigOptions {
  readonly wrapService?: (inner: SessionService) => SessionService
  /** The store the kernel service writes through; the removal and the routes read the plain one. */
  readonly wrapStore?: (inner: TapeStore) => TapeStore
  readonly runs?: FakeRuns
  readonly gate?: Promise<void>
  readonly dedicatedFolder?: (sessionId: string) => AbsolutePath
  readonly snapshots?: SweepDeps['snapshots']
}

/**
 * Main's wiring as `index.ts` does it for the removal: the removal over the service and the run
 * registry, `createSessionDeletion` (the set of ids deleted during this run, the "being removed" answer
 * behind `refuseWhileRemoving`, the sweep), a `chat.send` that would start a Run, and the session
 * routes. Every dependency name `registerSessionRoutes` gets for the first time is chosen here, once.
 */
export function routeRig(opened: KindStore, options: RigOptions = {}) {
  const base = serviceOver(
    options.wrapStore === undefined
      ? opened
      : { ...opened, store: options.wrapStore(opened.store) },
  )
  const service = options.wrapService?.(base) ?? base
  const profileDir = absolutePath(opened.profileDir)
  const log: string[] = []
  const runs = options.runs ?? fakeRuns()
  const removal = removalModule.createSessionRemoval({
    sessions: service,
    tape: opened.store,
    runs: () => runs,
    profileDir,
    log: (line) => log.push(line),
    removeSnapshots: (sessionId) =>
      rm(snapshotDirOf(opened.profileDir, sessionId), { recursive: true, force: true }),
  })
  const queue: DesktopQueue = createRunQueue()
  const snapshotHost = options.snapshots ?? {
    removeSession: (sessionId: string) =>
      rm(snapshotDirOf(opened.profileDir, sessionId), { recursive: true, force: true }),
  }
  // What `index.ts` builds with the same call: the deleted set, the "being removed" answer and the
  // sweep (one at a time, and one now), so what the cases below run is what runs in the app.
  const deletion = removalModule.createSessionDeletion({
    removal,
    tape: opened.store,
    profileDir,
    snapshots: snapshotHost,
    log: (line) => log.push(line),
  })
  const deleted = deletion.deleted
  const ipc = fakeIpc()
  const routes = removalModule.refuseWhileRemoving(ipc.ipcMain, deletion.removing)
  const sent: string[] = []
  registerRoute(routes, chatSend, (request) => {
    sent.push(request.sessionId)
    return Promise.resolve({ accepted: true as const, status: 'started' as const })
  })
  mountSessionRoutes({
    ipcMain: routes,
    sessions: service,
    tape: opened.store,
    ...(options.gate === undefined ? {} : { gate: options.gate }),
    removal,
    queue,
    deleted,
    sweep: deletion.sweep,
    runs: () => runs,
    dedicatedFolder:
      options.dedicatedFolder ?? ((id) => absolutePath(join(opened.profileDir, 'dedicated', id))),
  })
  return { ipc, service, removal, queue, deleted, runs, log, sent, profileDir }
}

/** The store, except that `deleteSession` of these ids rejects once each (and counts every call). */
export function storeFailingDeletes(
  inner: TapeStore,
  ids: ReadonlySet<string>,
): { store: TapeStore; deletes: string[] } {
  const deletes: string[] = []
  const failed = new Set<string>()
  const store = new Proxy(inner, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver)
      if (typeof value !== 'function') return value
      if (property === 'deleteSession') {
        return (sessionId: string) => {
          deletes.push(sessionId)
          if (ids.has(sessionId) && !failed.has(sessionId)) {
            failed.add(sessionId)
            return Promise.reject(new Error('disk full'))
          }
          return target.deleteSession(sessionId)
        }
      }
      return (...args: unknown[]) => (value as (...a: unknown[]) => unknown).apply(target, args)
    },
  })
  return { store, deletes }
}

/** The service, with every call of `childSessionsOf` counted. */
export function serviceCountingScans(inner: SessionService): {
  service: SessionService
  scans(): number
} {
  let scans = 0
  const service = new Proxy(inner, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver)
      if (typeof value !== 'function') return value
      if (property === 'childSessionsOf') {
        return (...args: unknown[]) => {
          scans += 1
          return (value as (...a: unknown[]) => unknown).apply(target, args)
        }
      }
      return (...args: unknown[]) => (value as (...a: unknown[]) => unknown).apply(target, args)
    },
  })
  return { service, scans: () => scans }
}
