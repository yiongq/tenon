/**
 * A step group's words (stream-progress §步骤组「做完」, 验收 4, 5, 22): the catalogue's sentences for
 * a finished group, with every value from a tool's input or a connector as a piece of its own. Groups
 * are built the way a redraw builds them, from stored rows through `threadFromRows`.
 */
import { messageRowSchema, toolOutcomeViewSchema } from '@tenon-app/contracts'
import type { McpServerView, ToolOutcomeViewContract } from '@tenon-app/contracts'
import type { TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import { groupSummary, stepGroupsOf } from '../src/renderer/src/lib/step-groups.js'
import type { StepGroup } from '../src/renderer/src/lib/step-groups.js'
import { sentencePieces, summaryPieces } from '../src/renderer/src/lib/step-words.js'
import type { Piece } from '../src/renderer/src/lib/step-words.js'
import { toolSentence } from '../src/renderer/src/lib/tool-sentence.js'
import { threadFromRows } from '../src/renderer/src/runtime/thread-model.js'

const SESSION = '0f1e2d3c-4b5a-4697-8899-aabbccddeeff'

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
const FAILED = view({ isError: true })
const NOT_RUN = view({ state: 'not-run', source: 'user-rejected', isError: true })
const STOPPED = view({ state: 'aborted', source: 'stopped', isError: true })
const OWN = view({
  permission: { verdict: 'allow', code: 'own-output-read', facts: { toolName: 'Read' } },
})

interface Call {
  readonly name: string
  readonly input: Record<string, unknown>
  readonly outcome: ToolOutcomeViewContract
}
const bash = (command: string, outcome = OK): Call => ({
  name: 'Bash',
  input: { command },
  outcome,
})
const read = (path: string, outcome = OK): Call => ({
  name: 'Read',
  input: { file_path: path },
  outcome,
})

/** One reply that made these calls, as a redraw reads it. */
function group(calls: readonly Call[]): StepGroup {
  const rows = [
    messageRowSchema.parse({
      sessionId: SESSION,
      messageId: 'm1',
      orderSeq: 1,
      role: 'assistant',
      status: 'complete',
      content: calls.map((call, i) => ({
        type: 'tool-request',
        id: `t${String(i)}`,
        name: call.name,
        input: call.input,
      })),
      calls: calls.map((call, i) => ({ callKey: `k${String(i)}`, outcome: call.outcome })),
      entryId: 1,
      createdAt: 1,
      updatedAt: 1,
    }),
  ]
  const groups = stepGroupsOf(threadFromRows(rows).turns, null, false)
  expect(groups).toHaveLength(1)
  return groups[0] as StepGroup
}

const joined = (pieces: readonly Piece[]): string => pieces.map((piece) => piece.text).join('')
const params = (pieces: readonly Piece[]): string[] =>
  pieces.filter((piece) => piece.param).map((piece) => piece.text)

let zh: TFunction
let en: TFunction
const fail = (message: string) => {
  throw new Error(message)
}
beforeAll(async () => {
  zh = (await createI18n('zh-CN', fail)).t
  en = (await createI18n('en', fail)).t
})

const line = (
  t: TFunction,
  calls: readonly Call[],
  servers?: Parameters<typeof summaryPieces>[2],
) => summaryPieces(t, groupSummary(group(calls)), servers)

describe('stream-progress 验收 4: 小结按类计数', () => {
  it('says what was done by kind, in the table’s order, items apart with 「，」', () => {
    const pieces = line(zh, [
      bash('pnpm test'),
      read('/a'),
      read('/b'),
      read('/a'),
      { name: 'Grep', input: { pattern: 'x' }, outcome: OK },
    ])
    expect(joined(pieces)).toBe('读了 2 个文件，查找 1 次，运行了 1 条命令')
    expect(params(pieces)).toEqual([])
    expect(joined(line(en, [read('/a'), bash('x')]))).toBe('Read 1 file, Ran 1 command')
  })

  it('writes edits and deletes with no number, and a group of reading back its own output as 「读文件」', () => {
    const edit = (path: string): Call => ({
      name: 'Edit',
      input: { file_path: path },
      outcome: view({ effect: 'write' }),
    })
    expect(joined(line(zh, [edit('/a'), edit('/b')]))).toBe('改了文件')
    expect(joined(line(zh, [read('/a', OWN), read('/b', OWN)]))).toBe('读文件')
  })

  it('counts hand-offs to a subtask', () => {
    const agent: Call = { name: 'Agent', input: { description: 'look' }, outcome: OK }
    expect(joined(line(zh, [agent, agent]))).toBe('交给子任务 2 次')
    expect(joined(line(en, [agent]))).toBe('Handed to a subtask 1 time')
  })
})

describe('stream-progress 验收 5: 没做成写成字', () => {
  it.each([
    [
      'one failed, one not run',
      [bash('pnpm test', FAILED), bash('pnpm lint', NOT_RUN)],
      '失败：运行 pnpm test，1 步没执行',
    ],
    [
      'two failed',
      [bash('pnpm test', FAILED), bash('pnpm lint', FAILED)],
      '失败：运行 pnpm test，还有 1 步没做成',
    ],
    [
      'two not run',
      [bash('pnpm test', NOT_RUN), bash('pnpm lint', NOT_RUN)],
      '没执行：运行 pnpm test，还有 1 步没执行',
    ],
    [
      'one stopped, one not run',
      [bash('pnpm test', STOPPED), bash('pnpm lint', NOT_RUN)],
      '运行命令，1 步已停止，1 步没执行',
    ],
    [
      'done ones first',
      [read('/a'), read('/b'), bash('pnpm test', FAILED)],
      '读了 2 个文件，1 步没做成',
    ],
    [
      'own output read, then a refused command',
      [read('/a', OWN), bash('rm -rf x', NOT_RUN)],
      '没执行：运行 rm -rf x',
    ],
  ] as const)('%s', (_name, calls, words) => {
    expect(joined(line(zh, calls))).toBe(words)
  })

  it('writes the English the same way', () => {
    expect(joined(line(en, [bash('pnpm test', FAILED), bash('pnpm lint', NOT_RUN)]))).toBe(
      'Failed: Run pnpm test, 1 step not run',
    )
    expect(
      joined(line(en, [bash('pnpm test', NOT_RUN), bash('b', NOT_RUN), bash('c', NOT_RUN)])),
    ).toBe('Not run: Run pnpm test, 2 more steps not run')
  })
})

describe('stream-progress 验收 22: 不可信文本', () => {
  it('keeps a command that reads like Tenon’s count inside its own piece', () => {
    const pieces = line(zh, [bash('pnpm test，还有 3 步没执行', NOT_RUN), bash('b', NOT_RUN)])
    expect(params(pieces)).toEqual(['pnpm test，还有 3 步没执行'])
    expect(pieces.at(-1)).toEqual({ text: '，还有 1 步没执行', param: false })
    expect(pieces[0]).toEqual({ text: '没执行：运行 ', param: false })
  })

  it('escapes markup and control characters as plain text inside the piece', () => {
    const pieces = line(zh, [bash('<b>x</b> [x](y) ​‮', FAILED)])
    expect(params(pieces)).toEqual(['<b>x</b> [x](y) \\u{200B}\\u{202E}'])
  })

  it('keeps a connector’s display name and tool name inside pieces of their own', () => {
    const servers: Pick<McpServerView, 'displayName' | 'toolViews'>[] = [
      {
        displayName: 'Notes，还有 3 步没执行',
        toolViews: [{ mappedName: 'mcp__notes__x', originalName: 'x，还有 3 步没执行' }],
      } as unknown as Pick<McpServerView, 'displayName' | 'toolViews'>,
    ]
    const connector: Call = { name: 'mcp__notes__x', input: {}, outcome: NOT_RUN }
    const pieces = line(zh, [connector], servers)
    expect(params(pieces)).toEqual(['Notes，还有 3 步没执行', 'x，还有 3 步没执行'])
    expect(
      pieces
        .filter((piece) => !piece.param)
        .map((piece) => piece.text)
        .join('|'),
    ).not.toContain('还有 3 步')
  })
})

describe('stream-progress §步骤组: a row’s sentence in pieces', () => {
  it.each([
    'Read',
    'Write',
    'Edit',
    'Delete',
    'Bash',
    'Glob',
    'Grep',
    'WebSearch',
    'WebFetch',
    'Agent',
    'mcp__x__y',
  ])('joins back to the row’s own sentence (%s), both tenses, both languages', (name) => {
    const input = {
      file_path: '/p',
      command: 'c',
      pattern: 'p',
      query: 'q',
      url: 'https://u',
      description: 'd',
    }
    for (const t of [zh, en])
      for (const done of [false, true])
        expect(joined(sentencePieces(t, name, input, [], done))).toBe(
          toolSentence(t, name, input, [], done),
        )
  })
})
