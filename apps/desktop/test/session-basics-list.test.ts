/**
 * session-basics (docs/features/session-basics) 验收 1: `SessionService.listRootSessions`,
 * `rootSessionIds` and `childSessionsOf`, over the memory store and the SQLite store.
 *
 * Written from the spec's §kernel alone. Sessions are seeded straight onto the tape with the shapes
 * the kernel itself writes (a sub-agent session opens with `session/start` and a `session/profile_set`
 * carrying `subagentOf`; its parent holds the `session/parent_link`), and every expectation below is
 * a literal: the ids, the activity times and the cut strings are spelled out, none is derived from
 * the answer under test.
 *
 * Times: a session's `activeAt` is its projection's `updatedAt`, which is the `createdAt` of its
 * latest `session/start`, message or model choice. Every seeded fact of a session carries the same
 * time unless a case says otherwise, so the order each case expects is the one the spec fixes
 * (`updatedAt` descending, equal times by session id ascending).
 */
import type { ContentBlock, TapeStore } from '@tenon-app/kernel'
import { TapeReadLimitError } from '@tenon-app/kernel'
import { afterEach, describe, expect, it } from 'vitest'
import {
  STORE_KINDS,
  closeAllStores,
  createSeeder,
  listingOf,
  openKind,
  serviceOver,
} from './support/session-basics.js'
import type { KindStore, Seeded } from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

const id = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`
const ids1001 = Array.from({ length: 1001 }, (_, k) => id(0x10000 + k))

/** Each seeder draws from its own range, so no two roots share a message or incarnation id. */
let nextSeederRange = 0x1000

/** A root whose first message is the user text `text`, everything at time `at`. */
async function rootWithText(
  opened: KindStore,
  at: number,
  text: string | readonly ContentBlock[],
  sessionId?: string,
): Promise<Seeded> {
  nextSeederRange += 0x10
  return createSeeder(opened.store, nextSeederRange).root({
    ...(sessionId === undefined ? {} : { sessionId }),
    at,
    messages: [{ role: 'user', content: text, at }],
  })
}

async function firstTextOf(
  opened: KindStore,
  content: string | readonly ContentBlock[],
): Promise<string | null> {
  const seeded = await rootWithText(opened, 1000, content)
  const page = await listingOf(serviceOver(opened)).listRootSessions({ limit: 10 })
  const row = page.items.find((item) => item.sessionId === seeded.sessionId)
  if (row === undefined) throw new Error('the session was not listed')
  return row.firstText
}

for (const kind of STORE_KINDS) {
  describe(`session-basics 验收 1: listRootSessions lists roots with messages, pages across equal timestamps and cuts firstText on a code point; rootSessionIds and childSessionsOf are bounded (${kind} store)`, () => {
    it(`session-basics 验收 1: lists only roots that have a message, newest activity first (${kind})`, async () => {
      const opened = openKind(kind, 'list-roots')
      const seed = createSeeder(opened.store)
      const oldest = await seed.root({
        at: 1000,
        messages: [{ role: 'user', content: 'alpha', at: 1000 }],
      })
      const newest = await seed.root({
        at: 3000,
        messages: [{ role: 'user', content: 'bravo', at: 3000 }],
      })
      // An 01-era session has no `session/profile_set` at all, and is a root all the same.
      const oldEra = await seed.root({
        at: 2000,
        profile: null,
        messages: [{ role: 'user', content: 'foxtrot', at: 2000 }],
      })
      // A root nobody has written to, newer than all of them: it has nothing to show.
      await seed.root({ at: 4000 })
      // A sub-agent session of `oldest`, the newest of all: it is seen inside its parent.
      await seed.child(oldest, {
        at: 5000,
        linkAt: 900,
        messages: [{ role: 'user', content: 'child words', at: 5000 }],
      })

      const page = await listingOf(serviceOver(opened)).listRootSessions({ limit: 10 })
      expect(page.items).toEqual([
        { sessionId: newest.sessionId, activeAt: 3000, firstText: 'bravo' },
        { sessionId: oldEra.sessionId, activeAt: 2000, firstText: 'foxtrot' },
        { sessionId: oldest.sessionId, activeAt: 1000, firstText: 'alpha' },
      ])
      expect(page.next).toBeNull()
    })

    it(`session-basics 验收 1: sessions with the same activity time come out in ascending session id (${kind})`, async () => {
      const opened = openKind(kind, 'list-ties')
      // Created in the opposite order to the one expected back.
      // oxlint-disable-next-line no-await-in-loop -- one after another
      for (const n of [0xa3, 0xa1, 0xa2]) await rootWithText(opened, 7000, `tied ${n}`, id(n))

      const page = await listingOf(serviceOver(opened)).listRootSessions({ limit: 10 })
      expect(page.items.map((item) => item.sessionId)).toEqual([id(0xa1), id(0xa2), id(0xa3)])
    })

    it(`session-basics 验收 1: limit 2 over five sessions, three at one instant, shows each exactly once (${kind})`, async () => {
      const opened = openKind(kind, 'list-paging')
      await rootWithText(opened, 3000, 'x5', id(0xb5))
      // oxlint-disable-next-line no-await-in-loop -- one after another
      for (const n of [0xb4, 0xb3, 0xb2]) await rootWithText(opened, 4000, `x${n}`, id(n))
      await rootWithText(opened, 5000, 'x1', id(0xb1))
      const service = listingOf(serviceOver(opened))

      const first = await service.listRootSessions({ limit: 2 })
      expect(first.items.map((item) => item.sessionId)).toEqual([id(0xb1), id(0xb2)])
      expect(first.next).toEqual({ activeAt: 4000, sessionId: id(0xb2) })

      const seen: string[] = first.items.map((item) => item.sessionId)
      let cursor = first.next
      let calls = 1
      while (cursor !== null) {
        calls += 1
        expect(calls).toBeLessThan(10)
        // oxlint-disable-next-line no-await-in-loop -- each page starts from the previous cursor
        const page = await service.listRootSessions({ limit: 2, after: cursor })
        expect(page.items.length).toBeLessThanOrEqual(2)
        seen.push(...page.items.map((item) => item.sessionId))
        cursor = page.next
      }
      expect(seen).toEqual([id(0xb1), id(0xb2), id(0xb3), id(0xb4), id(0xb5)])
    })

    it(`session-basics 验收 1: a last page that fills the limit exactly has no next, though unlisted sessions follow it (${kind})`, async () => {
      const opened = openKind(kind, 'list-exact-page')
      const first = await rootWithText(opened, 4000, 'x1', id(0xc1))
      await rootWithText(opened, 3000, 'x2', id(0xc2))
      await rootWithText(opened, 2000, 'x3', id(0xc3))
      const last = await rootWithText(opened, 1000, 'x4', id(0xc4))
      // Older than all four, and neither is a row of the list: a root nobody wrote to, and a sub-agent
      // session of the oldest.
      const seed = createSeeder(opened.store, 0x2000)
      await seed.root({ at: 500, sessionId: id(0xc5) })
      await seed.child(last, {
        at: 400,
        linkAt: 300,
        messages: [{ role: 'user', content: 'child words', at: 400 }],
        sessionId: id(0xc6),
      })
      const service = listingOf(serviceOver(opened))

      const one = await service.listRootSessions({ limit: 2 })
      expect(one.items.map((item) => item.sessionId)).toEqual([id(0xc1), id(0xc2)])
      expect(one.next).toEqual({ activeAt: 3000, sessionId: id(0xc2) })
      const two = await service.listRootSessions({
        limit: 2,
        ...(one.next === null ? {} : { after: one.next }),
      })
      expect(two.items.map((item) => item.sessionId)).toEqual([id(0xc3), id(0xc4)])
      expect(two.next).toBeNull()
      // The same, in one page.
      const all = await service.listRootSessions({ limit: 4 })
      expect(all.items.map((item) => item.sessionId)).toEqual([
        first.sessionId,
        id(0xc2),
        id(0xc3),
        last.sessionId,
      ])
      expect(all.next).toBeNull()
    })

    it(`session-basics 验收 1: a cursor inside a run of equal times skips the rows up to it and not past it (${kind})`, async () => {
      const opened = openKind(kind, 'list-cursor')
      // oxlint-disable-next-line no-await-in-loop -- one after another
      for (const n of [0xc1, 0xc2, 0xc3, 0xc4]) await rootWithText(opened, 4000, `x${n}`, id(n))
      await rootWithText(opened, 3000, 'older', id(0xc5))

      const page = await listingOf(serviceOver(opened)).listRootSessions({
        limit: 10,
        after: { activeAt: 4000, sessionId: id(0xc2) },
      })
      expect(page.items.map((item) => item.sessionId)).toEqual([id(0xc3), id(0xc4), id(0xc5)])
    })

    it(`session-basics 验收 1: more sessions at one instant than a page can still be paged through (${kind})`, async () => {
      const opened = openKind(kind, 'list-one-instant')
      for (const n of [0xd7, 0xd3, 0xd1, 0xd5, 0xd2, 0xd6, 0xd4]) {
        // oxlint-disable-next-line no-await-in-loop -- one session at a time
        await rootWithText(opened, 6000, `x${n}`, id(n))
      }
      const service = listingOf(serviceOver(opened))

      const seen: string[] = []
      let cursor: { activeAt: number; sessionId: string } | null = null
      for (let calls = 0; calls < 10; calls += 1) {
        // oxlint-disable-next-line no-await-in-loop -- each page starts from the previous cursor
        const page: Awaited<ReturnType<typeof service.listRootSessions>> =
          // oxlint-disable-next-line no-await-in-loop -- one after another
          await service.listRootSessions({
            limit: 2,
            ...(cursor === null ? {} : { after: cursor }),
          })
        expect(page.items.length).toBeLessThanOrEqual(2)
        seen.push(...page.items.map((item) => item.sessionId))
        cursor = page.next
        if (cursor === null) break
      }
      expect(cursor).toBeNull()
      expect(seen).toEqual([id(0xd1), id(0xd2), id(0xd3), id(0xd4), id(0xd5), id(0xd6), id(0xd7)])
    })

    it(`session-basics 验收 1: firstText is the first user message's text blocks joined by a newline and cut at 200 (${kind})`, async () => {
      const opened = openKind(kind, 'list-first-text')
      expect(
        await firstTextOf(opened, [
          { type: 'text', text: 'hello' },
          { type: 'text', text: 'world' },
        ]),
      ).toBe('hello\nworld')
      // Only text blocks count.
      expect(
        await firstTextOf(opened, [
          { type: 'image', mediaType: 'image/png', data: 'AAAA' },
          { type: 'text', text: 'after the picture' },
        ]),
      ).toBe('after the picture')
      // 150 + newline + 49 of the 100 that follow: 200 UTF-16 units in all.
      expect(
        await firstTextOf(opened, [
          { type: 'text', text: 'a'.repeat(150) },
          { type: 'text', text: 'b'.repeat(100) },
        ]),
      ).toBe(`${'a'.repeat(150)}\n${'b'.repeat(49)}`)
      expect(await firstTextOf(opened, 'c'.repeat(199))).toBe('c'.repeat(199))
      expect(await firstTextOf(opened, 'c'.repeat(200))).toBe('c'.repeat(200))
      expect(await firstTextOf(opened, 'c'.repeat(201))).toBe('c'.repeat(200))
      expect(await firstTextOf(opened, 'c'.repeat(5000))).toBe('c'.repeat(200))
    })

    it(`session-basics 验收 1: the cut never splits a surrogate pair, backing up one unit to 199 (${kind})`, async () => {
      const opened = openKind(kind, 'list-surrogate')
      // The 200th unit would be the high half of the emoji: the cut gives 199, not a lone surrogate.
      const split = await firstTextOf(opened, `${'a'.repeat(199)}😀tail`)
      expect(split).toBe('a'.repeat(199))
      expect(split?.length).toBe(199)
      // The pair ends exactly on unit 200: kept whole.
      const whole = await firstTextOf(opened, `${'a'.repeat(198)}😀b`)
      expect(whole).toBe(`${'a'.repeat(198)}😀`)
      expect(whole?.length).toBe(200)
      expect(
        /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(
          `${split}${whole}`,
        ),
      ).toBe(false)
    })

    it(`session-basics 验收 1: firstText is null unless the first message is a user message with a text block (${kind})`, async () => {
      const opened = openKind(kind, 'list-first-null')
      const seed = createSeeder(opened.store)
      const assistantFirst = await seed.root({
        at: 2000,
        messages: [
          { role: 'assistant', content: 'I spoke first', at: 2000 },
          { role: 'user', content: 'then the user', at: 2000 },
        ],
      })
      const imageOnly = await seed.root({
        at: 1000,
        messages: [
          {
            role: 'user',
            content: [{ type: 'image', mediaType: 'image/png', data: 'AAAA' }],
            at: 1000,
          },
        ],
      })

      const page = await listingOf(serviceOver(opened)).listRootSessions({ limit: 10 })
      expect(page.items).toEqual([
        { sessionId: assistantFirst.sessionId, activeAt: 2000, firstText: null },
        { sessionId: imageOnly.sessionId, activeAt: 1000, firstText: null },
      ])
    })

    it(`session-basics 验收 1: rootSessionIds answers the roots among the ids, a root with no message included (${kind})`, async () => {
      const opened = openKind(kind, 'root-ids')
      const seed = createSeeder(opened.store)
      const withMessage = await seed.root({
        at: 1000,
        messages: [{ role: 'user', content: 'hi', at: 1000 }],
      })
      const empty = await seed.root({ at: 2000 })
      const oldEra = await seed.root({ at: 3000, profile: null })
      const child = await seed.child(withMessage, { at: 4000, linkAt: 900 })

      const roots = await listingOf(serviceOver(opened)).rootSessionIds([
        withMessage.sessionId,
        child.sessionId,
        id(0xfffff),
        empty.sessionId,
        oldEra.sessionId,
      ])
      expect([...roots].toSorted()).toEqual(
        [withMessage.sessionId, empty.sessionId, oldEra.sessionId].toSorted(),
      )
    })

    it(`session-basics 验收 1: childSessionsOf maps each root to its sub-agent sessions, those from before a clear included (${kind})`, async () => {
      const opened = openKind(kind, 'child-sessions')
      const seed = createSeeder(opened.store)
      const service = serviceOver(opened)
      const first = await seed.root({
        at: 1000,
        messages: [{ role: 'user', content: 'first', at: 1000 }],
      })
      const second = await seed.root({
        at: 1100,
        messages: [{ role: 'user', content: 'second', at: 1100 }],
      })
      const none = await seed.root({ at: 1200 })
      // Started in the incarnation that the clear below ends: its parent_link goes with the old facts.
      const beforeClear = await seed.child(first, { at: 1300, linkAt: 900 })
      const cleared = await service.resetSession(first.sessionId)
      const reborn: Seeded = { ...first, incarnationId: cleared.incarnationId }
      const liveOne = await seed.child(reborn, { at: 1400, linkAt: 1300 })
      const liveTwo = await seed.child(reborn, { at: 1500, linkAt: 1301 })
      const other = await seed.child(second, { at: 1600, linkAt: 950 })

      const both = await listingOf(service).childSessionsOf([first.sessionId, second.sessionId])
      expect([...(both.get(first.sessionId) ?? [])].toSorted()).toEqual(
        [beforeClear.sessionId, liveOne.sessionId, liveTwo.sessionId].toSorted(),
      )
      expect([...(both.get(second.sessionId) ?? [])]).toEqual([other.sessionId])

      // Asked for one root, the answer holds that root's children and no other root's.
      const onlyFirst = await listingOf(service).childSessionsOf([first.sessionId, none.sessionId])
      expect(onlyFirst.has(second.sessionId)).toBe(false)
      expect([...(onlyFirst.get(none.sessionId) ?? [])]).toEqual([])
      expect([...onlyFirst.values()].flat()).not.toContain(other.sessionId)
      expect([...(onlyFirst.get(first.sessionId) ?? [])]).toHaveLength(3)
    })

    it(`session-basics 验收 1: rootSessionIds and childSessionsOf throw TapeReadLimitError for 1001 ids and take 1000 (${kind})`, async () => {
      const opened = openKind(kind, 'list-limits')
      const service = listingOf(serviceOver(opened))
      await expect(service.rootSessionIds(ids1001)).rejects.toThrow(TapeReadLimitError)
      await expect(service.childSessionsOf(ids1001)).rejects.toThrow(TapeReadLimitError)
      expect((await service.rootSessionIds(ids1001.slice(0, 1000))).size).toBe(0)
      expect([...(await service.childSessionsOf(ids1001.slice(0, 1000))).values()].flat()).toEqual(
        [],
      )
    })

    it(`session-basics 验收 1: telling a root from a sub-agent session reads two rows of the session's own source (${kind})`, async () => {
      const opened = openKind(kind, 'list-two-rows')
      const seed = createSeeder(opened.store)
      const parent = await seed.root({
        at: 1000,
        messages: [{ role: 'user', content: 'hello', at: 1000 }],
      })
      const child = await seed.child(parent, { at: 2000, linkAt: 900 })
      await seed.root({
        at: 500,
        profile: null,
        messages: [{ role: 'user', content: 'old', at: 500 }],
      })

      const limits: number[] = []
      const spy: TapeStore = new Proxy(opened.store, {
        get(target, property, receiver) {
          const value: unknown = Reflect.get(target, property, receiver)
          if (typeof value !== 'function') return value
          if (property === 'readBySource') {
            return (q: Parameters<TapeStore['readBySource']>[0]) => {
              if (q.sourceType === 'session' && q.sourceId === q.sessionId) limits.push(q.limit)
              return target.readBySource(q)
            }
          }
          return (...args: unknown[]) => (value as (...a: unknown[]) => unknown).apply(target, args)
        },
      })
      const service = listingOf(serviceOver({ ...opened, store: spy }))

      await service.listRootSessions({ limit: 10 })
      await service.rootSessionIds([parent.sessionId, child.sessionId])
      await service.childSessionsOf([parent.sessionId])
      expect(limits.length).toBeGreaterThanOrEqual(3)
      expect(new Set(limits)).toEqual(new Set([2]))
    })
  })
}
