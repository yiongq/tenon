// Fake Anthropic issues recorded tool calls. For the four risk combinations approval.current
// returns the pending command with independently varied inspection and reversibility facts.
import { expectActions, tokenColor } from './helpers/approval-look.js'
import { rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Locator } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { COUNT_ROUTES, routeCalls } from './helpers/navigation.js'
import {
  answeredLine,
  openStepGroups,
  openToolRow,
  rowOf,
  tabIntoCardFromBefore,
  tabIntoCardFromComposer,
} from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
import {
  callsReply,
  bashCall,
  makeFolderTree,
  providerEnv,
  pushesOf,
  readCall,
  recordPushes,
  redeliver,
  send,
  startTask,
  textReply,
  waitingApproval,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * The minimal approval card in the real shell (spec 02 §最小审批卡; plan step 20: 旧 214, 旧 97,
 * 旧 21 e2e): a task-profile Read outside the workspace stops on a card above the composer for the step group that
 * holds it (stream-progress §步骤组「等你处理」), the answer leaves its line in that call's details
 * (opened by a click), and the line is redrawn from the Tape after a restart. Also the
 * queued rows and the click guard (F6), Esc and the default focus (H3), and an allow the
 * re-judgement tightens into a block (F3).
 */
let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

/** Clicks on a card that just appeared are ignored this long (ApprovalCard.tsx's APPROVAL_CLICK_GUARD_MS, 400). */
const PAST_CLICK_GUARD_MS = 600
/** Long enough for `approval.respond`'s response to follow the call's closure to the window. */
const RESPONSE_LANDED_MS = 500

async function expectNoPrefixGap(line: Locator, prefix: string, action: string) {
  const measured = await line.getByText(prefix.trimEnd(), { exact: true }).evaluate((el) => ({
    copy: el.textContent,
    following: el.nextElementSibling?.textContent,
    gap:
      (el.nextElementSibling?.getBoundingClientRect().left ?? 0) - el.getBoundingClientRect().right,
  }))
  expect(measured.copy).toBe(prefix)
  expect(measured.following).toMatch(action)
  expect(Math.abs(measured.gap)).toBeLessThan(1)
}

const COPY = {
  'zh-CN': {
    read: (path: string) => `读取 ${path}`,
    readDone: (path: string) => `读取了 ${path}`,
    reason: '它不在这个任务的文件夹里。',
    allow: '允许（只这一次）⏎',
    undo: '只读，不会改动任何东西。',
    once: '只这一次',
    allowed: '已允许（只这一次）',
    hint: '发送会取消上面待批的操作。',
    needsYou: '需要你处理',
    notRun: (path: string) => `没执行：读取 ${path}`,
  },
  en: {
    read: (path: string) => `Read ${path}`,
    readDone: (path: string) => `Read ${path}`,
    reason: "It is outside this task's folders.",
    allow: 'Allow (Just this once)⏎',
    undo: 'Read only: nothing changes.',
    once: 'Just this once',
    allowed: 'Allowed (Just this once)',
    hint: 'Sending cancels the operation waiting above.',
    needsYou: 'Needs you',
    notRun: (path: string) => `Not run: Read ${path}`,
  },
} as const

for (const locale of ['zh-CN', 'en'] as const) {
  test(`approval-card-look 验收 9、12 · presentation-r1 验收 1: a Read outside the workspace asks under its own row, collapses once allowed, and is redrawn after a restart (旧 214, ${locale})`, async () => {
    const copy = COPY[locale]
    const folders = makeFolderTree('outside-read', {
      'ws/a.txt': 'alpha\n',
      'outside/secret.txt': 'secret-line\n',
    })
    tree = folders
    // Both paths as the model writes them: through the link. What the card shows is the real one.
    const inside = join(folders.link, 'ws', 'a.txt')
    const outside = join(folders.link, 'outside', 'secret.txt')
    const realOutside = join(folders.real, 'outside', 'secret.txt')
    fake = await startFakeAnthropic({
      replies: [
        callsReply(readCall('toolu_inside', inside), readCall('toolu_outside', outside)),
        textReply('Both ', 'read.'),
      ],
    })
    const server = fake
    const userData = makeUserDataDir('outside-read')
    seedConfig(userData, { locale })

    const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
    let anchor: string
    try {
      const { page } = first
      await startTask(first.app, page, join(folders.link, 'ws'))
      await send(page, 'read both files')

      const card = page.getByTestId('approval-card')
      await expect(card).toHaveCount(1)
      const pending = await waitingApproval(page)
      anchor = pending.anchorCallKey
      // A call of the main session: its own row is the anchor.
      expect(pending.callKey).toBe(anchor)
      expect(pending.allowScope).toBe('once')

      // The group holding the call waits: its one line says so; the card is above the composer,
      // not in the group (stream-progress §审批卡的位置与排队).
      const group = page.getByTestId('step-group')
      await expect(group).toHaveCount(1)
      await expect(group).toHaveAttribute('data-state', 'waiting')
      await expect(group.getByTestId('step-group-line')).toHaveText(copy.needsYou)
      await expectActions(card)
      const waiting = group.getByTestId('step-group-needs-you')
      await expect(waiting).toHaveCSS('font-size', '13px')
      await expect(waiting).toHaveCSS('line-height', '20px')
      await expect(group.getByTestId('step-group-dot')).toHaveCSS('animation-name', 'none')
      await expect(group.getByTestId('approval-card')).toHaveCount(0)
      await expect(page.getByTestId('composer-card').getByTestId('approval-card')).toHaveCount(1)
      // Opened: both reads are rows, the one whose callKey is the anchor — the outside read, not
      // the one before it — is the waiting one; no row holds the card.
      await openStepGroups(page)
      const rows = page.getByTestId('tool-row')
      await expect(rows).toHaveCount(2)
      const anchored = rowOf(page, anchor)
      await expect(rows.nth(1)).toHaveAttribute('data-call-key', anchor)
      await expect(anchored).toHaveAttribute('data-status', 'waiting')
      await expect(anchored.getByTestId('tool-row-line')).toHaveText(copy.read(outside))
      await expect(rows.getByTestId('approval-card')).toHaveCount(0)
      // The workspace root sits under a link, and so does the path the model gave: the read inside
      // it ran without asking, and the card names the file by its real path.
      await expect(rows.first().getByTestId('tool-row-line')).toHaveText(copy.readDone(inside))
      await expect(card.getByTestId('approval-object')).toHaveText(realOutside)
      await expect(card.getByTestId('approval-reason')).toHaveText(copy.reason)
      await expect(card.getByTestId('approval-undo')).toHaveText(copy.undo)
      await expect(card.getByTestId('approval-allow')).toHaveText(copy.allow)
      await expect(card.getByTestId('approval-scope')).toHaveCount(0)
      await expect(card.getByTestId('reversibility-scale')).toHaveCount(0)
      // Nothing of the outside file went out yet: one request so far.
      expect(server.requests).toHaveLength(1)

      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-allow').click()
      // One line in the call's details: the result and the scope, then the path.
      const answered = await answeredLine(anchored)
      await expect(answered).toHaveAttribute('data-outcome', 'allowed')
      await expect(answered).toHaveText(`${copy.allowed} · ${realOutside}`)
      await expect(page.getByTestId('approval-card')).toHaveCount(0)
      // The resumed Run read the file and sent it on.
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Both read.')
      expect(server.requests).toHaveLength(2)
      expect(JSON.stringify(server.requests[1]?.body)).toContain('secret-line')
    } finally {
      await first.app.close()
    }

    const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
    try {
      const { page } = second
      // Restored from the Tape: a finished group, closed; opened, the same row by its callKey
      // with the same answered line in its details.
      await expect(page.getByTestId('step-group')).toHaveAttribute('data-state', 'done')
      await openStepGroups(page)
      const anchored = rowOf(page, anchor)
      const answered = await answeredLine(anchored)
      await expect(answered).toHaveAttribute('data-outcome', 'allowed')
      await expect(answered).toHaveText(`${copy.allowed} · ${realOutside}`)
      await expect(page.getByTestId('approval-card')).toHaveCount(0)
      await expect(page.getByTestId('approval-answered')).toHaveCount(1)
      // The read inside the workspace never asked, so its details hold no answer.
      await expect(await answeredLine(page.getByTestId('tool-row').first())).toHaveCount(0)
    } finally {
      await second.app.close()
    }
  })
}

test('approval-card-look 验收 11 · one card per requestId: a redelivery neither doubles it nor re-arms it, and after the answer brings nothing back (旧 97)', async () => {
  test.setTimeout(90_000)
  const folders = makeFolderTree('redeliver', { 'ws/a.txt': 'alpha\n', 'outside/b.txt': 'beta\n' })
  tree = folders
  const outside = join(folders.real, 'outside', 'b.txt')
  fake = await startFakeAnthropic({
    replies: [callsReply(readCall('toolu_b', outside)), textReply('Done ', 'reading.')],
  })
  const server = fake
  const userData = makeUserDataDir('redeliver')
  seedConfig(userData, { locale: 'en' })

  const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  let requestId: string
  try {
    const { app, page } = first
    await startTask(app, page, join(folders.real, 'ws'))
    await recordPushes(app)
    await send(page, 'read b')
    await expect(page.getByTestId('approval-card')).toHaveCount(1)
    const pending = await waitingApproval(page)
    requestId = pending.card.requestId
    await expect(page.getByTestId('approval-card')).toHaveAttribute('data-request-id', requestId)
    // The kernel delivered it once when the pause committed, and the renderer pulled it on `paused`.
    const delivered = await pushesOf<{ requestId: string }>(app, 'confirm.request')
    expect(delivered.map((card) => card.requestId)).toEqual([requestId])
  } finally {
    await first.app.close()
  }

  // A restart delivers it again (startup recovery step 3, before the window can hear it) and the
  // restored session pulls it: still one card, the same requestId.
  const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { app, page } = second
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await expect(card).toHaveAttribute('data-request-id', requestId)
    const pending = await waitingApproval(page)
    expect(pending.card.requestId).toBe(requestId)

    // Well past the click guard of its first arrival; then the same card arrives twice more.
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await redeliver(app, pending.card)
    await redeliver(app, pending.card)
    await page.waitForTimeout(100)
    await expect(card).toHaveCount(1)
    await expect(card).toHaveAttribute('data-request-id', requestId)
    // Not a new card, so the guard a new one gets is not armed again: this click answers it.
    await card.getByTestId('approval-allow').click()
    // The one call, once it is no longer waiting, is a row of its own: its details hold the answer.
    const answered = await answeredLine(page.getByTestId('tool-row'))
    await expect(answered).toHaveAttribute('data-outcome', 'allowed')
    await expect(answered).toHaveText('Allowed (Just this once)')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Done reading.')
    // The resumed Run went to the same provider and model as the paused one.
    const bodies = server.requests.map((request) => request.body as { model: string })
    expect(bodies).toHaveLength(2)
    expect(bodies[1]?.model).toBe(bodies[0]?.model)

    // Answered: the same requestId again brings no card back, and the answer stays as it was.
    await redeliver(app, pending.card)
    await page.waitForTimeout(300)
    await expect(card).toHaveCount(0)
    await expect(answered).toHaveCount(1)
    await expect(answered).toHaveText('Allowed (Just this once)')
    expect(server.requests).toHaveLength(2)
  } finally {
    await second.app.close()
  }
})

test('approval-card-look 验收 6: 搜索后端与规范化主机', async () => {
  const query = 'current project notes'
  const url = 'https://аpple.com/docs/a?view=whole#details'
  tree = makeFolderTree('approval-network', { 'ws/notes.txt': 'fixture' })
  fake = await startFakeAnthropic({
    replies: [
      callsReply({ type: 'tool_use', id: 'network_search', name: 'WebSearch', input: { query } }),
      callsReply({ type: 'tool_use', id: 'network_url', name: 'WebFetch', input: { url } }),
    ],
  })
  const userData = makeUserDataDir('approval-network')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, join(tree.real, 'ws'))
    const card = page.getByTestId('approval-card')
    await send(page, '检查搜索申请')
    await expect(card.getByTestId('approval-object')).toHaveText(query)
    await expect(card.getByTestId('approval-object-secondary')).toHaveText('api.anthropic.com')
    await expect(card.getByTestId('approval-reason')).toHaveText('搜索词会发到这台电脑之外。')
    await expect(card.getByTestId('approval-undo')).toHaveCount(0)
    await expect(card.getByTestId('approval-change-toggle')).toHaveCount(0)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()
    await expect(card).toHaveCount(0)

    await send(page, '检查抓取申请')
    await expect(card.getByTestId('approval-object')).toHaveText(url)
    await expect(card.getByTestId('approval-reason')).toHaveText('网址会发给 xn--pple-43d.com。')
    await expect(card.getByTestId('approval-undo')).toHaveCount(0)
    await expect(card.getByTestId('approval-allow')).toHaveText('允许（本会话里这个域名）⏎')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()
    await expect(card).toHaveCount(0)
    expect(fake.requests).toHaveLength(2)
  } finally {
    await app.close()
  }
})

// The real command card establishes the renderer's waiting state. The schema-validated
// approval.current response is then replaced to exercise inspection failures without making
// the real inspector fail or running an irreversible command.
test('approval-card-look 验收 8: 四种组合的检查失败句与后果颜色', async () => {
  tree = makeFolderTree('approval-risk-colors', { 'ws/notes.txt': 'fixture' })
  fake = await startFakeAnthropic({
    replies: [callsReply(bashCall('risk_command', 'printf fixture'))],
  })
  const userData = makeUserDataDir('approval-risk-colors')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, join(tree.real, 'ws'))
    await send(page, 'check the command card')
    const pending = await waitingApproval(page)
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveAttribute('data-request-id', pending.card.requestId)

    const danger = await tokenColor(card, '--t-text-danger')
    for (const [failed, irreversible] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ] as const) {
      const requestId = `${pending.card.requestId}-${failed}-${irreversible}`
      const next = {
        ...pending,
        allowScope: irreversible ? 'once' : 'session',
        card: {
          ...pending.card,
          requestId,
          reversibility: irreversible ? 'irreversible' : 'unknown',
          facts: failed
            ? { ...pending.card.facts, category: 'inspector-failed' }
            : pending.card.facts,
        },
      }
      // oxlint-disable-next-line no-await-in-loop -- deliver and check one waiting request before replacing it
      await app.evaluate(({ BrowserWindow, ipcMain }, replacement) => {
        const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
          string,
          (...args: unknown[]) => unknown
        >
        table.set('approval.current', () => ({ ok: true, data: replacement }))
        BrowserWindow.getAllWindows()[0]!.webContents.send('confirm.request', replacement.card)
      }, next)
      // oxlint-disable-next-line no-await-in-loop -- check this card while its IPC response is current
      await expect(card).toHaveAttribute('data-request-id', requestId)
      const reason = card.getByTestId('approval-reason')
      const consequence = card.getByTestId('approval-irreversible')
      const allow = card.getByTestId('approval-allow')
      // oxlint-disable-next-line no-await-in-loop -- test the reason and consequence independently
      await expect(reason).toHaveCount(failed ? 1 : 0)
      // oxlint-disable-next-line no-await-in-loop -- test the reason and consequence independently
      await expect(consequence).toHaveCount(irreversible ? 1 : 0)
      // oxlint-disable-next-line no-await-in-loop -- check each risk combination before the next IPC delivery
      await expectActions(card, irreversible)
      if (failed) {
        // oxlint-disable-next-line no-await-in-loop -- only a failed check has a danger reason
        await expect(reason).toHaveText("Tenon couldn't check that this step is safe.")
        // oxlint-disable-next-line no-await-in-loop -- verify actual color independently of the class
        await expect(reason).toHaveCSS('color', danger)
        // oxlint-disable-next-line no-await-in-loop -- the warning is only present in this combination
        await expect(reason).toHaveClass(/text-text-danger/)
      }
      if (irreversible) {
        // oxlint-disable-next-line no-await-in-loop -- consequence has its own danger text
        await expect(consequence).toHaveText('This can’t be undone.')
        // oxlint-disable-next-line no-await-in-loop -- check computed color
        await expect(consequence).toHaveCSS('color', danger)
        // oxlint-disable-next-line no-await-in-loop -- the consequence is only present in this combination
        await expect(consequence).toHaveClass(/text-text-danger/)
        // oxlint-disable-next-line no-await-in-loop -- irreversible commands alone have the danger outline
        await expect(allow).toHaveClass(/border-text-danger/)
      } else {
        // oxlint-disable-next-line no-await-in-loop -- a failure sentence alone must not spill into the button
        await expect(allow).not.toHaveClass(/border-text-danger/)
      }
    }
  } finally {
    await app.close()
  }
})

test('approval-card-look 验收 11、12 · with a card waiting the composer warns that sending cancels it, and sending does (旧 21)', async () => {
  const folders = makeFolderTree('supersede', { 'ws/a.txt': 'alpha\n', 'outside/c.txt': 'gamma\n' })
  tree = folders
  const outside = join(folders.real, 'outside', 'c.txt')
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      callsReply(readCall('toolu_c', outside)),
      {
        steps: [
          { type: 'text', text: 'Something ' },
          { type: 'wait', until: hold.promise },
          { type: 'text', text: 'else.' },
        ],
        delayMs: 5,
      },
    ],
  })
  const server = fake
  const userData = makeUserDataDir('supersede')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    const hint = page.getByTestId('composer-pending-hint')
    await expect(hint).toHaveCount(0)
    await send(page, 'read c')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    const { callKey } = await waitingApproval(page)
    await expect(hint).toHaveText(COPY['zh-CN'].hint)

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await page.getByTestId('composer-input').press('Enter')
    await expect(card).toHaveCount(1)
    expect((await waitingApproval(page)).callKey).toBe(callKey)
    await send(page, 'never mind, do something else')
    // At once: the new message's Run is still streaming (its reply is held), and the card is
    // already gone — not left answerable until that Run ends.
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Something')
    await expect(card).toHaveCount(0)
    await expect(hint).toHaveCount(0)
    // The call closed as superseded, and is the one call of its group: its own row, whose line
    // says 「没执行」 (the reason, 「你发了新消息」, is the closure a lone not-run row no longer writes).
    const row = rowOf(page, callKey)
    await expect(row.getByTestId('tool-row-line')).toHaveText(COPY['zh-CN'].notRun(outside))
    await expectNoPrefixGap(row.getByTestId('tool-row-line'), '没执行：', '读取')
    await expect(row.getByTestId('tool-row-closure')).toHaveCount(0)
    // Nothing was answered: opened, its details hold no answered line.
    await openToolRow(row)
    await expect(row.getByTestId('approval-answered')).toHaveCount(0)
    hold.resolve()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Something else.')
    // The model sees the closed call before the new message, and the file never left.
    const last = JSON.stringify(server.requests.at(-1)?.body)
    expect(last).not.toContain('gamma')
    expect(last.indexOf('toolu_c')).toBeLessThan(last.indexOf('never mind, do something else'))
    const pending = await page.evaluate(async () => {
      const list = (await window.tenon.invoke('approval.list', { limit: 20 })) as {
        data: unknown[]
      }
      return list.data
    })
    expect(pending).toEqual([])
  } finally {
    await app.close()
  }
})

test('stream-progress 验收 13: the batch’s later call waits unseen, one card only, and a click right after the card appears does nothing (F6)', async () => {
  const folders = makeFolderTree('queued-row', {
    'ws/y.txt': 'yankee\n',
    'outside/x.txt': 'x-ray\n',
  })
  tree = folders
  const outside = join(folders.real, 'outside', 'x.txt')
  const later = join(folders.real, 'ws', 'y.txt')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(readCall('toolu_x', outside), readCall('toolu_y', later)),
      textReply('Both ', 'done.'),
    ],
  })
  const server = fake
  const userData = makeUserDataDir('queued-row')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read x then y')
    const card = page.getByTestId('approval-card')
    // At once, as soon as the card is there: inside the guard, so ignored.
    await card.getByTestId('approval-allow').click()
    await page.waitForTimeout(150)
    await expect(card).toHaveCount(1)
    await expect(page.getByTestId('approval-answered')).toHaveCount(0)
    expect(server.requests).toHaveLength(1)
    // The read after it is in the same batch, cut off by the card (H14): nothing shows it — no
    // second card, no queued row, no count, on screen or for a screen reader (§审批卡「后面的」).
    await expect(card).toHaveCount(1)
    await expect(page.getByTestId('approval-queued-row')).toHaveCount(0)
    await expect(page.getByText(later)).toHaveCount(0)
    // The group draws no row for it either, so none claims it runs. Opened, the group has the one
    // row it waits on.
    await expect(page.getByTestId('step-group')).toHaveAttribute('data-state', 'waiting')
    await openStepGroups(page)
    const rows = page.getByTestId('tool-row')
    await expect(rows).toHaveCount(1)
    await expect(rows.first().getByTestId('tool-row-line')).toHaveText(`Read ${outside}`)
    await expect(page.getByText('Running…')).toHaveCount(0)

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Both done.')
    await expect(page.getByTestId('approval-queued-row')).toHaveCount(0)
    // Allowed, the batch ran on: the later call has its own row now, completed.
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1).getByTestId('tool-row-line')).toHaveText(`Read ${later}`)
    await expect(rows.nth(1).getByTestId('tool-row-closure')).toHaveCount(0)
    // Both results went back in the one resumed request, in the batch's order.
    const resumed = JSON.stringify(server.requests[1]?.body)
    expect(resumed.indexOf('x-ray')).toBeGreaterThan(0)
    expect(resumed.indexOf('x-ray')).toBeLessThan(resumed.indexOf('yankee'))
  } finally {
    await app.close()
  }
})

test('presentation-r1 验收 4, stream-progress 验收 23: deny leaves one line; later calls of the batch read 未执行; restart redraws the same line for a main-session card', async () => {
  const folders = makeFolderTree('deny', { 'ws/y.txt': 'yankee\n', 'outside/x.txt': 'x-ray\n' })
  tree = folders
  const outside = join(folders.real, 'outside', 'x.txt')
  const later = join(folders.real, 'ws', 'y.txt')
  fake = await startFakeAnthropic({
    replies: [callsReply(readCall('toolu_x', outside), readCall('toolu_y', later))],
  })
  const server = fake
  const userData = makeUserDataDir('deny')
  seedConfig(userData, { locale: 'en' })
  const first = await launchTenon({
    userData,
    env: { ...providerEnv(server.baseURL), ...COUNT_ROUTES },
  })
  try {
    const { app, page } = first
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read x then y')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    // A new card does not take the focus.
    await expect(page.getByTestId('composer-input')).toBeFocused()
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    // Keyboard focus coming into the card lands on 「允许」 (the card is not irreversible): from the
    // group's line before it, where Tab reaches 「拒绝」 first, and from the message box after it.
    const rows = page.getByTestId('tool-row')
    await tabIntoCardFromBefore(page.getByTestId('step-group-line').last(), card)
    await expect(card.getByTestId('approval-allow')).toBeFocused()
    await tabIntoCardFromComposer(page, card)
    await expect(card.getByTestId('approval-allow')).toBeFocused()
    await page.keyboard.press('Escape')

    await expect(card).toHaveCount(0)
    // Nothing of the batch went on: the group's one line says the first step and how many more did
    // not run (§步骤组「做完」), and opened it has a row for each.
    const group = page.getByTestId('step-group')
    await expect(group).toHaveAttribute('data-state', 'done')
    await expect(group.getByTestId('step-group-summary')).toHaveText(
      `Not run: Read ${outside}, 1 more step not run`,
    )
    await openStepGroups(page)
    // The answer is in the denied call's details.
    const answered = await answeredLine(rows.first())
    await expect(answered).toHaveAttribute('data-outcome', 'denied')
    await expect(answered).toHaveText('Denied · this round stops here')
    // The one queued behind it closes with it and did not run (§最小审批卡「排队行」).
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1).getByTestId('tool-row-closure')).toHaveText('Not run')
    // Expanded, a call that never ran shows what it was asked and no output: its result is only the
    // kernel's note to the model, which the closure line already says (§界面范围 ToolRow).
    await rows.nth(1).getByTestId('tool-row-line').click()
    const details = rows.nth(1).getByTestId('tool-row-details')
    await expect(details).toContainText(`Inputfile_path: ${later}`)
    await expect(details).not.toContainText('Output')
    await expect(rows.first().getByTestId('tool-row-closure')).toHaveCount(0)
    await expect(page.getByTestId('failure-card')).toHaveCount(0)
    // The rejection opens no request (§结束原因词表).
    expect(server.requests).toHaveLength(1)
    // Esc was the card's alone (拒绝): the thread's Esc-to-stop never saw it — main got no stop.
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
  } finally {
    await first.app.close()
  }

  // Redrawn from the Tape: the same single rejection line; the later call did not run.
  const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { page } = second
    const rows = page.getByTestId('tool-row')
    await openStepGroups(page)
    await expect(rows).toHaveCount(2)
    await expect(rows.first().getByTestId('tool-row-closure')).toHaveCount(0)
    await expect(page.getByTestId('failure-card')).toHaveCount(0)
    await expect(rows.nth(1).getByTestId('tool-row-closure')).toHaveText('Not run')
    await expect(await answeredLine(rows.first())).toHaveText('Denied · this round stops here')
  } finally {
    await second.app.close()
  }
})

// A main-session rejection has one feedback line, immediately, before any restart.
test('approval-card-look 验收 12 · presentation-r1 验收 4: a denied card is the only feedback: no closure line (live)', async () => {
  const folders = makeFolderTree('deny-live', {
    'ws/y.txt': 'yankee\n',
    'outside/x.txt': 'x-ray\n',
  })
  tree = folders
  const outside = join(folders.real, 'outside', 'x.txt')
  fake = await startFakeAnthropic({ replies: [callsReply(readCall('toolu_x', outside))] })
  const server = fake
  const userData = makeUserDataDir('deny-live')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read x')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()
    await expect(page.getByTestId('failure-card')).toHaveCount(0)
    // The one call is a row of its own that says it did not run, and writes no closure under it.
    const row = page.getByTestId('tool-row')
    await expect(row.getByTestId('tool-row-line')).toHaveText(COPY.en.notRun(outside))
    await expectNoPrefixGap(row.getByTestId('tool-row-line'), 'Not run: ', 'Read')
    await expect(row.getByTestId('tool-row-closure')).toHaveCount(0)
    await expect(await answeredLine(row)).toHaveText('Denied · this round stops here')
  } finally {
    await app.close()
  }
})

test('presentation-r1 验收 5: a tightened re-judgement shows the same one-line receipt live and after restart (F3)', async () => {
  const folders = makeFolderTree('rejudge', { 'ws/a.txt': 'alpha\n', 'outside/x.txt': 'x-ray\n' })
  tree = folders
  const userData = makeUserDataDir('rejudge')
  seedConfig(userData, { locale: 'en' })
  // A file in the profile directory, which no Read may reach (D2).
  const guarded = join(dirname(configPathIn(userData)), 'x.txt')
  writeFileSync(guarded, 'PROFILE-SECRET-9\n')
  // The model reads through `hop`: outside the workspace when the card is judged, into the profile
  // by the time 「允许」 judges the call again.
  const hop = join(dirname(folders.real), 'hop')
  symlinkSync(join(folders.real, 'outside'), hop, 'dir')
  fake = await startFakeAnthropic({
    replies: [callsReply(readCall('toolu_x', join(hop, 'x.txt'))), textReply('Blocked ', 'then.')],
  })
  const server = fake
  const notice = "This location is protected; Tenon doesn't read it."

  const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  let callKey: string
  try {
    const { app, page } = first
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read x')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await expect(card.getByTestId('approval-object')).toHaveText(
      join(folders.real, 'outside', 'x.txt'),
    )
    callKey = (await waitingApproval(page)).callKey
    rmSync(hop)
    symlinkSync(dirname(guarded), hop, 'dir')

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    // denied-on-rejudge: the card goes and the row carries the block, its target slot filled from
    // the live tool-outcome's facts.
    const row = page.locator(`[data-testid="tool-row"][data-call-key="${callKey}"]`)
    const blocked = row.getByTestId('blocked-notice')
    await expect(blocked).toHaveAttribute('data-source', 'protected')
    await expect(blocked).toHaveText(notice)
    await expect(card).toHaveCount(0)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Blocked then.')
    // The model got the block as an error result, and nothing of the file.
    expect(server.requests).toHaveLength(2)
    const resumed = JSON.stringify(server.requests[1]?.body)
    expect(resumed).toContain('"is_error":true')
    expect(resumed).not.toContain('PROFILE-SECRET-9')
    expect(resumed).not.toContain('x-ray')
  } finally {
    await first.app.close()
  }

  const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { page } = second
    const row = page.locator(`[data-testid="tool-row"][data-call-key="${callKey}"]`)
    await expect(row.getByTestId('blocked-notice')).toHaveText(notice)
    // Redrawn from `approval.outcome: 'denied-on-rejudge'`: no answered line, the row opened too
    // (不留塌行).
    await openToolRow(row)
    await expect(page.getByTestId('approval-answered')).toHaveCount(0)
  } finally {
    await second.app.close()
  }
})

test('approval-card-look 验收 10、11 · stream-progress 验收 23: ⏎ on 「允许」 allows; on 「拒绝」 it presses that button, which denies (§最小审批卡, H3)', async () => {
  const folders = makeFolderTree('enter-keys', {
    'ws/a.txt': 'alpha\n',
    'outside/x.txt': 'x-ray\n',
    'outside/y.txt': 'yankee\n',
  })
  tree = folders
  const first = join(folders.real, 'outside', 'x.txt')
  const second = join(folders.real, 'outside', 'y.txt')
  fake = await startFakeAnthropic({
    replies: [callsReply(readCall('toolu_x', first), readCall('toolu_y', second))],
  })
  const server = fake
  const userData = makeUserDataDir('enter-keys')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read x and y')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    const firstRequest = await card.getAttribute('data-request-id')
    // The group is open for the whole test: x's row is the one before the card, and y, queued
    // behind it, has no row until its turn.
    await openStepGroups(page)
    const rows = page.getByTestId('tool-row')
    await expect(rows).toHaveCount(1)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    // A click on the card's text focuses the card and nothing else: only focus coming in by keyboard
    // moves to the default button.
    await page.getByTestId('composer-input').click()
    await card.getByTestId('approval-title').click()
    await expect(card).toBeFocused()
    await tabIntoCardFromComposer(page, card)
    await expect(card.getByTestId('approval-allow')).toBeFocused()
    await page.keyboard.press('Enter')
    // ⏎ on 「允许」 put the focus in the message box (stream-progress 验收 28).
    await expect(page.getByTestId('composer-input')).toBeFocused()

    // The answer's Run read x and stopped on y's card, the next call of the same batch: a new card
    // (another requestId) in the same place, and the group's second row is y's, waiting.
    const next = page.locator(
      `[data-testid="approval-card"]:not([data-request-id="${firstRequest ?? ''}"])`,
    )
    await expect(next).toHaveCount(1)
    await expect(page.getByTestId('approval-card')).toHaveCount(1)
    // The new card did not take the focus either (验收 28).
    await expect(page.getByTestId('composer-input')).toBeFocused()
    await expect(await answeredLine(rows.first())).toHaveAttribute('data-outcome', 'allowed')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1)).toHaveAttribute('data-status', 'waiting')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await tabIntoCardFromComposer(page, next)
    await expect(next.getByTestId('approval-allow')).toBeFocused()
    // Moving inside the card leaves the focus where it went; ⏎ there is 「拒绝」's own press.
    await page.keyboard.press('Shift+Tab')
    await expect(next.getByTestId('approval-deny')).toBeFocused()
    // Focus that comes back with no element it came from (the window activated again) stays on
    // 「拒绝」: moved to 「允许」, the ⏎ below would allow.
    await page.evaluate(() => {
      const button = document.activeElement as HTMLElement
      button.blur()
      button.focus()
    })
    await expect(next.getByTestId('approval-deny')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(await answeredLine(rows.nth(1))).toHaveAttribute('data-outcome', 'denied')
    await expect(page.getByTestId('failure-card')).toHaveCount(0)
    // y never went out: the one request was the batch's own.
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('presentation-r1 验收 2: the card escapes its object path without repeating it in the reason (②′, E4)', async () => {
  // A zero-width space and a right-to-left override: neither is drawn, and the second would turn
  // the rest of the name around. The card shows each as `\u{XXXX}`.
  const hidden = 'se​cret‮.txt'
  const folders = makeFolderTree('hidden-path', {
    'ws/a.txt': 'alpha\n',
    [`outside/${hidden}`]: 'x-ray\n',
  })
  tree = folders
  const outside = join(folders.real, 'outside', hidden)
  const shown = join(folders.real, 'outside', 'se\\u{200B}cret\\u{202E}.txt')
  fake = await startFakeAnthropic({ replies: [callsReply(readCall('toolu_h', outside))] })
  const server = fake
  const userData = makeUserDataDir('hidden-path')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read it')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await expect(card.getByTestId('approval-object')).toHaveText(shown)
    // Since 06 the input-hygiene check asks about the hidden characters in both tiers, so ③ says
    // that, not where the file is; it still does not repeat the path (06 验收 19, D36).
    await expect(card.getByTestId('approval-reason')).toHaveText(
      'This path or command contains invisible characters. They are marked so you can check it first.',
    )
    // The group's row reads the same (toolSentence escapes its slot).
    await openStepGroups(page)
    await expect(page.getByTestId('tool-row-line')).toHaveText(COPY.en.read(shown))
  } finally {
    await app.close()
  }
})

test('while a card waits, the model menu says a change takes effect from the next message, and Esc in it stops nothing (§模型菜单与输入框)', async () => {
  const folders = makeFolderTree('menu-waiting', { 'ws/a.txt': 'alpha\n', 'outside/x.txt': 'x\n' })
  tree = folders
  fake = await startFakeAnthropic({
    replies: [callsReply(readCall('toolu_x', join(folders.real, 'outside', 'x.txt')))],
  })
  const server = fake
  const userData = makeUserDataDir('menu-waiting')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({
    userData,
    env: { ...providerEnv(server.baseURL), ...COUNT_ROUTES },
  })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    await expect(page.getByTestId('model-next-message')).toHaveCount(0)
    await send(page, 'read x')
    await expect(page.getByTestId('approval-card')).toHaveCount(1)
    // No Run is in progress (it paused), yet the next message is where a new model starts.
    await page.getByTestId('model-menu-trigger').click()
    await expect(page.getByTestId('model-next-message')).toHaveText(
      'Takes effect from the next message',
    )
    // A note the menu is read with, not only a group's name: assistive tech is not told to skip it.
    await expect(page.getByTestId('model-next-message')).not.toHaveAttribute('aria-hidden', 'true')
    // Esc belongs to the open menu: it closes, and the waiting card is not stopped.
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(page.getByTestId('approval-card')).toHaveCount(1)
    await expect(page.getByTestId('composer-stop')).toBeVisible()
    expect((await waitingApproval(page)).waitKind).toBe('approval')
    expect(await routeCalls(app, 'chat.stop')).toBe(0)
  } finally {
    await app.close()
  }
})

/**
 * §最小审批卡「答完」: denied-on-rejudge leaves no collapsed line — live, before any restart, as the
 * redraw from `approval.outcome: 'denied-on-rejudge'` does; the 「已允许」 the answer collapsed to goes
 * once the call's own outcome says it never ran.
 */
test('an allow the re-judgement tightens leaves no collapsed 「已允许」 line (§最小审批卡「答完」: denied-on-rejudge 不留塌行)', async () => {
  const folders = makeFolderTree('rejudge-line', {
    'ws/a.txt': 'alpha\n',
    'outside/x.txt': 'x-ray\n',
  })
  tree = folders
  const userData = makeUserDataDir('rejudge-line')
  seedConfig(userData, { locale: 'en' })
  const guarded = join(dirname(configPathIn(userData)), 'x.txt')
  writeFileSync(guarded, 'PROFILE-SECRET-9\n')
  const hop = join(dirname(folders.real), 'hop')
  symlinkSync(join(folders.real, 'outside'), hop, 'dir')
  fake = await startFakeAnthropic({
    replies: [callsReply(readCall('toolu_x', join(hop, 'x.txt'))), textReply('Blocked ', 'then.')],
  })
  const server = fake
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read x')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    rmSync(hop)
    symlinkSync(dirname(guarded), hop, 'dir')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Blocked then.')
    await expect(page.getByTestId('blocked-notice')).toHaveCount(1)
    // The answer's response and the call's closure are two IPC messages with no order between them,
    // so a line the response makes can land after the closure: an empty look right after the
    // closure proves nothing. Look once the response has surely landed.
    await page.waitForTimeout(RESPONSE_LANDED_MS)
    await openToolRow(page.getByTestId('tool-row'))
    await expect(page.getByTestId('approval-answered')).toHaveCount(0)
  } finally {
    await app.close()
  }
})

// §最小审批卡「数据」: a new requestId is a new card. A stale answer (the re-judgement still asks, about
// something else) puts a new card in the same place; nothing of the old one carries over — above
// all not the focus on its 「允许」, where the next ⏎ would allow a card the user has not read.
// Answered, the focus is in the message box, where ⏎ with nothing typed sends nothing (stream-progress
// 验收 28).
test('approval-card-look 验收 11 · a stale answer’s new card in the same place starts afresh: the old 「允许」’s focus does not carry over (§最小审批卡「数据」, stream-progress 验收 28)', async () => {
  const folders = makeFolderTree('stale-card', {
    'ws/a.txt': 'alpha\n',
    'outside/x.txt': 'x-ray\n',
    'elsewhere/x.txt': 'x-other\n',
  })
  tree = folders
  const hop = join(dirname(folders.real), 'hop')
  symlinkSync(join(folders.real, 'outside'), hop, 'dir')
  fake = await startFakeAnthropic({
    replies: [callsReply(readCall('toolu_x', join(hop, 'x.txt')))],
  })
  const server = fake
  const userData = makeUserDataDir('stale-card')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, join(folders.real, 'ws'))
    await send(page, 'read x')
    const input = page.getByTestId('composer-input')
    const card = page.getByTestId('approval-card')
    await expect(card.getByTestId('approval-object')).toHaveText(
      join(folders.real, 'outside', 'x.txt'),
    )
    const first = await card.getAttribute('data-request-id')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    // The card sits right above the message box: back from it by keyboard, onto 「允许」.
    await input.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(card.getByTestId('approval-allow')).toBeFocused()
    // The path now resolves elsewhere: the answer's re-judgement asks again, about the new file.
    rmSync(hop)
    symlinkSync(join(folders.real, 'elsewhere'), hop, 'dir')
    await page.keyboard.press('Enter')
    await expect(card.getByTestId('approval-object')).toHaveText(
      join(folders.real, 'elsewhere', 'x.txt'),
    )
    await expect(card).not.toHaveAttribute('data-request-id', first ?? '')
    await expect(card).toHaveCount(1)
    await expect(card.getByTestId('approval-allow')).not.toBeFocused()
    // The focus went back to the message box, and stays there with the new card up.
    await expect(input).toBeFocused()
    // So a second ⏎ answers nothing: the new card still waits, and nothing more went out.
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(300)
    await expect(card).toHaveCount(1)
    // The call still waits, and nothing was answered: opened, its details hold no answered line.
    await openStepGroups(page)
    await expect(page.getByTestId('tool-row')).toHaveCount(1)
    await expect(await answeredLine(page.getByTestId('tool-row'))).toHaveCount(0)
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})
