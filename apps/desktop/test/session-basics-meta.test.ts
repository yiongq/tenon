/**
 * session-basics (docs/features/session-basics) 验收 2, and the store half of 验收 3: the
 * `session_meta` table behind `TapeStore.readSessionMeta` / `writeSessionMeta`.
 *
 * Both stores run the same cases from this one file: the SQLite store is the one that ships, and the
 * memory store is the one an incognito session gets, so a property that only holds for one of them is
 * not a property (the reason the tape conformance suite runs against both). The SQLite-only cases
 * need a raw connection, the file or the migration ladder, and say so in their names.
 *
 * Written from the spec alone. Every expected value is a literal; none is read back from the code
 * under test, except the head before and after a write, where "unchanged" is the whole claim.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { TapeStore } from '@tenon-app/kernel'
import { TapeReadLimitError } from '@tenon-app/kernel'
import type { Database as SqliteDatabase } from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { PROGRAM_SCHEMA_VERSION } from '../src/main/tape/sqlite-store.js'
import migration001 from '../src/main/tape/sql/tape.sqlite.sql?raw'
import migration002 from '../src/main/tape/sql/tape.sqlite.002.sql?raw'
import {
  STORE_KINDS,
  closeAllStores,
  createSeeder,
  metaOf,
  openKind,
  serviceOver,
} from './support/session-basics.js'
import type { KindStore } from './support/session-basics.js'
import {
  dbFile,
  openStore,
  rawConnection,
  removeTempProfiles,
  tempProfileDir,
} from './tape/fixtures.js'

afterEach(async () => {
  await closeAllStores()
  removeTempProfiles()
})

const REPO = fileURLToPath(new URL('../../../', import.meta.url))

/** One session with one user message, and its id. */
async function oneSession(opened: KindStore): Promise<string> {
  const session = await createSeeder(opened.store).root({
    at: 1000,
    messages: [{ role: 'user', content: 'hello', at: 1000 }],
  })
  return session.sessionId
}

function tableNames(raw: SqliteDatabase): string[] {
  return raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => (row as { name: string }).name)
}

for (const kind of STORE_KINDS) {
  describe(`session-basics 验收 2: session_meta writes leave the tape head alone, stay per tenant, cap reads at 1000 and migrate from v2 (${kind} store)`, () => {
    it(`session-basics 验收 2: what was written reads back, a patch changes only its own fields (${kind})`, async () => {
      const opened = openKind(kind, 'meta-roundtrip')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)

      expect((await meta.readSessionMeta([id])).size).toBe(0)
      const written = await meta.writeSessionMeta(
        id,
        { title: 'Weekly report', pinnedAt: 5000, unread: true },
        6000,
      )
      expect(written).toEqual({
        sessionId: id,
        title: 'Weekly report',
        pinnedAt: 5000,
        archivedAt: null,
        unread: true,
      })
      expect((await meta.readSessionMeta([id])).get(id)).toEqual(written)

      // A patch with one field leaves the others alone; `null` puts a field back to its default.
      await meta.writeSessionMeta(id, { unread: false }, 7000)
      expect((await meta.readSessionMeta([id])).get(id)).toEqual({
        sessionId: id,
        title: 'Weekly report',
        pinnedAt: 5000,
        archivedAt: null,
        unread: false,
      })
      await meta.writeSessionMeta(id, { title: null, pinnedAt: null }, 8000)
      expect((await meta.readSessionMeta([id])).get(id)).toEqual({
        sessionId: id,
        title: null,
        pinnedAt: null,
        archivedAt: null,
        unread: false,
      })
    })

    it(`session-basics 验收 2: a read answers only the ids that have a row (${kind})`, async () => {
      const opened = openKind(kind, 'meta-sparse')
      const meta = metaOf(opened.store)
      const seed = createSeeder(opened.store)
      const withRow = (await seed.root({ at: 1000 })).sessionId
      const without = (await seed.root({ at: 1001 })).sessionId
      await meta.writeSessionMeta(withRow, { title: 'kept' }, 2000)
      const read = await meta.readSessionMeta([
        withRow,
        without,
        '00000000-0000-4000-8000-0000000fffff',
      ])
      expect([...read.keys()]).toEqual([withRow])
    })

    it(`session-basics 验收 2: archiving clears the pin in the same write, and unarchiving does not bring it back (${kind})`, async () => {
      const opened = openKind(kind, 'meta-archive')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)
      await meta.writeSessionMeta(id, { pinnedAt: 5000 }, 5000)

      const archived = await meta.writeSessionMeta(id, { archivedAt: 6000 }, 6000)
      expect(archived).toEqual({
        sessionId: id,
        title: null,
        pinnedAt: null,
        archivedAt: 6000,
        unread: false,
      })
      expect((await meta.readSessionMeta([id])).get(id)?.pinnedAt).toBeNull()

      const restored = await meta.writeSessionMeta(id, { archivedAt: null }, 7000)
      expect(restored?.archivedAt).toBeNull()
      expect(restored?.pinnedAt).toBeNull()
    })

    it(`session-basics 验收 2: pinning an archived session throws and leaves the row as it was (${kind})`, async () => {
      const opened = openKind(kind, 'meta-pin-archived')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)
      await meta.writeSessionMeta(id, { archivedAt: 6000, title: 'gone from the list' }, 6000)

      await expect(meta.writeSessionMeta(id, { pinnedAt: 7000 }, 7000)).rejects.toBeInstanceOf(
        Error,
      )
      expect((await meta.readSessionMeta([id])).get(id)).toEqual({
        sessionId: id,
        title: 'gone from the list',
        pinnedAt: null,
        archivedAt: 6000,
        unread: false,
      })
    })

    it(`session-basics 验收 2: writes change neither head().lastEntryId, head().lastHash, the facts nor the activity time (${kind})`, async () => {
      const opened = openKind(kind, 'meta-head')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)
      const headBefore = await opened.store.head(id)
      const factsBefore = (await opened.store.readRange({ sessionId: id, limit: 100 })).entries
      const listedBefore = (await opened.store.listSessions({ limit: 10 })).map((row) => [
        row.sessionId,
        row.updatedAt,
      ])
      if (headBefore === null) throw new Error('the session has no head')

      await meta.writeSessionMeta(id, { title: 'one', pinnedAt: 9000, unread: true }, 9000)
      await meta.writeSessionMeta(id, { archivedAt: 9100 }, 9100)
      await meta.writeSessionMeta(id, { archivedAt: null, title: null }, 9200)

      const headAfter = await opened.store.head(id)
      expect(headAfter?.lastEntryId).toBe(headBefore.lastEntryId)
      expect(headAfter?.lastHash).toEqual(headBefore.lastHash)
      expect(headAfter?.entryCount).toBe(headBefore.entryCount)
      expect((await opened.store.readRange({ sessionId: id, limit: 100 })).entries).toEqual(
        factsBefore,
      )
      expect(
        (await opened.store.listSessions({ limit: 10 })).map((row) => [
          row.sessionId,
          row.updatedAt,
        ]),
      ).toEqual(listedBefore)
    })

    it(`session-basics 验收 2: a session that does not exist answers null and leaves no row (${kind})`, async () => {
      const opened = openKind(kind, 'meta-unknown')
      const meta = metaOf(opened.store)
      const ghost = '00000000-0000-4000-8000-0000000eeeee'
      expect(await meta.writeSessionMeta(ghost, { title: 'x', pinnedAt: 1 }, 5000)).toBeNull()
      expect((await meta.readSessionMeta([ghost])).size).toBe(0)
      // A row nobody wrote must not exist in the file either (the memory store has no file).
      const rows =
        kind === 'sqlite'
          ? opened.raw().prepare('SELECT count(*) AS n FROM session_meta').get()
          : { n: 0 }
      expect(rows).toEqual({ n: 0 })
    })

    it(`session-basics 验收 2: readSessionMeta given 1001 ids throws TapeReadLimitError, and 1000 ids are fine (${kind})`, async () => {
      const opened = openKind(kind, 'meta-limit')
      const meta = metaOf(opened.store)
      const ids = Array.from(
        { length: 1001 },
        (_, k) => `00000000-0000-4000-8000-${k.toString(16).padStart(12, '0')}`,
      )
      await expect(meta.readSessionMeta(ids)).rejects.toThrow(TapeReadLimitError)
      expect((await meta.readSessionMeta(ids.slice(0, 1000))).size).toBe(0)
    })

    it(`session-basics 验收 2: another tenant reads nothing of this one's rows and its writes answer null (${kind})`, async () => {
      const opened = openKind(kind, 'meta-tenant')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)
      await meta.writeSessionMeta(id, { title: 'tenant A title', unread: true }, 5000)

      const other = opened.second('tenant-b')
      const otherMeta = metaOf(other)
      expect((await otherMeta.readSessionMeta([id])).size).toBe(0)
      expect(
        await otherMeta.writeSessionMeta(id, { title: 'intrusion', pinnedAt: 1 }, 6000),
      ).toBeNull()
      expect((await meta.readSessionMeta([id])).get(id)).toEqual({
        sessionId: id,
        title: 'tenant A title',
        pinnedAt: null,
        archivedAt: null,
        unread: true,
      })
    })

    it(`session-basics 验收 2: two tenants with a session of the same id keep separate rows (${kind})`, async () => {
      const opened = openKind(kind, 'meta-tenant-same-id')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)
      const other: TapeStore = opened.second('tenant-b')
      const otherMeta = metaOf(other)
      await createSeeder(other, 500).root({ sessionId: id, at: 1000 })

      await meta.writeSessionMeta(id, { title: 'A' }, 5000)
      await otherMeta.writeSessionMeta(id, { title: 'B', pinnedAt: 4 }, 5001)
      expect((await meta.readSessionMeta([id])).get(id)?.title).toBe('A')
      expect((await meta.readSessionMeta([id])).get(id)?.pinnedAt).toBeNull()
      expect((await otherMeta.readSessionMeta([id])).get(id)?.title).toBe('B')
      expect((await otherMeta.readSessionMeta([id])).get(id)?.pinnedAt).toBe(4)
    })

    it(`session-basics 验收 2: rebuilding the projections leaves the metadata row alone (${kind})`, async () => {
      const opened = openKind(kind, 'meta-rebuild')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)
      await meta.writeSessionMeta(id, { title: 'survives', pinnedAt: 3, unread: true }, 5000)
      const before = (await meta.readSessionMeta([id])).get(id)

      await opened.store.rebuildProjections(id)
      expect(before).toEqual({
        sessionId: id,
        title: 'survives',
        pinnedAt: 3,
        archivedAt: null,
        unread: true,
      })
      expect((await meta.readSessionMeta([id])).get(id)).toEqual(before)
    })

    it(`session-basics 验收 3: deleting a session drops its metadata row and nobody else's (${kind})`, async () => {
      const opened = openKind(kind, 'meta-delete')
      const meta = metaOf(opened.store)
      const seed = createSeeder(opened.store)
      const doomed = (await seed.root({ at: 1000 })).sessionId
      const kept = (await seed.root({ at: 1001 })).sessionId
      await meta.writeSessionMeta(doomed, { title: 'doomed title', pinnedAt: 1 }, 5000)
      await meta.writeSessionMeta(kept, { title: 'kept title' }, 5000)

      await opened.store.deleteSession(doomed)
      expect([...(await meta.readSessionMeta([doomed, kept])).keys()]).toEqual([kept])
      const left =
        kind === 'sqlite'
          ? opened.raw().prepare('SELECT session_id FROM session_meta').all()
          : [{ session_id: kept }]
      expect(left).toEqual([{ session_id: kept }])
    })

    it(`session-basics 验收 2: clearing a session (a new incarnation) keeps its metadata (${kind})`, async () => {
      const opened = openKind(kind, 'meta-reset')
      const meta = metaOf(opened.store)
      const id = await oneSession(opened)
      await meta.writeSessionMeta(id, { title: 'kept across a clear', pinnedAt: 8 }, 5000)

      await serviceOver(opened).resetSession(id)
      expect((await meta.readSessionMeta([id])).get(id)).toEqual({
        sessionId: id,
        title: 'kept across a clear',
        pinnedAt: 8,
        archivedAt: null,
        unread: false,
      })
    })
  })
}

describe('session-basics 验收 2: the SQLite table and migration 3', () => {
  it('session-basics 验收 2: the row carries the tenant, the timestamps and 0/1 for unread (sqlite)', async () => {
    const opened = openKind('sqlite', 'meta-columns')
    const meta = metaOf(opened.store)
    const id = await oneSession(opened)

    await meta.writeSessionMeta(id, { title: 'T', pinnedAt: 7, unread: true }, 2222)
    expect(
      opened
        .raw()
        .prepare(
          'SELECT tenant_id, session_id, title, pinned_at, archived_at, unread, updated_at FROM session_meta',
        )
        .all(),
    ).toEqual([
      {
        tenant_id: 'tenant-a',
        session_id: id,
        title: 'T',
        pinned_at: 7,
        archived_at: null,
        unread: 1,
        updated_at: 2222,
      },
    ])
  })

  it('session-basics 验收 2: the table refuses a row that is pinned and archived, an unread of 2, a duplicate key and a text timestamp (sqlite)', async () => {
    const opened = openKind('sqlite', 'meta-checks')
    const raw = opened.raw()
    const insert = (pinned: unknown, archived: unknown, unread: unknown, session = 's-1'): void => {
      raw
        .prepare(
          'INSERT INTO session_meta (tenant_id, session_id, pinned_at, archived_at, unread, updated_at) ' +
            'VALUES (?, ?, ?, ?, ?, 1)',
        )
        .run('tenant-a', session, pinned, archived, unread)
    }
    expect(() => insert(1, 2, 0)).toThrow(/CHECK/i)
    expect(() => insert(null, null, 2)).toThrow(/CHECK/i)
    expect(() => insert('soon', null, 0)).toThrow(/INTEGER|datatype/i)
    insert(null, null, 0)
    expect(() => insert(null, null, 0)).toThrow(/UNIQUE|PRIMARY/i)
    insert(5, null, 1, 's-2')
  })

  it('session-basics 验收 2: a version-2 file opens at version 3 with its sessions untouched and an empty session_meta (sqlite)', async () => {
    // The file a migration-2 build wrote: migrations 1 and 2 and nothing else, already holding a
    // session when migration 3 first runs. The rows come from a scratch store of this build and are
    // copied into a file made from the two DDL files alone, at the cursors a v2 build left.
    const scratch = openStore({ label: 'v2-rows' })
    const seed = createSeeder(scratch.store)
    const parent = await seed.root({
      at: 1000,
      messages: [
        { role: 'user', content: 'from v2', at: 1000 },
        { role: 'assistant', content: 'a reply', at: 1001 },
      ],
    })
    await seed.child(parent, {
      at: 1002,
      messages: [{ role: 'user', content: 'sub task', at: 1002 }],
    })
    const read = async (
      store: TapeStore,
    ): Promise<{ facts: unknown; sessions: unknown; messages: unknown }> => ({
      facts: (await store.readRange({ sessionId: parent.sessionId, limit: 100 })).entries,
      sessions: await store.listSessions({ limit: 10 }),
      messages: await store.listMessages({ sessionId: parent.sessionId, limit: 10 }),
    })
    const written = await read(scratch.store)
    await scratch.store.close()

    const profileDir = tempProfileDir('meta-v2-upgrade')
    const v2 = rawConnection(dbFile(profileDir))
    v2.exec(migration001)
    v2.prepare('INSERT INTO schema_version (version, applied_at) VALUES (1, 1)').run()
    v2.exec(migration002)
    v2.prepare('INSERT INTO schema_version (version, applied_at) VALUES (2, 2)').run()
    v2.prepare('ATTACH DATABASE ? AS scratch').run(scratch.file)
    v2.exec(
      [
        'INSERT INTO tape_meta SELECT * FROM scratch.tape_meta',
        'INSERT INTO session_head SELECT * FROM scratch.session_head',
        'INSERT INTO tape_entry SELECT * FROM scratch.tape_entry',
        'INSERT INTO message_projection SELECT * FROM scratch.message_projection',
        'INSERT INTO session_projection SELECT * FROM scratch.session_projection',
        'INSERT INTO pending_approval_projection SELECT * FROM scratch.pending_approval_projection',
        'INSERT INTO projection_cursor SELECT * FROM scratch.projection_cursor',
      ].join(';\n'),
    )
    v2.prepare('DETACH DATABASE scratch').run()
    expect(tableNames(v2)).not.toContain('session_meta')
    expect(v2.prepare('SELECT count(*) AS n FROM session_head').get()).toEqual({ n: 2 })
    v2.close()

    const upgraded = openStore({ label: 'v2-upgrade', profileDir })
    const raw = rawConnection(dbFile(profileDir))
    expect(raw.prepare('SELECT version FROM schema_version ORDER BY version').all()).toEqual([
      { version: 1 },
      { version: 2 },
      { version: 3 },
    ])
    expect(tableNames(raw)).toContain('session_meta')
    expect(raw.prepare('SELECT count(*) AS n FROM session_meta').get()).toEqual({ n: 0 })
    raw.close()
    // Every session is still there, as it was written, and the chain still verifies.
    expect(await read(upgraded.store)).toEqual(written)
    expect(
      (await upgraded.store.verifyChain({ sessionId: parent.sessionId, limit: 100 }))
        .firstBadEntryId,
    ).toBeNull()
    await upgraded.store.close()
  })

  it('session-basics 验收 2: a new file is built up to version 3 and holds session_meta (sqlite)', async () => {
    expect(PROGRAM_SCHEMA_VERSION).toBe(3)
    const opened = openKind('sqlite', 'meta-ladder')
    const raw = opened.raw()
    expect(raw.prepare('SELECT version FROM schema_version ORDER BY version').all()).toEqual([
      { version: 1 },
      { version: 2 },
      { version: 3 },
    ])
    expect(tableNames(raw)).toContain('session_meta')
  })

  it('session-basics 验收 2: pnpm tape:check passes with migration 3 registered and anchored in this spec', () => {
    const sqlite = `${REPO}apps/desktop/src/main/tape/sql/tape.sqlite.003.sql`
    const postgres = `${REPO}apps/server/sql/tape.postgres.003.sql`
    expect(existsSync(sqlite)).toBe(true)
    expect(existsSync(postgres)).toBe(true)
    expect(readFileSync(sqlite, 'utf8')).toContain('session_meta')
    expect(readFileSync(postgres, 'utf8')).toContain('session_meta')
    const out = execFileSync(process.execPath, [`${REPO}scripts/check-tape-schema.mjs`], {
      cwd: REPO,
      encoding: 'utf8',
    })
    expect(out).toContain('tape:check OK')
    expect(out).toContain('3 migrations')
  })
})
