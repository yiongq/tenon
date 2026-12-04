/**
 * session-basics (docs/features/session-basics) 验收 4, the erasing half: after a session is deleted
 * its words are not left in `sessions.db` or `-wal`, a checkpoint that a reader blocks does not hold
 * the call, and a database written before migration 3 is vacuumed once.
 *
 * The scan is the oracle: every sentinel is a token of its own, found by its whole string in the raw
 * bytes of the two files. The driver is wrapped (`vi.mock('better-sqlite3')`) for the three things a
 * test cannot reach any other way: the store's own connection (the control group turns
 * `secure_delete` off and on again on it), the statements the store sends (how often it vacuums) and,
 * for the blocked case, a second connection that holds a read snapshot.
 *
 * `SqliteTapeStoreOptions.log` is an addition this spec makes; the option is passed through a typed
 * variable, not an object literal, so the file type-checks before it exists.
 */
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { TapeStore } from '@tenon-app/kernel'
import { createEntryWriter, messageRetractedKey } from '@tenon-app/kernel'
import type { Database as SqliteDatabase } from 'better-sqlite3'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SESSIONS_DB_FILE, createSqliteTapeStore } from '../src/main/tape/sqlite-store.js'
import type { SqliteTapeStoreOptions } from '../src/main/tape/sqlite-store.js'
import { createSeeder, messageFact, metaOf } from './support/session-basics.js'
import type { Seeded } from './support/session-basics.js'
import { identityFor, removeTempProfiles, tempProfileDir } from './tape/fixtures.js'

interface Driver {
  readonly connections: Array<{ readonly db: SqliteDatabase; readonly readonly: boolean }>
  readonly statements: string[]
  /** While set, a `VACUUM` statement throws instead of running. */
  failVacuum: boolean
}

const driver: Driver = vi.hoisted(() => ({ connections: [], statements: [], failVacuum: false }))

vi.mock('better-sqlite3', async (importOriginal) => {
  const real = await importOriginal<{
    default: new (file: string, options?: object) => Record<string, unknown>
  }>()
  const Real = real.default
  function Spy(file: string, options?: { readonly readonly?: boolean }): unknown {
    const db = new Real(file, options)
    for (const method of ['exec', 'prepare', 'pragma'] as const) {
      const inner = (db[method] as (...args: unknown[]) => unknown).bind(db)
      db[method] = (...args: unknown[]): unknown => {
        driver.statements.push(method === 'pragma' ? `PRAGMA ${String(args[0])}` : String(args[0]))
        if (driver.failVacuum && /^\s*vacuum\b/i.test(String(args[0]))) {
          throw new Error('database or disk is full')
        }
        return inner(...args)
      }
    }
    driver.connections.push({
      db: db as unknown as SqliteDatabase,
      readonly: options?.readonly === true,
    })
    return db
  }
  return { ...real, default: Spy }
})

const NOW = 1_700_000_000_000
const opened: TapeStore[] = []
const readers: SqliteDatabase[] = []

afterEach(async () => {
  driver.failVacuum = false
  for (const reader of readers.splice(0)) if (reader.open) reader.close()
  for (const store of opened.splice(0)) {
    // oxlint-disable-next-line no-await-in-loop -- one store after another
    await store.close().catch(() => undefined)
  }
  removeTempProfiles()
})

interface Spied {
  readonly store: TapeStore
  /** The store's own read-write connection: the one opened during this call that is not read-only. */
  readonly connection: SqliteDatabase
  readonly file: string
  readonly profileDir: string
  readonly log: string[]
}

function openSpied(profileDir = tempProfileDir('erase')): Spied {
  const before = driver.connections.length
  const log: string[] = []
  const options: SqliteTapeStoreOptions & { log: (line: string) => void } = {
    identity: identityFor(profileDir),
    now: () => NOW,
    log: (line) => log.push(line),
  }
  const store = createSqliteTapeStore(options)
  opened.push(store)
  const own = driver.connections.slice(before).filter((entry) => !entry.readonly)
  const connection = own[0]?.db
  if (connection === undefined || own.length !== 1) {
    throw new Error(`the store opened ${String(own.length)} read-write connections, expected 1`)
  }
  return { store, connection, file: join(profileDir, SESSIONS_DB_FILE), profileDir, log }
}

const vacuums = (): number =>
  driver.statements.filter((statement) => /^\s*vacuum\b/i.test(statement)).length

/** The sentinels whose whole string is found in the main file or the `-wal`. */
function remnants(file: string, sentinels: readonly string[]): string[] {
  const bytes = [file, `${file}-wal`]
    .filter((path) => existsSync(path))
    .map((path) => readFileSync(path))
  return sentinels.filter((token) => bytes.some((chunk) => chunk.includes(token)))
}

const walBytes = (file: string): number =>
  existsSync(`${file}-wal`) ? statSync(`${file}-wal`).size : 0

// -------------------------------------------------------------------------------------------------
// The fixture: a target session whose words were written, rewritten and retracted among a lot of
// other writes, so some old copies are in pages that were later reshuffled
// -------------------------------------------------------------------------------------------------

interface Fixture {
  readonly target: Seeded
  readonly seed: ReturnType<typeof createSeeder>
  readonly keeper: Seeded
  readonly sentinels: readonly string[]
  /** How many messages the other session holds. */
  readonly keeperMessages: number
}

const token = (label: string): string => `SENTINEL-${label}-${randomUUID()}`

async function buildFixture(store: TapeStore, options: { titles: boolean }): Promise<Fixture> {
  const seed = createSeeder(store, 0x100)
  const target = await seed.root({ at: 1000 })
  const keeper = await seed.root({
    at: 1001,
    messages: [{ role: 'user', content: 'the session that stays', at: 1001 }],
  })
  const first = token('first')
  const reply = token('reply')
  const big = token('big')
  const retracted = token('retracted')
  const retractedToo = token('retracted-too')
  const editedFirst = token('edited-first')
  const editedBig = token('edited-big')
  const titles = [token('title-one'), token('title-two'), token('title-final')]
  const ids = Array.from({ length: 5 }, () => seed.uuid())
  let at = 1100
  let keeperMessages = 1

  const onTarget = (entries: Parameters<TapeStore['append']>[0]['entries']) =>
    store.append({ sessionId: target.sessionId, incarnationId: target.incarnationId, entries })
  /** `count` messages of about 300 bytes in the other session. */
  const others = async (count: number): Promise<void> => {
    for (let k = 0; k < count; k += 1) {
      at += 1
      keeperMessages += 1
      // oxlint-disable-next-line no-await-in-loop -- each write is its own transaction, as in the app
      await store.append({
        sessionId: keeper.sessionId,
        incarnationId: keeper.incarnationId,
        entries: [
          messageFact(
            'user',
            seed.uuid(),
            0,
            `bystander ${String(at)} ${'b'.repeat(280)}`.slice(0, 300),
            at,
          ),
        ],
      })
    }
  }

  await onTarget([messageFact('user', ids[0] as string, 0, `question ${first}`, 1010)])
  await others(10)
  await onTarget([messageFact('assistant', ids[1] as string, 0, `answer ${reply}`, 1011)])
  await others(10)
  // About 5 KB: it overflows its page.
  await onTarget([messageFact('user', ids[2] as string, 0, `${big} ${'x'.repeat(5000)}`, 1012)])
  await others(10)
  await onTarget([messageFact('user', ids[3] as string, 0, `soon retracted ${retracted}`, 1013)])
  await onTarget([messageFact('user', ids[4] as string, 0, `also retracted ${retractedToo}`, 1014)])
  await others(10)
  // Rewrites: a new revision; the old one carries a sentinel.
  await onTarget([messageFact('user', ids[0] as string, 1, `edited ${editedFirst}`, 1020)])
  await onTarget([messageFact('user', ids[2] as string, 1, `edited ${editedBig}`, 1021)])
  await others(10)
  // Retractions.
  for (const id of [ids[3] as string, ids[4] as string]) {
    // oxlint-disable-next-line no-await-in-loop -- one append each
    await onTarget([
      createEntryWriter('message')('message/retracted', {
        sourceType: 'message',
        sourceId: id,
        provenanceKey: messageRetractedKey(id),
        payload: { messageId: id, reason: 'user-deleted' },
        createdAt: 1030,
      }),
    ])
  }
  if (options.titles) {
    for (const [k, title] of titles.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- the old title must be a row that was rewritten
      await metaOf(store).writeSessionMeta(target.sessionId, { title }, 1040 + k)
    }
  }
  await others(20)
  const sentinels = [first, reply, big, retracted, retractedToo, editedFirst, editedBig]
  return {
    target,
    seed,
    keeper,
    sentinels: options.titles ? [...sentinels, ...titles] : sentinels,
    keeperMessages,
  }
}

describe('session-basics 验收 4: edited and retracted sentinels are gone from the db and wal after delete, a blocked checkpoint returns at once, an old db vacuums once, and orphans go through the snapshot host', () => {
  it('session-basics 验收 4: control: with secure_delete off while writing, a sentinel is still in the main file after delete and checkpoint', async () => {
    const run = openSpied()
    // Off while the target is written, whatever the store set when it opened; on again for the delete.
    run.connection.pragma('secure_delete = OFF')
    const fixture = await buildFixture(run.store, { titles: true })
    run.connection.pragma('secure_delete = ON')
    await run.store.deleteSession(fixture.target.sessionId)
    run.connection.pragma('wal_checkpoint(TRUNCATE)')

    // Only a rewrite, a retraction, a title change or a page that split leaves a copy like this one:
    // finding one is what proves the fixture can make them (without it the other cases prove nothing).
    expect(remnants(run.file, fixture.sentinels).length).toBeGreaterThan(0)
  })

  it('session-basics 验收 4: with secure_delete on from the open, the db and the wal hold no sentinel after delete, with the store open and after it closes', async () => {
    const run = openSpied()
    expect(run.connection.pragma('secure_delete', { simple: true })).toBe(1)
    const fixture = await buildFixture(run.store, { titles: true })
    await run.store.deleteSession(fixture.target.sessionId)

    expect(remnants(run.file, fixture.sentinels)).toEqual([])
    // The checkpoint after the delete wrote the log back and cut it to nothing.
    expect(walBytes(run.file)).toBe(0)
    // And the other session is whole.
    expect(
      await run.store.listMessages({ sessionId: fixture.keeper.sessionId, limit: 1000 }),
    ).toHaveLength(fixture.keeperMessages)

    await run.store.close()
    expect(remnants(run.file, fixture.sentinels)).toEqual([])
  })

  const afterwards = {
    'another delete': async (run: Spied, spare: Seeded): Promise<string> => {
      await run.store.deleteSession(spare.sessionId)
      return run.file
    },
    'a reopen': async (run: Spied): Promise<string> => {
      await run.store.close()
      return openSpied(run.profileDir).file
    },
  } as const
  for (const later of ['another delete', 'a reopen'] as const) {
    it(`session-basics 验收 4: a checkpoint blocked by a reader returns at once and logs one line, and ${later} afterwards leaves no sentinel`, async () => {
      const run = openSpied()
      const fixture = await buildFixture(run.store, { titles: true })
      const spare = await fixture.seed.root({
        at: 5000,
        messages: [{ role: 'user', content: 'a second one to delete', at: 5000 }],
      })
      const reader = new Database(run.file)
      readers.push(reader)
      reader.exec('BEGIN')
      reader.prepare('SELECT count(*) FROM tape_entry').get()
      const logged = run.log.length

      const started = performance.now()
      await run.store.deleteSession(fixture.target.sessionId)
      expect(performance.now() - started).toBeLessThan(1000)
      expect(run.log.length - logged).toBe(1)
      // It really was blocked: the log was not cut.
      expect(walBytes(run.file)).toBeGreaterThan(0)

      reader.exec('ROLLBACK')
      reader.close()
      const file = await afterwards[later](run, spare)
      expect(remnants(file, fixture.sentinels)).toEqual([])
    })
  }

  describe('a database written before migration 3', () => {
    const FIXTURES = join(import.meta.dirname, 'support', 'fixtures')
    const fixtureDb = join(FIXTURES, 'sessions-v2.db')
    const manifest = JSON.parse(readFileSync(join(FIXTURES, 'sessions-v2.json'), 'utf8')) as {
      tenantId: string
      sentinels: string[]
      sessionsLeft: number
    }

    const copy = (): string => {
      const profileDir = tempProfileDir('erase-old')
      copyFileSync(fixtureDb, join(profileDir, SESSIONS_DB_FILE))
      return profileDir
    }

    it('session-basics 验收 4: the old file, written and deleted by the migration-2 store, still shows its sentinels before the upgrade', () => {
      // The fixture's own claim: a session with sentinels was written and deleted, and the scan still
      // finds it. If this fails the fixture was regenerated wrongly, not the store.
      const file = join(copy(), SESSIONS_DB_FILE)
      expect(remnants(file, manifest.sentinels).length).toBeGreaterThan(0)
      expect(manifest.tenantId).toBe('tenant-a')
    })

    it('session-basics 验收 4: opening it runs migration 3 and one VACUUM, loses no session, and leaves no sentinel', async () => {
      const profileDir = copy()
      const file = join(profileDir, SESSIONS_DB_FILE)
      const before = vacuums()
      const run = openSpied(profileDir)

      expect(vacuums() - before).toBe(1)
      expect(
        (
          run.connection
            .prepare('SELECT version FROM schema_version ORDER BY version')
            .all() as Array<{
            version: number
          }>
        ).map((row) => row.version),
      ).toEqual([1, 2, 3])
      expect(await run.store.listSessions({ limit: 100 })).toHaveLength(manifest.sessionsLeft)
      expect(remnants(file, manifest.sentinels)).toEqual([])
      await run.store.close()
      expect(remnants(file, manifest.sentinels)).toEqual([])
    })

    it('session-basics 验收 4: a VACUUM that fails is logged once, the open still succeeds and nothing tries it again', async () => {
      const profileDir = copy()
      const before = vacuums()
      driver.failVacuum = true
      const first = openSpied(profileDir)

      // The upgrade went through and the store is usable; the failure is one line, not an error.
      expect(vacuums() - before).toBe(1)
      expect(first.log.filter((line) => line.includes('VACUUM'))).toHaveLength(1)
      expect(first.log.join('\n')).toContain('database or disk is full')
      expect(await first.store.listSessions({ limit: 100 })).toHaveLength(manifest.sessionsLeft)
      await first.store.close()

      // Version 3 is on the file: the next open does not look for the vacuum again, failing or not.
      driver.failVacuum = false
      const second = openSpied(profileDir)
      await second.store.close()
      expect(vacuums() - before).toBe(1)
      expect(second.log.filter((line) => line.includes('VACUUM'))).toEqual([])
    })

    it('session-basics 验收 4: reopening it, or opening a new database, does not vacuum again', async () => {
      const profileDir = copy()
      const before = vacuums()
      const first = openSpied(profileDir)
      await first.store.close()
      expect(vacuums() - before).toBe(1)

      const second = openSpied(profileDir)
      await second.store.close()
      const fresh = openSpied()
      await fresh.store.close()
      expect(vacuums() - before).toBe(1)
    })
  })
})
