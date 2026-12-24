/**
 * A connector's image in whole Runs (fix-image-results): the result stays in the history, so what a
 * vendor will not take has to be left out of every request after it, or no message gets through
 * again. Real adapters on a recording network; the rules image by image are wire/image.test.ts's.
 */
import { describe, expect, it } from 'vitest'
import { anthropicDefinition, createMemoryTapeStore } from '../../src/index.js'
import type { McpConnection, McpToolSource, ModelInfo } from '../../src/index.js'
import { MODEL_NOTES } from '../../src/prompts/index.js'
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
import { image } from '../provider/wire/image-data.js'
import { instantHost } from './support.js'

const IDENTITY = { userId: 'i-user', tenantId: 'i-tenant', profileDir: '/tenon/i' }
const SESSION = '3d1d9a2e-6b3d-4a71-9f52-0c8de7a11bb1'
const SHOT = 'browser__shot'
const PNG = image('image/png', 64, 64)
const NOTES = MODEL_NOTES.image.notSent

interface Returned {
  readonly content: readonly unknown[]
  readonly isError?: boolean
}

/** A connector whose one tool answers each call with the next of `results`. */
function browser(results: readonly Returned[]): McpToolSource {
  const queue = [...results]
  const connection = {
    listTools: () => Promise.resolve([{ name: 'shot', inputSchema: { type: 'object' } }]),
    callTool: () => {
      const next = queue.shift()
      if (next === undefined) throw new Error('no result queued')
      return Promise.resolve({ content: [...next.content], isError: next.isError === true })
    },
  } as unknown as McpConnection
  return { serverId: 'browser', connection }
}

function anthropicRow(id = 'claude-opus-5-5'): ModelInfo {
  const model = anthropicDefinition.builtinModels.find((row) => row.id === id)
  if (model === undefined) throw new Error(`no ${id} row`)
  return model
}

/** One tool call answered by `result`, then a plain message; the bodies of the requests sent. */
async function shotThenMessage(model: ModelInfo, result: Returned) {
  const call = { id: 'toolu_1', name: SHOT, args: '{}' }
  const net = fakeNetwork(
    [
      anthropicFixture.turnFrames(['Looking.'], [call], 'tool_use'),
      anthropicFixture.turnFrames(['Done.'], [], 'end_turn'),
      anthropicFixture.turnFrames(['Two.'], [], 'end_turn'),
    ].map((frames) => ({ kind: 'sse' as const, frames })),
    {
      checkRequest: (request) => {
        assertToolPairing(request)
        assertLastTurnIsUser(request)
        assertImagesInline(request)
      },
    },
  )
  const provider = anthropicDefinition.create({
    network: net,
    clock: { now: () => 0, setTimeout: () => () => undefined },
    config: { baseURL: 'https://api.anthropic.test' },
    secrets: { apiKey: 'test-key-not-a-real-credential' },
  })
  const loop = createTestLoopPorts({
    connector: { provider, model, mcpSources: [browser([result])] },
  })
  const service = createTestSessionService(
    {
      host: instantHost(),
      tape: createMemoryTapeStore({ identity: IDENTITY }),
      ids: createCounterIds(),
      inspectors: [],
      connector: loop.connector,
      protectedFiles: [],
    },
    { tools: {}, userSetting: () => ({ userSetting: 'always-allow' }) },
  )
  service.bindLoop(loop)
  const ends: unknown[] = []
  for (const text of ['Take a screenshot.', 'What is 1 + 1?']) {
    // oxlint-disable-next-line no-await-in-loop -- one Run after another
    const sent = await service.send({ sessionId: SESSION, origin: null, text })
    if (sent.status !== 'started') throw new Error(`not started: ${JSON.stringify(sent)}`)
    // oxlint-disable-next-line no-await-in-loop -- one Run after another
    ends.push((await loop.runEnded({ runId: sent.runId })).reason.code)
  }
  const results = net.requests.slice(1).map((request) => {
    const { messages } = request.body as {
      messages: readonly { readonly content: readonly Record<string, unknown>[] }[]
    }
    return messages.flatMap((m) => m.content).find((b) => b['type'] === 'tool_result')
  })
  expect(net.checkFailures).toEqual([])
  return { ends, results, body: JSON.stringify(net.requests.at(-1)?.body) }
}

const text = (value: string) => ({ type: 'text', text: value })
const shot = (data: string, mimeType = 'image/png') => ({ type: 'image', data, mimeType })

describe('an image in a connector’s result, on the Anthropic wire', () => {
  it('a model that sees images gets it in the result, where the connector put it', async () => {
    const run = await shotThenMessage(anthropicRow(), {
      content: [text('before'), shot(PNG), text('after')],
    })
    expect(run.ends).toEqual(['completed', 'completed'])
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
    const run = await shotThenMessage(anthropicRow(), {
      content: [text('The page crashed.'), shot(PNG)],
      isError: true,
    })
    expect(run.ends).toEqual(['completed', 'completed'])
    const sent = {
      type: 'tool_result',
      tool_use_id: 'toolu_1',
      is_error: true,
      content: [text('The page crashed.'), text(NOTES['failed-result'])],
    }
    expect(run.results).toEqual([sent, sent])
  })

  it('复现: fix-image-results 验收 2: a row that cannot read images is sent none', async () => {
    const run = await shotThenMessage(
      { ...anthropicRow(), supportsVision: false },
      { content: [text('Here it is.'), shot(PNG)] },
    )
    expect(run.ends).toEqual(['completed', 'completed'])
    for (const result of run.results) {
      expect(result).toMatchObject({ content: [text('Here it is.'), text(NOTES['no-vision'])] })
    }
    expect(run.body).not.toContain(PNG)
  })

  it('复现: fix-image-results 验收 6、7: an unreadable image is left out, a mislabelled one goes as what it is', async () => {
    const jpeg = image('image/jpeg', 64, 64)
    const run = await shotThenMessage(anthropicRow(), {
      content: [shot('bm90IGFuIGltYWdl'), shot(jpeg)],
    })
    expect(run.ends).toEqual(['completed', 'completed'])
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
