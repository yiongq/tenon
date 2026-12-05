/**
 * The words of the 450-message session of `fixtures/session-list.db` (docs/features/session-basics,
 * segment 4's e2e data: 验收 27, 28 and 12's 「450 条消息的会话」). The fixture has had this session
 * since segment 2 (`FIXTURE.BIG`, written by `fixtures/make-session-list-db.mjs`: one user message and
 * one reply per turn, 225 turns), so segment 4 needs no new database: the spec's 450 rows are this
 * one's, and `test/session-basics-big.test.ts` reads the file and checks that the table below is what
 * it holds.
 *
 * Every text is spelled out by rule, not read from the file, so an e2e case that expects the page to
 * show `bigText(250)` would fail for a database that held something else. No imports beyond the
 * fixture table, so the e2e project (which has the DOM library and not Electron's types) can load it.
 *
 *   message 0     user       FIXTURE.BIG.firstText         (turn 1)
 *   message 1     assistant  FIXTURE.BIG.reply
 *   message 2k    user       第 (k+1) 个补充问题：这一步要不要加开关？   (turn k+1, k ≥ 1)
 *   message 2k+1  assistant  第 (k+1) 个回答：加开关，默认关闭。
 *   message 449   assistant  第 225 个回答：加开关，默认关闭。
 *
 * The three pages a window reads, newest first (spec 验收 27): the tail, 200 rows from index 250 (its
 * first message is turn 126's question); the page before it, 200 rows from index 50 (turn 26's
 * question); and the last 50, from index 0.
 */
import { FIXTURE } from './session-list-fixture.js'

/** The session. */
export const BIG_ID = FIXTURE.BIG.id

/** How many messages it holds. */
export const BIG_TOTAL = 450

/** The size of a page: what a window opens on, and what each read upward asks for (spec §渲染端 上翻). */
export const PAGE = 200

/** The text of message `index` (0 = the first message of the conversation). */
export function bigText(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= BIG_TOTAL) {
    throw new Error(`the session has no message ${String(index)}`)
  }
  if (index === 0) return FIXTURE.BIG.firstText
  if (index === 1) return FIXTURE.BIG.reply
  const turn = Math.floor(index / 2) + 1
  return index % 2 === 0
    ? `第 ${String(turn)} 个补充问题：这一步要不要加开关？`
    : `第 ${String(turn)} 个回答：加开关，默认关闭。`
}

/** The texts of messages `from` up to the end (or up to `to`, not included), in order. */
export function bigTexts(from: number, to: number = BIG_TOTAL): string[] {
  return Array.from({ length: to - from }, (_, offset) => bigText(from + offset))
}

/** Where each page starts: the tail a window opens on, the page above it, the last one. */
export const TAIL_FROM = BIG_TOTAL - PAGE
export const SECOND_FROM = TAIL_FROM - PAGE
export const THIRD_FROM = 0
