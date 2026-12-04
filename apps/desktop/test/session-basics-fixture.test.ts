/**
 * session-basics (docs/features/session-basics) segment 2: the e2e data's own claim. The sidebar,
 * rename, archive and delete cases run against `support/fixtures/session-list.db` and say what they
 * expect from `support/session-list-fixture.ts`, where every row is spelled out. This reads the
 * database and checks that the two agree, so that a regenerated file that drifted from the table
 * fails here, by name, and not in a Electron run that nobody sees until CI.
 *
 * It is a test of the data, not of the feature: it passes on the code as it stands. The file is read
 * from a copy in a temporary directory, so that opening it never leaves a `-wal` or `-shm` beside the
 * committed one.
 */
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type { Database as SqliteDatabase } from 'better-sqlite3'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  FIXTURE,
  FIXTURE_TENANT,
  SESSION_LIST_DB,
  SIDEBAR_AT_START,
} from './support/session-list-fixture.js'
import type { FixtureKey } from './support/session-list-fixture.js'

let work = ''
let db: SqliteDatabase

beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'tenon-session-list-check-'))
  const copy = join(work, 'sessions.db')
  copyFileSync(SESSION_LIST_DB, copy)
  db = new Database(copy, { readonly: true, fileMustExist: true })
})

afterAll(() => {
  db.close()
  rmSync(work, { recursive: true, force: true })
})

const KEYS = Object.keys(FIXTURE) as FixtureKey[]

describe('session-basics fixture: session-list.db is the table of session-list-fixture.ts', () => {
  it('session-basics fixture: it belongs to the profile the e2e launches run as, and holds ten root sessions', () => {
    expect(db.prepare('SELECT tenant_id FROM tape_meta').all()).toEqual([
      { tenant_id: FIXTURE_TENANT },
    ])
    const ids = (
      db.prepare('SELECT session_id FROM session_projection ORDER BY session_id').all() as Array<{
        session_id: string
      }>
    ).map((row) => row.session_id)
    expect(ids).toEqual(
      [
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
        '00000000-0000-4000-8000-000000000003',
        '00000000-0000-4000-8000-000000000004',
        '00000000-0000-4000-8000-000000000005',
        '00000000-0000-4000-8000-000000000006',
        '00000000-0000-4000-8000-000000000007',
        '00000000-0000-4000-8000-000000000008',
        '00000000-0000-4000-8000-000000000009',
        '00000000-0000-4000-8000-00000000000a',
      ].toSorted(),
    )
  })

  it.each(KEYS)(
    'session-basics fixture: %s has the activity time, message count and first message of the table',
    (key) => {
      const want = FIXTURE[key]
      const projection = db
        .prepare('SELECT updated_at FROM session_projection WHERE session_id = ?')
        .get(want.id) as { updated_at: number } | undefined
      expect(projection?.updated_at).toBe(want.activeAt)
      const messages = db
        .prepare('SELECT COUNT(*) AS n FROM message_projection WHERE session_id = ?')
        .get(want.id) as { n: number }
      expect(messages.n).toBe(want.messages)
      const first = db
        .prepare(
          "SELECT payload_json FROM tape_entry WHERE session_id = ? AND name = 'message/user' ORDER BY entry_id LIMIT 1",
        )
        .get(want.id) as { payload_json: string } | undefined
      const text = (
        JSON.parse(first?.payload_json ?? '{"content":[]}') as {
          content: Array<{ text?: string }>
        }
      ).content
        .map((block) => block.text ?? '')
        .join('')
      expect(text).toBe(want.firstText)
    },
  )

  it.each(KEYS)(
    'session-basics fixture: %s has the pin, the archive and the unread mark of the table',
    (key) => {
      const want = FIXTURE[key]
      const meta = db
        .prepare('SELECT pinned_at, archived_at, unread FROM session_meta WHERE session_id = ?')
        .get(want.id) as
        | { pinned_at: number | null; archived_at: number | null; unread: number }
        | undefined
      expect({
        pinnedAt: meta?.pinned_at ?? null,
        archived: meta?.archived_at !== null && meta?.archived_at !== undefined,
        unread: (meta?.unread ?? 0) === 1,
      }).toEqual({ pinnedAt: want.pinnedAt, archived: want.archived, unread: want.unread })
    },
  )

  it('session-basics fixture: exactly the two sessions of the table wait on an approval card', () => {
    const waiting = (
      db
        .prepare("SELECT session_id FROM pending_approval_projection WHERE wait_kind = 'approval'")
        .all() as Array<{ session_id: string }>
    )
      .map((row) => row.session_id)
      .toSorted()
    expect(waiting).toEqual([FIXTURE.ARCH.id, FIXTURE.WAIT.id].toSorted())
    expect(KEYS.filter((key) => FIXTURE[key].waiting).toSorted()).toEqual(['ARCH', 'WAIT'])
  })

  it('session-basics fixture: the default title of a row is the first sentence of its first message', () => {
    for (const key of KEYS) {
      const [first] = [
        ...new Intl.Segmenter('zh-CN', { granularity: 'sentence' }).segment(
          FIXTURE[key].firstText.trim(),
        ),
      ]
      expect({ key, title: first?.segment.trim() }).toEqual({ key, title: FIXTURE[key].title })
    }
  })

  it('session-basics fixture: the groups at start follow from the rows: pins newest first, then the unpinned, unarchived by activity', () => {
    const live = KEYS.filter((key) => !FIXTURE[key].archived)
    const pinned = live
      .filter((key) => FIXTURE[key].pinnedAt !== null)
      .toSorted((a, b) => (FIXTURE[b].pinnedAt ?? 0) - (FIXTURE[a].pinnedAt ?? 0))
    const recent = live
      .filter((key) => FIXTURE[key].pinnedAt === null)
      .toSorted((a, b) => FIXTURE[b].activeAt - FIXTURE[a].activeAt)
    expect(SIDEBAR_AT_START.pinned).toEqual(pinned)
    expect(SIDEBAR_AT_START.recent).toEqual(recent)
    // Under the cap of eight, so that nothing the cases look for is cut from 「最近」.
    expect(recent.length).toBeLessThanOrEqual(8)
  })
})
