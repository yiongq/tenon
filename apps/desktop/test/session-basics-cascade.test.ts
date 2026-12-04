/**
 * session-basics (docs/features/session-basics) 验收 3, the kernel half: `SessionService.deleteSession`
 * becomes a cascade over the root and the sub-agent sessions that point at it, over the memory store
 * and the SQLite store. The main-process half (the route, the queue, the folders, the sends it
 * refuses) is `session-basics-delete.test.ts`.
 *
 * The family every case deletes from is: a root that was cleared once (so one sub-agent session was
 * started in an incarnation whose `session/parent_link` is gone), two sub-agent sessions started
 * after the clear, and a second root with a child of its own that must never be touched.
 */
import type { TapeStore } from '@tenon-app/kernel'
import { afterEach, describe, expect, it } from 'vitest'
import {
  STORE_KINDS,
  closeAllStores,
  createSeeder,
  listingOf,
  messageFact,
  metaOf,
  openKind,
  serviceOver,
} from './support/session-basics.js'
import type { Seeded } from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

async function family(
  kind: (typeof STORE_KINDS)[number],
  wrap?: (inner: TapeStore) => TapeStore,
  withMeta = false,
) {
  const opened = openKind(kind, 'cascade')
  const store = wrap === undefined ? opened.store : wrap(opened.store)
  const seed = createSeeder(opened.store)
  const service = serviceOver({ ...opened, store })
  const first = await seed.root({
    at: 1000,
    messages: [{ role: 'user', content: 'before the clear', at: 1000 }],
  })
  const stale = await seed.child(first, {
    at: 1100,
    linkAt: 900,
    messages: [{ role: 'user', content: 'stale child task', at: 1100 }],
  })
  const cleared = await service.resetSession(first.sessionId)
  const root: Seeded = { ...first, incarnationId: cleared.incarnationId }
  await opened.store.append({
    sessionId: root.sessionId,
    incarnationId: root.incarnationId,
    entries: [messageFact('user', seed.uuid(), 0, 'after the clear', 1200)],
  })
  const one = await seed.child(root, {
    at: 1300,
    linkAt: 1250,
    messages: [{ role: 'user', content: 'first child task', at: 1300 }],
  })
  const two = await seed.child(root, {
    at: 1400,
    linkAt: 1251,
    messages: [{ role: 'user', content: 'second child task', at: 1400 }],
  })
  const other = await seed.root({
    at: 1500,
    messages: [{ role: 'user', content: 'someone else', at: 1500 }],
  })
  const otherChild = await seed.child(other, {
    at: 1600,
    linkAt: 1450,
    messages: [{ role: 'user', content: 'their child task', at: 1600 }],
  })
  if (withMeta) {
    await metaOf(opened.store).writeSessionMeta(
      root.sessionId,
      { title: 'doomed', pinnedAt: 1 },
      2000,
    )
    await metaOf(opened.store).writeSessionMeta(other.sessionId, { title: 'kept' }, 2000)
  }
  return { opened, root, stale, one, two, other, otherChild, service }
}

async function alive(store: TapeStore, session: Seeded): Promise<boolean> {
  return (await store.head(session.sessionId)) !== null
}

/** The store, each `deleteSession` and `listSessions` it received recorded; `failAt` throws once. */
function recording(options: { failAt?: (n: number, sessionId: string) => boolean } = {}): {
  wrap(inner: TapeStore): TapeStore
  deletes: string[]
  scans(): number
} {
  const deletes: string[] = []
  let scans = 0
  return {
    deletes,
    scans: () => scans,
    wrap: (inner) =>
      new Proxy(inner, {
        get(target, property, receiver) {
          const value: unknown = Reflect.get(target, property, receiver)
          if (typeof value !== 'function') return value
          if (property === 'deleteSession') {
            return (sessionId: string) => {
              deletes.push(sessionId)
              if (options.failAt?.(deletes.length, sessionId) === true) {
                return Promise.reject(new Error('disk full'))
              }
              return target.deleteSession(sessionId)
            }
          }
          if (property === 'listSessions') {
            return (q: Parameters<TapeStore['listSessions']>[0]) => {
              scans += 1
              return target.listSessions(q)
            }
          }
          return (...args: unknown[]) => (value as (...a: unknown[]) => unknown).apply(target, args)
        },
      }),
  }
}

for (const kind of STORE_KINDS) {
  describe(`session-basics 验收 3: deleteSession cascades over the root and its sub-agent sessions (${kind} store)`, () => {
    it(`session-basics 验收 3: with no list given it finds every sub-agent session itself, a pre-clear one included, and touches nobody else (${kind})`, async () => {
      const f = await family(kind, undefined, true)
      await listingOf(f.service).deleteSession(f.root.sessionId)

      for (const gone of [f.root, f.stale, f.one, f.two]) {
        // oxlint-disable-next-line no-await-in-loop -- one after another
        expect(await alive(f.opened.store, gone)).toBe(false)
        // oxlint-disable-next-line no-await-in-loop -- one after another
        expect(await f.opened.store.listMessages({ sessionId: gone.sessionId, limit: 10 })).toEqual(
          [],
        )
      }
      for (const kept of [f.other, f.otherChild]) {
        // oxlint-disable-next-line no-await-in-loop -- one after another
        expect(await alive(f.opened.store, kept)).toBe(true)
        expect(
          // oxlint-disable-next-line no-await-in-loop -- one after another
          await f.opened.store.listMessages({ sessionId: kept.sessionId, limit: 10 }),
        ).toHaveLength(1)
      }
      expect([
        ...(
          await metaOf(f.opened.store).readSessionMeta([f.root.sessionId, f.other.sessionId])
        ).keys(),
      ]).toEqual([f.other.sessionId])
    })

    it(`session-basics 验收 3: a list that is given is used as it is, and the scan is not run (${kind})`, async () => {
      const spy = recording()
      const f = await family(kind, spy.wrap)
      const before = spy.scans()
      await listingOf(f.service).deleteSession(f.root.sessionId, [f.stale.sessionId])

      expect(spy.scans()).toBe(before)
      // The given one, and the two the root's own incarnation names, and the root.
      for (const gone of [f.root, f.stale, f.one, f.two]) {
        // oxlint-disable-next-line no-await-in-loop -- one after another
        expect(await alive(f.opened.store, gone)).toBe(false)
      }
      expect(await alive(f.opened.store, f.other)).toBe(true)
      expect(await alive(f.opened.store, f.otherChild)).toBe(true)
    })

    it(`session-basics 验收 3: an empty list counts as given: no scan, so a pre-clear child is left, and the linked ones go (${kind})`, async () => {
      const spy = recording()
      const f = await family(kind, spy.wrap)
      const before = spy.scans()
      await listingOf(f.service).deleteSession(f.root.sessionId, [])

      expect(spy.scans()).toBe(before)
      expect(await alive(f.opened.store, f.root)).toBe(false)
      expect(await alive(f.opened.store, f.one)).toBe(false)
      expect(await alive(f.opened.store, f.two)).toBe(false)
      expect(await alive(f.opened.store, f.stale)).toBe(true)
    })

    it(`session-basics 验收 3: with no list the service scans for children, and every session is deleted once, the root last (${kind})`, async () => {
      const spy = recording()
      const f = await family(kind, spy.wrap)
      const before = spy.scans()
      spy.deletes.length = 0
      await listingOf(f.service).deleteSession(f.root.sessionId)

      expect(spy.scans()).toBeGreaterThan(before)
      expect([...spy.deletes].toSorted()).toEqual(
        [f.root.sessionId, f.stale.sessionId, f.one.sessionId, f.two.sessionId].toSorted(),
      )
      expect(spy.deletes.at(-1)).toBe(f.root.sessionId)
    })

    it(`session-basics 验收 3: when the root's own step fails the root is still listed, the children read empty, and a second delete finishes (${kind})`, async () => {
      let armed = false
      let rootId = ''
      const spy = recording({
        failAt: (_n, sessionId) => {
          if (!armed || sessionId !== rootId) return false
          armed = false
          return true
        },
      })
      const f = await family(kind, spy.wrap, true)
      rootId = f.root.sessionId
      const listing = listingOf(f.service)
      armed = true
      await expect(listing.deleteSession(f.root.sessionId)).rejects.toThrow('disk full')

      expect(await alive(f.opened.store, f.root)).toBe(true)
      expect(
        (await listing.listRootSessions({ limit: 10 })).items.map((row) => row.sessionId),
      ).toContain(f.root.sessionId)
      expect(
        await f.opened.store.listMessages({ sessionId: f.root.sessionId, limit: 10 }),
      ).toHaveLength(1)
      for (const child of [f.stale, f.one, f.two]) {
        expect(
          // oxlint-disable-next-line no-await-in-loop -- one after another
          await f.opened.store.listMessages({ sessionId: child.sessionId, limit: 10 }),
        ).toEqual([])
        // oxlint-disable-next-line no-await-in-loop -- one after another
        expect(await alive(f.opened.store, child)).toBe(false)
      }

      await listing.deleteSession(f.root.sessionId)
      expect(await alive(f.opened.store, f.root)).toBe(false)
      expect(await alive(f.opened.store, f.other)).toBe(true)
      expect([
        ...(await metaOf(f.opened.store).readSessionMeta([f.root.sessionId])).keys(),
      ]).toEqual([])
    })

    it(`session-basics 验收 3: when a child's step fails the root and the rest stay, and a second delete finishes them (${kind})`, async () => {
      // Three children are deleted before the root, so the second call is always a child's.
      const spy = recording({ failAt: (n) => n === 2 })
      const f = await family(kind, spy.wrap)
      const listing = listingOf(f.service)
      await expect(listing.deleteSession(f.root.sessionId)).rejects.toThrow('disk full')

      expect(await alive(f.opened.store, f.root)).toBe(true)
      const flags = await Promise.all(
        [f.stale, f.one, f.two].map((child) => alive(f.opened.store, child)),
      )
      expect(flags.filter(Boolean)).toHaveLength(2)

      await listing.deleteSession(f.root.sessionId)
      for (const gone of [f.root, f.stale, f.one, f.two]) {
        // oxlint-disable-next-line no-await-in-loop -- one after another
        expect(await alive(f.opened.store, gone)).toBe(false)
      }
    })

    it(`session-basics 验收 3: clearing the root, unlike deleting it, still leaves its sub-agent sessions where they are (${kind})`, async () => {
      const f = await family(kind)
      await f.service.resetSession(f.root.sessionId)
      expect(await alive(f.opened.store, f.stale)).toBe(true)
      expect(await alive(f.opened.store, f.one)).toBe(true)
      expect(await alive(f.opened.store, f.two)).toBe(true)
    })
  })
}
