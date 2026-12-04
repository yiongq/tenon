/**
 * session-basics (docs/features/session-basics) 验收 3, the scan count: one `session.delete` request
 * walks every session once to find the sub-agent sessions of the whole batch, and no root's own delete
 * walks them again. Counted where it cannot be missed: at the store port, as `listSessions` calls,
 * which is what the walk is made of whoever starts it (the service's own `deleteSession` included).
 * The first implementation review found the count on the `SessionService` object blind to that.
 */
import type { TapeStore } from '@tenon-app/kernel'
import { afterEach, describe, expect, it } from 'vitest'
import { closeAllStores, createSeeder, openKind, routeRig } from './support/session-basics.js'
import { removeTempProfiles } from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

/** The store with every `listSessions` call counted. */
function countingScans(): { wrap(inner: TapeStore): TapeStore; scans(): number } {
  let scans = 0
  return {
    scans: () => scans,
    wrap: (inner) =>
      new Proxy(inner, {
        get(target, property, receiver) {
          const value: unknown = Reflect.get(target, property, receiver)
          if (typeof value !== 'function') return value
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

describe('session-basics 验收 3: a delete request scans for sub-agent sessions once, at the store', () => {
  for (const roots of [1, 3, 5]) {
    it(`session-basics 验收 3: ${String(roots)} root(s) in one request make one walk over the sessions, not one per root`, async () => {
      const opened = openKind('sqlite', `scan-${String(roots)}`)
      const seed = createSeeder(opened.store)
      const doomed = []
      for (let n = 0; n < roots; n += 1) {
        // oxlint-disable-next-line no-await-in-loop -- written in order
        const root = await seed.root({
          at: 1000 + n * 10,
          messages: [{ role: 'user', content: `root ${String(n)}`, at: 1000 + n * 10 }],
        })
        // oxlint-disable-next-line no-await-in-loop -- written in order
        const child = await seed.child(root, {
          at: 1005 + n * 10,
          linkAt: 1001 + n * 10,
          messages: [{ role: 'user', content: 'a task', at: 1005 + n * 10 }],
        })
        doomed.push({ root, child })
      }
      const counter = countingScans()
      const rig = routeRig(opened, { wrapStore: counter.wrap })
      const before = counter.scans()

      const answer = await rig.ipc.call('session.delete', {
        sessionIds: doomed.map((family) => family.root.sessionId),
      })

      expect(answer).toEqual({
        ok: true,
        data: { deleted: doomed.map((family) => family.root.sessionId), failed: [] },
      })
      // Under 1000 sessions a walk is one page.
      expect(counter.scans() - before).toBe(1)
      for (const family of doomed) {
        // oxlint-disable-next-line no-await-in-loop -- one after another
        expect(await opened.store.head(family.child.sessionId)).toBeNull()
      }
    })
  }
})
