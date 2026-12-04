/**
 * session-basics (docs/features/session-basics) 验收 3 and 4, main's wiring of the deletion: the set of
 * roots this run deleted joins the "being removed" answer that refuses sends and leases, the orphan
 * sweep runs one at a time, and one runs at start, after the snapshot host is ready. `index.ts` builds
 * all of it with `createSessionDeletion` (session-removal.ts), and the route rig of
 * `support/session-basics.ts` builds it the same way: the first implementation review found
 * these lines of `index.ts` out of any test's reach, so two one-line deletions went unseen.
 *
 * The factory is reached by name through a cast: the spec does not name it.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import type { AbsolutePath, TapeStore } from '@tenon-app/kernel'
import { absolutePath, toolOutputDirFor } from '@tenon-app/kernel'
import { afterEach, describe, expect, it } from 'vitest'
import * as removalModule from '../src/main/session-removal.js'
import {
  closeAllStores,
  createSeeder,
  gateOf,
  openKind,
  settledSoon,
  snapshotDirOf,
} from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

interface Deletion {
  readonly deleted: Set<string>
  removing(sessionId: string): boolean
  sweep(): Promise<void>
  readonly startup: Promise<void>
}

interface DeletionDeps {
  readonly removal: { removing(sessionId: string): boolean } | null
  readonly tape: Pick<TapeStore, 'head'> | null
  readonly profileDir: AbsolutePath
  readonly snapshots: {
    readonly ready?: Promise<void>
    removeSession(sessionId: string): Promise<void>
  }
  readonly log: (line: string) => void
}

function createDeletion(deps: DeletionDeps): Deletion {
  const make = (removalModule as unknown as Record<string, unknown>)['createSessionDeletion'] as
    | ((given: DeletionDeps) => Deletion)
    | undefined
  if (make === undefined) throw new Error('createSessionDeletion is not exported')
  return make(deps)
}

const ORPHAN = '0a0a0a0a-0000-4000-8000-000000000001'
const ORPHAN_TOO = '0a0a0a0a-0000-4000-8000-000000000002'

function folderOf(path: string): string {
  mkdirSync(path, { recursive: true })
  writeFileSync(join(path, 'f.txt'), 'x')
  return path
}

/** A snapshot host that records, and holds `removeSession` on `hold` while it is set. */
function recordingHost() {
  const removed: string[] = []
  let running = 0
  let most = 0
  const state: { hold: Promise<void> | null } = { hold: null }
  return {
    removed,
    most: () => most,
    state,
    host: {
      async removeSession(sessionId: string): Promise<void> {
        running += 1
        most = Math.max(most, running)
        removed.push(sessionId)
        await state.hold
        running -= 1
      },
    },
  }
}

describe('session-basics 验收 3: the roots deleted in this run are refused like the ones being removed', () => {
  it("session-basics 验收 3: removing is the removal's own answer or an id deleted in this run, and nothing else", () => {
    const opened = openKind('memory', 'wiring-removing')
    const inFlight = new Set(['aaaaaaaa-0000-4000-8000-000000000001'])
    const deletion = createDeletion({
      removal: { removing: (id) => inFlight.has(id) },
      tape: opened.store,
      profileDir: absolutePath(opened.profileDir),
      snapshots: recordingHost().host,
      log: () => {},
    })
    const deleted = 'bbbbbbbb-0000-4000-8000-000000000002'
    const other = 'cccccccc-0000-4000-8000-000000000003'

    expect(deletion.removing('aaaaaaaa-0000-4000-8000-000000000001')).toBe(true)
    expect(deletion.removing(deleted)).toBe(false)
    deletion.deleted.add(deleted)
    expect(deletion.removing(deleted)).toBe(true)
    expect(deletion.removing(other)).toBe(false)
  })

  it('session-basics 验收 3: with no removal (no store) only the deleted ids are refused', () => {
    const deletion = createDeletion({
      removal: null,
      tape: null,
      profileDir: absolutePath('/tenon/wiring-none'),
      snapshots: recordingHost().host,
      log: () => {},
    })
    const id = 'bbbbbbbb-0000-4000-8000-000000000002'
    expect(deletion.removing(id)).toBe(false)
    deletion.deleted.add(id)
    expect(deletion.removing(id)).toBe(true)
  })
})

describe('session-basics 验收 4: the orphan sweep runs at start and one at a time', () => {
  it('session-basics 验收 4: a sweep runs when the deletion is made, after the snapshot host is ready, and removes only what has no head', async () => {
    const opened = openKind('sqlite', 'wiring-startup')
    const seed = createSeeder(opened.store)
    const alive = await seed.root({
      at: 1000,
      messages: [{ role: 'user', content: 'still here', at: 1000 }],
    })
    const profileDir = absolutePath(opened.profileDir)
    const orphanOutput = folderOf(toolOutputDirFor(profileDir, ORPHAN))
    const aliveOutput = folderOf(toolOutputDirFor(profileDir, alive.sessionId))
    const recording = recordingHost()
    const ready = gateOf()

    const deletion = createDeletion({
      removal: null,
      tape: opened.store,
      profileDir,
      snapshots: { ...recording.host, ready: ready.promise },
      log: () => {},
    })
    folderOf(snapshotDirOf(opened.profileDir, ORPHAN_TOO))
    // Nothing is listed while the host is still reading what it knows.
    expect(await settledSoon(deletion.startup)).toBe(false)
    expect(existsSync(orphanOutput)).toBe(true)

    ready.release()
    await deletion.startup

    expect(existsSync(orphanOutput)).toBe(false)
    expect(existsSync(aliveOutput)).toBe(true)
    expect(recording.removed).toEqual([ORPHAN_TOO])
  })

  it('session-basics 验收 4: two sweeps asked for together never run together', async () => {
    const opened = openKind('sqlite', 'wiring-serial')
    const profileDir = absolutePath(opened.profileDir)
    folderOf(snapshotDirOf(opened.profileDir, ORPHAN))
    const recording = recordingHost()
    const hold = gateOf()
    recording.state.hold = hold.promise
    const deletion = createDeletion({
      removal: null,
      tape: opened.store,
      profileDir,
      snapshots: recording.host,
      log: () => {},
    })

    // The sweep made at start is held inside the host; two more are asked for behind it.
    const first = deletion.sweep()
    const second = deletion.sweep()
    expect(await settledSoon(first)).toBe(false)
    expect(recording.most()).toBe(1)
    expect(recording.removed).toHaveLength(1)

    recording.state.hold = null
    hold.release()
    await Promise.all([deletion.startup, first, second])
    expect(recording.most()).toBe(1)
    expect(recording.removed.length).toBeGreaterThanOrEqual(2)
  })

  it('session-basics 验收 4: with no store nothing is swept, and nothing throws', async () => {
    const opened = openKind('sqlite', 'wiring-no-store')
    const profileDir = absolutePath(opened.profileDir)
    const orphanOutput = folderOf(toolOutputDirFor(profileDir, ORPHAN))
    const recording = recordingHost()
    const deletion = createDeletion({
      removal: null,
      tape: null,
      profileDir,
      snapshots: recording.host,
      log: () => {},
    })

    await deletion.startup
    await deletion.sweep()

    expect(existsSync(orphanOutput)).toBe(true)
    expect(recording.removed).toEqual([])
  })
})
