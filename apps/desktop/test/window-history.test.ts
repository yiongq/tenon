import { expect, it } from 'vitest'
import { SessionListStore } from '../src/renderer/src/runtime/session-list'
import { FIXTURE } from './support/session-list-fixture'
import {
  EMPTY_HISTORY,
  arrive,
  establish,
  historyTarget,
  visit,
} from '../src/renderer/src/lib/window-history'
import type { WindowHistory, WindowPage } from '../src/renderer/src/lib/window-history'

const a = { sessionId: 'a' }
const b = { sessionId: 'b' }
const c = { sessionId: 'c' }
const d = { sessionId: 'd' }
const noneDeleted = () => false

function visited(...pages: WindowPage[]): WindowHistory {
  return pages.reduce(visit, EMPTY_HISTORY)
}

it('window-history 验收 2 · first send is a visit, and opening or searching the same page adds no stop', () => {
  const history = visited('new', a, { ...a }, b, 'all', 'all')
  expect(history.entries).toEqual(['new', a, b, 'all'])
  expect(history.position).toBe(3)
  const backToB = historyTarget(history, -1, noneDeleted)
  expect(backToB).toEqual({ position: 2, page: b })
  expect(historyTarget({ ...history, position: 2 }, -1, noneDeleted)?.page).toEqual(a)
  expect(historyTarget({ ...history, position: 1 }, -1, noneDeleted)?.page).toBe('new')
})

it('复现 · window-history 验收 2、5 · a first message received under the list keeps the same back stop', () => {
  const blank = visited('new')
  const sentBeforeList = visit(establish(blank, a.sessionId), 'all')
  const sentUnderList = establish(visit(blank, 'all'), a.sessionId)
  expect(historyTarget(sentUnderList, -1, noneDeleted)).toEqual({ position: 1, page: a })
  expect(sentUnderList).toEqual(sentBeforeList)
})

it('复现 · window-history 验收 2、3 · a first message under the list preserves its existing forward branch', () => {
  const stops = visited('new', 'all', b)
  const listOverBlank = arrive(arrive(stops, 0), 1)
  const established = establish(listOverBlank, a.sessionId)
  expect(historyTarget(established, -1, noneDeleted)?.page).toEqual(a)
  expect(historyTarget(established, 1, noneDeleted)?.page).toEqual(b)
  expect(established.entries).toEqual(['new', a, 'all', b])
})

it('window-history 验收 3 · walking preserves the forward branch until a distinct visit replaces it', () => {
  const atB = { ...visited(a, b, c), position: 1 }
  expect(historyTarget(atB, 1, noneDeleted)?.page).toEqual(c)
  expect(visit(atB, { ...b })).toBe(atB)
  const atD = visit(atB, d)
  expect(atD.entries).toEqual([a, b, d])
  expect(historyTarget(atD, 1, noneDeleted)).toBeNull()
  expect(historyTarget(atD, -1, noneDeleted)?.page).toEqual(b)
  expect(historyTarget({ ...atD, position: 0 }, -1, noneDeleted)).toBeNull()
})

it('window-history 验收 4 · skips confirmed deletions in both directions, including after a read has started', () => {
  const history = visited(a, b, c, d)
  const deleted = new Set<string>()
  const wasDeleted = (id: string) => deleted.has(id)
  expect(historyTarget(history, -1, wasDeleted)).toEqual({ position: 2, page: c })
  deleted.add('c')
  deleted.add('b')
  expect(historyTarget(history, -1, wasDeleted)).toEqual({ position: 0, page: a })
  expect(historyTarget({ ...history, position: 0 }, 1, wasDeleted)?.page).toEqual(d)
  deleted.add('a')
  expect(historyTarget(history, -1, wasDeleted)).toBeNull()
})

it('window-history 验收 9 · new chat after a back request branches from the displayed page', () => {
  const history = visited(a, b, c)
  const pending = historyTarget(history, -1, noneDeleted)
  const newlyVisible = visit(history, 'new')
  expect(pending?.page).toEqual(b)
  expect(newlyVisible.position).toBe(3)
  expect(historyTarget(newlyVisible, -1, noneDeleted)?.page).toEqual(c)
})

it('window-history 验收 4 · absent, pending and failed deletes never mark visited targets as deleted', async () => {
  const visitedId = FIXTURE.CUR.id
  const deletion = Promise.withResolvers<unknown>()
  const list = new SessionListStore({
    async invoke(channel) {
      if (channel === 'session.delete') return deletion.promise
      return { ok: false, error: { code: 'test', message: 'list read failed' } }
    },
  })
  const history = visited({ sessionId: visitedId }, b)
  const target = () => historyTarget(history, -1, list.wasDeleted)?.page
  expect(target()).toEqual({ sessionId: visitedId })
  await list.start()
  expect(list.getSnapshot().status).toBe('failed')
  const pending = list.remove([visitedId])
  expect(target()).toEqual({ sessionId: visitedId })
  deletion.resolve({ ok: true, data: { deleted: [], failed: [visitedId] } })
  await pending
  expect(target()).toEqual({ sessionId: visitedId })
})
