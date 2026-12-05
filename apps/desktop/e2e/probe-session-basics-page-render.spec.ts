import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Page } from '@playwright/test'
import { configPathIn, makeUserDataDir, seedConfig } from './helpers/launch.js'
import {
  DESKTOP_ROOT,
  bundleProbe,
  lastJsonLine,
  runWithNode,
  scratchDir,
} from './helpers/probe-bundle.js'
import { allRouteCalls, launchSessions } from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'

/**
 * PROBE C (measurement branch only, never merged; docs/features/session-basics, the all-sessions
 * page over many sessions): how long the page takes to show 5000 root sessions, and how long select
 * mode and the header box take over them. No budget here: the numbers are the product.
 *
 * The data. A `sessions.db` of 5000 roots is made on the spot by `helpers/probe-roots-run.mjs`
 * (bundled from source, run by the runner's Node in a child process): the kernel's own session
 * service over the desktop's real store, one scripted Run per turn, 1 to 3 turns a session, a title,
 * an unread mark or a pin on some. Nothing binary is committed. The driver is Node-API, so the Node
 * that writes the file and Electron's main that reads it load the same `.node` (see
 * probe-session-basics-erase.spec.ts for the file's hash). The database is copied into a fresh
 * profile for every round: a round marks nothing, but nothing is shared between them either.
 *
 * The measures, each from a click made inside the page (`HTMLElement.click()`, so that Playwright's own
 * round trip is not in the number) to the moment the DOM is as wanted (a MutationObserver) and to the
 * frame after the next two (`paintMs`), plus the page's long tasks over that stretch:
 *
 *   open       「查看全部」 pressed as soon as the sidebar shows its first rows: until the list is fully
 *              read (no 「正在加载…」) and every row is drawn. `listCallsAtClick` says how many pages of
 *              `session.list` main had answered by the click, and `listCallsAfter` how many in all.
 *   close      「返回」: until the page is gone.
 *   reopen     「查看全部」 again, the list read already: the cost of drawing the rows alone.
 *   selectOn   「选择」: until every row has its box.
 *   checkAll   the header box: until every row says `aria-checked="true"` and every box is ticked.
 *   uncheckAll the header box again: until none is.
 *
 * Three rounds, each a fresh launch. One line `PROBE-RENDER {json}` is printed (and attached) before
 * the sanity checks.
 */

const ROOTS = 5000
/** How long one measured step may take before the round is given up. */
const STEP_LIMIT_MS = 60_000

type Until = 'rows' | 'checks' | 'ticked' | 'unticked' | 'gone'

interface Step {
  /** The selector of what is pressed. */
  readonly click: string
  readonly until: Until
  /** For `checks`, `ticked` and `unticked`: how many rows there are. */
  readonly expected: number
  readonly limitMs: number
}

interface Measured {
  readonly timedOut: boolean
  readonly error: string | null
  readonly domMs: number | null
  readonly paintMs: number | null
  /** The rows drawn when the step ended (`sessions-row`). */
  readonly rows: number
  readonly longTasks: number
  readonly longestTaskMs: number
  readonly blockedMs: number
  readonly heapMB: number | null
}

/** Presses `step.click` inside the page and times it; self-contained, because it runs in the page. */
async function measure(page: Page, step: Step): Promise<Measured> {
  return await page.evaluate(
    ({ click, until, expected, limitMs }) =>
      new Promise<Measured>((resolve) => {
        // Self-contained on purpose: this function is sent to the page and runs there.
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- see above
        const all = (selector: string): Element[] => [...document.querySelectorAll(selector)]
        const ready = (): boolean => {
          const rows = all('[data-testid="sessions-row"]')
          if (until === 'gone') return all('[data-testid="sessions-page"]').length === 0
          if (until === 'rows') {
            return rows.length > 0 && all('[data-testid="sessions-loading"]').length === 0
          }
          const boxes = all('[data-testid="sessions-row-check"]') as HTMLInputElement[]
          if (until === 'checks') return boxes.length === expected
          const want = until === 'ticked'
          return (
            rows.length === expected &&
            boxes.length === expected &&
            rows.every((row) => row.getAttribute('aria-checked') === String(want)) &&
            boxes.every((box) => box.checked === want)
          )
        }
        const target = document.querySelector<HTMLElement>(click)
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the page
        const empty = (error: string): Measured => ({
          timedOut: false,
          error,
          domMs: null,
          paintMs: null,
          rows: 0,
          longTasks: 0,
          longestTaskMs: 0,
          blockedMs: 0,
          heapMB: null,
        })
        if (target === null) {
          resolve(empty(`nothing matches ${click}`))
          return
        }
        const durations: number[] = []
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) durations.push(entry.duration)
        })
        try {
          observer.observe({ type: 'longtask' })
        } catch {
          // no long-task entries in this build: the other numbers stand
        }
        let settled = false
        let domMs: number | null = null
        const t0 = performance.now()
        const mutations = new MutationObserver(() => check())
        const finish = (timedOut: boolean): void => {
          if (settled) return
          settled = true
          mutations.disconnect()
          for (const entry of observer.takeRecords()) durations.push(entry.duration)
          observer.disconnect()
          const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
          resolve({
            timedOut,
            error: null,
            domMs,
            paintMs: timedOut ? null : performance.now() - t0,
            rows: all('[data-testid="sessions-row"]').length,
            longTasks: durations.length,
            longestTaskMs: durations.length === 0 ? 0 : Math.max(...durations),
            blockedMs: durations.reduce((sum, duration) => sum + duration, 0),
            heapMB: memory === undefined ? null : Math.round(memory.usedJSHeapSize / 1048576),
          })
        }
        const check = (): void => {
          if (settled || domMs !== null || !ready()) return
          domMs = performance.now() - t0
          mutations.disconnect()
          // Two frames on: what the user has seen, not just what the DOM holds.
          requestAnimationFrame(() => requestAnimationFrame(() => finish(false)))
        }
        mutations.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['aria-checked'],
        })
        setTimeout(() => finish(true), limitMs)
        target.click()
        queueMicrotask(check)
      }),
    step,
  )
}

/** The step ran to its end: it was found, and it did not run out of time. */
function ok(m: Measured | null | undefined): boolean {
  return m !== undefined && m !== null && !m.timedOut && m.error === null
}

interface Round {
  readonly round: number
  readonly listCallsAtClick: number
  readonly listCallsAfter: number
  readonly open: Measured | null
  readonly close: Measured | null
  readonly reopen: Measured | null
  readonly selectOn: Measured | null
  readonly checkAll: Measured | null
  readonly uncheckAll: Measured | null
  readonly countTextAfterCheckAll: string | null
  readonly countTextAfterUncheckAll: string | null
}

function median(values: readonly number[]): { median: number; min: number; max: number } | null {
  if (values.length === 0) return null
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const value =
    sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
  return {
    median: Math.round(value),
    min: Math.round(sorted[0]!),
    max: Math.round(sorted.at(-1)!),
  }
}

test('PROBE-RENDER: the all-sessions page over 5000 root sessions', async () => {
  test.setTimeout(20 * 60_000)
  const work = scratchDir('render')
  const rounds: Round[] = []
  let generated: Record<string, unknown> = {}
  let versions: Record<string, unknown> = {}
  try {
    // 5000 roots, written through the real store (a minute at most on a CI runner).
    const script = join(work.dir, 'roots.mjs')
    await bundleProbe(join(DESKTOP_ROOT, 'e2e', 'helpers', 'probe-roots-run.mjs'), script)
    const data = join(work.dir, 'data')
    const made = runWithNode(script, [JSON.stringify({ out: data, roots: ROOTS })], 10 * 60_000)
    if (made.status !== 0) {
      throw new Error(`the generator exited ${String(made.status)}: ${made.stderr.slice(-2000)}`)
    }
    generated = lastJsonLine(made.stdout)
    const seed = join(data, 'sessions.db')

    for (let round = 1; round <= 3; round += 1) {
      const userData = makeUserDataDir(`render-${String(round)}`)
      seedConfig(userData, { locale: 'zh-CN' })
      const profile = dirname(configPathIn(userData))
      mkdirSync(profile, { recursive: true })
      copyFileSync(seed, join(profile, 'sessions.db'))
      // oxlint-disable-next-line no-await-in-loop -- one launch after another: one Electron at a time
      const { app, page } = await launchSessions(userData)
      const done: { -readonly [K in keyof Round]?: Round[K] } = { round }
      try {
        // The first page is read after main's start-up over 5000 sessions: more than the usual ten seconds.
        // oxlint-disable-next-line no-await-in-loop -- the steps are a sequence on one page
        await expect(page.getByTestId('sidebar-group').first()).toBeVisible({ timeout: 90_000 })
        if (round === 1) {
          // oxlint-disable-next-line no-await-in-loop -- once, in the first round
          versions = await app.evaluate(() => ({ ...process.versions }))
        }
        const listCalls = async (): Promise<number> =>
          (await allRouteCalls(app))['session.list'] ?? 0
        // oxlint-disable-next-line no-await-in-loop
        done.listCallsAtClick = await listCalls()
        const viewAll = '[data-testid="sidebar-view-all"]'
        const step = (click: string, until: Until, expected = 0): Step => ({
          click,
          until,
          expected,
          limitMs: STEP_LIMIT_MS,
        })
        // oxlint-disable-next-line no-await-in-loop
        done.open = await measure(page, step(viewAll, 'rows'))
        // oxlint-disable-next-line no-await-in-loop
        done.listCallsAfter = await listCalls()
        const rows = done.open.rows
        if (ok(done.open)) {
          // oxlint-disable-next-line no-await-in-loop
          done.close = await measure(page, step('[data-testid="sessions-back"]', 'gone'))
          // oxlint-disable-next-line no-await-in-loop
          done.reopen = await measure(page, step(viewAll, 'rows'))
        }
        if (ok(done.reopen)) {
          // oxlint-disable-next-line no-await-in-loop
          done.selectOn = await measure(
            page,
            step('[data-testid="sessions-select-toggle"]', 'checks', rows),
          )
        }
        if (ok(done.selectOn)) {
          // oxlint-disable-next-line no-await-in-loop
          done.checkAll = await measure(
            page,
            step('[data-testid="sessions-select-all"]', 'ticked', rows),
          )
          // oxlint-disable-next-line no-await-in-loop
          done.countTextAfterCheckAll = await page
            .getByTestId('sessions-select-count')
            .textContent()
        }
        if (ok(done.checkAll)) {
          // oxlint-disable-next-line no-await-in-loop
          done.uncheckAll = await measure(
            page,
            step('[data-testid="sessions-select-all"]', 'unticked', rows),
          )
          // oxlint-disable-next-line no-await-in-loop
          done.countTextAfterUncheckAll = await page
            .getByTestId('sessions-select-count')
            .textContent()
        }
      } finally {
        rounds.push({
          round,
          listCallsAtClick: done.listCallsAtClick ?? -1,
          listCallsAfter: done.listCallsAfter ?? -1,
          open: done.open ?? null,
          close: done.close ?? null,
          reopen: done.reopen ?? null,
          selectOn: done.selectOn ?? null,
          checkAll: done.checkAll ?? null,
          uncheckAll: done.uncheckAll ?? null,
          countTextAfterCheckAll: done.countTextAfterCheckAll ?? null,
          countTextAfterUncheckAll: done.countTextAfterUncheckAll ?? null,
        })
        // oxlint-disable-next-line no-await-in-loop
        await app.close()
        rmSync(userData, { recursive: true, force: true })
      }
      const last = rounds.at(-1)!
      const stopped = [
        last.open,
        last.close,
        last.reopen,
        last.selectOn,
        last.checkAll,
        last.uncheckAll,
      ].some((m) => m === null || m.timedOut || m.error !== null)
      if (stopped) break
    }
  } finally {
    const stat = (
      pick: (round: Round) => Measured | null,
      field: 'domMs' | 'paintMs' | 'longestTaskMs',
    ) =>
      median(
        rounds.flatMap((round) => {
          const measured = pick(round)
          const value = measured === null ? null : measured[field]
          return value === null ? [] : [value]
        }),
      )
    const summary = Object.fromEntries(
      (
        [
          ['open', (round: Round) => round.open],
          ['close', (round: Round) => round.close],
          ['reopen', (round: Round) => round.reopen],
          ['selectOn', (round: Round) => round.selectOn],
          ['checkAll', (round: Round) => round.checkAll],
          ['uncheckAll', (round: Round) => round.uncheckAll],
        ] as const
      ).map(([name, pick]) => [
        name,
        {
          domMs: stat(pick, 'domMs'),
          paintMs: stat(pick, 'paintMs'),
          longestTaskMs: stat(pick, 'longestTaskMs'),
        },
      ]),
    )
    const text = JSON.stringify({
      probe: 'render',
      roots: ROOTS,
      generated,
      platform: process.platform,
      arch: process.arch,
      versions,
      rounds,
      summary,
    })
    console.log(`PROBE-RENDER ${text}`)
    await test.info().attach('probe-render', { body: text, contentType: 'application/json' })
    work.dispose()
  }

  // Sanity only: the page did draw the roots, every step finished, and the header counted them all.
  expect(rounds.length).toBe(3)
  for (const round of rounds) {
    for (const step of [
      round.open,
      round.close,
      round.reopen,
      round.selectOn,
      round.checkAll,
      round.uncheckAll,
    ]) {
      expect(step).not.toBeNull()
      expect(step!.error).toBeNull()
      expect(step!.timedOut).toBe(false)
    }
    expect(round.open!.rows).toBe(ROOTS)
    expect(round.countTextAfterCheckAll).toContain(String(ROOTS))
    expect(round.countTextAfterUncheckAll).toContain('0')
  }
})
