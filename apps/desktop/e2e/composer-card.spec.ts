import { expectReadable, tokenColor, expectActions } from './helpers/approval-look.js'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { connected, stdioConfig } from './helpers/connectors.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { PAST_CLICK_GUARD_MS } from './helpers/navigation.js'
import { tabIntoCardFromComposer } from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
import { expectSingleLineUnclipped } from './helpers/text-fit.js'
import {
  bashCall,
  callsReply,
  makeFolderTree,
  providerEnv,
  readCall,
  redeliver,
  send,
  startTask,
  textReply,
  waitingApproval,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * Fake Anthropic streams scripted tool calls. For rejudgement, approval.respond returns stale and
 * approval.current supplies a new request with the same command and a sandbox warning. The second
 * answer is recorded and applied without running either command. Narrow-window URL approval
 * is likewise recorded without executing WebFetch.
 *
 * stream-progress §审批卡的位置与排队 in the real shell: the card waits right above the composer, at
 * most half the window high with its buttons in view, over the approval mode's strips; a message sent
 * or a stop while it waits closes it and the calls behind it as not run.
 */

let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined
test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

/** Where the card is and whether its buttons and the end of its content can be reached. */
async function cardFits(page: Page): Promise<void> {
  const box = page.getByTestId('composer-card')
  await expect(box.getByTestId('approval-card')).toBeVisible()
  const fit = await box.evaluate((element) => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- serialised into the page
    const hit = (button: Element | null) => {
      if (button === null) return false
      const rect = button.getBoundingClientRect()
      const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return at !== null && button.contains(at)
    }
    const card = element.querySelector('[data-testid="approval-card"]') as HTMLElement
    const row = card.lastElementChild as HTMLElement
    const content = row.previousElementSibling as HTMLElement
    const input = document.querySelector('[data-testid="composer-input"]') as HTMLElement
    const composer = document.querySelector('[data-testid="composer"]') as HTMLElement
    const frame = composer.getBoundingClientRect()
    const next = element.nextElementSibling?.getBoundingClientRect()
    const style = getComputedStyle(card)
    // As the card first shows, scrolled to its top, the content runs past the box and the buttons
    // still answer: the row holds at the box's foot whatever the card's height.
    element.scrollTop = 0
    const overflows = element.scrollHeight > element.clientHeight + 1
    const allowAtTop = hit(card.querySelector('[data-testid="approval-allow"]'))
    const denyAtTop = hit(card.querySelector('[data-testid="approval-deny"]'))
    // Scrolled to its end, the content's last block is above the button row, inside the box.
    element.scrollTop = element.scrollHeight
    const outer = element.getBoundingClientRect()
    return {
      overflows,
      allowAtTop,
      denyAtTop,
      allow: hit(card.querySelector('[data-testid="approval-allow"]')),
      deny: hit(card.querySelector('[data-testid="approval-deny"]')),
      height: outer.height,
      window: window.innerHeight,
      contentEnd: content.getBoundingClientRect().bottom,
      rowTop: row.getBoundingClientRect().top,
      boxBottom: outer.bottom,
      inset: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
      radii: [getComputedStyle(element).borderRadius, style.borderRadius],
      width: outer.width,
      composerWidth: frame.width,
      gap: (next?.top ?? frame.top) - outer.bottom,
      composerTop: input.getBoundingClientRect().top,
      // No label of its own above the card: it is the first thing in its slot.
      first: element.previousElementSibling === null,
    }
  })
  expect(fit.overflows).toBe(true)
  expect(fit.allowAtTop).toBe(true)
  expect(fit.denyAtTop).toBe(true)
  expect(fit.allow).toBe(true)
  expect(fit.deny).toBe(true)
  expect(fit.height).toBeLessThanOrEqual(fit.window / 2 + 1)
  expect(fit.width).toBe(fit.composerWidth)
  expect(fit.width).toBeLessThanOrEqual(768)
  expect(fit.gap).toBe(8)
  expect(fit.radii).toEqual(['14px', '14px'])
  expect(fit.inset).toEqual(['12px', '12px', '12px', '16px'])
  expect(fit.contentEnd).toBeLessThanOrEqual(fit.rowTop + 1)
  expect(fit.boxBottom).toBeLessThanOrEqual(fit.composerTop)
  expect(fit.first).toBe(true)
}

test('approval-card-look 验收 1、7 · stream-progress 验收 12、27: at 800×520 a 2000-character command and a connector call with 2000 characters of arguments each wait above the composer with their buttons reachable', async () => {
  const command = `rm -f ${'x'.repeat(1994)}`
  fake = await startFakeAnthropic({
    replies: [
      textReply('One. '.repeat(400)),
      callsReply(bashCall('toolu_long', command)),
      callsReply({
        type: 'tool_use',
        id: 'toolu_mcp',
        name: 'notes__echo',
        input: {
          sender: 'fake',
          a: 1,
          b: 2,
          c: 3,
          d: 4,
          e: 5,
          recipient: 'only@example.test',
          trace: 'y'.repeat(2000),
          last: 'end-of-input',
        },
      }),
    ],
  })
  const server = fake
  tree = makeFolderTree('composer-card-fit', { 'ws/a.txt': 'alpha\n' })
  const userData = makeUserDataDir('composer-card-fit')
  seedConfig(userData, { locale: 'en', mcpServers: [stdioConfig()] })
  const { app, page } = await launchTenon({
    userData,
    env: providerEnv(server.baseURL),
    contentSize: { width: 800, height: 520 },
  })
  try {
    await startTask(app, page, join(tree.real, 'ws'))
    await connected(page)
    // A thread taller than the window, so scrolling it to the top moves everything but the card.
    await send(page, 'say a lot')
    await expect(page.getByTestId('assistant-text').last()).toContainText('One.')
    await send(page, 'delete it')
    await cardFits(page)
    const shell = page.getByTestId('composer-card')
    const saved = await shell.evaluate((el) => el.scrollTop)
    expect(saved).toBeGreaterThan(0)
    await redeliver(app, (await waitingApproval(page)).card)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    expect(await shell.evaluate((el) => el.scrollTop)).toBe(saved)
    await page.getByTestId('thread-viewport').evaluate((viewport) => {
      viewport.scrollTop = 0
    })
    await expect(page.getByTestId('composer-card').getByTestId('approval-card')).toBeInViewport()
    // The group the call is in says it waits; the card is not in it.
    await expect(page.getByTestId('step-group').last()).toHaveAttribute('data-state', 'waiting')
    await expect(page.getByTestId('thread-viewport').getByTestId('approval-card')).toHaveCount(0)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await page.getByTestId('approval-deny').click()
    await expect(page.getByTestId('approval-card')).toHaveCount(0)

    await send(page, 'echo it')
    await expect(page.getByTestId('approval-server')).toHaveText('Notes fixture')
    const card = page.getByTestId('approval-card')
    const preview = card.getByTestId('approval-change-text')
    await expect(card.getByTestId('approval-object')).toHaveText('notes')
    await expect(card.getByTestId('approval-object-secondary')).toHaveText('echo')
    await expect(card.getByTestId('approval-change-toggle')).toHaveCount(0)
    await expect(card.getByTestId('clamp-toggle')).toHaveCount(0)
    await expect(preview).toContainText('"recipient": "only@example.test"')
    await expect(preview).toContainText('"last": "end-of-input"')
    const previewSize = await preview.evaluate((el) => ({
      height: el.clientHeight,
      scroll: el.scrollHeight,
      max: getComputedStyle(el).maxHeight,
    }))
    expect(previewSize.height).toBeGreaterThan(240)
    expect(previewSize.height).toBe(previewSize.scroll)
    expect(previewSize.max).toBe('none')
    await expect(preview).toHaveCSS('mask-image', 'none')
    await expectReadable(preview, 'only@example.test')
    await expectReadable(preview, 'end-of-input')
    await cardFits(page)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await page.getByTestId('approval-deny').click()
    await expect(page.getByTestId('approval-card')).toHaveCount(0)
  } finally {
    await app.close()
  }
})

async function expectNarrowActions(card: Locator, allowText: string, irreversible: boolean) {
  const usable = await card.evaluate((el) => {
    const style = getComputedStyle(el)
    return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  })
  expect(usable).toBeGreaterThan(0)
  expect(usable).toBeLessThan(448)
  const deny = card.getByTestId('approval-deny')
  const allow = card.getByTestId('approval-allow')
  await expect(allow).toHaveText(allowText + (irreversible ? '' : '⏎'))
  await expectSingleLineUnclipped(deny)
  await expectSingleLineUnclipped(allow)
  await expect(deny.locator('kbd')).toHaveText(irreversible ? ['⏎', 'Esc'] : ['Esc'])
  await expect(allow.locator('kbd')).toHaveCount(irreversible ? 0 : 1)
  if (!irreversible) await expect(allow.locator('kbd')).toHaveText('⏎')
  const buttons = [...(await deny.locator('kbd').all()), ...(await allow.locator('kbd').all())]
  for (const key of buttons) {
    // oxlint-disable-next-line no-await-in-loop -- each actual keycap must be shown
    await expect(key).toBeInViewport({ ratio: 1 })
    // oxlint-disable-next-line no-await-in-loop -- zoomed layout may round by one fractional unit
    const keyBox = (await key.boundingBox())!
    expect(Math.abs(keyBox.height - 18)).toBeLessThanOrEqual(0.02)
  }
  const denyBox = (await deny.boundingBox())!
  const allowBox = (await allow.boundingBox())!
  const cardBox = (await card.boundingBox())!
  expect(Math.abs(denyBox.height - 28)).toBeLessThanOrEqual(0.02)
  expect(Math.abs(allowBox.height - 28)).toBeLessThanOrEqual(0.02)
  expect(denyBox.x).toBeGreaterThanOrEqual(cardBox.x)
  expect(denyBox.x + denyBox.width).toBeLessThan(allowBox.x)
  expect(allowBox.x + allowBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width)
  expect(denyBox.y).toBeCloseTo(allowBox.y, 0)
}

for (const locale of ['zh-CN', 'en'] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`approval-card-look 验收 9、14: 卡内可用宽度低于 448px 时键帽可见、期限完整 (${locale} ${colorScheme})`, async () => {
      const zh = locale === 'zh-CN'
      const host = 'full-label-'.repeat(4) + 'host.example.test'
      const url = `https://${host}/${'long-part/'.repeat(32)}?test=full#tail`
      const path = 'outside/' + 'directory/'.repeat(22) + 'leaf.txt'
      tree = makeFolderTree('approval-narrow', { 'ws/a.txt': 'alpha\n', [path]: 'long path' })
      const full = join(tree.real, path)
      const fetchCall = {
        type: 'tool_use',
        id: 'toolu_fetch',
        name: 'WebFetch',
        input: { url },
      } as const
      fake = await startFakeAnthropic({
        replies: [
          callsReply(fetchCall),
          callsReply(bashCall('toolu_irreversible', 'rm a.txt')),
          callsReply(readCall('long_path', full)),
          callsReply({
            type: 'tool_use',
            id: 'many_args',
            name: 'notes__echo',
            input: { trace: 'x'.repeat(2000), last: 'tail-value' },
          }),
          callsReply({ ...fetchCall, id: 'confirm_fetch' }),
        ],
      })
      const userData = makeUserDataDir('approval-narrow')
      seedConfig(userData, { locale, mcpServers: [stdioConfig()] })
      const { app, page } = await launchTenon({
        userData,
        env: providerEnv(fake.baseURL),
        contentSize: { width: 800, height: 520 },
      })
      try {
        await startTask(app, page, join(tree.real, 'ws'))
        await connected(page)
        await page.emulateMedia({ colorScheme })
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([800, 520])
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(1.1),
        )
        await page.waitForFunction(() => innerWidth < 800)
        await expect(page.getByTestId('sidebar-collapse')).toBeVisible()
        const card = page.getByTestId('approval-card')
        await send(page, 'ask to fetch, then check the card')
        await expect(card.getByTestId('approval-object')).toHaveText(url)
        await expect(card.getByTestId('approval-reason')).toHaveText(
          zh ? `网址会发给 ${host}。` : `The address is sent to ${host}.`,
        )
        expect((await waitingApproval(page)).allowScope).toBe('session')
        await expectNarrowActions(
          card,
          zh ? '允许（本会话里这个域名）' : 'Allow (This domain, this session)',
          false,
        )
        const allow = card.getByTestId('approval-allow')
        const deny = card.getByTestId('approval-deny')
        const field = card.getByTestId('approval-object').locator('..')
        const shell = page.getByTestId('composer-card')
        await expectReadable(card.getByTestId('approval-object'), '#tail')
        await expectActions(card)
        const geometry = await Promise.all(
          [allow, deny, field].map((part) =>
            part.evaluate((el) => getComputedStyle(el).borderRadius),
          ),
        )
        expect.soft(geometry).toEqual(['8px', '8px', '8px'])
        const shadow = await shell.evaluate((el) => getComputedStyle(el).boxShadow)
        expect
          .soft(shadow)
          .toContain(colorScheme === 'light' ? 'rgba(21, 25, 26, 0.04)' : 'rgba(0, 0, 0, 0.28)')
        // Release outside the button so measuring the pressed color never approves the request.
        await allow.hover()
        await page.mouse.down()
        try {
          const pressed = await tokenColor(allow, '--t-fill-accent-pressed')
          await expect.soft(allow).toHaveCSS('background-color', pressed, { timeout: 1500 })
        } finally {
          await page.mouse.move(1, 1)
          await page.mouse.up()
        }
        await tabIntoCardFromComposer(page, card)
        await expect(card.getByTestId('approval-allow')).toBeFocused()
        await expect(card.getByTestId('approval-allow')).toHaveCSS('outline-style', 'solid')
        await page.waitForTimeout(PAST_CLICK_GUARD_MS)
        await page.keyboard.press('Escape')
        await expect(card).toHaveCount(0)

        await send(page, 'ask to delete, then check the card')
        await expect(card.getByTestId('approval-object')).toHaveText('rm a.txt')
        expect((await waitingApproval(page)).allowScope).toBe('once')
        await expectNarrowActions(card, zh ? '允许（只这一次）' : 'Allow (Just this once)', true)
        await tabIntoCardFromComposer(page, card)
        await expect(card.getByTestId('approval-deny')).toBeFocused()
        await expect(card.getByTestId('approval-deny')).toHaveCSS('outline-style', 'solid')
        await page.waitForTimeout(PAST_CLICK_GUARD_MS)
        await page.keyboard.press(colorScheme === 'light' ? 'Enter' : 'Escape')
        await expect(card).toHaveCount(0)
        await send(page, 'read the long path')
        const object = card.getByTestId('approval-object')
        await expect(object).toHaveText(full)
        await expectReadable(object, 'leaf.txt')
        await page.waitForTimeout(PAST_CLICK_GUARD_MS)
        await deny.click()
        await expect(card).toHaveCount(0)
        await send(page, 'long arguments')
        const preview = card.getByTestId('approval-change-text')
        await expect(preview).toContainText('tail-value')
        await expectReadable(preview, 'tail-value')
        await expect(preview).toHaveCSS('mask-image', 'none')
        await expectNarrowActions(card, zh ? '允许（只这一次）' : 'Allow (Just this once)', false)
        await page.waitForTimeout(PAST_CLICK_GUARD_MS)
        await deny.click()
        await expect(card).toHaveCount(0)
        await send(page, 'check the return key for this domain')
        await expect(object).toHaveText(url)
        const pending = await waitingApproval(page)
        await tabIntoCardFromComposer(page, card)
        await expect(allow).toBeFocused()
        // Record the answer at main without granting network access or sending a request.
        await app.evaluate(({ ipcMain }) => {
          const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
            string,
            (...args: unknown[]) => unknown
          >
          const state = globalThis as { fetchAnswer?: unknown }
          table.set('approval.respond', (_event, body) => {
            state.fetchAnswer = body
            return { ok: true, data: { status: 'applied' } }
          })
        })
        await page.waitForTimeout(PAST_CLICK_GUARD_MS)
        await page.keyboard.press('Enter')
        await expect
          .poll(() => app.evaluate(() => (globalThis as { fetchAnswer?: unknown }).fetchAnswer))
          .toMatchObject({ requestId: pending.card.requestId, decision: 'allow' })
        expect(fake.requests).toHaveLength(5)
      } finally {
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(1),
        )
        await app.close()
      }
    })
  }
}

test('approval-card-look 验收 11: 复现重判归顶、警告可见与重新防误点', async () => {
  const command = `printf '%s' '${'x'.repeat(2000)}'`
  fake = await startFakeAnthropic({ replies: [callsReply(bashCall('toolu_rejudge', command))] })
  tree = makeFolderTree('composer-card-rejudge', { 'ws/a.txt': 'alpha\n' })
  const userData = makeUserDataDir('composer-card-rejudge')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({
    userData,
    env: providerEnv(fake.baseURL),
    contentSize: { width: 800, height: 520 },
  })
  try {
    await startTask(app, page, join(tree.real, 'ws'))
    await send(page, 'print a long string')
    const pending = await waitingApproval(page)
    const card = page.getByTestId('approval-card')
    const box = page.getByTestId('composer-card')
    const allow = card.getByTestId('approval-allow')
    const warning = card.getByTestId('approval-unavailable')
    const requestId = pending.card.requestId
    const rejudgedId = `${requestId}-rejudged`
    const oldAnswer = { requestId, decision: 'allow' }
    const newAnswer = { requestId: rejudgedId, decision: 'allow' }
    await expect(card).toHaveAttribute('data-request-id', requestId)
    await expect(warning).toHaveCount(0)
    const bottom = await box.evaluate((element) => {
      element.scrollTop = element.scrollHeight
      return element.scrollTop
    })
    expect(bottom).toBeGreaterThan(0)

    await app.evaluate(
      ({ ipcMain }, { originalPending, replacementId }) => {
        const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
          string,
          (...args: unknown[]) => unknown
        >
        const original = table.get('approval.current')
        if (original === undefined || !table.has('approval.respond'))
          throw new Error('no approval routes')
        const state = globalThis as {
          rejudgeReplies?: Array<{ requestId: string; decision: string }>
        }
        const replies: NonNullable<typeof state.rejudgeReplies> = []
        state.rejudgeReplies = replies
        const rejudged = {
          ...originalPending,
          allowScope: 'session',
          card: {
            ...originalPending.card,
            requestId: replacementId,
            reversibility: 'unknown',
            facts: { ...originalPending.card.facts, sandbox: 'unavailable' },
          },
        }
        table.set('approval.current', (...args) => {
          if (replies.length === 0) return original(...args)
          return { ok: true, data: replies.length === 1 ? rejudged : null }
        })
        table.set('approval.respond', (_event, body) => {
          const answer = body as (typeof replies)[number]
          replies.push({ requestId: answer.requestId, decision: answer.decision })
          return {
            ok: true,
            data: { status: answer.requestId === replacementId ? 'applied' : 'stale' },
          }
        })
      },
      { originalPending: pending, replacementId: rejudgedId },
    )
    const answers = () =>
      app.evaluate(() => (globalThis as { rejudgeReplies?: unknown[] }).rejudgeReplies)
    const clockStart = new Date()
    await page.clock.install({ time: clockStart })
    await page.clock.pauseAt(new Date(clockStart.getTime() + 60_000))
    await allow.evaluate((button) => (button as HTMLButtonElement).click())
    await expect(card).toHaveAttribute('data-request-id', rejudgedId)
    expect(await answers()).toEqual([oldAnswer])

    // Inspect geometry before interacting with the card: locator clicks can scroll it themselves.
    expect(await box.evaluate((element) => element.scrollTop)).toBe(0)
    await expect(warning).toHaveText(
      'Sandbox unavailable; this command will run with your permissions',
    )
    const warningBox = (await warning.boundingBox())!
    const cardBox = (await box.boundingBox())!
    const allowBox = (await allow.boundingBox())!
    expect(warningBox.y).toBeGreaterThanOrEqual(cardBox.y)
    expect(warningBox.y + warningBox.height).toBeLessThanOrEqual(allowBox.y)

    await page.clock.fastForward(399)
    await allow.evaluate((button) => (button as HTMLButtonElement).click())
    // Wait for a round trip on the same bridge before checking what reached main.
    await page.evaluate(
      (sessionId) => window.tenon.invoke('approval.current', { sessionId }),
      pending.card.sessionId,
    )
    expect(await answers()).toEqual([oldAnswer])
    await page.clock.fastForward(1)
    await allow.evaluate((button) => (button as HTMLButtonElement).click())
    await expect.poll(answers).toEqual([oldAnswer, newAnswer])
    await expect(card).toHaveCount(0)
  } finally {
    await app.close()
  }
})

for (const how of ['message', 'stop'] as const) {
  test(`stream-progress 验收 ${how === 'message' ? '29' : '30'}: a ${how} while the card waits closes it, and the waiting call and the one queued behind it did not run`, async () => {
    tree = makeFolderTree(`composer-card-${how}`, {
      'ws/y.txt': 'yankee\n',
      'outside/x.txt': 'x-ray\n',
    })
    const outside = join(tree.real, 'outside', 'x.txt')
    const later = join(tree.real, 'ws', 'y.txt')
    fake = await startFakeAnthropic({
      replies: [
        callsReply(readCall('toolu_x', outside), readCall('toolu_y', later)),
        textReply('Something else.'),
      ],
    })
    const server = fake
    const userData = makeUserDataDir(`composer-card-${how}`)
    seedConfig(userData, { locale: 'en' })
    const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
    try {
      await startTask(app, page, join(tree.real, 'ws'))
      await send(page, 'read x then y')
      const card = page.getByTestId('approval-card')
      await expect(card).toHaveCount(1)
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      if (how === 'message') await send(page, 'never mind, do something else')
      else await page.getByTestId('composer-stop').click()
      await expect(card).toHaveCount(0)
      const group = page.getByTestId('step-group').first()
      await expect(group).toHaveAttribute('data-state', 'done')
      await expect(group.getByTestId('step-group-summary')).toHaveText(
        `Not run: Read ${outside}, 1 more step not run`,
      )
      await expect(page.getByTestId('failure-card')).toHaveCount(0)
      if (how === 'message')
        await expect(page.getByTestId('assistant-text').last()).toHaveText('Something else.')
      else expect(server.requests).toHaveLength(1)
    } finally {
      await app.close()
    }
  })
}
