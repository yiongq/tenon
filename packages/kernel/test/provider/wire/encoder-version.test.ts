/**
 * `encoder.version` moves with the bytes (spec 02, 01 修补 7: 「encoder.version 是编码器自己的版本号，
 * 凡改变编码结果的提交都加一」; invariant 33 trusts it). One fixed request per wire, reaching the
 * paths an encoder change would touch — thinking, vendor fields and blocks, tool pairs, images, the
 * spec 02 keys — and a table of the `promptHash` every version of that encoder gives it. A second
 * request covers the vendor fields of text and tool_use blocks that go back to the same model.
 * claude-5-5-models adds a third request for thinking off with between_tools at version 4, and
 * fix-image-results a fourth for images in tool results: some a request carries, some left out.
 *
 * When this fails, the encoding changed: raise the wire's `ENCODER.version` by one and APPEND a row.
 * Never edit a row — an attempt recorded under that version was hashed from those bytes, and a
 * verifier re-encoding it trusts that "same encoder" means "same bytes".
 */
import { describe, expect, it } from 'vitest'
import {
  encodeAnthropicMessages,
  encodeOpenAIChat,
  encoderOf,
  modelWireHash,
} from '../../../src/index.js'
import type {
  ContentBlock,
  EncodedRequest,
  ModelInfo,
  ProviderRequest,
} from '../../../src/index.js'
import { MODEL_NOTES } from '../../../src/prompts/index.js'
import { canonicalHash } from '../../../src/provider/wire/shared.js'
import { PNG_DATA, SIGNATURE, TOOL, assistant, user } from './fixtures.js'
import { image } from './image-data.js'

/**
 * promptHash of the golden request, by encoder version. anthropic-messages 1 is ee2781a (step 6); 2 is
 * 3cb1249 (step 7), which added the top-level `cache_control` and left the version at 1; 3 judges the
 * vendor fields of text and tool_use blocks by their `vendorSource` (s6-spec-2, owner 2026-09-27) —
 * the golden text block has none, so its `citations` no longer go out. openai-chat never sent those
 * fields, so its bytes, and its version, stayed. openai-chat 2 writes the output limit under the
 * row's `maxTokensField` (M6 §对 01 的修补 3, T10): the golden row names `max_completion_tokens`, and
 * the same request on a row without the key is still row 1 (below).
 */
const GOLDEN: Readonly<
  Record<'anthropic-messages' | 'openai-chat', Readonly<Record<number, string>>>
> = {
  'anthropic-messages': {
    1: '19d4b9c002611705b354dff54d23898ea14195213b0e7da11f0c5174048f977f',
    2: '59a5fbf449219c9c34a2f8f127bde26bda8a920cbcacc2ec6d275034b8008866',
    3: 'e246329eaa8a7dd5129311efc0fb49b765740cd34a35c6fe3c70f9fdfb8c2f33',
    4: 'e246329eaa8a7dd5129311efc0fb49b765740cd34a35c6fe3c70f9fdfb8c2f33',
    5: 'e246329eaa8a7dd5129311efc0fb49b765740cd34a35c6fe3c70f9fdfb8c2f33',
    6: 'e246329eaa8a7dd5129311efc0fb49b765740cd34a35c6fe3c70f9fdfb8c2f33',
  },
  'openai-chat': {
    1: 'bf2278ab5d0fcfa5d95d523b4756ac6dfa0dcb9e220e6f525a596799c3e9e21a',
    2: 'bf62c43f6a9c9f044e9591bfd9cb43c739d0e7f6e348fb885876c0af8704703f',
    3: 'bf62c43f6a9c9f044e9591bfd9cb43c739d0e7f6e348fb885876c0af8704703f',
  },
}

/**
 * modelWireHash of the golden rows without `maxTokensField` (M6 不变量 5): naming it is what moves the
 * hash. The values are fix-image-results', which added `supportsVision` and `contextLimit` to
 * `WIRE_MODEL_FIELDS` (its §对 custom-vendors 的修改); both encoders' versions went up with it, so an
 * attempt recorded before is `not-covered` and never compared by this hash.
 */
const GOLDEN_WIRE_HASH: Readonly<Record<'anthropic-messages' | 'openai-chat', string>> = {
  'anthropic-messages': '891107a5e3d109b5e15cc27122e46965f7124ffc642332e15b456a8b8f51877c',
  'openai-chat': 'fff3d0dd9dc29e711f375c8105be0bb6ade8236427913304ba0dc705f71d7ce6',
}

/**
 * promptHash of the same-model fields request, by anthropic-messages version. It starts at 3, the
 * version that began judging these fields by their `vendorSource` (s6-spec-2): the rows before it
 * cannot be rehashed. openai-chat has none — a field set its guard would send back has no place on
 * that wire and is refused, so no bytes of it exist to pin.
 */
const GOLDEN_FIELDS: Readonly<Record<number, string>> = {
  3: '27ed911f5a28ddc03ecc8661edc48fbc0e6efc548da70ef8d059d9feb8a78ad2',
  4: '27ed911f5a28ddc03ecc8661edc48fbc0e6efc548da70ef8d059d9feb8a78ad2',
  5: '27ed911f5a28ddc03ecc8661edc48fbc0e6efc548da70ef8d059d9feb8a78ad2',
  6: '27ed911f5a28ddc03ecc8661edc48fbc0e6efc548da70ef8d059d9feb8a78ad2',
}

/** claude-5-5-models 验收 4: the off-shape request begins at encoder version 4. */
const GOLDEN_OFF: Readonly<Record<number, string>> = {
  4: 'f323de5eb43842e075f335eff60d663880eb19a3c1ac5627e6b42fb6eae5a446',
  5: 'f323de5eb43842e075f335eff60d663880eb19a3c1ac5627e6b42fb6eae5a446',
  6: 'f323de5eb43842e075f335eff60d663880eb19a3c1ac5627e6b42fb6eae5a446',
}

/**
 * fix-image-results 验收 15: the images request, from the version that began judging them. It holds
 * a note for every reason one is left out, so a change to a note alone moves these bytes too, and
 * with them the version: nothing of the notes is on the Tape to re-encode from.
 */
const GOLDEN_IMAGES: Readonly<
  Record<'anthropic-messages' | 'openai-chat', Readonly<Record<number, string>>>
> = {
  'openai-chat': { 3: 'a3d6bdcd83df0174fdb6eba642e1791220df9e48d7c9e1062ab86bd3c74a98ff' },
  'anthropic-messages': {
    5: '007cb2a971783c475445f545b6239ab392496c3592060f995359d0a3c4bf6707',
    6: '007cb2a971783c475445f545b6239ab392496c3592060f995359d0a3c4bf6707',
  },
}

/** From anthropic-messages 6: a failure that came back with nothing in it, one that did not fail, and a blank answer. */
const GOLDEN_SILENT: Readonly<Record<number, string>> = {
  6: '7ef46e8889fb5b9a3da6bbb4818bd1e959e5f514c1ca3edd8e97f6b9f88cacb7',
}

/** The images request on a row that reads none, which the table above never is. */
const GOLDEN_BLIND: typeof GOLDEN_IMAGES = {
  'anthropic-messages': {
    5: '0761fbc521c5b828263f47f0eee9d6826cbf54c34d1983d71b1d5820e04cc308',
    6: '0761fbc521c5b828263f47f0eee9d6826cbf54c34d1983d71b1d5820e04cc308',
  },
  'openai-chat': { 3: 'e809bec20f2e32afa76aebc5e2692ace4abc525bf78a037cb543f4b0b51032d2' },
}

/**
 * fix-image-results §规则 9: all of MODEL_NOTES.image, by the version of each encoder that writes
 * them. The words are in no fact on the Tape, so an encoder's version has to say which they were:
 * any change to any of them is a new version of both, one that never sends that very note included.
 */
const NOTES_HASH: typeof GOLDEN_IMAGES = {
  'anthropic-messages': {
    5: '55480208cdb7f0cd81bdb628eb38a44997b4439e686b11186a71e9b28631ba2a',
    6: '55480208cdb7f0cd81bdb628eb38a44997b4439e686b11186a71e9b28631ba2a',
  },
  'openai-chat': { 3: '55480208cdb7f0cd81bdb628eb38a44997b4439e686b11186a71e9b28631ba2a' },
}

/** Fixed here rather than read from a definition: a model-table edit is not an encoder change. */
const ANTHROPIC_ROW: ModelInfo = {
  id: 'claude-golden-1',
  providerId: 'anthropic',
  contextLimit: 200_000,
  maxOutputTokens: 16_000,
  reasoning: true,
  supportsToolCalling: true,
  supportsStreamingToolCalls: true,
  supportsVision: true,
  supportsCacheControl: true,
  thinkingPreservationFormat: 'signed-blocks',
  usageNeedsOptIn: false,
  thinkingSpec: {
    mode: 'adaptive',
    defaultOn: true,
    effortLevels: ['low', 'medium', 'high'],
    defaultEffort: 'medium',
    displays: ['summarized', 'omitted'],
    defaultDisplay: 'summarized',
  },
}

const BETWEEN_TOOLS_ROW: ModelInfo = {
  ...ANTHROPIC_ROW,
  thinkingSpec: {
    ...ANTHROPIC_ROW.thinkingSpec!,
    mode: 'adaptive-gated',
    disableMaxEffort: 'high',
    offType: 'between_tools',
  },
}

const OPENAI_ROW: ModelInfo = {
  id: 'glm-golden-1',
  providerId: 'zhipu',
  contextLimit: 128_000,
  maxOutputTokens: 8192,
  reasoning: true,
  supportsToolCalling: true,
  supportsStreamingToolCalls: true,
  supportsVision: true,
  supportsCacheControl: false,
  thinkingPreservationFormat: 'reasoning-content',
  reasoningEchoField: 'reasoning_content',
  usageNeedsOptIn: true,
  requestParams: { thinking: { type: 'enabled' }, tool_stream: true },
  thinkingSpec: { mode: 'effort-only', defaultOn: true, effortLevels: ['low', 'high', 'max'] },
  maxTokensField: 'max_completion_tokens',
}

/** OPENAI_ROW as a builtin row is: without M6's key, so 01's `max_tokens`. */
const { maxTokensField: _field, ...OPENAI_ROW_WITHOUT_FIELD } = OPENAI_ROW

/** A same-model history with a tool pair, an image, vendor fields and a vendor block, ending on user. */
function goldenRequest(model: ModelInfo): ProviderRequest {
  const provider = model.providerId
  const providerModel = model.id
  return {
    model,
    system: 'You are Tenon.',
    tools: [TOOL],
    effort: 'high',
    ...(provider === 'anthropic' ? { display: 'summarized' as const } : {}),
    messages: [
      user({ type: 'text', text: 'Read a.ts' }),
      assistant(
        {
          type: 'thinking',
          text: 'It asks for a file.',
          signature: SIGNATURE,
          provider,
          providerModel,
          vendorFields: { future_field: 1 },
        },
        { type: 'text', text: 'Reading.', vendorFields: { citations: [] } },
        { type: 'tool-request', id: 'call_golden_1', name: 'read_file', input: { path: 'a.ts' } },
        // The one kind each wire decodes: an unknown block, a call the vendor ran itself.
        provider === 'anthropic'
          ? {
              type: 'vendor',
              provider,
              providerModel,
              raw: { type: 'future_block', n: 1 },
              replay: 'same-model',
            }
          : {
              type: 'vendor',
              provider,
              providerModel,
              raw: { id: 'call_golden_mcp', type: 'mcp', mcp: { name: 'web_search' } },
              replay: 'never',
            },
      ),
      user(
        {
          type: 'tool-response',
          id: 'call_golden_1',
          isError: false,
          content: [{ type: 'text', text: 'export {}' }],
        },
        { type: 'image', mediaType: 'image/png', data: PNG_DATA },
      ),
      assistant({ type: 'text', text: 'It is empty.' }),
      user({ type: 'text', text: 'Thanks.' }),
    ],
  }
}

/** The same golden history, with thinking off and no tool definitions. */
function offGoldenRequest(): ProviderRequest {
  const { tools: _tools, ...request } = goldenRequest(BETWEEN_TOOLS_ROW)
  return { ...request, thinking: { enabled: false }, effort: 'high' }
}

/**
 * Text and tool_use blocks whose vendor fields came from this very model, so the guard merges them
 * back (spec 02, 01 修补 2; s6-spec-2) — including a stored key the block's own must win over.
 */
function fieldsGoldenRequest(model: ModelInfo): ProviderRequest {
  const source = { provider: model.providerId, providerModel: model.id }
  return {
    model,
    tools: [TOOL],
    messages: [
      user({ type: 'text', text: 'Read a.ts' }),
      assistant(
        {
          type: 'text',
          text: 'Reading.',
          vendorFields: { citations: [{ type: 'char_location', cited_text: 'a.ts' }] },
          vendorSource: source,
        },
        {
          type: 'tool-request',
          id: 'call_golden_2',
          name: 'read_file',
          input: { path: 'a.ts' },
          vendorFields: { future_tool: [1, 2], id: 'call_stored' },
          vendorSource: source,
        },
      ),
      user({
        type: 'tool-response',
        id: 'call_golden_2',
        isError: false,
        content: [{ type: 'text', text: 'export {}' }],
      }),
    ],
  }
}

/** One tool result per image: carried ones first and last, one of each kind left out between them. */
function imagesGoldenRequest(model: ModelInfo): ProviderRequest {
  const small = image('image/png', 10, 10)
  const results: readonly { readonly data: string; readonly isError?: boolean }[] = [
    { data: small },
    { data: 'bm90IGFuIGltYWdl' },
    { data: image('image/gif', 10, 10) },
    { data: image('image/png', 9000, 10) },
    { data: small, isError: true },
    ...Array.from({ length: 100 }, () => ({ data: small })),
  ]
  return {
    model,
    tools: [TOOL],
    messages: [
      user({ type: 'text', text: 'Look at these.' }),
      ...results.flatMap(({ data, isError = false }, i) => {
        const id = `call_golden_image_${String(i)}`
        return [
          assistant({ type: 'tool-request', id, name: 'read_file', input: { path: 'a.png' } }),
          user({
            type: 'tool-response',
            id,
            isError,
            content: [
              { type: 'text', text: 'An image.' },
              { type: 'image', mediaType: 'image/png', data },
            ],
          }),
        ]
      }),
    ],
  }
}

const silent = (id: string, isError: boolean): ContentBlock => ({
  type: 'tool-response',
  id,
  isError,
  content: [{ type: 'text', text: '' }],
})
const call = (id: string) => ({ type: 'tool-request', id, name: 'read_file', input: {} }) as const

function versionOf(encoded: EncodedRequest): number {
  const encoder = encoderOf(encoded)
  if (encoder === null) throw new Error('no encoder recorded')
  return encoder.version
}

const imageTables = (wire: 'anthropic-messages' | 'openai-chat') => [
  GOLDEN_IMAGES[wire],
  GOLDEN_BLIND[wire],
  NOTES_HASH[wire],
]

function goldenTables(
  wire: 'anthropic-messages' | 'openai-chat',
): readonly Readonly<Record<number, string>>[] {
  return wire === 'anthropic-messages'
    ? [GOLDEN[wire], GOLDEN_FIELDS, GOLDEN_OFF, GOLDEN_SILENT, ...imageTables(wire)]
    : [GOLDEN[wire], ...imageTables(wire)]
}

function newestVersion(wire: 'anthropic-messages' | 'openai-chat'): number {
  return Math.max(...goldenTables(wire).flatMap((table) => Object.keys(table).map(Number)))
}

describe('encoder.version moves with the bytes (01 修补 7, invariant 33)', () => {
  const cases = [
    ['anthropic-messages', encodeAnthropicMessages(goldenRequest(ANTHROPIC_ROW), 'anthropic')],
    ['openai-chat', encodeOpenAIChat(goldenRequest(OPENAI_ROW), 'zhipu')],
  ] as const
  for (const [wire, encoded] of cases) {
    it(`claude-5-5-models 验收 4: ${wire}: the current version is the newest row, and its row is these bytes`, () => {
      const rows = GOLDEN[wire]
      expect(versionOf(encoded)).toBe(newestVersion(wire))
      expect(
        encoded.promptHash,
        `The ${wire} encoding changed. Raise its ENCODER.version by one and append a row; never edit one.`,
      ).toBe(rows[versionOf(encoded)])
      // A version must change at least one request, or introduce a new golden request.
      const tables = goldenTables(wire)
      for (let version = 2; version <= newestVersion(wire); version += 1) {
        expect(
          tables.some(
            (table) => table[version] !== undefined && table[version] !== table[version - 1],
          ),
          `${wire} version ${version} must change bytes in at least one table or start a new table`,
        ).toBe(true)
      }
    })
  }

  it('claude-5-5-models 验收 4: anthropic-messages: same-model text and tool_use fields have their own table', () => {
    const encoded = encodeAnthropicMessages(fieldsGoldenRequest(ANTHROPIC_ROW), 'anthropic')
    // Both field sets pass the guard, so these bytes are the merge-back path and not a drop.
    expect(encoded.thinkingDecisions).toEqual([
      { action: 'replay', reason: 'same-model' },
      { action: 'replay', reason: 'same-model' },
    ])
    expect(versionOf(encoded)).toBe(newestVersion('anthropic-messages'))
    expect(
      encoded.promptHash,
      'The anthropic-messages encoding changed. Raise its ENCODER.version by one and append a row to both tables; never edit one.',
    ).toBe(GOLDEN_FIELDS[versionOf(encoded)])
  })

  it('claude-5-5-models 验收 4: between_tools off has its own golden table from version 4', () => {
    const encoded = encodeAnthropicMessages(offGoldenRequest(), 'anthropic')
    expect(versionOf(encoded)).toBe(newestVersion('anthropic-messages'))
    expect(encoded.body).toHaveProperty('thinking', { type: 'between_tools' })
    expect(encoded.body).not.toHaveProperty('tools')
    expect(encoded.promptHash).toBe(GOLDEN_OFF[versionOf(encoded)])
  })

  it.each([
    ['anthropic-messages', ANTHROPIC_ROW, ['unreadable', 'failed-result', 'too-many'], '9000x10'],
    ['openai-chat', OPENAI_ROW, ['unreadable', 'too-many'], 'does not accept image/gif'],
  ] as const)(
    'fix-image-results 验收 15: %s: images in tool results have their own table',
    (wire, model, reasons, slot) => {
      const encoded =
        wire === 'anthropic-messages'
          ? encodeAnthropicMessages(imagesGoldenRequest(model), 'anthropic')
          : encodeOpenAIChat(imagesGoldenRequest(model), 'zhipu')
      expect(versionOf(encoded)).toBe(newestVersion(wire))
      const body = JSON.stringify(encoded.body)
      for (const reason of reasons) expect(body).toContain(MODEL_NOTES.image.notSent[reason])
      expect(body).toContain(slot)
      expect(
        encoded.promptHash,
        'What replaces an image changed. Raise ENCODER.version of both wires and PROMPT_LAYER_VERSION by one, and append rows; never edit one.',
      ).toBe(GOLDEN_IMAGES[wire][versionOf(encoded)])
    },
  )

  it.each([
    ['anthropic-messages', encodeAnthropicMessages, ANTHROPIC_ROW],
    ['openai-chat', encodeOpenAIChat, OPENAI_ROW],
  ] as const)(
    'fix-image-results 验收 15: %s: the version says which words stood in for an image',
    (wire, encode, model) => {
      const blind = encode(
        imagesGoldenRequest({ ...model, supportsVision: false }),
        model.providerId,
      )
      expect(JSON.stringify(blind.body)).toContain(MODEL_NOTES.image.notSent['no-vision'])
      expect(versionOf(blind)).toBe(newestVersion(wire))
      expect(blind.promptHash).toBe(GOLDEN_BLIND[wire][versionOf(blind)])
      expect(
        canonicalHash(MODEL_NOTES.image, 'the image notes'),
        `MODEL_NOTES.image changed. Raise the ${wire} ENCODER.version by one and append a row to NOTES_HASH; never edit one.`,
      ).toBe(NOTES_HASH[wire][versionOf(blind)])
    },
  )

  it('anthropic-messages: a failure with nothing in it has its own table from version 6', () => {
    const encoded = encodeAnthropicMessages(
      {
        model: ANTHROPIC_ROW,
        messages: [
          assistant(call('call_golden_failed'), call('call_golden_fine')),
          user(silent('call_golden_failed', true), silent('call_golden_fine', false)),
          assistant({ type: 'text', text: '\n\n' }),
          user({ type: 'text', text: 'Well?' }),
        ],
      },
      'anthropic',
    )
    expect(JSON.stringify(encoded.body)).toContain(MODEL_NOTES.connectorEmpty)
    expect(versionOf(encoded)).toBe(newestVersion('anthropic-messages'))
    expect(encoded.promptHash).toBe(GOLDEN_SILENT[versionOf(encoded)])
  })

  it('fix-image-results 验收 14: the requests without an image in a tool result kept their bytes', () => {
    // One text to a result: the versions that began judging images changed nothing else.
    expect(GOLDEN['anthropic-messages'][5]).toBe(GOLDEN['anthropic-messages'][4])
    expect(GOLDEN_FIELDS[5]).toBe(GOLDEN_FIELDS[4])
    expect(GOLDEN_OFF[5]).toBe(GOLDEN_OFF[4])
    expect(GOLDEN['openai-chat'][3]).toBe(GOLDEN['openai-chat'][2])
  })

  it('M6 不变量 5: a row without maxTokensField is still openai-chat 1’s bytes and modelWireHash', () => {
    const encoded = encodeOpenAIChat(goldenRequest(OPENAI_ROW_WITHOUT_FIELD), 'zhipu')
    expect(
      encoded.promptHash,
      'A row without maxTokensField must encode as before M6: builtin rows never write the key.',
    ).toBe(GOLDEN['openai-chat'][1])
    expect(encoded.body).toHaveProperty('max_tokens', 8192)
    expect(encoded.body).not.toHaveProperty('max_completion_tokens')
    // Row 2's request differs only by the key the row names, carrying the same limit.
    const named = encodeOpenAIChat(goldenRequest(OPENAI_ROW), 'zhipu')
    expect(named.body).toHaveProperty('max_completion_tokens', 8192)
    expect(named.body).not.toHaveProperty('max_tokens')
    expect(modelWireHash(OPENAI_ROW_WITHOUT_FIELD)).toBe(GOLDEN_WIRE_HASH['openai-chat'])
    expect(modelWireHash(ANTHROPIC_ROW)).toBe(GOLDEN_WIRE_HASH['anthropic-messages'])
    // The key is a wire field: naming it moves the hash.
    expect(modelWireHash(OPENAI_ROW)).not.toBe(GOLDEN_WIRE_HASH['openai-chat'])
  })
})
