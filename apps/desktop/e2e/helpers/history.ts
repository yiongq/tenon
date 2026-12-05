/**
 * What the session-basics segment 4 specs share (docs/features/session-basics: scrolling up in a long
 * conversation, 验收 27 and 28, and the two error views, 验收 29 and 30): a tap on `session.messages`
 * in the main process, the reads of the thread's viewport, the app log's `renderer.error` lines, and
 * a launch that does not wait for the interface the window-wide error replaces.
 *
 * The 450-message session is `FIXTURE.BIG` of `test/support/fixtures/session-list.db` (written by
 * `fixtures/make-session-list-db.mjs` since segment 2); what each of its messages says is
 * `test/support/session-basics-big.ts`. The spec names the behaviour and few of the elements, so this
 * file is also the one place that reads it into test ids. The components are written after these
 * specs, and any name below that they land on differently is changed HERE (the specs only call the
 * functions):
 *
 *   thread-viewport      the scroller of the transcript (it has it already); the messages are its
 *                        `user-message` and `assistant-message`, and their text `user-text` and
 *                        `assistant-text` (they have them already)
 *   earlier-loading      「正在加载更早的消息…」, in the transcript before its first message, while a
 *                        page above the first one is being read; not there at any other time
 *   earlier-failed       「更早的消息没读出来」, in the same place, once that read failed
 *   earlier-retry        「重试」, a button in or beside `earlier-failed`: reads the same page again
 *   error-message        the message area's error view (it replaces what the area drew): its
 *                        heading 「这个会话显示出错了」 and the two buttons below
 *   error-message-reload 「重新载入」, in `error-message`
 *   error-message-list   「回到列表」, in `error-message`
 *   error-window         the whole window's error view, 「界面出错了」 and the sentence 「重新载入会停
 *                        下正在跑的任务。」; it replaces everything the window drew, so `app-root`
 *                        may not be there (`launchWithoutRoot`)
 *   error-window-reload  「重新载入」, in `error-window`
 *
 * The seam (§渲染端 「测试接缝」): `TENON_E2E_RENDER_THROW` is `message` or `window` and travels in
 * `options.env` (`renderThrowEnv`); main adds `--tenon-render-throw=<value>` to the window's
 * `additionalArguments`, and the preload shows it as `window.tenon.e2eRenderThrow` (the value, or
 * null: `rendererThrowOf` reads it). Nothing here depends on what the thrown error says.
 *
 * The tap. `tapMessages` wraps the handler Electron keeps for `session.messages` (`ipcMain`'s
 * `_invokeHandlers`, internal to Electron: the same technique as `holdRoute` of helpers/sessions.ts).
 * It records every request, and for a request that carries `beforeOrderSeq` (a read upward, which is
 * the only kind that does) it can hold the answer back (`holdEarlier`) or answer `ok: false` the way
 * `TENON_E2E_FAIL_ROUTES` does (`failEarlier`); a read of the tail goes through untouched, which
 * `TENON_E2E_FAIL_ROUTES` cannot do (it fails every call of its route, the one that opens the session
 * included).
 *
 * Everything on screen is read in zh-CN: the profile is seeded with that locale.
 */
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { _electron as electron } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { appEnvironment } from './app-env.js'
import { appLogRecords } from './app-log.js'
import type { AppLogRecord } from './app-log.js'
import { exitConfirmsIn, stubExitConfirm } from './exit.js'
import type { LaunchOptions, LaunchedApp } from './launch.js'
import { storedMessages } from './sessions.js'
import { expect } from './test.js'

// -------------------------------------------------------------------------------------------------
// The render-throw seam
// -------------------------------------------------------------------------------------------------

export const RENDER_THROW_ENV = 'TENON_E2E_RENDER_THROW'

/** The environment that makes the interface throw: `message` for the message area, `window` for the window. */
export function renderThrowEnv(kind: 'message' | 'window'): Record<string, string> {
  return { [RENDER_THROW_ENV]: kind }
}

/** What the preload says the window was launched to throw: `window.tenon.e2eRenderThrow`. */
export async function rendererThrowOf(page: Page): Promise<unknown> {
  return await page.evaluate(
    () => (window as unknown as { tenon?: { e2eRenderThrow?: unknown } }).tenon?.e2eRenderThrow,
  )
}

/**
 * `launchTenon` without its wait for `app-root`: when the whole window is made to throw, the interface
 * that carries it is replaced and may never be there. The same environment, profile and exit-confirm
 * stub; the window keeps the size it opens with.
 */
export async function launchWithoutRoot(options: LaunchOptions): Promise<LaunchedApp> {
  const app = await electron.launch({
    args: ['./out/main/index.js', `--user-data-dir=${options.userData}`],
    cwd: process.cwd(),
    env: appEnvironment(process.env, options),
  })
  const page = await app.firstWindow()
  const record = join(options.userData, `e2e-exit-confirms-${randomUUID()}.jsonl`)
  await stubExitConfirm(app, 'stop', record)
  return { app, page, exitConfirms: () => exitConfirmsIn(record) }
}

/** How many times the page's main frame has navigated (a reload is one) since this call. */
export function countNavigations(page: Page): () => number {
  let count = 0
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) count += 1
  })
  return () => count
}

// -------------------------------------------------------------------------------------------------
// The tap on session.messages
// -------------------------------------------------------------------------------------------------

/** A `session.messages` request as main received it. */
export interface MessagesRequest {
  readonly sessionId: string
  readonly limit: number
  readonly afterOrderSeq?: number
  readonly beforeOrderSeq?: number
}

/** Where the tap keeps its state in the main process. */
interface MessagesTap {
  requests: unknown[]
  gate: Promise<void> | null
  release: (() => void) | null
  held: number
  failNext: number
}

interface TapGlobal {
  tenonMessagesTap?: MessagesTap
}

/** Wraps the route's handler; call it once, right after the launch. */
export async function tapMessages(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as
      | Map<string, (...args: unknown[]) => unknown>
      | undefined
    const original = table?.get('session.messages')
    if (table === undefined || original === undefined) {
      throw new Error('no handler for session.messages')
    }
    const tap: MessagesTap = { requests: [], gate: null, release: null, held: 0, failNext: 0 }
    ;(globalThis as TapGlobal).tenonMessagesTap = tap
    table.set('session.messages', async (...args: unknown[]) => {
      // The handler's arguments are the event, then the request.
      const body = args[1] as { beforeOrderSeq?: number } | undefined
      tap.requests.push(body)
      if (body?.beforeOrderSeq !== undefined) {
        if (tap.failNext > 0) {
          tap.failNext -= 1
          const message = 'session.messages: failed by the e2e tap'
          return { ok: false, error: { code: 'handler-failed', message } }
        }
        if (tap.gate !== null) {
          tap.held += 1
          await tap.gate
        }
      }
      return original(...args)
    })
  })
}

/** Every request main received since `tapMessages`, in order. */
export async function messageRequests(app: ElectronApplication): Promise<MessagesRequest[]> {
  return (await app.evaluate(
    () => (globalThis as TapGlobal).tenonMessagesTap?.requests ?? null,
  )) as MessagesRequest[]
}

/** The requests of a read upward on one session (those with `beforeOrderSeq`), in order. */
export async function earlierRequests(
  app: ElectronApplication,
  sessionId: string,
): Promise<MessagesRequest[]> {
  return (await messageRequests(app)).filter(
    (request) => request.sessionId === sessionId && request.beforeOrderSeq !== undefined,
  )
}

/** From now on the answer to a read upward waits until the returned release runs. */
export async function holdEarlier(app: ElectronApplication): Promise<() => Promise<void>> {
  await app.evaluate(() => {
    const tap = (globalThis as TapGlobal).tenonMessagesTap
    if (tap === undefined) throw new Error('the messages tap is off: call tapMessages')
    tap.held = 0
    tap.gate = new Promise<void>((resolve) => {
      tap.release = () => {
        tap.gate = null
        resolve()
      }
    })
  })
  return async () => {
    await app.evaluate(() => (globalThis as TapGlobal).tenonMessagesTap?.release?.())
  }
}

/** Whether a read upward has reached the tap and is waiting there (`holdEarlier`). */
export async function earlierHeld(app: ElectronApplication): Promise<boolean> {
  return await app.evaluate(() => ((globalThis as TapGlobal).tenonMessagesTap?.held ?? 0) > 0)
}

/** The next `times` reads upward are answered `ok: false` (by the tap, as `TENON_E2E_FAIL_ROUTES` does). */
export async function failEarlier(app: ElectronApplication, times: number): Promise<void> {
  await app.evaluate((_electron, count) => {
    const tap = (globalThis as TapGlobal).tenonMessagesTap
    if (tap === undefined) throw new Error('the messages tap is off: call tapMessages')
    tap.failNext = count
  }, times)
}

/** The stored rows of a session as `session.messages` answers them (one read, up to 1000 rows). */
export async function storedRows(
  page: Page,
  sessionId: string,
): Promise<Array<{ readonly orderSeq: number }>> {
  const rows = await storedMessages(page, sessionId)
  if (!Array.isArray(rows)) throw new Error('session.messages did not answer rows')
  return rows as Array<{ readonly orderSeq: number }>
}

// -------------------------------------------------------------------------------------------------
// The thread, read as the user sees it
// -------------------------------------------------------------------------------------------------

/** What each message of the transcript says, top to bottom. */
export async function shownTexts(page: Page): Promise<string[]> {
  return await page
    .locator('[data-testid="user-message"], [data-testid="assistant-message"]')
    .evaluateAll((messages) =>
      messages.map((message) =>
        Array.from(
          message.querySelectorAll('[data-testid="user-text"], [data-testid="assistant-text"]'),
          (part) => (part.textContent ?? '').trim(),
        ).join(''),
      ),
    )
}

/** How many messages the transcript draws. */
export async function messageCount(page: Page): Promise<number> {
  return await page
    .locator('[data-testid="user-message"], [data-testid="assistant-message"]')
    .count()
}

/** The viewport is at the bottom and has stayed there for two looks: a session just opened is read. */
export async function settleAtBottom(page: Page): Promise<void> {
  let last = Number.MAX_SAFE_INTEGER
  await expect
    .poll(
      async () => {
        const gap = await page.evaluate(() => {
          const viewport = document.querySelector<HTMLElement>('[data-testid="thread-viewport"]')
          if (viewport === null) return Number.MAX_SAFE_INTEGER
          return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight
        })
        const settled = gap <= 2 && last <= 2
        last = gap
        return settled
      },
      { intervals: [300], timeout: 15_000 },
    )
    .toBe(true)
}

/** A message in the viewport: what it says, and how far its top is below the viewport's top. */
export interface Anchor {
  readonly text: string
  readonly offset: number
}

type Probe =
  | { readonly kind: 'topmost'; readonly scroll: 'near-top' | 'top' | 'none' }
  | { readonly kind: 'find'; readonly text: string }
  | {
      readonly kind: 'drift'
      readonly text: string
      readonly offset: number
      readonly frames: number
    }

interface Probed {
  readonly anchor: Anchor | null
  readonly drift: number
}

/**
 * One look into the viewport, in the page. `topmost` scrolls first (`near-top`: a third of a screen
 * from the top, which is inside the one screen the spec asks for; `top`: to 0) and, in the same
 * breath, takes the first message whose bottom is below the viewport's top: the one the spec pins.
 * Nothing is awaited between the scroll and the measure, so no read has come back in between.
 * `find` looks a message up by its text; `drift` follows one for `frames` animation frames and says
 * how far from `offset` it was at the worst (a message that is not there counts as far).
 */
async function probe(page: Page, request: Probe): Promise<Probed> {
  return await page.evaluate(async (wanted) => {
    const viewport = document.querySelector<HTMLElement>('[data-testid="thread-viewport"]')
    if (viewport === null) throw new Error('the thread has no viewport')
    const measure = (text: string | null): Anchor | null => {
      const top = viewport.getBoundingClientRect().top
      const messages = Array.from(
        viewport.querySelectorAll<HTMLElement>(
          '[data-testid="user-message"], [data-testid="assistant-message"]',
        ),
      )
      for (const message of messages) {
        const rect = message.getBoundingClientRect()
        const said = Array.from(
          message.querySelectorAll('[data-testid="user-text"], [data-testid="assistant-text"]'),
          (part) => (part.textContent ?? '').trim(),
        ).join('')
        if (text === null ? rect.bottom > top + 1 : said === text) {
          return { text: said, offset: rect.top - top }
        }
      }
      return null
    }
    if (wanted.kind === 'topmost') {
      if (wanted.scroll !== 'none') {
        viewport.scrollTop = wanted.scroll === 'top' ? 0 : Math.floor(viewport.clientHeight / 3)
      }
      return { anchor: measure(null), drift: 0 }
    }
    if (wanted.kind === 'find') return { anchor: measure(wanted.text), drift: 0 }
    let drift = 0
    for (let frame = 0; frame < wanted.frames; frame += 1) {
      // oxlint-disable-next-line no-await-in-loop -- one frame after another is what is looked at
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      const found = measure(wanted.text)
      drift = Math.max(drift, found === null ? 1e9 : Math.abs(found.offset - wanted.offset))
    }
    return { anchor: null, drift }
  }, request)
}

/**
 * Scrolls the transcript up (`near-top` or `top`, see `probe`) and says which message was then the
 * top one in the viewport and where: what the read that follows has to leave where it is.
 */
export async function scrollUp(page: Page, to: 'near-top' | 'top'): Promise<Anchor> {
  const { anchor } = await probe(page, { kind: 'topmost', scroll: to })
  if (anchor === null) throw new Error('the viewport shows no message')
  return anchor
}

/**
 * The message `before` named is where it was in the viewport, to 2 px (spec 验收 27), and stays there
 * for the next ten frames. Waits for it: the read has to come back first.
 */
export async function expectPinned(page: Page, before: Anchor, what: string): Promise<void> {
  await expect
    .poll(
      async () => {
        const { anchor } = await probe(page, { kind: 'find', text: before.text })
        return anchor === null ? 1e9 : Math.abs(anchor.offset - before.offset)
      },
      { message: `${what}: 「${before.text}」 left its place in the viewport`, timeout: 10_000 },
    )
    .toBeLessThanOrEqual(2)
  const { drift } = await probe(page, {
    kind: 'drift',
    text: before.text,
    offset: before.offset,
    frames: 10,
  })
  expect(drift, `${what}: the viewport moved after it settled`).toBeLessThanOrEqual(2)
}

/** The element is in the viewport's transcript before its first message (in the page's order). */
export async function noteIsAtTop(page: Page, testId: string): Promise<boolean> {
  return await page.evaluate((id) => {
    const viewport = document.querySelector('[data-testid="thread-viewport"]')
    const note = document.querySelector(`[data-testid="${id}"]`)
    const first = document.querySelector(
      '[data-testid="user-message"], [data-testid="assistant-message"]',
    )
    if (viewport === null || note === null || first === null) return false
    return (
      viewport.contains(note) &&
      (note.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    )
  }, testId)
}

// -------------------------------------------------------------------------------------------------
// The app log's renderer.error lines
// -------------------------------------------------------------------------------------------------

/** What a flush throws; every record whose message has it is the test's own and is not counted. */
const FLUSH_MARKER = 'E2E_RENDERER_ERROR_FLUSH'

/**
 * The `renderer.error` lines of the app log, the flushes' own left out. A run of one error is one
 * line and, when it was more than once, a second line with the count that is written only once a
 * different error arrives (docs/features/error-logs, `AppLog`): a reader that stops at the first line
 * cannot tell one report from three. `flushRendererErrors` is what ends the run.
 */
export function rendererErrorLines(userData: string): AppLogRecord[] {
  return appLogRecords(userData).filter(
    (record) =>
      record.event === 'renderer.error' && !String(record['message'] ?? '').includes(FLUSH_MARKER),
  )
}

let flushes = 0

/** Makes the page report an error of its own, so the run before it is written out, and waits for it. */
export async function flushRendererErrors(page: Page, userData: string): Promise<void> {
  flushes += 1
  const marker = `${FLUSH_MARKER}_${String(flushes)}`
  await page.evaluate((text) => {
    setTimeout(() => {
      throw new Error(text)
    }, 0)
  }, marker)
  await expect
    .poll(
      () =>
        appLogRecords(userData).some(
          (record) =>
            record.event === 'renderer.error' && String(record['message'] ?? '').includes(marker),
        ),
      { timeout: 15_000 },
    )
    .toBe(true)
}
