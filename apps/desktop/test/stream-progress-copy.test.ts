/**
 * stream-progress 验收 21: every key the step groups, the wait line and the rotating word read, in
 * BOTH catalogues. The kinds and endings come from the source arrays (`KINDS`, `NOT_DONE`,
 * `DONE_KEY`), never from the catalogue, so a kind added without its words fails here. The bundles
 * are read raw, not through i18next, whose English fallback would answer for a missing zh-CN entry.
 */
import { describe, expect, it } from 'vitest'
import en from '../src/i18n/locales/en/common.json' with { type: 'json' }
import zh from '../src/i18n/locales/zh-CN/common.json' with { type: 'json' }
import { createI18n } from '../src/i18n/create-instance.js'
import { KINDS, NOT_DONE } from '../src/renderer/src/lib/step-groups.js'
import { DONE_KEY } from '../src/renderer/src/lib/step-words.js'
import { THINKING_WORD_COUNT, THINKING_WORD_KEYS } from '../src/renderer/src/lib/thinking-words.js'

const CATALOGUES = { en, 'zh-CN': zh } as const
type Locale = keyof typeof CATALOGUES

function raw(locale: Locale, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (at, part) =>
        typeof at === 'object' && at !== null ? (at as Record<string, unknown>)[part] : undefined,
      CATALOGUES[locale],
    )
}

/** The keys this spec reads, from the source's arrays; with whether each takes a count. */
const KEYS: readonly { readonly key: string; readonly count: boolean }[] = [
  ...KINDS.map((kind) => ({ key: DONE_KEY[kind], count: kind !== 'edit' && kind !== 'delete' })),
  ...KINDS.map((kind) => ({ key: `step.kind.${kind}`, count: false })),
  ...(['failed', 'not-run'] as const).flatMap((ending) => [
    { key: `step.lead.${ending}`, count: false },
    { key: `step.more.${ending}`, count: true },
  ]),
  ...NOT_DONE.map((ending) => ({ key: `step.outcome.${ending}`, count: true })),
  { key: 'step.separator', count: false },
  { key: 'step.kindSeparator', count: false },
  { key: 'step.needsYou', count: false },
  { key: 'step.uncertain', count: false },
  { key: 'thinking.label', count: false },
  { key: 'status.thinking', count: false },
  ...THINKING_WORD_KEYS.map((key) => ({ key, count: false })),
]

/** Words a user is not shown in these lines (§防谁和怎么定级; 验收 21). */
const BANNED = /模型|沙箱|inspector|model|sandbox/i

describe('stream-progress 验收 21: 文案', () => {
  for (const locale of ['en', 'zh-CN'] as const) {
    it(`has every step, wait and rotating-word sentence in ${locale}, rendered with its count`, async () => {
      const { t } = await createI18n(locale, () => {})
      // Each key's problems by name, so a failure says which key.
      const problems = KEYS.flatMap(({ key, count }) => {
        const value = raw(locale, key)
        if (typeof value !== 'string' || value.trim() === '') return [`${key}: missing`]
        const shown = String(t(key as never, (count ? { count: 3 } : {}) as never))
        if (/[{}]/.test(shown)) return [`${key}: unformatted`]
        return count && !shown.includes('3') ? [`${key}: no count`] : []
      })
      expect(problems).toEqual([])
    })

    it(`keeps the step and rotating-word copy free of 模型, 沙箱 and inspector in ${locale}`, () => {
      const added = { step: raw(locale, 'step'), thinkingWord: raw(locale, 'thinkingWord') }
      const values = JSON.stringify(added)
      expect(values).not.toMatch(BANNED)
    })

    it(`has ${String(THINKING_WORD_COUNT)} rotating words in ${locale}, none twice`, () => {
      const words = THINKING_WORD_KEYS.map((key) => raw(locale, key))
      expect(words).toHaveLength(16)
      expect(new Set(words).size).toBe(16)
      expect(Object.keys(raw(locale, 'thinkingWord') as object)).toHaveLength(16)
    })

    it(`no longer has the status line's old phrases in ${locale}`, () => {
      expect(Object.keys(raw(locale, 'status') as object).toSorted()).toEqual(['thinking'])
    })
  }
})
