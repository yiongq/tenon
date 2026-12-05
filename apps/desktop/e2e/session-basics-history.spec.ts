import type { Page } from '@playwright/test'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import {
  BIG_ID,
  BIG_TOTAL,
  PAGE,
  SECOND_FROM,
  TAIL_FROM,
  THIRD_FROM,
  bigTexts,
} from '../test/support/session-basics-big.js'
import {
  earlierHeld,
  earlierRequests,
  expectPinned,
  failEarlier,
  holdEarlier,
  messageCount,
  noteIsAtTop,
  scrollUp,
  settleAtBottom,
  shownTexts,
  storedRows,
  tapMessages,
} from './helpers/history.js'
import { freshProfile, launchSessions, listLoaded, rowOf } from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'

/**
 * session-basics (docs/features/session-basics) segment 4, the top of a long conversation
 * (§渲染端 「上翻」): the 450-message session of `test/support/fixtures/session-list.db` opens on its
 * last 200 messages, scrolling to within one screen of the top reads the 200 before them, again the
 * last 50, and then nothing more (验收 27); a read that failed says so at the top and 「重试」 reads
 * the same page again (验收 28). What the stitched pages hold, which cursor each read carries and what
 * the store does with a failure are checked by test/session-basics-earlier.test.ts; these cases look
 * at the transcript on screen. helpers/history.ts names the elements.
 *
 * The three pages, newest first, hold messages 250–449, 50–249 and 0–49 of the session
 * (test/support/session-basics-big.ts says what each one says). A read carries `beforeOrderSeq`, the
 * `orderSeq` of the oldest message the window has, and the contract's `limit` of 200.
 */

/** The text 「正在加载更早的消息…」 and the two sentences of a failed read, as the spec writes them. */
const LOADING = '正在加载更早的消息…'
const FAILED = '更早的消息没读出来'
const RETRY = '重试'

/** Opens the big session from the sidebar and waits until it shows its tail, at the bottom. */
async function openBig(page: Page): Promise<void> {
  await rowOf(page, 'BIG').click()
  await expect(rowOf(page, 'BIG')).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => shownTexts(page)).toEqual(bigTexts(TAIL_FROM))
  await settleAtBottom(page)
}

test('session-basics 验收 27: scrolling up loads earlier pages down to the first message without a jump', async () => {
  const userData = freshProfile('history-up')
  const { app, page } = await launchSessions(userData)
  try {
    await tapMessages(app)
    await listLoaded(page)
    // The cursors a read upward must carry are the stored rows' own `orderSeq`.
    const rows = await storedRows(page, BIG_ID)
    expect(rows).toHaveLength(BIG_TOTAL)

    // Opened: the last 200 messages, the first of them turn 126's question; nothing asked above them,
    // and no note at the top.
    await openBig(page)
    expect(await messageCount(page)).toBe(PAGE)
    expect(await earlierRequests(app, BIG_ID)).toEqual([])
    await expect(page.getByTestId('earlier-loading')).toHaveCount(0)
    await expect(page.getByTestId('earlier-failed')).toHaveCount(0)

    // Within one screen of the top: the 200 before them are read, and while that is under way the top
    // says so, above the first message, and the transcript is still the 200.
    const release = await holdEarlier(app)
    const first = await scrollUp(page, 'near-top')
    await expect.poll(() => earlierHeld(app)).toBe(true)
    await expect(page.getByTestId('earlier-loading')).toHaveText(LOADING)
    expect(await noteIsAtTop(page, 'earlier-loading')).toBe(true)
    expect(await messageCount(page)).toBe(PAGE)
    await release()

    // They are joined on, in order, the note is gone, and the message that was at the top of the
    // viewport is where it was (to 2 px).
    await expect.poll(() => messageCount(page)).toBe(2 * PAGE)
    await expect(page.getByTestId('earlier-loading')).toHaveCount(0)
    expect(await shownTexts(page)).toEqual(bigTexts(SECOND_FROM))
    await expectPinned(page, first, 'the first page above')
    expect(await earlierRequests(app, BIG_ID)).toEqual([
      { sessionId: BIG_ID, limit: PAGE, beforeOrderSeq: rows[TAIL_FROM]?.orderSeq },
    ])

    // Flung all the way up (scrollTop 0, where a browser does not hold a position by itself): the
    // last 50 are read, which is less than a page, and the message at the top still does not move.
    const second = await scrollUp(page, 'top')
    await expect.poll(() => messageCount(page)).toBe(BIG_TOTAL)
    await expect(page.getByTestId('earlier-loading')).toHaveCount(0)
    expect(await shownTexts(page)).toEqual(bigTexts(THIRD_FROM))
    await expectPinned(page, second, 'the last page above')
    expect(await earlierRequests(app, BIG_ID)).toEqual([
      { sessionId: BIG_ID, limit: PAGE, beforeOrderSeq: rows[TAIL_FROM]?.orderSeq },
      { sessionId: BIG_ID, limit: PAGE, beforeOrderSeq: rows[SECOND_FROM]?.orderSeq },
    ])

    // The conversation's first message is the first one drawn. Up and down again: nothing more is
    // asked, and no note comes back.
    await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE.BIG.firstText)
    await scrollUp(page, 'near-top')
    await scrollUp(page, 'top')
    await page.waitForTimeout(1000)
    expect(await earlierRequests(app, BIG_ID)).toHaveLength(2)
    await expect(page.getByTestId('earlier-loading')).toHaveCount(0)
    await expect(page.getByTestId('earlier-failed')).toHaveCount(0)
    expect(await messageCount(page)).toBe(BIG_TOTAL)
  } finally {
    await app.close()
  }
})

test('session-basics 验收 28: a failed read of the earlier page says so at the top and 「重试」 reads the same page again', async () => {
  const userData = freshProfile('history-retry')
  const { app, page } = await launchSessions(userData)
  try {
    await tapMessages(app)
    await listLoaded(page)
    const rows = await storedRows(page, BIG_ID)
    await openBig(page)

    // The read upward fails: the top says so and offers 「重试」; what was shown is as it was.
    await failEarlier(app, 1)
    await scrollUp(page, 'near-top')
    await expect(page.getByTestId('earlier-failed')).toContainText(FAILED)
    await expect(page.getByTestId('earlier-retry')).toHaveText(RETRY)
    expect(await noteIsAtTop(page, 'earlier-failed')).toBe(true)
    await expect(page.getByTestId('earlier-loading')).toHaveCount(0)
    expect(await messageCount(page)).toBe(PAGE)
    const cursor = rows[TAIL_FROM]?.orderSeq
    expect(await earlierRequests(app, BIG_ID)).toEqual([
      { sessionId: BIG_ID, limit: PAGE, beforeOrderSeq: cursor },
    ])

    // 「重试」: the same page is asked for again, and this time it comes.
    await page.getByTestId('earlier-retry').click()
    await expect.poll(() => messageCount(page)).toBe(2 * PAGE)
    expect(await earlierRequests(app, BIG_ID)).toEqual([
      { sessionId: BIG_ID, limit: PAGE, beforeOrderSeq: cursor },
      { sessionId: BIG_ID, limit: PAGE, beforeOrderSeq: cursor },
    ])
    await expect(page.getByTestId('earlier-failed')).toHaveCount(0)
    await expect(page.getByTestId('earlier-loading')).toHaveCount(0)
    expect(await shownTexts(page)).toEqual(bigTexts(SECOND_FROM))
  } finally {
    await app.close()
  }
})
