import { subagentElapsedFromTape } from '../../src/loop/subagent.js'
import { encodeOpenAIChat } from '../../src/provider/wire/openai-chat.js'
import { SPILL_PREVIEW_CHARS } from '../../src/loop/spill.js'
import { STOP_TERM_GRACE_MS } from '../../src/loop/limits.js'
import type { SessionEvent } from '../../src/loop/events.js'
import { expect, it } from 'vitest'
import { absolutePath, createMemoryHost, createMemoryTapeStore } from '../../src/index.js'
import type {
  MemoryHost,
  ModelInfo,
  StreamEvent,
  TapeEntry,
  ToolTablePayload,
} from '../../src/index.js'
import {
  createCounterIds,
  createScriptedProvider,
  createTestLoopPorts,
  createTestSessionService,
  scriptedTurn,
  stopEvent,
} from '../../src/testing/index.js'
import type { TestToolRegistry } from '../../src/testing/index.js'
import { fakeChild } from './support.js'
import type { FakeChild } from './support.js'
import { recorded } from '../tools/search-support.js'
const SESSION = '7c4e9a2e-6b3d-4a71-9f52-0c8de7a11b37'
const MODEL: ModelInfo = {
  id: 'child-model',
  providerId: 'anthropic',
  contextLimit: 200000,
  maxOutputTokens: 1024,
  reasoning: false,
  supportsToolCalling: true,
  supportsStreamingToolCalls: true,
  supportsVision: false,
  supportsCacheControl: false,
  thinkingPreservationFormat: 'drop',
  usageNeedsOptIn: false,
}
const usage = {
  inputTokens: 9,
  outputTokens: 4,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 0,
  final: true,
}
function call(name: string, input: Record<string, unknown>, id = 'tool1'): StreamEvent[] {
  return [
    { type: 'tool-call-start', index: 0, id, name },
    { type: 'tool-call-end', index: 0, id, name, input },
    { type: 'usage', usage },
    stopEvent('tool-use', 'tool_use'),
  ]
}
function harness(
  tokenLimit?: number,
  onEvent?: (event: SessionEvent) => void,
  agent: 'real' | 'fake' = 'real',
  o: { readonly host?: MemoryHost; readonly tools?: TestToolRegistry } = {},
) {
  const host = o.host ?? createMemoryHost()
  const store = createMemoryTapeStore({ identity: host.identity })
  const provider = createScriptedProvider({ models: [MODEL] })
  const loop = createTestLoopPorts({
    connector: { provider, model: MODEL },
    ...(onEvent === undefined ? {} : { onEvent }),
  })
  const logs: string[] = []
  const service = createTestSessionService(
    {
      host,
      tape: store,
      ids: createCounterIds(),
      connector: loop.connector,
      inspectors: [],
      protectedFiles: [],
      log: (line) => logs.push(line),
    },
    { tools: { ...o.tools, Agent: agent }, ...(tokenLimit === undefined ? {} : { tokenLimit }) },
  )
  service.bindLoop(loop)
  return { host, store, provider, loop, service, logs }
}
async function setup(h: ReturnType<typeof harness>) {
  await h.service.selectProfile({
    sessionId: SESSION,
    profile: 'cowork',
    dedicated: absolutePath('/work'),
  })
}
/** One parent reply: the Agent call `agent`, then a second call `sib` of the same batch. */
function agentThen(name: string, input: Record<string, unknown>): StreamEvent[] {
  return [
    { type: 'tool-call-start', index: 0, id: 'agent', name: 'Agent' },
    {
      type: 'tool-call-end',
      index: 0,
      id: 'agent',
      name: 'Agent',
      input: { description: 'child task', prompt: 'child work' },
    },
    { type: 'tool-call-start', index: 1, id: 'sib', name },
    { type: 'tool-call-end', index: 1, id: 'sib', name, input },
    { type: 'usage', usage },
    stopEvent('tool-use', 'tool_use'),
  ]
}
/** A call's `name` fact (its result or its outcome) by the provider's tool call id. */
function factOf(entries: readonly TapeEntry[], name: string, providerToolCallId: string) {
  return entries.find(
    (e) => e.name === name && e.payload['providerToolCallId'] === providerToolCallId,
  )?.payload
}
/** Each Run's end reason code, in Tape order. */
function runEnds(entries: readonly TapeEntry[]): string[] {
  return entries
    .filter((e) => e.name === 'execution/run_terminal')
    .map((e) => (e.payload['reason'] as { code: string }).code)
}
/** A tool table's tools by name and specHash. */
function toolKeys(table: ToolTablePayload): { name: string; specHash: string }[] {
  return table.tools.map((t) => ({ name: t.name, specHash: t.specHash }))
}
/** The same store and host under a new service: a restart, with `o.tools` beside the real Agent. */
function restarted(
  h: ReturnType<typeof harness>,
  start = 100,
  o: { readonly tools?: TestToolRegistry } = {},
) {
  const loop = createTestLoopPorts({ connector: { provider: h.provider, model: MODEL } })
  const service = createTestSessionService(
    {
      host: h.host,
      tape: h.store,
      ids: createCounterIds({ start }),
      connector: loop.connector,
      inspectors: [],
      protectedFiles: [],
    },
    { tools: { ...o.tools, Agent: 'real' } },
  )
  service.bindLoop(loop)
  return { loop, service }
}
it('runs a child under its parent lease and records one mechanical handoff with separate usage', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'check task', prompt: 'do child work' }))
  h.provider.script(scriptedTurn({ deltas: ['child answer'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent answer'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent task' })
  const end = await rootEnd(h.loop)
  expect(end.reason).toEqual({ code: 'completed' })
  expect(h.logs).toEqual([])
  expect(h.loop.leaseLog).toHaveLength(1)
  expect(h.loop.liveLease(SESSION)).toBeNull()
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const link = parent.find((e) => e.name === 'session/parent_link')!
  expect(link).toBeDefined()
  const childId = (link.payload['child'] as { sessionId: string }).sessionId
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  expect(child.find((e) => e.name === 'session/profile_set')?.payload).toMatchObject({
    profile: 'cowork',
    subagentOf: { sessionId: SESSION, linkKey: link.provenanceKey },
  })
  expect(child.some((e) => e.name === 'session/workspace_set')).toBe(false)
  const table = child.find((e) => e.name === 'view/tool_table')!.payload['tools'] as {
    name: string
  }[]
  expect(table.some((t) => t.name === 'Agent' || t.name === 'AskUserQuestion')).toBe(false)
  expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
    outcome: 'completed',
    finalReply: 'child answer',
  })
  expect(parent.findLast((e) => e.name === 'execution/run_terminal')?.payload['usage']).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ origin: 'subagent', requests: 1, inputTokens: 9 }),
    ]),
  )
})

// H9 for everyone (Revisions 31, owner 2026-10-01): a long handoff is the spill file's alone.
it('spills a long handoff: the Agent result and its handoff keep only the start', async () => {
  const h = harness()
  await setup(h)
  const reply = 'child evidence '.repeat(3000)
  h.provider.script(call('Agent', { description: 'review evidence', prompt: 'review the fixture' }))
  h.provider.script(scriptedTurn({ deltas: [reply], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent answer'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate review' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  expect(h.logs).toEqual([])

  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const result = parent.find((entry) => entry.name === 'tool/result' && entry.payload['handoff'])!
  expect(result.payload['handoff']).toMatchObject({
    outcome: 'completed',
    finalReply: reply.slice(0, SPILL_PREVIEW_CHARS),
    preview: 'spilled',
  })
  expect(result.payload['spill']).toMatchObject({
    bytes: expect.any(Number),
    sha256: expect.any(String),
  })
  const content = (result.payload['content'] as { type: string; text?: string }[])
    .map((block) => block.text ?? '')
    .join('')
  expect(content.length).toBeLessThan(SPILL_PREVIEW_CHARS + 500)
  expect(content).toContain('tool-output')
  expect(content).not.toContain(reply.slice(SPILL_PREVIEW_CHARS))

  const spill = result.payload['spill'] as { file: string }
  const spillPath = absolutePath(
    `${h.host.identity.profileDir}/tool-output/${SESSION}/${spill.file}`,
  )
  expect(await h.host.fs.readFile(spillPath, { encoding: 'utf8' })).toBe(reply)
  // No payload of the parent holds the reply; in the child, only its own assistant message does.
  const holding = (entries: readonly { name: string; payload: unknown }[]) =>
    entries.filter((e) => JSON.stringify(e.payload).includes(reply)).map((e) => e.name)
  expect(holding(parent)).toEqual([])
  const childId = (
    parent.find((e) => e.name === 'session/parent_link')!.payload['child'] as { sessionId: string }
  ).sessionId
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  expect(holding(child)).toEqual(['message/assistant'])
  // The row's expansion reads the same start, live and redrawn.
  const view = {
    outcome: 'completed',
    childEndReason: 'completed',
    childSessionId: childId,
    finalReply: reply.slice(0, SPILL_PREVIEW_CHARS),
    preview: 'spilled',
  }
  expect(
    h.loop.recorded.find((e) => e.type === 'tool-outcome' && e.outcome.handoff !== undefined),
  ).toMatchObject({ outcome: { handoff: view } })
  const rows = await h.service.listMessages({ sessionId: SESSION, limit: 100 })
  expect(rows.flatMap((row) => row.calls ?? []).map((c) => c.outcome?.handoff)).toContainEqual(view)
})

// `preview` marks a reply cut to its start (Revisions 31, §交接「长交接」). An Agent result past the
// threshold only by its call lines keeps its short reply whole and has no `preview`, so its row
// shows the result's content, the spill note, as any other spilled tool's row does.
it('spills a handoff long only by its call lines: the short reply stays whole, without preview', async () => {
  const h = harness()
  await setup(h)
  const content = 'unwritten evidence '.repeat(1700)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write the fixture' }))
  // The child's budget stops the Write before it is judged: the call's target is unresolved, with
  // the whole input in it.
  h.provider.script([
    { type: 'text-delta', index: 3, text: 'I could not finish.' },
    ...call('Write', { file_path: '/work/a', content }).map((event) =>
      event.type === 'usage'
        ? { type: 'usage' as const, usage: { ...usage, inputTokens: 500001 } }
        : event,
    ),
  ])
  h.provider.script(scriptedTurn({ deltas: ['parent answer'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate write' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  expect(h.logs).toEqual([])

  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const result = parent.find((entry) => entry.name === 'tool/result' && entry.payload['handoff'])!
  const handoff = result.payload['handoff'] as { calls: { target: string }[] }
  expect(handoff).toMatchObject({
    outcome: 'partial',
    childEndReason: 'usage-limit',
    finalReply: 'I could not finish.',
    calls: [{ toolName: 'Write', state: 'not-run', source: 'usage-limit' }],
  })
  expect(handoff.calls[0]!.target).toContain(content)
  expect(handoff).not.toHaveProperty('preview')
  expect(result.payload['spill']).toMatchObject({ bytes: expect.any(Number) })
  const output = (result.payload['content'] as { type: string; text?: string }[])
    .map((block) => block.text ?? '')
    .join('')
  expect(output).toContain('tool-output')
  // Live and redrawn, the view has no preview and its output is the spill note.
  const live = h.loop.recorded.find(
    (e) => e.type === 'tool-outcome' && e.outcome.handoff !== undefined,
  )
  expect(live).toMatchObject({ outcome: { output } })
  const rows = await h.service.listMessages({ sessionId: SESSION, limit: 100 })
  const redrawn = rows.flatMap((row) => row.calls ?? []).find((c) => c.outcome?.handoff)
  expect(redrawn?.outcome?.output).toBe(output)
  for (const view of [
    live?.type === 'tool-outcome' ? live.outcome.handoff : undefined,
    redrawn?.outcome?.handoff,
  ])
    expect(view).toEqual({
      outcome: 'partial',
      childEndReason: 'usage-limit',
      childSessionId: expect.any(String),
      finalReply: 'I could not finish.',
    })
})

it.each(['allow', 'deny'] as const)(
  'resumes the child on its own lease after %s and then collects in a parent Run',
  async (decision) => {
    const h = harness()
    await setup(h)
    h.provider.script(call('Agent', { description: 'write task', prompt: 'write a file' }))
    h.provider.script(call('Write', { file_path: '/work/a.txt', content: 'hello' }))
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent task' })
    expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
    const pending = await h.service.currentPending({ sessionId: SESSION })
    expect(pending?.waitKind).toBe('approval')
    if (pending?.waitKind !== 'approval') throw new Error('card missing')
    expect(pending.card.sessionId).not.toBe(SESSION)
    expect(pending.anchorCallKey).not.toBe(pending.callKey)
    h.provider.script(scriptedTurn({ deltas: ['child done'], usage }))
    h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
    expect(
      await h.service.answer({
        kind: 'approval',
        sessionId: pending.card.sessionId,
        requestId: pending.card.requestId,
        decision,
        origin: null,
      }),
    ).toEqual({ status: 'applied' })
    expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
    expect(h.logs).toEqual([])
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
      outcome: 'completed',
      finalReply: 'child done',
      calls: [
        {
          toolName: 'Write',
          state: decision === 'allow' ? 'completed' : 'not-run',
          source: decision === 'allow' ? null : 'user-rejected',
        },
      ],
    })
    expect(h.loop.leaseLog).toHaveLength(3)
    expect(h.loop.liveLease(SESSION)).toBeNull()
  },
)

// §原因码表 `user-rejected`: 子会话里只有被拒的那个记它，同批后续照常处理 — unlike the main session,
// where the rest of the batch takes the same code.
it('02 不变量 14: a rejected child card closes only that call; the rest of the child batch runs', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write then list' }))
  h.provider.script([
    { type: 'tool-call-start', index: 0, id: 'write', name: 'Write' },
    {
      type: 'tool-call-end',
      index: 0,
      id: 'write',
      name: 'Write',
      input: { file_path: '/work/a.txt', content: 'hello' },
    },
    { type: 'tool-call-start', index: 1, id: 'glob', name: 'Glob' },
    {
      type: 'tool-call-end',
      index: 1,
      id: 'glob',
      name: 'Glob',
      input: { pattern: '*.txt', path: '/work' },
    },
    { type: 'usage', usage },
    stopEvent('tool-use', 'tool_use'),
  ])
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent task' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('child card missing')
  const childId = pending.card.sessionId
  expect(childId).not.toBe(SESSION)
  h.provider.script(scriptedTurn({ deltas: ['child done'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
  expect(
    await h.service.answer({
      kind: 'approval',
      sessionId: childId,
      requestId: pending.card.requestId,
      decision: 'deny',
      origin: null,
    }),
  ).toEqual({ status: 'applied' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  // Only the Write is rejected; the Glob after it is judged, dispatched and run.
  expect(
    child
      .filter((e) => e.name === 'execution/tool_outcome')
      .map((e) => [e.payload['providerToolCallId'], e.payload['state'], e.payload['source']]),
  ).toEqual([
    ['write', 'not-run', 'user-rejected'],
    ['glob', 'completed', null],
  ])
  expect(factOf(child, 'execution/dispatch_committed', 'glob')).toBeDefined()
  // The child goes on to its next request, and neither session ends on the rejection.
  expect(h.provider.starts).toBe(4)
  expect(runEnds(child)).toEqual(['paused', 'completed'])
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(runEnds(parent)).toEqual(['paused', 'completed'])
  expect(factOf(parent, 'tool/result', 'tool1')?.['handoff']).toMatchObject({
    outcome: 'completed',
    childEndReason: 'completed',
    finalReply: 'child done',
    calls: [
      { toolName: 'Write', state: 'not-run', source: 'user-rejected' },
      { toolName: 'Glob', state: 'completed', source: null },
    ],
  })
  expect(h.logs).toEqual([])
})

it.each(['stop', 'supersede'] as const)(
  'closes a child approval and parent handoff before %s',
  async (action) => {
    const h = harness()
    await setup(h)
    h.provider.script(agentThen('Write', { file_path: '/work/b', content: 'y' }))
    h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    await rootEnd(h.loop)
    const stopped = action === 'stop' ? await h.service.stop({ rootSessionId: SESSION }) : null
    expect(stopped).toEqual(action === 'stop' ? { stopped: true } : null)
    if (action !== 'stop') {
      h.provider.script(scriptedTurn({ deltas: ['new answer'] }))
      await h.service.send({ sessionId: SESSION, origin: null, text: 'new request' })
      await rootEnd(h.loop)
    }
    expect(await h.service.currentPending({ sessionId: SESSION })).toBeNull()
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
      outcome: action === 'stop' ? 'aborted' : 'superseded',
      childEndReason: null,
      calls: [{ state: 'not-run', source: action === 'stop' ? 'stopped' : 'superseded' }],
    })
    // The parent side (§停止、新消息、退出与重启): the Agent call aborted and is_error, its batch's
    // later call not-run, both with the same source.
    const source = action === 'stop' ? 'stopped' : 'superseded'
    expect(factOf(parent, 'execution/tool_outcome', 'agent')).toMatchObject({
      state: 'aborted',
      source,
    })
    expect(factOf(parent, 'tool/result', 'agent')?.['isError']).toBe(true)
    expect(factOf(parent, 'execution/tool_outcome', 'sib')).toMatchObject({
      state: 'not-run',
      source,
    })
    expect(h.logs).toEqual([])
    expect(h.loop.liveLease(SESSION)).toBeNull()
  },
)

// 02 验收 53「在跑的命令先确认退出，再写收口」; §停止、新消息、退出与重启「点停止」: 子会话在跑：先杀掉在跑的
// 调用、进程确认退出之后再记录，子 Run 以 user-stopped 结束；父会话的 Agent 调用记 aborted、来源 stopped.
it('stops a child running a command: its closures and the parent handoff wait for the process to exit', async () => {
  const spawned: FakeChild[] = []
  let clock: MemoryHost | null = null
  const host = createMemoryHost({
    process: {
      spawn: () => {
        const fake = fakeChild(() => clock?.clock.now() ?? 0, 'hangs')
        spawned.push(fake)
        return Promise.resolve(fake.child)
      },
    },
  })
  clock = host
  const h = harness(undefined, undefined, 'real', { host, tools: { Bash: 'real' } })
  await setup(h)
  await h.host.fs.mkdirp(absolutePath('/work'))
  h.provider.script(call('Agent', { description: 'build task', prompt: 'run the build' }))
  h.provider.script(call('Bash', { command: 'make' }, 'bash'))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('child card missing')
  const childId = pending.card.sessionId
  await h.service.answer({
    kind: 'approval',
    sessionId: childId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  await expect.poll(() => spawned.length).toBe(1)
  const command = spawned[0]!
  command.write('building\n')
  // Every fact either session commits from the stop on, with the moment the process exits.
  const order: string[] = []
  const append = h.store.append.bind(h.store)
  h.store.append = async (batch) => {
    const written = await append(batch)
    for (const e of batch.entries)
      order.push(`${batch.sessionId === SESSION ? 'parent' : 'child'}:${e.name}`)
    return written
  }
  expect(await h.service.stop({ rootSessionId: SESSION })).toEqual({ stopped: true })
  await expect.poll(() => command.kills.map((kill) => kill.signal)).toEqual(['SIGTERM'])
  h.host.advance(STOP_TERM_GRACE_MS)
  await expect.poll(() => command.kills.map((kill) => kill.signal)).toEqual(['SIGTERM', 'SIGKILL'])
  // Killed, not yet confirmed gone: neither the child nor the parent has written anything.
  expect(order).toEqual([])
  order.push('EXITED')
  command.exit(null, 'SIGKILL')
  await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
  expect(
    order.filter(
      (name) =>
        name === 'EXITED' ||
        name.endsWith(':tool/result') ||
        name.endsWith(':execution/tool_outcome') ||
        name.endsWith(':execution/run_terminal'),
    ),
  ).toEqual([
    'EXITED',
    'child:tool/result',
    'child:execution/tool_outcome',
    'child:execution/run_terminal',
    'parent:tool/result',
    'parent:execution/tool_outcome',
  ])
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  expect(factOf(child, 'execution/tool_outcome', 'bash')).toMatchObject({
    state: 'aborted',
    source: 'stopped',
  })
  expect(child.findLast((e) => e.name === 'execution/run_terminal')?.payload['reason']).toEqual({
    code: 'user-stopped',
  })
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(factOf(parent, 'execution/tool_outcome', 'tool1')).toMatchObject({
    state: 'aborted',
    source: 'stopped',
  })
  expect(factOf(parent, 'tool/result', 'tool1')).toMatchObject({
    isError: true,
    handoff: {
      outcome: 'aborted',
      childEndReason: 'user-stopped',
      calls: [{ toolName: 'Bash', state: 'aborted', source: 'stopped' }],
    },
  })
  expect(h.logs).toEqual([])
})

async function childAwaitingConfirmation(decision: 'allow' | 'deny') {
  const h = harness()
  await setup(h)
  h.loop.connector.use({
    provider: h.provider,
    model: MODEL,
    endpointOrigin: 'http://localhost:11434',
  })
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('missing child card')
  const child = pending.card.sessionId
  const answer = () =>
    h.service.answer({
      kind: 'approval',
      sessionId: child,
      requestId: pending.card.requestId,
      decision,
      origin: null,
    })
  h.loop.connector.use({ provider: h.provider, model: MODEL })
  let generation = 1
  h.loop.connector.confirmationHost = () => ['connector.test', generation]
  const confirm = (sessionId: string) =>
    h.service.selectModel({
      sessionId,
      choice: { providerId: MODEL.providerId, modelId: MODEL.id, effort: null },
      confirmedHost: 'connector.test',
      confirmedGeneration: generation,
      origin: null,
    })
  return {
    h,
    child,
    answer,
    confirm,
    changeSettings: () => {
      generation++
    },
  }
}

it.each(['allow', 'deny'] as const)(
  '复现：model-switch-confirm 验收 2 子任务审批单独确认，根确认不可借用也不被消耗（%s）',
  async (decision) => {
    const { h, child, answer, confirm, changeSettings } = await childAwaitingConfirmation(decision)
    expect(await answer()).toEqual({ status: 'refused' })
    expect(await confirm(SESSION)).toEqual({ profile: 'cowork' })
    expect(await answer()).toEqual({ status: 'refused' })
    expect(h.provider.starts).toBe(2)
    expect(await confirm(child)).toEqual({ profile: 'cowork' })
    changeSettings()
    expect(await answer()).toEqual({ status: 'refused' })
    expect(h.provider.starts).toBe(2)
    expect(await confirm(SESSION)).toEqual({ profile: 'cowork' })
    expect(await confirm(child)).toEqual({ profile: 'cowork' })
    h.provider.script(scriptedTurn({ deltas: ['child done'], usage }))
    h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
    expect(await answer()).toEqual({ status: 'applied' })
    expect((await rootEnd(h.loop)).reason.code).toBe('completed')
    expect(h.provider.starts).toBe(4)
    const childFacts = (await h.store.readRange({ sessionId: child, limit: 1000 })).entries
    expect(childFacts.filter((e) => e.name === 'session/model_choice_set')).toEqual([])
    expect(childFacts.filter((e) => e.name === 'tool/result')).toHaveLength(1)
    expect(h.logs).toEqual([])
  },
)

it('复现：model-switch-confirm 验收 2 子会话获准后父会话另问，确认后只交接一次', async () => {
  const { h, child, answer, confirm } = await childAwaitingConfirmation('allow')
  expect(await answer()).toEqual({ status: 'refused' })
  await confirm(child)
  h.provider.script(scriptedTurn({ deltas: ['child done'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
  expect(await answer()).toEqual({ status: 'applied' })
  await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
  expect(h.provider.starts).toBe(3)
  expect(h.loop.recorded.at(-1)).toMatchObject({
    type: 'queue-held',
    sessionId: SESSION,
    host: 'connector.test',
  })
  await confirm(SESSION)
  await expect.poll(() => h.provider.starts).toBe(4)
  expect((await rootEnd(h.loop)).reason.code).toBe('completed')
  const entries = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(entries.filter((e) => e.name === 'tool/result')).toHaveLength(1)
  expect(h.logs).toEqual([])
})

it('复现：model-switch-confirm 验收 2 父会话等待交接确认时新消息排队，确认先交接再按序插入', async () => {
  const { h, child, answer, confirm } = await childAwaitingConfirmation('allow')
  expect(await answer()).toEqual({ status: 'refused' })
  await confirm(child)
  h.provider.script(scriptedTurn({ deltas: ['child done'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
  expect(await answer()).toEqual({ status: 'applied' })
  await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
  const send = (text: string) => h.service.send({ sessionId: SESSION, origin: null, text })
  const first = await send('first')
  if (!('queuedId' in first)) throw new Error('missing queued message')
  const second = await send('second')
  expect(
    await h.service.send({ sessionId: SESSION, origin: null, queuedId: first.queuedId }),
  ).toEqual(first)
  expect(h.loop.queued(SESSION).map((item) => item.text)).toEqual(['first', 'second'])
  expect(h.loop.recorded.at(-1)).toMatchObject({
    type: 'queue-held',
    sessionId: SESSION,
    host: 'connector.test',
    handoff: true,
  })
  expect(h.provider.starts).toBe(3)
  await confirm(SESSION)
  await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
  const entries = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const results = entries.filter((e) => e.name === 'tool/result')
  expect(results).toHaveLength(1)
  expect(results[0]!.payload['handoff']).toMatchObject({
    outcome: 'completed',
    finalReply: 'child done',
  })
  expect([first.status, second.status]).toEqual(['queued', 'queued'])
  const users = entries.filter((e) => e.name === 'message/user')
  expect(entries.indexOf(results[0]!)).toBeLessThan(entries.indexOf(users[1]!))
  expect(users.map((e) => e.payload['content'])).toEqual(
    ['parent', 'first', 'second'].map((text) => [{ type: 'text', text }]),
  )
  expect(h.provider.starts).toBe(4)
  expect(h.loop.queued(SESSION)).toEqual([])
  expect(h.logs).toEqual([])
})

it('model-switch-confirm 验收 2 子任务的确认不能跨重启，停止后旧确认不能生效', async () => {
  const { h, child, answer, confirm } = await childAwaitingConfirmation('allow')
  expect(await answer()).toEqual({ status: 'refused' })
  await confirm(child)
  const { service, loop } = restarted(h)
  loop.connector.confirmationHost = () => ['connector.test', 1]
  expect((await service.recover()).errors).toEqual([])
  const pending = await service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('missing child card')
  expect(
    await service.answer({
      kind: 'approval',
      sessionId: child,
      requestId: pending.card.requestId,
      decision: 'allow',
      origin: null,
    }),
  ).toEqual({ status: 'refused' })
  expect(await service.stop({ rootSessionId: SESSION })).toEqual({ stopped: true })
  await expect(
    service.selectModel({
      sessionId: child,
      origin: null,
      choice: { providerId: MODEL.providerId, modelId: MODEL.id, effort: null },
      confirmedHost: 'connector.test',
      confirmedGeneration: 1,
    }),
  ).rejects.toThrow('no matching child')
  expect(h.provider.starts).toBe(2)
})

it.each(['换模型', '换厂商'] as const)(
  'model-switch-confirm 验收 2 子任务确认后%s须重问，清空后旧页失效',
  async (change) => {
    const { h, child, answer, confirm } = await childAwaitingConfirmation('allow')
    expect(await answer()).toEqual({ status: 'refused' })
    await confirm(child)
    await h.service.selectModel({
      sessionId: SESSION,
      origin: null,
      choice: {
        providerId: change === '换厂商' ? 'openai' : MODEL.providerId,
        modelId: change === '换模型' ? 'other' : MODEL.id,
        effort: null,
      },
      confirmedHost: 'connector.test',
      confirmedGeneration: 1,
    })
    expect(await answer()).toEqual({ status: 'refused' })
    expect(h.provider.starts).toBe(2)
    await h.service.resetSession(SESSION)
    await expect(confirm(child)).rejects.toThrow('no matching child')
    expect(await h.service.currentPending({ sessionId: SESSION })).toBeNull()
  },
)

it('recovers a paused child before its parent and preserves the live Agent call', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  const loop = createTestLoopPorts({ connector: { provider: h.provider, model: MODEL } })
  const service = createTestSessionService(
    {
      host: h.host,
      tape: h.store,
      ids: createCounterIds({ start: 100 }),
      connector: loop.connector,
      inspectors: [],
      protectedFiles: [],
    },
    { tools: { Agent: 'real' } },
  )
  service.bindLoop(loop)
  expect((await service.recover()).errors).toEqual([])
  const pending = await service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('child card missing after restart')
  expect(pending.card.sessionId).not.toBe(SESSION)
  expect(
    (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries.some(
      (e) => e.name === 'tool/result',
    ),
  ).toBe(false)
  h.provider.script(scriptedTurn({ deltas: ['child resumed'] }))
  h.provider.script(scriptedTurn({ deltas: ['parent resumed'] }))
  await service.answer({
    kind: 'approval',
    sessionId: pending.card.sessionId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  expect((await rootEnd(loop)).reason).toEqual({ code: 'completed' })
  expect(loop.liveLease(SESSION)).toBeNull()
})

async function rootEnd(loop: ReturnType<typeof createTestLoopPorts>) {
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- drain child events before root terminal
    const event = await loop.runEnded()
    if (event.sessionId === SESSION) return event
  }
}

it('rechecks stop after a child own-lease completed terminal commits and sends no parent request', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('card missing')
  const append = h.store.append.bind(h.store)
  let stopped = false
  h.store.append = async (batch) => {
    const out = await append(batch)
    if (
      batch.sessionId === pending.card.sessionId &&
      batch.entries.some(
        (e) =>
          e.name === 'execution/run_terminal' &&
          (e.payload['reason'] as { code: string }).code === 'completed',
      )
    ) {
      stopped = (await h.service.stop({ rootSessionId: SESSION })).stopped
    }
    return out
  }
  h.provider.script(scriptedTurn({ deltas: ['committed child answer'], usage }))
  const before = h.provider.starts
  await h.service.answer({
    kind: 'approval',
    sessionId: pending.card.sessionId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  const end = await h.loop.runEnded()
  expect(end.sessionId).toBe(pending.card.sessionId)
  expect(stopped).toBe(true)
  expect(h.provider.starts - before).toBe(1)
  expect(h.loop.liveLease(SESSION)).toBeNull()
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
    outcome: 'aborted',
    childEndReason: 'completed',
    finalReply: 'committed child answer',
  })
  expect(parent.filter((e) => e.name === 'execution/run_started')).toHaveLength(1)
})

// Both ends a child commits (`completed`, and `partial` by its step limit), at both Agent sites:
// judged in the batch, and allowed on a card the tenant policy raised (layer 1 asks). 02's product
// never asks about Agent (spec 02 open question 15 leaves that card to 6b): its re-judgement finds
// no builtin executor and closes the call tool-unavailable. The test registry's fake Agent passes
// that re-judgement, and the resumed batch still runs the child, so the approved site is reached.
it.each([
  { end: 'completed', site: 'judged' },
  { end: 'step-limit', site: 'judged' },
  { end: 'completed', site: 'approved' },
  { end: 'step-limit', site: 'approved' },
] as const)(
  'rechecks stop before a borrowed-lease child handoff is written and hands off aborted (child $end, $site Agent)',
  async ({ end, site }) => {
    const h = harness(undefined, undefined, site === 'approved' ? 'fake' : 'real')
    await setup(h)
    if (site === 'approved')
      h.host.setPolicy({
        status: 'current',
        version: 'v1',
        snapshot: {
          tools: [{ policyId: 'p1', serverId: 'builtin', toolName: 'Agent', effect: 'ask' }],
        },
      })
    h.provider.script(call('Agent', { description: 'check task', prompt: 'child' }))
    if (end === 'completed')
      h.provider.script(scriptedTurn({ deltas: ['committed child answer'], usage }))
    else
      for (let i = 0; i < 31; i += 1)
        h.provider.script(call('Read', { file_path: `/work/file-${i}` }))
    let committed = false
    let stopped: boolean | null = null
    const append = h.store.append.bind(h.store)
    h.store.append = async (batch) => {
      const written = await append(batch)
      if (
        batch.sessionId !== SESSION &&
        batch.entries.some(
          (e) =>
            e.name === 'execution/run_terminal' &&
            (e.payload['reason'] as { code: string }).code === end,
        )
      )
        committed = true
      return written
    }
    // The parent Run's first read of its own Tape once the child handed off: past the child's own
    // re-check, before the parent's write of the handoff.
    const readRange = h.store.readRange.bind(h.store)
    h.store.readRange = async (q) => {
      if (committed && stopped === null && q.sessionId === SESSION)
        stopped = (await h.service.stop({ rootSessionId: SESSION })).stopped
      return readRange(q)
    }
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    let ended = await rootEnd(h.loop)
    if (site === 'approved') {
      // The Agent call's own card, in the parent: allowing it runs the child.
      const pending = await h.service.currentPending({ sessionId: SESSION })
      if (pending?.waitKind !== 'approval' || pending.card.sessionId !== SESSION)
        throw new Error(`no parent card; the Run ended ${JSON.stringify(ended.reason)}`)
      await h.service.answer({
        kind: 'approval',
        sessionId: SESSION,
        requestId: pending.card.requestId,
        decision: 'allow',
        origin: null,
      })
      ended = await rootEnd(h.loop)
    }
    expect(ended.reason).toEqual({ code: 'user-stopped' })
    expect(stopped).toBe(true)
    expect(h.provider.starts).toBe(end === 'completed' ? 2 : 32)
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(parent.find((e) => e.name === 'tool/result')?.payload).toMatchObject({
      isError: true,
      handoff: {
        outcome: 'aborted',
        childEndReason: end,
        ...(end === 'completed' ? { finalReply: 'committed child answer' } : {}),
      },
    })
    expect(parent.find((e) => e.name === 'execution/tool_outcome')?.payload).toMatchObject({
      state: 'aborted',
      source: 'stopped',
    })
    expect(parent.filter((e) => e.name === 'tool/result')).toHaveLength(1)
    expect(h.logs).toEqual([])
  },
)

it.each([false, true])(
  'stops during handoff spill without resuming the parent (own=%s)',
  async (own) => {
    const h = harness()
    await setup(h)
    const reply = 'completed child evidence '.repeat(2000)
    h.provider.script(call('Agent', { description: 'review task', prompt: 'review' }))
    if (own) h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
    else h.provider.script(scriptedTurn({ deltas: [reply], usage }))
    const write = h.host.fs.writeFile.bind(h.host.fs)
    let stopped: boolean | null = null
    h.host.fs.writeFile = async (path, bytes) => {
      await write(path, bytes)
      if (stopped === null && path.includes('/tool-output/')) {
        stopped = (await h.service.stop({ rootSessionId: SESSION })).stopped
      }
    }
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    if (own) {
      await rootEnd(h.loop)
      const pending = await h.service.currentPending({ sessionId: SESSION })
      if (pending?.waitKind !== 'approval') throw new Error('missing child card')
      h.provider.script(scriptedTurn({ deltas: [reply], usage }))
      await h.service.answer({
        kind: 'approval',
        sessionId: pending.card.sessionId,
        requestId: pending.card.requestId,
        decision: 'allow',
        origin: null,
      })
    }
    await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
    expect(stopped).toBe(true)
    expect(h.provider.starts).toBe(own ? 3 : 2)
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    // The aborted result is rebuilt under the name the first spill took, so its write is refused:
    // the reply keeps its start and nothing holds the rest (H9; Revisions 31).
    const result = parent.find((e) => e.name === 'tool/result')
    expect(result?.payload['handoff']).toMatchObject({
      outcome: 'aborted',
      childEndReason: 'completed',
      finalReply: reply.slice(0, SPILL_PREVIEW_CHARS),
      preview: 'unsaved',
    })
    expect(result?.payload['spill']).toBeUndefined()
    expect(parent.filter((e) => JSON.stringify(e.payload).includes(reply))).toEqual([])
    expect(parent.filter((e) => e.name === 'execution/run_started')).toHaveLength(1)
  },
)

it('keeps queued parent messages outside every child request until handoff is written', async () => {
  const h = harness()
  await setup(h)
  const stream = h.provider.stream.bind(h.provider)
  let queued = false
  h.provider.stream = (encoded, ctx) => {
    const original = stream(encoded, ctx)
    return (async function* () {
      for await (const event of original) {
        yield event
        if (!queued && event.type === 'text-delta' && event.text === 'child text') {
          queued = true
          expect(
            await h.service.send({ sessionId: SESSION, origin: null, text: 'PARENT_QUEUED_ONLY' }),
          ).toMatchObject({ status: 'queued' })
        }
      }
    })()
  }
  h.provider.script(call('Agent', { description: 'check task', prompt: 'child input' }))
  h.provider.script(scriptedTurn({ deltas: ['child text'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  expect(JSON.stringify(h.provider.requests[1]?.body)).not.toContain('PARENT_QUEUED_ONLY')
  expect(JSON.stringify(h.provider.requests[2]?.body)).toContain('PARENT_QUEUED_ONLY')
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const result = parent.find((e) => e.name === 'tool/result')!
  const queuedEntry = parent.find(
    (e) => e.name === 'message/user' && JSON.stringify(e.payload).includes('PARENT_QUEUED_ONLY'),
  )!
  expect(result.entryId).toBeLessThan(queuedEntry.entryId)
})

it('02 不变量 30 — refuses recursive Agent and AskUserQuestion calls without creating another child', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'check task', prompt: 'child input' }))
  h.provider.script(call('Agent', { description: 'nested task', prompt: 'nested' }, 'nested'))
  h.provider.script(call('AskUserQuestion', { questions: [] }, 'question'))
  h.provider.script(scriptedTurn({ deltas: ['child done'] }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'] }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const childId = (
    parent.find((e) => e.name === 'session/parent_link')!.payload['child'] as { sessionId: string }
  ).sessionId
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  expect(
    child.some((e) => e.name === 'session/parent_link' || e.name === 'tool/permission_decided'),
  ).toBe(false)
  expect(
    child.filter((e) => e.name === 'execution/tool_outcome').map((e) => e.payload['source']),
  ).toEqual(['tool-unavailable', 'tool-unavailable'])
})

// §会话、识别与工具集「工具表」: the parent's frozen text, less Agent and AskUserQuestion, less what is
// banned now. A ban lifted after the parent froze its table does not reach the child.
it('02 不变量 30: the child tool table is a subset of the parent table frozen for the same provider', async () => {
  const h = harness()
  h.host.setPolicy({
    status: 'current',
    version: 'no-grep',
    snapshot: {
      tools: [{ policyId: 'ban', serverId: 'builtin', toolName: 'Grep', effect: 'deny' }],
    },
  })
  await setup(h)
  h.provider.script(scriptedTurn({ deltas: ['first answer'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'first' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  h.host.setPolicy({ status: 'current', version: 'unrestricted', snapshot: { tools: [] } })
  h.provider.script(call('Agent', { description: 'search task', prompt: 'search the work' }))
  h.provider.script(call('Grep', { pattern: 'secret', path: '/work' }, 'grep'))
  h.provider.script(scriptedTurn({ deltas: ['child done'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const frozen = parent.filter((e) => e.name === 'view/tool_table')
  expect(frozen).toHaveLength(1)
  const parentTable = frozen[0]!.payload as unknown as ToolTablePayload
  expect(parentTable.tools.map((t) => t.name)).not.toContain('Grep')
  const link = parent.find((e) => e.name === 'session/parent_link')!
  const childId = (link.payload['child'] as { sessionId: string }).sessionId
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  const childTable = child.find((e) => e.name === 'view/tool_table')!
    .payload as unknown as ToolTablePayload
  expect(childTable.providerId).toBe(parentTable.providerId)
  // By name and specHash, every child tool is the parent's frozen one; nothing is banned now, so
  // the child has all of them but the two.
  expect(toolKeys(childTable)).toEqual(
    toolKeys(parentTable).filter((t) => t.name !== 'Agent' && t.name !== 'AskUserQuestion'),
  )
  expect(link.payload['tools']).toEqual(childTable.tools.map((t) => t.name))
  // The tool the parent's table left out is unavailable in the child: not judged, not dispatched.
  expect(factOf(child, 'execution/tool_outcome', 'grep')).toMatchObject({
    state: 'not-run',
    source: 'tool-unavailable',
  })
  expect(child.some((e) => e.name === 'execution/dispatch_committed')).toBe(false)
  expect(h.logs).toEqual([])
})

// §暂停、转发、排队与期限: 一棵会话树同一时刻最多一行待批、最多一个没结束的子会话; Agent 调用一律串行
// (H14), and the parent goes on only once a child has handed off (H5).
it('02 不变量 30: two Agent calls of one batch run one child at a time, each handed off before the next starts', async () => {
  const h = harness()
  await setup(h)
  // Each child's start, its Run's end and the parent's link and handoff, in commit order; and how
  // many children were started and not yet ended at once.
  const children: string[] = []
  const label = (sessionId: string): string => {
    if (sessionId === SESSION) return 'parent'
    if (!children.includes(sessionId)) children.push(sessionId)
    return `child${String(children.indexOf(sessionId) + 1)}`
  }
  const order: string[] = []
  let open = 0
  let mostOpen = 0
  const append = h.store.append.bind(h.store)
  h.store.append = async (batch) => {
    const written = await append(batch)
    const who = label(batch.sessionId)
    for (const e of batch.entries) {
      const child = who !== 'parent'
      const ends =
        e.name === 'execution/run_terminal' &&
        (e.payload['reason'] as { code: string }).code !== 'paused'
      if (child && e.name === 'session/start') open += 1
      if (child && ends) open -= 1
      mostOpen = Math.max(mostOpen, open)
      if (
        (child && (e.name === 'session/start' || ends)) ||
        (!child && e.name === 'session/parent_link') ||
        (!child && e.name === 'tool/result' && e.payload['handoff'] !== undefined)
      )
        order.push(`${who}:${e.name}`)
    }
    return written
  }
  h.provider.script([
    { type: 'tool-call-start', index: 0, id: 'first', name: 'Agent' },
    {
      type: 'tool-call-end',
      index: 0,
      id: 'first',
      name: 'Agent',
      input: { description: 'first task', prompt: 'first work' },
    },
    { type: 'tool-call-start', index: 1, id: 'second', name: 'Agent' },
    {
      type: 'tool-call-end',
      index: 1,
      id: 'second',
      name: 'Agent',
      input: { description: 'second task', prompt: 'second work' },
    },
    { type: 'usage', usage },
    stopEvent('tool-use', 'tool_use'),
  ])
  h.provider.script(scriptedTurn({ deltas: ['first child'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['second child'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  expect(order).toEqual([
    'parent:session/parent_link',
    'child1:session/start',
    'child1:execution/run_terminal',
    'parent:tool/result',
    'parent:session/parent_link',
    'child2:session/start',
    'child2:execution/run_terminal',
    'parent:tool/result',
  ])
  expect(mostOpen).toBe(1)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(factOf(parent, 'tool/result', 'first')?.['handoff']).toMatchObject({
    outcome: 'completed',
    finalReply: 'first child',
  })
  expect(factOf(parent, 'tool/result', 'second')?.['handoff']).toMatchObject({
    outcome: 'completed',
    finalReply: 'second child',
  })
  expect(h.logs).toEqual([])
})

it('02 不变量 30: a child card waiting beside an asking sibling is the tree’s one pending row', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(agentThen('Write', { file_path: '/work/b', content: 'y' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('child card missing')
  const childId = pending.card.sessionId
  // One row, the child's; the sibling, which would ask too, is not judged while the child waits.
  expect((await h.store.listPendingApprovals({ limit: 20 })).map((row) => row.sessionId)).toEqual([
    childId,
  ])
  let parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(factOf(parent, 'tool/permission_decided', 'sib')).toBeUndefined()
  h.provider.script(scriptedTurn({ deltas: ['child done'], usage }))
  await h.service.answer({
    kind: 'approval',
    sessionId: childId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'approval' })
  // Handed off, the sibling is judged and asks: still one row, now the parent's.
  expect((await h.store.listPendingApprovals({ limit: 20 })).map((row) => row.sessionId)).toEqual([
    SESSION,
  ])
  parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const handoff = parent.find((e) => e.name === 'tool/result' && e.payload['handoff'])!
  const decided = parent.find(
    (e) => e.name === 'tool/permission_decided' && e.payload['providerToolCallId'] === 'sib',
  )!
  expect(handoff.entryId).toBeLessThan(decided.entryId)
  expect(h.logs).toEqual([])
})

it('stops at the child deadline before another main request, preserving a partial handoff', async () => {
  const h = harness()
  await setup(h)
  const stream = h.provider.stream.bind(h.provider)
  h.provider.stream = (encoded, ctx) => {
    const source = stream(encoded, ctx)
    return (async function* () {
      for await (const event of source) {
        yield event
        if (event.type === 'text-delta' && event.text === 'advance child clock')
          h.host.advance(300000)
      }
    })()
  }
  h.provider.script(call('Agent', { description: 'check task', prompt: 'child' }))
  h.provider.script([
    { type: 'text-delta', index: 3, text: 'advance child clock' },
    ...call('Read', { file_path: '/work/a' }),
  ])
  h.provider.script(scriptedTurn({ deltas: ['parent after deadline'] }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  expect(h.provider.starts).toBe(3)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
    outcome: 'partial',
    childEndReason: 'time-limit',
  })
  expect(parent.find((e) => e.name === 'tool/result')?.payload['isError']).toBe(false)
})

it.each([
  { own: false, long: false },
  { own: true, long: false },
  { own: false, long: true },
  { own: true, long: true },
])(
  'recovers the child-terminal/parent-result crash gap (own=$own, long=$long)',
  async ({ own, long }) => {
    const h = harness()
    await setup(h)
    const reply = long ? 'child recovery evidence '.repeat(2000) : 'child final'
    const writeFile = h.host.fs.writeFile.bind(h.host.fs)
    // Borrowed lease: simulate a failed first spill, so recovery must create the full result.
    // Own lease: leave the pre-crash spill in place; recovery must refuse to overwrite it.
    let failFirstSpill = long && !own
    h.host.fs.writeFile = async (path, bytes) => {
      if (failFirstSpill && path.includes('/tool-output/')) {
        failFirstSpill = false
        throw new Error('first spill unavailable')
      }
      return writeFile(path, bytes)
    }
    h.provider.script(call('Agent', { description: 'check task', prompt: 'child' }))
    if (own) h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
    else h.provider.script(scriptedTurn({ deltas: [reply], usage }))
    const append = h.store.append.bind(h.store)
    const failed = Promise.withResolvers<void>()
    h.store.append = async (batch) => {
      if (
        batch.sessionId === SESSION &&
        batch.entries.some((e) => e.name === 'tool/result' && e.payload['handoff'] !== undefined)
      ) {
        failed.resolve()
        throw new Error('crash after child terminal')
      }
      return append(batch)
    }
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    if (own) {
      await rootEnd(h.loop)
      const pending = await h.service.currentPending({ sessionId: SESSION })
      if (pending?.waitKind !== 'approval') throw new Error('missing card')
      h.provider.script(scriptedTurn({ deltas: [reply], usage }))
      await h.service.answer({
        kind: 'approval',
        sessionId: pending.card.sessionId,
        requestId: pending.card.requestId,
        decision: 'allow',
        origin: null,
      })
    }
    await failed.promise
    // Let the failed mailbox task release its lease before simulating a fresh process.
    await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
    h.store.append = append
    const loop = createTestLoopPorts({ connector: { provider: h.provider, model: MODEL } })
    const service = createTestSessionService(
      {
        host: h.host,
        tape: h.store,
        ids: createCounterIds({ start: 100 }),
        connector: loop.connector,
        inspectors: [],
        protectedFiles: [],
      },
      { tools: { Agent: 'real' } },
    )
    service.bindLoop(loop)
    const starts = h.provider.starts
    expect((await service.recover()).errors).toEqual([])
    expect(h.provider.starts).toBe(starts)
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    // A long reply keeps its start: `spilled` when recovery wrote the file, `unsaved` when the
    // pre-crash file took its name (H9; Revisions 31).
    expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
      outcome: 'uncertain',
      childEndReason: 'completed',
      finalReply: long ? reply.slice(0, SPILL_PREVIEW_CHARS) : reply,
      ...(long ? { preview: own ? 'unsaved' : 'spilled' } : {}),
    })
    expect(parent.some((e) => JSON.stringify(e.payload).includes(reply))).toBe(!long)
    expect(parent.find((e) => e.name === 'execution/tool_outcome')?.payload).toMatchObject({
      state: 'uncertain',
      source: 'crashed',
    })
    const result = parent.find((e) => e.name === 'tool/result')!
    const content = result.payload['content'] as { type: string; text: string }[]
    expect(result.payload['isError']).toBe(true)
    expect(content[0]!.text.length).toBeLessThan(SPILL_PREVIEW_CHARS + 500)
    const spill = result.payload['spill'] as { file: string } | undefined
    expect(spill !== undefined).toBe(long && !own)
    expect(content[0]!.text.includes('/tool-output/')).toBe(long && !own)
    let saved: string | Uint8Array | null = null
    if (spill !== undefined) {
      const path = absolutePath(
        `${h.host.identity.profileDir}/tool-output/${SESSION}/${spill.file}`,
      )
      saved = await h.host.fs.readFile(path, { encoding: 'utf8' })
    }
    expect(typeof saved === 'string' && saved.includes(reply)).toBe(long && !own)
    expect(typeof saved === 'string' && saved.includes('uncertain')).toBe(long && !own)
    expect((await service.recover()).errors).toEqual([])
    expect(
      (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries.filter(
        (e) => e.name === 'tool/result',
      ),
    ).toHaveLength(1)
  },
)

it.each([false, true])(
  'recovers the child-stopped/parent-result crash gap as uncertain (window ②, own=%s)',
  async (own) => {
    const h = harness()
    await setup(h)
    const stream = h.provider.stream.bind(h.provider)
    h.provider.stream = (encoded, ctx) => {
      const source = stream(encoded, ctx)
      return (async function* () {
        for await (const event of source) {
          yield event
          if (event.type === 'text-delta' && event.text === 'child working')
            await h.service.stop({ rootSessionId: SESSION })
        }
      })()
    }
    h.provider.script(agentThen('Read', { file_path: '/work/after' }))
    if (own) h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
    // The child Run's `user-stopped` commits; the process dies before the parent's next write.
    const append = h.store.append.bind(h.store)
    let armed = false
    h.store.append = async (batch) => {
      if (armed && batch.sessionId === SESSION) throw new Error('crash after child user-stopped')
      const written = await append(batch)
      if (
        batch.sessionId !== SESSION &&
        batch.entries.some(
          (e) =>
            e.name === 'execution/run_terminal' &&
            (e.payload['reason'] as { code: string }).code === 'user-stopped',
        )
      )
        armed = true
      return written
    }
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    if (own) {
      await rootEnd(h.loop)
      const pending = await h.service.currentPending({ sessionId: SESSION })
      if (pending?.waitKind !== 'approval') throw new Error('missing child card')
      h.provider.script(scriptedTurn({ deltas: ['child working', 'more'], usage }))
      await h.service.answer({
        kind: 'approval',
        sessionId: pending.card.sessionId,
        requestId: pending.card.requestId,
        decision: 'allow',
        origin: null,
      })
    } else h.provider.script(scriptedTurn({ deltas: ['child working', 'more'], usage }))
    await expect.poll(() => armed).toBe(true)
    await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
    h.store.append = append
    const { service } = restarted(h)
    const starts = h.provider.starts
    expect((await service.recover()).errors).toEqual([])
    expect(h.provider.starts).toBe(starts)
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(factOf(parent, 'tool/result', 'agent')).toMatchObject({
      isError: true,
      handoff: { outcome: 'uncertain', childEndReason: 'user-stopped' },
    })
    expect(factOf(parent, 'execution/tool_outcome', 'agent')).toMatchObject({
      state: 'uncertain',
      source: 'crashed',
    })
    expect(factOf(parent, 'execution/tool_outcome', 'sib')).toMatchObject({ state: 'not-run' })
  },
)

it('recovers the child-cancelled/parent-result crash gap as uncertain (window ③)', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(agentThen('Read', { file_path: '/work/after' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
  // The stop writes the child's `cancelled-by-stop`; the process dies before the parent's write.
  const append = h.store.append.bind(h.store)
  h.store.append = async (batch) => {
    if (batch.sessionId === SESSION) throw new Error('crash after child cancel')
    return append(batch)
  }
  await expect(h.service.stop({ rootSessionId: SESSION })).rejects.toThrow('crash after child')
  h.store.append = append
  const { service } = restarted(h)
  const starts = h.provider.starts
  const recovered = await service.recover()
  expect(recovered).toMatchObject({ errors: [], resumable: [] })
  expect(h.provider.starts).toBe(starts)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(factOf(parent, 'tool/result', 'agent')?.['handoff']).toMatchObject({
    outcome: 'uncertain',
    childEndReason: null,
    finalReply: '',
    calls: [{ toolName: 'Write', state: 'not-run', source: 'stopped' }],
  })
  expect(factOf(parent, 'execution/tool_outcome', 'agent')).toMatchObject({
    state: 'uncertain',
    source: 'crashed',
  })
  expect(factOf(parent, 'execution/tool_outcome', 'sib')).toMatchObject({ state: 'not-run' })
  expect(await service.currentPending({ sessionId: SESSION })).toBeNull()
})

it('recovers a parent link whose child never started as uncertain (window ④)', async () => {
  const h = harness()
  await setup(h)
  // The parent's dispatch and parent_link commit; the process dies before the child's session/start.
  const append = h.store.append.bind(h.store)
  h.store.append = async (batch) => {
    if (batch.sessionId !== SESSION && batch.entries.some((e) => e.name === 'session/start'))
      throw new Error('crash before child start')
    return append(batch)
  }
  h.provider.script(agentThen('Read', { file_path: '/work/after' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  expect((await rootEnd(h.loop)).recorded).toBe(false)
  h.store.append = append
  const { service } = restarted(h)
  const starts = h.provider.starts
  expect((await service.recover()).errors).toEqual([])
  expect(h.provider.starts).toBe(starts)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.filter((e) => e.name === 'session/parent_link')).toHaveLength(1)
  expect(factOf(parent, 'tool/result', 'agent')?.['handoff']).toMatchObject({
    outcome: 'uncertain',
    childEndReason: null,
    finalReply: '',
    calls: [],
  })
  expect(factOf(parent, 'execution/tool_outcome', 'agent')).toMatchObject({
    state: 'uncertain',
    source: 'crashed',
  })
  expect(factOf(parent, 'execution/tool_outcome', 'sib')).toMatchObject({ state: 'not-run' })
})

// 02 验收 53 (§停止、新消息、退出与重启「重启恢复」「崩溃时子 agent 正在跑」; §启动恢复与发送防护 第 1 步):
// the child is recovered first, its call in flight uncertain; then the parent's Agent call, whose
// handoff reads the child's recovered Tape; nothing runs again.
it('recovers a child that crashed with a call in flight: child first, both sides uncertain, nothing re-run', async () => {
  const h = harness(undefined, undefined, 'real', { tools: { Read: 'real' } })
  await setup(h)
  await h.host.fs.mkdirp(absolutePath('/work'))
  await h.host.fs.writeFile(absolutePath('/work/a'), 'child evidence')
  const readFile = h.host.fs.guarded.read
  let reads = 0
  h.host.fs.guarded.read = (path, opts) => {
    if (path === '/work/a') reads += 1
    return readFile(path, opts)
  }
  h.provider.script(call('Agent', { description: 'read task', prompt: 'read a' }))
  h.provider.script(call('Read', { file_path: '/work/a' }, 'read'))
  // The child's Read ran; the process dies as its result is written, and nothing after it lands.
  const append = h.store.append.bind(h.store)
  let crashed = false
  h.store.append = async (batch) => {
    if (batch.sessionId !== SESSION && batch.entries.some((e) => e.name === 'tool/result'))
      crashed = true
    if (crashed) throw new Error('crash with the child call in flight')
    return append(batch)
  }
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await expect.poll(() => crashed).toBe(true)
  await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
  expect(reads).toBe(1)
  const childId = (
    (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries.find(
      (e) => e.name === 'session/parent_link',
    )!.payload['child'] as { sessionId: string }
  ).sessionId
  expect(
    (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries.some(
      (e) => e.name === 'tool/result' || e.name === 'execution/run_terminal',
    ),
  ).toBe(false)
  h.store.append = append
  // Read is real after the restart too: a re-run would read the file again.
  const { service } = restarted(h, 100, { tools: { Read: 'real' } })
  // What recovery writes, in order: the child's session before the parent's.
  const order: string[] = []
  h.store.append = async (batch) => {
    const written = await append(batch)
    for (const e of batch.entries)
      order.push(`${batch.sessionId === SESSION ? 'parent' : 'child'}:${e.name}`)
    return written
  }
  const starts = h.provider.starts
  expect((await service.recover()).errors).toEqual([])
  expect(h.provider.starts).toBe(starts)
  expect(reads).toBe(1)
  expect(order.indexOf('child:execution/run_terminal')).toBeGreaterThanOrEqual(0)
  expect(order.indexOf('child:execution/run_terminal')).toBeLessThan(
    order.indexOf('parent:tool/result'),
  )
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  expect(factOf(child, 'execution/tool_outcome', 'read')).toMatchObject({
    state: 'uncertain',
    source: 'crashed',
    writer: { by: 'recovery' },
  })
  expect(child.filter((e) => e.name === 'execution/dispatch_committed')).toHaveLength(1)
  expect(child.findLast((e) => e.name === 'execution/run_terminal')?.payload['reason']).toEqual({
    code: 'recovered',
  })
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(factOf(parent, 'execution/tool_outcome', 'tool1')).toMatchObject({
    state: 'uncertain',
    source: 'crashed',
  })
  expect(factOf(parent, 'tool/result', 'tool1')).toMatchObject({
    isError: true,
    handoff: {
      outcome: 'uncertain',
      childEndReason: 'recovered',
      calls: [{ toolName: 'Read', target: '/work/a', state: 'uncertain', source: 'crashed' }],
    },
  })
  expect(parent.findLast((e) => e.name === 'execution/run_terminal')?.payload['reason']).toEqual({
    code: 'recovered',
  })
  // A second recovery finds nothing open and writes nothing.
  const written = order.length
  expect((await service.recover()).errors).toEqual([])
  expect(order).toHaveLength(written)
})

it('preserves the parent waiting through two recoveries when the child approval becomes resumable', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'child' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  h.host.setPolicy({
    status: 'current',
    version: 'no-write',
    snapshot: {
      tools: [{ policyId: 'ban', serverId: 'builtin', toolName: 'Write', effect: 'deny' }],
    },
  })
  const loop = createTestLoopPorts({ connector: { provider: h.provider, model: MODEL } })
  const service = createTestSessionService(
    {
      host: h.host,
      tape: h.store,
      ids: createCounterIds({ start: 100 }),
      connector: loop.connector,
      inspectors: [],
      protectedFiles: [],
    },
    { tools: { Agent: 'real' } },
  )
  service.bindLoop(loop)
  const first = await service.recover()
  expect(first.errors).toEqual([])
  expect(first.resumable).toEqual([expect.objectContaining({ rootSessionId: SESSION })])
  expect((await service.recover()).resumable).toHaveLength(1)
  expect(
    (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries.some(
      (e) => e.name === 'tool/result',
    ),
  ).toBe(false)
  h.provider.script(scriptedTurn({ deltas: ['child resumed after ban'] }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'] }))
  expect(await service.resume({ rootSessionId: SESSION, origin: null })).toEqual({
    status: 'started',
  })
  expect((await rootEnd(loop)).reason).toEqual({ code: 'completed' })
  expect(loop.liveLease(SESSION)).toBeNull()
})

it('stops a root whose resumable item is in the child and closes the parent Agent call', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(agentThen('Write', { file_path: '/work/b', content: 'y' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  h.host.setPolicy({
    status: 'current',
    version: 'no-write',
    snapshot: {
      tools: [{ policyId: 'ban', serverId: 'builtin', toolName: 'Write', effect: 'deny' }],
    },
  })
  const { loop, service } = restarted(h)
  expect((await service.recover()).resumable).toEqual([
    expect.objectContaining({ rootSessionId: SESSION }),
  ])
  expect(await service.stop({ rootSessionId: SESSION })).toEqual({ stopped: true })
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(factOf(parent, 'execution/tool_outcome', 'agent')).toMatchObject({
    state: 'aborted',
    source: 'stopped',
  })
  expect(factOf(parent, 'tool/result', 'agent')).toMatchObject({
    isError: true,
    handoff: { outcome: 'aborted' },
  })
  expect(factOf(parent, 'execution/tool_outcome', 'sib')).toMatchObject({
    state: 'not-run',
    source: 'stopped',
  })
  expect((await service.recover()).resumable).toEqual([])
  // Nothing waits any more: the next message pairs every call and runs.
  h.provider.script(scriptedTurn({ deltas: ['next answer'], usage }))
  await service.send({ sessionId: SESSION, origin: null, text: 'next' })
  expect((await rootEnd(loop)).reason).toEqual({ code: 'completed' })
})

it.each(['reset', 'delete'] as const)(
  'closes the child card its tree waits on when the root is cleared or deleted (%s)',
  async (action) => {
    const h = harness()
    await setup(h)
    h.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
    h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
    const pending = await h.service.currentPending({ sessionId: SESSION })
    if (pending?.waitKind !== 'approval') throw new Error('missing child card')
    if (action === 'reset') await h.service.resetSession(SESSION)
    else await h.service.deleteSession(SESSION)
    // §待批表: a clear leaves the child's Tape behind the root's facts, so its row is closed, not left
    // listed. A delete (session-basics: it cascades) takes the child's Tape with the root's, so there is
    // no row to close and nothing left to answer.
    expect(await h.service.listPendingRoots({ limit: 20 })).toEqual([])
    const child = (await h.store.readRange({ sessionId: pending.card.sessionId, limit: 1000 }))
      .entries
    expect(
      child.filter((e) => e.name === 'tool/approval_resolved').map((e) => e.payload['outcome']),
    ).toEqual(action === 'reset' ? ['cancelled-by-stop'] : [])
    expect((await h.store.head(pending.card.sessionId)) === null).toBe(action === 'delete')
    expect(await h.store.listPendingApprovals({ limit: 20 })).toEqual([])
    const { service } = restarted(h)
    const delivered = h.host.confirmRequests.length
    expect(await service.recover()).toMatchObject({ errors: [], resumable: [] })
    expect(h.host.confirmRequests).toHaveLength(delivered)
    expect(await service.listPendingRoots({ limit: 20 })).toEqual([])
    expect(
      await service.answer({
        kind: 'approval',
        sessionId: pending.card.sessionId,
        requestId: pending.card.requestId,
        decision: 'allow',
        origin: null,
      }),
    ).toEqual({ status: action === 'reset' ? 'already-resolved' : 'not-found' })
  },
)

it('lists no orphan child card or resumable item once its root no longer links it', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  // A child left waiting by a root removed under the store (an earlier build's clear) is not the
  // tree's: neither listed nor delivered at startup.
  const orphan = harness()
  await h.store.deleteSession(SESSION)
  expect(await h.service.listPendingRoots({ limit: 20 })).toEqual([])
  const first = restarted(h)
  const delivered = h.host.confirmRequests.length
  expect(await first.service.recover()).toMatchObject({ errors: [], resumable: [] })
  expect(h.host.confirmRequests).toHaveLength(delivered)
  expect(await first.service.listPendingRoots({ limit: 20 })).toEqual([])
  // A resumable child: a clear drops the root's item, and a restart does not bring it back.
  await setup(orphan)
  orphan.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
  orphan.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await orphan.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(orphan.loop)
  orphan.host.setPolicy({
    status: 'current',
    version: 'no-write',
    snapshot: {
      tools: [{ policyId: 'ban', serverId: 'builtin', toolName: 'Write', effect: 'deny' }],
    },
  })
  const second = restarted(orphan)
  expect((await second.service.recover()).resumable).toHaveLength(1)
  await second.service.resetSession(SESSION)
  expect(await second.service.listPendingRoots({ limit: 20 })).toEqual([])
  expect(await second.service.resume({ rootSessionId: SESSION, origin: null })).toEqual({
    status: 'none',
  })
  const third = restarted(orphan, 200)
  expect(await third.service.recover()).toMatchObject({ errors: [], resumable: [] })
  expect(await third.service.listPendingRoots({ limit: 20 })).toEqual([])
})

it('closes and releases a newly reserved parent lease when stop lands before its head append', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('missing child card')
  const head = h.store.head.bind(h.store)
  let stopped = false
  h.store.head = async (sessionId) => {
    const value = await head(sessionId)
    if (sessionId === SESSION && h.loop.leaseLog.length === 3 && !stopped) {
      stopped = true
      h.service.stop({ rootSessionId: SESSION })
    }
    return value
  }
  h.provider.script(scriptedTurn({ deltas: ['child final'] }))
  await h.service.answer({
    kind: 'approval',
    sessionId: pending.card.sessionId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
  expect(stopped).toBe(true)
  expect(h.provider.starts).toBe(3)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.filter((e) => e.name === 'execution/run_started')).toHaveLength(1)
  expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
    outcome: 'aborted',
    childEndReason: 'completed',
    finalReply: 'child final',
  })
  expect(parent.find((e) => e.name === 'execution/tool_outcome')?.payload).toMatchObject({
    state: 'aborted',
    source: 'stopped',
    reversibility: 'unknown',
  })
})

it('ends a child at 30 tool batches without offering a continuation and lets the parent receive partial work', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'inspect many files', prompt: 'inspect files' }))
  for (let i = 0; i < 31; i += 1) h.provider.script(call('Read', { file_path: `/work/file-${i}` }))
  h.provider.script(scriptedTurn({ deltas: ['parent has partial work'] }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate' })
  expect((await rootEnd(h.loop)).reason.code).toBe('completed')
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const result = parent.find((e) => e.name === 'tool/result')!
  expect(result.payload['handoff']).toMatchObject({
    outcome: 'partial',
    childEndReason: 'step-limit',
  })
  expect(result.payload['isError']).toBe(false)
  const childId = (result.payload['handoff'] as { childSessionId: string }).childSessionId
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  expect(child.filter((e) => e.name === 'execution/dispatch_committed')).toHaveLength(30)
  expect(child.filter((e) => e.name === 'message/continuation')).toHaveLength(0)
  expect(child.findLast((e) => e.name === 'execution/tool_outcome')?.payload).toMatchObject({
    state: 'not-run',
    source: 'step-limit',
  })
})

it('enforces the child token budget before dispatch and records its usage once in the collecting parent Run', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'inspect file', prompt: 'inspect file' }))
  const largeUsage = { ...usage, inputTokens: 500001 }
  h.provider.script(
    call('Read', { file_path: '/work/large' }).map((event) =>
      event.type === 'usage' ? { type: 'usage' as const, usage: largeUsage } : event,
    ),
  )
  h.provider.script(scriptedTurn({ deltas: ['parent has budget result'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate' })
  expect((await rootEnd(h.loop)).reason.code).toBe('completed')
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.find((e) => e.name === 'tool/result')?.payload).toMatchObject({
    isError: false,
    handoff: {
      outcome: 'partial',
      childEndReason: 'usage-limit',
      calls: [{ toolName: 'Read', state: 'not-run', source: 'usage-limit' }],
    },
  })
  expect(parent.findLast((e) => e.name === 'execution/run_terminal')?.payload['usage']).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ origin: 'subagent', requests: 1, inputTokens: 500001 }),
    ]),
  )
})

it.each(['quit', 'close-window'] as const)(
  'preserves a borrowed child approval committed just before %s',
  async (cause) => {
    const h = harness()
    await setup(h)
    const append = h.store.append.bind(h.store)
    h.store.append = async (batch) => {
      const result = await append(batch)
      if (
        batch.sessionId !== SESSION &&
        batch.entries.some(
          (e) =>
            e.name === 'execution/run_terminal' &&
            (e.payload['reason'] as { code: string }).code === 'paused',
        )
      )
        h.loop.abort(SESSION, cause)
      return result
    }
    h.provider.script(call('Agent', { description: 'write task', prompt: 'write a file' }))
    h.provider.script(call('Write', { file_path: '/work/result', content: 'value' }))
    await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate' })
    const end = await rootEnd(h.loop)
    expect(end).toMatchObject({
      recorded: true,
      reason: { code: 'paused', waitingFor: 'subagent' },
    })
    expect(h.logs).toEqual([])
    const pending = await h.service.currentPending({ sessionId: SESSION })
    expect(pending?.waitKind).toBe('approval')
    expect(h.loop.liveLease(SESSION)).toBeNull()
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(parent.some((e) => e.name === 'tool/result')).toBe(false)
    expect((await h.service.recover()).errors).toEqual([])
    expect(await h.service.currentPending({ sessionId: SESSION })).toEqual(pending)
  },
)

it.each([false, true])(
  'deducts both OpenAI cache buckets from child handoff budgets (own lease=%s)',
  async (own) => {
    const h = harness(20)
    h.provider.encode = (req) => encodeOpenAIChat(req, 'anthropic')
    await setup(h)
    const zero = { ...usage, inputTokens: 0, outputTokens: 0 }
    h.provider.script(
      call('Agent', { description: 'inspect cached data', prompt: 'inspect' }).map((e) =>
        e.type === 'usage' ? { type: 'usage', usage: zero } : e,
      ),
    )
    if (own)
      h.provider.script(
        call('Write', { file_path: '/work/a', content: 'x' }).map((e) =>
          e.type === 'usage' ? { type: 'usage', usage: zero } : e,
        ),
      )
    h.provider.script(
      scriptedTurn({
        deltas: ['child final'],
        usage: { ...usage, inputTokens: 100, cacheReadTokens: 40, cacheWriteTokens: 50 },
      }),
    )
    h.provider.script(scriptedTurn({ deltas: ['parent final'], usage: zero }))
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    if (own) {
      await rootEnd(h.loop)
      const pending = await h.service.currentPending({ sessionId: SESSION })
      if (pending?.waitKind !== 'approval') throw new Error('child card missing')
      await h.service.answer({
        kind: 'approval',
        sessionId: pending.card.sessionId,
        requestId: pending.card.requestId,
        decision: 'allow',
        origin: null,
      })
    }
    expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
    expect(h.provider.starts).toBe(own ? 4 : 3)
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(parent.findLast((e) => e.name === 'execution/run_terminal')?.payload['usage']).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          origin: 'subagent',
          inputTokens: 100,
          outputTokens: 4,
          cacheReadTokens: 40,
          cacheWriteTokens: 50,
        }),
      ]),
    )
  },
)

it.each([false, true])(
  'clamps cached child input at zero before charging parent output (own lease=%s)',
  async (own) => {
    const h = harness(20)
    h.provider.encode = (req) => encodeOpenAIChat(req, 'anthropic')
    await setup(h)
    const zero = { ...usage, inputTokens: 0, outputTokens: 0 }
    h.provider.script(
      call('Agent', { description: 'inspect cached data', prompt: 'inspect' }).map((e) =>
        e.type === 'usage' ? { type: 'usage', usage: zero } : e,
      ),
    )
    if (own)
      h.provider.script(
        call('Write', { file_path: '/work/a', content: 'x' }).map((e) =>
          e.type === 'usage' ? { type: 'usage', usage: zero } : e,
        ),
      )
    h.provider.script(
      scriptedTurn({
        deltas: ['child final'],
        usage: { ...usage, inputTokens: 10, cacheReadTokens: 20, cacheWriteTokens: 30 },
      }),
    )
    h.provider.script(
      call('Read', { file_path: '/work/parent' }).map((e) =>
        e.type === 'usage' ? { type: 'usage', usage: { ...zero, inputTokens: 17 } } : e,
      ),
    )
    h.provider.script(scriptedTurn({ deltas: ['must not request'], usage: zero }))
    await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
    if (own) {
      await rootEnd(h.loop)
      const pending = await h.service.currentPending({ sessionId: SESSION })
      if (pending?.waitKind !== 'approval') throw new Error('child card missing')
      await h.service.answer({
        kind: 'approval',
        sessionId: pending.card.sessionId,
        requestId: pending.card.requestId,
        decision: 'allow',
        origin: null,
      })
    }
    expect((await rootEnd(h.loop)).reason).toEqual({ code: 'usage-limit', tokenLimit: 20 })
    expect(h.provider.starts).toBe(own ? 4 : 3)
    const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(parent.findLast((e) => e.name === 'execution/tool_outcome')?.payload).toMatchObject({
      state: 'not-run',
      source: 'usage-limit',
    })
  },
)

it('makes the reserved parent lease visible before emitting the child end event', async () => {
  let onEvent: ((event: SessionEvent) => void) | undefined
  const h = harness(undefined, (e) => onEvent?.(e))
  await setup(h)
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write' }))
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  await rootEnd(h.loop)
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('child card missing')
  let stopped: Promise<{ stopped: boolean }> | null = null
  onEvent = (event) => {
    if (
      event.type === 'run-ended' &&
      event.sessionId !== SESSION &&
      event.reason.code === 'completed'
    ) {
      stopped = h.service.stop({ rootSessionId: SESSION })
    }
  }
  h.provider.script(scriptedTurn({ deltas: ['child final'] }))
  h.provider.script(scriptedTurn({ deltas: ['must not request'] }))
  await h.service.answer({
    kind: 'approval',
    sessionId: pending.card.sessionId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  await expect.poll(() => h.loop.liveLease(SESSION)).toBeNull()
  expect(stopped).not.toBeNull()
  expect(await stopped).toEqual({ stopped: true })
  expect(h.provider.starts).toBe(3)
  expect(h.loop.leaseLog[1]?.finished).toBe(true)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
    outcome: 'aborted',
    childEndReason: 'completed',
  })
})

it('continues the child step budget across approval rather than restarting its 30 batches', async () => {
  const h = harness()
  await setup(h)
  h.provider.script(call('Agent', { description: 'inspect many files', prompt: 'inspect files' }))
  for (let i = 0; i < 29; i += 1) h.provider.script(call('Read', { file_path: `/work/file-${i}` }))
  h.provider.script(call('Write', { file_path: '/work/result', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('child card missing')
  h.provider.script(call('Read', { file_path: '/work/must-not-read' }))
  h.provider.script(scriptedTurn({ deltas: ['parent has partial work'] }))
  await h.service.answer({
    kind: 'approval',
    sessionId: pending.card.sessionId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  const child = (await h.store.readRange({ sessionId: pending.card.sessionId, limit: 1000 }))
    .entries
  expect(child.filter((e) => e.name === 'execution/dispatch_committed')).toHaveLength(30)
  expect(
    child.filter((e) => e.name === 'execution/run_terminal').map((e) => e.payload['steps']),
  ).toEqual([30, 0])
  expect(child.findLast((e) => e.name === 'execution/tool_outcome')?.payload).toMatchObject({
    state: 'not-run',
    source: 'step-limit',
  })
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.find((e) => e.name === 'tool/result')?.payload['handoff']).toMatchObject({
    outcome: 'partial',
    childEndReason: 'step-limit',
  })
})

it('keeps child model, effort and tool subset frozen when parent settings expand during approval', async () => {
  const h = harness()
  const model: ModelInfo = {
    ...MODEL,
    reasoning: true,
    thinkingSpec: {
      mode: 'adaptive',
      defaultOn: true,
      effortLevels: ['low', 'high'],
      defaultEffort: 'low',
    },
  }
  const other = { ...model, id: 'new-parent-model' }
  h.loop.connector.use({ provider: h.provider, model, effort: 'low' })
  h.host.setPolicy({
    status: 'current',
    version: 'no-grep',
    snapshot: {
      tools: [{ policyId: 'ban', serverId: 'builtin', toolName: 'Grep', effect: 'deny' }],
    },
  })
  await setup(h)
  h.provider.script(
    call('Agent', { description: 'write then inspect', prompt: 'write and inspect' }),
  )
  h.provider.script(call('Write', { file_path: '/work/a', content: 'x' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'delegate' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
  const pending = await h.service.currentPending({ sessionId: SESSION })
  if (pending?.waitKind !== 'approval') throw new Error('child card missing')
  h.host.setPolicy({ status: 'current', version: 'unrestricted', snapshot: { tools: [] } })
  h.loop.connector.use({
    provider: h.provider,
    model: other,
    models: [model, other],
    effort: 'high',
  })
  await h.service.selectModel({
    sessionId: SESSION,
    origin: null,
    choice: { providerId: 'anthropic', modelId: other.id, effort: 'high' },
  })
  h.provider.script(call('Grep', { pattern: 'secret', path: '/work' }))
  h.provider.script(scriptedTurn({ deltas: ['child done'] }))
  h.provider.script(scriptedTurn({ deltas: ['parent done'] }))
  await h.service.answer({
    kind: 'approval',
    sessionId: pending.card.sessionId,
    requestId: pending.card.requestId,
    decision: 'allow',
    origin: null,
  })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  const child = (await h.store.readRange({ sessionId: pending.card.sessionId, limit: 1000 }))
    .entries
  const selected = child.filter((e) => e.name === 'session/model_selected')
  expect(selected).toHaveLength(2)
  for (const entry of selected)
    expect(entry.payload).toMatchObject({
      providerId: 'anthropic',
      modelId: MODEL.id,
    })
  expect(child.filter((e) => e.name === 'view/tool_table')).toHaveLength(1)
  expect(child.findLast((e) => e.name === 'execution/tool_outcome')?.payload).toMatchObject({
    state: 'not-run',
    source: 'tool-unavailable',
  })
  expect(child.filter((e) => e.name === 'execution/dispatch_committed')).toHaveLength(1)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.findLast((e) => e.name === 'session/model_selected')?.payload).toMatchObject({
    modelId: MODEL.id,
  })
  expect(h.loop.connector.calls.resolveChoice).toBe(1)
  for (const request of h.provider.requests)
    expect(request.body).toMatchObject({ model: MODEL.id, output_config: { effort: 'low' } })
  for (const entry of child.filter((e) => e.name === 'provider/attempt_completed'))
    expect(entry.payload['request']).toMatchObject({ effort: 'low' })
})

it('02 不变量 29: preserves the remaining deadline through approval downtime and service restart', async () => {
  const h = harness()
  await setup(h)
  const stream = h.provider.stream.bind(h.provider)
  h.provider.stream = (encoded, ctx) => {
    const source = stream(encoded, ctx)
    return (async function* () {
      for await (const event of source) {
        yield event
        if (event.type === 'text-delta' && event.text.startsWith('clock:'))
          h.host.advance(Number(event.text.slice(6)))
      }
    })()
  }
  const timedCall = (ms: number, name: string, input: Record<string, unknown>): StreamEvent[] => [
    { type: 'text-delta', index: 3, text: `clock:${ms}` },
    ...call(name, input),
  ]
  h.provider.script(call('Agent', { description: 'write task', prompt: 'write then inspect' }))
  h.provider.script(timedCall(120000, 'Write', { file_path: '/work/a', content: 'kept' }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'paused', waitingFor: 'subagent' })
  const before = await h.service.currentPending({ sessionId: SESSION })
  if (before?.waitKind !== 'approval') throw new Error('child approval missing')
  const childId = before.card.sessionId
  const elapsed = async () =>
    subagentElapsedFromTape(
      (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries,
      h.host.clock.now(),
    )
  expect(await elapsed()).toBe(120000)
  h.host.advance(600000)
  expect(await elapsed()).toBe(120000)
  const loop = createTestLoopPorts({ connector: { provider: h.provider, model: MODEL } })
  const service = createTestSessionService(
    {
      host: h.host,
      tape: h.store,
      ids: createCounterIds({ start: 100 }),
      connector: loop.connector,
      inspectors: [],
      protectedFiles: [],
    },
    { tools: { Agent: 'real' } },
  )
  service.bindLoop(loop)
  expect((await service.recover()).errors).toEqual([])
  expect(await service.currentPending({ sessionId: SESSION })).toEqual(before)
  expect(await elapsed()).toBe(120000)
  const starts = h.provider.starts
  // At 299999 ms a new child request is still allowed. At exactly 300000 it is not;
  // the Read already dispatched on that final request must still finish normally.
  h.provider.script(timedCall(179999, 'Read', { file_path: '/work/a' }))
  h.provider.script(timedCall(1, 'Read', { file_path: '/work/a' }))
  h.provider.script(scriptedTurn({ deltas: ['parent after deadline'] }))
  expect(
    await service.answer({
      kind: 'approval',
      sessionId: childId,
      requestId: before.card.requestId,
      decision: 'allow',
      origin: null,
    }),
  ).toEqual({ status: 'applied' })
  expect((await rootEnd(loop)).reason).toEqual({ code: 'completed' })
  expect(h.provider.starts - starts).toBe(3)
  expect(await elapsed()).toBe(300000)
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  expect(
    child
      .filter((entry) => entry.name === 'execution/tool_outcome')
      .map((entry) => entry.payload['state']),
  ).toEqual(['completed', 'completed', 'completed'])
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  expect(parent.find((entry) => entry.name === 'tool/result')?.payload).toMatchObject({
    isError: false,
    handoff: { outcome: 'partial', childEndReason: 'time-limit' },
  })
  expect(loop.liveLease(SESSION)).toBeNull()
})

it('02 不变量 29: retries the same child payload past its deadline before closing the next request', async () => {
  const h = harness()
  await setup(h)
  await h.host.fs.mkdirp(absolutePath('/work'))
  await h.host.fs.writeFile(absolutePath('/work/a'), 'read after retry')
  h.provider.retryAdvice = () => ({ maxAttempts: 2, baseDelayMs: 0 })
  const schedule = h.host.clock.setTimeout.bind(h.host.clock)
  h.host.clock.setTimeout = (fn, ms) => {
    if (ms === 0) {
      void Promise.resolve().then(fn)
      return () => {}
    }
    return schedule(fn, ms)
  }
  const stream = h.provider.stream.bind(h.provider)
  h.provider.stream = (encoded, ctx) => {
    const source = stream(encoded, ctx)
    return (async function* () {
      for await (const event of source) {
        yield event
        if (event.type === 'text-delta' && event.text === 'cross retry deadline')
          h.host.advance(300000)
      }
    })()
  }
  h.provider.script(call('Agent', { description: 'inspect file', prompt: 'read file' }))
  h.provider.script([
    { type: 'text-delta', index: 0, text: 'cross retry deadline' },
    {
      type: 'error',
      code: 'rate-limit',
      retryable: true,
      providerCode: null,
      detail: 'retryable fixture',
      retryAfterMs: 0,
    },
  ])
  h.provider.script(call('Read', { file_path: '/work/a' }))
  h.provider.script(scriptedTurn({ deltas: ['parent collects partial work'] }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'parent' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  expect(h.provider.starts).toBe(4)
  expect(h.provider.requests[1]!.body).toEqual(h.provider.requests[2]!.body)
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const result = parent.find((entry) => entry.name === 'tool/result')!
  expect(result.payload).toMatchObject({
    isError: false,
    handoff: { outcome: 'partial', childEndReason: 'time-limit' },
  })
  const childId = (result.payload['handoff'] as { childSessionId: string }).childSessionId
  const child = (await h.store.readRange({ sessionId: childId, limit: 1000 })).entries
  const attempts = child.filter((entry) => entry.name === 'provider/attempt_completed')
  expect(attempts).toHaveLength(2)
  expect(attempts[0]!.sourceSeq).toBe(attempts[1]!.sourceSeq)
  expect(attempts[0]!.provenanceKey).not.toBe(attempts[1]!.provenanceKey)
  expect(
    child
      .filter((entry) => entry.name === 'execution/tool_outcome')
      .map((entry) => entry.payload['state']),
  ).toEqual(['completed'])
})

it('fix-search-walk 验收 13: a child’s searches pass over node_modules and .git as well', async () => {
  const host = createMemoryHost()
  for (const path of ['/work/src/a.ts', '/work/node_modules/x/b.ts', '/work/.git/c.ts']) {
    // oxlint-disable-next-line no-await-in-loop -- the folder before the file in it
    await host.fs.mkdirp(absolutePath(path.slice(0, path.lastIndexOf('/'))))
    // oxlint-disable-next-line no-await-in-loop -- one file at a time
    await host.fs.writeFile(absolutePath(path), 'needle')
  }
  const { fs, calls } = recorded(host.fs)
  const h = harness(undefined, undefined, 'real', {
    host: { ...host, fs } as MemoryHost,
    tools: { Glob: 'real', Grep: 'real' },
  })
  await setup(h)
  h.provider.script(call('Agent', { description: 'look', prompt: 'look for it' }))
  h.provider.script(call('Glob', { pattern: '**/*' }, 'glob'))
  h.provider.script(call('Grep', { pattern: 'needle' }, 'grep'))
  h.provider.script(scriptedTurn({ deltas: ['found'], usage }))
  h.provider.script(scriptedTurn({ deltas: ['done'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'search' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  const parent = (await h.store.readRange({ sessionId: SESSION, limit: 1000 })).entries
  const link = parent.find((entry) => entry.name === 'session/parent_link')!
  const { sessionId } = link.payload['child'] as { sessionId: string }
  const child = (await h.store.readRange({ sessionId, limit: 1000 })).entries
  for (const id of ['glob', 'grep']) {
    expect(factOf(child, 'tool/result', id)).toMatchObject({
      isError: false,
      content: [{ type: 'text', text: '/work/src/a.ts' }],
    })
  }
  expect(calls.filter(({ path }) => /^\/work\/(?:node_modules|\.git)/.test(path))).toEqual([])
})

it('fix-search-walk 验收 4: a path that is a link is searched as where it leads', async () => {
  const host = createMemoryHost()
  const files = [
    '/work/packages/b/b.ts',
    '/work/packages/b/node_modules/z/e.ts',
    '/work/node_modules/x/b.ts',
  ]
  for (const path of files) {
    // oxlint-disable-next-line no-await-in-loop -- the folder before the file in it
    await host.fs.mkdirp(absolutePath(path.slice(0, path.lastIndexOf('/'))))
    // oxlint-disable-next-line no-await-in-loop -- one file at a time
    await host.fs.writeFile(absolutePath(path), 'needle')
  }
  await host.fs.mkdirp(absolutePath('/work/packages/a/node_modules'))
  // What pnpm makes of a package of the same repository: from inside, and yet the package's sources.
  host.symlink(absolutePath('/work/packages/a/node_modules/b'), '/work/packages/b')
  host.symlink(absolutePath('/work/l'), '/work/node_modules/x')
  const h = harness(undefined, undefined, 'real', { host, tools: { Glob: 'real', Grep: 'real' } })
  await setup(h)
  const aPackage = '/work/packages/a/node_modules/b'
  h.provider.script(call('Glob', { pattern: '**/*', path: aPackage }, 'glob-package'))
  h.provider.script(call('Grep', { pattern: 'needle', path: aPackage }, 'grep-package'))
  h.provider.script(call('Glob', { pattern: '**/*', path: '/work/l' }, 'glob-inside'))
  h.provider.script(call('Grep', { pattern: 'needle', path: '/work/l' }, 'grep-inside'))
  h.provider.script(scriptedTurn({ deltas: ['done'], usage }))
  await h.service.send({ sessionId: SESSION, origin: null, text: 'search' })
  expect((await rootEnd(h.loop)).reason).toEqual({ code: 'completed' })
  const { entries } = await h.store.readRange({ sessionId: SESSION, limit: 1000 })
  for (const [id, text] of [
    ['glob-package', files[0]],
    ['grep-package', files[0]],
    ['glob-inside', files[2]],
    ['grep-inside', files[2]],
  ] as const) {
    expect(factOf(entries, 'tool/result', id)).toMatchObject({
      isError: false,
      content: [{ type: 'text', text }],
    })
  }
})
