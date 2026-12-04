/**
 * session-basics (docs/features/session-basics) 验收 4, the sweeping half: `snapshots/` and
 * `tool-output/` folders whose session has no head are orphans, and the orphan sweep removes them
 * after a delete and at startup; `snapshots/` goes through the snapshot host's `removeSession`, the
 * sweep never removes that directory itself.
 *
 * The sweep is called through `runSweep` (support/session-basics.ts): the spec names the function and
 * what it reads and calls, not its signature.
 */
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { absolutePath, toolOutputDirFor } from '@tenon-app/kernel'
import { afterEach, describe, expect, it } from 'vitest'
import {
  closeAllStores,
  createSeeder,
  gateOf,
  openKind,
  runSweep,
  settledSoon,
  snapshotDirOf,
} from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

const ORPHAN = '0a0a0a0a-0000-4000-8000-000000000001'
const ORPHAN_TOO = '0a0a0a0a-0000-4000-8000-000000000002'

function folderOf(path: string): string {
  mkdirSync(path, { recursive: true })
  writeFileSync(join(path, 'f.txt'), 'x')
  return path
}

/** A snapshot host that only records; it removes nothing, as the sweep must not either. */
function recordingHost(options: { failFor?: string } = {}) {
  const removed: string[] = []
  return {
    removed,
    host: {
      removeSession: (sessionId: string): Promise<void> => {
        removed.push(sessionId)
        return sessionId === options.failFor
          ? Promise.reject(new Error('busy folder'))
          : Promise.resolve()
      },
    },
  }
}

async function rig() {
  const opened = openKind('sqlite', 'sweep')
  const seed = createSeeder(opened.store)
  const alive = await seed.root({
    at: 1000,
    messages: [{ role: 'user', content: 'still here', at: 1000 }],
  })
  const profileDir = absolutePath(opened.profileDir)
  const log: string[] = []
  return { opened, alive, profileDir, log }
}

describe('session-basics 验收 4: orphan folders are swept, through the snapshot host for snapshots', () => {
  it('session-basics 验收 4: a UUID folder with no head goes, one with a head stays, a name that is not a UUID is left alone', async () => {
    const r = await rig()
    const orphanOutput = folderOf(toolOutputDirFor(r.profileDir, ORPHAN))
    const aliveOutput = folderOf(toolOutputDirFor(r.profileDir, r.alive.sessionId))
    const notAnId = folderOf(join(r.profileDir, 'tool-output', 'scratch'))
    const notAnIdToo = folderOf(join(r.profileDir, 'snapshots', 'not-a-uuid'))
    const aliveSnapshots = folderOf(snapshotDirOf(r.profileDir, r.alive.sessionId))
    folderOf(snapshotDirOf(r.profileDir, ORPHAN))
    const host = recordingHost()

    await runSweep({
      tape: r.opened.store,
      profileDir: r.profileDir,
      snapshots: host.host,
      log: (line) => r.log.push(line),
    })

    expect(existsSync(orphanOutput)).toBe(false)
    for (const kept of [aliveOutput, notAnId, notAnIdToo, aliveSnapshots]) {
      expect(existsSync(kept)).toBe(true)
    }
    // Only the orphan was handed over, and only by id.
    expect(host.removed).toEqual([ORPHAN])
    expect(r.log).toEqual([])
  })

  it('session-basics 验收 4: a snapshots folder is removed by removeSession, never by the sweep itself', async () => {
    const r = await rig()
    const orphanSnapshots = folderOf(snapshotDirOf(r.profileDir, ORPHAN))
    const host = recordingHost()

    await runSweep({
      tape: r.opened.store,
      profileDir: r.profileDir,
      snapshots: host.host,
      log: (line) => r.log.push(line),
    })

    expect(host.removed).toEqual([ORPHAN])
    // The host owns that directory (its own state is kept next to it); the fake removed nothing.
    expect(existsSync(orphanSnapshots)).toBe(true)
  })

  it('session-basics 验收 4: the startup sweep lists the folders only after the snapshot host is ready', async () => {
    const r = await rig()
    const ready = gateOf()
    const host = recordingHost()
    const sweeping = runSweep({
      tape: r.opened.store,
      profileDir: r.profileDir,
      snapshots: { ...host.host, ready: ready.promise },
      log: (line) => r.log.push(line),
    })
    expect(await settledSoon(sweeping)).toBe(false)
    // Appears while the host is still reading the folders it knows: a sweep that had already listed
    // would miss it.
    folderOf(snapshotDirOf(r.profileDir, ORPHAN_TOO))
    expect(host.removed).toEqual([])

    ready.release()
    await sweeping
    expect(host.removed).toEqual([ORPHAN_TOO])
  })

  it('session-basics 验收 4: a folder that will not go is logged once and the sweep after it removes it', async () => {
    const r = await rig()
    folderOf(snapshotDirOf(r.profileDir, ORPHAN))
    folderOf(snapshotDirOf(r.profileDir, ORPHAN_TOO))
    const failing = recordingHost({ failFor: ORPHAN })

    await runSweep({
      tape: r.opened.store,
      profileDir: r.profileDir,
      snapshots: failing.host,
      log: (line) => r.log.push(line),
    })
    // The other one was still handed over, and one line was written for the one that failed.
    expect([...failing.removed].toSorted()).toEqual([ORPHAN, ORPHAN_TOO])
    expect(r.log).toHaveLength(1)

    const working = recordingHost()
    await runSweep({
      tape: r.opened.store,
      profileDir: r.profileDir,
      snapshots: working.host,
      log: (line) => r.log.push(line),
    })
    expect(working.removed).toContain(ORPHAN)
    expect(r.log).toHaveLength(1)
  })

  // A directory nobody may open cannot be emptied; root is not stopped by that.
  it.skipIf(process.getuid?.() === 0)(
    'session-basics 验收 4: a tool-output folder that will not go is logged once, the next one is still swept, and a later sweep removes it',
    async () => {
      const r = await rig()
      const stuck = folderOf(toolOutputDirFor(r.profileDir, ORPHAN))
      const locked = join(stuck, 'locked')
      folderOf(locked)
      const other = folderOf(toolOutputDirFor(r.profileDir, ORPHAN_TOO))
      const host = recordingHost()
      const sweep = (): Promise<void> =>
        runSweep({
          tape: r.opened.store,
          profileDir: r.profileDir,
          snapshots: host.host,
          log: (line) => r.log.push(line),
        })

      chmodSync(locked, 0o000)
      try {
        await sweep()
        expect(existsSync(stuck)).toBe(true)
        expect(r.log).toHaveLength(1)
        expect(r.log[0]).toContain(ORPHAN)
        expect(r.log[0]).toContain('tool output')
        // The failure did not stop the rest of the sweep.
        expect(existsSync(other)).toBe(false)
      } finally {
        chmodSync(locked, 0o755)
      }

      await sweep()
      expect(existsSync(stuck)).toBe(false)
      expect(r.log).toHaveLength(1)
    },
  )
})
