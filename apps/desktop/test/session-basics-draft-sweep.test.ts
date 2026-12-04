/**
 * session-basics (docs/features/session-basics) 验收 4, the draft case the first implementation review
 * found: a new chat that has a folder chosen and no first message yet has a `snapshots/<id>/` (the
 * snapshot host makes it on `setWorkspace`) and no head. The orphan sweep must not take it for an
 * orphan, because the session is in use: it is something the host holds a workspace for in this run.
 *
 * The snapshot host here is the real `DesktopSnapshots` over the real profile directory, not a
 * recording fake: what the sweep does to a draft is what `removeSession` does to the host's state.
 */
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { absolutePath } from '@tenon-app/kernel'
import { afterEach, describe, expect, it } from 'vitest'
import { SystemClock } from '../src/main/host/clock.js'
import { createHostProcess } from '../src/main/host/process.js'
import { PassthroughSandbox } from '../src/main/host/sandbox.js'
import { DesktopSnapshots } from '../src/main/host/snapshots.js'
import {
  closeAllStores,
  createSeeder,
  openKind,
  routeRig,
  runSweep,
  snapshotDirOf,
} from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

const hosts: DesktopSnapshots[] = []
const folders: string[] = []

afterEach(async () => {
  await Promise.all(hosts.splice(0).map(async (host) => host.settled('')))
  await closeAllStores()
  removeTempProfiles()
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

function realHost(profileDir: string): DesktopSnapshots {
  const host = new DesktopSnapshots({
    identity: { userId: 'u', tenantId: 'tenant-a', profileDir: absolutePath(profileDir) },
    process: createHostProcess(),
    sandbox: new PassthroughSandbox(() => {}),
    clock: new SystemClock(),
  })
  hosts.push(host)
  return host
}

function workspaceFolder(): ReturnType<typeof absolutePath> {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'tenon-draft-')))
  folders.push(folder)
  return absolutePath(folder)
}

/** A snapshots folder as an earlier run of the app left it: the layout `sessionDirs` makes. */
function leftoverSnapshotFolder(profileDir: string, sessionId: string): string {
  const dir = snapshotDirOf(profileDir, sessionId)
  for (const part of ['files', 'manifests', 'repos'])
    mkdirSync(join(dir, part), { recursive: true })
  return dir
}

describe('session-basics 验收 4: the orphan sweep leaves a draft session alone', () => {
  it('session-basics 验收 4: deleting another session does not remove the snapshots folder of a draft with a folder chosen', async () => {
    const opened = openKind('sqlite', 'draft-sweep')
    const seed = createSeeder(opened.store)
    const doomed = await seed.root({
      at: 1000,
      messages: [{ role: 'user', content: 'to be deleted', at: 1000 }],
    })
    const draft = seed.uuid()
    const host = realHost(opened.profileDir)
    await host.ready
    // A new chat with a folder chosen: the host has the session, the Tape has not.
    await host.setWorkspace(draft, [workspaceFolder()])
    await host.settled(draft)
    expect(existsSync(snapshotDirOf(opened.profileDir, draft))).toBe(true)
    expect(await opened.store.head(draft)).toBeNull()
    const rig = routeRig(opened, { snapshots: host })

    const answer = await rig.ipc.call('session.delete', { sessionIds: [doomed.sessionId] })

    expect(answer).toEqual({ ok: true, data: { deleted: [doomed.sessionId], failed: [] } })
    expect(existsSync(snapshotDirOf(opened.profileDir, draft))).toBe(true)
    // The host still knows the session: a snapshot round for it would not start from nothing.
    expect(host.status(draft)).not.toBe('unavailable')
  })

  it('session-basics 验收 4: a folder the host found on disk at start, which no session has, is still swept through the real host', async () => {
    const opened = openKind('sqlite', 'draft-sweep-orphan')
    const seed = createSeeder(opened.store)
    const orphan = seed.uuid()
    const leftover = leftoverSnapshotFolder(opened.profileDir, orphan)
    const host = realHost(opened.profileDir)
    await host.ready
    const log: string[] = []

    await runSweep({
      tape: opened.store,
      profileDir: absolutePath(opened.profileDir),
      snapshots: host,
      log: (line) => log.push(line),
    })

    expect(existsSync(leftover)).toBe(false)
    expect(log).toEqual([])
  })
})
