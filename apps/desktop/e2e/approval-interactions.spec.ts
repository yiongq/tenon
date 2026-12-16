/**
 * Fake Anthropic emits calls to the local echo server or two workspace writes. The connector
 * boundary cases replay approval.current with an absent server and irreversible requests.
 * approval.respond records each decision and returns stale until the last card, then applied.
 * No synthetic request is executed. The ordinary calls use real approvals and the local Tape.
 */
import { join } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import { expectReadable } from './helpers/approval-look.js'
import { connected, stdioConfig } from './helpers/connectors.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { PAST_CLICK_GUARD_MS } from './helpers/navigation.js'
import { tabIntoCardFromComposer } from './helpers/steps.js'
import { named, tapeFacts } from './helpers/tape.js'
import { expect, test } from './helpers/test.js'
import {
  callsReply,
  makeFolderTree,
  providerEnv,
  readCall,
  send,
  startTask,
  textReply,
  waitingApproval,
  writeCall,
} from './helpers/tools.js'
import type { CurrentApproval } from './helpers/tools.js'

const recipient = 'only@example.test'
const nine = { sender: 'fixture', a: 1, b: 2, c: 3, d: 4, recipient, last: 'end-of-input' }
const echo = (id: string, input: Record<string, unknown>) =>
  callsReply({ type: 'tool_use', id, name: 'notes__echo', input })

async function replayIrreversible(app: ElectronApplication, pending: CurrentApproval) {
  const request = (id: string) => ({
    ...pending,
    card: {
      ...pending.card,
      requestId: pending.card.requestId + '-' + id,
      target: { type: 'tool', serverId: 'removed', toolName: 'send · email__now' },
      reason: 'interaction-required',
      reversibility: 'irreversible',
    },
  })
  const requests = ['card', 'allow', 'deny', 'escape', 'space', 'click'].map(request)
  await app.evaluate(({ BrowserWindow, ipcMain }, queue) => {
    const routes = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
      string,
      (...args: unknown[]) => unknown
    >
    const responses: Array<{ requestId: string; decision: string }> = []
    const state = globalThis as { actions?: typeof responses }
    state.actions = responses
    routes.set('approval.current', () => ({ ok: true, data: queue[responses.length] ?? null }))
    routes.set('approval.respond', (_event, arg) => {
      const { requestId, decision } = arg as (typeof responses)[number]
      responses.push({ requestId, decision })
      return { ok: true, data: { status: responses.length === queue.length ? 'applied' : 'stale' } }
    })
    BrowserWindow.getAllWindows()[0]!.webContents.send('confirm.request', queue[0]!.card)
  }, requests)
  return async () => app.evaluate(() => (globalThis as { actions?: unknown[] }).actions)
}

test('approval-card-look 验收 7、10: 连接器身份、短与九行参数、不可逆连接器的键鼠答复', async () => {
  const tree = makeFolderTree('connector-approval', { 'ws/file': 'test' })
  const fake = await startFakeAnthropic({
    replies: [
      echo('first', { message: '<b>hi\u202ethere</b>' }),
      textReply('First call done.'),
      echo('second', nine),
      echo('third', { message: 'fixture' }),
      textReply('Third call done.'),
      echo('fourth', { message: 'fixture' }),
      textReply('Fourth call done.'),
      echo('last', nine),
    ],
  })
  const userData = makeUserDataDir('connector-approval')
  seedConfig(userData, { locale: 'zh-CN', mcpServers: [stdioConfig()] })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, join(tree.real, 'ws'))
    await connected(page)
    const card = page.getByTestId('approval-card')
    const allow = card.getByTestId('approval-allow')
    const deny = card.getByTestId('approval-deny')
    const text = card.getByTestId('approval-change-text')
    const request = async (name: string) => {
      await send(page, name)
      await expect(card.getByTestId('approval-server')).toHaveText('Notes fixture')
      const pending = await waitingApproval(page)
      await expect(card).toHaveAttribute('data-request-id', pending.card.requestId)
      expect(pending.allowScope).toBe('once')
      await expect(card.getByTestId('approval-title')).toHaveText('使用这个连接器工具？')
      await expect(card.getByTestId('approval-change-toggle')).toHaveCount(0)
      await expect(card.getByTestId('clamp-toggle')).toHaveCount(0)
      await expect(allow).toHaveText('允许（只这一次）⏎')
      await expect(text).toBeVisible()
      await tabIntoCardFromComposer(page, card)
      await expect(allow).toBeFocused()
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      return pending
    }
    const applied = async (pending: CurrentApproval, result: string) => {
      await expect(page.getByTestId('assistant-text').last()).toHaveText(result)
      expect(named(tapeFacts(userData), 'tool/approval_resolved')).toContainEqual(
        expect.objectContaining({
          payload: expect.objectContaining({
            decisionKey: pending.card.requestId,
            grant: expect.objectContaining({ scope: 'once' }),
          }),
        }),
      )
    }
    const first = await request('short input')
    await expect(text).toContainText('<b>hi\\u{202E}there</b>')
    await expect(text.locator('b')).toHaveCount(0)
    await expectReadable(text, 'there</b>')
    await page.keyboard.press('Enter')
    await applied(first, 'First call done.')
    const second = await request('nine lines')
    expect((await text.textContent())?.split('\n')).toHaveLength(9)
    await expectReadable(text, recipient)
    await expectReadable(text, 'end-of-input')
    await page.keyboard.press('Escape')
    await expect(card).toHaveCount(0)
    expect(named(tapeFacts(userData), 'tool/approval_resolved').at(-1)?.payload).toMatchObject({
      decisionKey: second.card.requestId,
      outcome: 'denied',
    })
    const third = await request('space')
    await page.keyboard.press('Space')
    await applied(third, 'Third call done.')
    const fourth = await request('click')
    await allow.click()
    await applied(fourth, 'Fourth call done.')
    const last = await request('irreversible')
    const answers = await replayIrreversible(app, last)
    const expected: Array<{ requestId: string; decision: string }> = []
    const answer = async (id: string, decision: string, act: () => Promise<void>) => {
      const requestId = last.card.requestId + '-' + id
      await expect(card).toHaveAttribute('data-request-id', requestId)
      await expect(card.getByTestId('approval-object')).toHaveText('removed')
      await expect(card.getByTestId('approval-object-secondary')).toHaveText('send · email__now')
      await expect(card.getByTestId('approval-server')).toHaveText('removed')
      await expect(card.getByTestId('approval-reason')).toHaveText('这个连接器要求你亲自确认。')
      await expect(card.getByTestId('approval-irreversible')).toHaveText('撤不回。')
      await expect(allow).toHaveText('允许（只这一次）')
      await expect(text).toContainText(recipient)
      await tabIntoCardFromComposer(page, card)
      await expect(deny).toBeFocused()
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await act()
      expected.push({ requestId, decision })
      await expect.poll(answers).toEqual(expected)
    }
    await answer('card', 'deny', async () => {
      await card.getByTestId('approval-title').click()
      await expect(card).toBeFocused()
      await page.keyboard.press('Enter')
    })
    await answer('allow', 'deny', () => allow.press('Enter'))
    await answer('deny', 'deny', () => deny.press('Enter'))
    await answer('escape', 'deny', () => allow.press('Escape'))
    await answer('space', 'allow', () => allow.press('Space'))
    await answer('click', 'allow', () => allow.click())
    await expect(card).toHaveCount(0)
    expect(fake.requests).toHaveLength(8)
  } finally {
    await app.close()
    await fake.close()
    tree.dispose()
  }
})

async function clickAtGuard(page: Page, userData: string, ids: string[]) {
  const card = page.getByTestId('approval-card')
  await expect(card).toBeVisible()
  const pending = await waitingApproval(page)
  await expect(card).toHaveAttribute('data-request-id', pending.card.requestId)
  await expect(page.getByTestId('composer-input')).toBeFocused()
  const click = () =>
    card.getByTestId('approval-allow').evaluate((el) => (el as HTMLButtonElement).click())
  const resolved = () =>
    named(tapeFacts(userData), 'tool/approval_resolved').map((f) => f.payload['decisionKey'])
  await page.clock.fastForward(399)
  await click()
  await page.evaluate(
    (sessionId) => window.tenon.invoke('approval.current', { sessionId }),
    pending.card.sessionId,
  )
  expect(resolved()).toEqual(ids)
  await page.clock.fastForward(1)
  await click()
  ids.push(pending.card.requestId)
  await expect.poll(resolved).toEqual(ids)
}

test('approval-card-look 验收 11: 首张与排队换卡各守 399/400ms，答完焦点回输入框', async () => {
  const tree = makeFolderTree('approval-guard', { 'ws/file': 'test' })
  const workspace = join(tree.real, 'ws')
  const fake = await startFakeAnthropic({
    replies: [
      callsReply(
        writeCall('first', join(workspace, 'first.txt'), 'one'),
        writeCall('second', join(workspace, 'second.txt'), 'two'),
      ),
      textReply('Both written.'),
    ],
  })
  const userData = makeUserDataDir('approval-guard')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, workspace)
    const start = new Date()
    await page.clock.install({ time: start })
    await page.clock.pauseAt(new Date(start.getTime() + 60_000))
    const ids: string[] = []
    await send(page, 'write both files')
    const card = page.getByTestId('approval-card')
    await expect(card.getByTestId('approval-object')).toHaveText(join(workspace, 'first.txt'))
    await clickAtGuard(page, userData, ids)
    await expect(card.getByTestId('approval-object')).toHaveText(join(workspace, 'second.txt'))
    await clickAtGuard(page, userData, ids)
    await expect(card).toHaveCount(0)
    await expect(page.getByTestId('composer-input')).toBeFocused()
    expect(new Set(ids).size).toBe(2)
  } finally {
    await app.close()
    await fake.close()
    tree.dispose()
  }
})

for (const locale of ['zh-CN', 'en'] as const) {
  test(`approval-card-look 验收 1、12: 卡、横幅、输入框顺序与拒绝后的单步及组摘要间距 (${locale})`, async () => {
    const tree = makeFolderTree('approval-summary', { 'ws/a': 'one', 'outside/b': 'two' })
    const outside = join(tree.real, 'outside', 'b')
    const fake = await startFakeAnthropic({
      replies: [
        callsReply(readCall('single', outside)),
        callsReply(readCall('denied', outside), readCall('queued', join(tree.real, 'ws', 'a'))),
      ],
    })
    const userData = makeUserDataDir('approval-summary')
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(app, page, join(tree.real, 'ws'))
      await page.getByTestId('approval-mode-trigger').click()
      await page.getByTestId('approval-mode-auto').click()
      await page.getByTestId('auto-notice-dismiss').click()
      const shell = page.getByTestId('composer-card')
      const decline = async () => {
        await expect(shell).toBeVisible()
        await page.waitForTimeout(PAST_CLICK_GUARD_MS)
        await shell.getByTestId('approval-deny').click()
        await expect(shell).toHaveCount(0)
      }
      await send(page, 'read one')
      await expect(shell).toBeVisible()
      const frame = (await shell.boundingBox())!
      const banner = (await page.getByTestId('auto-banner').boundingBox())!
      const composer = (await page.getByTestId('composer').boundingBox())!
      expect(frame.width).toBe(composer.width)
      expect(banner.y - frame.y - frame.height).toBeCloseTo(8, 0)
      expect(banner.y + banner.height).toBeLessThanOrEqual(composer.y)
      await decline()
      const zh = locale === 'zh-CN'
      const prefix = zh ? '没执行：读取 ' : 'Not run: Read '
      const single = page.getByTestId('tool-row-line').first()
      await expect(single).toHaveText(prefix + outside)
      await send(page, 'read two')
      await decline()
      const group = page.getByTestId('step-group-summary').last()
      await expect(group).toHaveText(
        prefix + outside + (zh ? '，还有 1 步没执行' : ', 1 more step not run'),
      )
      // Compare the last prefix glyph with the first action glyph, including a natural space in English.
      const gap = async (line: typeof single) =>
        line.evaluate(
          (el, lead) => {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
            const rects: DOMRect[] = []
            const range = document.createRange()
            for (
              let node = walker.nextNode();
              node && rects.length <= lead.length;
              node = walker.nextNode()
            ) {
              for (
                let index = 0;
                index < (node.textContent?.length ?? 0) && rects.length <= lead.length;
                index++
              ) {
                range.setStart(node, index)
                range.setEnd(node, index + 1)
                rects.push(range.getBoundingClientRect())
              }
            }
            return {
              copy: el.textContent?.slice(0, lead.length),
              gap: rects[lead.length]!.left - rects[lead.length - 1]!.right,
            }
          },
          zh ? '没执行：' : 'Not run: ',
        )
      const first = await gap(single)
      const summary = await gap(group)
      expect(first.copy).toBe(zh ? '没执行：' : 'Not run: ')
      expect(summary.copy).toBe(first.copy)
      expect(Math.abs(first.gap)).toBeLessThan(1)
      expect(Math.abs(summary.gap)).toBeLessThan(1)
      expect(fake.requests).toHaveLength(2)
    } finally {
      await app.close()
      await fake.close()
      tree.dispose()
    }
  })
}
