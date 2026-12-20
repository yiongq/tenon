/**
 * How a reply's thinking and tool calls gather into step groups, how each step closed, and what a
 * finished group's summary counts (stream-progress §步骤组). Data only: the words are the
 * catalogue's, drawn by the component.
 *
 * Live threads go through `chatEventSchema.parse` and the real reducer, stored ones through
 * `messageRowSchema.parse` and `threadFromRows`, so neither is fed a shape the app could not see.
 */
import { chatEventSchema, messageRowSchema, toolOutcomeViewSchema } from '@tenon-app/contracts'
import type {
  ChatEvent,
  MessageRowContract,
  RunEndReasonContract,
  ToolOutcomeViewContract,
} from '@tenon-app/contracts'
import { describe, expect, it } from 'vitest'
import {
  groupSummary,
  soleCall,
  stepGroupsOf,
  thoughtSeconds,
} from '../src/renderer/src/lib/step-groups.js'
import type { StepGroup, StepStatus, SummaryItem } from '../src/renderer/src/lib/step-groups.js'
import {
  EMPTY_THREAD,
  applyEvent,
  threadFromRows,
  withSentText,
} from '../src/renderer/src/runtime/thread-model.js'
import type { ThreadModel, ToolPart } from '../src/renderer/src/runtime/thread-model.js'

const SESSION = '0f1e2d3c-4b5a-4697-8899-aabbccddeeff'

type Body<T extends ChatEvent['type']> = Omit<Extract<ChatEvent, { type: T }>, 'sessionId' | 'type'>
type Pending = Parameters<typeof stepGroupsOf>[1]

function event<T extends ChatEvent['type']>(type: T, body: Body<T>): ChatEvent {
  return chatEventSchema.parse({ type, sessionId: SESSION, ...body })
}

const says = (messageId: string): ChatEvent => event('user-message', { messageId, queuedId: null })
const text = (delta: string): ChatEvent => event('text-delta', { delta })
const thinks = (delta: string): ChatEvent => event('thinking-delta', { delta })
const call = (callKey: string, name = 'Read', input: Record<string, unknown> = {}): ChatEvent =>
  event('tool-call', { callKey, providerToolCallId: `toolu_${callKey}`, name, input })
const closes = (callKey: string, closed: ToolOutcomeViewContract): ChatEvent =>
  event('tool-outcome', { callKey, providerToolCallId: `toolu_${callKey}`, ...closed })
const done = (endReason: RunEndReasonContract): ChatEvent =>
  event('done', { stopReason: 'end-turn', endReason })
const failed = (endReason?: RunEndReasonContract): ChatEvent =>
  event('error', { code: 'provider', ...(endReason === undefined ? {} : { endReason }) })

const COMPLETED: RunEndReasonContract = { code: 'completed' }
const PAUSED: RunEndReasonContract = { code: 'paused', waitingFor: 'approval' }
const PROVIDER_ERROR: RunEndReasonContract = {
  code: 'provider-error',
  providerId: 'anthropic',
  errorCode: 'server',
  providerReason: null,
  attempts: 3,
}

function view(over: Partial<ToolOutcomeViewContract> = {}): ToolOutcomeViewContract {
  return toolOutcomeViewSchema.parse({
    effect: 'read',
    state: 'completed',
    source: null,
    isError: false,
    output: '',
    ...over,
  })
}
const OK = view()

/** Only the fields the grouping reads; the rest of a card is the card's business. */
const card = (anchorCallKey: string, callKey = anchorCallKey): Pending =>
  ({ waitKind: 'approval', callKey, anchorCallKey }) as unknown as Pending
const question = (callKey: string): Pending =>
  ({ waitKind: 'question', callKey }) as unknown as Pending

class Live {
  model: ThreadModel = EMPTY_THREAD
  now = 1_000
  #ids = 0

  send(value: string): this {
    this.model = withSentText(this.model, value, `local-${String((this.#ids += 1))}`, this.now)
    return this
  }

  apply(...events: readonly ChatEvent[]): this {
    for (const next of events) {
      this.now += 10
      this.model = applyEvent(this.model, next, {
        now: this.now,
        nextId: () => `local-${String((this.#ids += 1))}`,
        queuedText: () => 'queued text',
      })
    }
    return this
  }

  groups(pending: Pending = null, running = true): StepGroup[] {
    return stepGroupsOf(this.model.turns, pending, running)
  }
}

const started = (): Live => new Live().send('go').apply(says('u1'))

/** A group as its steps, in order: 「思考」 or the call's key. */
const keys = (group: StepGroup): string[] =>
  group.steps.map((step) => (step.kind === 'thinking' ? 'thinking' : step.part.callKey))
const statuses = (group: StepGroup | undefined): StepStatus[] =>
  (group?.steps ?? []).flatMap((step) => (step.kind === 'tool' ? [step.status] : []))

function row(over: Partial<MessageRowContract>): MessageRowContract {
  return messageRowSchema.parse({
    sessionId: SESSION,
    messageId: 'm1',
    orderSeq: 1,
    role: 'assistant',
    status: 'complete',
    content: [],
    entryId: 1,
    createdAt: 1,
    updatedAt: 1,
    ...over,
  })
}

const request = (id: string, name: string, input: Record<string, unknown>) => ({
  type: 'tool-request' as const,
  id,
  name,
  input,
})

interface Call {
  readonly name?: string
  readonly input?: Record<string, unknown>
  readonly outcome: ToolOutcomeViewContract | null
}

/** One reply that made these calls, all closed, as a redraw reads it. */
function replied(calls: readonly Call[]): StepGroup {
  const rows = [
    row({
      content: calls.map((entry, i) => ({
        type: 'tool-request' as const,
        id: `t${String(i)}`,
        name: entry.name ?? 'Bash',
        input: entry.input ?? { command: `step ${String(i)}` },
      })),
      calls: calls.map((entry, i) => ({ callKey: `k${String(i)}`, outcome: entry.outcome })),
    }),
  ]
  const groups = stepGroupsOf(threadFromRows(rows).turns, null, false)
  expect(groups).toHaveLength(1)
  return groups[0] as StepGroup
}

const read = (path: string, over?: Partial<ToolOutcomeViewContract>): Call => ({
  name: 'Read',
  input: { file_path: path },
  outcome: view(over),
})
const FAILED = view({ isError: true })
const NOT_RUN = view({ state: 'not-run', source: 'user-rejected', isError: true })
const STOPPED = view({ state: 'aborted', source: 'stopped', isError: true })
const BLOCKED = view({ state: 'not-run', source: 'policy', isError: true })
const UNCERTAIN = view({ state: 'uncertain', source: 'crashed', isError: true })
const c = (outcome: ToolOutcomeViewContract): Call => ({ outcome })
const ownOutput = (name = 'Read'): Call => ({
  name,
  input: { file_path: '/session/output.txt' },
  outcome: view({
    permission: { verdict: 'allow', code: 'own-output-read', facts: { toolName: name } },
  }),
})

/** The summary as short words: `read×2`, `lead:failed:k0`, `more:failed×1`, `=stopped×1`. */
function brief(items: readonly SummaryItem[]): string[] {
  return items.map((item) => {
    switch (item.kind) {
      case 'done':
        return `${item.key}×${String(item.count)}`
      case 'lead':
        return `lead:${item.key}:${item.step.callKey}`
      case 'more':
        return `more:${item.key}×${String(item.count)}`
      case 'category':
        return `category:${item.key}`
      case 'outcome':
        return `=${item.key}×${String(item.count)}`
    }
  })
}

describe('stream-progress 验收 1: 分组边界', () => {
  it('gathers thinking and calls across replies into one group, drawn in the first reply', () => {
    const d = started().apply(
      thinks('hm'),
      call('a'),
      call('b'),
      closes('a', OK),
      closes('b', OK),
      thinks('again'),
      call('c'),
    )
    expect(d.model.turns).toHaveLength(3)
    const groups = d.groups()
    expect(groups.map(keys)).toEqual([['thinking', 'a', 'b', 'thinking', 'c']])
    expect(groups[0]?.firstTurnId).toBe(d.model.turns[1]?.id)
  })

  it('names a group by its first call, or by the reply and place of its first thinking', () => {
    const d = started().apply(call('a'), closes('a', OK), text('So.'), thinks('hm'), call('b'))
    const [first, second] = d.groups()
    expect(first?.key).toBe('a')
    expect(second?.key).toContain(second?.firstTurnId)
    const before = second?.key
    d.apply(closes('b', OK), thinks('more'))
    expect(d.groups()[1]?.key).toBe(before)
    // Two groups one reply opens with thinking still have names of their own.
    const twice = started().apply(thinks('hm'), text('So.'), thinks('and'), call('a'))
    expect(new Set(twice.groups().map((group) => group.key)).size).toBe(2)
  })

  it('is cut by text, and not by blank text or blank thinking', () => {
    const cut = started().apply(call('a'), closes('a', OK), text('Found it.'), call('b'))
    expect(cut.groups().map(keys)).toEqual([['a'], ['b']])
    const blank = started().apply(
      call('a'),
      closes('a', OK),
      text(' \n'),
      thinks('  \n'),
      call('b'),
    )
    expect(blank.groups().map(keys)).toEqual([['a', 'b']])
  })

  it('question-cards 验收 2 · is cut by a question, whose own call is in no group', () => {
    const d = started().apply(
      call('a'),
      closes('a', OK),
      call('q', 'AskUserQuestion'),
      closes('q', OK),
      call('b'),
    )
    expect(d.groups().map(keys)).toEqual([['a'], ['b']])
    expect(d.groups().map((group) => group.state)).toEqual(['done', 'running'])
  })

  it('is cut by a user message, and is finished once one follows it', () => {
    const d = started().apply(call('a'), closes('a', OK))
    expect(d.groups()[0]?.state).toBe('running')
    d.apply(event('user-message', { messageId: 'u2', queuedId: 'queued-1' }))
    expect(d.model.turns.at(-1)?.role).toBe('user')
    expect(d.groups().map((group) => group.state)).toEqual(['done'])
    d.apply(call('b'))
    expect(d.groups().map(keys)).toEqual([['a'], ['b']])
  })

  it('is not cut by a reply typed at a question, which is not drawn', () => {
    const d = started().apply(call('a'), closes('a', OK))
    d.model = withSentText(d.model, 'typed', 'typed-1', d.now, true)
    expect(d.groups()[0]?.state).toBe('running')
  })

  it.each([
    ['an error that names no end reason', failed()],
    ['an error with an end reason', failed(PROVIDER_ERROR)],
    ['a completed Run', done(COMPLETED)],
  ])('is cut where a live Run ended: %s', (_name, end) => {
    const d = started().apply(call('a'), closes('a', OK), end)
    // 「继续」: a new Run is going and has drawn nothing yet. The old group stays finished.
    expect(d.groups().map((group) => group.state)).toEqual(['done'])
    d.apply(call('b'))
    expect(d.groups().map(keys)).toEqual([['a'], ['b']])
  })

  it('is not cut where a Run paused for an approval and another went on', () => {
    const d = started().apply(call('a', 'Bash'), done(PAUSED))
    expect(d.groups(card('a'), false).map((group) => group.state)).toEqual(['waiting'])
    d.apply(closes('a', OK), call('b'), closes('b', OK))
    const groups = d.groups()
    expect(groups.map(keys)).toEqual([['a', 'b']])
    expect(groups[0]?.firstTurnId).toBe(d.model.turns[1]?.id)
  })

  it('question-cards 验收 2 · puts a batch’s later call in a group of its own after the question, waiting on its card', () => {
    const d = started().apply(call('q', 'AskUserQuestion'), call('b', 'Bash'), done(PAUSED))
    expect(d.groups(question('q'), false)).toEqual([])
    // Before the question has been read back, nothing is drawn for the call behind it either.
    expect(d.groups(null, false)).toEqual([])
    d.apply(closes('q', OK))
    expect(d.groups().map(keys)).toEqual([['b']])
    d.apply(done(PAUSED))
    const [group] = d.groups(card('b'), false)
    expect(group?.state).toBe('waiting')
    expect(statuses(group)).toEqual(['waiting'])
  })
})

describe('stream-progress 组的状态与排队的步骤', () => {
  it('stays in progress between two calls, and until a paused Run’s card has been read', () => {
    const d = started().apply(call('a', 'Bash'), closes('a', OK))
    expect(d.groups()[0]?.state).toBe('running')
    d.apply(call('b', 'Bash'), done(PAUSED))
    const [group] = d.groups(null, false)
    expect(group?.state).toBe('running')
    expect(groupSummary(group as StepGroup)).toEqual([])
  })

  it('is finished once text follows, and once no Run is going', () => {
    const d = started().apply(call('a'), closes('a', OK))
    expect(d.groups(null, false)[0]?.state).toBe('done')
    d.apply(text('So:'))
    expect(d.groups()[0]?.state).toBe('done')
  })

  it('takes a call its Run left open when it ended as one that may have run, until it closes', () => {
    const d = started().apply(call('a', 'Bash'), call('b', 'Bash'), failed())
    const [group] = d.groups(null, false)
    expect(group?.state).toBe('done')
    expect(statuses(group)).toEqual(['uncertain', 'uncertain'])
    // The kernel's own closure, written later, is the one that counts.
    d.apply(closes('a', OK), closes('b', NOT_RUN))
    expect(statuses(d.groups(null, false)[0])).toEqual(['done', 'not-run'])
  })

  it('takes it the same way when the Run that broke off is the one its approval started', () => {
    const d = started().apply(call('a', 'Bash'), done(PAUSED), failed())
    const groups = d.groups(null, false)
    expect(groups.map((group) => group.state)).toEqual(['done'])
    expect(statuses(groups[0])).toEqual(['uncertain'])
    // A card still waiting on it says more than an earlier end does.
    expect(statuses(d.groups(card('a'), false)[0])).toEqual(['waiting'])
  })

  it('takes only the Run that broke off, not one that ended well before it', () => {
    const d = started()
      .apply(call('a'), closes('a', OK), done(COMPLETED))
      .send('again')
      .apply(says('u2'), call('b', 'Bash'), failed())
    const groups = d.groups(null, false)
    expect(groups.at(-1)?.state).toBe('done')
    expect(statuses(groups.at(-1))).toEqual(['uncertain'])
  })

  it('keeps a call the broken Run left as one that may have run when the next Run waits on another card', () => {
    const d = started().apply(call('a', 'Bash'), failed(), call('z', 'Bash'), done(PAUSED))
    const groups = d.groups(card('z'), false)
    expect(groups.map((group) => group.state)).toEqual(['done', 'waiting'])
    expect(groups.map(statuses)).toEqual([['uncertain'], ['waiting']])
  })

  it('keeps a redrawn group with only a queued call in progress, with no summary', () => {
    const rows = [
      row({
        content: [
          request('t0', 'Read', { file_path: '/a' }),
          { type: 'text', text: 'and then' },
          {
            type: 'thinking',
            text: 'hm',
            signature: 's',
            provider: 'anthropic',
            providerModel: 'claude-x',
          },
          request('t1', 'Bash', { command: 'x' }),
        ],
        calls: [
          { callKey: 'a', outcome: null },
          { callKey: 'b', outcome: null },
        ],
      }),
    ]
    const groups = stepGroupsOf(threadFromRows(rows).turns, null, false)
    expect(groups.map((group) => group.state)).toEqual(['running', 'running'])
    expect(groupSummary(groups[1] as StepGroup)).toEqual([])
  })

  it('queues what is behind the first open call of a batch, and only that', () => {
    const d = started().apply(call('a'), call('b', 'Bash'), call('c', 'Bash'), call('d', 'Bash'))
    expect(statuses(d.groups()[0])).toEqual(['running', 'queued', 'queued', 'queued'])
    d.apply(closes('a', OK), done(PAUSED))
    expect(statuses(d.groups(card('b'), false)[0])).toEqual(['done', 'waiting', 'queued', 'queued'])
    // Allowed, the card gone, and the next not its turn yet: still no row for what is behind.
    expect(statuses(d.groups(null, true)[0])).toEqual(['done', 'running', 'queued', 'queued'])
    // A later one that already closed is drawn.
    d.apply(closes('c', OK))
    expect(statuses(d.groups(null, true)[0])).toEqual(['done', 'running', 'done', 'queued'])
  })

  it('counts what is behind from the call the card hangs on, not from an earlier open one', () => {
    const d = started().apply(call('a'), call('b', 'Bash'), call('c', 'Bash'), done(PAUSED))
    expect(statuses(d.groups(card('b'), false)[0])).toEqual(['running', 'waiting', 'queued'])
  })

  it('places a sub-agent’s card on the Agent call it hangs on, with the root’s batch behind it', () => {
    const d = started().apply(call('agent', 'Agent'), call('b', 'Bash'), done(PAUSED))
    const [group] = d.groups(card('agent', 'child-call'), false)
    expect(group?.state).toBe('waiting')
    expect(statuses(group)).toEqual(['waiting', 'queued'])
  })

  it('counts time from the group’s first step, within the Run that is going', () => {
    const d = started().apply(call('a'))
    const first = d.now
    d.apply(closes('a', OK), call('b'))
    expect(d.groups()[0]?.startedAt).toBe(first)
    const thinking = started().apply(thinks('hm'))
    const began = thinking.now
    thinking.apply(thinks('more'), call('a'))
    expect(thinking.groups()[0]?.startedAt).toBe(began)
  })

  it('has no start of its own after an approval, so the wait is not counted, nor when redrawn', () => {
    const d = started().apply(call('a', 'Bash'), done(PAUSED))
    // The new Run runs the allowed call and has written nothing yet.
    expect(d.groups()[0]?.state).toBe('running')
    expect(d.groups()[0]?.startedAt).toBeNull()
    d.apply(closes('a', OK), call('b'))
    expect(d.groups()[0]?.startedAt).toBeNull()
    expect(replied([read('/a')]).startedAt).toBeNull()
  })
})

describe('stream-progress 验收 4: 小结按类计数', () => {
  const EDIT = (path: string, name = 'Edit'): Call => ({
    name,
    input: { file_path: path },
    outcome: view({ effect: 'write' }),
  })
  const of = (name: string): Call => ({ name, outcome: OK })

  it('lists every kind in the table’s order, whatever order the calls came in', () => {
    const group = replied([
      of('Agent'),
      of('mcp__github__list_issues'),
      of('WebFetch'),
      of('WebSearch'),
      of('Bash'),
      { ...EDIT('/gone'), name: 'Delete' },
      EDIT('/a', 'Write'),
      of('Grep'),
      of('Glob'),
      read('/r'),
    ])
    expect(brief(groupSummary(group))).toEqual([
      'read×1',
      'search×2',
      'edit×1',
      'delete×1',
      'command×1',
      'network×2',
      'connector×1',
      'agent×1',
    ])
  })

  it('counts files read and changed by path, and everything else by call', () => {
    expect(brief(groupSummary(replied([read('/a'), read('/a'), read('/b')])))).toEqual(['read×2'])
    expect(brief(groupSummary(replied([EDIT('/a'), EDIT('/a', 'Write')])))).toEqual(['edit×1'])
    expect(brief(groupSummary(replied([of('Grep'), of('Grep')])))).toEqual(['search×2'])
    expect(brief(groupSummary(replied([of('Bash'), of('Bash')])))).toEqual(['command×2'])
  })

  it('counts only the calls that went through', () => {
    const group = replied([read('/a'), read('/b', { isError: true })])
    expect(brief(groupSummary(group))).toEqual(['read×1', '=failed×1'])
  })

  it('leaves out reading back its own output, and names reading only when that is all there is', () => {
    expect(brief(groupSummary(replied([ownOutput(), of('Bash')])))).toEqual(['command×1'])
    expect(brief(groupSummary(replied([ownOutput(), ownOutput()])))).toEqual(['category:read'])
    expect(brief(groupSummary(replied([ownOutput('Grep')])))).toEqual(['category:read'])
  })
})

type Source = NonNullable<ToolOutcomeViewContract['source']>
type ByState = Readonly<Record<'not-run' | 'aborted' | 'completed', StepStatus>>
const always = (status: StepStatus): ByState => ({
  'not-run': status,
  aborted: status,
  completed: status,
})

describe('stream-progress 验收 5: 没做成写成字', () => {
  const endedRun: ByState = { 'not-run': 'not-run', aborted: 'failed', completed: 'failed' }
  const stopping: ByState = { 'not-run': 'not-run', aborted: 'stopped', completed: 'stopped' }
  // Keyed by the contract's own union: a code added there has to be placed here.
  const EXPECTED: Readonly<Record<Source, ByState>> = {
    policy: always('blocked'),
    'user-disabled': always('blocked'),
    protected: always('blocked'),
    inspector: always('blocked'),
    sandbox: always('blocked'),
    'user-rejected': always('not-run'),
    superseded: { 'not-run': 'not-run', aborted: 'stopped', completed: 'not-run' },
    'step-limit': always('not-run'),
    'blocked-repeatedly': always('not-run'),
    stopped: stopping,
    'app-exit': stopping,
    'output-truncated': endedRun,
    'no-progress': endedRun,
    'usage-limit': endedRun,
    'content-filter': endedRun,
    'provider-error': endedRun,
    'timed-out': always('failed'),
    'connector-unauthorized': always('failed'),
    'tool-unavailable': always('failed'),
    'invalid-input': always('failed'),
    crashed: always('failed'),
    repair: always('failed'),
    'no-preference': always('failed'),
    unanswered: always('failed'),
    'typed-answer': always('failed'),
  }
  const statusOf = (over: Partial<ToolOutcomeViewContract>): StepStatus | undefined =>
    statuses(replied([{ outcome: view(over) }]))[0]

  it.each(Object.entries(EXPECTED) as Array<[Source, ByState]>)('closes by %s', (source, by) => {
    for (const state of ['not-run', 'aborted', 'completed'] as const) {
      expect([state, statusOf({ state, source, isError: true })]).toEqual([state, by[state]])
    }
    expect(statusOf({ state: 'uncertain', source, isError: true })).toBe('uncertain')
  })

  it('reads a call with no source by how far it got and whether it reported an error', () => {
    expect(statusOf({})).toBe('done')
    expect(statusOf({ isError: true })).toBe('failed')
    expect(statusOf({ state: 'not-run' })).toBe('not-run')
    expect(statusOf({ state: 'uncertain' })).toBe('uncertain')
  })

  const target = { type: 'command' as const, command: 'pnpm test', cwd: '/w' }
  it.each([
    ['allowed', {}, 'done'],
    ['allowed', { isError: true }, 'failed'],
    ['allowed', { state: 'uncertain', source: 'crashed' }, 'uncertain'],
    ['denied', { state: 'not-run', source: 'user-rejected' }, 'not-run'],
    ['cancelled-by-stop', { state: 'not-run', source: 'stopped' }, 'not-run'],
    ['superseded', { state: 'not-run', source: 'superseded' }, 'not-run'],
    ['tool-unavailable', { state: 'not-run', source: 'tool-unavailable' }, 'failed'],
    // The card's answer decides by itself, whatever the closure beside it says.
    ['denied', { isError: true }, 'not-run'],
    ['cancelled-by-stop', { isError: true }, 'not-run'],
    ['superseded', { isError: true }, 'not-run'],
    ['denied-on-rejudge', { state: 'not-run', source: 'policy' }, 'blocked'],
    ['denied-on-rejudge', { state: 'not-run' }, 'blocked'],
  ] as const)('closes by its card: %s %o', (outcome, over, expected) => {
    const approval = { outcome, scope: null, target } as ToolOutcomeViewContract['approval'] & {}
    expect(statusOf({ ...over, approval })).toBe(expected)
  })

  it('takes a command that went through with only observed violations as done', () => {
    const observed = {
      kind: 'fs' as const,
      target: null,
      release: null,
      protected: false,
      observed: true,
    }
    expect(statusOf({ sandbox: { violations: [observed], more: 0, anyProtected: false } })).toBe(
      'done',
    )
  })

  it.each<[string, Call[], string[]]>([
    [
      'something went through: what did not comes after it, in the fixed order',
      [c(UNCERTAIN), c(NOT_RUN), c(STOPPED), c(BLOCKED), c(FAILED), c(FAILED), read('/a')],
      ['read×1', '=failed×2', '=blocked×1', '=stopped×1', '=not-run×1', '=uncertain×1'],
    ],
    ['one failed, one never ran', [c(FAILED), c(NOT_RUN)], ['lead:failed:k0', '=not-run×1']],
    ['two failed', [c(FAILED), c(FAILED)], ['lead:failed:k0', 'more:failed×1']],
    [
      'the failed one is named wherever it stands',
      [c(STOPPED), c(FAILED), c(FAILED), c(NOT_RUN)],
      ['lead:failed:k1', 'more:failed×1', '=stopped×1', '=not-run×1'],
    ],
    ['two never ran', [c(NOT_RUN), c(NOT_RUN)], ['lead:not-run:k0', 'more:not-run×1']],
    ['one never ran', [c(NOT_RUN)], ['lead:not-run:k0']],
    [
      'one stopped, one never ran',
      [c(STOPPED), c(NOT_RUN)],
      ['category:command', '=stopped×1', '=not-run×1'],
    ],
    [
      'neither done nor failed: the kinds, in the table’s order',
      [c(BLOCKED), { name: 'WebFetch', outcome: UNCERTAIN }, { name: 'Read', outcome: BLOCKED }],
      ['category:read', 'category:command', 'category:network', '=blocked×2', '=uncertain×1'],
    ],
    [
      'read back its own output, then refused: the refused call is the one named',
      [ownOutput(), c(NOT_RUN)],
      ['lead:not-run:k1'],
    ],
    [
      'read back its own output, then stopped: only the stopped call’s kind',
      [ownOutput(), c(STOPPED)],
      ['category:command', '=stopped×1'],
    ],
  ])('%s', (_name, calls, expected) => {
    expect(brief(groupSummary(replied(calls)))).toEqual(expected)
  })

  it('accounts for every step that did not go through, whatever the mix', () => {
    const kinds = [OK, FAILED, BLOCKED, STOPPED, NOT_RUN, UNCERTAIN]
    const mixes = (n: number): ToolOutcomeViewContract[][] =>
      n === 0 ? [[]] : mixes(n - 1).flatMap((mix) => kinds.map((kind) => mix.concat(kind)))
    for (const mix of [1, 2, 3, 4].flatMap(mixes)) {
      const items = groupSummary(replied(mix.map(c)))
      const told = items.reduce((sum, item) => {
        if (item.kind === 'lead') return sum + 1
        return item.kind === 'more' || item.kind === 'outcome' ? sum + item.count : sum
      }, 0)
      expect(told).toBe(mix.filter((kind) => kind !== OK).length)
      expect(items.length).toBeGreaterThan(0)
    }
  })
})

describe('stream-progress 验收 6: 只有思考的组', () => {
  it('adds up its thinking, whole seconds, at least one', () => {
    const d = started()
    d.apply(thinks('a'))
    d.now += 1_980
    d.apply(thinks('b'), text(' '))
    d.now += 5_000
    d.apply(thinks('c'))
    d.now += 1_600
    d.apply(thinks('d'))
    const [group] = d.groups(null, false)
    // 1990 ms and 1610 ms: rounded down once, over the sum, and the gap between them is not thinking.
    expect(thoughtSeconds(group as StepGroup)).toBe(3)
    expect(groupSummary(group as StepGroup)).toEqual([])
    const quick = started().apply(thinks('a')).groups(null, false)[0]
    expect(thoughtSeconds(quick as StepGroup)).toBe(1)
  })

  it('has no seconds when it is redrawn', () => {
    const thought = { signature: 's', provider: 'anthropic', providerModel: 'claude-x' }
    const rows = [row({ content: [{ type: 'thinking', text: 'why', ...thought }] })]
    const [group] = stepGroupsOf(threadFromRows(rows).turns, null, false)
    expect(group?.steps).toHaveLength(1)
    expect(thoughtSeconds(group as StepGroup)).toBeNull()
  })

  it('knows a group of one call, with or without thinking, from one of several', () => {
    const one = started().apply(thinks('hm'), call('a'), closes('a', FAILED), done(COMPLETED))
    const [group] = one.groups(null, false)
    expect(soleCall(group as StepGroup)).toMatchObject({
      part: { callKey: 'a' },
      status: 'failed',
    })
    expect(soleCall(replied([read('/a'), read('/a')]))).toBeNull()
    const none = started().apply(thinks('hm')).groups(null, false)[0]
    expect(soleCall(none as StepGroup)).toBeNull()
    expect(thoughtSeconds(replied([read('/a')]))).toBeNull()
  })
})

describe('stream-progress 验收 11（数据部分）: live 与重画一致', () => {
  it('groups and counts a stored conversation as it did live', () => {
    const denied = view({ state: 'not-run', source: 'inspector', isError: true })
    const thought = { signature: 's', provider: 'anthropic', providerModel: 'claude-x' }
    const d = started().apply(
      thinks('why'),
      call('a', 'Read', { file_path: '/a' }),
      call('b', 'Bash', { command: 'pnpm test' }),
      closes('a', OK),
      done(PAUSED),
      closes('b', OK),
      call('c', 'Bash', { command: 'curl x' }),
      closes('c', denied),
      text('Half way.'),
      call('e', 'Edit', { file_path: '/a' }),
      closes('e', FAILED),
      text('Done.'),
      done(COMPLETED),
    )
    const stored = threadFromRows([
      row({ messageId: 'u1', role: 'user', content: [{ type: 'text', text: 'go' }] }),
      row({
        messageId: 'm1',
        content: [
          { type: 'thinking', text: 'why', ...thought },
          request('t1', 'Read', { file_path: '/a' }),
          request('t2', 'Bash', { command: 'pnpm test' }),
        ],
        calls: [
          { callKey: 'a', outcome: OK },
          { callKey: 'b', outcome: OK },
        ],
      }),
      row({
        messageId: 'm2',
        content: [request('t3', 'Bash', { command: 'curl x' })],
        calls: [{ callKey: 'c', outcome: denied }],
      }),
      row({
        messageId: 'm3',
        content: [{ type: 'text', text: 'Half way.' }, request('t4', 'Edit', { file_path: '/a' })],
        calls: [{ callKey: 'e', outcome: FAILED }],
      }),
      row({ messageId: 'm4', content: [{ type: 'text', text: 'Done.' }] }),
    ])
    const drawn = (groups: readonly StepGroup[]) =>
      groups.map((group) => ({
        steps: keys(group),
        statuses: statuses(group),
        state: group.state,
        summary: brief(groupSummary(group)),
      }))
    const live = drawn(d.groups(null, false))
    expect(live).toEqual([
      {
        steps: ['thinking', 'a', 'b', 'c'],
        statuses: ['done', 'done', 'blocked'],
        state: 'done',
        summary: ['read×1', 'command×1', '=blocked×1'],
      },
      { steps: ['e'], statuses: ['failed'], state: 'done', summary: ['lead:failed:e'] },
    ])
    expect(drawn(stepGroupsOf(stored.turns, null, false))).toEqual(live)
  })

  it('shows a card left open over a restart on the same step, with the same ones behind it', () => {
    const stored = threadFromRows([
      row({
        content: ['Bash', 'Bash'].map((name, i) => ({
          type: 'tool-request' as const,
          id: `t${String(i)}`,
          name,
          input: {},
        })),
        calls: [
          { callKey: 'a', outcome: null },
          { callKey: 'b', outcome: null },
        ],
      }),
    ])
    const [group] = stepGroupsOf(stored.turns, card('a'), false)
    expect(group?.state).toBe('waiting')
    expect(statuses(group)).toEqual(['waiting', 'queued'])
  })
})

describe('stream-progress 验收 32: 类别只看工具名', () => {
  it('counts a connector’s tool as a connector, whatever it says of itself', () => {
    // A `readOnlyHint` can reach the row only as the outcome's effect; names may pretend too.
    const names = ['mcp__files__Read', 'mcp__files__search', 'constructor', 'read']
    const group = replied(
      names.map((name) => ({
        name,
        input: { file_path: '/a', readOnlyHint: true },
        outcome: view({ effect: 'read', reversibility: 'revertible' }),
      })),
    )
    expect(brief(groupSummary(group))).toEqual(['connector×4'])
  })
})

const toolParts = (model: ThreadModel): ToolPart[] =>
  model.turns.flatMap((turn) => turn.parts.filter((part) => part.kind === 'tool'))

it('a live call says when this window heard of it; a stored one does not', () => {
  const d = started().apply(call('a'))
  const heard = d.now
  d.apply(closes('a', OK))
  expect(toolParts(d.model)[0]?.seenAt).toBe(heard)
  expect(
    toolParts(threadFromRows([row({ content: [request('t', 'Read', {})] })]))[0]?.seenAt,
  ).toBeNull()
})
