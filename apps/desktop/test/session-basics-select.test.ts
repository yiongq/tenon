/**
 * session-basics (docs/features/session-basics) segment 3, select mode of the all-sessions page
 * (验收 24) and what a batch delete leaves of it (验收 25). The page's buttons, checkboxes and bar
 * on screen are checked by e2e/session-basics-page.spec.ts; this file holds the state machine and the
 * batches, which plain functions decide.
 *
 * Written from §全部会话页「多选」 alone: 「点「选择」，页签行换成「☐ N 项已选」、一排图标按钮和 ×，每行左侧
 * 出复选框，点行只勾选。表头复选框只管可见行：没勾或半选时点 → 全勾，全勾时点 → 全不勾。「进行中」的按钮：
 * 置顶、标为未读、归档、删除；「已归档」：标为未读、取消归档、删除；0 项时不可点。批量是「设为」，不是来回切。
 * × 或 Esc 退出；切页签、改搜索词清空勾选；批量操作成功后退出多选；超过 200 个分批发」, and 验收 25's
 * 「删不掉的留着……再点只删它们」. Every id, list and request is a literal. The functions are new
 * (`lib/session-select.ts`, which §渲染端 names and does not describe) and their shapes are
 * support/session-basics-page.ts's reading of the spec: the cases that call them are red until the
 * module exists. The cases that go through `createSessionList` (the batches of 200) run on code that
 * is there already (the window's list store splits what it sends), so they are green on arrival: they
 * pin the numbers the spec gives (450 → 200, 200, 50) for the page's batch.
 */
import { describe, expect, it } from 'vitest'
import { createSessionList } from '../src/renderer/src/runtime/session-list.js'
import {
  afterBatchDelete,
  batchButtonsOf,
  clearPicks,
  headerCheckOf,
  patchOf,
  startSelect,
  stopSelect,
  toggleHeader,
  toggleRow,
} from './support/session-basics-page.js'
import { idsOf, row, sid } from './support/session-basics-ui.js'

const [A, B, C, D] = [sid(1), sid(2), sid(3), sid(4)]
const VISIBLE = [A, B, C, D]

describe('session-basics 验收 24: the state machine of select mode ticks rows, has a tri-state header and sets batch actions', () => {
  it('session-basics 验收 24: 「选择」 turns select mode on with nothing ticked; a row’s menu turns it on with that row ticked', async () => {
    expect(await startSelect()).toEqual({ on: true, ids: [] })
    expect(await startSelect(B)).toEqual({ on: true, ids: [B] })
  })

  it('session-basics 验收 24: a press on a row ticks it, another press unticks it, in the order they were ticked', async () => {
    let selection = await startSelect()
    selection = await toggleRow(selection, C)
    expect(selection).toEqual({ on: true, ids: [C] })
    selection = await toggleRow(selection, A)
    expect(selection).toEqual({ on: true, ids: [C, A] })
    selection = await toggleRow(selection, C)
    expect(selection).toEqual({ on: true, ids: [A] })
    selection = await toggleRow(selection, A)
    expect(selection).toEqual({ on: true, ids: [] })
  })

  it('session-basics 验收 24: a press on a row when select mode is off ticks nothing', async () => {
    const off = await stopSelect()
    expect(off).toEqual({ on: false, ids: [] })
    expect(await toggleRow(off, A)).toEqual({ on: false, ids: [] })
  })

  it('session-basics 验收 24: the header checkbox is empty, half, or full by how many of the rows drawn are ticked', async () => {
    const none = await startSelect()
    expect(await headerCheckOf(none, VISIBLE)).toBe('none')
    expect(await headerCheckOf(await toggleRow(none, B), VISIBLE)).toBe('some')
    const most = { on: true, ids: [A, B, C] }
    expect(await headerCheckOf(most, VISIBLE)).toBe('some')
    expect(await headerCheckOf({ on: true, ids: [A, B, C, D] }, VISIBLE)).toBe('all')
    // The order they were ticked in does not matter.
    expect(await headerCheckOf({ on: true, ids: [D, B, C, A] }, VISIBLE)).toBe('all')
  })

  it('session-basics 验收 24: with no row drawn the header checkbox is empty', async () => {
    expect(await headerCheckOf(await startSelect(), [])).toBe('none')
  })

  it('session-basics 验收 24: a press on the header ticks all the rows drawn when none or some are ticked, and none when all are', async () => {
    const none = await startSelect()
    const all = await toggleHeader(none, VISIBLE)
    expect(all).toEqual({ on: true, ids: VISIBLE })
    expect(await headerCheckOf(all, VISIBLE)).toBe('all')

    const half = await toggleRow(await startSelect(), C)
    const filled = await toggleHeader(half, VISIBLE)
    expect(filled.on).toBe(true)
    expect([...filled.ids].toSorted()).toEqual(VISIBLE)
    expect(await headerCheckOf(filled, VISIBLE)).toBe('all')

    const cleared = await toggleHeader(all, VISIBLE)
    expect(cleared).toEqual({ on: true, ids: [] })
    expect(await headerCheckOf(cleared, VISIBLE)).toBe('none')
  })

  it('session-basics 验收 24: a press on the header ticks only the rows drawn (the ones the search left), each once', async () => {
    // Two rows are drawn of four; the header never ticks the others, and pressing it twice in a row
    // from "some" goes to all and then to none.
    const shown = [B, D]
    const some = await toggleRow(await startSelect(), B)
    const all = await toggleHeader(some, shown)
    expect([...all.ids].toSorted()).toEqual([B, D])
    expect(all.ids).toHaveLength(2)
    expect(await toggleHeader(all, shown)).toEqual({ on: true, ids: [] })
  })

  it('session-basics 验收 24: the tab or the search word changing clears the ticks and leaves select mode on', async () => {
    const ticked = { on: true, ids: [A, C] }
    expect(await clearPicks(ticked)).toEqual({ on: true, ids: [] })
    expect(await clearPicks(await startSelect())).toEqual({ on: true, ids: [] })
    // Select mode off stays off.
    expect(await clearPicks(await stopSelect())).toEqual({ on: false, ids: [] })
  })

  it('session-basics 验收 24: × and Esc leave select mode and clear the ticks', async () => {
    expect(await stopSelect()).toEqual({ on: false, ids: [] })
  })

  it('session-basics 验收 24: 「进行中」 has the buttons 置顶、标为未读、归档、删除, none of them pressable with 0 ticked', async () => {
    const none = await startSelect()
    expect(await batchButtonsOf('active', none)).toEqual([
      { action: 'pin', enabled: false },
      { action: 'mark-unread', enabled: false },
      { action: 'archive', enabled: false },
      { action: 'delete', enabled: false },
    ])
    expect(await batchButtonsOf('active', await startSelect(A))).toEqual([
      { action: 'pin', enabled: true },
      { action: 'mark-unread', enabled: true },
      { action: 'archive', enabled: true },
      { action: 'delete', enabled: true },
    ])
  })

  it('session-basics 验收 24: 「已归档」 has the buttons 标为未读、取消归档、删除, none of them pressable with 0 ticked', async () => {
    expect(await batchButtonsOf('archived', await startSelect())).toEqual([
      { action: 'mark-unread', enabled: false },
      { action: 'unarchive', enabled: false },
      { action: 'delete', enabled: false },
    ])
    expect(await batchButtonsOf('archived', await toggleRow(await startSelect(), B))).toEqual([
      { action: 'mark-unread', enabled: true },
      { action: 'unarchive', enabled: true },
      { action: 'delete', enabled: true },
    ])
  })

  it('session-basics 验收 24: a batch button sets a value, it does not flip one: 置顶 is pinned true, 标为未读 unread true, 归档 archived true, 取消归档 archived false', async () => {
    expect(await patchOf('pin')).toEqual({ pinned: true })
    expect(await patchOf('mark-unread')).toEqual({ unread: true })
    expect(await patchOf('archive')).toEqual({ archived: true })
    expect(await patchOf('unarchive')).toEqual({ archived: false })
    // 「删除」 sets no mark: it opens the confirmation.
    expect(await patchOf('delete')).toBeNull()
  })
})

// -------------------------------------------------------------------------------------------------
// The batches, through the window's own list store (the code that sends them exists already)
// -------------------------------------------------------------------------------------------------

type Handler = (request: unknown) => unknown

function bridgeOf(handlers: Record<string, Handler>) {
  const calls: { channel: string; request: unknown }[] = []
  return {
    calls,
    invoke(channel: string, request: unknown): Promise<unknown> {
      calls.push({ channel, request })
      const handler = handlers[channel]
      if (handler === undefined) return Promise.reject(new Error(`unexpected route ${channel}`))
      return Promise.resolve(handler(request))
    },
  }
}

const ok = (data: unknown) => ({ ok: true, data })

const MANY = Array.from({ length: 450 }, (_, n) => sid(n + 1))

/** The `session.mark` requests a bridge received: the ids of each. */
function markRequests(bridge: ReturnType<typeof bridgeOf>): { ids: string[]; rest: unknown }[] {
  return bridge.calls
    .filter((call) => call.channel === 'session.mark')
    .map((call) => {
      const { sessionIds, ...rest } = call.request as { sessionIds: string[] }
      return { ids: sessionIds, rest }
    })
}

describe('session-basics 验收 24: a batch of 450 is sent in three requests of at most 200', () => {
  it('session-basics 验收 24: 450 ticked rows asked to be pinned go as 200, 200 and 50, each with pinned true, every id once and in the order ticked', async () => {
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [], next: null }),
      'session.mark': () => ok({ items: [] }),
    })
    const list = createSessionList(bridge)
    await list.start()
    const ticked = await toggleHeader(await startSelect(), MANY)
    expect(ticked.ids).toHaveLength(450)
    const patch = await patchOf('pin')
    expect(patch).not.toBeNull()
    expect(await list.mark(ticked.ids, patch ?? {})).toBe(true)
    const sent = markRequests(bridge)
    expect(sent.map((one) => one.ids.length)).toEqual([200, 200, 50])
    expect(sent.map((one) => one.rest)).toEqual([
      { pinned: true },
      { pinned: true },
      { pinned: true },
    ])
    expect(sent.flatMap((one) => one.ids)).toEqual(ticked.ids)
  })

  it('session-basics 验收 24: 450 ticked rows asked to be archived go as 200, 200 and 50, each with archived true', async () => {
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [], next: null }),
      'session.mark': () => ok({ items: [] }),
    })
    const list = createSessionList(bridge)
    await list.start()
    const ticked = await toggleHeader(await startSelect(), MANY)
    const patch = await patchOf('archive')
    expect(await list.mark(ticked.ids, patch ?? {})).toBe(true)
    const sent = markRequests(bridge)
    expect(sent.map((one) => one.ids.length)).toEqual([200, 200, 50])
    expect(sent.map((one) => one.rest)).toEqual([
      { archived: true },
      { archived: true },
      { archived: true },
    ])
    expect(new Set(sent.flatMap((one) => one.ids)).size).toBe(450)
  })

  it('session-basics 验收 24: up to 200 ticked rows go in one request', async () => {
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [], next: null }),
      'session.mark': () => ok({ items: [] }),
    })
    const list = createSessionList(bridge)
    await list.start()
    const two = MANY.slice(0, 200)
    expect(await list.mark(two, (await patchOf('mark-unread')) ?? {})).toBe(true)
    expect(markRequests(bridge).map((one) => one.ids.length)).toEqual([200])
  })

  it('session-basics 验收 24: a batch sets, it does not flip: rows that are pinned already stay pinned and rows that are unread already stay unread, at once', async () => {
    const pinned = row(1, { activeAt: 300, pinnedAt: 50 })
    const plain = row(2, { activeAt: 200 })
    const unread = row(3, { activeAt: 100, unread: true })
    // main answers only when the case says so, so that the rows can be looked at meanwhile.
    const answers: PromiseWithResolvers<unknown>[] = []
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [pinned, plain, unread], next: null }),
      'session.mark': () => {
        const pending = Promise.withResolvers<unknown>()
        answers.push(pending)
        return pending.promise
      },
    })
    const list = createSessionList(bridge)
    await list.start()
    const pinnedOf = (): Record<string, boolean> =>
      Object.fromEntries(
        list.getSnapshot().rows.map((one) => [one.sessionId, one.pinnedAt !== null]),
      )
    const unreadOf = (): Record<string, boolean> =>
      Object.fromEntries(list.getSnapshot().rows.map((one) => [one.sessionId, one.unread]))

    // 置顶 on a pinned row and an unpinned one: both pinned, the pinned one is not unpinned.
    const pinning = list.mark([sid(1), sid(2)], (await patchOf('pin')) ?? {})
    expect(pinnedOf()).toEqual({ [sid(1)]: true, [sid(2)]: true, [sid(3)]: false })
    answers[0]?.resolve(ok({ items: [pinned, { ...plain, pinnedAt: 999 }] }))
    expect(await pinning).toBe(true)

    // 标为未读 on an unread row and a read one: both unread, the unread one is not marked read.
    const marking = list.mark([sid(2), sid(3)], (await patchOf('mark-unread')) ?? {})
    expect(unreadOf()).toEqual({ [sid(1)]: false, [sid(2)]: true, [sid(3)]: true })
    answers[1]?.resolve(
      ok({
        items: [
          { ...plain, pinnedAt: 999, unread: true },
          { ...unread, unread: true },
        ],
      }),
    )
    expect(await marking).toBe(true)
    expect(idsOf(list.getSnapshot().rows)).toEqual([sid(1), sid(2), sid(3)])
  })
})

describe('session-basics 验收 25: a batch delete that left some sessions keeps only those ticked', () => {
  it('session-basics 验收 25: when every ticked session was deleted select mode is off and nothing is ticked', async () => {
    const ticked = { on: true, ids: [A, B, C] }
    expect(await afterBatchDelete(ticked, [])).toEqual({ on: false, ids: [] })
  })

  it('session-basics 验收 25: when some were not deleted select mode stays on with exactly those ticked, in the order they were', async () => {
    const ticked = { on: true, ids: [A, B, C, D] }
    expect(await afterBatchDelete(ticked, [D, B])).toEqual({ on: true, ids: [B, D] })
    expect(await afterBatchDelete(ticked, [C])).toEqual({ on: true, ids: [C] })
  })

  it('session-basics 验收 25: when none were deleted all of them stay ticked, and a second delete asks about them only', async () => {
    const ticked = { on: true, ids: [A, B] }
    const left = await afterBatchDelete(ticked, [A, B])
    expect(left).toEqual({ on: true, ids: [A, B] })
    expect(await batchButtonsOf('active', left)).toEqual([
      { action: 'pin', enabled: true },
      { action: 'mark-unread', enabled: true },
      { action: 'archive', enabled: true },
      { action: 'delete', enabled: true },
    ])
  })
})
