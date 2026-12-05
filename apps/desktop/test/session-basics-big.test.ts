/**
 * session-basics (docs/features/session-basics) segment 4: the e2e data's own claim. The history cases
 * (`e2e/session-basics-history.spec.ts`, 验收 27 and 28) open the 450-message session of
 * `support/fixtures/session-list.db` and say what the page must show from `support/session-basics-big.ts`,
 * where every text is spelled out by rule. This reads the database and checks that the two agree, so a
 * regenerated file that drifted fails here, by name, and not in an Electron run nobody sees until CI.
 *
 * A test of the data, not of the feature: it passes on the code as it stands. The file is read from a
 * copy in a temporary directory, so opening it never leaves a `-wal` or `-shm` beside the committed one.
 */
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type { Database as SqliteDatabase } from 'better-sqlite3'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  BIG_ID,
  BIG_TOTAL,
  PAGE,
  SECOND_FROM,
  TAIL_FROM,
  THIRD_FROM,
  bigText,
} from './support/session-basics-big.js'
import { SESSION_LIST_DB } from './support/session-list-fixture.js'

let work = ''
let db: SqliteDatabase

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'tenon-session-big-check-'))
  const copy = join(work, 'sessions.db')
  copyFileSync(SESSION_LIST_DB, copy)
  db = new Database(copy, { readonly: true, fileMustExist: true })
})

afterAll(() => {
  db.close()
  rmSync(work, { recursive: true, force: true })
})

interface Stored {
  readonly order_seq: number
  readonly entry_id: number
  readonly role: string
  readonly content_json: string
}

function stored(): Stored[] {
  return db
    .prepare(
      'SELECT order_seq, entry_id, role, content_json FROM message_projection WHERE session_id = ? ORDER BY order_seq',
    )
    .all(BIG_ID) as Stored[]
}

const textOf = (row: Stored): string =>
  (JSON.parse(row.content_json) as Array<{ type: string; text?: string }>)
    .map((block) => (block.type === 'text' ? (block.text ?? '') : ''))
    .join('')

describe('session-basics fixture: the 450-message session is what the history cases expect', () => {
  it('session-basics fixture: it has 450 messages, a user message first, alternating, in order', () => {
    const rows = stored()
    expect(rows).toHaveLength(BIG_TOTAL)
    expect(rows.map((row) => row.role)).toEqual(
      Array.from({ length: BIG_TOTAL }, (_, index) => (index % 2 === 0 ? 'user' : 'assistant')),
    )
    const seqs = rows.map((row) => row.order_seq)
    expect(seqs).toEqual(seqs.toSorted((left, right) => left - right))
    expect(new Set(seqs).size).toBe(BIG_TOTAL)
  })

  it('session-basics fixture: every message says what support/session-basics-big.ts says', () => {
    const rows = stored()
    expect(rows.map(textOf)).toEqual(rows.map((_, index) => bigText(index)))
  })

  it('session-basics fixture: the three pages are 200, 200 and 50 messages, and the first of each is a question', () => {
    expect(PAGE).toBe(200)
    expect([TAIL_FROM, SECOND_FROM, THIRD_FROM]).toEqual([250, 50, 0])
    const rows = stored()
    for (const from of [TAIL_FROM, SECOND_FROM, THIRD_FROM]) {
      expect(rows[from]?.role).toBe('user')
    }
    expect(textOf(rows[TAIL_FROM]!)).toBe('第 126 个补充问题：这一步要不要加开关？')
    expect(textOf(rows[SECOND_FROM]!)).toBe('第 26 个补充问题：这一步要不要加开关？')
  })
})
