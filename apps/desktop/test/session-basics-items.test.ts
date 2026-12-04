/**
 * session-basics (docs/features/session-basics) 验收 1 and 13: the row `session.rename` and
 * `session.mark` answer with is the row `session.list` gives for the same session, `activeAt` and
 * `firstText` included. The first implementation review found them apart: a session whose last
 * message is old but whose head moved on (a fact that does not move the session projection, such as a
 * request for approval) was answered with the head's time, and a page of other sessions between the
 * two times hid the real one from the single page the answer looked in.
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
  STORE_KINDS,
  closeAllStores,
  createSeeder,
  openKind,
  pendingApprovalFact,
  routeRig,
} from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

interface Item {
  sessionId: string
  title: string | null
  firstText: string | null
  activeAt: number
  pinnedAt: number | null
  archived: boolean
  unread: boolean
}
interface Envelope<T> {
  ok: boolean
  data: T
}

/** Every row `session.list` gives, page by page. */
async function listed(rig: ReturnType<typeof routeRig>): Promise<Map<string, Item>> {
  const rows = new Map<string, Item>()
  let after: unknown
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- each page starts where the last ended
    const page = (await rig.ipc.call('session.list', {
      limit: 200,
      ...(after === undefined ? {} : { after }),
    })) as Envelope<{ items: Item[]; next: unknown }>
    for (const item of page.data.items) rows.set(item.sessionId, item)
    if (page.data.next === null) return rows
    after = page.data.next
  }
}

async function crowded(label: string) {
  const opened = openKind('memory', label)
  const seed = createSeeder(opened.store)
  const quiet = await seed.root({
    at: 1000,
    messages: [{ role: 'user', content: 'the quiet one, asked long ago', at: 1000 }],
  })
  // Later on, a fact that moves the head and not the session's `updatedAt`.
  await opened.store.append({
    sessionId: quiet.sessionId,
    incarnationId: quiet.incarnationId,
    entries: [pendingApprovalFact(seed.uuid(), 5000)],
  })
  // More sessions than a page, all more recent than the message and older than that fact.
  const crowd = []
  for (let n = 0; n < 230; n += 1) {
    // oxlint-disable-next-line no-await-in-loop -- written in order
    const root = await seed.root({
      at: 2000 + n,
      messages: [{ role: 'user', content: `crowd ${String(n)}`, at: 2000 + n }],
    })
    crowd.push(root)
  }
  return { opened, seed, quiet, crowd, rig: routeRig(opened) }
}

describe('session-basics 验收 13: the row rename and mark answer with is the list row', () => {
  it('session-basics 验收 13: session.rename answers the activeAt and firstText the list shows, though the head is later and a page of sessions lies between', async () => {
    const { quiet, rig } = await crowded('items-rename')
    const row = (await listed(rig)).get(quiet.sessionId)
    expect(row?.activeAt).toBe(1000)

    const answer = (await rig.ipc.call('session.rename', {
      sessionId: quiet.sessionId,
      title: 'Named',
    })) as Envelope<{ ok: boolean; item: Item }>

    expect(answer.data.ok).toBe(true)
    expect(answer.data.item).toEqual({ ...row, title: 'Named' })
  })

  it('session-basics 验收 13: session.mark answers every row as the list shows it, for ids far apart in the list', async () => {
    const { quiet, crowd, rig } = await crowded('items-mark')
    const before = await listed(rig)
    const ids = [quiet.sessionId, crowd[0]!.sessionId, crowd[229]!.sessionId, crowd[100]!.sessionId]

    const answer = (await rig.ipc.call('session.mark', {
      sessionIds: ids,
      unread: true,
    })) as Envelope<{ items: Item[] }>

    expect(answer.data.items.map((item) => item.sessionId)).toEqual(ids)
    for (const item of answer.data.items) {
      expect(item).toEqual({ ...before.get(item.sessionId), unread: true })
    }
  })

  it('session-basics 验收 13: a root with no message is answered too, with no first text', async () => {
    const opened = openKind('memory', 'items-empty')
    const seed = createSeeder(opened.store)
    const empty = await seed.root({ at: 1500 })
    const rig = routeRig(opened)

    const answer = (await rig.ipc.call('session.rename', {
      sessionId: empty.sessionId,
      title: 'Not used yet',
    })) as Envelope<{ ok: boolean; item: Item }>

    expect(answer.data.ok).toBe(true)
    expect(answer.data.item).toMatchObject({
      sessionId: empty.sessionId,
      title: 'Not used yet',
      firstText: null,
      activeAt: 1500,
    })
  })
})

describe('session-basics 验收 13: a head older than the list row still gets the row its first text', () => {
  for (const kind of STORE_KINDS) {
    it(`session-basics 验收 13: rename and mark answer the first text the list shows when the last fact is stamped before the last message (${kind})`, async () => {
      const opened = openKind(kind, 'items-clock-back')
      const seed = createSeeder(opened.store)
      const root = await seed.root({
        at: 2000,
        messages: [{ role: 'user', content: 'hello there', at: 2000 }],
      })
      // The clock went back a millisecond: the fact that follows is stamped 1999, so the head's time
      // is below the time of the list row (2000), which the walk for the row cannot start from.
      await opened.store.append({
        sessionId: root.sessionId,
        incarnationId: root.incarnationId,
        entries: [pendingApprovalFact(seed.uuid(), 1999)],
      })
      const rig = routeRig(opened)
      const row = (await listed(rig)).get(root.sessionId)
      expect(row).toMatchObject({ activeAt: 2000, firstText: 'hello there' })

      const renamed = (await rig.ipc.call('session.rename', {
        sessionId: root.sessionId,
        title: 'Named',
      })) as Envelope<{ ok: boolean; item: Item }>
      const marked = (await rig.ipc.call('session.mark', {
        sessionIds: [root.sessionId],
        unread: true,
      })) as Envelope<{ items: Item[] }>

      // `activeAt` is not compared: with the head below the row, the head's time stands in for it.
      expect(renamed.data.item.firstText).toBe('hello there')
      expect(marked.data.items.map((item) => item.firstText)).toEqual(['hello there'])
    })
  }
})
