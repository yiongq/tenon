/**
 * session-basics (docs/features/session-basics) 验收 31, segment 3's part: the interface text the
 * all-sessions page adds exists in both catalogues, in the wording the spec gives. (Segment 2's part is
 * session-basics-copy.test.ts, the error views' is segment 4's; `pnpm i18n:check` and `pnpm copy:check`
 * are run on top of this by `pnpm lint`.)
 *
 * The same rules as session-basics-copy.test.ts, which this file does not share code with so as to
 * leave that one as it was committed: the spec gives the Chinese sentences, not the catalogue keys, so
 * each sentence is looked up by its value: some key of the zh-CN catalogue must carry exactly this
 * sentence, and the same key of the English catalogue must carry a sentence of its own (not empty, no
 * Chinese in it, the same arguments). A number or a word the spec writes as N or … is an argument of
 * the sentence in the catalogue (`{count}`, `{query}` or any other name); it is read as N here. The
 * values are read from the catalogue files, never through i18next, whose English fallback would let an
 * English entry answer for a missing Chinese one.
 *
 * 「新对话」 and 「查看全部」 are carried by keys of the sidebar already; that they are there is all
 * this asks of them. 「选择」 is also the label of the row menu's item: one key may carry it for both.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const LOCALES = join(import.meta.dirname, '..', 'src', 'i18n', 'locales')

function flatten(value: unknown, prefix: string, out: Map<string, string>): Map<string, string> {
  if (typeof value === 'string') out.set(prefix, value)
  else if (value !== null && typeof value === 'object') {
    for (const [name, inner] of Object.entries(value)) {
      flatten(inner, prefix === '' ? name : `${prefix}.${name}`, out)
    }
  }
  return out
}

/** Every entry of one locale's files, as `<file>:<dotted key>` → text. */
function catalogue(locale: 'zh-CN' | 'en'): Map<string, string> {
  const out = new Map<string, string>()
  for (const file of ['common', 'menu']) {
    const parsed: unknown = JSON.parse(readFileSync(join(LOCALES, locale, `${file}.json`), 'utf8'))
    for (const [key, text] of flatten(parsed, '', new Map())) out.set(`${file}:${key}`, text)
  }
  return out
}

const zh = catalogue('zh-CN')
const en = catalogue('en')

/** A sentence with its arguments read as N: `{count} 项已选` → `N 项已选`. */
const withN = (text: string): string => text.replaceAll(/\{[^{}]*\}/g, 'N')
const argumentsOf = (text: string): string[] =>
  [...text.matchAll(/\{\s*([A-Za-z_$][\w$]*)\s*[,}]/g)].map((found) => found[1] ?? '').toSorted()
const HAN = /\p{Script=Han}/u

/** The sentences segment 3 puts on screen, as the spec and its decision cards write them. */
const SENTENCES = [
  // The page: its heading, its tabs, the search box and the buttons of the heading row
  '全部会话',
  '进行中',
  '已归档',
  '搜索标题…',
  '选择',
  '新对话',
  '查看全部',
  // The way out of the page (review round 1)
  '返回',
  // What stands where the rows would be
  '还没有对话',
  '还没有归档的会话',
  '没有标题含“N”的会话',
  // Select mode
  'N 项已选',
] as const

describe('session-basics 验收 31: new copy exists in both locales', () => {
  it.each(SENTENCES)(
    'session-basics 验收 31: the page’s 「%s」 is in zh-CN and has its English',
    (sentence) => {
      const keys = [...zh].filter(([, text]) => withN(text) === sentence).map(([key]) => key)
      expect(keys, `no key of zh-CN carries 「${sentence}」`).not.toEqual([])
      for (const key of keys) {
        const english = en.get(key)
        expect(english, `${key} has no English`).toBeTypeOf('string')
        expect(english?.trim(), `${key} is empty in English`).not.toBe('')
        expect(HAN.test(english ?? ''), `${key} has Chinese in its English`).toBe(false)
        expect(argumentsOf(english ?? ''), `${key}: the arguments differ`).toEqual(
          argumentsOf(zh.get(key) ?? ''),
        )
      }
    },
  )

  it('session-basics 验收 31: the sentences with a number or a word in them carry it as an argument in both locales', () => {
    for (const sentence of ['没有标题含“N”的会话', 'N 项已选']) {
      const keys = [...zh].filter(([, text]) => withN(text) === sentence).map(([key]) => key)
      expect(keys, `no key of zh-CN carries 「${sentence}」`).not.toEqual([])
      for (const key of keys) {
        expect(argumentsOf(zh.get(key) ?? '')).toHaveLength(1)
        expect(argumentsOf(en.get(key) ?? '')).toHaveLength(1)
      }
    }
  })
})
