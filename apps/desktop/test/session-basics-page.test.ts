/**
 * session-basics (docs/features/session-basics) segment 3, the rows of the all-sessions page: which
 * rows a tab holds (验收 20), what stands there when it has none (验收 22) and the search over the
 * titles (验收 23). The page itself, its tabs, its search box and its text on screen are checked by
 * e2e/session-basics-page.spec.ts; this file holds what is decided by plain functions.
 *
 * Written from §全部会话页 and decisions.md alone. Every row, id and result is a literal. The functions
 * are new (`tabRows`, `matchTitle` named by §渲染端; `pageView` is this segment's way of asking
 *「空状态」 and 「选择」 together) and their shapes are support/session-basics-page.ts's reading of the
 * spec: the cases are red until `lib/session-list.ts` has them.
 *
 * Rules the cases hold the code to:
 *   - 「进行中」 is every row not archived, in the order of activity; a pinned row is among them, not
 *     grouped (the sidebar has the pinned group; the page is for finding).
 *   - the search compares the title the row SHOWS, not the first text, any case, anywhere in it.
 *   - a tab with no row says its own sentence whatever the search word, and then has no 「选择」; a tab
 *     with rows and no match says there is no match, and keeps 「选择」.
 *   - the search is a filter over the rows the window has read: it asks main for nothing.
 */
import { describe, expect, it } from 'vitest'
import { EN, matchesTitle, tabRowsOf, viewOf } from './support/session-basics-page.js'
import {
  createListView,
  fakeListBridge,
  idsOf,
  row,
  settle,
  sid,
} from './support/session-basics-ui.js'

describe('session-basics 验收 20: a tab of the all-sessions page holds its own rows, newest first', () => {
  it('session-basics 验收 20: 「进行中」 holds every row that is not archived, pinned ones among them and not grouped', async () => {
    const rows = [
      row(1, { activeAt: 100 }),
      row(2, { activeAt: 500, pinnedAt: 40 }),
      row(3, { activeAt: 300 }),
      row(4, { activeAt: 900, archived: true }),
      row(5, { activeAt: 700, pinnedAt: 10 }),
    ]
    const shown = await tabRowsOf(rows, 'active')
    // Newest activity first; the pinned rows (2, 5) sit where their activity puts them, not on top.
    expect(idsOf(shown)).toEqual([sid(5), sid(2), sid(3), sid(1)])
  })

  it('session-basics 验收 20: 「已归档」 holds the archived rows only, newest first', async () => {
    const rows = [
      row(1, { activeAt: 100, archived: true }),
      row(2, { activeAt: 500 }),
      row(3, { activeAt: 300, archived: true }),
      row(4, { activeAt: 900, archived: true }),
    ]
    expect(idsOf(await tabRowsOf(rows, 'archived'))).toEqual([sid(4), sid(3), sid(1)])
  })

  it('session-basics 验收 20: rows with the same activity time are in the order of their ids', async () => {
    const rows = [
      row(3, { activeAt: 500 }),
      row(1, { activeAt: 500 }),
      row(2, { activeAt: 500 }),
      row(4, { activeAt: 600 }),
    ]
    expect(idsOf(await tabRowsOf(rows, 'active'))).toEqual([sid(4), sid(1), sid(2), sid(3)])
  })

  it('session-basics 验收 20: the rows handed in are not reordered or changed, and a tab with none is an empty list', async () => {
    const rows = Object.freeze([row(2, { activeAt: 100 }), row(1, { activeAt: 200 })])
    const before = JSON.stringify(rows)
    expect(idsOf(await tabRowsOf(rows, 'active'))).toEqual([sid(1), sid(2)])
    expect(JSON.stringify(rows)).toBe(before)
    expect(await tabRowsOf(rows, 'archived')).toEqual([])
    expect(await tabRowsOf([], 'active')).toEqual([])
  })
})

describe('session-basics 验收 22: empty tabs say so and hide Select', () => {
  const live = row(1, { activeAt: 100 })
  const archived = row(2, { activeAt: 200, archived: true })

  it('session-basics 验收 22: with no row at all both tabs are empty and neither offers 「选择」', async () => {
    for (const tab of ['active', 'archived'] as const) {
      // oxlint-disable-next-line no-await-in-loop -- two tabs, one after another
      expect(await viewOf([], tab, '')).toEqual({ ids: [], empty: 'tab', canSelect: false })
    }
  })

  it('session-basics 验收 22: each tab is empty by its own rows: only archived rows leave 「进行中」 empty, only live rows leave 「已归档」 empty', async () => {
    expect(await viewOf([archived], 'active', '')).toEqual({
      ids: [],
      empty: 'tab',
      canSelect: false,
    })
    expect(await viewOf([archived], 'archived', '')).toEqual({
      ids: [sid(2)],
      empty: null,
      canSelect: true,
    })
    expect(await viewOf([live], 'archived', '')).toEqual({
      ids: [],
      empty: 'tab',
      canSelect: false,
    })
    expect(await viewOf([live], 'active', '')).toEqual({
      ids: [sid(1)],
      empty: null,
      canSelect: true,
    })
  })

  it('session-basics 验收 22: a search word does not make a tab empty: with rows and no match it is 「没有匹配」 and 「选择」 stays', async () => {
    const rows = [row(1, { activeAt: 100, title: '十二月周报' })]
    expect(await viewOf(rows, 'active', '不存在')).toEqual({
      ids: [],
      empty: 'search',
      canSelect: true,
    })
  })

  it('session-basics 验收 22: a tab with no row is empty whatever is typed, and has no 「选择」 for it', async () => {
    expect(await viewOf([archived], 'active', '周报')).toEqual({
      ids: [],
      empty: 'tab',
      canSelect: false,
    })
    expect(await viewOf([], 'archived', 'x')).toEqual({ ids: [], empty: 'tab', canSelect: false })
  })

  it('session-basics 验收 22: when the search finds rows nothing is said to be empty', async () => {
    const rows = [
      row(1, { activeAt: 100, title: '十二月周报' }),
      row(2, { activeAt: 200, title: '发布清单' }),
    ]
    expect(await viewOf(rows, 'active', '周报')).toEqual({
      ids: [sid(1)],
      empty: null,
      canSelect: true,
    })
  })
})

describe('session-basics 验收 23: matchTitle ignores case and covers default titles', () => {
  it('session-basics 验收 23: the match ignores case, in either direction', async () => {
    const weekly = { title: 'Weekly Report', firstText: 'draft the report' }
    expect(await matchesTitle(weekly, 'weekly', EN)).toBe(true)
    expect(await matchesTitle(weekly, 'WEEKLY', EN)).toBe(true)
    expect(await matchesTitle(weekly, 'wEeKlY rEpOrT', EN)).toBe(true)
    expect(await matchesTitle({ title: 'weekly report', firstText: null }, 'Weekly', EN)).toBe(true)
  })

  it('session-basics 验收 23: the query is found anywhere in the title, not only at its start', async () => {
    const one = { title: '十二月周报', firstText: null }
    expect(await matchesTitle(one, '月周')).toBe(true)
    expect(await matchesTitle(one, '周报')).toBe(true)
    expect(await matchesTitle(one, '十二月周报')).toBe(true)
    expect(await matchesTitle(one, '周报草稿')).toBe(false)
    expect(await matchesTitle(one, '年度')).toBe(false)
  })

  it('session-basics 验收 23: a row the user has not renamed is searched by its default title: the first sentence of its first text', async () => {
    const one = { title: null, firstText: 'Fix the Login bug. Then add a regression test.' }
    expect(await matchesTitle(one, 'login', EN)).toBe(true)
    expect(await matchesTitle(one, 'FIX THE', EN)).toBe(true)
    const chinese = { title: null, firstText: '整理十二月周报的提纲。先列三个要点。' }
    expect(await matchesTitle(chinese, '周报')).toBe(true)
  })

  it('session-basics 验收 23: only the shown title is searched: the rest of the first text is not, nor is the old default title of a renamed row', async () => {
    const unnamed = { title: null, firstText: 'Fix the Login bug. Then add a regression test.' }
    // The second sentence is not the title.
    expect(await matchesTitle(unnamed, 'regression', EN)).toBe(false)
    const renamed = { title: '十二月周报', firstText: '帮我看看这个文件夹。然后列出内容。' }
    expect(await matchesTitle(renamed, '周报')).toBe(true)
    expect(await matchesTitle(renamed, '文件夹')).toBe(false)
    expect(await matchesTitle(renamed, '内容')).toBe(false)
  })

  it('session-basics 验收 23: a row with neither name nor text is shown as 「未命名对话」 and is found by that', async () => {
    const blank = { title: null, firstText: null }
    expect(await matchesTitle(blank, '命名')).toBe(true)
    expect(await matchesTitle(blank, '周报')).toBe(false)
    expect(await matchesTitle(blank, 'untitled', EN)).toBe(true)
  })

  it('session-basics 验收 23: an empty query matches every row', async () => {
    expect(await matchesTitle({ title: '十二月周报', firstText: null }, '')).toBe(true)
    expect(await matchesTitle({ title: null, firstText: null }, '')).toBe(true)
  })
})

describe('session-basics 验收 23: the search filters the current tab by title', () => {
  const rows = [
    row(1, { activeAt: 600, title: '十二月周报' }),
    row(2, { activeAt: 500, title: null, firstText: '写周报的提纲。再补充细节。' }),
    row(3, { activeAt: 400, title: 'Weekly sync notes' }),
    row(4, { activeAt: 300, title: '发布清单' }),
    row(5, { activeAt: 200, title: '旧的周报', archived: true }),
    row(6, { activeAt: 100, title: '归档的发布清单', archived: true }),
  ]

  it('session-basics 验收 23: the rows drawn are the tab’s rows that match, in the tab’s order', async () => {
    expect((await viewOf(rows, 'active', '周报')).ids).toEqual([sid(1), sid(2)])
    expect((await viewOf(rows, 'active', 'WEEKLY')).ids).toEqual([sid(3)])
    expect((await viewOf(rows, 'active', '发布')).ids).toEqual([sid(4)])
  })

  it('session-basics 验收 23: the search covers the current tab only: a match in the other tab is not drawn', async () => {
    expect((await viewOf(rows, 'archived', '周报')).ids).toEqual([sid(5)])
    expect((await viewOf(rows, 'archived', '发布')).ids).toEqual([sid(6)])
    expect((await viewOf(rows, 'active', '归档')).ids).toEqual([])
  })

  it('session-basics 验收 23: no query draws every row of the tab', async () => {
    expect((await viewOf(rows, 'active', '')).ids).toEqual([sid(1), sid(2), sid(3), sid(4)])
    expect((await viewOf(rows, 'archived', '')).ids).toEqual([sid(5), sid(6)])
  })
})

describe('session-basics 验收 23: while the list is still being read the search covers the rows read so far', () => {
  it('session-basics 验收 23: a match on a page not read yet is found when the page arrives, and the search asks main for nothing', async () => {
    const bridge = fakeListBridge()
    const view = await createListView(bridge)
    const started = view.start()
    started.catch(() => undefined)
    await settle()
    bridge.answer(0, {
      items: [
        row(1, { activeAt: 3000, title: '十二月周报' }),
        row(2, { activeAt: 2000, title: '发布清单' }),
      ],
      next: { activeAt: 2000, sessionId: sid(2) },
    })
    await settle()
    // The second page is on its way: only the rows read answer the search.
    expect(view.snapshot().more).toBe('loading')
    const asked = bridge.requests.length
    expect((await viewOf(view.snapshot().rows, 'active', '周报')).ids).toEqual([sid(1)])
    expect(await viewOf(view.snapshot().rows, 'active', '旧的周报')).toEqual({
      ids: [],
      empty: 'search',
      canSelect: true,
    })
    expect(bridge.requests).toHaveLength(asked)

    bridge.answer(1, {
      items: [row(3, { activeAt: 1000, title: '旧的周报' })],
      next: null,
    })
    await settle()
    expect(view.snapshot().more).toBe('done')
    expect((await viewOf(view.snapshot().rows, 'active', '周报')).ids).toEqual([sid(1), sid(3)])
  })
})
