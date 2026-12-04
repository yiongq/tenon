/**
 * session-basics (docs/features/session-basics) 验收 3, the main-process half: `session.delete` over
 * the real SQLite store, the real removal and run queue, a fake run registry that records what is
 * done to it, and real folders. The kernel half (the cascade itself, over both stores) is
 * `session-basics-cascade.test.ts`.
 */
import type { SessionService } from '@tenon-app/kernel'
import { absolutePath, toolOutputDirFor } from '@tenon-app/kernel'
import { afterEach, describe, expect, it } from 'vitest'
import {
  closeAllStores,
  createSeeder,
  fakeRuns,
  folderWithFile,
  gateOf,
  messageFact,
  metaOf,
  openKind,
  pendingApprovalFact,
  routeRig,
  serviceCountingScans,
  serviceOver,
  snapshotDirOf,
  storeFailingDeletes,
  exists,
} from './support/session-basics.js'
import type { KindStore, Seeded } from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

interface Envelope<T> {
  ok: boolean
  data: T
}

interface Deleted {
  deleted: string[]
  failed: string[]
}

/** Rows of every table that has a `session_id` column, for these ids. */
function rowsFor(opened: KindStore, ids: readonly string[]): Record<string, number> {
  const db = opened.raw()
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as Array<{ name: string }>
  const counts: Record<string, number> = {}
  const marks = ids.map(() => '?').join(', ')
  for (const { name } of tables) {
    const columns = db.prepare(`PRAGMA table_info(${name})`).all() as Array<{ name: string }>
    if (!columns.some((column) => column.name === 'session_id')) continue
    const row = db
      .prepare(`SELECT count(*) AS n FROM ${name} WHERE session_id IN (${marks})`)
      .get(...ids) as { n: number }
    counts[name] = row.n
  }
  db.close()
  return counts
}

const total = (counts: Record<string, number>): number =>
  Object.values(counts).reduce((sum, n) => sum + n, 0)

/** A root cleared once (so one child is a pre-clear one), two current children. */
async function familyOf(opened: KindStore, seed: ReturnType<typeof createSeeder>, at: number) {
  const first = await seed.root({
    at,
    messages: [{ role: 'user', content: 'before the clear', at }],
  })
  const stale = await seed.child(first, {
    at: at + 10,
    linkAt: at - 1,
    messages: [{ role: 'user', content: 'stale child task', at: at + 10 }],
  })
  const cleared = await serviceOver(opened, 20_000 + at).resetSession(first.sessionId)
  const root: Seeded = { ...first, incarnationId: cleared.incarnationId }
  const one = await seed.child(root, {
    at: at + 20,
    linkAt: at + 15,
    messages: [{ role: 'user', content: 'first child task', at: at + 20 }],
  })
  const two = await seed.child(root, {
    at: at + 30,
    linkAt: at + 16,
    messages: [{ role: 'user', content: 'second child task', at: at + 30 }],
  })
  return { root, stale, one, two }
}

/** A root with one current child. */
async function smallFamily(seed: ReturnType<typeof createSeeder>, at: number) {
  const root = await seed.root({
    at,
    messages: [{ role: 'user', content: `root at ${String(at)}`, at }],
  })
  const child = await seed.child(root, {
    at: at + 10,
    linkAt: at + 5,
    messages: [{ role: 'user', content: 'child task', at: at + 10 }],
  })
  return { root, child }
}

describe('session-basics 验收 3: deleting a root cascades to every child found by one scan, clears queue and metadata, keeps both folders and refuses later sends', () => {
  it('session-basics 验收 3: the whole list: rows, pending approval, queue, folders, the stop of the Run and the sends that follow', async () => {
    const opened = openKind('sqlite', 'delete-all')
    const seed = createSeeder(opened.store)
    const { root, stale, one, two } = await familyOf(opened, seed, 1000)
    const other = await smallFamily(seed, 5000)
    const family = [root, stale, one, two]
    const profileDir = opened.profileDir
    const profile = absolutePath(profileDir)
    const chosen = `${profileDir}/chosen-work`
    const runs = fakeRuns([root.sessionId])
    const rig = routeRig(opened, { runs })

    // The root waits for an approval, has a queued message with a hold on it, snapshots, spilled
    // outputs in its own folder and each child's, a dedicated folder and a folder the user chose.
    await opened.store.append({
      sessionId: root.sessionId,
      incarnationId: root.incarnationId,
      entries: [pendingApprovalFact(seed.uuid(), 1100)],
    })
    expect(await rig.service.listPendingRoots({ limit: 10 })).toEqual([
      { sessionId: root.sessionId, waitKind: 'approval' },
    ])
    await rig.queue.enqueue(root.sessionId, 'queued for later', { urgent: false })
    rig.queue.setHeld(root.sessionId, 'api.example.com')
    await rig.queue.enqueue(other.root.sessionId, 'someone else waits', { urgent: false })
    folderWithFile(snapshotDirOf(profileDir, root.sessionId), 'snap.json', '{}')
    for (const session of family) {
      folderWithFile(toolOutputDirFor(profile, session.sessionId), 'out.txt', 'spill')
    }
    folderWithFile(toolOutputDirFor(profile, other.root.sessionId), 'out.txt', 'spill')
    const dedicated = folderWithFile(`${profileDir}/dedicated/${root.sessionId}`, 'a.txt', 'mine')
    const picked = folderWithFile(chosen, 'b.txt', 'mine too')
    await metaOf(opened.store).writeSessionMeta(
      root.sessionId,
      { title: 'doomed', pinnedAt: 1 },
      2000,
    )
    await metaOf(opened.store).writeSessionMeta(other.root.sessionId, { title: 'kept' }, 2000)
    expect(total(rowsFor(opened, [root.sessionId]))).toBeGreaterThan(0)

    const answer = (await rig.ipc.call('session.delete', {
      sessionIds: [root.sessionId],
    })) as Envelope<Deleted>
    expect(answer).toEqual({ ok: true, data: { deleted: [root.sessionId], failed: [] } })

    // No row in any table, for the root or any of its children; the other family is whole.
    expect(
      total(
        rowsFor(
          opened,
          family.map((session) => session.sessionId),
        ),
      ),
    ).toBe(0)
    expect(total(rowsFor(opened, [other.root.sessionId, other.child.sessionId]))).toBeGreaterThan(0)
    expect(
      await opened.store.listMessages({ sessionId: other.root.sessionId, limit: 10 }),
    ).toHaveLength(1)
    // Not waiting for an approval any more, and gone from the queue and its hold.
    expect(await rig.service.listPendingRoots({ limit: 10 })).toEqual([])
    expect(rig.queue.views().map(([sessionId]) => sessionId)).toEqual([other.root.sessionId])
    expect(await rig.queue.peek(root.sessionId)).toEqual([])
    // The snapshots and every spilled-output folder of the tree are gone; both workspaces are there.
    expect(exists(snapshotDirOf(profileDir, root.sessionId))).toBe(false)
    for (const session of family) {
      expect(exists(toolOutputDirFor(profile, session.sessionId))).toBe(false)
    }
    expect(exists(toolOutputDirFor(profile, other.root.sessionId))).toBe(true)
    expect(exists(dedicated)).toBe(true)
    expect(exists(picked)).toBe(true)
    // One stop of the live Run, for the reason the user gave.
    expect(runs.aborts).toEqual([{ rootSessionId: root.sessionId, cause: 'user-stop' }])

    // A send into the deleted id is refused, and one into another root is not.
    expect(
      await rig.ipc.call('chat.send', { sessionId: root.sessionId, text: 'hello?' }),
    ).toMatchObject({ ok: false })
    expect(
      await rig.ipc.call('chat.send', { sessionId: other.root.sessionId, text: 'hello' }),
    ).toMatchObject({ ok: true })
    expect(rig.sent).toEqual([other.root.sessionId])

    // Deleting it again is not a failure, and stops nothing.
    expect(await rig.ipc.call('session.delete', { sessionIds: [root.sessionId] })).toEqual({
      ok: true,
      data: { deleted: [root.sessionId], failed: [] },
    })
    expect(runs.aborts).toHaveLength(1)
  })

  it('session-basics 验收 3: a root that is not a root, or is not there, is answered as the spec says', async () => {
    const opened = openKind('sqlite', 'delete-kinds')
    const seed = createSeeder(opened.store)
    const { root, child } = await smallFamily(seed, 1000)
    const rig = routeRig(opened)
    const ghost = '0c0c0c0c-0000-4000-8000-0000000000cc'

    const answer = (await rig.ipc.call('session.delete', {
      sessionIds: [ghost, child.sessionId],
    })) as Envelope<Deleted>

    // Already gone counts as deleted; a sub-agent session is not something this route deletes.
    expect(answer.data).toEqual({ deleted: [ghost], failed: [child.sessionId] })
    expect(await opened.store.head(child.sessionId)).not.toBeNull()
    expect(await opened.store.head(root.sessionId)).not.toBeNull()
  })

  it('session-basics 验收 3: when the store throws on the root, the root and its folders stay, and the sweep removes the output of the children that did go', async () => {
    const opened = openKind('sqlite', 'delete-fails')
    const seed = createSeeder(opened.store)
    const { root, stale, one, two } = await familyOf(opened, seed, 1000)
    // The clear emptied the root: a root with no message is not listed, and this case checks that it is.
    await opened.store.append({
      sessionId: root.sessionId,
      incarnationId: root.incarnationId,
      entries: [messageFact('user', seed.uuid(), 0, 'after the clear', 1200)],
    })
    const profileDir = opened.profileDir
    const profile = absolutePath(profileDir)
    let failing: ReturnType<typeof storeFailingDeletes> | null = null
    const rig = routeRig(opened, {
      wrapStore: (inner) => {
        failing = storeFailingDeletes(inner, new Set([root.sessionId]))
        return failing.store
      },
    })
    folderWithFile(snapshotDirOf(profileDir, root.sessionId), 'snap.json', '{}')
    for (const session of [root, stale, one, two]) {
      folderWithFile(toolOutputDirFor(profile, session.sessionId), 'out.txt', 'spill')
    }

    const answer = (await rig.ipc.call('session.delete', {
      sessionIds: [root.sessionId],
    })) as Envelope<Deleted>
    expect(answer.data).toEqual({ deleted: [], failed: [root.sessionId] })

    // The root is still there and listed; its children read as empty.
    expect(await opened.store.head(root.sessionId)).not.toBeNull()
    const listed = (await rig.ipc.call('session.list', { limit: 10 })) as Envelope<{
      items: Array<{ sessionId: string }>
    }>
    expect(listed.data.items.map((item) => item.sessionId)).toContain(root.sessionId)
    for (const child of [stale, one, two]) {
      // oxlint-disable-next-line no-await-in-loop -- one after another
      expect(await opened.store.head(child.sessionId)).toBeNull()
    }
    // What the root's facts still name is not touched ...
    expect(exists(snapshotDirOf(profileDir, root.sessionId))).toBe(true)
    expect(exists(toolOutputDirFor(profile, root.sessionId))).toBe(true)
    // ... and what belonged to sessions that are gone is swept after the attempt.
    for (const child of [stale, one, two]) {
      expect(exists(toolOutputDirFor(profile, child.sessionId))).toBe(false)
    }
    // A second try finishes it.
    expect(await rig.ipc.call('session.delete', { sessionIds: [root.sessionId] })).toEqual({
      ok: true,
      data: { deleted: [root.sessionId], failed: [] },
    })
    expect(await opened.store.head(root.sessionId)).toBeNull()
    expect(exists(toolOutputDirFor(profile, root.sessionId))).toBe(false)
  })

  it('session-basics 验收 3: one request for three roots scans for children once', async () => {
    const opened = openKind('sqlite', 'delete-three')
    const seed = createSeeder(opened.store)
    const families = [
      await smallFamily(seed, 1000),
      await smallFamily(seed, 2000),
      await smallFamily(seed, 3000),
    ]
    const counter: { scans: () => number } = { scans: () => -1 }
    const rig = routeRig(opened, {
      wrapService: (inner: SessionService) => {
        const counted = serviceCountingScans(inner)
        counter.scans = counted.scans
        return counted.service
      },
    })

    const answer = (await rig.ipc.call('session.delete', {
      sessionIds: families.map((family) => family.root.sessionId),
    })) as Envelope<Deleted>

    expect(answer.data.deleted.toSorted()).toEqual(
      families.map((family) => family.root.sessionId).toSorted(),
    )
    expect(answer.data.failed).toEqual([])
    expect(counter.scans()).toBe(1)
    for (const family of families) {
      // oxlint-disable-next-line no-await-in-loop -- one after another
      expect(await opened.store.head(family.root.sessionId)).toBeNull()
      // oxlint-disable-next-line no-await-in-loop -- one after another
      expect(await opened.store.head(family.child.sessionId)).toBeNull()
    }
  })

  it('session-basics 验收 3: a child the live Run starts after the scan and before the stop is deleted too', async () => {
    const opened = openKind('sqlite', 'delete-late')
    const seed = createSeeder(opened.store)
    const { root, child } = await smallFamily(seed, 1000)
    const runs = fakeRuns([root.sessionId])
    let late: Seeded | null = null
    runs.hooks.settle = async (rootSessionId) => {
      if (rootSessionId !== root.sessionId || late !== null) return
      // The Run was still going: it opens one more sub-agent session, linked from the root.
      late = await seed.child(root, {
        at: 1500,
        linkAt: 1490,
        messages: [{ role: 'user', content: 'started late', at: 1500 }],
      })
    }
    const rig = routeRig(opened, { runs })

    const answer = (await rig.ipc.call('session.delete', {
      sessionIds: [root.sessionId],
    })) as Envelope<Deleted>

    expect(answer.data.deleted).toEqual([root.sessionId])
    expect(late).not.toBeNull()
    expect(await opened.store.head(child.sessionId)).toBeNull()
    expect(await opened.store.head((late as unknown as Seeded).sessionId)).toBeNull()
    expect(await opened.store.head(root.sessionId)).toBeNull()
  })

  it('session-basics 验收 3: the roots waiting their turn in a batch already refuse sends, and keep refusing after', async () => {
    const opened = openKind('sqlite', 'delete-batch')
    const seed = createSeeder(opened.store)
    const first = await smallFamily(seed, 1000)
    const second = await smallFamily(seed, 2000)
    const third = await smallFamily(seed, 3000)
    const bystander = await smallFamily(seed, 4000)
    const runs = fakeRuns([first.root.sessionId])
    const hold = gateOf()
    runs.hooks.settle = (rootSessionId) =>
      rootSessionId === first.root.sessionId ? hold.promise : Promise.resolve()
    const rig = routeRig(opened, { runs })

    const deleting = rig.ipc.call('session.delete', {
      sessionIds: [first.root, second.root, third.root].map((root) => root.sessionId),
    })
    await expect.poll(() => runs.aborts.length).toBe(1)

    // The first root's removal is held; the other two have not had their turn.
    for (const waiting of [first.root, second.root, third.root]) {
      // oxlint-disable-next-line no-await-in-loop -- one call each
      expect(
        // oxlint-disable-next-line no-await-in-loop -- one after another
        await rig.ipc.call('chat.send', { sessionId: waiting.sessionId, text: 'hi' }),
      ).toMatchObject({
        ok: false,
      })
    }
    expect(
      await rig.ipc.call('chat.send', { sessionId: bystander.root.sessionId, text: 'hi' }),
    ).toMatchObject({ ok: true })

    hold.release()
    const answer = (await deleting) as Envelope<Deleted>
    expect(answer.data.deleted.toSorted()).toEqual(
      [first.root, second.root, third.root].map((root) => root.sessionId).toSorted(),
    )
    expect(
      await rig.ipc.call('chat.send', { sessionId: third.root.sessionId, text: 'hi' }),
    ).toMatchObject({ ok: false })
    expect(rig.sent).toEqual([bystander.root.sessionId])
  })

  it('session-basics 验收 4: deletePreview counts the roots with a dedicated folder and says whether any of them has a Run going', async () => {
    const opened = openKind('sqlite', 'delete-preview')
    const seed = createSeeder(opened.store)
    const withFolder = await smallFamily(seed, 1000)
    const without = await smallFamily(seed, 2000)
    const alsoWith = await smallFamily(seed, 3000)
    const profileDir = opened.profileDir
    folderWithFile(`${profileDir}/dedicated/${withFolder.root.sessionId}`, 'a.txt', 'x')
    folderWithFile(`${profileDir}/dedicated/${alsoWith.root.sessionId}`, 'a.txt', 'x')
    // A sub-agent session never has a folder of its own to count, and a ghost has none.
    folderWithFile(`${profileDir}/dedicated/${withFolder.child.sessionId}`, 'a.txt', 'x')
    const runs = fakeRuns([])
    const rig = routeRig(opened, { runs })
    const ghost = '0c0c0c0c-0000-4000-8000-0000000000dd'
    const preview = async (...sessionIds: string[]) =>
      (await rig.ipc.call('session.deletePreview', { sessionIds })) as Envelope<{
        withFolder: number
        running: boolean
      }>

    expect(
      (
        await preview(
          withFolder.root.sessionId,
          without.root.sessionId,
          alsoWith.root.sessionId,
          withFolder.child.sessionId,
          ghost,
        )
      ).data,
    ).toEqual({ withFolder: 2, running: false })
    expect((await preview(without.root.sessionId, ghost)).data).toEqual({
      withFolder: 0,
      running: false,
    })

    // A Run that is going, in a root of the batch; one in a root that is not asked about does not count.
    runs.live.push(without.root.sessionId)
    expect((await preview(withFolder.root.sessionId)).data.running).toBe(false)
    expect((await preview(withFolder.root.sessionId, without.root.sessionId)).data.running).toBe(
      true,
    )
    // Nothing was deleted by asking.
    expect(await opened.store.head(withFolder.root.sessionId)).not.toBeNull()
  })
})
