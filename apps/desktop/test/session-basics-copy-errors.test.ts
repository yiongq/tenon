/**
 * session-basics (docs/features/session-basics) 验收 31, segment 4's part: the interface text the long
 * conversation's top of thread and the two error views add exists in both catalogues, in the wording the
 * spec gives. (Segments 2 and 3 have theirs in session-basics-copy.test.ts and
 * session-basics-copy-page.test.ts; `pnpm i18n:check` and `pnpm copy:check` are run on top of this by
 * `pnpm lint`.)
 *
 * The same rules as those two, which this file does not share code with so as to leave them as they were
 * committed: the spec gives the Chinese sentences, not the catalogue keys, so each sentence is looked up
 * by its value: some key of the zh-CN catalogue must carry exactly this sentence, and the same key of
 * the English catalogue must carry a sentence of its own (not empty, no Chinese in it, the same
 * arguments). The values are read from the catalogue files, never through i18next, whose English
 * fallback would let an English entry answer for a missing Chinese one.
 *
 * 「重试」 and 「重新载入」 may be carried by one key for the two places that use them; that they are
 * there is all this asks of them.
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

const argumentsOf = (text: string): string[] =>
  [...text.matchAll(/\{\s*([A-Za-z_$][\w$]*)\s*[,}]/g)].map((found) => found[1] ?? '').toSorted()
const HAN = /\p{Script=Han}/u

/** The sentences segment 4 puts on screen, as the spec writes them (§验收 27, 28, 29, 30). */
const SENTENCES = [
  // The top of a long conversation, while the page before it is read and when that failed
  '正在加载更早的消息…',
  '更早的消息没读出来',
  '重试',
  // The message area's error view
  '这个会话显示出错了',
  '重新载入',
  '回到列表',
  // The window's error view
  '界面出错了',
  '重新载入会停下正在跑的任务。',
] as const

describe('session-basics 验收 31: new copy exists in both locales', () => {
  it.each(SENTENCES)(
    'session-basics 验收 31: the long conversation’s and error views’ 「%s」 is in zh-CN and has its English',
    (sentence) => {
      const keys = [...zh].filter(([, text]) => text === sentence).map(([key]) => key)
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

  it('session-basics 验收 31: the error views say different things in English, not one word for all', () => {
    const english = (sentence: string): string[] =>
      [...zh].filter(([, text]) => text === sentence).map(([key]) => en.get(key) ?? '')
    // The message area's and the window's headings are different sentences, and so are their ways out.
    const headings = [...english('这个会话显示出错了'), ...english('界面出错了')]
    expect(new Set(headings).size).toBe(2)
    expect(new Set([...english('回到列表'), ...english('重新载入')]).size).toBe(2)
  })
})
