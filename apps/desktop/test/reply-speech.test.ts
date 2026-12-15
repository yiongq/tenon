/// <reference lib="dom" />
import { messageRowSchema, sessionMessages } from '@tenon-app/contracts'
import type { MessageRowContract } from '@tenon-app/contracts'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { TenonBridge } from '../src/preload/index.js'
import { actOnReply, availableReply, cancelReply } from '../src/renderer/src/lib/message-text.js'
import type { ReplyText } from '../src/renderer/src/lib/message-text.js'
import { convertReply } from '../src/renderer/src/lib/reply-speech.js'
import { SessionStore } from '../src/renderer/src/runtime/session-store.js'

const sessionId = '00000000-0000-4000-8000-000000000001'
const row = (seq: number, role: MessageRowContract['role'], text: string): MessageRowContract => ({
  sessionId,
  role,
  messageId: 'm' + seq,
  orderSeq: seq,
  entryId: seq,
  status: 'complete',
  createdAt: seq,
  updatedAt: seq,
  content: [{ type: 'text', text }],
})
const rows = [
  row(1, 'user', 'same'),
  row(2, 'assistant', '**first**'),
  row(3, 'user', 'same'),
  row(4, 'assistant', 'second'),
]
const thinking = {
  type: 'thinking' as const,
  text: 'secret',
  signature: 's',
  provider: 'mock',
  providerModel: 'test',
}
const workers: Conversion[] = []
class Conversion extends EventTarget {
  parts: string[] = []
  terminate = vi.fn<() => void>()
  postMessage(input: { parts: string[] }) {
    this.parts = input.parts
    workers.push(this)
  }
  deliver(data: ReplyText = convertReply(this.parts, 262144)) {
    this.dispatchEvent(Object.assign(new Event('message'), { data }))
  }
}
class Utterance extends EventTarget {
  text: string
  voice?: { lang: string; localService: boolean }
  lang = ''
  constructor(text: string) {
    super()
    this.text = text
  }
}
const synthesis = {
  getVoices: vi.fn<() => { lang: string; localService: boolean }[]>(() => [
    { lang: 'zh-CN', localService: false },
    { lang: 'en-US', localService: true },
    { lang: 'zh-TW', localService: true },
  ]),
  speak: vi.fn<(utterance: Utterance) => void>(),
  cancel: vi.fn<() => void>(),
}
const writeText = vi.fn<(text: string) => Promise<void>>()
const events = {
  playing: vi.fn<(value: boolean) => void>(),
  copied: vi.fn<() => void>(),
  failed: vi.fn<(issue: string) => void>(),
}
const listeners = new Set<(payload: unknown) => void>()
const bridge: TenonBridge = {
  initialLocale: 'zh-CN',
  startsNewChat: false,
  platform: 'linux',
  e2eRenderThrow: null,
  on(channel, listener) {
    if (channel === 'chat.event') listeners.add(listener)
    return () => listeners.delete(listener)
  },
  async invoke(channel, request) {
    if (
      channel === sessionMessages.channel &&
      sessionMessages.request.safeParse(request).data?.limit === 1
    ) {
      return { ok: true, data: rows.slice(-1) }
    }
    if (channel === 'approval.current') return { ok: true, data: null }
    if (channel === 'approval.list') return { ok: true, data: [] }
    if (channel === 'chat.send') return { ok: true, data: { accepted: true } }
    return { ok: false, error: { code: 'handler-failed', message: 'unavailable' } }
  },
}
function broadcast(event: object) {
  for (const listener of listeners) listener({ ...event, sessionId })
}

async function open(history = rows) {
  const store = new SessionStore(sessionId, bridge, history)
  await Promise.all([store.refreshPending(), store.refreshResumable()])
  return store
}

function click(store: SessionStore, action: 'read' | 'copy', index = 3, locale = 'zh-CN') {
  const turn = store.getSnapshot().model.turns[index]!
  return actOnReply(store, turn, action, locale, events)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] })
  vi.stubGlobal('Worker', Conversion)
  vi.stubGlobal('window', { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance })
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  writeText.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
  workers.length = 0
  listeners.clear()
})

it('reply-parts 验收 11: two stores drop both pending actions on a missed broadcast and recover distinct same-text rounds', async () => {
  const here = await open()
  const sender = await open()
  const detach = here.attach()
  const leave = sender.attach()
  try {
    await Promise.all([here.open({ resume: false }), sender.open({ resume: false })])
    const copy = click(here, 'copy')
    const read = click(here, 'read')
    expect(workers).toHaveLength(2)
    await sender.send('same')
    broadcast({ type: 'user-message', messageId: 'm5', queuedId: null })
    broadcast({ type: 'text-delta', delta: 'third' })
    broadcast({ type: 'done', stopReason: 'end-turn' })
    await Promise.all([
      copy,
      read,
      here.refreshPending(),
      here.refreshResumable(),
      sender.refreshPending(),
      sender.refreshResumable(),
    ])
    for (const worker of workers) {
      expect(worker.terminate).toHaveBeenCalledOnce()
      worker.deliver()
    }
    expect(here.getSnapshot().uncertainFrom).toBe(2)
    expect(availableReply(here.getSnapshot(), 'm2')).not.toBeNull()
    expect(availableReply(here.getSnapshot(), 'm4')).toBeNull()
    await click(here, 'copy', 4)
    await click(here, 'read', 4)
    expect(workers).toHaveLength(2)
    expect(writeText).not.toHaveBeenCalled()
    expect(synthesis.speak).not.toHaveBeenCalled()
    expect(sender.getSnapshot().uncertainFrom).toBeNull()
    const restored = await open([...rows, row(5, 'user', 'same'), row(6, 'assistant', 'third')])
    for (const store of [sender, restored]) {
      for (const index of [3, 5]) {
        for (const action of ['copy', 'read'] as const) {
          const pending = click(store, action, index)
          workers.at(-1)!.deliver()
          // oxlint-disable-next-line no-await-in-loop -- each click supersedes the previous one
          await pending
        }
        const expected = index === 3 ? 'second' : 'third'
        expect(writeText).toHaveBeenLastCalledWith(expected)
        expect(synthesis.speak.mock.calls.at(-1)?.[0].text).toBe(expected)
      }
      cancelReply(store.getSnapshot().model.turns[5]!)
    }
  } finally {
    detach()
    leave()
  }
})

it('reply-parts 验收 11: a missing queued bubble immediately silences the affected round, not the preceding one', async () => {
  const store = await open()
  const detach = store.attach()
  try {
    await store.open({ resume: false })
    const read = click(store, 'read')
    workers[0]!.deliver()
    await read
    broadcast({ type: 'user-message', messageId: 'm5', queuedId: 'missing' })
    expect(synthesis.cancel).toHaveBeenCalledOnce()
    expect(availableReply(store.getSnapshot(), 'm4')).toBeNull()
    expect(availableReply(store.getSnapshot(), 'm2')).not.toBeNull()
  } finally {
    detach()
  }
})

it('reply-parts 验收 11、14: both actions send only ordered prose to the worker and deliver the full path', async () => {
  const path = 'src/' + '文'.repeat(1014) + '.ts:10'
  const one = row(2, 'assistant', '**one**')
  const store = await open([
    rows[0]!,
    { ...one, content: [thinking, ...one.content] },
    row(3, 'assistant', '[link](https://hidden.invalid) `' + path + '`'),
    ...rows.slice(2),
  ])
  for (const action of ['read', 'copy'] as const) {
    const pending = click(store, action, 2)
    const worker = workers.at(-1)!
    expect(worker.parts).toEqual(['**one**', '[link](https://hidden.invalid) `' + path + '`'])
    worker.deliver()
    // oxlint-disable-next-line no-await-in-loop -- check one action at a time
    await pending
  }
  const expected = 'one\n\nlink ' + path
  expect(synthesis.speak.mock.calls[0]?.[0].text).toBe(expected)
  expect(writeText).toHaveBeenCalledWith(expected)
  cancelReply(store.getSnapshot().model.turns[2]!)
})

function expectDelivery(action: 'read' | 'copy', text: string, issue?: string) {
  expect(events.failed.mock.calls).toEqual(issue ? [[issue]] : [])
  expect(writeText.mock.calls).toEqual(!issue && action === 'copy' ? [[text]] : [])
  expect(events.copied).toHaveBeenCalledTimes(!issue && action === 'copy' ? 1 : 0)
  expect(synthesis.speak.mock.calls.map(([u]) => u.text)).toEqual(
    !issue && action === 'read' ? [text] : [],
  )
}

for (const action of ['copy', 'read'] as const) {
  it(`reply-parts 验收 11、12：${action} 跳过图片时保留 4000 码元，行内只隔一个空格`, async () => {
    const full = 'x'.repeat(4000)
    const image = '![plot](chart.png)'
    const store = await open([
      rows[0]!,
      row(2, 'assistant', `**${full}**\n${image}`),
      rows[2]!,
      row(4, 'assistant', `${image}\n**left**\n${image}\n**right**`),
    ])
    const deliver = async (index: number) => {
      const pending = click(store, action, index)
      workers.at(-1)!.deliver()
      await pending
      cancelReply(store.getSnapshot().model.turns[index]!)
    }
    await deliver(1)
    expectDelivery(action, full)
    await deliver(3)
    expect(events.failed).not.toHaveBeenCalled()
    const delivered =
      action === 'copy'
        ? writeText.mock.calls.map(([text]) => text)
        : synthesis.speak.mock.calls.map(([utterance]) => utterance.text)
    expect(delivered).toEqual([full, 'left right'])
  })

  it(`reply-parts 验收 11 复现：${action} 保留行内软换行的空格和列表、表格的分隔`, async () => {
    const markdown = [
      '**10**\n**20**',
      '`src/a.ts`\n`src/b.ts`',
      '- **one**\n  **two**\n- three',
      '| A | B |\n| - | - |\n| 1 | 2 |',
      'soft\nwrap  \nhard',
    ].join('\n\n')
    const store = await open([rows[0]!, row(2, 'assistant', markdown)])
    const pending = click(store, action, 1)
    expect(workers[0]?.parts).toEqual([markdown])
    workers[0]!.deliver()
    await pending
    expectDelivery(
      action,
      '10 20\n\nsrc/a.ts src/b.ts\n\none two\nthree\n\nA\tB\n1\t2\n\nsoft wrap\nhard',
    )
    cancelReply(store.getSnapshot().model.turns[1]!)
  })

  const tooLong = action === 'read' ? 'speechTooLong' : 'copyTooLong'
  for (const delta of [-1, 0, 1]) {
    const body = row(2, 'assistant', 'a')
    const cases = {
      messages: Array.from({ length: 128 + delta }, (_, i) => row(i + 2, 'assistant', 'a')),
      parts: [
        {
          ...body,
          content: [...body.content, ...Array.from({ length: 1023 + delta }, () => thinking)],
        },
      ],
      input: [row(2, 'assistant', '😀'), row(3, 'assistant', 'x'.repeat(262144 - 4 + delta))],
    }
    for (const [name, input] of Object.entries(cases)) {
      it(`reply-parts 验收 12: ${action} preflight ${name} at limit + ${delta}`, async () => {
        const store = await open([rows[0]!, ...input])
        const pending = click(store, action, input.length)
        expect(workers).toHaveLength(delta > 0 ? 0 : 1)
        workers[0]?.deliver({ ok: true, text: 'ok' })
        await pending
        expectDelivery(action, 'ok', delta > 0 ? tooLong : undefined)
        cancelReply(store.getSnapshot().model.turns[input.length]!)
      })
    }
    it(`reply-parts 验收 12: ${action} independent converter output at limit + ${delta}`, async () => {
      const store = await open()
      const pending = click(store, action)
      expect(workers[0]?.parts).toEqual(['second'])
      const text = 'x'.repeat(262144 + delta)
      workers[0]!.deliver({ ok: true, text })
      await pending
      expectDelivery(action, text, action === 'read' || delta > 0 ? tooLong : undefined)
    })
  }

  for (const ms of [499, 500]) {
    it(`reply-parts 验收 12: ${action} deadline at ${ms} ms and late output`, async () => {
      const store = await open()
      const pending = click(store, action)
      const worker = workers[0]!
      vi.advanceTimersByTime(ms)
      if (ms === 499) worker.deliver()
      await pending
      expect(worker.terminate).toHaveBeenCalledOnce()
      worker.deliver()
      await Promise.resolve()
      expectDelivery(action, 'second', ms === 500 ? 'extractTimeout' : undefined)
      cancelReply(store.getSnapshot().model.turns[3]!)
    })
  }
}

it('reply-parts 验收 12: only local matching voices, stop, switch, stale end/error, natural end and unmount', async () => {
  const store = await open()
  async function play(index: number, locale: string) {
    const pending = click(store, 'read', index, locale)
    workers.at(-1)!.deliver()
    await pending
    return synthesis.speak.mock.calls.at(-1)![0]
  }
  const first = await play(1, 'zh-CN')
  expect(first).toMatchObject({
    lang: 'zh-TW',
    voice: { localService: true, lang: 'zh-TW' },
    text: 'first',
  })
  expect(events.playing).toHaveBeenLastCalledWith(true)
  const next = await play(3, 'en')
  expect(synthesis.cancel.mock.invocationCallOrder[0]).toBeLessThan(
    synthesis.speak.mock.invocationCallOrder[1]!,
  )
  expect(next).toMatchObject({
    lang: 'en-US',
    voice: { localService: true, lang: 'en-US' },
    text: 'second',
  })
  first.dispatchEvent(new Event('end'))
  first.dispatchEvent(new Event('error'))
  expect(events.playing).toHaveBeenLastCalledWith(true)
  expect(events.failed).not.toHaveBeenCalled()
  next.dispatchEvent(new Event('end'))
  expect(events.playing).toHaveBeenLastCalledWith(false)
  await play(3, 'en')
  await click(store, 'read')
  expect(synthesis.cancel).toHaveBeenCalledTimes(2)
  expect(workers).toHaveLength(3)
  await play(3, 'zh-CN')
  cancelReply(store.getSnapshot().model.turns[3]!)
  expect(synthesis.cancel).toHaveBeenCalledTimes(3)
})

it('reply-parts 验收 12: no interface, remote or wrong-language voices, synthesis and clipboard errors can be retried', async () => {
  const store = await open()
  async function run(action: 'read' | 'copy') {
    const pending = click(store, action)
    workers.at(-1)!.deliver()
    await pending
  }
  synthesis.getVoices.mockReturnValueOnce([
    { lang: 'en', localService: true },
    { lang: 'zh', localService: false },
  ])
  await run('read')
  expect(events.failed).toHaveBeenLastCalledWith('noLocalVoice')
  vi.stubGlobal('window', {})
  await run('read')
  expect(events.failed).toHaveBeenCalledTimes(2)
  expect(synthesis.speak).not.toHaveBeenCalled()
  vi.stubGlobal('window', { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance })
  synthesis.speak.mockImplementationOnce(() => {
    throw new Error('unavailable')
  })
  await run('read')
  expect(events.failed).toHaveBeenLastCalledWith('speechFailed')
  await run('read')
  synthesis.speak.mock.calls.at(-1)![0].dispatchEvent(new Event('error'))
  expect(events.failed).toHaveBeenCalledTimes(4)
  expect(events.playing).toHaveBeenLastCalledWith(false)
  writeText.mockRejectedValueOnce(new Error('denied'))
  await run('copy')
  expect(events.failed).toHaveBeenLastCalledWith('copyFailed')
  expect(events.copied).not.toHaveBeenCalled()
  await run('copy')
  expect(events.copied).toHaveBeenCalledOnce()
})

for (const size of [3999, 4000, 4001]) {
  it(`reply-parts 验收 12: always copy ${size}, speak only through 4000`, async () => {
    const text = 'a'.repeat(size)
    const store = await open([rows[0]!, row(2, 'assistant', text)])
    const both = Promise.all([click(store, 'copy', 1), click(store, 'read', 1)])
    for (const worker of workers) worker.deliver()
    await both
    expect(writeText).toHaveBeenLastCalledWith(text)
    expect(synthesis.speak.mock.calls.map(([u]) => u.text)).toEqual(size <= 4000 ? [text] : [])
    expect(events.failed.mock.calls).toEqual(size <= 4000 ? [] : [['speechTooLong']])
    cancelReply(store.getSnapshot().model.turns[1]!)
  })
}

it('reply-parts 验收 12: a pending read can be stopped and a pending copy dies when the query restarts', async () => {
  const store = await open()
  const read = click(store, 'read')
  await click(store, 'read')
  const copy = click(store, 'copy')
  await store.refreshResumable()
  await Promise.all([copy, read])
  expect(workers).toHaveLength(2)
  for (const worker of workers) {
    expect(worker.terminate).toHaveBeenCalledOnce()
    worker.deliver()
  }
  expect(writeText).not.toHaveBeenCalled()
  expect(synthesis.speak).not.toHaveBeenCalled()
  expect(events.failed).not.toHaveBeenCalled()
})

it('reply-parts 验收 11: a failed earlier page never authorizes a split round, a successful prepend does', async () => {
  const tail = Array.from({ length: 200 }, (_, i) =>
    row(i + 3, i % 2 === 1 ? 'user' : 'assistant', 'tail'),
  )
  const missing = [row(1, 'user', 'start'), row(2, 'assistant', 'head')]
  let failed = true
  const store = new SessionStore(
    sessionId,
    {
      ...bridge,
      async invoke(channel) {
        if (channel === 'session.messages' && !failed) return { ok: true, data: missing }
        return bridge.invoke(channel)
      },
    },
    tail,
  )
  await store.loadEarlier()
  expect(store.getSnapshot().earlier).toBe('failed')
  await click(store, 'copy', 0)
  await click(store, 'read', 0)
  expect(workers).toHaveLength(0)
  failed = false
  await store.loadEarlier()
  const pending = Promise.all([click(store, 'copy', 2), click(store, 'read', 2)])
  for (const worker of workers) worker.deliver()
  await pending
  expect(writeText).toHaveBeenCalledWith('head\n\ntail')
  expect(synthesis.speak.mock.calls[0]?.[0].text).toBe('head\n\ntail')
  cancelReply(store.getSnapshot().model.turns[2]!)
})

it('reply-parts 验收 11 复现：订阅前漏掉新用户，核对期间和结束后都不串轮', async () => {
  const tail = Promise.withResolvers<MessageRowContract[]>()
  const store = new SessionStore(
    sessionId,
    {
      ...bridge,
      async invoke(channel) {
        if (channel === 'session.messages') return { ok: true, data: await tail.promise }
        return bridge.invoke(channel)
      },
    },
    rows,
  )
  const detach = store.attach()
  try {
    await Promise.all([store.refreshPending(), store.refreshResumable()])
    expect(availableReply(store.getSnapshot(), 'm4')).toBeNull()
    expect(availableReply(store.getSnapshot(), 'm2')).not.toBeNull()
    broadcast({ type: 'text-delta', delta: 'third' })
    broadcast({ type: 'done', stopReason: 'end-turn' })
    tail.resolve([row(5, 'user', 'same')])
    await store.open({ resume: false })
    expect(store.getSnapshot().uncertainFrom).toBe(2)
    expect(store.getSnapshot().model.turns.at(-1)?.parts).toEqual([{ kind: 'text', text: 'third' }])
    await Promise.all([click(store, 'copy', 4), click(store, 'read', 4)])
    expect(workers).toHaveLength(0)
    expect(writeText).not.toHaveBeenCalled()
    expect(synthesis.speak).not.toHaveBeenCalled()
  } finally {
    detach()
  }
})

it('reply-parts 验收 10 复现：发送中和 not-sent 的本地气泡不解除上一轮等待', async () => {
  const sent = Promise.withResolvers<void>()
  const store = new SessionStore(
    sessionId,
    {
      ...bridge,
      async invoke(channel) {
        if (channel === 'approval.list')
          return { ok: true, data: [{ sessionId, waitKind: 'resume' }] }
        if (channel === 'chat.send') {
          await sent.promise
          return { ok: true, data: { accepted: true, status: 'not-sent' } }
        }
        return bridge.invoke(channel)
      },
    },
    rows,
  )
  await Promise.all([store.refreshPending(), store.refreshResumable()])
  const sending = store.send('another')
  expect(store.getSnapshot().model.turns.at(-1)?.optimistic).toBe(true)
  const during = availableReply(store.getSnapshot(), 'm4')
  sent.resolve()
  await sending
  expect(store.getSnapshot().model.turns.at(-1)?.optimistic).toBe(false)
  expect(store.getSnapshot().resumable).toBe(true)
  expect(during).toBeNull()
  expect(availableReply(store.getSnapshot(), 'm4')).toBeNull()
  expect(availableReply(store.getSnapshot(), 'm2')).not.toBeNull()
})

it.each(['copy', 'read'] as const)(
  'reply-parts 验收 12 复现：历史隐藏思考计入 %s 的片段预算且不留内容',
  async (action) => {
    const hidden = {
      type: 'redacted-thinking',
      data: 'private',
      provider: 'mock',
      providerModel: 'm',
    }
    const restore = (count: number) =>
      open([
        rows[0]!,
        messageRowSchema.parse({
          ...rows[1]!,
          content: [...rows[1]!.content, ...Array.from({ length: count }, () => hidden)],
        }),
      ])
    const over = await restore(1024)
    expect(JSON.stringify(over.getSnapshot().model)).not.toContain('private')
    const pending = click(over, action, 1)
    expect(workers).toHaveLength(0)
    await pending
    expectDelivery(action, '', action === 'copy' ? 'copyTooLong' : 'speechTooLong')
    const exact = await restore(1023)
    const allowed = click(exact, action, 1)
    expect(workers[0]?.parts).toEqual(['**first**'])
    workers[0]!.deliver()
    await allowed
    cancelReply(exact.getSnapshot().model.turns[1]!)
  },
)
