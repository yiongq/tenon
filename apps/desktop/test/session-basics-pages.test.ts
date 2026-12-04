/**
 * session-basics (docs/features/session-basics) 验收 1 and 3, past the size of one store page: the
 * kernel reads sessions from the Tape 1000 at a time (`MAX_READ_LIMIT`), and every listing and every
 * scan for sub-agent sessions is a walk over those pages. The first implementation review found the
 * walk never tested beyond its first page (`limit: 2` user pages never cross an internal page).
 *
 * More than 1000 sessions are written through the store (the memory one, then the SQLite one for the
 * listing), one root each, with a run of equal `updatedAt` standing across the 1000th row.
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
  STORE_KINDS,
  closeAllStores,
  createSeeder,
  listingOf,
  openKind,
  serviceOver,
} from './support/session-basics.js'
import type { Seeded, StoreKind } from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

/** Roots written in this order: the 997th to the 1004th newest share one `updatedAt`. */
const ROOTS = 1010
const TIE_FROM = 996
const TIE_TO = 1003
const TIED_AT = 500_000 - TIE_FROM

const timeOf = (index: number): number =>
  index >= TIE_FROM && index <= TIE_TO ? TIED_AT : 500_000 - index

async function manyRoots(kind: StoreKind, label: string) {
  const opened = openKind(kind, label)
  const seed = createSeeder(opened.store)
  const roots: Seeded[] = []
  for (let index = 0; index < ROOTS; index += 1) {
    // oxlint-disable-next-line no-await-in-loop -- written in order, so ids rise with the index
    const root = await seed.root({
      at: timeOf(index),
      messages: [{ role: 'user', content: `root ${String(index)}`, at: timeOf(index) }],
    })
    roots.push(root)
  }
  // List order: `updatedAt` descending, then the session id ascending.
  const expected = roots
    .map((root, index) => ({ id: root.sessionId, at: timeOf(index) }))
    .toSorted((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1))
    .map((row) => row.id)
  return { opened, seed, roots, expected }
}

for (const kind of STORE_KINDS) {
  describe(`session-basics 验收 1: listing more than 1000 sessions (${kind} store)`, () => {
    it(`session-basics 验收 1: every root is listed once, in list order, whatever the page size, with equal times across the 1000th row (${kind})`, async () => {
      const { opened, expected } = await manyRoots(kind, `pages-list-${kind}`)
      const listing = listingOf(serviceOver(opened))

      for (const limit of [7, 200, 998, 1000]) {
        const seen: string[] = []
        let after: { activeAt: number; sessionId: string } | undefined
        for (;;) {
          // oxlint-disable-next-line no-await-in-loop -- each page starts where the last ended
          const page = await listing.listRootSessions({ limit, ...(after ? { after } : {}) })
          seen.push(...page.items.map((row) => row.sessionId))
          if (page.next === null) break
          after = page.next
        }
        expect(seen, `limit ${String(limit)}`).toEqual(expected)
      }
    }, 120_000)
  })
}

describe('session-basics 验收 3: finding sub-agent sessions past the first 1000 sessions (memory store)', () => {
  it('session-basics 验收 3: childSessionsOf and a delete without a list find a child of a root older than 1000 newer sessions', async () => {
    const opened = openKind('memory', 'pages-children')
    const seed = createSeeder(opened.store)
    const service = serviceOver(opened)
    const listing = listingOf(service)
    // The oldest root, cleared once: its child was started before the clear, so no `parent_link` of
    // the current incarnation names it and only a scan of every session can find it.
    const first = await seed.root({
      at: 10,
      messages: [{ role: 'user', content: 'the oldest', at: 10 }],
    })
    const stale = await seed.child(first, {
      at: 11,
      linkAt: 9,
      messages: [{ role: 'user', content: 'stale task', at: 11 }],
    })
    const cleared = await service.resetSession(first.sessionId)
    const oldest: Seeded = { ...first, incarnationId: cleared.incarnationId }
    // More than a page of sessions that are all newer, each with a child of its own.
    const newer: Seeded[] = []
    for (let index = 0; index < 520; index += 1) {
      // oxlint-disable-next-line no-await-in-loop -- written in order
      const root = await seed.root({
        at: 1000 + index,
        messages: [{ role: 'user', content: `newer ${String(index)}`, at: 1000 + index }],
      })
      newer.push(root)
      // oxlint-disable-next-line no-await-in-loop -- written in order
      await seed.child(root, {
        at: 1000 + index,
        linkAt: 999,
        messages: [{ role: 'user', content: 'a task', at: 1000 + index }],
      })
    }

    const found = await listing.childSessionsOf([oldest.sessionId, newer[0]!.sessionId])
    expect(found.get(oldest.sessionId)).toEqual([stale.sessionId])
    expect(found.get(newer[0]!.sessionId)).toHaveLength(1)

    await listing.deleteSession(oldest.sessionId)
    expect(await opened.store.head(stale.sessionId)).toBeNull()
    expect(await opened.store.head(oldest.sessionId)).toBeNull()
    // Nothing of the newer families went with it.
    expect(await opened.store.head(newer[0]!.sessionId)).not.toBeNull()
    expect(await opened.store.head(newer.at(-1)!.sessionId)).not.toBeNull()
  }, 120_000)
})
