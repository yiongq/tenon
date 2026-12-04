import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import {
  approvalRespond,
  approvalResume,
  chatContinue,
  chatQueueAct,
  chatSend,
  chatSendNow,
  snapshotRestore,
} from '@tenon-app/contracts'
import type { IpcMainLike } from '@tenon-app/contracts'
import { TOOL_OUTPUT_DIR, isCanonicalUuid, toolOutputDirFor } from '@tenon-app/kernel'
import type {
  AbsolutePath,
  SessionIncarnation,
  SessionService,
  TapeStore,
  ParentLinkPayload,
} from '@tenon-app/kernel'
import type { RunRegistry } from './chat.js'

/**
 * Clearing and deleting a session (spec 02 §大响应落盘「删除是 host 的义务」, §本地持久化布局：只加一行;
 * H9). A session's large tool outputs are in `<profileDir>/tool-output/<sessionId>/`, which the kernel
 * writes and never deletes (`HostFs` has no delete member), so the host that clears or deletes a
 * session deletes that folder too, in this order:
 *
 *   0. the session's live Run, if it has one, is stopped (`user-stop`), and its lease has finished;
 *   1. the store's `resetSession` / `deleteSession` commits (through the kernel's service);
 *   2. the folder goes (`fs.rm`, recursive, force);
 *   3. only then is the operation complete.
 *
 * Step 0 because neither store call waits for a Run: a clear or a delete is a mailbox command, which
 * runs between an open Run's own writes (and first closes a sub-agent card the tree waits on, whose
 * Tape outlives the root's facts). A call still running at step 2 would spill after it: the old
 * incarnation's full output back in the folder, for good after a delete, or where the new
 * incarnation reads without a card after a clear. A stopped Run spills before its lease
 * finishes, into the folder step 2 removes; a result later than its write wait is only logged
 * (§点停止时各状态怎么收). `user-stop`, because the user asked; the other two causes say the app is
 * going. A paused session has no lease, and its Run writes nothing more: nothing to wait for. A call
 * that ignores the stop (a connector's) holds the removal until it returns, as it holds any stop.
 *
 * From the call until step 3 the session takes no send: a clear keeps the `sessionId`, and a Run of
 * the new incarnation that spilled before step 2 was done would lose its file to it. Two guards:
 * `refuseWhileRemoving` answers the send routes `ok: false` as they arrive, and the RunRegistry
 * refuses the root any lease (chat.ts), which covers every other way a Run opens — an auto-send, the
 * held message a model choice releases, the Run a stop writes to close a paused one. So no Run
 * opens in it again after step 0.
 *
 * A store that throws leaves the folder alone: its facts still name those files. A folder that fails
 * to go is logged and the operation completes anyway; `sweepOrphanFolders` takes it after the next
 * delete and at the next start (session-basics; before it nothing swept them).
 * Retracting one message deletes no file: 01's deletion table is unchanged, and nothing here hears of
 * it. A delete from the session list (`session.delete`, session.ts) reaches this, with the sub-agent
 * sessions it found; an e2e reaches it through `exposeSessionRemoval`.
 */
export interface SessionRemoval {
  /** A new incarnation of the session (`SessionService.resetSession`), then its tool-output folder. */
  clear(sessionId: string): Promise<SessionIncarnation>
  /**
   * The session's facts, head and projections (`SessionService.deleteSession`), then its folder and
   * those of its sub-agent sessions. `children` is what a caller that already scanned for them hands
   * over (session-basics): it goes to `deleteSession` as it is, and each child's tool-output folder is
   * removed with the root's.
   */
  delete(sessionId: string, children?: readonly string[]): Promise<void>
  /**
   * Marks sessions as being removed before their turn comes (a batch delete does its roots one after
   * another): until the returned function is called for one of them it takes no send and opens no Run,
   * the same as from a `delete` of it. The function releases one id, once; the id's own `delete` marks
   * it again for as long as that runs.
   */
  reserve(sessionIds: readonly string[]): (sessionId: string) => void
  /** From the call until the operation completes, whether it committed or not. */
  removing(sessionId: string): boolean
}

export interface SessionRemovalDeps {
  readonly sessions: Pick<SessionService, 'resetSession' | 'deleteSession'>
  /** Parent links are read before mutation; only profile-owned spill directories are removed. */
  readonly tape?: Pick<TapeStore, 'head' | 'readRange'>
  /**
   * Step 0's: the RunRegistry (chat.ts), or null when there is no loop to open a Run. Read when a
   * removal begins, not when this is made: main makes the removal before the loop and its registry.
   */
  readonly runs: () => Pick<RunRegistry, 'abort' | 'settledRoot'> | null
  /** The profile the store belongs to: `HostIdentity.profileDir`. */
  readonly profileDir: AbsolutePath
  readonly log: (line: string) => void
  /** Step 2; `removeFolder` unless a test holds it. */
  readonly removeFolder?: (folder: AbsolutePath) => Promise<void>
  /** Spec 05 §快照怎么拍: remove profile-owned snapshots only after the store commits. */
  readonly removeSnapshots?: (sessionId: string) => Promise<void>
  /**
   * Called synchronously when a clear or a delete of the session begins, before anything is awaited:
   * what main kept for the session's old incarnation is void (spec 06 §界面「文件夹授权」, D42: a
   * pending folder grant).
   */
  readonly onRemoval?: (sessionId: string) => void
}

/** Step 2: the folder and everything in it; one that is not there is not an error. */
export function removeFolder(folder: AbsolutePath): Promise<void> {
  return rm(folder, { recursive: true, force: true })
}

export function createSessionRemoval(deps: SessionRemovalDeps): SessionRemoval {
  const remove = deps.removeFolder ?? removeFolder
  /** By session id, how many clears and deletes of it have not completed. */
  const pending = new Map<string, number>()

  function mark(sessionId: string): void {
    pending.set(sessionId, (pending.get(sessionId) ?? 0) + 1)
  }
  function unmark(sessionId: string): void {
    const left = (pending.get(sessionId) ?? 1) - 1
    if (left === 0) pending.delete(sessionId)
    else pending.set(sessionId, left)
  }

  async function removal<T>(
    sessionId: string,
    commit: () => Promise<T>,
    children: readonly string[] = [],
  ): Promise<T> {
    // Before anything is marked or touched: the id becomes a folder name (toolOutputDirFor).
    if (!isCanonicalUuid(sessionId)) {
      throw new TypeError(`session removal: "${sessionId}" is not a canonical UUID`)
    }
    const folder = toolOutputDirFor(deps.profileDir, sessionId)
    // In the call's own synchronous stretch: a send right behind it is refused, and so is a lease.
    mark(sessionId)
    deps.onRemoval?.(sessionId)
    try {
      // Step 0: the only lease the root can have is the one live now.
      const runs = deps.runs()
      runs?.abort({ rootSessionId: sessionId }, 'user-stop')
      await runs?.settledRoot(sessionId)
      const linked = await childOutputFolders(deps.tape, deps.profileDir, sessionId)
      const committed = await commit()
      try {
        await deps.removeSnapshots?.(sessionId)
      } catch (error) {
        deps.log(
          `[session] ${sessionId}: snapshots were not removed: ` +
            (error instanceof Error ? error.message : String(error)),
        )
      }
      const scanned = children.map((child) => toolOutputDirFor(deps.profileDir, child))
      for (const outputFolder of new Set([folder, ...linked, ...scanned])) {
        try {
          // oxlint-disable-next-line no-await-in-loop -- every directory is removed after the store commits
          await remove(outputFolder)
        } catch (error) {
          deps.log(
            `[session] ${sessionId}: its tool output was not removed, and nothing sweeps it later: ` +
              (error instanceof Error ? error.message : String(error)),
          )
        }
      }
      return committed
    } finally {
      unmark(sessionId)
    }
  }

  return {
    clear: (sessionId) => removal(sessionId, () => deps.sessions.resetSession(sessionId)),
    delete: (sessionId, children) =>
      removal(
        sessionId,
        () =>
          children === undefined
            ? deps.sessions.deleteSession(sessionId)
            : deps.sessions.deleteSession(sessionId, children),
        children,
      ),
    reserve(sessionIds) {
      const held = new Set(sessionIds)
      for (const sessionId of held) mark(sessionId)
      return (sessionId) => {
        if (held.delete(sessionId)) unmark(sessionId)
      }
    },
    removing: (sessionId) => pending.has(sessionId),
  }
}

/** Two-level trees: enumerate recorded children, never user-selected or dedicated workspaces. */
async function childOutputFolders(
  tape: SessionRemovalDeps['tape'],
  profileDir: AbsolutePath,
  sessionId: string,
): Promise<AbsolutePath[]> {
  if (tape === undefined) return []
  const head = await tape.head(sessionId)
  if (head === null) return []
  const folders = new Set<AbsolutePath>()
  let fromEntryId: number | undefined
  do {
    // oxlint-disable-next-line no-await-in-loop -- page one pinned incarnation before deleting its facts
    const page = await tape.readRange({
      sessionId,
      incarnationId: head.incarnationId,
      atEntryId: head.lastEntryId,
      limit: 1000,
      ...(fromEntryId === undefined ? {} : { fromEntryId }),
    })
    for (const entry of page.entries) {
      if (entry.name !== 'session/parent_link') continue
      const link = entry.payload as unknown as ParentLinkPayload
      folders.add(toolOutputDirFor(profileDir, link.child.sessionId))
    }
    if (page.nextFromEntryId === null) break
    fromEntryId = page.nextFromEntryId
  } while (fromEntryId !== undefined)
  return [...folders]
}

/** The snapshot host's side of the sweep: its start-up is awaited, and it deletes a session's folder. */
export interface OrphanSnapshotHost {
  /** Resolved when the host has read the folders it knows (`DesktopSnapshots.ready`). */
  readonly ready?: Promise<void>
  removeSession(sessionId: string): Promise<void>
  /**
   * Whether the host holds a workspace for the session in this run (`DesktopSnapshots.isConfigured`).
   * A session that has no head and is configured is a draft, not an orphan. Absent: none is.
   */
  isConfigured?(sessionId: string): boolean
}

export interface SweepOrphanDeps {
  /** Whether a session has a head under this tenant; the only fact the sweep goes by. */
  readonly tape: Pick<TapeStore, 'head'>
  readonly profileDir: AbsolutePath
  readonly snapshots: OrphanSnapshotHost
  readonly log: (line: string) => void
}

/** `<profileDir>/snapshots`: where spec 05 keeps a session's snapshots, one folder per session id. */
const SNAPSHOTS_DIR = 'snapshots'

/** The names of the folders directly under `dir` that are canonical UUIDs; none when it is not there. */
async function sessionFolderNames(dir: string, log: (line: string) => void): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries
      .filter((entry) => entry.isDirectory() && isCanonicalUuid(entry.name))
      .map((entry) => entry.name)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    log(`[sweep] ${dir} was not listed: ${error instanceof Error ? error.message : String(error)}`)
    return []
  }
}

/**
 * Removes what a session left on disk once its Tape is gone (session-basics §主进程): a folder under
 * `snapshots/` or `tool-output/` whose name is a canonical UUID and whose session has no head. Run after
 * every `session.delete` and once at every start. A folder that will not go is one logged line, and the
 * next sweep tries it again: "no head" is the record, there is no list of what is left to do.
 *
 * `snapshots/` is the snapshot host's: it is removed by `removeSession` (which stops what is still
 * copying into it and forgets the session), never from here, and the sweep lists it only once the
 * host's own start-up has read the folders it knows, so the two never walk it together. A folder with a
 * head, a name that is not a UUID, and anything that is not a folder are not touched.
 *
 * An orphan has no head AND no workspace configured in the host in this run. A draft (a new chat with
 * a folder chosen, no first message yet) has the second and not the first: the folder is made when the
 * workspace is set, the head only by the first send. What the host holds a workspace for is in use;
 * if its session is never created, the folder is an orphan at the next start, when nothing is
 * configured yet (`isConfigured`).
 */
export async function sweepOrphanFolders(deps: SweepOrphanDeps): Promise<void> {
  await deps.snapshots.ready
  const snapshotsDir = join(deps.profileDir, SNAPSHOTS_DIR)
  const outputDir = join(deps.profileDir, TOOL_OUTPUT_DIR)
  const [snapshotIds, outputIds] = await Promise.all([
    sessionFolderNames(snapshotsDir, deps.log),
    sessionFolderNames(outputDir, deps.log),
  ])
  const sweep = async (
    sessionId: string,
    what: string,
    remove: () => Promise<void>,
    inUse: boolean,
  ): Promise<void> => {
    try {
      if (inUse || (await deps.tape.head(sessionId)) !== null) return
      await remove()
    } catch (error) {
      deps.log(
        `[sweep] ${sessionId}: its ${what} was not removed, the next sweep tries again: ` +
          (error instanceof Error ? error.message : String(error)),
      )
    }
  }
  for (const sessionId of snapshotIds) {
    // oxlint-disable-next-line no-await-in-loop -- one folder at a time; the host removes it serially anyway
    await sweep(
      sessionId,
      'snapshots',
      () => deps.snapshots.removeSession(sessionId),
      deps.snapshots.isConfigured?.(sessionId) === true,
    )
  }
  for (const sessionId of outputIds) {
    // oxlint-disable-next-line no-await-in-loop -- one folder at a time
    await sweep(
      sessionId,
      'tool output',
      () => rm(toolOutputDirFor(deps.profileDir, sessionId), { recursive: true, force: true }),
      false,
    )
  }
}

/**
 * What main keeps about deleted sessions (session-basics §主进程), built once by `index.ts` and by the
 * route rig of the tests, so that what runs is what is tested:
 *
 * - `deleted`: the roots this run deleted, filled by `session.delete`;
 * - `removing`: the answer `refuseWhileRemoving` and the run registry's lease refusal ask: a removal in
 *   progress, or a root deleted in this run (a send to one must not create it again);
 * - `sweep`: `sweepOrphanFolders`, one at a time (two together would remove one folder twice), and
 *   none at all without a store: with nothing to tell an orphan from a session, nothing is one;
 * - `startup`: the sweep made at creation, which waits for the snapshot host's start-up inside. It is
 *   not behind the recovery gate: an orphan has no head, so no list or route reaches it. It never
 *   rejects.
 */
export interface SessionDeletion {
  readonly deleted: Set<string>
  removing(sessionId: string): boolean
  sweep(): Promise<void>
  readonly startup: Promise<void>
}

export interface SessionDeletionDeps {
  /** `null` when there is no store, and so no removal. */
  readonly removal: Pick<SessionRemoval, 'removing'> | null
  readonly tape: SweepOrphanDeps['tape'] | null
  readonly profileDir: AbsolutePath
  readonly snapshots: OrphanSnapshotHost
  readonly log: (line: string) => void
}

export function createSessionDeletion(deps: SessionDeletionDeps): SessionDeletion {
  const deleted = new Set<string>()
  let last: Promise<void> = Promise.resolve()
  const { tape } = deps
  const sweep = (): Promise<void> => {
    if (tape === null) return Promise.resolve()
    const run = last.then(() =>
      sweepOrphanFolders({
        tape,
        profileDir: deps.profileDir,
        snapshots: deps.snapshots,
        log: deps.log,
      }),
    )
    last = run.catch(() => undefined)
    return run
  }
  const startup = sweep().catch((error: unknown) =>
    deps.log(
      `[sweep] the sweep at start failed: ${error instanceof Error ? error.message : String(error)}`,
    ),
  )
  return {
    deleted,
    removing: (sessionId) => (deps.removal?.removing(sessionId) ?? false) || deleted.has(sessionId),
    sweep,
    startup,
  }
}

/**
 * Routes that open a Run or restore files in a session: sends, a queued item's send-now, 「继续」,
 * answers, resumes and snapshot restore. A queued item's withdraw and edit still answer.
 */
export const REFUSED_WHILE_REMOVING: ReadonlySet<string> = new Set([
  chatSend.channel,
  chatSendNow.channel,
  chatQueueAct.channel,
  chatContinue.channel,
  approvalRespond.channel,
  approvalResume.channel,
  snapshotRestore.channel,
])

/** A diagnostic, never shown: the renderer maps `code` to copy (contracts' IpcError). */
const REMOVING = 'the session is being cleared or deleted'

/**
 * The route table while a session is being cleared or deleted: a send to it answers `ok: false` as
 * it arrives, before its handler — so before the recovery gate and the kernel — as
 * `refuseWhileShuttingDown` does for a quit. The renderer takes it as it takes that one: nothing was
 * sent. Read off the raw request, which the route's own schema has not checked yet: a request the
 * schema would refuse is refused either way.
 */
export function refuseWhileRemoving(
  ipc: IpcMainLike,
  removing: (sessionId: string) => boolean,
): IpcMainLike {
  return {
    handle(channel, listener) {
      if (!REFUSED_WHILE_REMOVING.has(channel)) {
        ipc.handle(channel, listener)
        return
      }
      ipc.handle(channel, (event, ...args) => {
        const request: unknown = args[0]
        if (sendsInto(channel, request, removing)) {
          return { ok: false, error: { code: 'handler-failed', message: REMOVING } }
        }
        return listener(event, ...args)
      })
    },
  }
}

function sendsInto(
  channel: string,
  request: unknown,
  removing: (sessionId: string) => boolean,
): boolean {
  if (typeof request !== 'object' || request === null) return false
  const { sessionId, action } = request as { sessionId?: unknown; action?: unknown }
  if (typeof sessionId !== 'string' || !removing(sessionId)) return false
  return channel !== chatQueueAct.channel || action === 'send-now'
}

/**
 * The e2e seam: `TENON_E2E_SESSION_REMOVAL=1` puts the removal on `globalThis.tenonSessionRemoval`,
 * for `electronApp.evaluate` to clear or delete a session with — phase 2 has no screen that does.
 * Development builds only, the same class of switch as `TENON_E2E_ROUTE_COUNTS` (e2e-routes.ts).
 */
export const SESSION_REMOVAL_ENV = 'TENON_E2E_SESSION_REMOVAL'

/** Where the seam puts it in the main process. */
export interface SessionRemovalGlobal {
  tenonSessionRemoval?: Pick<SessionRemoval, 'clear' | 'delete'>
}

export function exposeSessionRemoval(
  removal: SessionRemoval | null,
  isPackaged: boolean,
  env: Readonly<Record<string, string | undefined>>,
): void {
  if (removal === null || isPackaged || env[SESSION_REMOVAL_ENV] !== '1') return
  const seam = globalThis as SessionRemovalGlobal
  seam.tenonSessionRemoval = {
    clear: (sessionId) => removal.clear(sessionId),
    delete: (sessionId) => removal.delete(sessionId),
  }
}
