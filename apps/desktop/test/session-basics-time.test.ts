/**
 * session-basics (docs/features/session-basics) segment 3, 验收 21: the time at the right of a row of
 * the all-sessions page is `relativeTime` of `lib/relative-time.ts`, which already exists: the page
 * reuses it (§渲染端 and decisions.md「时间格式」), so these cases are not red on arrival; they pin the
 * spec's bands and edges so that a change to the function cannot move them unnoticed.
 *
 * Written from §全部会话页「时间」 alone: 「一分钟内「刚刚」，之后按界面语言的「N 分钟前」「N 小时前」，1 天
 * 「昨天」、2 天「前天」（`en` 为 yesterday、2 days ago），7 天内「N 天前」，更早写月日，不是今年加年份」, and
 * 验收 21: 「按经过的毫秒向下取整，在 59 秒、59 分、23 小时、1 天、2 天、6 天 23 小时（「6 天前」）、7 天整
 * （写月日）各测一次」. Every expected text is a literal, as the platform's formatter writes it in each
 * language (zh-CN writes 「59分钟前」 without a space). The caller's own 「刚刚」 is passed in, as the
 * page passes its catalogue's.
 */
import { describe, expect, it } from 'vitest'
import { relativeTime } from '../src/renderer/src/lib/relative-time.js'

// 2026-12-05 12:00:00 local time: late enough in the year that the dates below are in this year.
const NOW = new Date(2026, 11, 5, 12, 0, 0).getTime()
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const zh = (elapsed: number): string => relativeTime(NOW - elapsed, NOW, 'zh-CN', '刚刚')
const en = (elapsed: number): string => relativeTime(NOW - elapsed, NOW, 'en', 'Just now')

describe('session-basics 验收 21: relativeTime covers the list bands in both locales', () => {
  it('session-basics 验收 21: under a minute is the caller’s 「刚刚」, 59 seconds included', () => {
    expect(zh(0)).toBe('刚刚')
    expect(zh(59 * SECOND)).toBe('刚刚')
    expect(zh(MINUTE - 1)).toBe('刚刚')
    expect(en(59 * SECOND)).toBe('Just now')
  })

  it('session-basics 验收 21: a minute up to an hour counts whole minutes down, 59 minutes included', () => {
    expect(zh(MINUTE)).toBe('1分钟前')
    expect(zh(59 * MINUTE)).toBe('59分钟前')
    // 59 minutes and 59.999 seconds is still 59 minutes: the count rounds down, never up.
    expect(zh(HOUR - 1)).toBe('59分钟前')
    expect(en(59 * MINUTE)).toBe('59 minutes ago')
    expect(en(HOUR - 1)).toBe('59 minutes ago')
  })

  it('session-basics 验收 21: an hour up to a day counts whole hours down, 23 hours included', () => {
    expect(zh(HOUR)).toBe('1小时前')
    expect(zh(23 * HOUR)).toBe('23小时前')
    expect(zh(DAY - 1)).toBe('23小时前')
    expect(en(HOUR)).toBe('1 hour ago')
    expect(en(23 * HOUR)).toBe('23 hours ago')
    expect(en(DAY - 1)).toBe('23 hours ago')
  })

  it('session-basics 验收 21: one day is 「昨天」 and two are 「前天」, in English yesterday and 2 days ago', () => {
    expect(zh(DAY)).toBe('昨天')
    expect(en(DAY)).toBe('yesterday')
    // 1 day 23 hours is one whole day: still 「昨天」, not rounded up to the day before.
    expect(zh(2 * DAY - 1)).toBe('昨天')
    expect(en(2 * DAY - 1)).toBe('yesterday')
    expect(zh(2 * DAY)).toBe('前天')
    expect(en(2 * DAY)).toBe('2 days ago')
    expect(zh(3 * DAY - 1)).toBe('前天')
    expect(en(3 * DAY - 1)).toBe('2 days ago')
  })

  it('session-basics 验收 21: three days up to 6 days 23 hours are counted in days', () => {
    expect(zh(3 * DAY)).toBe('3天前')
    expect(en(3 * DAY)).toBe('3 days ago')
    expect(zh(6 * DAY)).toBe('6天前')
    // 6 days 23 hours 59 minutes 59.999 seconds: the last moment before the week is up.
    expect(zh(7 * DAY - 1)).toBe('6天前')
    expect(en(7 * DAY - 1)).toBe('6 days ago')
  })

  it('session-basics 验收 21: seven days exactly is written as a date, month and day, in this year', () => {
    // NOW is 5 December; seven days before it is 28 November.
    expect(zh(7 * DAY)).toBe('11月28日')
    expect(en(7 * DAY)).toBe('Nov 28')
    expect(zh(40 * DAY)).toBe('10月26日')
    expect(en(40 * DAY)).toBe('Oct 26')
  })

  it('session-basics 验收 21: a date of another year carries the year, even when it is only days ago', () => {
    const lastYear = new Date(2025, 11, 31, 9, 0, 0).getTime()
    expect(relativeTime(lastYear, NOW, 'zh-CN', '刚刚')).toBe('2025年12月31日')
    expect(relativeTime(lastYear, NOW, 'en', 'Just now')).toBe('Dec 31, 2025')
    // Earlier this year, long ago: no year.
    const january = new Date(2026, 0, 1, 9, 0, 0).getTime()
    expect(relativeTime(january, NOW, 'zh-CN', '刚刚')).toBe('1月1日')
    expect(relativeTime(january, NOW, 'en', 'Just now')).toBe('Jan 1')
  })

  it('session-basics 验收 21: across New Year the date of the old year has its year, and a day-count does not', () => {
    const newYear = new Date(2027, 0, 3, 9, 0, 0).getTime()
    // 31 December, three days before: counted in days, no date, so no year.
    const eve = new Date(2026, 11, 31, 9, 0, 0).getTime()
    expect(relativeTime(eve, newYear, 'zh-CN', '刚刚')).toBe('3天前')
    // 20 December of the year before is more than a week back: a date, with the year.
    const december = new Date(2026, 11, 20, 9, 0, 0).getTime()
    expect(relativeTime(december, newYear, 'zh-CN', '刚刚')).toBe('2026年12月20日')
    expect(relativeTime(december, newYear, 'en', 'Just now')).toBe('Dec 20, 2026')
  })
})
