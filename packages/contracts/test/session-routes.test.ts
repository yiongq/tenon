/**
 * session-basics (docs/features/session-basics) 验收 5: the five session routes, `session.list`,
 * `session.rename`, `session.mark`, `session.deletePreview` and `session.delete`.
 *
 * Written from the spec's §合约 alone. The routes are looked up by their channel in `ipcRoutes`
 * rather than by an exported constant, because the spec names the channels and the item schema but
 * not the route constants; the three limits are read off the contracts module by name for the same
 * reason (a missing export then fails the one case that needs it, not the whole file). The literal
 * 200 in every boundary below is the spec's number, not read back from the code under test.
 */
import * as kernel from '@tenon-app/kernel'
import { describe, expect, it } from 'vitest'
import * as contracts from '../src/index.js'
import { ROUTE_CHANNELS, ipcRoutes, isRouteChannel } from '../src/registry.js'

const A = '0f1e2d3c-4b5a-4697-8899-aabbccddeeff'
const B = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const UPPER = '0F1E2D3C-4B5A-4697-8899-AABBCCDDEEFF'

interface AnyRoute {
  readonly channel: string
  readonly request: { safeParse(value: unknown): { success: boolean } }
  readonly response: { safeParse(value: unknown): { success: boolean } }
}

function route(channel: string): AnyRoute {
  const found = (Object.values(ipcRoutes) as readonly AnyRoute[]).find(
    (candidate) => candidate.channel === channel,
  )
  if (found === undefined) throw new Error(`${channel} is not in ipcRoutes`)
  return found
}

const accepts = (channel: string, value: unknown): boolean =>
  route(channel).request.safeParse(value).success
const answers = (channel: string, value: unknown): boolean =>
  route(channel).response.safeParse(value).success

/** `n` distinct canonical ids. */
function idList(n: number): string[] {
  return Array.from(
    { length: n },
    (_, k) => `00000000-0000-4000-8000-${String(k).padStart(12, '0')}`,
  )
}

const CHANNELS = [
  'session.list',
  'session.rename',
  'session.mark',
  'session.deletePreview',
  'session.delete',
] as const

describe('session-basics 验收 5: the five session routes are registered and refuse malformed requests', () => {
  describe('registration', () => {
    for (const channel of CHANNELS) {
      it(`session-basics 验收 5: ${channel} is in ipcRoutes and in the channel list`, () => {
        expect(route(channel).channel).toBe(channel)
        expect(ROUTE_CHANNELS).toContain(channel)
        expect(isRouteChannel(channel)).toBe(true)
      })
    }

    it('session-basics 验收 5: the three limits are 200 and the item schema is exported', () => {
      const exported = contracts as unknown as Record<string, unknown>
      expect(exported['SESSION_TITLE_MAX']).toBe(200)
      expect(exported['SESSION_FIRST_TEXT_MAX']).toBe(200)
      expect(exported['SESSION_BATCH_MAX']).toBe(200)
      expect(exported['sessionListItemSchema']).toBeDefined()
    })

    it('session-basics 验收 5: the kernel and the contract cut the first text at the same length', () => {
      // `FIRST_TEXT_MAX` lives in the kernel's session/service.ts; the spec expects it reachable from
      // the package root, which is the only way a contracts test can see it.
      const exported = contracts as unknown as Record<string, unknown>
      const kernelFirstTextMax = (kernel as unknown as Record<string, unknown>)['FIRST_TEXT_MAX']
      expect(kernelFirstTextMax).toBe(200)
      expect(exported['SESSION_FIRST_TEXT_MAX']).toBe(kernelFirstTextMax)
    })
  })

  describe('session.list', () => {
    it('session-basics 验收 5: session.list takes a limit of 1 to 200 and an optional cursor', () => {
      expect(accepts('session.list', { limit: 1 })).toBe(true)
      expect(accepts('session.list', { limit: 200 })).toBe(true)
      expect(accepts('session.list', { limit: 50, after: { activeAt: 1700, sessionId: A } })).toBe(
        true,
      )
    })

    it('session-basics 验收 5: session.list refuses a limit of 0 or 201, a fraction, and a missing limit', () => {
      expect(accepts('session.list', { limit: 0 })).toBe(false)
      expect(accepts('session.list', { limit: 201 })).toBe(false)
      expect(accepts('session.list', { limit: 1.5 })).toBe(false)
      expect(accepts('session.list', {})).toBe(false)
    })

    it('session-basics 验收 5: session.list refuses an extra field and a cursor with a non-canonical id', () => {
      expect(accepts('session.list', { limit: 10, offset: 5 })).toBe(false)
      expect(accepts('session.list', { limit: 10, after: { activeAt: 1, sessionId: 'abc' } })).toBe(
        false,
      )
      expect(accepts('session.list', { limit: 10, after: { activeAt: 1, sessionId: UPPER } })).toBe(
        false,
      )
    })

    it('session-basics 验收 5: session.list answers items with a title of 1 to 200 or null and a first text of up to 200', () => {
      const item = {
        sessionId: A,
        title: null,
        firstText: null,
        activeAt: 1700,
        pinnedAt: null,
        archived: false,
        unread: false,
      }
      expect(answers('session.list', { items: [item], next: null })).toBe(true)
      expect(
        answers('session.list', {
          items: [{ ...item, title: 'x'.repeat(200), firstText: 'y'.repeat(200), pinnedAt: 5 }],
          next: { activeAt: 1700, sessionId: A },
        }),
      ).toBe(true)
      expect(answers('session.list', { items: [{ ...item, title: '' }], next: null })).toBe(false)
      expect(
        answers('session.list', { items: [{ ...item, title: 'x'.repeat(201) }], next: null }),
      ).toBe(false)
      expect(
        answers('session.list', { items: [{ ...item, firstText: 'y'.repeat(201) }], next: null }),
      ).toBe(false)
    })
  })

  describe('session.list answers count UTF-16 units too', () => {
    const item = {
      sessionId: A,
      title: null,
      firstText: null,
      activeAt: 1700,
      pinnedAt: null,
      archived: false,
      unread: false,
    }

    it('session-basics 验收 5: a list row with a title or a first text of 101 emoji (202 units) is refused, 100 emoji fit', () => {
      for (const field of ['title', 'firstText'] as const) {
        expect(
          answers('session.list', { items: [{ ...item, [field]: '😀'.repeat(100) }], next: null }),
        ).toBe(true)
        expect(
          answers('session.list', { items: [{ ...item, [field]: '😀'.repeat(101) }], next: null }),
        ).toBe(false)
        // The same row inside the answers of rename and mark.
        expect(
          answers('session.rename', { ok: true, item: { ...item, [field]: '😀'.repeat(101) } }),
        ).toBe(false)
        expect(answers('session.mark', { items: [{ ...item, [field]: '😀'.repeat(101) }] })).toBe(
          false,
        )
      }
    })
  })

  describe('session.rename', () => {
    it('session-basics 验收 5: session.rename takes a title of up to 200 UTF-16 units, empty included', () => {
      expect(accepts('session.rename', { sessionId: A, title: 'Weekly report' })).toBe(true)
      expect(accepts('session.rename', { sessionId: A, title: 'x'.repeat(200) })).toBe(true)
      expect(accepts('session.rename', { sessionId: A, title: '' })).toBe(true)
    })

    it('session-basics 验收 5: session.rename refuses a title of 201, a non-canonical id and an extra field', () => {
      expect(accepts('session.rename', { sessionId: A, title: 'x'.repeat(201) })).toBe(false)
      // 100 emoji are 200 UTF-16 units and fit; 101 do not: the length is counted the way `max` does.
      expect(accepts('session.rename', { sessionId: A, title: '😀'.repeat(100) })).toBe(true)
      expect(accepts('session.rename', { sessionId: A, title: '😀'.repeat(101) })).toBe(false)
      expect(accepts('session.rename', { sessionId: 'not-a-uuid', title: 'x' })).toBe(false)
      expect(accepts('session.rename', { sessionId: UPPER, title: 'x' })).toBe(false)
      expect(accepts('session.rename', { sessionId: A, title: 'x', pinned: true })).toBe(false)
      expect(accepts('session.rename', { title: 'x' })).toBe(false)
    })

    it('session-basics 验收 5: session.rename answers ok with the item, or unknown-session', () => {
      const item = {
        sessionId: A,
        title: 'Weekly report',
        firstText: 'hello',
        activeAt: 1,
        pinnedAt: null,
        archived: false,
        unread: false,
      }
      expect(answers('session.rename', { ok: true, item })).toBe(true)
      expect(answers('session.rename', { ok: false, code: 'unknown-session' })).toBe(true)
      expect(answers('session.rename', { ok: false, code: 'something-else' })).toBe(false)
      expect(answers('session.rename', { ok: true })).toBe(false)
    })
  })

  describe('session.mark', () => {
    it('session-basics 验收 5: session.mark takes 1 to 200 ids and at least one of pinned, unread, archived', () => {
      expect(accepts('session.mark', { sessionIds: [A], pinned: true })).toBe(true)
      expect(accepts('session.mark', { sessionIds: [A], unread: false })).toBe(true)
      expect(accepts('session.mark', { sessionIds: [A, B], archived: true, unread: true })).toBe(
        true,
      )
      expect(accepts('session.mark', { sessionIds: idList(200), archived: true })).toBe(true)
    })

    it('session-basics 验收 5: session.mark refuses a request that sets nothing', () => {
      expect(accepts('session.mark', { sessionIds: [A] })).toBe(false)
    })

    it('session-basics 验收 5: session.mark refuses pinned and archived both true, but not pinned with archived false', () => {
      expect(accepts('session.mark', { sessionIds: [A], pinned: true, archived: true })).toBe(false)
      expect(accepts('session.mark', { sessionIds: [A], pinned: true, archived: false })).toBe(true)
      expect(accepts('session.mark', { sessionIds: [A], pinned: false, archived: true })).toBe(true)
    })

    it('session-basics 验收 5: session.mark refuses an empty list, 201 ids, a non-canonical id and an extra field', () => {
      expect(accepts('session.mark', { sessionIds: [], pinned: true })).toBe(false)
      expect(accepts('session.mark', { sessionIds: idList(201), pinned: true })).toBe(false)
      expect(accepts('session.mark', { sessionIds: ['nope'], pinned: true })).toBe(false)
      expect(accepts('session.mark', { sessionIds: [UPPER], pinned: true })).toBe(false)
      expect(accepts('session.mark', { sessionIds: [A], pinned: true, title: 'x' })).toBe(false)
      expect(accepts('session.mark', { pinned: true })).toBe(false)
    })

    it('session-basics 验收 5: session.mark answers the items it changed', () => {
      const item = {
        sessionId: A,
        title: null,
        firstText: null,
        activeAt: 1,
        pinnedAt: 9,
        archived: false,
        unread: true,
      }
      expect(answers('session.mark', { items: [item] })).toBe(true)
      expect(answers('session.mark', { items: [] })).toBe(true)
      expect(answers('session.mark', {})).toBe(false)
    })
  })

  for (const channel of ['session.deletePreview', 'session.delete'] as const) {
    describe(`${channel}`, () => {
      it(`session-basics 验收 5: ${channel} takes 1 to 200 canonical ids`, () => {
        expect(accepts(channel, { sessionIds: [A] })).toBe(true)
        expect(accepts(channel, { sessionIds: idList(200) })).toBe(true)
      })

      it(`session-basics 验收 5: ${channel} refuses an empty list, 201 ids, a bad id and an extra field`, () => {
        expect(accepts(channel, { sessionIds: [] })).toBe(false)
        expect(accepts(channel, { sessionIds: idList(201) })).toBe(false)
        expect(accepts(channel, { sessionIds: ['../x'] })).toBe(false)
        expect(accepts(channel, { sessionIds: [UPPER] })).toBe(false)
        expect(accepts(channel, { sessionIds: [A], force: true })).toBe(false)
        expect(accepts(channel, {})).toBe(false)
      })
    })
  }

  it('session-basics 验收 5: session.deletePreview answers a count and a flag', () => {
    expect(answers('session.deletePreview', { withFolder: 2, running: false })).toBe(true)
    expect(answers('session.deletePreview', { withFolder: -1, running: false })).toBe(false)
    expect(answers('session.deletePreview', { withFolder: 1.5, running: false })).toBe(false)
    expect(answers('session.deletePreview', { withFolder: 0 })).toBe(false)
  })

  it('session-basics 验收 5: session.delete answers the ids it deleted and the ids it could not', () => {
    expect(answers('session.delete', { deleted: [A], failed: [B] })).toBe(true)
    expect(answers('session.delete', { deleted: [], failed: [] })).toBe(true)
    expect(answers('session.delete', { deleted: ['nope'], failed: [] })).toBe(false)
    expect(answers('session.delete', { deleted: [A] })).toBe(false)
  })
})
