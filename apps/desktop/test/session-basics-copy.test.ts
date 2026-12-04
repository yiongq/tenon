/**
 * session-basics (docs/features/session-basics) 验收 31, segment 2's part: the interface text the
 * sidebar, the row menu, the rename box and the delete confirmation add exists in both catalogues, in
 * the wording the spec gives. (The all-sessions page's and the error views' text belongs to
 * segments 3 and 4; `pnpm i18n:check` and `pnpm copy:check` are run on top of this by `pnpm lint`.)
 *
 * The spec gives the Chinese sentences, not the catalogue keys, so each sentence is looked up by its
 * value: some key of the zh-CN catalogue must carry exactly this sentence, and the same key of the
 * English catalogue must carry a sentence of its own (not empty, no Chinese in it, the same
 * arguments). A number the spec writes as N is an argument of the sentence in the catalogue (`{count}`
 * or any other name); it is read as N here. The values are read from the catalogue files, never
 * through i18next, whose English fallback would let an English entry answer for a missing Chinese one.
 *
 * Some sentences (取消, 保存, 关闭, 重试, 改名, 删除, 还没有对话, 刚刚) are carried by keys of other
 * features already; that they are there is all this asks of them.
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

/** A sentence with its arguments read as N: `删除 {count} 个会话？` → `删除 N 个会话？`. */
const withN = (text: string): string => text.replaceAll(/\{[^{}]*\}/g, 'N')
const argumentsOf = (text: string): string[] =>
  [...text.matchAll(/\{\s*([A-Za-z_$][\w$]*)\s*[,}]/g)].map((found) => found[1] ?? '').toSorted()
const HAN = /\p{Script=Han}/u

/** The sentences segment 2 puts on screen, as the spec and its decision cards write them. */
const SENTENCES = [
  // The sidebar
  '置顶',
  '最近',
  '查看全部',
  '还没有对话',
  '正在加载…',
  '会话列表没读出来',
  '重试',
  '未命名对话',
  // The row menu and the top bar's ▾
  '标为未读',
  '标为已读',
  '取消置顶',
  '改名',
  '归档',
  '取消归档',
  '删除',
  // The rename box
  '保存',
  '取消',
  // The delete confirmation
  '删除这个会话？',
  '删除 N 个会话？',
  '会永久删除，不能撤销。',
  '专用文件夹会保留。',
  '正在跑的任务会先停下。',
  '正在删除…',
  '关闭',
  '有 N 个没删掉',
] as const

describe('session-basics 验收 31: new copy exists in both locales', () => {
  it.each(SENTENCES)(
    'session-basics 验收 31: 「%s」 is in zh-CN and has its English',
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

  it('session-basics 验收 31: the sentences with a number carry it as an argument in both locales', () => {
    for (const sentence of ['删除 N 个会话？', '有 N 个没删掉']) {
      const keys = [...zh].filter(([, text]) => withN(text) === sentence).map(([key]) => key)
      expect(keys, `no key of zh-CN carries 「${sentence}」`).not.toEqual([])
      for (const key of keys) {
        expect(argumentsOf(zh.get(key) ?? '')).toHaveLength(1)
        expect(argumentsOf(en.get(key) ?? '')).toHaveLength(1)
      }
    }
  })
})
