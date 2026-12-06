/**
 * How long is said: whole seconds up to a minute, then minutes and seconds, in both locales. The
 * thinking block and the status line share this one formatter, so they cannot disagree.
 */
import type { TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import { formatDuration, splitDuration } from '../src/renderer/src/lib/duration.js'

const t: Record<'en' | 'zh-CN', TFunction> = {} as never
const errors: string[] = []

beforeAll(async () => {
  for (const lng of ['en', 'zh-CN'] as const) {
    // oxlint-disable-next-line no-await-in-loop -- two instances, built one after the other
    t[lng] = (await createI18n(lng, (message) => errors.push(message))).t
  }
})

describe('splitDuration', () => {
  it('splits at the minute, drops fractions and never goes negative', () => {
    expect(splitDuration(0)).toEqual({ minutes: 0, seconds: 0 })
    expect(splitDuration(59)).toEqual({ minutes: 0, seconds: 59 })
    expect(splitDuration(60)).toEqual({ minutes: 1, seconds: 0 })
    expect(splitDuration(125.9)).toEqual({ minutes: 2, seconds: 5 })
    expect(splitDuration(3600)).toEqual({ minutes: 60, seconds: 0 })
    expect(splitDuration(-4)).toEqual({ minutes: 0, seconds: 0 })
  })
})

describe('formatDuration', () => {
  it.each([
    [1, '1s', '1 秒'],
    [59, '59s', '59 秒'],
    [60, '1m 0s', '1 分 0 秒'],
    [65, '1m 5s', '1 分 5 秒'],
    [754, '12m 34s', '12 分 34 秒'],
  ])('says %i seconds as %s / %s', (seconds, en, zh) => {
    expect(formatDuration(t.en, seconds)).toBe(en)
    expect(formatDuration(t['zh-CN'], seconds)).toBe(zh)
    expect(errors).toEqual([])
  })

  it('is what the thinking block and the status line say from a minute on', () => {
    expect(t.en('thinking.took', { duration: formatDuration(t.en, 65) })).toBe('Thought for 1m 5s')
    expect(t['zh-CN']('thinking.took', { duration: formatDuration(t['zh-CN'], 65) })).toBe(
      '思考了 1 分 5 秒',
    )
    expect(t.en('thinking.live', { duration: formatDuration(t.en, 9) })).toBe('Thinking · 9s')
    expect(t['zh-CN']('status.elapsed', { duration: formatDuration(t['zh-CN'], 72) })).toBe(
      ' · 1 分 12 秒',
    )
    expect(errors).toEqual([])
  })
})
