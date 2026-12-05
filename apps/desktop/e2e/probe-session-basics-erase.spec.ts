import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic, ScriptedReply } from '../test/support/fake-anthropic.js'
import { configPathIn, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { endCodes, newChatFromSidebar } from './helpers/navigation.js'
import {
  DESKTOP_ROOT,
  DRIVER_LIB,
  FIXTURES_DIR,
  bundleProbe,
  driverFacts,
  lastJsonLine,
  runInElectronAsNode,
  runWithNode,
  scratchDir,
} from './helpers/probe-bundle.js'
import { launchSessions, listedSessions, menuItem, rowById } from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'
import { makeFolderTree, recordPushes, send } from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * PROBE P2 (measurement branch only, never merged; docs/features/session-basics, 验收 4 and
 * evidence P2): does the SQLite that ELECTRON loads erase what a session delete takes out of
 * `sessions.db`, and does the text stay out of `-wal` and `-shm`? The vitest case
 * (test/session-basics-erase.test.ts) answers it under Node 22; this answers it under Electron.
 *
 * Which better-sqlite3 runs where (read from the tree, and printed by the cases below): 13.x is a
 * Node-API prebuild, `prebuilds/<platform>-<arch>.node`, which nothing builds at install time
 * (`gypfile: false`, `ignoredBuiltDependencies`, electron-builder's `npmRebuild: false`). The one
 * file is what vitest, the Playwright runner and Electron's main process load, so there is no
 * ABI-specific copy to be wrong. Each case prints the file's SHA-256 as the process under test sees it.
 *
 * Two routes, because they answer different halves:
 *
 *  1. `electron-as-node` (and `runner-node` beside it, for the comparison): the real
 *     `createSqliteTapeStore` of src/main bundled from source and run by the Electron binary as plain
 *     Node (`ELECTRON_RUN_AS_NODE=1`), so it is Electron's own Node, V8 and module loader, with the
 *     driver loaded the way main loads it. Its own connection is read back (`PRAGMA secure_delete`),
 *     and the cases the app cannot make are made: a pre-edit old revision, a retracted message, a
 *     changed title, a checkpoint a reader blocks, a database from before migration 3. A control arm
 *     (secure_delete off while writing) shows that the layouts do leave copies behind when nothing
 *     erases them. Deterministic, a few seconds.
 *  2. `real-app`: the packaged-as-built app under Playwright, the write path and the delete path
 *     being main's own (chat.send, session.rename, session.delete) with a fake model endpoint. What
 *     it cannot show is the connection's own PRAGMA (the store keeps it inside main), so it shows the
 *     effect: the sentinels are in the files before, and in none of the three after, with the app
 *     still running and again once it is closed. No product code writes a message edit or a
 *     retraction, so the app cannot produce those two; route 1 covers them.
 *
 * Each case prints one line `PROBE-P2 {json}` (also attached to the test) before it asserts.
 */
let fake: FakeAnthropic | undefined
let home: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  home?.dispose()
  home = undefined
})

interface Arm {
  readonly layouts: number
  readonly tokens: number
  readonly readbackBeforeDelete: readonly number[]
  readonly layoutsWithRemnantsStoreOpen: number
  readonly layoutsWithRemnantsStoreClosed: number
  readonly remnantsStoreOpen: number
  readonly remnantsInDb: number
  readonly remnantsInWal: number
  readonly remnantsInShm: number
  readonly largestWalAfterDelete: number
  readonly layoutsWhereOthersWereLost: number
}

interface EraseResult {
  readonly route: string
  readonly runtime: { readonly node: string; readonly electron: string | null }
  readonly driver: {
    readonly sqlite: string
    readonly secureDeleteOnAFreshStoreConnection: number
    readonly binding: { readonly sha256: string } | null
  }
  readonly control: Arm
  readonly shipped: Arm
  readonly blockedCheckpoint: {
    readonly walBytes: number
    readonly remnantsAfterNextDelete: number
    readonly remnantsAfterClose: number
  }
  readonly upgradeFromV2: {
    readonly sentinelsInTheOldFile: number
    readonly versionsAfterOpen: readonly number[]
    readonly sessionsLeft: number
    readonly sessionsExpected: number
    readonly remnantsStoreOpen: number
    readonly remnantsStoreClosed: number
  } | null
}

async function say(testName: string, line: Record<string, unknown>): Promise<void> {
  const text = JSON.stringify(line)
  console.log(`PROBE-P2 ${text}`)
  await test.info().attach(testName, { body: text, contentType: 'application/json' })
}

test('PROBE-P2 node routes: the real store erases a deleted session, under Electron as Node and under the runner', async () => {
  test.setTimeout(15 * 60_000)
  const work = scratchDir('p2')
  try {
    const script = join(work.dir, 'erase.mjs')
    await bundleProbe(join(DESKTOP_ROOT, 'e2e', 'helpers', 'probe-erase-run.mjs'), script, {
      spyOnConnections: true,
    })
    const args = JSON.stringify({ layouts: 40, fixtures: FIXTURES_DIR, driverLib: DRIVER_LIB })
    const runner = driverFacts()
    const outcomes: EraseResult[] = []
    const failures: string[] = []
    for (const route of ['electron-as-node', 'runner-node'] as const) {
      const done =
        route === 'electron-as-node'
          ? runInElectronAsNode(script, [args], 10 * 60_000)
          : runWithNode(script, [args], 10 * 60_000)
      if (done.status !== 0) {
        const failure = {
          route,
          status: done.status,
          signal: done.signal,
          stderr: done.stderr.slice(-2000),
          stdout: done.stdout.slice(-1000),
        }
        // oxlint-disable-next-line no-await-in-loop -- one route after another
        await say('p2-node-failure', { ...failure })
        failures.push(`${route}: exit ${String(done.status)} ${done.signal ?? ''}`)
        continue
      }
      const result = lastJsonLine(done.stdout) as unknown as EraseResult
      // oxlint-disable-next-line no-await-in-loop -- one route after another
      await say(`p2-${route}`, { ...result, route, runnerDriver: runner })
      outcomes.push(result)
    }
    expect(failures).toEqual([])

    for (const result of outcomes) {
      // The connection the store opened reads secure_delete back ON, in both Nodes.
      expect(result.driver.secureDeleteOnAFreshStoreConnection).toBe(1)
      expect(result.shipped.readbackBeforeDelete).toEqual([1])
      // The one driver file everywhere: what the process under test loaded is what the runner has.
      if (runner.bindingSha256 !== null && result.driver.binding !== null) {
        expect(result.driver.binding.sha256).toBe(runner.bindingSha256)
      }
      // The layouts can leave copies behind: with nothing erasing them they do (the control arm).
      expect(result.control.layoutsWithRemnantsStoreOpen).toBeGreaterThan(0)
      // And with the store as shipped they leave none: open, and closed; the -wal is truncated.
      expect(result.shipped.remnantsStoreOpen).toBe(0)
      expect(result.shipped.layoutsWithRemnantsStoreOpen).toBe(0)
      expect(result.shipped.layoutsWithRemnantsStoreClosed).toBe(0)
      expect(result.shipped.largestWalAfterDelete).toBe(0)
      expect(result.shipped.layoutsWhereOthersWereLost).toBe(0)
      // A reader that blocks the checkpoint delays it, and the next one finishes the job.
      expect(result.blockedCheckpoint.remnantsAfterNextDelete).toBe(0)
      expect(result.blockedCheckpoint.remnantsAfterClose).toBe(0)
      // A database from before migration 3 is vacuumed once, on open.
      expect(result.upgradeFromV2?.remnantsStoreOpen).toBe(0)
      expect(result.upgradeFromV2?.remnantsStoreClosed).toBe(0)
    }
  } finally {
    work.dispose()
  }
})

/** The three files of a database: how big each is, and which of `tokens` appear whole in each. */
function scan(
  dbFile: string,
  tokens: readonly string[],
): { found: Found; bytes: Record<'db' | 'wal' | 'shm', number | null> } {
  const found: Found = { db: [], wal: [], shm: [] }
  const bytes: Record<'db' | 'wal' | 'shm', number | null> = { db: null, wal: null, shm: null }
  for (const [name, path] of [
    ['db', dbFile],
    ['wal', `${dbFile}-wal`],
    ['shm', `${dbFile}-shm`],
  ] as const) {
    if (!existsSync(path)) continue
    bytes[name] = statSync(path).size
    const content = readFileSync(path)
    for (const token of tokens) if (content.includes(token)) found[name].push(token)
  }
  return { found, bytes }
}

type Found = Record<'db' | 'wal' | 'shm', string[]>

const total = (found: Found): number => found.db.length + found.wal.length + found.shm.length

/** Only the tokens of `wanted`, file by file. */
function only(found: Found, wanted: readonly string[]): Found {
  return {
    db: found.db.filter((token) => wanted.includes(token)),
    wal: found.wal.filter((token) => wanted.includes(token)),
    shm: found.shm.filter((token) => wanted.includes(token)),
  }
}

function textReply(text: string): ScriptedReply {
  return { steps: [{ type: 'text', text }], delayMs: 5 }
}

test('PROBE-P2 real app: a session deleted through the app leaves its text in none of sessions.db, -wal, -shm', async () => {
  test.setTimeout(5 * 60_000)
  const mark = randomBytes(5).toString('hex')
  const words = {
    ask1: `SENTINEL-APP-ask1-${mark}`,
    answer1: `SENTINEL-APP-answer1-${mark}`,
    ask2: `SENTINEL-APP-ask2-${mark}`,
    answer2: `SENTINEL-APP-answer2-${mark}`,
    titleOld: `SENTINEL-APP-titleOld-${mark}`,
    titleNew: `SENTINEL-APP-titleNew-${mark}`,
    bystanderAsk: `SENTINEL-APP-bystanderAsk-${mark}`,
    bystanderAnswer: `SENTINEL-APP-bystanderAnswer-${mark}`,
  }
  const mine = [
    words.ask1,
    words.answer1,
    words.ask2,
    words.answer2,
    words.titleOld,
    words.titleNew,
  ]
  const bystanders = [words.bystanderAsk, words.bystanderAnswer]
  fake = await startFakeAnthropic({
    replies: [textReply(words.answer1), textReply(words.answer2), textReply(words.bystanderAnswer)],
  })
  home = makeFolderTree('p2-home', {})
  const userData = makeUserDataDir('p2')
  seedConfig(userData, { locale: 'zh-CN' })
  const dbFile = join(dirname(configPathIn(userData)), 'sessions.db')
  const launched = await launchSessions(userData, {
    baseURL: fake.baseURL,
    env: { HOME: home.real },
  })
  const { app, page } = launched
  let closed = false
  const line: Record<string, unknown> = { route: 'real-app', mark }
  try {
    await recordPushes(app)
    const finished = async (n: number): Promise<void> => {
      await expect.poll(() => endCodes(app)).toEqual(Array.from({ length: n }, () => 'completed'))
    }

    // Writes, through main's own chat.send: two turns of one session, then a session beside it.
    await send(page, words.ask1)
    await finished(1)
    await send(page, words.ask2)
    await finished(2)
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await send(page, words.bystanderAsk)
    await finished(3)

    // The ids main stored, by the first message each starts with.
    await expect.poll(async () => (await listedSessions(page)).length, { timeout: 15_000 }).toBe(2)
    const listed = await listedSessions(page)
    const target = listed.find((row) => row.firstText?.includes(words.ask1) === true)
    const bystander = listed.find((row) => row.firstText?.includes(words.bystanderAsk) === true)
    expect(target).toBeDefined()
    expect(bystander).toBeDefined()
    const targetId = target!.sessionId

    // The driver, as main loads it: the version, the file, and a fresh connection's default.
    line['mainDriver'] = await app.evaluate(({ app: electronApp }, file) => {
      try {
        const { createRequire } = process.getBuiltinModule('node:module')
        const fs = process.getBuiltinModule('node:fs')
        const nodeCrypto = process.getBuiltinModule('node:crypto')
        const path = process.getBuiltinModule('node:path')
        const requireFrom = createRequire(path.join(electronApp.getAppPath(), 'package.json'))
        const Database = requireFrom('better-sqlite3')
        const lib = requireFrom.resolve('better-sqlite3')
        const binding = path.join(
          path.dirname(lib),
          '..',
          'prebuilds',
          `${process.platform}-${process.arch}.node`,
        )
        const db = new Database(file, { readonly: true })
        const facts = {
          electron: process.versions.electron,
          node: process.versions.node,
          modules: process.versions.modules,
          napi: process.versions.napi,
          sqlite: db.prepare('SELECT sqlite_version() AS v').get().v as string,
          secureDeleteOfAFreshConnection: db.pragma('secure_delete', { simple: true }) as number,
          bindingSha256: fs.existsSync(binding)
            ? nodeCrypto.createHash('sha256').update(fs.readFileSync(binding)).digest('hex')
            : null,
        }
        db.close()
        return facts
      } catch (error) {
        return { error: String(error) }
      }
    }, dbFile)
    line['runnerDriver'] = driverFacts()

    // A changed title: the first name is overwritten by the second.
    const rename = async (title: string): Promise<void> => {
      // A menu that was just closed is still drawn while it fades out.
      await expect(page.getByTestId('session-menu')).toHaveCount(0)
      const row = rowById(page, targetId)
      await row.hover()
      await row.getByTestId('session-row-menu').click()
      await menuItem(page, 'rename').click()
      await page.getByTestId('rename-input').fill(title)
      await page.getByTestId('rename-save').click()
      await expect(page.getByTestId('rename-dialog')).toBeHidden()
    }
    await expect(rowById(page, targetId)).toBeVisible()
    await rename(words.titleOld)
    await rename(words.titleNew)
    await expect
      .poll(
        async () => (await listedSessions(page)).find((row) => row.sessionId === targetId)?.title,
      )
      .toBe(words.titleNew)

    // Before the delete the scanner sees the text: it is in the files (the new title's, the old one's
    // and the messages', wherever each is: the database file, or a frame of the log not yet folded in).
    const before = scan(dbFile, [...mine, ...bystanders])
    line['before'] = {
      mineFound: only(before.found, mine),
      bystandersFound: only(before.found, bystanders),
      bytes: before.bytes,
    }

    // The delete, through the app: the row's menu, 「删除」, the box's 「删除」.
    const row = rowById(page, targetId)
    await row.hover()
    await row.getByTestId('session-row-menu').click()
    await menuItem(page, 'delete').click()
    await expect(page.getByTestId('delete-dialog')).toBeVisible()
    await page.getByTestId('delete-confirm').click()
    await expect
      .poll(async () => (await listedSessions(page)).some((item) => item.sessionId === targetId), {
        timeout: 20_000,
      })
      .toBe(false)
    await expect(rowById(page, targetId)).toHaveCount(0)

    // Right after the answer, with the app still running: none of the target's words in any file. The
    // scan is repeated for up to ten seconds only to say how long a leftover lasted, if one did.
    const started = Date.now()
    let after = scan(dbFile, [...mine, ...bystanders])
    let scans = 1
    while (total(only(after.found, mine)) > 0 && Date.now() - started < 10_000) {
      // oxlint-disable-next-line no-await-in-loop -- looking again a moment later is the point
      await page.waitForTimeout(100)
      after = scan(dbFile, [...mine, ...bystanders])
      scans += 1
    }
    const mineLeft = only(after.found, mine)
    const bystandersKept = only(after.found, bystanders)
    line['afterDeleteAppOpen'] = {
      mineLeft,
      bytes: after.bytes,
      scans,
      msUntilClean: Date.now() - started,
      bystandersKept,
    }
    expect(await listedSessions(page).then((rows) => rows.map((item) => item.sessionId))).toEqual([
      bystander!.sessionId,
    ])

    // And once the app is closed (the last connection folds the log in and removes it).
    await app.close()
    closed = true
    const gone = scan(dbFile, [...mine, ...bystanders])
    const goneMine = only(gone.found, mine)
    const goneBystanders = only(gone.found, bystanders)
    line['afterClose'] = { mineLeft: goneMine, bytes: gone.bytes, bystandersKept: goneBystanders }
    await say('p2-real-app', line)

    expect(total(mineLeft)).toBe(0)
    expect(total(bystandersKept)).toBeGreaterThan(0)
    expect(total(goneMine)).toBe(0)
    expect(goneBystanders.db.length).toBe(bystanders.length)
  } finally {
    if (!closed) {
      await say('p2-real-app-partial', line)
      await app.close()
    }
  }
})
