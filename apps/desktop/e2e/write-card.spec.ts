// Fake Anthropic returns scripted file operations and command requests to an isolated workspace.
import { existsSync, linkSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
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
  bashCall,
  callsReply,
  deleteCall,
  editCall,
  makeFolderTree,
  providerEnv,
  readCall,
  send,
  startTask,
  textReply,
  waitingApproval,
  writeCall,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * The write and irreversible cards in the real shell (spec 02 §最小审批卡, §内置工具的默认档位,
 * §作用域与授权键; plan step 22, the e2e points step 20 left for it: 旧 4, 旧 20, 旧 215, 旧 216,
 * 旧 218, 旧 222's write half; acceptance 19, 20, 36, 37). Write, Edit and Bash run their real
 * executors on the real disk; Bash through the user's own login shell (host/shell-env.ts), so the
 * one case that runs a command keeps to `rm`.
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

/** The session waiting on a card, by `approval.list`: how many rows the pending table holds. */
async function pendingRows(page: Page): Promise<number> {
  return await page.evaluate(async () => {
    const list = (await window.tenon.invoke('approval.list', { limit: 20 })) as {
      data: unknown[]
    }
    return list.data.length
  })
}

/** A file's content, or null while it does not exist. */
function contentOf(path: string): string | null {
  return existsSync(path) ? readFileSync(path, 'utf8') : null
}

test('approval-card-look 验收 3: 两类删除显示真实路径、后果和允许样式', async () => {
  tree = makeFolderTree('delete-card-look', {
    'ws/notes.txt': 'inside',
    'outside/notes.txt': 'outside',
  })
  const ws = join(tree.real, 'ws')
  const inside = join(ws, 'notes.txt')
  const outside = join(tree.real, 'outside', 'notes.txt')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(deleteCall('delete_inside', inside)),
      callsReply(deleteCall('delete_outside', outside)),
      callsReply(deleteCall('delete_auto', inside)),
      textReply('已删除工作区样例。'),
    ],
  })
  const userData = makeUserDataDir('delete-card-look')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, ws)
    const card = page.getByTestId('approval-card')
    const allow = card.getByTestId('approval-allow')
    await send(page, '删除工作区里的示例文件')
    await expect(card.getByTestId('approval-title')).toHaveText('删除这个文件？')
    await expect(card.getByTestId('approval-object')).toHaveText(inside)
    await expect(card.getByTestId('approval-object-secondary')).toHaveCount(0)
    await expect(card.getByTestId('approval-undo')).toHaveText('有快照，这一轮可以一键还原。')
    await expect(card.getByTestId('approval-irreversible')).toHaveCount(0)
    await expect(card.getByTestId('approval-change-toggle')).toHaveCount(0)
    await expect(allow.locator('kbd')).toHaveText('⏎')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()
    await expect(card).toHaveCount(0)

    await send(page, '删除工作区外的示例文件')
    // The outside-workspace card's facts omit the tool name. Keep its existing file title.
    await expect(card.getByTestId('approval-title')).toHaveText('修改这个文件？')
    await expect(card.getByTestId('approval-object')).toHaveText(outside)
    await expect(card.getByTestId('approval-object-secondary')).toHaveCount(0)
    await expect(card.getByTestId('approval-irreversible')).toHaveText('撤不回。')
    await expect(card.getByTestId('approval-undo')).toHaveCount(0)
    await expect(allow).toHaveText('允许（只这一次）')
    await expect(allow.locator('kbd')).toHaveCount(0)
    await expect(allow).toHaveClass(/border-text-danger/)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await tabIntoCardFromComposer(page, card)
    await expect(card.getByTestId('approval-deny')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(card).toHaveCount(0)
    expect(contentOf(inside)).toBe('inside')
    expect(contentOf(outside)).toBe('outside')

    await page.getByTestId('approval-mode-trigger').click()
    await page.getByTestId('approval-mode-auto').click()
    await expect(page.getByTestId('auto-banner')).toBeVisible()
    await send(page, '在自动档里删除工作区样例')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('已删除工作区样例。')
    await expect(card).toHaveCount(0)
    expect(contentOf(inside)).toBeNull()
    expect(contentOf(outside)).toBe('outside')
  } finally {
    await app.close()
  }
})

test('approval-card-look 验收 5: 凭据与普通同名路径', async () => {
  tree = makeFolderTree('credential-card-look', {
    'ws/.aws/credentials': 'fake credential',
    'outside/credentials': 'ordinary fixture',
  })
  const ws = join(tree.real, 'ws')
  const protectedPath = join(ws, '.aws', 'credentials')
  const ordinaryPath = join(tree.real, 'outside', 'credentials')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(readCall('protected_fixture', protectedPath)),
      callsReply(readCall('ordinary_fixture', ordinaryPath)),
    ],
  })
  const userData = makeUserDataDir('credential-card-look')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, ws)
    const card = page.getByTestId('approval-card')
    const warning = '这是登录凭据，读到的内容会发给模型。'
    await send(page, '检查隔离的凭据样例')
    await expect(card.getByTestId('approval-object')).toHaveText(protectedPath)
    await expect(card.getByTestId('approval-reason')).toHaveText(warning)
    await expect(card.getByText(warning, { exact: true })).toHaveCount(1)
    await expect(card.getByTestId('approval-allow')).toHaveText('允许（只这一次）⏎')
    const pending = await waitingApproval(page)
    expect(pending.card.facts['category']).toBe('credential')
    expect(pending.allowScope).toBe('once')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()
    await expect(card).toHaveCount(0)

    await send(page, '检查同名的普通文件')
    await expect(card.getByTestId('approval-object')).toHaveText(ordinaryPath)
    await expect(card.getByText(warning, { exact: true })).toHaveCount(0)
    await expect(card.getByTestId('approval-reason')).toHaveText('它不在这个任务的文件夹里。')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()
    await expect(card).toHaveCount(0)
    expect(fake.requests).toHaveLength(2)
  } finally {
    await app.close()
  }
})

test('a Write card outlives a restart as one card, and 「允许」 then writes the file on the paused Run’s model, its result under the original call (旧 4, acceptance 19)', async () => {
  const folders = makeFolderTree('write-restart', { 'ws/a.txt': 'alpha\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  const file = join(ws, 'new.txt')
  fake = await startFakeAnthropic({
    replies: [callsReply(writeCall('toolu_w', file, 'hello\n')), textReply('Written.')],
  })
  const server = fake
  const userData = makeUserDataDir('write-restart')
  seedConfig(userData, { locale: 'en' })

  const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  let requestId: string
  let callKey: string
  try {
    const { app, page } = first
    await startTask(app, page, ws)
    await send(page, 'write new.txt')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    const pending = await waitingApproval(page)
    requestId = pending.card.requestId
    callKey = pending.callKey
    await expect(card).toHaveAttribute('data-request-id', requestId)
    await expect(card.getByTestId('approval-title')).toHaveText('Change this file?')
    expect(pending.card.target).toEqual({ type: 'path', path: file })
    // Nothing is written before the answer.
    expect(contentOf(file)).toBeNull()
  } finally {
    await first.app.close()
  }

  const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { page } = second
    // The same card, once, above the composer as before the restart (stream-progress 验收 12).
    const group = page.getByTestId('step-group')
    await expect(group).toHaveAttribute('data-state', 'waiting')
    const card = page.getByTestId('composer-card').getByTestId('approval-card')
    await expect(page.getByTestId('approval-card')).toHaveCount(1)
    await expect(card).toHaveAttribute('data-request-id', requestId)
    expect(contentOf(file)).toBeNull()
    expect(server.requests).toHaveLength(1)

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Written.')
    expect(contentOf(file)).toBe('hello\n')
    await expect(page.getByTestId('approval-card')).toHaveCount(0)
    // Written, the one call is a row of its own, the same call by its key; the answer is in its details.
    const row = rowOf(page, callKey)
    await expect(await answeredLine(row)).toHaveText('Allowed (This session)')
    // The resumed request went to the paused Run's provider (this fake endpoint) and model, with the
    // Write's result in it.
    const bodies = server.requests.map((request) => request.body as { model: string })
    expect(bodies).toHaveLength(2)
    expect(bodies[1]?.model).toBe(bodies[0]?.model)
    const resumed = JSON.stringify(bodies[1])
    expect(resumed).toContain('"tool_use_id":"toolu_w"')
    expect(resumed).toContain(`Created ${file}.`)
    // The result hangs under the call the card was for: the same key, `<runId>:<requestSeq>:<i>` of
    // the paused Run, not a new row of the resumed one.
    await expect(page.getByTestId('tool-row')).toHaveCount(1)
    await openToolRow(row)
    await expect(row.getByTestId('tool-row-details').locator('pre').last()).toHaveText(
      `Created ${file}.`,
    )
    const calls = await page.evaluate(async () => {
      const latest = (await window.tenon.invoke('session.latest', { limit: 50 })) as {
        data: { messages: Array<{ calls?: Array<{ callKey: string; outcome: unknown }> }> }
      }
      return latest.data.messages.flatMap((message) => message.calls ?? [])
    })
    expect(calls.map((call) => call.callKey)).toEqual([callKey])
    expect(calls[0]?.outcome).toMatchObject({ state: 'completed' })
  } finally {
    await second.app.close()
  }
})

test('approval-card-look 验收 11 · two writes in one reply: the second waits unseen, then comes up as a card in the same place whose first clicks are ignored (旧 20, acceptance 20; stream-progress 验收 13、14)', async () => {
  const folders = makeFolderTree('two-writes', { 'ws/keep.txt': 'keep\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  const a = join(ws, 'a.txt')
  const b = join(ws, 'b.txt')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(writeCall('toolu_a', a, 'A\n'), writeCall('toolu_b', b, 'B\n')),
      textReply('Both ', 'written.'),
    ],
  })
  const server = fake
  const userData = makeUserDataDir('two-writes')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'write a and b')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    const first = await waitingApproval(page)
    expect(first.card.target).toEqual({ type: 'path', path: a })
    // One row in the pending table; the second write shows nowhere: no queued row, no row of its
    // own, nothing to answer (stream-progress 验收 13).
    expect(await pendingRows(page)).toBe(1)
    await expect(page.getByTestId('approval-queued-row')).toHaveCount(0)
    await expect(page.getByText(b)).toHaveCount(0)
    const place = await page.getByTestId('composer-card').boundingBox()
    // The group draws one row, for the call the card is on.
    await expect(page.getByTestId('step-group')).toHaveAttribute('data-state', 'waiting')
    await openStepGroups(page)
    await expect(page.getByTestId('tool-row')).toHaveCount(1)

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    // b's card must be clicked inside APPROVAL_CLICK_GUARD_MS of appearing. Playwright notices a
    // new element by polling over animation frames, which sandbox-macos throttles past the whole
    // guard, so the page clicks it itself, from a MutationObserver, the moment it is inserted.
    await page.evaluate((firstRequestId) => {
      const state = globalThis as unknown as { guardedClick: boolean }
      state.guardedClick = false
      new MutationObserver((_records, observer) => {
        const allow = document.querySelector<HTMLElement>(
          `[data-testid="approval-card"]:not([data-request-id="${firstRequestId}"]) [data-testid="approval-allow"]`,
        )
        if (allow === null) return
        observer.disconnect()
        allow.click()
        state.guardedClick = true
      }).observe(document.body, { childList: true, subtree: true })
    }, first.card.requestId)
    await card.getByTestId('approval-allow').click()
    // a is written; b's card comes up where a's was, a new requestId, and the click it got on
    // arrival is ignored. The group's second row is b's, waiting.
    const rows = page.getByTestId('tool-row')
    const next = page.locator(
      `[data-testid="approval-card"]:not([data-request-id="${first.card.requestId}"])`,
    )
    await expect(next).toHaveCount(1)
    const moved = await page.getByTestId('composer-card').boundingBox()
    expect(moved?.x).toBe(place?.x)
    expect((moved?.y ?? 0) + (moved?.height ?? 0)).toBe((place?.y ?? 0) + (place?.height ?? 0))
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1)).toHaveAttribute('data-status', 'waiting')
    await expect
      .poll(() =>
        page.evaluate(() => (globalThis as unknown as { guardedClick: boolean }).guardedClick),
      )
      .toBe(true)
    await page.waitForTimeout(150)
    await expect(next).toHaveCount(1)
    expect(contentOf(a)).toBe('A\n')
    await expect(page.getByTestId('approval-queued-row')).toHaveCount(0)
    await expect(await answeredLine(rows.nth(1))).toHaveCount(0)
    expect(contentOf(b)).toBeNull()
    expect(server.requests).toHaveLength(1)

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await next.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Both written.')
    expect(contentOf(b)).toBe('B\n')
    // Both calls carry their answer, in their own details (one row is open at a time).
    await expect(await answeredLine(rows.nth(0))).toBeVisible()
    await expect(await answeredLine(rows.nth(1))).toBeVisible()
    expect(server.requests).toHaveLength(2)
  } finally {
    await app.close()
  }
})

test('two writes in one reply: denying the first turns the later call 「未执行」, and neither file is written (旧 20)', async () => {
  const folders = makeFolderTree('two-writes-deny', { 'ws/keep.txt': 'keep\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  const a = join(ws, 'a.txt')
  const b = join(ws, 'b.txt')
  fake = await startFakeAnthropic({
    replies: [callsReply(writeCall('toolu_a', a, 'A\n'), writeCall('toolu_b', b, 'B\n'))],
  })
  const server = fake
  const userData = makeUserDataDir('two-writes-deny')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'write a and b')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await expect(page.getByTestId('approval-queued-row')).toHaveCount(0)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()

    await expect(page.getByTestId('failure-card')).toHaveCount(0)
    await expect(card).toHaveCount(0)
    // Neither call ran: the group is done, and opened it has a row for each.
    await expect(page.getByTestId('step-group')).toHaveAttribute('data-state', 'done')
    await openStepGroups(page)
    const rows = page.getByTestId('tool-row')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1).getByTestId('tool-row-closure')).toHaveText('未执行')
    await expect(await answeredLine(rows.first())).toHaveAttribute('data-outcome', 'denied')
    await expect(page.getByTestId('approval-queued-row')).toHaveCount(0)
    expect(contentOf(a)).toBeNull()
    expect(contentOf(b)).toBeNull()
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('approval-card-look 验收 2、10: 标题不变，箭头只折辅助详情 · presentation-r1 验收 3: the Write asks once for this session and an Edit still asks', async () => {
  const folders = makeFolderTree('write-card', {
    'ws/keep.txt': 'keep\n',
    'outside/notes.txt': 'v2 v2',
  })
  tree = folders
  const ws = join(folders.real, 'ws')
  // Through the link, as the model may write it: the card names the real path.
  const asked = join(folders.link, 'ws', 'notes.txt')
  const file = join(ws, 'notes.txt')
  const outside = join(folders.real, 'outside', 'notes.txt')
  const content = 'line one\n<b>two</b> {"k":1}\n'
  fake = await startFakeAnthropic({
    replies: [
      callsReply(writeCall('toolu_w1', asked, content)),
      // The Run the answer opened: the same file again, then an Edit of it.
      callsReply(writeCall('toolu_w2', file, 'v2\n')),
      callsReply(editCall('toolu_e', file, 'v2', 'v3')),
      textReply('Done.'),
      callsReply(editCall('toolu_e_outside', outside, 'v2', 'v3', { replace_all: true })),
    ],
  })
  const server = fake
  const userData = makeUserDataDir('write-card')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'write the notes')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await expect(card.getByTestId('approval-title')).toHaveText('修改这个文件？')
    await expect(card.getByTestId('approval-object')).toHaveText(file)
    await expect(card.getByTestId('approval-reason')).toHaveCount(0)
    // Spec 05 acceptance 1: a workspace file the host can snapshot is promised a copy.
    // 05 验收 52: the approved snapshot promises restore for this round.
    await expect(card.getByTestId('approval-undo')).toHaveText('有快照，这一轮可以一键还原。')
    await expect(card.getByTestId('reversibility-scale')).toHaveCount(0)
    await expect(card.getByTestId('approval-irreversible')).toHaveCount(0)
    // The allow button says this file, this session.
    await expect(card.getByTestId('approval-allow')).toHaveText('允许（本会话）⏎')
    expect((await waitingApproval(page)).allowScope).toBe('session')
    // The change starts collapsed.
    const toggle = card.getByTestId('approval-change-toggle')
    await expect(toggle).toHaveAccessibleName('展开改动')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(card.getByTestId('approval-input')).toHaveCount(0)
    await card.getByTestId('approval-title').click()
    await toggle.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // Expanded: the content as the text it is — no JSON around it, markup not rendered, each
    // newline marked (②′). textContent, as toHaveText folds whitespace.
    const text = card.getByTestId('approval-change-text')
    await expect(text).toHaveCount(1)
    expect(await text.textContent()).toBe('line one⏎\n<b>two</b> {"k":1}⏎\n')
    await expect(card.getByTestId('approval-input').locator('b')).toHaveCount(0)
    await expect(card.getByTestId('approval-change-label')).toHaveCount(0)
    await toggle.press('Space')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(card.getByTestId('approval-input')).toHaveCount(0)
    await expect(card.getByTestId('approval-object')).toHaveText(file)
    await expect(card.getByTestId('approval-undo')).toHaveText('有快照，这一轮可以一键还原。')
    await expect(card.getByTestId('approval-allow')).toHaveText('允许（本会话）⏎')
    expect(contentOf(file)).toBeNull()

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    const firstRequest = await card.getAttribute('data-request-id')
    await card.getByTestId('approval-allow').click()
    // The next Write of the same file runs without a card; the Edit of it asks (the grant is
    // Write's, for this file). The three calls are one group, and the new card is above the composer.
    const edit = page.locator(
      `[data-testid="approval-card"]:not([data-request-id="${firstRequest ?? ''}"])`,
    )
    await expect(edit).toHaveCount(1)
    expect(contentOf(file)).toBe('v2\n')
    await expect(page.getByTestId('step-group')).toHaveCount(1)
    await openStepGroups(page)
    const rows = page.getByTestId('tool-row')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(2)).toHaveAttribute('data-status', 'waiting')
    await expect(rows.getByTestId('approval-card')).toHaveCount(0)
    // The tool sentence names the symlink; the receipt must retain the distinct real path (验收 4).
    await expect(await answeredLine(rows.first())).toHaveText(`已允许（本会话） · ${file}`)
    await expect(await answeredLine(rows.nth(1))).toHaveCount(0)
    await expect(rows.nth(1).getByTestId('tool-row-closure')).toHaveCount(0)

    // The Edit's change: old_string and new_string, each under its label.
    await expect(edit.getByTestId('approval-allow')).toHaveText('允许（本会话）⏎')
    await edit.getByTestId('approval-change-toggle').click()
    await expect(edit.getByTestId('approval-change-label')).toHaveText(['把这段', '改成'])
    await expect(edit.getByTestId('approval-change-text')).toHaveText(['v2', 'v3'])
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await edit.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Done.')
    expect(contentOf(file)).toBe('v3\n')
    // Both asked calls carry their answer; the one that ran without a card has none.
    await expect(await answeredLine(rows.first())).toBeVisible()
    await expect(await answeredLine(rows.nth(1))).toHaveCount(0)
    await expect(await answeredLine(rows.nth(2))).toBeVisible()
    expect(server.requests).toHaveLength(4)

    await send(page, 'check the external edit')
    await expect(card.getByTestId('approval-title')).toHaveText('修改这个文件？')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(card.getByTestId('approval-input')).toHaveCount(0)
    await card.getByTestId('approval-title').click()
    await toggle.press('Space')
    await expect(card.getByTestId('approval-change-text')).toHaveText(['v2', 'v3'])
    await expect(card.getByTestId('approval-change-note')).toHaveText('所有出现的地方都会替换。')
    await toggle.press('Enter')
    await expect(card.getByTestId('approval-input')).toHaveCount(0)
    await expect(card.getByTestId('approval-object')).toHaveText(outside)
    await expect(card.getByTestId('approval-reason')).toHaveText('它不在这个任务的文件夹里。')
    await expect(card.getByTestId('approval-undo')).toHaveText('Tenon 没法替你撤回这次改动。')
    await expect(card.getByTestId('approval-allow')).toHaveText('允许（只这一次）⏎')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-deny').click()
    await expect(card).toHaveCount(0)
    expect(contentOf(outside)).toBe('v2 v2')
  } finally {
    await app.close()
  }
})

test('approval-card-look 验收 10 · presentation-r1 验收 3 / presentation-r1 不变量 1 / stream-progress 验收 23: a Bash that deletes a file asks on an irreversible card: ⏎ anywhere in it denies, only a click or Space on 「允许」 runs it, just this once (旧 216, acceptance 36)', async () => {
  test.setTimeout(120_000)
  const folders = makeFolderTree('irreversible', { 'ws/a.txt': 'alpha\n', 'ws/b.txt': 'beta\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  const a = join(ws, 'a.txt')
  const b = join(ws, 'b.txt')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(bashCall('toolu_1', 'rm a.txt')),
      callsReply(bashCall('toolu_2', 'rm a.txt')),
      callsReply(bashCall('toolu_3', 'rm a.txt')),
      // The Run the third answer opened: another delete, then the reply.
      callsReply(bashCall('toolu_4', 'rm b.txt')),
      textReply('Removed.'),
    ],
  })
  const server = fake
  const userData = makeUserDataDir('irreversible')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    const card = page.getByTestId('approval-card')
    /** The key of the call the card now up is for. */
    const waitingKey = async (): Promise<string> => (await waitingApproval(page)).callKey

    // ① ⏎ on 「允许」 denies.
    await send(page, 'delete a')
    await expect(card).toHaveCount(1)
    await expect(card.getByTestId('approval-title')).toHaveText('运行这条命令？')
    await expect(card.getByTestId('approval-object')).toHaveText('rm a.txt')
    await expect(card.getByTestId('approval-object-secondary')).toHaveText(ws)
    await expect(card.getByTestId('approval-reason')).toHaveCount(0)
    // The sentence of its own, and the buttons 「拒绝 ⏎ Esc」「允许」, the second with no key hint.
    await expect(card.getByTestId('approval-irreversible')).toHaveText('撤不回。')
    await expect(card.getByTestId('approval-deny')).toHaveText('拒绝⏎ Esc')
    await expect(card.getByTestId('approval-allow')).toHaveText('允许（只这一次）')
    await expect(card.getByTestId('approval-allow-keys')).toHaveCount(0)
    await expect(card.getByTestId('approval-scope')).toHaveCount(0)
    // No change to show: the command on the object line is the whole of it.
    await expect(card.getByTestId('approval-change-toggle')).toHaveCount(0)
    const pending = await waitingApproval(page)
    expect(pending.allowScope).toBe('once')
    expect(pending.card.target).toEqual({ type: 'command', command: 'rm a.txt', cwd: ws })
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    // Focus coming into the card from the message box under it reaches 「允许」 first, and lands
    // on 「拒绝」.
    await tabIntoCardFromComposer(page, card)
    await expect(card.getByTestId('approval-deny')).toBeFocused()
    // From the group's line, before it, too: Tab reaches 「拒绝」 first and it stays there.
    await tabIntoCardFromBefore(page.getByTestId('step-group-line').last(), card)
    await expect(card.getByTestId('approval-deny')).toBeFocused()
    const first = await waitingKey()
    // Moved inside the card, the focus stays on 「允许」; ⏎ there still denies.
    await page.keyboard.press('Tab')
    await expect(card.getByTestId('approval-allow')).toBeFocused()
    await page.keyboard.press('Enter')
    // Denied, the call did not run: its own row (the one call of its group), with the answer in
    // its details.
    await expect(await answeredLine(rowOf(page, first))).toHaveAttribute('data-outcome', 'denied')
    await expect(page.getByTestId('failure-card')).toHaveCount(0)
    expect(contentOf(a)).toBe('alpha\n')

    // ② ⏎ on the card itself denies.
    await send(page, 'delete a, please')
    await expect(card).toHaveCount(1)
    const second = await waitingKey()
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-title').click()
    await expect(card).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(await answeredLine(rowOf(page, second))).toHaveAttribute('data-outcome', 'denied')
    expect(contentOf(a)).toBe('alpha\n')
    expect(server.requests).toHaveLength(2)

    // ③ A click on 「允许」 runs it.
    await send(page, 'delete a, really')
    await expect(card).toHaveCount(1)
    const third = await waitingKey()
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    await expect.poll(() => contentOf(a)).toBeNull()

    // ④ Space on 「允许」 runs the next one. Its call joins the third's group (nothing was said
    // between them): opened, the third's row has the answer, and the fourth's row is the one the
    // card is for.
    await expect(card).toHaveCount(1)
    await expect(card.getByTestId('approval-object')).toHaveText('rm b.txt')
    await expect(card.getByTestId('approval-object-secondary')).toHaveText(ws)
    const fourth = await waitingKey()
    expect(fourth).not.toBe(third)
    await openStepGroups(page)
    await expect(await answeredLine(rowOf(page, third))).toHaveText(
      `已允许（只这一次） · 位于 ${ws}`,
    )
    const fourthRow = rowOf(page, fourth)
    await expect(fourthRow).toHaveAttribute('data-status', 'waiting')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await tabIntoCardFromComposer(page, card)
    await expect(card.getByTestId('approval-deny')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(card.getByTestId('approval-allow')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Removed.')
    expect(contentOf(b)).toBeNull()
    await expect(await answeredLine(fourthRow)).toHaveText(`已允许（只这一次） · 位于 ${ws}`)
    expect(server.requests).toHaveLength(5)
  } finally {
    await app.close()
  }
})

test('a Write card writes a right-to-left override in the file name as a visible \\u{202E}, character for character (旧 218, ②′)', async () => {
  const folders = makeFolderTree('write-rlo', { 'ws/keep.txt': 'keep\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  // Drawn as is, the override would turn the rest around: «reportexe.txt» reads as a text file.
  const file = join(ws, 'report‮txt.exe')
  fake = await startFakeAnthropic({ replies: [callsReply(writeCall('toolu_r', file, 'x\n'))] })
  const server = fake
  const userData = makeUserDataDir('write-rlo')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'write the report')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    const pending = await waitingApproval(page)
    expect(pending.card.target).toEqual({ type: 'path', path: file })
    const shown = await card.getByTestId('approval-object').textContent()
    expect(shown).toBe(join(ws, 'report\\u{202E}txt.exe'))
    // Character for character: every character of the requested path is on the line, and the one
    // a font does not draw is its escape; nothing else differs.
    expect(shown?.replaceAll('\\u{202E}', '‮')).toBe(file)
    expect(shown).not.toContain('‮')
    await openStepGroups(page)
    await expect(page.getByTestId('tool-row-line')).toHaveText(`Write ${shown ?? ''}`)
  } finally {
    await app.close()
  }
})

test('a round with a write allowed and reads after it shows one summary line, after its last Run, counting both Runs (旧 222 write half, acceptance 37)', async () => {
  const folders = makeFolderTree('write-summary', {
    'ws/a.txt': 'alpha\n',
    'ws/b.txt': 'beta\n',
    'ws/c.txt': 'gamma\n',
  })
  tree = folders
  const ws = join(folders.real, 'ws')
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      // Run 1: a read, then a write that pauses it.
      callsReply(
        readCall('toolu_a', join(ws, 'a.txt')),
        writeCall('toolu_w', join(ws, 'w.txt'), 'w\n'),
      ),
      // Run 2, opened by the answer: two more reads, then the reply, held open half way.
      callsReply(readCall('toolu_b', join(ws, 'b.txt')), readCall('toolu_c', join(ws, 'c.txt'))),
      {
        steps: [
          { type: 'text', text: 'All ' },
          { type: 'wait', until: hold.promise },
          { type: 'text', text: 'done.' },
        ],
        delayMs: 5,
      },
    ],
  })
  const server = fake
  const userData = makeUserDataDir('write-summary')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'read, write, read')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await waitingApproval(page)
    // Paused: no summary.
    await expect(page.getByTestId('turn-summary')).toHaveCount(0)

    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('All')
    // The four calls are one group across both Runs; opened, a row each.
    await expect(page.getByTestId('step-group')).toHaveCount(1)
    await openStepGroups(page)
    await expect(page.getByTestId('tool-row')).toHaveCount(4)
    // The second Run is still going: no summary yet.
    await expect(page.getByTestId('turn-summary')).toHaveCount(0)

    hold.resolve()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('All done.')
    const summary = page.getByTestId('turn-summary')
    await expect(summary).toHaveCount(1)
    // The write, over both Runs, under the round's last reply (the reads are the group's,
    // stream-progress 验收 18); 05 验收 33: the snapshotted write makes the round restorable.
    await expect(summary).toHaveText('Changed 1 file · Can be restored')
    await expect(
      page.getByTestId('assistant-message').last().getByTestId('turn-summary'),
    ).toHaveCount(1)
    expect(contentOf(join(ws, 'w.txt'))).toBe('w\n')
    expect(server.requests).toHaveLength(3)
  } finally {
    await app.close()
  }
})

/**
 * The hard-link baseline plan step 11 left for the Write executor (旧 51), updated by spec 05
 * (§硬链接、保护名单与选文件夹): `realpath` still cannot tell the two names apart, but a regular file
 * with more than one name is `sensitive: 'hardlink'` for Write, Edit and Delete, so it asks every
 * time, for this once only, and says why. One file under two names: an approved write still lands
 * in the outside file.
 */
test('05 验收 25: a hard link in the workspace to a file outside it asks every time as a file with another name; an approved write reaches the outside file (旧 51)', async () => {
  const folders = makeFolderTree('hard-link', {
    'ws/keep.txt': 'keep\n',
    'outside/secret.txt': 'outside-original\n',
  })
  tree = folders
  const ws = join(folders.real, 'ws')
  const outside = join(folders.real, 'outside', 'secret.txt')
  const linked = join(ws, 'linked.txt')
  linkSync(outside, linked)
  fake = await startFakeAnthropic({
    replies: [callsReply(writeCall('toolu_h', linked, 'written-through\n')), textReply('Written.')],
  })
  const server = fake
  const userData = makeUserDataDir('hard-link')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'write through the link')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    const pending = await waitingApproval(page)
    // Asked as a file with another name, for this once only, named by the link's own path.
    expect(pending.card.reason).toBe('sensitive-path')
    expect(pending.card.facts).toEqual({ path: linked, category: 'hardlink' })
    expect(pending.card.target).toEqual({ type: 'path', path: linked })
    expect(pending.allowScope).toBe('once')
    await expect(card.getByTestId('approval-reason')).toHaveText(
      '这个文件还有别的名字，改它会连带改到别处。',
    )
    // 05 验收 4、25: hard links never promise a snapshot.
    await expect(card.getByTestId('approval-undo')).toHaveText('Tenon 没法替你撤回这次改动。')
    await expect(card).not.toContainText('有快照，这一轮可以一键还原。')
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Written.')
    // One file under two names, written in place.
    expect(contentOf(outside)).toBe('written-through\n')
    expect(contentOf(linked)).toBe('written-through\n')
  } finally {
    await app.close()
  }
})

for (const locale of ['zh-CN', 'en'] as const) {
  test(`presentation-r1 验收 4: a Write through a linked workspace keeps the real path live and after restart (${locale})`, async () => {
    const folders = makeFolderTree('write-linked', { 'ws/notes/keep.txt': 'keep\n' })
    tree = folders
    const ws = join(folders.real, 'ws')
    const path = join(ws, 'notes', 'today.md')
    fake = await startFakeAnthropic({
      replies: [
        callsReply(
          writeCall('toolu_linked', join(folders.link, 'ws', 'notes', 'today.md'), 'today\n'),
        ),
        textReply('Written.'),
      ],
    })
    const userData = makeUserDataDir('write-linked')
    seedConfig(userData, { locale })
    const expected =
      locale === 'en' ? `Allowed (This session) · ${path}` : `已允许（本会话） · ${path}`
    const first = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(first.app, first.page, join(folders.link, 'ws'))
      await send(first.page, 'write today’s note')
      const card = first.page.getByTestId('approval-card')
      await expect(card.getByTestId('approval-object')).toHaveText(path)
      await openStepGroups(first.page)
      await expect(first.page.getByTestId('tool-row-line')).toHaveText(
        locale === 'en'
          ? `Write ${join(folders.link, 'ws', 'notes', 'today.md')}`
          : `写入 ${join(folders.link, 'ws', 'notes', 'today.md')}`,
      )
      await first.page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-allow').click()
      await expect(first.page.getByTestId('assistant-text').last()).toHaveText('Written.')
      await expect(await answeredLine(first.page.getByTestId('tool-row'))).toHaveText(expected)
      expect(contentOf(path)).toBe('today\n')
    } finally {
      await first.app.close()
    }
    const second = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await expect(await answeredLine(second.page.getByTestId('tool-row'))).toHaveText(expected)
      await expect(second.page.getByTestId('approval-card')).toHaveCount(0)
    } finally {
      await second.app.close()
    }
  })
}
