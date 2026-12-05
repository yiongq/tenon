import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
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
 * page over many sessions): how the page's cost grows with the number of root sessions. No budget
 * here: the numbers are the product. A first version measured 5000 roots (three rounds); this one is
 * the curve below it: 100, 200, 500, 1000 and 2000 roots, one round each.
 *
 * The data. A `sessions.db` of N roots is made on the spot by `helpers/probe-roots-run.mjs` (bundled
 * from source, run by the runner's Node in a child process): the kernel's own session service over
 * the desktop's real store, one scripted Run per turn, 1 to 3 turns a session, a title, an unread mark
 * or a pin on some. Nothing binary is committed. It is copied into a fresh profile for each launch.
 *
 * Every size is two launches, each a fresh app on its own copy of the database.
 *
 * Launch 1, `whileReading`: 「查看全部」 is pressed as soon as the sidebar shows its first rows, so the
 * page opens while the background still reads the pages behind the first one (a page holds 200 roots;
 * `session.list` is asked `pagesExpected` times in all). The measures, each from a click made inside
 * the page (`HTMLElement.click()`, so that Playwright's own round trip is not in the number) to the
 * moment the DOM is as wanted (a MutationObserver) and to the frame after the next two (`paintMs`),
 * plus the page's long tasks over that stretch:
 *
 *   openWhileReading  「查看全部」 until the list is fully read (no 「正在加载…」) and every row is
 *                     drawn: reading and drawing mixed. `listCallsAtClick` says how many pages main had
 *                     been asked for at the click, `listCallsAfter` how many at the end.
 *   close             「返回」: until the page is gone.
 *   reopen            「查看全部」 again, the list read already: drawing the rows alone.
 *   selectOn          「选择」: until every row has its box.
 *   checkAll          the header box: until every row says `aria-checked="true"` and every box is ticked.
 *   uncheckAll        the header box again: until none is.
 *
 * Launch 2, `afterRead`: the app is left alone until `session.list` has been asked `pagesExpected`
 * times and nothing more arrives (two looks 300 ms apart agree), and the first press of 「查看全部」 is
 * made then:
 *
 *   openAfterRead     the same measure as `openWhileReading`, with the reading over: the cost of
 *                     drawing the rows the first time. `waitedForReadMs` is how long the wait took
 *                     (it includes the two looks and a last 300 ms); `readSettled` says it ended.
 *
 * One line `PROBE-RENDER {json}` per size, printed (and attached) as soon as the size is done. The
 * whole case is held to six minutes: no size is started after the fourth, and a step that does not
 * finish in 20 seconds ends its launch.
 */

/** The curve; 5000 was measured by the first version of this probe. */
const SIZES = [100, 200, 500, 1000, 2000] as const
/** Roots in a page of `session.list` (SESSION_BATCH_MAX). */
const PAGE = 200
/** How long one measured step may take before its launch is given up. */
const STEP_LIMIT_MS = 20_000
/** No size is started once the case has used this long. */
const START_NO_NEW_SIZE_AFTER_MS = 4 * 60_000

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

const VIEW_ALL = '[data-testid="sidebar-view-all"]'

function stepOf(click: string, until: Until, expected = 0): Step {
  return { click, until, expected, limitMs: STEP_LIMIT_MS }
}

interface WhileReading {
  readonly listCallsAtClick: number
  readonly listCallsAfter: number
  readonly openWhileReading: Measured | null
  readonly close: Measured | null
  readonly reopen: Measured | null
  readonly selectOn: Measured | null
  readonly checkAll: Measured | null
  readonly uncheckAll: Measured | null
  readonly countTextAfterCheckAll: string | null
  readonly countTextAfterUncheckAll: string | null
}

interface AfterRead {
  readonly readSettled: boolean
  readonly waitedForReadMs: number | null
  readonly listCallsAtClick: number
  readonly openAfterRead: Measured | null
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] }

async function listCalls(app: ElectronApplication): Promise<number> {
  return (await allRouteCalls(app))['session.list'] ?? 0
}

/** A fresh app over a copy of `seed`, once the sidebar shows its first rows. */
async function launchOver(
  seed: string,
  tag: string,
): Promise<{ app: ElectronApplication; page: Page; userData: string }> {
  const userData = makeUserDataDir(tag)
  seedConfig(userData, { locale: 'zh-CN' })
  const profile = dirname(configPathIn(userData))
  mkdirSync(profile, { recursive: true })
  copyFileSync(seed, join(profile, 'sessions.db'))
  try {
    const { app, page } = await launchSessions(userData)
    try {
      await expect(page.getByTestId('sidebar-group').first()).toBeVisible({ timeout: 30_000 })
    } catch (error) {
      await app.close()
      throw error
    }
    return { app, page, userData }
  } catch (error) {
    rmSync(userData, { recursive: true, force: true })
    throw error
  }
}

/** Launch 1: the six steps, the first of them pressed while the background still reads. */
async function runWhileReading(
  seed: string,
  tag: string,
): Promise<{ result: WhileReading; versions: Record<string, unknown> }> {
  const { app, page, userData } = await launchOver(seed, tag)
  const result: Mutable<WhileReading> = {
    listCallsAtClick: -1,
    listCallsAfter: -1,
    openWhileReading: null,
    close: null,
    reopen: null,
    selectOn: null,
    checkAll: null,
    uncheckAll: null,
    countTextAfterCheckAll: null,
    countTextAfterUncheckAll: null,
  }
  let versions: Record<string, unknown> = {}
  try {
    versions = await app.evaluate(() => ({ ...process.versions }))
    result.listCallsAtClick = await listCalls(app)
    result.openWhileReading = await measure(page, stepOf(VIEW_ALL, 'rows'))
    result.listCallsAfter = await listCalls(app)
    const rows = result.openWhileReading.rows
    if (ok(result.openWhileReading)) {
      result.close = await measure(page, stepOf('[data-testid="sessions-back"]', 'gone'))
      result.reopen = await measure(page, stepOf(VIEW_ALL, 'rows'))
    }
    if (ok(result.reopen)) {
      result.selectOn = await measure(
        page,
        stepOf('[data-testid="sessions-select-toggle"]', 'checks', rows),
      )
    }
    if (ok(result.selectOn)) {
      result.checkAll = await measure(
        page,
        stepOf('[data-testid="sessions-select-all"]', 'ticked', rows),
      )
      result.countTextAfterCheckAll = await page.getByTestId('sessions-select-count').textContent()
    }
    if (ok(result.checkAll)) {
      result.uncheckAll = await measure(
        page,
        stepOf('[data-testid="sessions-select-all"]', 'unticked', rows),
      )
      result.countTextAfterUncheckAll = await page
        .getByTestId('sessions-select-count')
        .textContent()
    }
  } finally {
    await app.close()
    rmSync(userData, { recursive: true, force: true })
  }
  return { result, versions }
}

/** Launch 2: wait until the background has read every page, then press 「查看全部」 for the first time. */
async function runAfterRead(seed: string, pagesExpected: number, tag: string): Promise<AfterRead> {
  const { app, page, userData } = await launchOver(seed, tag)
  const result: Mutable<AfterRead> = {
    readSettled: false,
    waitedForReadMs: null,
    listCallsAtClick: -1,
    openAfterRead: null,
  }
  try {
    const from = Date.now()
    let before = -1
    try {
      await expect
        .poll(
          async () => {
            const now = await listCalls(app)
            const quiet = now >= pagesExpected && now === before
            before = now
            return quiet
          },
          { intervals: [300], timeout: 30_000 },
        )
        .toBe(true)
      result.readSettled = true
    } catch {
      // the read did not settle in time: the press is made anyway, and says so
    }
    // The last answer has reached the window by now.
    await page.waitForTimeout(300)
    result.waitedForReadMs = Date.now() - from
    result.listCallsAtClick = await listCalls(app)
    result.openAfterRead = await measure(page, stepOf(VIEW_ALL, 'rows'))
  } finally {
    await app.close()
    rmSync(userData, { recursive: true, force: true })
  }
  return result
}

/** What a size got wrong, for the check at the end: nothing when every step ran and drew every root. */
function problemsOf(roots: number, reading: WhileReading, after: AfterRead): string[] {
  const problems: string[] = []
  const steps = {
    openWhileReading: reading.openWhileReading,
    close: reading.close,
    reopen: reading.reopen,
    selectOn: reading.selectOn,
    checkAll: reading.checkAll,
    uncheckAll: reading.uncheckAll,
    openAfterRead: after.openAfterRead,
  }
  for (const [name, measured] of Object.entries(steps)) {
    if (!ok(measured)) problems.push(`${String(roots)} ${name}: did not finish`)
  }
  if (reading.openWhileReading?.rows !== roots) {
    problems.push(
      `${String(roots)} openWhileReading: ${String(reading.openWhileReading?.rows)} rows`,
    )
  }
  if (after.openAfterRead?.rows !== roots) {
    problems.push(`${String(roots)} openAfterRead: ${String(after.openAfterRead?.rows)} rows`)
  }
  if (!(reading.countTextAfterCheckAll ?? '').includes(String(roots))) {
    problems.push(
      `${String(roots)} checkAll: the count reads ${String(reading.countTextAfterCheckAll)}`,
    )
  }
  return problems
}

test('PROBE-RENDER: the all-sessions page at 100 to 2000 root sessions', async () => {
  test.setTimeout(6 * 60_000)
  const began = Date.now()
  const work = scratchDir('render')
  const problems: string[] = []
  try {
    const script = join(work.dir, 'roots.mjs')
    await bundleProbe(join(DESKTOP_ROOT, 'e2e', 'helpers', 'probe-roots-run.mjs'), script)
    for (const roots of SIZES) {
      const pagesExpected = Math.ceil(roots / PAGE)
      const line: Record<string, unknown> = {
        probe: 'render',
        roots,
        pagesExpected,
        platform: process.platform,
        arch: process.arch,
      }
      if (Date.now() - began > START_NO_NEW_SIZE_AFTER_MS) {
        line['skipped'] = 'the case had used its time'
        problems.push(`${String(roots)}: skipped`)
      } else {
        const sizeBegan = Date.now()
        const data = join(work.dir, `data-${String(roots)}`)
        try {
          const made = runWithNode(script, [JSON.stringify({ out: data, roots })], 2 * 60_000)
          if (made.status !== 0) {
            throw new Error(
              `the generator exited ${String(made.status)}: ${made.stderr.slice(-1000)}`,
            )
          }
          line['generated'] = lastJsonLine(made.stdout)
          const seed = join(data, 'sessions.db')
          // oxlint-disable-next-line no-await-in-loop -- one Electron at a time
          const reading = await runWhileReading(seed, `render-${String(roots)}-a`)
          line['versions'] = {
            electron: reading.versions['electron'],
            chrome: reading.versions['chrome'],
            node: reading.versions['node'],
          }
          line['whileReading'] = reading.result
          // oxlint-disable-next-line no-await-in-loop -- one Electron at a time
          const after = await runAfterRead(seed, pagesExpected, `render-${String(roots)}-b`)
          line['afterRead'] = after
          problems.push(...problemsOf(roots, reading.result, after))
        } catch (error) {
          line['error'] = String(error)
          problems.push(`${String(roots)}: ${String(error)}`)
        } finally {
          rmSync(data, { recursive: true, force: true })
        }
        line['seconds'] = Number(((Date.now() - sizeBegan) / 1000).toFixed(1))
      }
      const text = JSON.stringify(line)
      console.log(`PROBE-RENDER ${text}`)
      // oxlint-disable-next-line no-await-in-loop -- printed as soon as the size is done
      await test.info().attach(`probe-render-${String(roots)}`, {
        body: text,
        contentType: 'application/json',
      })
    }
  } finally {
    work.dispose()
  }

  // Sanity only: every size ran every step, the page drew every root, and the header counted them all.
  expect(problems).toEqual([])
})
