// Fake Anthropic emits nested Agent calls, child tool inputs and the parent handoff.
import { expectActions } from './helpers/approval-look.js'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { PAST_CLICK_GUARD_MS } from './helpers/navigation.js'
import { answeredLine, openStepGroups, openToolRow, rowOf } from './helpers/steps.js'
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

/** Parent Agent row -> forwarded child approval -> restart/deny -> next child approval -> handoff. */
test('approval-card-look 验收 1 · shell-chrome 验收 7、13 · presentation-r1 验收 4 / stream-progress 验收 23: a subtask card keeps its object when collapsed (live); its handoff survives restart', async () => {
  test.setTimeout(90_000)
  const folders = makeFolderTree('subagent', { 'ws/context.txt': 'parent context' })
  const deniedPath = join(folders.real, 'ws', 'denied.txt')
  const allowedPath = join(folders.real, 'ws', 'allowed.txt')
  const prompt = 'Prepare two small files and report back.'
  const fake = await startFakeAnthropic({
    replies: [
      callsReply(
        {
          type: 'tool_use',
          id: 'toolu_agent',
          name: 'Agent',
          input: { description: 'Prepare project notes', prompt },
        },
        readCall('toolu_parent_read', join(folders.real, 'ws', 'context.txt')),
      ),
      callsReply(writeCall('toolu_child_denied', deniedPath, 'declined child content')),
      callsReply(writeCall('toolu_child_allowed', allowedPath, 'approved child content')),
      textReply('Child handoff with control \u202E marker.'),
      textReply('Parent received the handoff.'),
    ],
  })
  const userData = makeUserDataDir('subagent')
  seedConfig(userData, { locale: 'en' })
  let anchor = ''
  let firstRequest = ''
  try {
    const first = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(first.app, first.page, join(folders.real, 'ws'))
      await send(first.page, 'Delegate the file preparation.')
      const card = first.page.getByTestId('approval-card')
      await expect(card).toBeVisible()
      const pending = await waitingApproval(first.page)
      anchor = pending.anchorCallKey
      firstRequest = pending.card.requestId
      expect(pending.callKey).not.toBe(anchor)
      const root = first.page.locator('[data-testid=session-row][aria-current=page]')
      await expect(root.getByTestId('session-row-waiting')).toHaveCount(1)
      await expect(root).not.toHaveAttribute('data-session-id', pending.card.sessionId)
      await expect(first.page.getByTestId('session-row-waiting')).toHaveCount(1)
      const slot = (await first.page.getByTestId('composer-card').boundingBox())!
      const composer = (await first.page.getByTestId('composer').boundingBox())!
      expect(slot.x).toBe(composer.x)
      expect(slot.width).toBe(composer.width)
      expect(composer.y - (slot.y + slot.height)).toBe(8)
      await expect(card).toHaveCSS('border-radius', '14px')
      await expect(card).toHaveCSS('padding', '12px 12px 12px 16px')
      await expect(card.page().getByTestId('composer-card')).toHaveCSS('border-radius', '14px')
      expect(slot.width).toBeLessThanOrEqual(768)
      await expect(card).toHaveCSS('padding-left', '16px')
      // The Agent call is the one waiting; the Read behind it is queued, so the group draws one row.
      // The card is above the composer, like any (stream-progress 验收 12、13); the queued Read shows
      // nowhere.
      const group = first.page.getByTestId('step-group')
      await expect(group).toHaveAttribute('data-state', 'waiting')
      await openStepGroups(first.page)
      const parent = rowOf(first.page, anchor)
      await expect(parent.getByTestId('tool-row-line')).toContainText('Prepare project notes')
      await expect(first.page.getByTestId('tool-row')).toHaveCount(1)
      await expect(
        first.page.getByTestId('composer-card').getByTestId('approval-card'),
      ).toBeVisible()
      await expect(group.getByTestId('approval-card')).toHaveCount(0)
      await expect(first.page.getByTestId('approval-queued-row')).toHaveCount(0)
      await card.getByTestId('approval-change-toggle').click()
      await expect(card.getByTestId('approval-change-text')).toHaveText('declined child content')
      expect(fake.requests).toHaveLength(2)
    } finally {
      await first.app.close()
    }

    const second = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      const page = second.page
      const card = page.getByTestId('approval-card')
      await expect(card).toBeVisible()
      expect((await waitingApproval(page)).card.requestId).toBe(firstRequest)
      await expect(page.getByTestId('step-group')).toHaveAttribute('data-state', 'waiting')
      // After a restart, in the same place.
      await expect(page.getByTestId('composer-card').getByTestId('approval-card')).toBeVisible()
      const slot = (await page.getByTestId('composer-card').boundingBox())!
      const composer = (await page.getByTestId('composer').boundingBox())!
      expect(slot.width).toBe(composer.width)
      expect(composer.y - (slot.y + slot.height)).toBe(8)
      await expect(card).toHaveCSS('border-radius', '14px')
      await expect(card).toHaveCSS('padding', '12px 12px 12px 16px')
      await expect(card.page().getByTestId('composer-card')).toHaveCSS('border-radius', '14px')
      expect(slot.width).toBeLessThanOrEqual(768)
      await expect(card.getByTestId('approval-allow')).toHaveText('Allow (This subtask)⏎')
      await openStepGroups(page)
      const parent = rowOf(page, anchor)
      await card.getByTestId('approval-change-toggle').click()
      await expect(card.getByTestId('approval-change-text')).toHaveText('declined child content')
      await page.waitForTimeout(600)
      await card.getByTestId('approval-deny').click()
      await expect
        .poll(async () => (await waitingApproval(page)).card.requestId)
        .not.toBe(firstRequest)
      await expect(card).toBeVisible()
      await card.getByTestId('approval-change-toggle').click()
      await expect(card.getByTestId('approval-change-text')).toHaveText('approved child content')
      expect(existsSync(deniedPath)).toBe(false)
      expect(fake.requests).toHaveLength(3)
      // The answer is in the Agent call's details, which a click opens.
      const denied = await answeredLine(parent)
      await expect(denied).toHaveText(`Denied${deniedPath}`)
      await expect(denied).not.toContainText('this round stops here')
      await page.waitForTimeout(600)
      await card.getByTestId('approval-allow').click()
      await expect(page.getByTestId('assistant-text').last()).toHaveText(
        'Parent received the handoff.',
      )
      expect(readFileSync(allowedPath, 'utf8')).toBe('approved child content')
      await expect(await answeredLine(parent)).toHaveText(`Allowed (This subtask)${allowedPath}`)
      await expect(parent.getByTestId('tool-row-details')).toContainText(prompt)
      await expect(parent.getByTestId('tool-row-details')).toContainText(
        'Child handoff with control \\u{202E} marker.',
      )
      await expect(page.getByTestId('approval-card')).toHaveCount(0)
    } finally {
      await second.app.close()
    }

    const third = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      // The Agent call and the Read after it are one finished group, closed: opened, the Agent row.
      await openStepGroups(third.page)
      const parent = rowOf(third.page, anchor)
      await expect(parent).toBeVisible()
      await openToolRow(parent)
      await expect(parent.getByTestId('tool-row-details')).toContainText(prompt)
      await expect(parent.getByTestId('tool-row-details')).toContainText(
        'Child handoff with control \\u{202E} marker.',
      )
      await expect(third.page.getByTestId('approval-card')).toHaveCount(0)
    } finally {
      await third.app.close()
    }
  } finally {
    await fake.close()
    folders.dispose()
  }
})

for (const locale of ['en', 'zh-CN'] as const) {
  test(`approval-card-look 验收 9: 子任务和子任务域名的实际待批期限 (${locale})`, async () => {
    const folders = makeFolderTree('subagent-scopes', { 'ws/keep.txt': 'fixture' })
    const workspace = join(folders.real, 'ws')
    const write = join(workspace, 'draft.txt')
    const url = 'https://example.test/notes?q=fixture'
    const fake = await startFakeAnthropic({
      replies: [
        callsReply({
          type: 'tool_use',
          id: 'scope_agent',
          name: 'Agent',
          input: {
            description: 'Check two actions',
            prompt: 'Check the write and fetch requests.',
          },
        }),
        callsReply(writeCall('scope_write', write, 'draft')),
        callsReply({ type: 'tool_use', id: 'scope_url', name: 'WebFetch', input: { url } }),
        textReply('Child finished.'),
        textReply('Parent finished.'),
      ],
    })
    const userData = makeUserDataDir('subagent-scopes')
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(app, page, workspace)
      await send(page, 'Check both approval scopes in the child.')
      const card = page.getByTestId('approval-card')
      await expect(card.getByTestId('approval-object')).toHaveText(write)
      const first = await waitingApproval(page)
      await expectActions(card)
      expect(first.allowScope).toBe('session')
      expect(first.callKey).not.toBe(first.anchorCallKey)
      await expect(card.getByTestId('approval-allow')).toHaveText(
        locale === 'en' ? 'Allow (This subtask)⏎' : '允许（本次子任务）⏎',
      )
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-deny').click()

      await expect(card.getByTestId('approval-object')).toHaveText(url)
      const second = await waitingApproval(page)
      await expectActions(card)
      expect(second.allowScope).toBe('session')
      expect(second.callKey).not.toBe(second.anchorCallKey)
      expect(second.card.sessionId).toBe(first.card.sessionId)
      await expect(card.getByTestId('approval-allow')).toHaveText(
        locale === 'en' ? 'Allow (This domain, this subtask)⏎' : '允许（本次子任务里这个域名）⏎',
      )
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-deny').click()
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Parent finished.')
      expect(existsSync(write)).toBe(false)
    } finally {
      await app.close()
      await fake.close()
      folders.dispose()
    }
  })
}

// H9 for everyone (Revisions 31, owner 2026-10-01): a long handoff is the spill file's alone.
test('a long handoff shows only its start when expanded, and says where the full text is, after a restart too', async () => {
  test.setTimeout(90_000)
  const folders = makeFolderTree('subagent-long', { 'ws/context.txt': 'parent context' })
  const reply = 'child evidence line '.repeat(2400)
  const start = reply.slice(0, 2000)
  const note =
    'Too long to keep here in full, so this is only the start. The full text is in a file Tenon saved for this session, which the model can read.'
  const fake = await startFakeAnthropic({
    replies: [
      callsReply({
        type: 'tool_use',
        id: 'toolu_agent',
        name: 'Agent',
        input: { description: 'Collect the evidence', prompt: 'Collect it all.' },
      }),
      textReply(reply),
      textReply('Parent read the handoff.'),
    ],
  })
  const userData = makeUserDataDir('subagent-long')
  seedConfig(userData, { locale: 'en' })
  const expanded = async (page: Page) => {
    const row = page.getByTestId('tool-row').filter({ hasText: 'Collect the evidence' })
    await row.getByTestId('tool-row-line').click()
    await expect(row.getByTestId('tool-row-preview')).toHaveText(note)
    // The output is the reply's start, not the model's English note with the file's path.
    expect(await row.getByTestId('tool-row-details').locator('pre').nth(1).textContent()).toBe(
      start,
    )
  }
  try {
    const first = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(first.app, first.page, join(folders.real, 'ws'))
      await send(first.page, 'Delegate the evidence collection.')
      await expect(first.page.getByTestId('assistant-text').last()).toHaveText(
        'Parent read the handoff.',
      )
      await expanded(first.page)
    } finally {
      await first.app.close()
    }
    const facts = tapeFacts(userData)
    const [result] = named(facts, 'tool/result')
    expect(result?.payload['handoff']).toMatchObject({ finalReply: start, preview: 'spilled' })
    // Only the child's own assistant message holds the reply; no tool result does.
    expect(
      facts.filter((fact) => JSON.stringify(fact.payload).includes(reply)).map((f) => f.name),
    ).toEqual(['message/assistant'])

    const again = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await expanded(again.page)
    } finally {
      await again.app.close()
    }
  } finally {
    await fake.close()
    folders.dispose()
  }
})

test('presentation-r1 验收 7: a subtask’s Write is counted on the parent’s settlement line (stream-progress 验收 18)', async () => {
  const folders = makeFolderTree('subagent-summary', { 'ws/a.txt': 'context' })
  const ws = join(folders.real, 'ws')
  const file = join(ws, 'a.txt')
  const output = join(ws, 'child.txt')
  const fake = await startFakeAnthropic({
    replies: [
      callsReply(
        {
          type: 'tool_use',
          id: 'toolu_agent',
          name: 'Agent',
          input: { description: 'Write a note', prompt: 'Write the note.' },
        },
        readCall('toolu_parent', file),
      ),
      callsReply(
        writeCall('toolu_child_write', output, 'child note'),
        readCall('toolu_child_read', file),
      ),
      textReply('Child finished.'),
      textReply('Parent finished.'),
    ],
  })
  const userData = makeUserDataDir('subagent-summary')
  seedConfig(userData, { locale: 'zh-CN' })
  try {
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(app, page, ws)
      await send(page, 'Delegate the note.')
      const card = page.getByTestId('approval-card')
      await expect(card).toBeVisible()
      await waitingApproval(page)
      await page.waitForTimeout(600)
      await card.getByTestId('approval-allow').click()
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Parent finished.')
      // 05 验收 33: the child's snapshotted Write makes the parent's round restorable.
      await expect(page.getByTestId('turn-summary')).toHaveText('改了 1 个文件 · 可还原')
      expect(readFileSync(output, 'utf8')).toBe('child note')
      expect(fake.unscripted).toBe(0)
    } finally {
      await app.close()
    }
  } finally {
    await fake.close()
    folders.dispose()
  }
})
