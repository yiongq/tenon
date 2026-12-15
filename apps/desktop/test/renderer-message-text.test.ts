/**
 * What the copy buttons of a message put on the clipboard (components.md `UserActionBar`,
 * `AssistantActionBar`): the words only, and for an assistant message the whole round's reply —
 * once per round, on the last assistant message of it.
 */
import { describe, expect, it } from 'vitest'
import type { SessionSnapshot } from '../src/renderer/src/runtime/session-store.js'
import type { RunEnd, Turn } from '../src/renderer/src/runtime/thread-model.js'
import { EMPTY_THREAD } from '../src/renderer/src/runtime/thread-model.js'
import { convertReply } from '../src/renderer/src/lib/reply-speech.js'
import {
  availableReply,
  plainReply,
  endsRound,
  replyTextAt,
  showsAssistantBar,
  textOfMessage,
} from '../src/renderer/src/lib/message-text.js'
import type { MessageLike } from '../src/renderer/src/lib/message-text.js'

const user = (text: string): MessageLike => ({ role: 'user', content: [{ type: 'text', text }] })
const assistant = (...content: MessageLike['content'][number][]): MessageLike => ({
  role: 'assistant',
  content,
})
const text = (value: string) => ({ type: 'text', text: value })

describe('textOfMessage', () => {
  it('keeps the text parts in order and leaves thinking and tool calls out', () => {
    const message = assistant(
      { type: 'reasoning', text: 'Let me think.' },
      text('First.'),
      { type: 'tool-call' },
      text('Second.'),
    )
    expect(textOfMessage(message)).toBe('First.\n\nSecond.')
  })

  it('is empty for a message with no words', () => {
    expect(textOfMessage(assistant({ type: 'tool-call' }, text('  \n ')))).toBe('')
  })
})

describe('a round of assistant messages', () => {
  // user, a reply that calls a tool, the reply after the result, then the next question.
  const thread: MessageLike[] = [
    user('read the file'),
    assistant(text('I will read it.'), { type: 'tool-call' }),
    assistant(text('It says hello.')),
    user('thanks'),
    assistant(text('You are welcome.')),
  ]

  it('closes once, on the last assistant message before a user message or the end', () => {
    expect(thread.map((_, index) => endsRound(thread, index))).toEqual([
      false,
      false,
      true,
      false,
      true,
    ])
  })

  it('copies every assistant message of the round up to the one asked about', () => {
    expect(replyTextAt(thread, 2)).toBe('I will read it.\n\nIt says hello.')
    expect(replyTextAt(thread, 4)).toBe('You are welcome.')
    // Not an assistant message: nothing for an assistant action to copy.
    expect(replyTextAt(thread, 0)).toBe('')
  })

  it('skips a message of the round that has no words', () => {
    const toolsOnly = [user('go'), assistant({ type: 'tool-call' }), assistant(text('Done.'))]
    expect(replyTextAt(toolsOnly, 2)).toBe('Done.')
    expect(replyTextAt([user('go'), assistant({ type: 'tool-call' })], 1)).toBe('')
  })
})

describe('the assistant action bar', () => {
  const ended = {
    running: false,
    hasText: true,
    boundaryKnown: true,
    pendingRound: false,
    hasEndCard: false,
    endCode: 'completed',
  }

  it('shows once a round is over and has words to copy', () => {
    expect(showsAssistantBar(ended)).toBe(true)
    // A message from before end reasons were stored still closes its round.
    expect(showsAssistantBar({ ...ended, endCode: undefined })).toBe(true)
  })

  it('waits while the reply is written, and has nothing to show without words', () => {
    expect(showsAssistantBar({ ...ended, running: true })).toBe(false)
    expect(showsAssistantBar({ ...ended, hasText: false })).toBe(false)
  })

  it('stays away from a reply that paused on a card or a question: the round goes on', () => {
    expect(showsAssistantBar({ ...ended, endCode: 'paused' })).toBe(false)
  })
})

function turn(id: string, words: string, role: Turn['role'] = 'assistant'): Turn {
  return {
    id,
    role,
    status: 'complete',
    runId: null,
    createdAt: 1,
    parts: [{ kind: 'text', text: words }],
    ...(role === 'user' ? { persistedUser: true as const } : {}),
  }
}

const history = [
  turn('u0', 'same', 'user'),
  turn('a0', 'earlier'),
  turn('u1', 'same', 'user'),
  turn('a1', 'first'),
  turn('a2', '  '),
]
function snapshot(turns = history): Parameters<typeof availableReply>[0] {
  return {
    model: { ...EMPTY_THREAD, turns },
    running: false,
    pendingRead: 'ready',
    resumeRead: 'ready',
    pending: null,
    resumable: false,
    listRulesOutWait: true,
    uncertainFrom: null,
  }
}

it('reply-parts 验收 9、10: the last message owns the bar even when only an earlier segment has words', () => {
  const state = snapshot()
  expect(availableReply(state, 'a0')?.newest).toBe(false)
  expect(availableReply(state, 'a1')).toBeNull()
  expect(availableReply(state, 'a2')?.newest).toBe(true)
  expect(availableReply(snapshot(history.slice(3)), 'a2')).toBeNull()
  expect(availableReply(snapshot([history[2]!, history[4]!]), 'a2')).toBeNull()
  expect(
    availableReply(snapshot([history[2]!, { ...history[3]!, status: 'running' }]), 'a1'),
  ).toBeNull()
  for (const uncertainFrom of [2, 3]) {
    expect(availableReply({ ...state, uncertainFrom }, 'a0')).not.toBeNull()
    expect(availableReply({ ...state, uncertainFrom }, 'a2')).toBeNull()
  }
})

it('reply-parts 验收 10: either unread query, full list, pending card, question or resume hides only the latest bar', () => {
  const hidden: Partial<SessionSnapshot>[] = [
    { running: true },
    { pendingRead: 'loading' },
    { pendingRead: 'failed' },
    { resumeRead: 'loading' },
    { resumeRead: 'failed' },
    { resumable: true },
    { listRulesOutWait: false },
    { pending: { waitKind: 'question' } as SessionSnapshot['pending'] },
    { pending: { waitKind: 'approval' } as SessionSnapshot['pending'] },
  ]
  for (const change of hidden) {
    const state = { ...snapshot(), ...change }
    expect(availableReply(state, 'a2')).toBeNull()
    expect(availableReply(state, 'a0')).not.toBeNull()
  }
})

it('reply-parts 验收 10: visible end cards and pauses block actions until a new completed tail', () => {
  const reasons: RunEnd['endReason'][] = [
    { code: 'paused', waitingFor: 'approval' },
    { code: 'output-truncated', maxTokens: 8192 },
    { code: 'step-limit', limit: 100 },
    { code: 'user-stopped' },
    { code: 'no-progress', repeats: 2 },
    null,
  ]
  for (const endReason of reasons) {
    const end: RunEnd = {
      runId: null,
      retryOf: null,
      endReason,
      errorCode: endReason ? null : 'network',
    }
    const turns = [...history.slice(0, 4), { ...history[4]!, end }]
    expect(availableReply(snapshot(turns), 'a2')).toBeNull()
    const continued = snapshot([...turns, turn('a3', 'finished')])
    expect(availableReply(continued, 'a2')).toBeNull()
    expect(availableReply(continued, 'a3')?.newest).toBe(true)
  }
  // No end metadata on restored rows: a status by itself does not draw a card.
  expect(
    availableReply(snapshot([history[2]!, { ...history[3]!, status: 'aborted' }]), 'a1'),
  ).not.toBeNull()
})

it('reply-parts 验收 11、14: visible prose, links, paths, lists, code and TSV survive without controls or hidden URLs', () => {
  const path = 'src/' + '名'.repeat(1014) + '.ts:42'
  const segments = [
    '**First** [label](https://hidden.invalid) ![private](https://image.invalid)end\n\n- one\n- two',
    '`' + path + '`\n\n```ts\n  const n = 1\n  return n\n```\n\n| A | B |\n|---|---|\n| x | y |',
  ]
  expect(convertReply(segments, 262144)).toEqual({
    ok: true,
    text: 'First label end\n\none\ntwo\n\n' + path + '\n\n  const n = 1\n  return n\n\nA\tB\nx\ty',
  })
})

it('reply-parts 验收 12: many small code blocks count output separators before appending', () => {
  const input = Array.from({ length: 100 }, () => '```\nx\n```').join('\n\n')
  const output = Array.from({ length: 100 }, () => 'x').join('\n\n')
  expect(convertReply([input], output.length)).toEqual({ ok: true, text: output })
  expect(convertReply([input], output.length - 1)).toEqual({ ok: false, reason: 'limit' })
})

it('reply-parts 验收 11、12: incomplete rounds and over-budget arrays stop before reading their contents', async () => {
  expect(await plainReply([assistant(text('no user'))], 0, true)).toEqual({
    ok: false,
    reason: 'boundary',
  })
  expect(await plainReply([user('u'), assistant(text('gap'))], 1, false)).toEqual({
    ok: false,
    reason: 'boundary',
  })
  const unavailable: MessageLike = {
    role: 'assistant',
    get content(): never {
      throw new Error('read message 129')
    },
  }
  const many = [user('u'), unavailable, ...Array.from({ length: 128 }, () => assistant(text('x')))]
  expect(await plainReply(many, 129, true)).toEqual({ ok: false, reason: 'limit' })
  const content = Array.from({ length: 1025 }, () => text('x'))
  Object.defineProperty(content, 1024, {
    get() {
      throw new Error('read part 1025')
    },
  })
  expect(await plainReply([user('u'), { role: 'assistant', content }], 1, true)).toEqual({
    ok: false,
    reason: 'limit',
  })
})

it('reply-parts 验收 11: wrapped destinations and image labels stay hidden, escaped delimiters and indented code stay literal', () => {
  expect(
    convertReply(
      [
        '[**caption**](\nhttps://hidden.invalid/a(b)\n) ![omit](image)end',
        '    return "**literal**"\n      + 2',
        'a \\* b &amp; `src/a_b.ts:42`',
      ],
      262144,
    ),
  ).toEqual({
    ok: true,
    text: 'caption end\n\nreturn "**literal**"\n  + 2\n\na * b & src/a_b.ts:42',
  })
})

it('reply-parts 验收 11 复现：链接名内的行内代码保留括号，表格里的竖线不带转义符', () => {
  expect(
    convertReply(
      ['[use `]` here](https://hidden.invalid)', '| A | B |\n| - | - |\n| `a\\|b` | `c` |'],
      262144,
    ),
  ).toEqual({ ok: true, text: 'use ] here\n\nA\tB\na|b\tc' })
})

it('reply-parts 验收 11 复现：引用和缩进围栏只取代码，保留代码自己的空格和后续段落', () => {
  const source = '>   ```ts\n>   const n = 1  \n>     return n\n>   ```\n\nEnd'
  expect(convertReply([source], 262144)).toEqual({
    ok: true,
    text: 'const n = 1  \n  return n\n\nEnd',
  })
})
