/**
 * session-basics (docs/features/session-basics) segment 2, review round 1: what the top bar calls the
 * session on screen. The sidebar row carries `firstText` cut to 200 UTF-16 units; the top bar's rule
 * (docs/ux/components.md 「顶栏标题」: the whole first sentence, shortened on screen only by the bar's
 * width) must survive: a session with no name of its own is shown by the whole sentence of the
 * messages the window holds, and only a name the user gave comes from the list's row.
 */
import { describe, expect, it } from 'vitest'
import { titleDraft, titleEdit, topBarTitle } from '../src/renderer/src/lib/session-list.js'
import { row } from './support/session-basics-ui.js'

const UNTITLED = '未命名对话'
const WORDS = Array.from({ length: 60 }, (_, n) => `word${String(n)}`).join(' ')
/** One sentence of 410 characters, as composer-frame.spec.ts sends it. */
const LONG = `${WORDS}.`
/** What `session.list` carries of it. */
const CUT = LONG.slice(0, 200)

describe('session-basics 验收 12: the top bar title of a session with no name of its own is the whole first sentence', () => {
  it('shell-chrome 验收 11 · session-basics 验收 12: a sentence longer than the list keeps is shown whole, not as the row has it', () => {
    const listed = row(1, { activeAt: 100, firstText: CUT })
    expect(LONG.length).toBeGreaterThan(200)
    expect(topBarTitle(listed, LONG, 'en', UNTITLED)).toBe(LONG)
  })

  it('session-basics 验收 12: a name the user gave comes from the row, and a rename shows at once', () => {
    const named = row(1, { activeAt: 100, firstText: CUT, title: '十二月周报' })
    expect(topBarTitle(named, LONG, 'en', UNTITLED)).toBe('十二月周报')
    // The name cleared again: back to the sentence.
    expect(topBarTitle({ ...named, title: null }, LONG, 'en', UNTITLED)).toBe(LONG)
  })

  it('session-basics 验收 12: what the window holds is another sentence (only the tail of a long session is loaded): the row names it', () => {
    const listed = row(1, { activeAt: 100, firstText: '帮我看看这个文件夹。然后列出来。' })
    expect(topBarTitle(listed, '再列一遍。', 'zh-CN', UNTITLED)).toBe('帮我看看这个文件夹。')
  })

  it('session-basics 验收 12: nothing loaded yet is the row too, and a row with no text is the default name', () => {
    const listed = row(1, { activeAt: 100, firstText: '帮我看看这个文件夹。然后列出来。' })
    expect(topBarTitle(listed, '', 'zh-CN', UNTITLED)).toBe('帮我看看这个文件夹。')
    expect(topBarTitle({ ...listed, firstText: null }, '', 'zh-CN', UNTITLED)).toBe(UNTITLED)
  })
})

describe('session-basics 验收 12: the whole sentence is taken only where the list has cut one', () => {
  // The row of a session with a short opening has all of it. What the window holds may be the tail of
  // a long session, whose earliest loaded message just starts with the same letters; it is not the
  // first sentence (验收 12: the same title as the sidebar row has).
  it.each([
    ['你好', '你好，再帮我改一下。', 'zh-CN', '你好'],
    ['hi', 'highlight the bug in parser.ts.', 'en', 'hi'],
    ['继续', '继续写第二章。', 'zh-CN', '继续'],
  ])(
    'session-basics 验收 12: a first line of %s is that, not the %s the tail begins with',
    (text, tail, locale, expected) => {
      const listed = row(1, { activeAt: 100, firstText: text })
      expect(topBarTitle(listed, tail, locale, UNTITLED)).toBe(expected)
    },
  )

  it('session-basics 验收 12: a sentence the list cut and a tail that is another sentence: the row names it', () => {
    const listed = row(1, { activeAt: 100, firstText: CUT })
    // The row's own default is the sentence as the list has it, a trailing space dropped.
    expect(topBarTitle(listed, '再列一遍。', 'en', UNTITLED)).toBe(CUT.trim())
  })

  it('session-basics 验收 12: a cut text whose first sentence ended inside it is that sentence, whatever the window holds', () => {
    const text = `${'a'.repeat(50)}。${'b'.repeat(149)}`
    expect(text).toHaveLength(200)
    const listed = row(1, { activeAt: 100, firstText: text })
    expect(topBarTitle(listed, `${'a'.repeat(50)}。她`, 'zh-CN', UNTITLED)).toBe(
      `${'a'.repeat(50)}。`,
    )
  })

  it('session-basics 验收 12: a name the user gave wins even when it is the cut sentence itself', () => {
    // Renamed to the cut text as a title is stored (trimmed): it equals the row's own default, and the
    // window's whole sentence begins with it too.
    const name = CUT.trim()
    const named = row(1, { activeAt: 100, firstText: CUT, title: name })
    expect(topBarTitle({ ...named, title: null }, LONG, 'en', UNTITLED)).toBe(LONG)
    expect(topBarTitle(named, LONG, 'en', UNTITLED)).toBe(name)
  })
})

describe('session-basics 验收 12: renaming in place from a title longer than a title can be', () => {
  it('session-basics 验收 12: the box starts with the title cut to 200 units, never halving a surrogate pair', () => {
    expect(titleDraft('短标题')).toBe('短标题')
    expect(titleDraft(LONG)).toBe(CUT)
    const emoji = '😀'.repeat(150)
    expect(titleDraft(emoji)).toBe('😀'.repeat(100))
    // One letter first: the 200th unit is now the first half of a pair, and the pair is left out.
    const odd = `a${'😀'.repeat(150)}`
    expect(titleDraft(odd)).toBe(`a${'😀'.repeat(99)}`)
    expect(titleDraft(odd)).toHaveLength(199)
  })

  it('session-basics 验收 12: saving the box as it opened changes nothing, whether the shown title was cut or not', () => {
    const listed = row(1, { activeAt: 100, firstText: CUT })
    expect(titleEdit(listed, LONG, 'en', UNTITLED, LONG)).toEqual({ send: false })
    expect(titleEdit(listed, titleDraft(LONG), 'en', UNTITLED, LONG)).toEqual({ send: false })
    expect(titleEdit(listed, 'a name of its own', 'en', UNTITLED, LONG)).toEqual({
      send: true,
      title: 'a name of its own',
    })
  })
})
