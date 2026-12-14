/**
 * The rotating word (stream-progress §状态行「轮换词」, 验收 3): one current word for the window, a new
 * one every 8 s while some place shows it, never the same twice in a row, still while nothing shows
 * it, and the next one picked in advance. The random source and the clock are injected.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import {
  THINKING_WORD_COUNT,
  THINKING_WORD_KEYS,
  ThinkingWords,
  WORD_EVERY_MS,
  pickWord,
} from '../src/renderer/src/lib/thinking-words.js'

/** A random source that returns, in turn, the middle of each word's slot. */
function slots(...words: number[]): () => number {
  return () => {
    const word = words.shift()
    if (word === undefined) throw new Error('the random source ran out')
    return (word + 0.5) / THINKING_WORD_COUNT
  }
}

describe('pickWord', () => {
  it('takes floor(random × 16), from the first word to the last', () => {
    expect(THINKING_WORD_COUNT).toBe(16)
    expect(pickWord(null, () => 0)).toBe(0)
    expect(pickWord(null, () => 0.999_999)).toBe(15)
    expect(pickWord(null, () => 5 / 16)).toBe(5)
    expect(pickWord(4, () => 5.99 / 16)).toBe(5)
  })

  it('draws again while it comes up with the word before', () => {
    expect(pickWord(3, slots(3, 3, 7))).toBe(7)
    expect(pickWord(null, slots(3))).toBe(3)
  })
})

describe('ThinkingWords', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts on a word of its own and changes it every 8 s while shown, never to the same one', () => {
    expect(WORD_EVERY_MS).toBe(8000)
    const words = new ThinkingWords(slots(2, 2, 9, 9, 4))
    expect(words.word()).toBe(2)
    const release = words.show()
    vi.advanceTimersByTime(7999)
    expect(words.word()).toBe(2)
    vi.advanceTimersByTime(1)
    expect(words.word()).toBe(9)
    vi.advanceTimersByTime(8000)
    expect(words.word()).toBe(4)
    release()
  })

  it('tells whoever listens when the word changes, and stops once they leave', () => {
    const words = new ThinkingWords(slots(1, 6, 8))
    const heard = vi.fn<() => void>()
    const leave = words.subscribe(heard)
    words.show()
    vi.advanceTimersByTime(8000)
    expect(heard).toHaveBeenCalledTimes(1)
    leave()
    vi.advanceTimersByTime(8000)
    expect(heard).toHaveBeenCalledTimes(1)
    expect(words.word()).toBe(8)
  })

  it('counts a place that watches it, as the window’s hook does, as showing it until it stops watching (stream-progress 验收 3)', () => {
    const words = new ThinkingWords(slots(1, 6, 8, 3))
    const heard = vi.fn<() => void>()
    const unwatch = words.watch(heard)
    vi.advanceTimersByTime(8000)
    expect(words.word()).toBe(6)
    expect(heard).toHaveBeenCalledTimes(1)
    unwatch()
    vi.advanceTimersByTime(24_000)
    // Gone: it held still, with the next word picked as it went, and nobody heard of it.
    expect(words.word()).toBe(8)
    expect(heard).toHaveBeenCalledTimes(1)
    // Back: the picked word first, and the 8 s count from now.
    words.watch(heard)
    vi.advanceTimersByTime(7999)
    expect(words.word()).toBe(8)
    vi.advanceTimersByTime(1)
    expect(words.word()).toBe(3)
  })

  it('does not start the 8 s again when a second place starts showing it', () => {
    const words = new ThinkingWords(slots(1, 6))
    words.show()
    vi.advanceTimersByTime(5000)
    const second = words.show()
    vi.advanceTimersByTime(3000)
    expect(words.word()).toBe(6)
    second()
  })

  it('stops while nothing shows it, with the next word picked already, and shows that one next', () => {
    const words = new ThinkingWords(slots(1, 1, 12, 3))
    const release = words.show()
    vi.advanceTimersByTime(3000)
    release()
    vi.advanceTimersByTime(0)
    // Picked in advance, and not the word just shown.
    expect(words.word()).toBe(12)
    // Still: no place shows it, so it does not change however long it waits.
    vi.advanceTimersByTime(60_000)
    expect(words.word()).toBe(12)
    // Shown again: that word first, the next one 8 s after this showing began.
    words.show()
    expect(words.word()).toBe(12)
    vi.advanceTimersByTime(7999)
    expect(words.word()).toBe(12)
    vi.advanceTimersByTime(1)
    expect(words.word()).toBe(3)
  })

  it('keeps the word and its 8 s when one place gives way to another at once (the wait line to a group)', () => {
    const words = new ThinkingWords(slots(5, 10, 11))
    const line = words.show()
    vi.advanceTimersByTime(6000)
    // In one commit: the wait line goes, the group's line comes.
    line()
    words.show()
    vi.advanceTimersByTime(0)
    expect(words.word()).toBe(5)
    vi.advanceTimersByTime(1999)
    expect(words.word()).toBe(5)
    vi.advanceTimersByTime(1)
    expect(words.word()).toBe(10)
    // One count, not a second one from the place that took over.
    vi.advanceTimersByTime(7999)
    expect(words.word()).toBe(10)
    vi.advanceTimersByTime(1)
    expect(words.word()).toBe(11)
  })

  it('counts a place that says twice it stopped showing the word only once', () => {
    const words = new ThinkingWords(slots(1, 6, 8))
    const first = words.show()
    words.show()
    first()
    first()
    vi.advanceTimersByTime(8000)
    expect(words.word()).toBe(6)
    // Still shown by the other place, so it goes on changing.
    vi.advanceTimersByTime(8000)
    expect(words.word()).toBe(8)
  })
})

describe('the words (stream-progress 验收 21: 16 in each locale, all different)', () => {
  const SPEC = {
    'zh-CN':
      '思考中、琢磨中、掂量中、推敲中、斟酌中、梳理中、盘算中、构思中、揣摩中、拆解中、权衡中、酝酿中、推演中、比对中、理清中、细想中',
    en: 'Thinking、Considering、Reasoning、Mapping、Exploring、Sorting、Planning、Puzzling、Musing、Deliberating、Sketching、Brewing、Piecing、Tinkering、Wondering、Unpacking',
  } as const

  it.each(['zh-CN', 'en'] as const)('has the spec’s words in %s, in its order', async (lng) => {
    const { t } = await createI18n(lng, () => {})
    const words = THINKING_WORD_KEYS.map((key) => t(key))
    expect(words).toEqual(SPEC[lng].split('、'))
    expect(new Set(words).size).toBe(THINKING_WORD_COUNT)
  })
})
