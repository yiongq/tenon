/**
 * What the session-basics segment 2 specs share (docs/features/session-basics: the sidebar's two
 * groups, the row menu and its shortcuts, the three operations): a profile seeded with the ten
 * sessions of `test/support/fixtures/session-list.db`, the main process's own counts of routes, the
 * rows and menus as the page draws them, and what `session.list` says is stored.
 *
 * The spec names the behaviour and few of the elements, so this file is also the one place that
 * reads it into test ids. The components are written after these specs, and any name below that they
 * land on differently is changed HERE (the specs only call the functions):
 *
 *   sidebar-group          one of the two groups; `data-group` is `pinned` or `recent`
 *   sidebar-group-toggle   the group's name, a button; `aria-expanded` says whether it is open
 *   session-row            a row of a group; `data-session-id`; carries `aria-current="page"` itself
 *     session-row-title    the one-line title (it ends in an ellipsis when it is too long)
 *     session-row-unread   the accent dot of an unread row
 *     session-row-menu     the 「…」 button that opens the row's menu
 *   sidebar-view-all       「查看全部」, last in the sidebar's list; it opens the all-sessions page (segment 3)
 *   sidebar-chats-empty    「还没有对话」 (the id it already has)
 *   sidebar-loading        「正在加载…」;  sidebar-list-error  「会话列表没读出来」;  sidebar-list-retry
 *   session-menu           the open row or top-bar menu; its items are `session-menu-<action>`, with
 *                          the action one of mark-unread, mark-read, pin, unpin, rename, archive,
 *                          unarchive, delete (the names `MenuAction` of support/session-basics-ui.ts uses)
 *   thread-title-menu      the top bar's ▾ (the id it already has); `app-title` the title (it has it too)
 *   app-title-input        the input the title turns into when it is renamed in place
 *   rename-dialog          the rename box;  rename-input;  rename-save;  rename-cancel
 *   delete-dialog          the delete confirmation (its title, text and buttons are read as text)
 *     delete-cancel        the left button: 「取消」, and 「关闭」 once the delete is under way
 *     delete-confirm       the right button: 「删除」, and 「正在删除…」 once pressed
 *
 * The all-sessions page (segment 3). It covers the message area, the sidebar stays beside it, and
 * the page's rows are not the sidebar's, so the two have test ids of their own:
 *
 *   sessions-page          the page;  sessions-page-title  its heading 「全部会话」
 *   sessions-back          the button at the heading's left (accessible name 「返回」): puts the page away
 *   sessions-tab           one of the two tabs; `data-tab` is `active` (「进行中」) or `archived`
 *                          (「已归档」), and `aria-selected` is true on the one that is open
 *   sessions-search-toggle the search icon;  sessions-search  the box (placeholder 「搜索标题…」), there
 *                          only once the icon was pressed;  sessions-search-clear  the × inside its row
 *   sessions-select-toggle 「选择」 (not drawn when the tab has no row);  sessions-new-chat  「新对话」
 *   sessions-row           a row; `data-session-id`; it can take the keyboard focus
 *     sessions-row-title   the one-line title, ending in an ellipsis when it is too long
 *     sessions-row-time    the time at the right;  sessions-row-unread  the dot before it
 *     sessions-row-menu    the 「…」 that takes the time's place when the pointer is on the row; the
 *                          menu it opens is the sidebar's `session-menu`, with `session-menu-select`
 *     sessions-row-check   the box at the row's left while select mode is on (for the eye: the row
 *                          itself is the checkbox for assistive technology and carries `aria-checked`)
 *   sessions-select-bar    what select mode puts where the tabs were
 *     sessions-select-count 「N 项已选」;  sessions-select-all  the header box;  sessions-select-exit  the ×
 *     sessions-batch-<action>  the icon buttons: pin, mark-unread, archive, unarchive, delete; each is
 *                          disabled while nothing is ticked
 *   sessions-empty         the centred sentence of a tab with no row;  sessions-no-match  「没有标题含
 *                          “…”的会话」;  sessions-loading, sessions-list-error, sessions-list-retry  the
 *                          end of the list while a page is being read or one failed
 * A box (the row's, the header's) says whether it is ticked with `aria-checked` (`true`, `false`, and
 * for the header `mixed`), or with `checked` and `indeterminate` when it is a native input: `checkState`
 * reads either.
 *
 * Everything on screen is read in zh-CN: the profile is seeded with that locale, and the sentences are
 * the spec's.
 */
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { ipcResultSchema, sessionList } from '@tenon-app/contracts'
import type { SessionListItem } from '@tenon-app/contracts'
import type { ElectronApplication, Locator, Page } from '@playwright/test'
import { FIXTURE, SESSION_LIST_DB } from '../../test/support/session-list-fixture.js'
import type { FixtureKey } from '../../test/support/session-list-fixture.js'
import type { ScriptedReply } from '../../test/support/fake-anthropic.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './launch.js'
import type { LaunchedApp } from './launch.js'
import { COUNT_ROUTES, routeCalls } from './navigation.js'
import { expect } from './test.js'
import { providerEnv } from './tools.js'

// -------------------------------------------------------------------------------------------------
// Profile and launch
// -------------------------------------------------------------------------------------------------

/** A profile root in zh-CN whose `sessions.db` is the fixture's ten sessions. */
export function freshProfile(tag: string): string {
  const userData = makeUserDataDir(tag)
  seedConfig(userData, { locale: 'zh-CN' })
  const dir = dirname(configPathIn(userData))
  mkdirSync(dir, { recursive: true })
  copyFileSync(SESSION_LIST_DB, join(dir, 'sessions.db'))
  return userData
}

export interface SessionLaunchOptions {
  /** The fake model endpoint's base URL; without it the app has no provider and a case sends nothing. */
  readonly baseURL?: string
  /** More environment for the app (a dedicated folder's `HOME`, a failing route). */
  readonly env?: Readonly<Record<string, string>>
}

/**
 * Launches the app on a profile root (`freshProfile`'s, or the same one again after a restart) with
 * main's route counter on, the window given the focus, and the sidebar's list read.
 */
export async function launchSessions(
  userData: string,
  options: SessionLaunchOptions = {},
): Promise<LaunchedApp> {
  const launched = await launchTenon({
    userData,
    env: {
      ...(options.baseURL === undefined ? {} : providerEnv(options.baseURL)),
      ...COUNT_ROUTES,
      ...options.env,
    },
  })
  await focusWindow(launched.app, launched.page)
  return launched
}

/** The window is the one with the focus, as a user's is: a mark is only taken as seen there. */
export async function focusWindow(app: ElectronApplication, page: Page): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win?.show()
    win?.focus()
  })
  await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true)
}

// -------------------------------------------------------------------------------------------------
// The sidebar
// -------------------------------------------------------------------------------------------------

/** The sidebar's two groups, read: the list has loaded once they are on screen. */
export async function listLoaded(page: Page): Promise<void> {
  await expect(page.getByTestId('sidebar-group').first()).toBeVisible()
}

export function groupOf(page: Page, name: 'pinned' | 'recent'): Locator {
  return page.locator(`[data-testid="sidebar-group"][data-group="${name}"]`)
}

/** The row of a fixture session, wherever it is in the sidebar. */
export function rowOf(page: Page, key: FixtureKey): Locator {
  return rowById(page, FIXTURE[key].id)
}

export function rowById(page: Page, sessionId: string): Locator {
  return page.locator(`[data-testid="session-row"][data-session-id="${sessionId}"]`)
}

/** What a fixture id is called in a failure message: its key, or the id when it is none of them. */
export function keyOfId(sessionId: string): string {
  const found = (Object.keys(FIXTURE) as FixtureKey[]).find((key) => FIXTURE[key].id === sessionId)
  return found ?? sessionId
}

/** The rows of a group, top to bottom, as fixture keys (an id outside the fixture stays an id). */
export async function groupKeys(page: Page, name: 'pinned' | 'recent'): Promise<string[]> {
  const ids = await groupOf(page, name)
    .getByTestId('session-row')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-session-id') ?? ''))
  return ids.map(keyOfId)
}

/** Every row of the sidebar, top to bottom, as fixture keys. */
export async function sidebarKeys(page: Page): Promise<string[]> {
  const ids = await page
    .getByTestId('session-row')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-session-id') ?? ''))
  return ids.map(keyOfId)
}

/** The row that carries `aria-current="page"`: the keys of all of them (there is at most one). */
export async function currentKeys(page: Page): Promise<string[]> {
  const ids = await page
    .locator('[data-testid="session-row"][aria-current="page"]')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-session-id') ?? ''))
  return ids.map(keyOfId)
}

/** The row is drawn: not removed, not `display: none`, `visibility: hidden` or fully transparent. */
export async function isShown(target: Locator): Promise<boolean> {
  if ((await target.count()) === 0) return false
  return await target.first().evaluate((element) => {
    for (let node: Element | null = element; node !== null; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        Number(style.opacity) === 0
      ) {
        return false
      }
    }
    const box = element.getBoundingClientRect()
    return box.width > 0 && box.height > 0
  })
}

/** What a row shows as its full name once the pointer is on it: a `title`, or a tooltip. */
export async function fullNameOnHover(page: Page, row: Locator): Promise<string | null> {
  await row.hover()
  const attribute = await row.evaluate(
    (element) =>
      element.getAttribute('title') ??
      element.querySelector('[title]')?.getAttribute('title') ??
      null,
  )
  if (attribute !== null && attribute !== '') return attribute
  const tooltip = page.getByRole('tooltip')
  return (await tooltip.count()) > 0 ? ((await tooltip.first().textContent()) ?? null) : null
}

/** Clicks a row and waits until the message area shows its session: the tail of its first message. */
export async function switchTo(page: Page, key: FixtureKey): Promise<void> {
  await rowOf(page, key).click()
  await expect(rowOf(page, key)).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('user-text').first()).toHaveText(FIXTURE[key].firstText)
}

// -------------------------------------------------------------------------------------------------
// Menus, dialogs and the title
// -------------------------------------------------------------------------------------------------

export type SessionAction =
  | 'mark-unread'
  | 'mark-read'
  | 'pin'
  | 'unpin'
  | 'rename'
  | 'archive'
  | 'unarchive'
  | 'delete'
  | 'select'

export function menuItem(page: Page, action: SessionAction): Locator {
  return page.getByTestId('session-menu').getByTestId(`session-menu-${action}`)
}

/** The actions the open menu lists, top to bottom. */
export async function menuActions(page: Page): Promise<string[]> {
  const ids = await page
    .getByTestId('session-menu')
    .locator('[data-testid^="session-menu-"]')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-testid') ?? ''))
  return ids.map((id) => id.replace(/^session-menu-/, ''))
}

/** Opens a row's menu through its 「…」, which the pointer on the row brings up. */
export async function openRowMenu(page: Page, key: FixtureKey): Promise<void> {
  // A menu that was just closed is still drawn while it fades out; `toBeVisible` below would be
  // satisfied by it, and a key pressed next would go to the button before the new menu has the focus.
  await expect(page.getByTestId('session-menu')).toHaveCount(0)
  const row = rowOf(page, key)
  await row.hover()
  await row.getByTestId('session-row-menu').click()
  await expect(page.getByTestId('session-menu')).toBeVisible()
}

export async function chooseFromRow(
  page: Page,
  key: FixtureKey,
  action: SessionAction,
): Promise<void> {
  await openRowMenu(page, key)
  await menuItem(page, action).click()
}

/** Opens the top bar's ▾ menu. */
export async function openTopBarMenu(page: Page): Promise<void> {
  await expect(page.getByTestId('session-menu')).toHaveCount(0)
  await page.getByTestId('thread-title-menu').click()
  await expect(page.getByTestId('session-menu')).toBeVisible()
}

export async function chooseFromTopBar(page: Page, action: SessionAction): Promise<void> {
  await openTopBarMenu(page)
  await menuItem(page, action).click()
}

/** The input is whole-selected, as a rename box opens: its text is selected from end to end. */
export async function isWhollySelected(input: Locator): Promise<boolean> {
  return await input.evaluate((element) => {
    const field = element as HTMLInputElement
    return (
      field.value.length > 0 &&
      field.selectionStart === 0 &&
      field.selectionEnd === field.value.length
    )
  })
}

/** No dialog of any kind is open (the menu is a menu, not a dialog). */
export async function expectNoDialog(page: Page): Promise<void> {
  await expect(page.locator('[role="dialog"], [role="alertdialog"]')).toHaveCount(0)
}

// -------------------------------------------------------------------------------------------------
// What is stored, read through the renderer's own bridge
// -------------------------------------------------------------------------------------------------

/** Every row `session.list` answers, all pages, in list order. */
export async function listedSessions(page: Page): Promise<SessionListItem[]> {
  const rows: SessionListItem[] = []
  let after: { activeAt: number; sessionId: string } | undefined
  for (;;) {
    const request = after === undefined ? { limit: 200 } : { limit: 200, after }
    // oxlint-disable-next-line no-await-in-loop -- each page names where the next one starts
    const raw = await page.evaluate((body) => window.tenon.invoke('session.list', body), request)
    const answer = ipcResultSchema(sessionList.response).parse(raw)
    if (!answer.ok) throw new Error(`session.list failed: ${answer.error.message}`)
    rows.push(...answer.data.items)
    if (answer.data.next === null) return rows
    after = answer.data.next
  }
}

/** One stored row, by fixture key; throws when the list has no such session. */
export async function listedRow(page: Page, key: FixtureKey): Promise<SessionListItem> {
  const found = (await listedSessions(page)).find((row) => row.sessionId === FIXTURE[key].id)
  if (found === undefined) throw new Error(`${key} is not in session.list`)
  return found
}

/** The ids `session.list` answers, in list order. */
export async function listedIds(page: Page): Promise<string[]> {
  return (await listedSessions(page)).map((row) => row.sessionId)
}

/** A session's stored messages as `session.messages` answers them: the whole tail, up to 1000 rows. */
export async function storedMessages(page: Page, sessionId: string): Promise<unknown> {
  const raw = (await page.evaluate((body) => window.tenon.invoke('session.messages', body), {
    sessionId,
    limit: 1000,
  })) as { ok: boolean; data?: unknown }
  if (!raw.ok) throw new Error('session.messages failed')
  return raw.data
}

// -------------------------------------------------------------------------------------------------
// Runs and the banner
// -------------------------------------------------------------------------------------------------

/** A reply that streams `before`, holds the stream open until `until` settles, then streams `after`. */
export function heldReply(before: string, until: Promise<void>, after: string): ScriptedReply {
  return {
    steps: [
      { type: 'text', text: before },
      { type: 'wait', until },
      { type: 'text', text: after },
    ],
    delayMs: 5,
  }
}

/**
 * Holds main's answer to `channel` until the returned release runs: the handler Electron keeps for
 * the route (`ipcMain.handle`'s table, internal to Electron) is wrapped to wait first. The same
 * technique as navigation.spec.ts's, which keeps its own copy.
 */
export async function holdRoute(
  app: ElectronApplication,
  channel: string,
): Promise<() => Promise<void>> {
  await app.evaluate(({ ipcMain }, name) => {
    const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as
      | Map<string, (...args: unknown[]) => unknown>
      | undefined
    const original = table?.get(name)
    if (table === undefined || original === undefined) throw new Error(`no handler for ${name}`)
    const store = globalThis as { releaseHeldRoute?: () => void; heldRouteArrived?: boolean }
    store.heldRouteArrived = false
    const gate = new Promise<void>((resolve) => {
      store.releaseHeldRoute = resolve
    })
    table.set(name, async (...args: unknown[]) => {
      // Said before the wait: the route's own call count only moves once the gate is open.
      store.heldRouteArrived = true
      await gate
      return original(...args)
    })
  }, channel)
  return async () => {
    await app.evaluate(() => (globalThis as { releaseHeldRoute?: () => void }).releaseHeldRoute?.())
  }
}

/** Whether a request has reached the route `holdRoute` is holding (and is waiting there). */
export async function heldRouteArrived(app: ElectronApplication): Promise<boolean> {
  return app.evaluate(
    () => (globalThis as { heldRouteArrived?: boolean }).heldRouteArrived === true,
  )
}

/**
 * Opens, through the banner's 「回去」, the waiting session whose first message is `firstText`. The
 * banner's rows name no session (they say only that one waits), so the first is taken, and when it
 * is the other waiting session the banner, which never lists the one on screen, now has just the
 * wanted one left.
 */
export async function openWaitingFromBanner(page: Page, key: 'WAIT' | 'ARCH'): Promise<void> {
  const other = key === 'WAIT' ? 'ARCH' : 'WAIT'
  const go = page.getByTestId('pending-banner-go')
  await expect(go.first()).toBeVisible()
  await go.first().click()
  const shown = page.getByTestId('user-text').first()
  await expect(shown).toHaveText(
    new RegExp(`^(${FIXTURE[key].firstText}|${FIXTURE[other].firstText})$`),
  )
  if ((await shown.textContent()) !== FIXTURE[key].firstText) {
    await go.first().click()
    await expect(shown).toHaveText(FIXTURE[key].firstText)
  }
}

/**
 * How many times main received `channel`, read once nothing more is arriving (two reads 300 ms apart
 * agree). Opening a session asks main to resume it only after the reads that open it have come back,
 * so the request of the switch just made arrives a moment after the highlight has moved: a count taken
 * as the baseline of the next switch would otherwise take that request for the next switch's own.
 */
export async function quietRouteCalls(app: ElectronApplication, channel: string): Promise<number> {
  let before = -1
  await expect
    .poll(
      async () => {
        const now = await routeCalls(app, channel)
        const quiet = now === before
        before = now
        return quiet
      },
      { intervals: [300], timeout: 15_000 },
    )
    .toBe(true)
  return before
}

// -------------------------------------------------------------------------------------------------
// The all-sessions page (segment 3)
// -------------------------------------------------------------------------------------------------

export type PageTabName = 'active' | 'archived'

export type BatchActionName = 'pin' | 'mark-unread' | 'archive' | 'unarchive' | 'delete'

/** The page over the message area. */
export function pageOf(page: Page): Locator {
  return page.getByTestId('sessions-page')
}

/**
 * Opens the page from the sidebar's 「查看全部」, and waits for its heading; does nothing when it is
 * open already (what a switch that was not made leaves behind is not told here).
 */
export async function openAllSessions(page: Page): Promise<void> {
  if ((await pageOf(page).count()) === 0) await page.getByTestId('sidebar-view-all').click()
  await expect(page.getByTestId('sessions-page-title')).toBeVisible()
}

/** The row of a fixture session on the page. */
export function pageRow(page: Page, key: FixtureKey): Locator {
  return page.locator(`[data-testid="sessions-row"][data-session-id="${FIXTURE[key].id}"]`)
}

/** The rows the page draws, top to bottom, as fixture keys. */
export async function pageKeys(page: Page): Promise<string[]> {
  const ids = await page
    .getByTestId('sessions-row')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-session-id') ?? ''))
  return ids.map(keyOfId)
}

export function pageTab(page: Page, tab: PageTabName): Locator {
  return page.locator(`[data-testid="sessions-tab"][data-tab="${tab}"]`)
}

/** Presses a tab and waits until it is the open one. */
export async function openTab(page: Page, tab: PageTabName): Promise<void> {
  await pageTab(page, tab).click()
  await expect(pageTab(page, tab)).toHaveAttribute('aria-selected', 'true')
}

/** Opens a row's menu on the page through its 「…」, which the pointer on the row brings up. */
export async function openPageRowMenu(page: Page, key: FixtureKey): Promise<void> {
  await expect(page.getByTestId('session-menu')).toHaveCount(0)
  const row = pageRow(page, key)
  await row.hover()
  await row.getByTestId('sessions-row-menu').click()
  await expect(page.getByTestId('session-menu')).toBeVisible()
}

export type CheckState = 'true' | 'false' | 'mixed'

/** How a box is ticked: `aria-checked`, else the native input's `checked` and `indeterminate`. */
export async function checkState(box: Locator): Promise<CheckState> {
  return await box.evaluate((element) => {
    const aria = element.getAttribute('aria-checked')
    if (aria === 'true' || aria === 'false' || aria === 'mixed') return aria
    const input = element as HTMLInputElement
    if (input.indeterminate) return 'mixed'
    return input.checked ? 'true' : 'false'
  })
}

/**
 * The rows that are ticked, top to bottom, as fixture keys. A row says so itself with `aria-checked`
 * while select mode is on (that is what a screen reader reads); the box drawn inside it is not looked at.
 */
export async function pickedKeys(page: Page): Promise<string[]> {
  const ticked = await page
    .getByTestId('sessions-row')
    .evaluateAll((rows) =>
      rows.flatMap((row) =>
        row.getAttribute('aria-checked') === 'true'
          ? [row.getAttribute('data-session-id') ?? '']
          : [],
      ),
    )
  return ticked.map(keyOfId)
}

export function batchButton(page: Page, action: BatchActionName): Locator {
  return page.getByTestId(`sessions-batch-${action}`)
}

/** The batch buttons of the select bar, left to right, and whether each can be pressed. */
export async function batchActions(page: Page): Promise<{ action: string; enabled: boolean }[]> {
  return await page.locator('[data-testid^="sessions-batch-"]').evaluateAll((buttons) =>
    buttons.map((button) => ({
      action: (button.getAttribute('data-testid') ?? '').replace(/^sessions-batch-/, ''),
      enabled:
        !(button as HTMLButtonElement).disabled && button.getAttribute('aria-disabled') !== 'true',
    })),
  )
}

/** How many times main received each route since launch (`COUNT_ROUTES` must be on). */
export async function allRouteCalls(app: ElectronApplication): Promise<Record<string, number>> {
  const table = await app.evaluate(
    () => (globalThis as { tenonRouteCalls?: Record<string, number> }).tenonRouteCalls ?? null,
  )
  if (table === null) throw new Error('the route counter is off: launch with COUNT_ROUTES')
  return { ...table }
}
