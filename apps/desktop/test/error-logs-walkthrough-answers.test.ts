/**
 * The answer area of the walkthrough report (docs/features/error-logs plan 「Open」, owner
 * 2026-11-29: 「对 / 不对 / 有疑问」 and a box for every section, and a button that copies the answers
 * as text to paste back into the conversation).
 *
 * Two layers. The text that is copied is made by two plain functions (`walkthrough-answers.ts`), and
 * their cases are written as the text itself. The page's one script is run for real in a stand-in
 * for the browser (`support/fake-page.ts`; its header says which parts of a browser it has): the
 * page the report writes is loaded, options are picked and notes typed, and what the page shows,
 * keeps and copies is read back. The report is made with test-owned scenarios and no fragments
 * (`process.cwd` is a temporary folder), so nothing here depends on the real scenarios' wording.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatAnswers, summarizeAnswers } from '../e2e/helpers/walkthrough-answers.js'
import type { ScenarioInfo } from '../e2e/helpers/walkthrough-report.js'
import { renderReport } from '../e2e/helpers/walkthrough-report.js'
import type { FakeElement } from './support/fake-page.js'
import { loadPage, memoryStorage } from './support/fake-page.js'

let cwd = ''

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'tenon-walkthrough-answers-'))
  vi.spyOn(process, 'cwd').mockReturnValue(cwd)
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(cwd, { recursive: true, force: true })
})

const section = (id: ScenarioInfo['id'], title: string): ScenarioInfo => ({
  id,
  segment: '段一',
  title,
  plain: 'what the owner would try',
  cases: [],
})

/** Four sections with the titles the plan's example uses. */
const FOUR: readonly ScenarioInfo[] = [
  section('bad-key', '存错的 key 再发消息'),
  section('lifecycle', '正常启动和退出'),
  section('renderer-error', '界面报错进日志'),
  section('connector-log', '连接器日志'),
]

const AT = new Date('2026-11-29T01:02:03.456Z')
const HEAD = 'error-logs 走查回答（报告生成于 2026-11-29T01:02:03.456Z，提交 abc1234）'
const KEY = 'tenon-walkthrough-answers:2026-11-29T01:02:03.456Z'

describe('error-logs 验收 19: the text of the answers', () => {
  it('error-logs 验收 19: one line to a section, in order: 对, 不对 and 有疑问 with the owner’s words after 「——」, 「（没答）」 for the rest', () => {
    const text = formatAnswers('2026-11-29T01:02:03.456Z', 'abc1234', [
      { title: '存错的 key 再发消息', choice: 'right', note: '' },
      { title: '正常启动和退出', choice: 'wrong', note: '退出之后窗口还在' },
      { title: '界面报错进日志', choice: 'doubt', note: '为什么只记一行？' },
      { title: '连接器日志', choice: '', note: '' },
    ])
    expect(text).toBe(
      [
        HEAD,
        '1. 存错的 key 再发消息：对',
        '2. 正常启动和退出：不对 —— 退出之后窗口还在',
        '3. 界面报错进日志：有疑问 —— 为什么只记一行？',
        '4. 连接器日志：（没答）',
      ].join('\n'),
    )
  })

  it('error-logs 验收 19: without a commit the head names none; a note with no option is shown beside 「（没答）」; blanks around a note go', () => {
    const text = formatAnswers('2026-11-29T01:02:03.456Z', '', [
      { title: 'A', choice: '', note: '  只写了字没选  ' },
      { title: 'B', choice: 'right', note: '   ' },
    ])
    expect(text).toBe(
      [
        'error-logs 走查回答（报告生成于 2026-11-29T01:02:03.456Z）',
        '1. A：（没答） —— 只写了字没选',
        '2. B：对',
      ].join('\n'),
    )
  })

  it('error-logs 验收 19: a note of several lines stays with its section: the lines after the first are indented, empty ones dropped', () => {
    const text = formatAnswers('t', 'c', [
      { title: 'A', choice: 'wrong', note: '第一行\r\n\r\n  第二行  \n3. 第三行像一节的开头' },
      { title: 'B', choice: 'right', note: '' },
    ])
    expect(text).toBe(
      [
        'error-logs 走查回答（报告生成于 t，提交 c）',
        '1. A：不对 —— 第一行',
        '    第二行',
        '    3. 第三行像一节的开头',
        '2. B：对',
      ].join('\n'),
    )
    // Only the lines of sections start with a number and a dot at the left edge.
    expect(text.split('\n').filter((line) => /^\d+\. /u.test(line))).toHaveLength(2)
  })

  it('error-logs 验收 19: anything that is not one of the three options is no answer, a name of an object’s own member included', () => {
    const text = formatAnswers('t', '', [
      { title: 'A', choice: 'constructor', note: '' },
      { title: 'B', choice: 'toString', note: '' },
      { title: 'C', choice: 'RIGHT', note: '' },
      { title: 'D', choice: 'maybe', note: '' },
    ])
    expect(text.split('\n').slice(1)).toEqual([
      '1. A：（没答）',
      '2. B：（没答）',
      '3. C：（没答）',
      '4. D：（没答）',
    ])
  })

  it('error-logs 验收 19: the summary says how many are answered and names the ones that are not; a note alone does not count', () => {
    const none = [
      { title: 'A', choice: '', note: '' },
      { title: 'B', choice: '', note: '写了字' },
    ]
    expect(summarizeAnswers(none)).toEqual({
      line: '已答 0 节，还有 2 节没答',
      missing: '没答的：A；B',
    })
    expect(
      summarizeAnswers([
        { title: 'A', choice: 'right', note: '' },
        { title: 'B', choice: '', note: '' },
        { title: 'C', choice: 'doubt', note: '' },
      ]),
    ).toEqual({ line: '已答 2 节，还有 1 节没答', missing: '没答的：B' })
    expect(
      summarizeAnswers([
        { title: 'A', choice: 'right', note: '' },
        { title: 'B', choice: 'wrong', note: 'x' },
      ]),
    ).toEqual({ line: '2 节都答了', missing: '' })
  })
})

describe('error-logs 验收 19: the functions as the page has them', () => {
  const sample = [
    { title: '存错的 key 再发消息', choice: 'right', note: '' },
    { title: '正常启动和退出', choice: 'wrong', note: '第一行\n  第二行  \n' },
    { title: '界面报错进日志', choice: 'doubt', note: '为什么？' },
    { title: '连接器日志', choice: 'constructor', note: '写了字' },
    { title: '帮助菜单', choice: '', note: '' },
  ]

  it('error-logs 验收 19: the source of each function runs by itself, where nothing of its module exists, and answers as the imported one does', () => {
    // What the page does with them: their source, put where only the language's own names are.
    const [format, summarize] = runInNewContext(
      `[${String(formatAnswers)}, ${String(summarizeAnswers)}]`,
      {},
    ) as [typeof formatAnswers, typeof summarizeAnswers]
    expect(format('2026-11-29T01:02:03.456Z', 'abc1234', sample)).toBe(
      formatAnswers('2026-11-29T01:02:03.456Z', 'abc1234', sample),
    )
    expect(format('t', '', [])).toBe('error-logs 走查回答（报告生成于 t）')
    expect(summarize(sample)).toEqual(summarizeAnswers(sample))
    expect(summarize(sample)).toEqual({
      line: '已答 3 节，还有 2 节没答',
      missing: '没答的：连接器日志；帮助菜单',
    })
  })

  it('error-logs 验收 19: the source has nothing a transform could leave a helper outside it for', () => {
    for (const source of [String(formatAnswers), String(summarizeAnswers)]) {
      expect(source).toMatch(/^function \w+\(/u)
      expect(source).not.toMatch(/\?\?|\?\.|__name|_ts_|_interop|require\(|import\b/u)
    }
  })
})

/** The clipboard of a page: what it was given, and whether it takes it. */
function clipboard(mode: 'works' | 'refuses' = 'works') {
  const given: string[] = []
  return {
    given,
    clipboard: {
      writeText(text: string): Promise<void> {
        given.push(text)
        return mode === 'works' ? Promise.resolve() : Promise.reject(new Error('not allowed'))
      },
    },
  }
}

const page = (scenarios: readonly ScenarioInfo[] = FOUR): string =>
  renderReport(AT, { commit: 'abc1234', scenarios })

/** The text of an element as a reader of the page sees it. */
const said = (element: FakeElement): string => element.textContent

describe('error-logs 验收 19: the answer area, run in the page', () => {
  it('error-logs 验收 19: a fresh page says nothing is answered, lists every section, and shows the text that would be copied', () => {
    const loaded = loadPage(page(), { localStorage: memoryStorage(), navigator: {} })
    expect(said(loaded.byId('answer-progress'))).toBe('已答 0 节，还有 4 节没答')
    expect(said(loaded.byId('answer-summary'))).toBe('已答 0 节，还有 4 节没答')
    expect(said(loaded.byId('answer-missing'))).toBe(
      '没答的：存错的 key 再发消息；正常启动和退出；界面报错进日志；连接器日志',
    )
    expect(loaded.byId('answer-text').value).toBe(
      [
        HEAD,
        '1. 存错的 key 再发消息：（没答）',
        '2. 正常启动和退出：（没答）',
        '3. 界面报错进日志：（没答）',
        '4. 连接器日志：（没答）',
      ].join('\n'),
    )
  })

  it('error-logs 验收 19: picking and typing update the count, the list of what is left and the text, and a change of mind replaces the pick', () => {
    const loaded = loadPage(page(), { localStorage: memoryStorage(), navigator: {} })
    loaded.choose('bad-key', 'right')
    loaded.choose('lifecycle', 'right')
    loaded.type('lifecycle', '退出之后窗口还在')
    loaded.choose('lifecycle', 'wrong')
    loaded.choose('renderer-error', 'doubt')
    loaded.type('renderer-error', '为什么只记一行？\n第二行')

    expect(said(loaded.byId('answer-progress'))).toBe('已答 3 节，还有 1 节没答')
    expect(said(loaded.byId('answer-missing'))).toBe('没答的：连接器日志')
    expect(loaded.byId('answer-text').value).toBe(
      [
        HEAD,
        '1. 存错的 key 再发消息：对',
        '2. 正常启动和退出：不对 —— 退出之后窗口还在',
        '3. 界面报错进日志：有疑问 —— 为什么只记一行？',
        '    第二行',
        '4. 连接器日志：（没答）',
      ].join('\n'),
    )

    loaded.choose('connector-log', 'right')
    expect(said(loaded.byId('answer-summary'))).toBe('4 节都答了')
    expect(said(loaded.byId('answer-missing'))).toBe('')
  })

  it('error-logs 验收 19: the copy button puts the shown text on the clipboard, whole, even with sections left, and says so', async () => {
    const board = clipboard()
    const loaded = loadPage(page(), { localStorage: memoryStorage(), navigator: board })
    loaded.choose('bad-key', 'wrong')
    loaded.type('bad-key', '没有那一行')
    loaded.byId('answer-copy').fire('click')
    await Promise.resolve()
    await Promise.resolve()

    expect(board.given).toEqual([
      [
        HEAD,
        '1. 存错的 key 再发消息：不对 —— 没有那一行',
        '2. 正常启动和退出：（没答）',
        '3. 界面报错进日志：（没答）',
        '4. 连接器日志：（没答）',
      ].join('\n'),
    ])
    expect(board.given[0]).toBe(loaded.byId('answer-text').value)
    expect(said(loaded.byId('answer-status'))).toBe('已复制，可以贴回对话了。')
    // The next change takes the message away: it was about the text before.
    loaded.choose('bad-key', 'right')
    expect(said(loaded.byId('answer-status'))).toBe('')
  })

  it('error-logs 验收 19: where the clipboard is not there or turns the text down, the shown text is selected for the owner to copy', async () => {
    for (const navigator of [{}, clipboard('refuses'), { clipboard: { writeText: 'no' } }]) {
      const loaded = loadPage(page(), { localStorage: memoryStorage(), navigator })
      loaded.choose('lifecycle', 'right')
      loaded.byId('answer-copy').fire('click')
      // oxlint-disable-next-line no-await-in-loop -- the rejection is handled a turn later
      await new Promise((resolve) => setTimeout(resolve, 0))
      const box = loaded.byId('answer-text')
      expect(box.calls).toEqual(['focus', 'select'])
      expect(said(loaded.byId('answer-status'))).toBe(
        '没能自动复制：文字已选中，请按 Ctrl+C（Mac 上按 Command+C）复制。',
      )
      expect(box.value).toContain('2. 正常启动和退出：对')
    }
  })

  it('error-logs 验收 19: answers are kept in the browser under a key with the report’s time, and a reload shows them again', () => {
    const storage = memoryStorage()
    const first = loadPage(page(), { localStorage: storage, navigator: {} })
    first.choose('bad-key', 'doubt')
    first.type('bad-key', '再看一眼')
    first.choose('connector-log', 'wrong')
    expect([...storage.entries.keys()]).toEqual([KEY])
    expect(JSON.parse(storage.entries.get(KEY) ?? 'null')).toEqual([
      { id: 'bad-key', choice: 'doubt', note: '再看一眼' },
      { id: 'lifecycle', choice: '', note: '' },
      { id: 'renderer-error', choice: '', note: '' },
      { id: 'connector-log', choice: 'wrong', note: '' },
    ])

    // The same page opened again, and a page made a minute later, which is another report.
    const again = loadPage(page(), { localStorage: storage, navigator: {} })
    expect(said(again.byId('answer-progress'))).toBe('已答 2 节，还有 2 节没答')
    expect(again.byId('answer-text').value).toBe(first.byId('answer-text').value)
    const radios = again.area('bad-key').getElementsByTagName('input')
    expect(radios.map((radio) => [radio.attrs['value'], radio.checked])).toEqual([
      ['right', false],
      ['wrong', false],
      ['doubt', true],
    ])
    expect(again.area('bad-key').getElementsByTagName('textarea')[0]?.value).toBe('再看一眼')

    const later = loadPage(
      renderReport(new Date('2026-11-29T01:03:03.456Z'), { scenarios: FOUR }),
      {
        localStorage: storage,
        navigator: {},
      },
    )
    expect(said(later.byId('answer-progress'))).toBe('已答 0 节，还有 4 节没答')
  })

  it('error-logs 验收 19: what was kept is read with care: a value that is not the answers, or an option that is not one, is ignored', () => {
    for (const kept of [
      'not json',
      'null',
      '{"id":"bad-key"}',
      '[null,7,"x",{"id":"nothing-like-it","choice":"right"}]',
      '[{"id":"bad-key","choice":"constructor","note":7}]',
    ]) {
      const storage = memoryStorage()
      storage.setItem(KEY, kept)
      const loaded = loadPage(page(), { localStorage: storage, navigator: {} })
      expect(said(loaded.byId('answer-progress')), `${kept}`).toBe('已答 0 节，还有 4 节没答')
    }
  })

  it('error-logs 验收 19: a browser that cannot keep anything still lets the owner answer and copy', async () => {
    const refusing = {
      getItem(): string | null {
        throw new Error('SecurityError: storage is blocked')
      },
      setItem(): void {
        throw new Error('QuotaExceededError')
      },
    }
    const board = clipboard()
    for (const localStorage of [refusing, undefined]) {
      const loaded = loadPage(page(), { localStorage, navigator: board })
      loaded.choose('bad-key', 'right')
      expect(said(loaded.byId('answer-progress'))).toBe('已答 1 节，还有 3 节没答')
      loaded.byId('answer-copy').fire('click')
      // oxlint-disable-next-line no-await-in-loop -- the clipboard answers a turn later
      await Promise.resolve()
    }
    expect(board.given).toHaveLength(2)
    expect(board.given[1]).toContain('1. 存错的 key 再发消息：对')

    // Not even reaching `localStorage` is allowed to stop the page.
    const blocked = {
      get localStorage(): never {
        throw new Error('SecurityError: the page may not use storage')
      },
      navigator: board,
    }
    const loaded = loadPage(page(), blocked)
    loaded.choose('lifecycle', 'wrong')
    expect(said(loaded.byId('answer-progress'))).toBe('已答 1 节，还有 3 节没答')
  })

  it('error-logs 验收 19: a title with markup in it reaches the answers as the text it is and puts nothing into the page', () => {
    const nasty = '甲 <b>"乙"</b> & </script><script>window.pwned = 1</script>'
    const markup = page([section('bad-key', nasty), section('lifecycle', '丙')])
    // The page has its one script and the title is not in it.
    expect(markup.match(/<script/gu)).toHaveLength(1)
    const loaded = loadPage(markup, { localStorage: memoryStorage(), navigator: {} })
    expect(loaded.scripts).toHaveLength(1)
    expect(loaded.scripts[0]).not.toContain('pwned')
    loaded.choose('bad-key', 'wrong')
    expect(loaded.byId('answer-text').value.split('\n')[1]).toBe(`1. ${nasty}：不对`)
    expect(said(loaded.byId('answer-missing'))).toBe('没答的：丙')
  })
})
