/**
 * The one line a tool call shows, and the catalogue lookup for keys built from data (spec 02
 * §界面范围 `ToolRow`, §最小审批卡「排队行」, `TurnSummaryLine`; plan step 20). A sentence by tool name,
 * with the argument that says what it touches, shown as it is; a tool the catalogue does not name — a
 * connector's — gets the generic sentence with its name. Real catalogues, both locales.
 */
import type { McpServerView } from '@tenon-app/contracts'
import type { TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import { toolObject, toolSentence } from '../src/renderer/src/lib/tool-sentence.js'
import { tx } from '../src/renderer/src/lib/tx.js'

const t: Record<'en' | 'zh-CN', TFunction> = {} as never
const errors: string[] = []

beforeAll(async () => {
  for (const lng of ['en', 'zh-CN'] as const) {
    // oxlint-disable-next-line no-await-in-loop -- two instances, built one after the other
    t[lng] = (await createI18n(lng, (message) => errors.push(message))).t
  }
})

/** Each catalogue tool, the argument that names what it touches, and the two sentences. */
const NAMED: ReadonlyArray<
  readonly [name: string, input: Record<string, unknown>, en: string, zh: string]
> = [
  ['Read', { file_path: '/w/notes.md', offset: 3 }, 'Read /w/notes.md', '读取 /w/notes.md'],
  ['Write', { file_path: '/w/out.txt', content: 'x' }, 'Write /w/out.txt', '写入 /w/out.txt'],
  ['Edit', { file_path: '/w/a.ts', old_string: 'a' }, 'Edit /w/a.ts', '编辑 /w/a.ts'],
  ['Bash', { command: 'ls -la', description: 'list' }, 'Run ls -la', '运行 ls -la'],
  ['Glob', { pattern: '**/*.ts' }, 'Find files matching **/*.ts', '查找匹配 **/*.ts 的文件'],
  ['Grep', { pattern: 'TODO', path: '/w' }, 'Search files for TODO', '在文件里搜索 TODO'],
  ['WebSearch', { query: 'tenon joint' }, 'Search the web for tenon joint', '联网搜索 tenon joint'],
  [
    'WebFetch',
    { url: 'https://a.example/x' },
    'Fetch https://a.example/x',
    '抓取 https://a.example/x',
  ],
  [
    'Agent',
    { description: 'survey the repo', prompt: 'p' },
    'Hand a subtask to an agent: survey the repo',
    '把子任务交给 agent：survey the repo',
  ],
  ['AskUserQuestion', { questions: [] }, 'Ask you a question', '向你提问'],
]

describe('toolSentence', () => {
  it.each(NAMED)('says what %s touches, in both locales', (name, input, en, zh) => {
    expect(toolSentence(t.en, name, input)).toBe(en)
    expect(toolSentence(t['zh-CN'], name, input)).toBe(zh)
    expect(errors).toEqual([])
  })

  it('shows an argument as it is: no JSON quoting, and ICU syntax in it is not read as a slot', () => {
    const command = `echo "a {b}" && printf '%s' it's`
    expect(toolSentence(t.en, 'Bash', { command })).toBe(`Run ${command}`)
    expect(toolSentence(t['zh-CN'], 'Bash', { command })).toBe(`运行 ${command}`)
    expect(errors).toEqual([])
  })

  it('escapes the argument as the card does (②′): a row never reads differently from its card', () => {
    // The override would flip what follows it; the tag letters would say nothing at all.
    const path = '/w/invoice\u202Etxt.exe'
    expect(toolSentence(t.en, 'Read', { file_path: path })).toBe('Read /w/invoice\\u{202E}txt.exe')
    expect(toolSentence(t['zh-CN'], 'Write', { file_path: path })).toBe(
      '写入 /w/invoice\\u{202E}txt.exe',
    )
    expect(toolSentence(t.en, 'Bash', { command: 'ls\u{E0041}\nrm x' })).toBe(
      'Run ls\\u{E0041}⏎\nrm x',
    )
    // A connector's tool name is content too.
    expect(toolSentence(t.en, 'fs__lo\u200Bok', {})).toBe('Use fs__lo\\u{200B}ok')
    expect(errors).toEqual([])
  })

  it('gives a tool the catalogue does not name the generic sentence, with its name', () => {
    expect(toolSentence(t.en, 'fs__look', { at: '/x' })).toBe('Use fs__look')
    expect(toolSentence(t['zh-CN'], 'fs__look', { at: '/x' })).toBe('使用 fs__look')
  })

  it('treats a tool named like an Object.prototype member as a connector tool', () => {
    // A connector may call its tool anything; `in` would find these on the prototype.
    for (const name of ['toString', 'constructor', 'hasOwnProperty', '__proto__']) {
      expect(toolSentence(t.en, name, {})).toBe(`Use ${name}`)
    }
  })

  it('presentation-r1 验收 6: a connector call names the connector and the tool’s own name; a deleted connector falls back to the mapped name', () => {
    const servers: Pick<McpServerView, 'displayName' | 'toolViews'>[] = [
      {
        displayName: 'Notes\u200B desk',
        toolViews: [
          {
            originalName: 'look / up\u202E',
            mappedName: 'notes__look_up__hash',
          } as McpServerView['toolViews'][number],
        ],
      },
    ]
    for (const locale of ['en', 'zh-CN'] as const) {
      expect(toolSentence(t[locale], 'notes__look_up__hash', {}, servers)).toBe(
        locale === 'en'
          ? 'Use look / up\\u{202E} from Notes\\u{200B} desk'
          : '使用 Notes\\u{200B} desk 的 look / up\\u{202E}',
      )
      expect(toolSentence(t[locale], 'notes__look_up__hash', {}, [])).toBe(
        locale === 'en' ? 'Use notes__look_up__hash' : '使用 notes__look_up__hash',
      )
      expect(toolSentence(t[locale], 'notes__truncated', {}, servers)).toBe(
        locale === 'en' ? 'Use notes__truncated' : '使用 notes__truncated',
      )
      expect(toolSentence(t[locale], 'Read', { file_path: '/a' }, servers)).toBe(
        locale === 'en' ? 'Read /a' : '读取 /a',
      )
    }
    expect(errors).toEqual([])
  })

  it('never writes undefined or an object into the sentence when the argument is missing or odd', () => {
    for (const input of [
      {},
      { file_path: 42 },
      { file_path: { nested: true } },
      { file_path: null },
    ]) {
      const sentence = toolSentence(t.en, 'Read', input)
      expect(sentence.startsWith('Read')).toBe(true)
      expect(sentence).not.toMatch(/undefined|null|\[object|42|nested/)
    }
  })
})

/** The same calls once they went through: what they did, not what they are doing. */
const DONE: ReadonlyArray<
  readonly [name: string, input: Record<string, unknown>, en: string, zh: string]
> = [
  ['Read', { file_path: '/w/notes.md' }, 'Read /w/notes.md', '读取了 /w/notes.md'],
  ['Write', { file_path: '/w/out.txt' }, 'Wrote /w/out.txt', '写入了 /w/out.txt'],
  ['Edit', { file_path: '/w/a.ts' }, 'Edited /w/a.ts', '编辑了 /w/a.ts'],
  ['Delete', { file_path: '/w/old.txt' }, 'Deleted /w/old.txt', '删除了 /w/old.txt'],
  ['Bash', { command: 'ls -la' }, 'Ran ls -la', '运行了 ls -la'],
  ['Glob', { pattern: '**/*.ts' }, 'Found files matching **/*.ts', '查找了匹配 **/*.ts 的文件'],
  ['Grep', { pattern: 'TODO' }, 'Searched files for TODO', '在文件里搜索了 TODO'],
  [
    'WebSearch',
    { query: 'tenon joint' },
    'Searched the web for tenon joint',
    '联网搜索了 tenon joint',
  ],
  [
    'WebFetch',
    { url: 'https://a.example/x' },
    'Fetched https://a.example/x',
    '抓取了 https://a.example/x',
  ],
  [
    'Agent',
    { description: 'survey' },
    'Handed a subtask to an agent: survey',
    '把子任务交给了 agent：survey',
  ],
  ['AskUserQuestion', { questions: [] }, 'Asked you a question', '向你提了问'],
]

describe('toolSentence, done', () => {
  it.each(DONE)('says what %s did, in both locales', (name, input, en, zh) => {
    expect(toolSentence(t.en, name, input, [], true)).toBe(en)
    expect(toolSentence(t['zh-CN'], name, input, [], true)).toBe(zh)
    expect(errors).toEqual([])
  })

  it('has a done sentence for every tool that has a plain one, and only the verb differs from it', () => {
    const plain = new Set(NAMED.map(([name]) => name))
    plain.add('Delete')
    expect(new Set(DONE.map(([name]) => name))).toEqual(plain)
    // The argument is shown the same way: a row must not read differently from its card.
    const withArg = DONE.filter(([, input]) => typeof Object.values(input)[0] === 'string')
    for (const [name, input] of withArg) {
      const arg = String(Object.values(input)[0])
      expect(toolSentence(t.en, name, input, [], true)).toContain(arg)
      expect(toolSentence(t['zh-CN'], name, input, [], true)).toContain(arg)
    }
  })

  it('keeps the argument escaped as the card does', () => {
    const path = '/w/invoice\u202Etxt.exe'
    expect(toolSentence(t.en, 'Write', { file_path: path }, [], true)).toBe(
      'Wrote /w/invoice\\u{202E}txt.exe',
    )
    expect(toolSentence(t['zh-CN'], 'Read', { file_path: path }, [], true)).toBe(
      '读取了 /w/invoice\\u{202E}txt.exe',
    )
  })

  it('gives a connector tool its done sentence too, with the name it has now', () => {
    const servers: Pick<McpServerView, 'displayName' | 'toolViews'>[] = [
      {
        displayName: 'Notes',
        toolViews: [{ mappedName: 'notes__echo', originalName: 'echo' } as never],
      },
    ]
    expect(toolSentence(t.en, 'notes__echo', {}, servers, true)).toBe('Used echo from Notes')
    expect(toolSentence(t['zh-CN'], 'notes__echo', {}, servers, true)).toBe('使用了 Notes 的 echo')
    expect(toolSentence(t.en, 'notes__gone', {}, servers, true)).toBe('Used notes__gone')
    expect(toolSentence(t['zh-CN'], 'notes__gone', {}, [], true)).toBe('使用了 notes__gone')
    // Not done: the sentence is what it always was.
    expect(toolSentence(t.en, 'notes__echo', {}, servers)).toBe('Use echo from Notes')
  })
})

describe('toolObject', () => {
  it('names the path or the command a queued row stands for, else the tool', () => {
    expect(toolObject('Write', { file_path: '/w/b.txt', content: 'x' })).toBe('/w/b.txt')
    expect(toolObject('Edit', { file_path: '/w/c.txt' })).toBe('/w/c.txt')
    expect(toolObject('Bash', { command: 'rm -rf build', description: 'clean' })).toBe(
      'rm -rf build',
    )
    expect(toolObject('fs__look', { at: '/x' })).toBe('fs__look')
    expect(toolObject('AskUserQuestion', { questions: [] })).toBe('AskUserQuestion')
    expect(toolObject('Write', { file_path: 7 })).toBe('Write')
    // The raw value: the queued row escapes it where it draws it, as the card does.
    expect(toolObject('Write', { file_path: '/w/a\u202Eb' })).toBe('/w/a\u202Eb')
  })
})

describe('tx', () => {
  it('reads a key built from data, with and without slots', () => {
    expect(tx(t.en, 'confirm.scope.once')).toBe('Just this once')
    expect(tx(t['zh-CN'], 'confirm.scope.once')).toBe('只这一次')
    const facts = { cwd: '/w' }
    expect(tx(t.en, 'confirm.cwd', facts)).toBe('in /w')
    expect(tx(t['zh-CN'], 'confirm.cwd', facts)).toBe('位于 /w')
    expect(errors).toEqual([])
  })

  it('renders each summary category and its separator in both locales', () => {
    expect(tx(t.en, 'summary.read', { count: 3 })).toBe('Read 3 files')
    expect(tx(t.en, 'summary.search', { count: 2 })).toBe('Searched files 2 times')
    expect(tx(t.en, 'summary.write', { count: 1 })).toBe('Changed 1 file')
    expect(tx(t.en, 'summary.command', { count: 2 })).toBe('Ran 2 commands')
    expect(tx(t.en, 'summary.online', { count: 1 })).toBe('Went online 1 time')
    expect(tx(t.en, 'summary.connector', { count: 2 })).toBe('Used connectors 2 times')
    expect(tx(t.en, 'summary.separator')).toBe(' · ')
    expect(tx(t['zh-CN'], 'summary.read', { count: 3 })).toBe('读了 3 个文件')
    expect(tx(t['zh-CN'], 'summary.search', { count: 2 })).toBe('查找 2 次')
    expect(tx(t['zh-CN'], 'summary.write', { count: 1 })).toBe('改了 1 个文件')
    expect(tx(t['zh-CN'], 'summary.command', { count: 2 })).toBe('运行了 2 条命令')
    expect(tx(t['zh-CN'], 'summary.online', { count: 1 })).toBe('联网 1 次')
    expect(tx(t['zh-CN'], 'summary.connector', { count: 2 })).toBe('用了连接器 2 次')
    expect(tx(t['zh-CN'], 'summary.separator')).toBe(' · ')
    expect(errors).toEqual([])
  })
})
