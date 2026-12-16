/**
 * session-basics (docs/features/session-basics) segment 2, 验收 6: what the sidebar draws. The two
 * groups and the footer are `sidebarGroups` of `lib/session-list.ts`; the first page, the pages
 * read behind it and what a failed page leaves are `runtime/session-list.ts`; the title a row shows
 * is `rowTitle`.
 *
 * Written from the spec's §渲染端 alone. Every expectation is a literal: the ids and times are
 * spelled out per case and the lists below are written out, not computed from the rows. The names
 * of the new exports are this segment's reading of the spec and live in
 * support/session-basics-ui.ts (see its header).
 *
 * The sidebar's own text (「正在加载…」, 「会话列表没读出来」, 「重试」, 「还没有对话」) is drawn from these states
 * and checked on screen by the e2e half (e2e/session-basics-sidebar.spec.ts) and, as copy, by
 * session-basics-copy.test.ts.
 */
import { describe, expect, it } from 'vitest'
import {
  bodyOf,
  createListView,
  fakeListBridge,
  groupsOf,
  idsOf,
  row,
  settle,
  sid,
  titleOf,
} from './support/session-basics-ui.js'

describe('shell-chrome 验收 4 · session-basics 验收 6: sidebar groups split pinned and the eight most recent and show the view-all, empty, loading and failed states', () => {
  it('session-basics 验收 6: 「置顶」 holds the pinned rows that are not archived, the latest pin first', async () => {
    const groups = await groupsOf([
      row(31, { activeAt: 900, pinnedAt: 10 }),
      row(32, { activeAt: 100, pinnedAt: 30 }),
      row(33, { activeAt: 500, pinnedAt: 20 }),
      // Pinned and archived at once cannot be stored (the table refuses it), but a row the window
      // holds for a moment can look so: it is in neither group.
      row(34, { activeAt: 950, pinnedAt: 40, archived: true }),
    ])
    expect(groups.pinned).toEqual([sid(32), sid(33), sid(31)])
  })

  it('session-basics 验收 6: 「最近」 holds the 8 rows with the latest activity that are neither pinned nor archived, newest first, whatever order they arrive in', async () => {
    // Twelve rows, activity 100 … 1200; handed over out of order.
    const arrival = [7, 1, 12, 4, 9, 2, 11, 5, 8, 3, 10, 6]
    const groups = await groupsOf(arrival.map((n) => row(n, { activeAt: n * 100 })))
    expect(groups.recent).toEqual([12, 11, 10, 9, 8, 7, 6, 5].map(sid))
    expect(groups.pinned).toEqual([])
  })

  it('session-basics 验收 6: fewer than 8 candidates are all listed, and a pinned or archived row is not one of them', async () => {
    const groups = await groupsOf([
      row(1, { activeAt: 100 }),
      row(2, { activeAt: 200 }),
      row(3, { activeAt: 300 }),
      // The most recent of all, but pinned: it is in 「置顶」, not in 「最近」.
      row(20, { activeAt: 5000, pinnedAt: 500 }),
      // Archived: in neither group.
      row(21, { activeAt: 6000, archived: true }),
      row(22, { activeAt: 7000, archived: true, pinnedAt: 700 }),
    ])
    expect(groups.recent).toEqual([3, 2, 1].map(sid))
    expect(groups.pinned).toEqual([sid(20)])
  })

  it('session-basics 验收 6: the 8 cut keeps the latest ones when more than 8 qualify, and a pinned row does not take one of the 8 places', async () => {
    const rows = [
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => row(n, { activeAt: n * 10 })),
      row(40, { activeAt: 1000, pinnedAt: 1 }),
    ]
    const groups = await groupsOf(rows)
    // Nine unpinned rows: the oldest (1) is cut; the pinned one does not count towards 8.
    expect(groups.recent).toEqual([9, 8, 7, 6, 5, 4, 3, 2].map(sid))
    expect(groups.pinned).toEqual([sid(40)])
  })

  it('session-basics 验收 6: with no pinned row 「置顶」 is empty, and the rows are not touched', async () => {
    const rows = [row(1, { activeAt: 100 }), row(2, { activeAt: 200 })]
    const before = JSON.stringify(rows)
    const groups = await groupsOf(rows)
    expect(groups.pinned).toEqual([])
    expect(groups.recent).toEqual([sid(2), sid(1)])
    expect(JSON.stringify(rows)).toBe(before)
  })

  it('session-basics 验收 6: 「查看全部」 is drawn when there is any row, and a list of archived rows alone leaves it as the only thing drawn', async () => {
    const some = await groupsOf([row(1, { activeAt: 100 })])
    expect(some).toMatchObject({ viewAll: true, empty: false })

    const archivedOnly = await groupsOf([
      row(1, { activeAt: 100, archived: true }),
      row(2, { activeAt: 200, archived: true }),
    ])
    expect(archivedOnly).toEqual({ pinned: [], recent: [], viewAll: true, empty: false })
  })

  it('session-basics 验收 6: shell-chrome 验收 4 · an empty list still offers 「查看全部」 (「还没有对话」)', async () => {
    expect(await groupsOf([])).toEqual({ pinned: [], recent: [], viewAll: true, empty: true })
  })

  it('session-basics 验收 6: what the section draws: loading and failed say so, rows make the groups, none at all is 「还没有对话」, and archived rows alone are not 「还没有对话」', async () => {
    const live = [row(1, { activeAt: 100 })]
    const archived = [row(2, { activeAt: 200, archived: true })]
    expect(await bodyOf('loading', [])).toBe('loading')
    expect(await bodyOf('failed', [])).toBe('failed')
    expect(await bodyOf('ready', live)).toBe('groups')
    expect(await bodyOf('ready', [row(3, { activeAt: 50, pinnedAt: 9 })])).toBe('groups')
    expect(await bodyOf('ready', [...live, ...archived])).toBe('groups')
    expect(await bodyOf('ready', [])).toBe('empty')
    // The sessions are there, only archived: the page that lists them (「查看全部」) is segment 3's, so
    // the section is its heading alone, not a sentence that says there are none.
    expect(await bodyOf('ready', archived)).toBe('archived')
  })

  it('session-basics 验收 6: a row shows the name the user gave it, else the first sentence of its first text, else 「未命名对话」', async () => {
    expect(
      await titleOf({ title: '十二月周报', firstText: '帮我写周报。' }, 'zh-CN', '未命名对话'),
    ).toBe('十二月周报')
    expect(
      await titleOf(
        { title: null, firstText: 'Rename the config loader. Then update its tests.' },
        'en',
        'Untitled chat',
      ),
    ).toBe('Rename the config loader.')
    expect(
      await titleOf(
        { title: null, firstText: '帮我把配置加载器改个名。然后更新测试。' },
        'zh-CN',
        '未命名对话',
      ),
    ).toBe('帮我把配置加载器改个名。')
    expect(await titleOf({ title: null, firstText: null }, 'zh-CN', '未命名对话')).toBe(
      '未命名对话',
    )
    expect(await titleOf({ title: null, firstText: '   ' }, 'en', 'Untitled chat')).toBe(
      'Untitled chat',
    )
  })

  it('session-basics 验收 6: the default title is one line: runs of white space become one space and a line break ends the sentence', async () => {
    expect(
      await titleOf({ title: null, firstText: 'fix   the\tlogin bug' }, 'en', 'Untitled chat'),
    ).toBe('fix the login bug')
    expect(
      await titleOf(
        { title: null, firstText: 'Review the diff\nit touches the auth flow' },
        'en',
        'Untitled chat',
      ),
    ).toBe('Review the diff')
  })
})

describe('shell-chrome 验收 4 · session-basics 验收 6: the list is read a page at a time, the first page at once', () => {
  const first = {
    items: [row(1, { activeAt: 3000 }), row(2, { activeAt: 2000, pinnedAt: 20 })],
    next: { activeAt: 2000, sessionId: sid(2) },
  }
  const second = {
    items: [row(3, { activeAt: 1000, pinnedAt: 10 }), row(4, { activeAt: 500 })],
    next: { activeAt: 500, sessionId: sid(4) },
  }
  const third = { items: [row(5, { activeAt: 100 })], next: null }

  it('session-basics 验收 6: while the first page is on its way the list is loading and has no row, and the first request asks for 200 from the start', async () => {
    const bridge = fakeListBridge()
    const view = await createListView(bridge)
    const started = view.start()
    started.catch(() => undefined)
    await settle()
    expect(view.snapshot().status).toBe('loading')
    expect(view.snapshot().rows).toEqual([])
    expect(bridge.requests).toEqual([{ limit: 200 }])
  })

  it('session-basics 验收 6: the first page shows at once, and the pages after it are read behind it, each from where the last one ended', async () => {
    const bridge = fakeListBridge()
    const view = await createListView(bridge)
    const started = view.start()
    started.catch(() => undefined)
    await settle()
    bridge.answer(0, first)
    await settle()
    // The first page is on screen while the second is still being asked for.
    expect(view.snapshot().status).toBe('ready')
    expect(view.snapshot().more).toBe('loading')
    expect(idsOf(view.snapshot().rows)).toEqual([sid(1), sid(2)])
    expect(bridge.requests).toEqual([
      { limit: 200 },
      { limit: 200, after: { activeAt: 2000, sessionId: sid(2) } },
    ])

    bridge.answer(1, second)
    await settle()
    expect(bridge.requests[2]).toEqual({ limit: 200, after: { activeAt: 500, sessionId: sid(4) } })
    bridge.answer(2, third)
    await settle()
    expect(view.snapshot().more).toBe('done')
    expect(idsOf(view.snapshot().rows)).toEqual([sid(1), sid(2), sid(3), sid(4), sid(5)])
    expect(bridge.requests).toHaveLength(3)
  })

  it('session-basics 验收 6: with only the first page read, 「置顶」 holds only the pinned rows read so far, and the later pages fill it in', async () => {
    const bridge = fakeListBridge()
    const view = await createListView(bridge)
    const started = view.start()
    started.catch(() => undefined)
    await settle()
    bridge.answer(0, first)
    await settle()
    expect((await groupsOf(view.snapshot().rows)).pinned).toEqual([sid(2)])

    bridge.answer(1, second)
    await settle()
    // The pin that came with the second page joins; the later pin is above the earlier one.
    expect((await groupsOf(view.snapshot().rows)).pinned).toEqual([sid(2), sid(3)])
    bridge.answer(2, third)
    await settle()
  })

  it('session-basics 验收 6: when the first page fails the list says so and has no row, and 「重试」 asks for the first page again', async () => {
    const bridge = fakeListBridge()
    const view = await createListView(bridge)
    const started = view.start()
    started.catch(() => undefined)
    await settle()
    bridge.answer(0, null)
    await settle()
    expect(view.snapshot().status).toBe('failed')
    expect(view.snapshot().rows).toEqual([])
    // Nothing asks for a second page behind a first one that failed.
    expect(bridge.requests).toEqual([{ limit: 200 }])

    const retried = view.retry()
    retried.catch(() => undefined)
    await settle()
    expect(bridge.requests).toEqual([{ limit: 200 }, { limit: 200 }])
    expect(view.snapshot().status).toBe('loading')
    bridge.answer(1, third)
    await settle()
    expect(view.snapshot().status).toBe('ready')
    expect(idsOf(view.snapshot().rows)).toEqual([sid(5)])
    expect(view.snapshot().more).toBe('done')
  })

  it('session-basics 验收 6: when a later page fails the rows already shown stay, and 「重试」 reads on from the page that failed, not from the start', async () => {
    const bridge = fakeListBridge()
    const view = await createListView(bridge)
    const started = view.start()
    started.catch(() => undefined)
    await settle()
    bridge.answer(0, first)
    await settle()
    bridge.answer(1, null)
    await settle()
    // Still ready: the first page is on screen, and only the end of the list reports the failure.
    expect(view.snapshot().status).toBe('ready')
    expect(view.snapshot().more).toBe('failed')
    expect(idsOf(view.snapshot().rows)).toEqual([sid(1), sid(2)])
    expect(bridge.requests).toHaveLength(2)

    const retried = view.retry()
    retried.catch(() => undefined)
    await settle()
    // The same page again, with the cursor the failed request carried.
    expect(bridge.requests).toHaveLength(3)
    expect(bridge.requests[2]).toEqual({ limit: 200, after: { activeAt: 2000, sessionId: sid(2) } })
    // Rows already shown stay while it is read.
    expect(idsOf(view.snapshot().rows)).toEqual([sid(1), sid(2)])
    bridge.answer(2, second)
    await settle()
    bridge.answer(3, third)
    await settle()
    expect(view.snapshot().more).toBe('done')
    expect(idsOf(view.snapshot().rows)).toEqual([sid(1), sid(2), sid(3), sid(4), sid(5)])
  })
})

// A variable specifier, so a module that lacks the export fails the case and not the type check.
const SESSION_UI = '../src/renderer/src/runtime/session-ui.ts'

describe('shell-chrome 验收 4 · session-basics 验收 6: both groups start unfolded', () => {
  it('session-basics 验收 6: the folded state a window opens with has neither group folded', async () => {
    const loaded = (await import(SESSION_UI)) as { INITIAL_FOLDED?: unknown }
    expect(loaded.INITIAL_FOLDED).toEqual({ pinned: false, recent: false })
  })
})
