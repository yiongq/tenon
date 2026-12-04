/**
 * session-basics (docs/features/session-basics) in the main process: 验收 13 (the rename
 * normalisation and which ids `session.rename` and `session.mark` accept), 验收 17 (startup
 * recovery: `session.latest` skips archived roots; `session.list` and `session.delete` wait for the
 * recovery gate). A few cases without a number pin what the rest of the routes hand back, which the
 * numbered ones lean on.
 *
 * Over the memory store: the routes read and write through the `TapeStore` port, and the SQLite half
 * of that port is the meta test's.
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as sessionModule from '../src/main/session.js'
import {
  closeAllStores,
  createSeeder,
  gateOf,
  metaOf,
  openKind,
  routeRig,
  settledSoon,
} from './support/session-basics.js'
import type { KindStore } from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

const normalizeTitle = (title: string): string => {
  const fn = (sessionModule as unknown as Record<string, unknown>)['normalizeTitle'] as
    | ((given: string) => string)
    | undefined
  if (fn === undefined) throw new Error('normalizeTitle is not exported from session.ts')
  return fn(title)
}

interface Envelope<T> {
  ok: boolean
  data: T
}

async function seeded(opened: KindStore) {
  const seed = createSeeder(opened.store)
  const older = await seed.root({
    at: 1000,
    messages: [{ role: 'user', content: 'the older one', at: 1000 }],
  })
  const middle = await seed.root({
    at: 2000,
    messages: [
      { role: 'user', content: 'the middle one', at: 2000 },
      { role: 'assistant', content: 'its answer', at: 2001 },
    ],
  })
  const newest = await seed.root({
    at: 3000,
    messages: [{ role: 'user', content: 'the newest one', at: 3000 }],
  })
  const child = await seed.child(newest, {
    at: 3100,
    linkAt: 3050,
    messages: [{ role: 'user', content: 'a sub-agent task', at: 3100 }],
  })
  return { seed, older, middle, newest, child }
}

describe('session-basics 验收 13: rename normalisation and which ids the routes accept', () => {
  it('session-basics 验收 13: normalizeTitle trims, folds runs of whitespace and control characters into one space', () => {
    expect(normalizeTitle('  Weekly report  ')).toBe('Weekly report')
    expect(normalizeTitle('a \t\n  b')).toBe('a b')
    // Cc: NUL, BEL, ESC, DEL and the C1 NEL are control characters, each a space, a run one space.
    expect(normalizeTitle('a\u0000b')).toBe('a b')
    expect(normalizeTitle('a\u0007\u0007\u001bb')).toBe('a b')
    expect(normalizeTitle('a\u007fb')).toBe('a b')
    expect(normalizeTitle('\u0085x\u0085')).toBe('x')
    // JS `\s`: no-break space and the line separator count as white space.
    expect(normalizeTitle('a  b')).toBe('a b')
    expect(normalizeTitle('x y')).toBe('x y')
    // Control characters and white space together are still one space.
    expect(normalizeTitle('a \u0000 \t b')).toBe('a b')
  })

  it('session-basics 验收 13: normalizeTitle leaves a clean title, emoji and invisible format characters as they are', () => {
    expect(normalizeTitle('Q4 plan')).toBe('Q4 plan')
    expect(normalizeTitle('😀 plans 😀')).toBe('😀 plans 😀')
    // U+200B is a format character (Cf), neither white space nor a control character.
    expect(normalizeTitle('a​b')).toBe('a​b')
    expect(normalizeTitle('')).toBe('')
    expect(normalizeTitle(' \t\u0000 ')).toBe('')
  })

  it('session-basics 验收 13: session.rename stores the normalised title and answers the item', async () => {
    const opened = openKind('memory', 'rename')
    const { older } = await seeded(opened)
    const rig = routeRig(opened)

    const answer = (await rig.ipc.call('session.rename', {
      sessionId: older.sessionId,
      title: '  Weekly \u0000 report\n',
    })) as Envelope<{ ok: boolean; item: { sessionId: string; title: string | null } }>

    expect(answer.ok).toBe(true)
    expect(answer.data.ok).toBe(true)
    expect(answer.data.item.sessionId).toBe(older.sessionId)
    expect(answer.data.item.title).toBe('Weekly report')
    const row = (await metaOf(opened.store).readSessionMeta([older.sessionId])).get(older.sessionId)
    expect(row?.title).toBe('Weekly report')
  })

  it('session-basics 验收 13: a title that is nothing once normalised clears the stored one', async () => {
    const opened = openKind('memory', 'rename-empty')
    const { older } = await seeded(opened)
    const rig = routeRig(opened)
    await rig.ipc.call('session.rename', { sessionId: older.sessionId, title: 'First name' })

    const answer = (await rig.ipc.call('session.rename', {
      sessionId: older.sessionId,
      title: ' \t ',
    })) as Envelope<{ ok: boolean; item: { title: string | null } }>

    // The item's title is 1..200 characters or null, so "nothing" can only be stored as null.
    expect(answer.data.ok).toBe(true)
    expect(answer.data.item.title).toBeNull()
    const row = (await metaOf(opened.store).readSessionMeta([older.sessionId])).get(older.sessionId)
    expect(row?.title ?? null).toBeNull()
  })

  it('session-basics 验收 13: session.rename answers unknown-session for an id that does not exist and for a sub-agent session', async () => {
    const opened = openKind('memory', 'rename-unknown')
    const { child } = await seeded(opened)
    const rig = routeRig(opened)
    const ghost = '0c0c0c0c-0000-4000-8000-0000000000aa'

    for (const sessionId of [ghost, child.sessionId]) {
      // oxlint-disable-next-line no-await-in-loop -- one call each
      const answer = await rig.ipc.call('session.rename', { sessionId, title: 'x' })
      expect(answer).toEqual({ ok: true, data: { ok: false, code: 'unknown-session' } })
    }
    // Nothing was written for either.
    expect([
      ...(await metaOf(opened.store).readSessionMeta([ghost, child.sessionId])).keys(),
    ]).toEqual([])
  })

  it('session-basics 验收 13: session.mark does not return an id that does not exist or is a sub-agent session, and writes nothing for it', async () => {
    const opened = openKind('memory', 'mark-unknown')
    const { older, middle, child } = await seeded(opened)
    const rig = routeRig(opened)
    const ghost = '0c0c0c0c-0000-4000-8000-0000000000bb'

    const answer = (await rig.ipc.call('session.mark', {
      sessionIds: [older.sessionId, ghost, child.sessionId, middle.sessionId],
      unread: true,
    })) as Envelope<{ items: Array<{ sessionId: string; unread: boolean }> }>

    expect(answer.ok).toBe(true)
    expect(answer.data.items.map((item) => item.sessionId).toSorted()).toEqual(
      [older.sessionId, middle.sessionId].toSorted(),
    )
    expect(answer.data.items.every((item) => item.unread)).toBe(true)
    expect([
      ...(await metaOf(opened.store).readSessionMeta([ghost, child.sessionId])).keys(),
    ]).toEqual([])
  })

  it('session-basics: session.mark archives and un-archives, and archiving drops the pin', async () => {
    const opened = openKind('memory', 'mark-archive')
    const { older } = await seeded(opened)
    const rig = routeRig(opened)
    await rig.ipc.call('session.mark', { sessionIds: [older.sessionId], pinned: true })

    const archived = (await rig.ipc.call('session.mark', {
      sessionIds: [older.sessionId],
      archived: true,
    })) as Envelope<{ items: Array<{ pinnedAt: number | null; archived: boolean }> }>
    expect(archived.data.items[0]).toMatchObject({ pinnedAt: null, archived: true })

    const back = (await rig.ipc.call('session.mark', {
      sessionIds: [older.sessionId],
      archived: false,
    })) as Envelope<{ items: Array<{ pinnedAt: number | null; archived: boolean }> }>
    expect(back.data.items[0]).toMatchObject({ pinnedAt: null, archived: false })
  })

  it('session-basics 验收 13: a batch that pins an archived session leaves it as it is and pins the others', async () => {
    const opened = openKind('memory', 'mark-pin-archived')
    const { older, middle, newest } = await seeded(opened)
    const rig = routeRig(opened)
    await rig.ipc.call('session.mark', { sessionIds: [middle.sessionId], archived: true })

    const answer = (await rig.ipc.call('session.mark', {
      sessionIds: [older.sessionId, middle.sessionId, newest.sessionId],
      pinned: true,
    })) as Envelope<{
      items: Array<{ sessionId: string; archived: boolean; pinnedAt: number | null }>
    }>

    expect(answer.ok).toBe(true)
    expect(answer.data.items.map((item) => item.sessionId)).toEqual([
      older.sessionId,
      middle.sessionId,
      newest.sessionId,
    ])
    const [first, second, third] = answer.data.items
    expect(first?.pinnedAt).toEqual(expect.any(Number))
    expect(second).toMatchObject({ archived: true, pinnedAt: null })
    expect(third?.pinnedAt).toEqual(expect.any(Number))
    const stored = await metaOf(opened.store).readSessionMeta([
      older.sessionId,
      middle.sessionId,
      newest.sessionId,
    ])
    expect(stored.get(middle.sessionId)?.pinnedAt ?? null).toBeNull()
    expect(stored.get(older.sessionId)?.pinnedAt).toEqual(expect.any(Number))
    expect(stored.get(newest.sessionId)?.pinnedAt).toEqual(expect.any(Number))
  })

  it('session-basics: session.list pages roots newest first, archived ones included, with their marks', async () => {
    const opened = openKind('memory', 'list-route')
    const { older, middle, newest, child } = await seeded(opened)
    const rig = routeRig(opened)
    await rig.ipc.call('session.rename', { sessionId: middle.sessionId, title: 'Named' })
    await rig.ipc.call('session.mark', { sessionIds: [older.sessionId], archived: true })

    const page = (await rig.ipc.call('session.list', { limit: 2 })) as Envelope<{
      items: Array<{
        sessionId: string
        title: string | null
        archived: boolean
        firstText: string | null
      }>
      next: { activeAt: number; sessionId: string } | null
    }>
    expect(page.data.items.map((item) => item.sessionId)).toEqual([
      newest.sessionId,
      middle.sessionId,
    ])
    expect(page.data.items[1]).toMatchObject({ title: 'Named', firstText: 'the middle one' })
    expect(page.data.next).not.toBeNull()

    const rest = (await rig.ipc.call('session.list', {
      limit: 2,
      after: page.data.next,
    })) as Envelope<{
      items: Array<{ sessionId: string; archived: boolean }>
      next: unknown
    }>
    expect(rest.data.items.map((item) => item.sessionId)).toEqual([older.sessionId])
    expect(rest.data.items[0]?.archived).toBe(true)
    expect(rest.data.items.map((item) => item.sessionId)).not.toContain(child.sessionId)
  })
})

describe('session-basics 验收 17: startup recovery skips archived sessions and holds the list and delete routes behind the gate', () => {
  async function latestOf(rig: ReturnType<typeof routeRig>) {
    return (await rig.ipc.call('session.latest', { limit: 50 })) as Envelope<{
      sessionId: string
      messages: Array<{ messageId: string }>
    } | null>
  }

  it('session-basics 验收 17: with nothing archived session.latest is what the kernel picks', async () => {
    const opened = openKind('memory', 'latest-plain')
    await seeded(opened)
    const rig = routeRig(opened)

    const answer = await latestOf(rig)
    const kernel = await rig.service.latestSession({ limit: 50 })
    expect(kernel).not.toBeNull()
    expect(answer.data?.sessionId).toBe(kernel?.sessionId)
    expect(answer.data?.messages.map((row) => row.messageId)).toEqual(
      kernel?.messages.map((row) => row.messageId),
    )
  })

  it('session-basics 验收 17: when the newest root is archived it answers the newest one that is not, with its tail', async () => {
    const opened = openKind('memory', 'latest-skip')
    const { middle, newest } = await seeded(opened)
    const rig = routeRig(opened)
    await metaOf(opened.store).writeSessionMeta(newest.sessionId, { archivedAt: 9000 }, 9000)

    const answer = await latestOf(rig)
    expect(answer.data?.sessionId).toBe(middle.sessionId)
    // Its two messages, not the archived session's.
    expect(answer.data?.messages).toHaveLength(2)
  })

  it('session-basics 验收 17: it keeps going back past every archived root, and answers null when all are archived', async () => {
    const opened = openKind('memory', 'latest-all')
    const { older, middle, newest } = await seeded(opened)
    const rig = routeRig(opened)
    await metaOf(opened.store).writeSessionMeta(newest.sessionId, { archivedAt: 9000 }, 9000)
    await metaOf(opened.store).writeSessionMeta(middle.sessionId, { archivedAt: 9001 }, 9001)
    expect((await latestOf(rig)).data?.sessionId).toBe(older.sessionId)

    await metaOf(opened.store).writeSessionMeta(older.sessionId, { archivedAt: 9002 }, 9002)
    expect(await latestOf(rig)).toEqual({ ok: true, data: null })
  })

  it('session-basics 验收 17: an un-archived session is picked again, and its marks do not matter', async () => {
    const opened = openKind('memory', 'latest-back')
    const { newest, middle } = await seeded(opened)
    const rig = routeRig(opened)
    await metaOf(opened.store).writeSessionMeta(newest.sessionId, { archivedAt: 9000 }, 9000)
    expect((await latestOf(rig)).data?.sessionId).toBe(middle.sessionId)

    await metaOf(opened.store).writeSessionMeta(newest.sessionId, { archivedAt: null }, 9100)
    await metaOf(opened.store).writeSessionMeta(middle.sessionId, { pinnedAt: 9200 }, 9200)
    expect((await latestOf(rig)).data?.sessionId).toBe(newest.sessionId)
  })

  it('session-basics 验收 17: session.list and session.delete do not answer before the gate opens, and do after', async () => {
    const opened = openKind('memory', 'gate')
    const { older } = await seeded(opened)
    const gate = gateOf()
    const rig = routeRig(opened, { gate: gate.promise })

    const listing = rig.ipc.call('session.list', { limit: 10 })
    const deleting = rig.ipc.call('session.delete', { sessionIds: [older.sessionId] })
    expect(await settledSoon(listing)).toBe(false)
    expect(await settledSoon(deleting)).toBe(false)
    // Nothing was touched while they waited.
    expect(await opened.store.head(older.sessionId)).not.toBeNull()

    gate.release()
    const page = (await listing) as Envelope<{ items: unknown[] }>
    expect(page.data.items.length).toBeGreaterThan(0)
    expect(await deleting).toEqual({ ok: true, data: { deleted: [older.sessionId], failed: [] } })
    expect(await opened.store.head(older.sessionId)).toBeNull()
  })
})
