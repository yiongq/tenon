/**
 * session-basics (docs/features/session-basics) segment 2: what the window does with its own
 * operations on the list, the parts the segment's decisions fix (decisions.md「agent 自定」): a row
 * that is deleted leaves the list at once and does not come back, a failed one is put back, a mark
 * that did not go through is undone, and the user's own 「停止任务」 is not news.
 *
 * The bridge is a fake of `window.tenon.invoke` that answers each route from a table the case writes,
 * as main does: the envelope `{ ok: true, data }` or `{ ok: false, error }`.
 */
import { describe, expect, it } from 'vitest'
import { createSessionList } from '../src/renderer/src/runtime/session-list.js'
import { titleEdit } from '../src/renderer/src/lib/session-list.js'
import { unreadAction } from '../src/renderer/src/lib/unread.js'
import { idsOf, row, sid } from './support/session-basics-ui.js'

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
const failed = () => ({ ok: false, error: { code: 'handler-failed', message: 'failed' } })

const PAGE = [row(1, { activeAt: 300 }), row(2, { activeAt: 200 }), row(3, { activeAt: 100 })]

describe('session-basics 验收 33: a delete shows at once and a page read meanwhile does not undo it', () => {
  it('session-basics 验收 33: the rows leave the list before main answers, and a page read while the delete is under way does not bring them back', async () => {
    const answer = Promise.withResolvers<unknown>()
    const bridge = bridgeOf({
      'session.list': () => ok({ items: PAGE, next: null }),
      'session.delete': () => answer.promise,
    })
    const list = createSessionList(bridge)
    await list.start()
    expect(idsOf(list.getSnapshot().rows)).toEqual([sid(1), sid(2), sid(3)])

    const removing = list.remove([sid(2)])
    expect(idsOf(list.getSnapshot().rows)).toEqual([sid(1), sid(3)])
    // A re-read answered while the delete is under way still has the row; the window does not take it.
    await list.refresh()
    expect(idsOf(list.getSnapshot().rows)).toEqual([sid(1), sid(3)])

    answer.resolve(ok({ deleted: [sid(2)], failed: [] }))
    expect(await removing).toEqual({ deleted: [sid(2)], failed: [] })
    await list.refresh()
    expect(idsOf(list.getSnapshot().rows)).toEqual([sid(1), sid(3)])
  })

  it('session-basics 验收 25: a row main did not delete is put back, and the answer names it', async () => {
    const bridge = bridgeOf({
      'session.list': () => ok({ items: PAGE, next: null }),
      'session.delete': () => ok({ deleted: [sid(1)], failed: [sid(3)] }),
    })
    const list = createSessionList(bridge)
    await list.start()
    const answer = await list.remove([sid(1), sid(3)])
    expect(answer).toEqual({ deleted: [sid(1)], failed: [sid(3)] })
    expect(idsOf(list.getSnapshot().rows)).toEqual([sid(2), sid(3)])
  })

  it('session-basics 验收 25: a delete that cannot be asked at all puts every row back', async () => {
    const bridge = bridgeOf({
      'session.list': () => ok({ items: PAGE, next: null }),
      'session.delete': failed,
    })
    const list = createSessionList(bridge)
    await list.start()
    expect(await list.remove([sid(1), sid(2)])).toEqual({
      deleted: [],
      failed: [sid(1), sid(2)],
    })
    expect(idsOf(list.getSnapshot().rows)).toEqual([sid(1), sid(2), sid(3)])
  })

  it('session-basics 验收 25: 450 ids are asked of main in three batches of at most 200', async () => {
    const ids = Array.from({ length: 450 }, (_, n) => sid(n + 1))
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [], next: null }),
      'session.delete': (request) =>
        ok({ deleted: (request as { sessionIds: string[] }).sessionIds, failed: [] }),
    })
    const list = createSessionList(bridge)
    await list.start()
    const answer = await list.remove(ids)
    expect(answer.deleted).toHaveLength(450)
    const sent = bridge.calls
      .filter((call) => call.channel === 'session.delete')
      .map((call) => (call.request as { sessionIds: string[] }).sessionIds.length)
    expect(sent).toEqual([200, 200, 50])
  })
})

describe('session-basics 验收 14: a mark shows at once and is undone when it did not go through', () => {
  it('session-basics 验收 14: archiving shows at once, drops the pin, and keeps what main answers', async () => {
    const pinned = row(1, { activeAt: 300, pinnedAt: 50 })
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [pinned, PAGE[1]], next: null }),
      'session.mark': () => ok({ items: [{ ...pinned, pinnedAt: null, archived: true }] }),
    })
    const list = createSessionList(bridge)
    await list.start()
    const marking = list.mark([sid(1)], { archived: true })
    expect(list.getSnapshot().rows[0]).toMatchObject({ archived: true, pinnedAt: null })
    expect(await marking).toBe(true)
    expect(list.getSnapshot().rows[0]).toMatchObject({ archived: true, pinnedAt: null })
    expect(bridge.calls.find((call) => call.channel === 'session.mark')?.request).toEqual({
      sessionIds: [sid(1)],
      archived: true,
    })
  })

  it('session-basics 验收 14: a mark that fails leaves the row as it was', async () => {
    const bridge = bridgeOf({
      'session.list': () => ok({ items: PAGE, next: null }),
      'session.mark': failed,
    })
    const list = createSessionList(bridge)
    await list.start()
    expect(await list.mark([sid(2)], { pinned: true })).toBe(false)
    expect(list.getSnapshot().rows.find((one) => one.sessionId === sid(2))).toMatchObject({
      pinnedAt: null,
    })
  })

  it('session-basics 验收 11: a rename shows the normalised name at once, and a failed one is undone', async () => {
    const answer = Promise.withResolvers<unknown>()
    const bridge = bridgeOf({
      'session.list': () => ok({ items: PAGE, next: null }),
      'session.rename': () => answer.promise,
    })
    const list = createSessionList(bridge)
    await list.start()
    const renaming = list.rename(sid(1), '  新   名字\t')
    expect(list.getSnapshot().rows[0]?.title).toBe('新 名字')
    answer.resolve(failed())
    expect(await renaming).toBe(false)
    expect(list.getSnapshot().rows[0]?.title).toBeNull()
    expect(bridge.calls.find((call) => call.channel === 'session.rename')?.request).toEqual({
      sessionId: sid(1),
      title: '新 名字',
    })
  })
})

describe('session-basics 验收 11: saving a title that changes nothing asks nothing', () => {
  const shown = { title: null, firstText: '帮我看看这个文件夹。然后列出来。' }

  it('session-basics 验收 11: the title as shown, with white space around it, is no change; so is empty on a default title', () => {
    expect(titleEdit(shown, '帮我看看这个文件夹。', 'zh-CN', '未命名对话')).toEqual({ send: false })
    expect(titleEdit(shown, '  帮我看看这个文件夹。  ', 'zh-CN', '未命名对话')).toEqual({
      send: false,
    })
    expect(titleEdit(shown, '', 'zh-CN', '未命名对话')).toEqual({ send: false })
    expect(titleEdit(shown, ' \n ', 'zh-CN', '未命名对话')).toEqual({ send: false })
  })

  it('session-basics 验收 11: another text is a rename to the normalised text, and empty on a named row clears the name', () => {
    expect(titleEdit(shown, ' 周报\u0007  初稿 ', 'zh-CN', '未命名对话')).toEqual({
      send: true,
      title: '周报 初稿',
    })
    expect(titleEdit({ ...shown, title: '十二月周报' }, '', 'zh-CN', '未命名对话')).toEqual({
      send: true,
      title: '',
    })
  })
})

describe('session-basics 验收 26: a Run the user stopped themselves is not news', () => {
  const view = { focused: false, shown: sid(2), listOpen: false, unread: new Set<string>() }

  it('session-basics 验收 26: a Run that ended unseen marks unread, unless the user stopped it', () => {
    expect(unreadAction({ type: 'run-ended', sessionId: sid(1) }, view)).toEqual({
      sessionId: sid(1),
      unread: true,
    })
    expect(
      unreadAction({ type: 'run-ended', sessionId: sid(1), userStopped: true }, view),
    ).toBeNull()
  })

  it('session-basics 验收 26: a session that is unread already is not marked again when another Run of it ends', () => {
    const unread = { ...view, unread: new Set([sid(1)]) }
    expect(unreadAction({ type: 'run-ended', sessionId: sid(1) }, unread)).toBeNull()
  })
})

describe('session-basics 验收 33: the re-reads of the first page are one at a time and fold in what the user did meanwhile', () => {
  it('session-basics 验收 33: a re-read asked for while one is under way is made once more after it, however many ask', async () => {
    const second = Promise.withResolvers<unknown>()
    let reads = 0
    const bridge = bridgeOf({
      'session.list': () => {
        reads += 1
        return reads === 2 ? second.promise : ok({ items: PAGE, next: null })
      },
    })
    const list = createSessionList(bridge)
    await list.start()
    const first = list.refresh()
    // Two more while the second read of the first page is out: they ask for one more, not two.
    const again = [list.refresh(), list.refresh()]
    second.resolve(ok({ items: PAGE, next: null }))
    await Promise.all([first, ...again])
    expect(bridge.calls.filter((call) => call.channel === 'session.list')).toHaveLength(3)
  })

  it('session-basics 验收 33: a name main has confirmed is not undone by a page that was read before it', async () => {
    let clock = 1000
    const page = Promise.withResolvers<unknown>()
    let reads = 0
    const named = { ...PAGE[0]!, title: '十二月周报' }
    const bridge = bridgeOf({
      'session.list': () => {
        reads += 1
        return reads === 2 ? page.promise : ok({ items: PAGE, next: null })
      },
      'session.rename': () => ok({ ok: true, item: named }),
    })
    const list = createSessionList(bridge, () => clock)
    await list.start()
    // A re-read begins; the user renames and main confirms while it is still out; then it comes back
    // with the row as it was before.
    const reading = list.refresh()
    clock = 1100
    const renaming = list.rename(sid(1), '十二月周报')
    clock = 1200
    await renaming
    clock = 1300
    page.resolve(ok({ items: PAGE, next: null }))
    await reading
    expect(list.rowOf(sid(1))?.title).toBe('十二月周报')
  })

  it('session-basics 验收 6: a re-read is not made while the first page is still loading or has failed', async () => {
    const first = Promise.withResolvers<unknown>()
    const bridge = bridgeOf({ 'session.list': () => first.promise })
    const list = createSessionList(bridge)
    const starting = list.start()
    // An unexpected second read would also wait on first. Release it before awaiting refresh.
    const refreshing = list.refresh()
    expect(bridge.calls.filter((call) => call.channel === 'session.list')).toHaveLength(1)
    first.resolve(failed())
    await Promise.all([starting, refreshing])
    expect(list.getSnapshot().status).toBe('failed')
    await list.refresh()
    expect(bridge.calls.filter((call) => call.channel === 'session.list')).toHaveLength(1)
  })
})

describe('session-basics 验收 25: the delete preview of a batch is the sum of its batches', () => {
  it('session-basics 验收 25: 450 ids are previewed in three batches; the folders add up and a task running in any of them counts', async () => {
    const ids = Array.from({ length: 450 }, (_, n) => sid(n + 1))
    const answers = [
      { withFolder: 2, running: false },
      { withFolder: 3, running: true },
      { withFolder: 4, running: false },
    ]
    let batch = 0
    const bridge = bridgeOf({
      'session.list': () => ok({ items: [], next: null }),
      'session.deletePreview': () => ok(answers[batch++]),
    })
    const list = createSessionList(bridge)
    await list.start()
    expect(await list.preview(ids)).toEqual({ withFolder: 9, running: true })
    const sent = bridge.calls
      .filter((call) => call.channel === 'session.deletePreview')
      .map((call) => (call.request as { sessionIds: string[] }).sessionIds.length)
    expect(sent).toEqual([200, 200, 50])
  })
})
