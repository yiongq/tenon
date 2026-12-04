/**
 * session-basics (docs/features/session-basics) segment 2, 验收 33: `mergePage` of
 * `lib/session-list.ts`, which folds a re-read first page into the rows the window holds. A re-read
 * is slow and the user keeps working, so an answer can describe a world that is already gone: a
 * session the window deleted since, a name the user changed since. The merge must not undo either.
 *
 * Written from the spec's §渲染端「数据」 alone: 「本窗口删过和正在删的 id 不再并回；某行在这次重读开始之后
 * 有本地改动的，保留本地的标题、置顶、归档、未读，只取页里的 `activeAt` 与 `firstText`；不在这一页的行留着；次序
 * 按 `activeAt`」. Every row and every result below is a literal. The rows are read at time 1000
 * (`startedAt`), so a local change made at 2000 is after the re-read began and one made at 500 before.
 * How a local change is stamped on a row, and how `mergePage` is called, is support/session-basics-
 * ui.ts's reading of the spec.
 */
import { describe, expect, it } from 'vitest'
import { changedLocally, idsOf, mergeInto, row, sid } from './support/session-basics-ui.js'

const STARTED = 1000
const NONE = { startedAt: STARTED, deleting: [], deleted: [] } as const

describe('session-basics 验收 33: mergePage never brings back a deleted or deleting row and keeps newer local edits', () => {
  it('session-basics 验收 33: a re-read sent before a delete and answered after it does not bring the deleted row back', async () => {
    // The window deleted session 2 (it is no longer in `rows`); the page was read while it still existed.
    const rows = [row(1, { activeAt: 300 }), row(3, { activeAt: 100 })]
    const page = [row(1, { activeAt: 300 }), row(2, { activeAt: 200 }), row(3, { activeAt: 100 })]
    const merged = await mergeInto(rows, page, { ...NONE, deleted: [sid(2)] })
    expect(idsOf(merged)).toEqual([sid(1), sid(3)])
  })

  it('session-basics 验收 33: a delete that has not been answered yet also keeps its row out of what a page brings', async () => {
    const rows = [row(1, { activeAt: 300 })]
    const page = [row(1, { activeAt: 300 }), row(2, { activeAt: 200 })]
    const merged = await mergeInto(rows, page, { ...NONE, deleting: [sid(2)] })
    expect(idsOf(merged)).toEqual([sid(1)])
  })

  it('session-basics 验收 33: a row that is deleted and a row that is being deleted are both kept out, and the others of the page come in', async () => {
    const page = [
      row(1, { activeAt: 600 }),
      row(2, { activeAt: 500 }),
      row(3, { activeAt: 400 }),
      row(4, { activeAt: 300 }),
    ]
    const merged = await mergeInto([], page, { ...NONE, deleting: [sid(2)], deleted: [sid(3)] })
    expect(idsOf(merged)).toEqual([sid(1), sid(4)])
  })

  it('session-basics 验收 33: a row renamed here after the re-read began keeps its new name, and takes only the activeAt and firstText of the page', async () => {
    const local = changedLocally(
      row(1, { activeAt: 100, title: '十二月周报', firstText: 'old first text' }),
      2000,
    )
    const page = [row(1, { activeAt: 900, title: '旧名字', firstText: 'new first text' })]
    const merged = await mergeInto([local], page, { ...NONE })
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({
      sessionId: sid(1),
      title: '十二月周报',
      activeAt: 900,
      firstText: 'new first text',
    })
  })

  it('session-basics 验收 33: the pin, the archive and the unread mark changed here after the re-read began are kept as well', async () => {
    // The page still says what the world was before the user's clicks.
    const page = [
      row(1, { activeAt: 500, pinnedAt: null, unread: false, archived: false }),
      row(2, { activeAt: 400, pinnedAt: 90, unread: true, archived: false }),
      row(3, { activeAt: 300, pinnedAt: null, unread: false, archived: true }),
    ]
    const rows = [
      changedLocally(row(1, { activeAt: 500, pinnedAt: 1500 }), 1500),
      changedLocally(row(2, { activeAt: 400, pinnedAt: 90, unread: false }), 1600),
      changedLocally(row(3, { activeAt: 300, archived: false }), 1700),
    ]
    const merged = await mergeInto(rows, page, { ...NONE })
    expect(merged).toHaveLength(3)
    expect(merged[0]).toMatchObject({ sessionId: sid(1), pinnedAt: 1500, unread: false })
    expect(merged[1]).toMatchObject({ sessionId: sid(2), pinnedAt: 90, unread: false })
    expect(merged[2]).toMatchObject({ sessionId: sid(3), archived: false })
  })

  it('session-basics 验收 33: a row changed here before the re-read began is the page’s now: the page was read after the change', async () => {
    const local = changedLocally(row(1, { activeAt: 100, title: '本地的名字', unread: true }), 500)
    const page = [row(1, { activeAt: 800, title: '页里的名字', unread: false })]
    const merged = await mergeInto([local], page, { ...NONE })
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({
      sessionId: sid(1),
      title: '页里的名字',
      unread: false,
      activeAt: 800,
    })
  })

  it('session-basics 验收 33: a row that is not on this page stays, and a row new to the window is added', async () => {
    const rows = [row(1, { activeAt: 300 }), row(2, { activeAt: 100 })]
    // The page is the first page: it has session 1 again and a session 3 that did not exist before.
    const page = [row(3, { activeAt: 900 }), row(1, { activeAt: 300 })]
    const merged = await mergeInto(rows, page, { ...NONE })
    expect(idsOf(merged)).toEqual([sid(3), sid(1), sid(2)])
  })

  it('session-basics 验收 33: the rows come out newest activity first, including a row whose activity the page moved', async () => {
    const rows = [row(1, { activeAt: 300 }), row(2, { activeAt: 200 }), row(3, { activeAt: 100 })]
    // Session 3 got a new message while the window was elsewhere.
    const page = [row(3, { activeAt: 800 }), row(1, { activeAt: 300 })]
    const merged = await mergeInto(rows, page, { ...NONE })
    expect(idsOf(merged)).toEqual([sid(3), sid(1), sid(2)])
    expect(merged.map((one) => one.activeAt)).toEqual([800, 300, 200])
  })

  it('session-basics 验收 33: a locally changed row that the page moved is ordered by the page’s activity', async () => {
    const rows = [
      changedLocally(row(1, { activeAt: 100, title: '改过名' }), 2000),
      row(2, { activeAt: 400 }),
    ]
    const page = [row(1, { activeAt: 900, title: null }), row(2, { activeAt: 400 })]
    const merged = await mergeInto(rows, page, { ...NONE })
    expect(idsOf(merged)).toEqual([sid(1), sid(2)])
    expect(merged[0]).toMatchObject({ title: '改过名', activeAt: 900 })
  })

  it('session-basics 验收 33: it does not change the rows or the page it was given', async () => {
    const rows = [
      changedLocally(row(1, { activeAt: 100, title: '本地' }), 2000),
      row(2, { activeAt: 50 }),
    ]
    const page = [row(1, { activeAt: 900, title: '页里' }), row(3, { activeAt: 70 })]
    const before = JSON.stringify([rows, page])
    await mergeInto(rows, page, { ...NONE, deleted: [sid(3)] })
    expect(JSON.stringify([rows, page])).toBe(before)
  })
})
