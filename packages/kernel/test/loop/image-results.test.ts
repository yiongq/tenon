/**
 * A connector's image in whole Runs (fix-image-results): the result stays in the history, so what a
 * vendor will not take has to be left out of every request after it, or no message gets through
 * again. Real adapters on recording networks; the rules image by image are wire/image.test.ts's.
 */
import { describe, expect, it } from 'vitest'
import {
  ZHIPU_DEFAULT_BASE_URL,
  absolutePath,
  anthropicDefinition,
  createMemoryTapeStore,
  customVendorDefinition,
  ollamaDefinition,
  zhipuDefinition,
} from '../../src/index.js'
import type {
  McpConnection,
  McpToolSource,
  ModelInfo,
  Provider,
  ProviderDefinition,
  TapeStore,
} from '../../src/index.js'
import { MODEL_NOTES, fill } from '../../src/prompts/index.js'
import {
  assertImagesInline,
  assertLastTurnIsUser,
  assertToolPairing,
  createCounterIds,
  createTestLoopPorts,
  createTestSessionService,
  fakeNetwork,
} from '../../src/testing/index.js'
import * as anthropicFixture from '../provider/fixtures/anthropic-sse.js'
import * as openAIFixture from '../provider/fixtures/openai-sse.js'
import { image } from '../provider/wire/image-data.js'
import { instantHost } from './support.js'

const IDENTITY = { userId: 'i-user', tenantId: 'i-tenant', profileDir: '/tenon/i' }
const SESSION = '3d1d9a2e-6b3d-4a71-9f52-0c8de7a11bb1'
const SHOT = 'browser__shot'
const PNG = image('image/png', 64, 64)
const NOTES = MODEL_NOTES.image.notSent
const MOVED = fill(MODEL_NOTES.image.moved, { count: '1' })
const label = (n: number): string => fill(MODEL_NOTES.image.label, { count: '1', n: String(n) })

interface Row {
  readonly definition: ProviderDefinition
  readonly model: ModelInfo
}

function row(definition: ProviderDefinition, id: string): Row {
  const model = definition.builtinModels.find((candidate) => candidate.id === id)
  if (model === undefined) throw new Error(`no ${id} row`)
  return { definition, model }
}

function custom(wire: 'anthropic-messages' | 'openai-chat'): Row {
  const definition = customVendorDefinition({
    id: 'custom-0b7e1c5a-3d2f-4e6a-9b8c-1d2e3f4a5b6c',
    wire,
    baseURL: `https://relay.example.test${wire === 'openai-chat' ? '/v1' : ''}`,
    keyRequired: true,
    models: [{ id: 'relay-1', contextLimit: 128_000, maxOutputTokens: 8_000 }],
  })
  return row(definition, 'relay-1')
}

const OPUS = row(anthropicDefinition, 'claude-opus-5-5')
const FLASH = row(zhipuDefinition, 'glm-5.3-flash')
const GLM = row(zhipuDefinition, 'glm-5.3')

/** What the model answers: text, or calls by their ids, of the screenshot tool unless named. */
type Turn =
  | string
  | readonly (string | { readonly id: string; readonly name: string; readonly args: object })[]

/** A real adapter answering with `turns`, one per request; it keeps what it was sent. */
function adapter({ definition, model }: Row, turns: readonly Turn[]) {
  const net = fakeNetwork(
    turns.map((turn) => {
      const calls =
        typeof turn === 'string'
          ? []
          : turn.map((call) =>
              typeof call === 'string'
                ? { id: call, name: SHOT, args: '{}' }
                : { id: call.id, name: call.name, args: JSON.stringify(call.args) },
            )
      const texts = [typeof turn === 'string' ? turn : 'Looking.']
      return {
        kind: 'sse' as const,
        frames:
          definition.wire === 'anthropic-messages'
            ? anthropicFixture.turnFrames(texts, calls, calls.length > 0 ? 'tool_use' : 'end_turn')
            : openAIFixture.turnFrames(texts, calls, calls.length > 0 ? 'tool_calls' : 'stop'),
      }
    }),
    {
      checkRequest: (request) => {
        assertToolPairing(request)
        assertLastTurnIsUser(request)
        assertImagesInline(request)
      },
    },
  )
  const provider = definition.create({
    network: net,
    clock: { now: () => 0, setTimeout: () => () => undefined },
    config:
      definition === anthropicDefinition
        ? { baseURL: 'https://api.anthropic.test' }
        : definition === zhipuDefinition
          ? { baseURL: ZHIPU_DEFAULT_BASE_URL }
          : {},
    secrets: definition === ollamaDefinition ? {} : { apiKey: 'test-key-not-a-real-credential' },
  })
  return { provider, model, net }
}

interface Returned {
  readonly content: readonly unknown[]
  readonly isError?: boolean
}

const text = (value: string) => ({ type: 'text', text: value })
const shot = (data: string, mimeType = 'image/png') => ({ type: 'image', data, mimeType })

/** A connector whose one tool answers each call with the next of `results`. */
function browser(results: readonly Returned[], during?: () => void): McpToolSource {
  const queue = [...results]
  const connection = {
    listTools: () => Promise.resolve([{ name: 'shot', inputSchema: { type: 'object' } }]),
    callTool: () => {
      during?.()
      const next = queue.shift()
      if (next === undefined) throw new Error('no result queued')
      return Promise.resolve({ content: [...next.content], isError: next.isError === true })
    },
  } as unknown as McpConnection
  return { serverId: 'browser', connection }
}

interface Options {
  readonly results?: readonly Returned[]
  readonly during?: () => void
  readonly store?: TapeStore
  /** Where a second service on the same store starts its ids. */
  readonly start?: number
  readonly compactionThreshold?: number
  /** Every line logged and every event sent on. */
  readonly said?: unknown[]
}

/** A session service on a store; the model that answers can be changed between messages. */
function open(first: { readonly provider: Provider; readonly model: ModelInfo }, o: Options = {}) {
  const store = o.store ?? createMemoryTapeStore({ identity: IDENTITY })
  const mcpSources = [browser(o.results ?? [], o.during)]
  const loop = createTestLoopPorts({
    connector: { ...first, mcpSources },
    onEvent: (event) => void o.said?.push(event),
  })
  const service = createTestSessionService(
    {
      host: instantHost(),
      tape: store,
      ids: createCounterIds(o.start === undefined ? {} : { start: o.start }),
      inspectors: [],
      connector: loop.connector,
      protectedFiles: [],
      log: (line) => void o.said?.push(line),
      ...(o.compactionThreshold === undefined
        ? {}
        : { compactionThreshold: o.compactionThreshold }),
    },
    { tools: { Agent: 'real' }, userSetting: () => ({ userSetting: 'always-allow' }) },
  )
  service.bindLoop(loop)
  return {
    store,
    service,
    use: (next: { readonly provider: Provider; readonly model: ModelInfo }) =>
      loop.connector.use({ ...next, mcpSources }),
    async send(message: string): Promise<string> {
      const sent = await service.send({ sessionId: SESSION, origin: null, text: message })
      if (sent.status !== 'started') throw new Error(`not started: ${JSON.stringify(sent)}`)
      return (await loop.runEnded({ runId: sent.runId })).reason.code
    },
  }
}

type Net = ReturnType<typeof adapter>['net']

/** The messages of one request, the system prompt aside. */
function sentMessages(net: Net, index: number): readonly Record<string, unknown>[] {
  const request = net.requests.at(index)
  if (request === undefined) throw new Error(`no request ${String(index)}`)
  const { messages } = request.body as { messages: readonly Record<string, unknown>[] }
  return messages.filter((message) => message['role'] !== 'system')
}

/** On the Anthropic wire: the tool results of one request. */
function toolResults(net: Net, index: number): unknown[] {
  return sentMessages(net, index)
    .flatMap((message) => message['content'] as readonly Record<string, unknown>[])
    .filter((block) => block['type'] === 'tool_result')
}

/** On either wire: each tool result's texts, joined by a newline. */
function resultTexts(net: Net, index: number): string[] {
  const onThisWire = sentMessages(net, index)
    .filter((message) => message['role'] === 'tool')
    .map((message) => message['content'] as string)
  if (onThisWire.length > 0) return onThisWire
  return toolResults(net, index).map((result) =>
    (result as { content: readonly { text: string }[] }).content
      .map((block) => block.text)
      .join('\n'),
  )
}

const imageUrl = (data: string, type = 'image/png') => ({
  type: 'image_url',
  image_url: { url: `data:${type};base64,${data}` },
})

/** The tool message and what follows it, up to the next assistant message. */
function afterCall(net: Net, index: number): unknown[] {
  const messages = sentMessages(net, index)
  const from = messages.findIndex((message) => message['role'] === 'tool')
  const rest = messages.slice(from)
  const to = rest.findIndex((message) => message['role'] === 'assistant')
  return to === -1 ? rest : rest.slice(0, to)
}

describe('an image in a connector’s result, on the OpenAI-compatible wire', () => {
  it('复现: fix-image-results 验收 1: a model that sees images gets it, and later messages go through', async () => {
    const flash = adapter(FLASH, [['call_1'], 'A red square.', 'Two.', 'Three.'])
    const s = open(flash, { results: [{ content: [text('Here it is.'), shot(PNG)] }] })
    expect(await s.send('Take a screenshot.')).toBe('completed')
    expect(await s.send('What is 1 + 1?')).toBe('completed')
    expect(await s.send('And 1 + 2?')).toBe('completed')
    expect(flash.net.requests).toHaveLength(4)
    const sent = [
      { role: 'tool', tool_call_id: 'call_1', content: `Here it is.\n${MOVED}` },
      { role: 'user', content: [text(label(1)), imageUrl(PNG)] },
    ]
    for (const index of [1, 2, 3]) expect(afterCall(flash.net, index)).toEqual(sent)
    expect(flash.net.checkFailures).toEqual([])
  })

  it('复现: fix-image-results 验收 2: glm-5.3 reads that there was an image, and goes on', async () => {
    const glm = adapter(GLM, [['call_1'], 'I cannot see it.', 'Two.'])
    const s = open(glm, { results: [{ content: [text('Here it is.'), shot(PNG)] }] })
    expect(await s.send('Take a screenshot.')).toBe('completed')
    expect(await s.send('What is 1 + 1?')).toBe('completed')
    const sent = {
      role: 'tool',
      tool_call_id: 'call_1',
      content: `Here it is.\n${NOTES['no-vision']}`,
    }
    for (const index of [1, 2]) expect(afterCall(glm.net, index)).toEqual([sent])
    expect(JSON.stringify(glm.net.requests.at(-1)?.body)).not.toContain(PNG)
  })

  it('fix-image-results 验收 8: a failed result keeps its image: this wire has no mark for a failure', async () => {
    const flash = adapter(FLASH, [['call_1'], 'It crashed.'])
    const s = open(flash, {
      results: [{ content: [text('The page crashed.'), shot(PNG)], isError: true }],
    })
    expect(await s.send('Take a screenshot.')).toBe('completed')
    expect(afterCall(flash.net, 1)).toEqual([
      { role: 'tool', tool_call_id: 'call_1', content: `The page crashed.\n${MOVED}` },
      { role: 'user', content: [text(label(1)), imageUrl(PNG)] },
    ])
  })

  it('fix-image-results 验收 5: two calls at once and a message sent meanwhile keep their order, now and after a restart', async () => {
    const blue = image('image/png', 32, 32)
    const flash = adapter(FLASH, [['call_1', 'call_2'], 'Both seen.', 'Again.'])
    const queued: Promise<unknown>[] = []
    const s = open(flash, {
      results: [{ content: [shot(PNG)] }, { content: [text('Second.'), shot(blue)] }],
      during: () => {
        if (queued.length > 0) return
        queued.push(s.service.send({ sessionId: SESSION, origin: null, text: 'And hurry.' }))
      },
    })
    expect(await s.send('Take two screenshots.')).toBe('completed')
    expect(await queued[0]).toMatchObject({ status: 'queued' })
    const sent = [
      { role: 'tool', tool_call_id: 'call_1', content: MOVED },
      { role: 'tool', tool_call_id: 'call_2', content: `Second.\n${MOVED}` },
      { role: 'user', content: [text(label(1)), imageUrl(PNG), text(label(2)), imageUrl(blue)] },
      { role: 'user', content: 'And hurry.' },
    ]
    expect(afterCall(flash.net, 1)).toEqual(sent)

    const again = open(flash, { store: s.store, start: 1000 })
    await again.service.recover()
    expect(await again.send('Go on.')).toBe('completed')
    expect(afterCall(flash.net, 2)).toEqual(sent)
  })
})

describe('an image in a connector’s result, on the Anthropic wire', () => {
  /** One tool call answered by `result`, then a plain message; the results as each request had them. */
  async function shotThenMessage(to: Row, result: Returned) {
    const claude = adapter(to, [['toolu_1'], 'Done.', 'Two.'])
    const s = open(claude, { results: [result] })
    expect(await s.send('Take a screenshot.')).toBe('completed')
    expect(await s.send('What is 1 + 1?')).toBe('completed')
    expect(claude.net.checkFailures).toEqual([])
    return {
      results: [1, 2].flatMap((index) => toolResults(claude.net, index)),
      body: JSON.stringify(claude.net.requests.at(-1)?.body),
    }
  }

  it('a model that sees images gets it in the result, where the connector put it', async () => {
    const run = await shotThenMessage(OPUS, {
      content: [text('before'), shot(PNG), text('after')],
    })
    const sent = {
      type: 'tool_result',
      tool_use_id: 'toolu_1',
      is_error: false,
      content: [
        text('before'),
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG } },
        text('after'),
      ],
    }
    expect(run.results).toEqual([sent, sent])
  })

  it('复现: fix-image-results 验收 8: a failed result goes back as text alone, now and in every later request', async () => {
    // The Messages API refuses the whole request over an image in a result marked is_error.
    const run = await shotThenMessage(OPUS, {
      content: [text('The page crashed.'), shot(PNG)],
      isError: true,
    })
    const sent = {
      type: 'tool_result',
      tool_use_id: 'toolu_1',
      is_error: true,
      content: [text('The page crashed.'), text(NOTES['failed-result'])],
    }
    expect(run.results).toEqual([sent, sent])
  })

  it('复现: fix-image-results 验收 17: a failed result that says nothing goes back saying so, now and in every later request', async () => {
    // The Messages API refuses the whole request over a result marked is_error with no content.
    for (const content of [[text('')], [text(''), text('')]]) {
      // oxlint-disable-next-line no-await-in-loop -- one session after another
      const run = await shotThenMessage(OPUS, { content, isError: true })
      const sent = {
        type: 'tool_result',
        tool_use_id: 'toolu_1',
        is_error: true,
        content: [text(MODEL_NOTES.connectorEmpty)],
      }
      expect(run.results).toEqual([sent, sent])
    }
  })

  it('复现: fix-image-results 验收 18: an answer of nothing but line breaks is not sent back', async () => {
    // The Messages API refuses a message whose only text is whitespace, and every request with it.
    const claude = adapter(OPUS, ['\n\n', 'Two.', 'Three.'])
    const s = open(claude)
    for (const message of ['Hello?', 'Still there?', 'And now?']) {
      // oxlint-disable-next-line no-await-in-loop -- one Run after another
      expect(await s.send(message)).toBe('completed')
    }
    const said = sentMessages(claude.net, 2).map(({ role, content }) => ({
      role,
      text: (content as readonly { text: string }[]).map((block) => block.text).join(''),
    }))
    expect(said.filter(({ role }) => role === 'assistant')).toEqual([
      { role: 'assistant', text: 'Two.' },
    ])
    expect(said.filter(({ text: words }) => words.trim() === '')).toEqual([])
    for (const words of ['Hello?', 'Still there?', 'And now?']) {
      expect(said.some(({ role, text: line }) => role === 'user' && line.includes(words))).toBe(
        true,
      )
    }
    expect(claude.net.checkFailures).toEqual([])
  })

  it('fix-image-results 验收 17: a result that says nothing and did not fail stays without content', async () => {
    const run = await shotThenMessage(OPUS, { content: [text('')] })
    const sent = { type: 'tool_result', tool_use_id: 'toolu_1', is_error: false }
    expect(run.results).toEqual([sent, sent])
  })

  it('复现: fix-image-results 验收 6、7: an unreadable image is left out, a mislabelled one goes as what it is', async () => {
    const jpeg = image('image/jpeg', 64, 64)
    const run = await shotThenMessage(OPUS, {
      content: [shot('bm90IGFuIGltYWdl'), shot(jpeg)],
    })
    for (const result of run.results) {
      expect(result).toMatchObject({
        content: [
          text(NOTES.unreadable),
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpeg } },
        ],
      })
    }
  })
})

describe('an image already in the history', () => {
  it.each([
    ['glm-4.6', row(zhipuDefinition, 'glm-4.6')],
    ['Ollama', { definition: ollamaDefinition, model: ollamaDefinition.builtinModels[0]! }],
    ['a custom vendor on the OpenAI wire', custom('openai-chat')],
    ['a custom vendor on the Anthropic wire', custom('anthropic-messages')],
  ])(
    '复现: fix-image-results 验收 2: %s, which cannot read images, is sent none and goes on',
    async (_name, to) => {
      const s = open(adapter(OPUS, [['toolu_1'], 'Seen.']), {
        results: [{ content: [text('Here it is.'), shot(PNG)] }],
      })
      expect(await s.send('Take a screenshot.')).toBe('completed')
      const next = adapter(to, ['One.', 'Two.'])
      s.use(next)
      expect(await s.send('Go on.')).toBe('completed')
      expect(await s.send('And on.')).toBe('completed')
      expect(next.net.requests).toHaveLength(2)
      for (const [index, request] of next.net.requests.entries()) {
        // Right after the words the connector put before it, in the result it came in.
        expect(resultTexts(next.net, index)).toEqual([`Here it is.\n${NOTES['no-vision']}`])
        expect(JSON.stringify(request.body)).not.toContain(PNG)
      }
      expect(next.net.checkFailures).toEqual([])
    },
  )

  it('复现: fix-image-results 验收 4: each request carries or leaves it out by the model it goes to', async () => {
    const s = open(adapter(FLASH, [['call_1'], 'Seen.']), {
      results: [{ content: [text('Here it is.'), shot(PNG)] }],
    })
    expect(await s.send('Take a screenshot.')).toBe('completed')
    const seen: boolean[] = []
    for (const to of [GLM, OPUS, FLASH, GLM]) {
      const next = adapter(to, ['Done.'])
      s.use(next)
      // oxlint-disable-next-line no-await-in-loop -- one model after another
      expect(await s.send('Go on.')).toBe('completed')
      const body = JSON.stringify(next.net.requests[0]?.body)
      seen.push(body.includes(PNG))
      expect(body.includes(NOTES['no-vision'])).toBe(!body.includes(PNG))
      expect(next.net.checkFailures).toEqual([])
    }
    expect(seen).toEqual([false, true, true, false])
  })

  it.each([
    ['glm-5.3-flash sends it', FLASH, false, null],
    ['glm-5.3 notes it', GLM, false, NOTES['no-vision']],
    ['an Anthropic model notes a failed result’s', OPUS, true, NOTES['failed-result']],
  ] as const)(
    '复现: fix-image-results 验收 3: a session it stopped goes on after a restart: %s',
    async (_name, to, isError, note) => {
      // The Run that took the image in never recorded its end: encoding the next request threw.
      const old = adapter(to, [['call_1'], 'never sent'])
      let encoded = 0
      const broken = new Proxy(old.provider, {
        get(target, key) {
          const value = Reflect.get(target, key, target) as unknown
          if (key === 'encode') {
            return (request: Parameters<Provider['encode']>[0]) => {
              encoded += 1
              if (encoded === 2) throw new Error('a tool result cannot carry an image')
              return target.encode(request)
            }
          }
          return typeof value === 'function' ? (value.bind(target) as unknown) : value
        },
      })
      const before = open(
        { provider: broken, model: old.model },
        { results: [{ content: [text('Here it is.'), shot(PNG)], isError }] },
      )
      expect(await before.send('Take a screenshot.')).toBe('provider-error')

      const next = adapter(to, ['Two.'])
      const after = open(next, { store: before.store, start: 1000 })
      await after.service.recover()
      expect(await after.send('What is 1 + 1?')).toBe('completed')
      expect(next.net.requests).toHaveLength(1)
      const body = JSON.stringify(next.net.requests[0]?.body)
      expect(body.includes(PNG)).toBe(note === null)
      expect(body).toContain(note ?? label(1))
    },
  )

  it.each([
    ['glm-5.3-flash', FLASH, true],
    ['glm-5.3', GLM, false],
  ] as const)(
    '复现: fix-image-results 验收 4: the request that sums the history up follows its own model: %s',
    async (_name, to, carried) => {
      const s = open(adapter(OPUS, [['toolu_1'], 'Seen.', 'Two.', 'Three.']), {
        results: [{ content: [text('Here it is.'), shot(PNG)] }],
      })
      for (const message of ['Take a screenshot.', 'Two?', 'Three?']) {
        // oxlint-disable-next-line no-await-in-loop -- one Run after another
        expect(await s.send(message)).toBe('completed')
      }
      const next = adapter(to, ['A summary.', 'Four.'])
      const small = open(next, { store: s.store, start: 1000, compactionThreshold: 1 })
      await small.service.recover()
      expect(await small.send('Four?')).toBe('completed')
      const summary = JSON.stringify(next.net.requests[0]?.body)
      expect(summary).toContain('Summarize the conversation so far')
      expect(summary.includes(PNG)).toBe(carried)
      expect(summary.includes(NOTES['no-vision'])).toBe(!carried)
    },
  )

  it.each([
    ['the vendor refuses the request', {}, 1],
    ['the request cannot be encoded for another reason', { maxOutputTokens: 0 }, 0],
  ] as const)(
    'fix-image-results 验收 13: its data is in no log, error or event when %s',
    async (_name, broken, requests) => {
      const large = image('image/png', 64, 64, 4000)
      const said: unknown[] = []
      const s = open(adapter(FLASH, [['call_1'], 'Seen.']), {
        results: [{ content: [text('Here it is.'), shot(large)] }],
        said,
      })
      expect(await s.send('Take a screenshot.')).toBe('completed')
      // The result itself is shown to the user, image and all: only what a failure says is judged.
      said.length = 0
      const net = fakeNetwork({
        kind: 'json',
        status: 400,
        // A vendor that quotes the request back, once as a data URL and once as the bare base64.
        body: {
          error: {
            code: '1210',
            message: `not valid: data:image/png;base64,${large} in {"data":"${large}"}`,
          },
        },
      })
      const provider = zhipuDefinition.create({
        network: net,
        clock: { now: () => 0, setTimeout: () => () => undefined },
        config: { baseURL: ZHIPU_DEFAULT_BASE_URL },
        secrets: { apiKey: 'test-key-not-a-real-credential' },
      })
      s.use({ provider, model: { ...FLASH.model, ...broken } })
      expect(await s.send('Go on.')).toBe('provider-error')
      // Where a request went out, it did carry the image.
      expect(net.requests.map((request) => request.bodyText?.includes(large))).toEqual(
        Array.from({ length: requests }, () => true),
      )
      expect(said.length).toBeGreaterThan(0)
      expect(JSON.stringify(said)).not.toContain(large.slice(0, 16))
      const facts = await s.store.readRange({ sessionId: SESSION, limit: 1000 })
      const after = facts.entries.filter((entry) => entry.name !== 'tool/result')
      expect(JSON.stringify(after)).not.toContain(large.slice(0, 16))
    },
  )

  it('复现: fix-image-results 验收 4: a sub-agent’s own tool gives it the image by its model', async () => {
    const flash = adapter(FLASH, [
      [
        {
          id: 'call_a',
          name: 'Agent',
          args: { description: 'look', prompt: 'Take a screenshot.' },
        },
      ],
      ['call_1'],
      'A red square.',
      'It is red.',
    ])
    const s = open(flash, { results: [{ content: [shot(PNG)] }] })
    await s.service.selectProfile({
      sessionId: SESSION,
      profile: 'cowork',
      dedicated: absolutePath('/work'),
    })
    expect(await s.send('Have a look.')).toBe('completed')
    expect(afterCall(flash.net, 2)).toEqual([
      { role: 'tool', tool_call_id: 'call_1', content: MOVED },
      { role: 'user', content: [text(label(1)), imageUrl(PNG)] },
    ])
    // The parent has the child's words, not its image.
    expect(JSON.stringify(flash.net.requests[3]?.body)).not.toContain(PNG)
  })
})
