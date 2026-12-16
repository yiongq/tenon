// Fake Anthropic resends the same command. The sandbox seam reports a blocked host or unavailable isolation.
import { expectActions, tokenColor } from './helpers/approval-look.js'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import Database from 'better-sqlite3'
import type { TapeEntry } from '@tenon-app/kernel'
import type { Page } from '@playwright/test'
import { sandboxDomainHosts } from '../../../packages/kernel/src/permission/sandbox-release.js'
import { messageBodies, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import { test, expect } from './helpers/test.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { closeSettings } from './helpers/connectors.js'
import { PAST_CLICK_GUARD_MS } from './helpers/navigation.js'
import { answeredLine, openStepGroups } from './helpers/steps.js'
import {
  bashCall,
  callsReply,
  makeFolderTree,
  providerEnv,
  send,
  startTask,
  textReply,
  waitingApproval,
} from './helpers/tools.js'

/** Read only this test's personal Tape, independently of the renderer's projection. */
function sandboxFacts(userData: string, name: string): Record<string, unknown>[] {
  const db = new Database(join(dirname(configPathIn(userData)), 'sessions.db'), {
    readonly: true,
    fileMustExist: true,
  })
  try {
    const rows = db
      .prepare(
        'SELECT payload_json FROM tape_entry WHERE tenant_id = ? AND name = ? ORDER BY entry_id',
      )
      .all('personal', name) as Array<{ payload_json: string }>
    return rows.map((row) => JSON.parse(row.payload_json) as Record<string, unknown>)
  } finally {
    db.close()
  }
}

/** The same persisted session entries the kernel reads when supplying beforeWrap's hosts. */
function sessionEntries(userData: string, sessionId: string): TapeEntry[] {
  const db = new Database(join(dirname(configPathIn(userData)), 'sessions.db'), {
    readonly: true,
    fileMustExist: true,
  })
  try {
    const rows = db
      .prepare(
        `SELECT tenant_id AS tenantId, session_id AS sessionId, entry_id AS entryId,
          incarnation_id AS incarnationId, kind, name, source_type AS sourceType,
          source_id AS sourceId, source_seq AS sourceSeq, provenance_key AS provenanceKey,
          payload_json AS payload, meta_json AS meta, created_at AS createdAt,
          content_hash AS contentHash, prev_hash AS prevHash, entry_hash AS entryHash,
          hash_ver AS hashVer
        FROM tape_entry WHERE tenant_id = ? AND session_id = ? ORDER BY entry_id`,
      )
      .all('personal', sessionId) as Array<
      Omit<TapeEntry, 'payload' | 'meta'> & {
        payload: string
        meta: string
      }
    >
    return rows.map((row) =>
      Object.assign(row, {
        payload: JSON.parse(row.payload) as Record<string, unknown>,
        meta: JSON.parse(row.meta) as Record<string, unknown>,
      }),
    )
  } finally {
    db.close()
  }
}

async function allowCommand(page: Page) {
  await expect(page.getByTestId('approval-card')).toBeVisible()
  await page.waitForTimeout(PAST_CLICK_GUARD_MS)
  await page.getByTestId('approval-allow').click()
  await expect(page.getByTestId('approval-card')).toHaveCount(0)
}

async function openPermissions(page: Page) {
  await page.getByTestId('account-row').click()
  await page.getByTestId('account-permissions').click()
  await expect(page.getByTestId('sandbox-pane')).toBeVisible()
}
function savedSettings(userData: string): unknown {
  return (JSON.parse(readFileSync(configPathIn(userData), 'utf8')) as { sandbox: unknown }).sandbox
}

for (const locale of ['zh-CN', 'en'] as const) {
  test(`settings-pages 验收 9、10、11、12、04 验收 30: permissions pane validates, saves and restores command settings (${locale})`, async () => {
    const userData = makeUserDataDir('sandbox-settings')
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({ userData })
    try {
      await openPermissions(page)
      const pane = page.getByTestId('sandbox-pane')
      await expect(page.getByTestId('provider-settings').getByRole('tab')).toHaveCount(3)
      await expect(page.getByTestId('settings-permissions')).toHaveText(
        locale === 'zh-CN' ? '权限与网络' : 'Permissions & network',
      )
      const status = page.getByTestId('sandbox-status')
      await expect(status).toHaveCount(1)
      await expect(status.locator('summary')).toContainText(
        locale === 'zh-CN' ? '沙箱已生效' : 'Sandbox active',
      )
      await expect(status).toContainText(
        locale === 'zh-CN' ? '这是测试接缝' : 'This is a test seam',
      )
      await expect(status).not.toHaveAttribute('open', '')
      await status.locator('summary').click()
      await expect(status).toContainText('fake')
      const input = page.getByTestId('sandbox-domain-input')
      await input.fill('*.com')
      await input.press('Enter')
      await expect(pane.getByRole('alert')).toHaveText(
        locale === 'zh-CN'
          ? '第 1 条地址无效，请检查写法。'
          : 'Address 1 is invalid. Check its format.',
      )
      await expect(input).toHaveValue('*.com')
      await expect(input).toBeEnabled()
      await input.fill('EXAMPLE.COM')
      await input.press('Enter')
      await expect(pane.getByRole('alert')).toHaveCount(0)
      await expect(page.getByTestId('sandbox-domain')).toContainText('example.com')
      await expect(input).toHaveValue('')
      await input.fill('localhost:3000')
      await input.press('Enter')
      const local = page.getByTestId('sandbox-domain').filter({ hasText: 'localhost:3000' })
      const proxy =
        locale === 'zh-CN' ? /只对走代理的客户端有效/ : /only for clients using the proxy/
      await expect(local).toContainText(proxy)
      await expect(local.getByRole('button')).toHaveAccessibleDescription(proxy)
      await page
        .getByTestId('sandbox-domain')
        .filter({ hasText: 'example.com' })
        .getByRole('button')
        .click()
      await expect(page.getByTestId('sandbox-domain')).toHaveCount(1)
      const preset = page.getByTestId('sandbox-preset')
      await expect(preset).not.toHaveAttribute('open', '')
      await preset.locator('summary').click()
      await expect(preset).toContainText('registry.npmjs.org')
      await expect(preset).toContainText(
        locale === 'zh-CN' ? '同时接受 npm 发布' : 'also accepts npm publishing',
      )
      await expect(preset).toContainText('sandbox-cache')
      // Controlled inputs follow the saved view, so a click shows once the save round-trips.
      await page.getByTestId('sandbox-package-managers').click()
      await expect(page.getByTestId('sandbox-package-managers')).toBeChecked()
      const advanced = page.getByTestId('sandbox-advanced')
      await expect(advanced).not.toHaveAttribute('open', '')
      await expect(pane.getByRole('combobox')).toHaveCount(0)
      await advanced.locator('summary').click()
      await expect(advanced.getByRole('radio')).toHaveCount(2)
      await advanced.locator('input[value="read-only"]').click()
      await expect(advanced.locator('input[value="read-only"]')).toBeChecked()
      await expect
        .poll(() => savedSettings(userData))
        .toEqual({
          profile: 'read-only',
          allowedDomains: ['localhost:3000'],
          packageManagers: true,
        })
      // A change pushed from outside this pane must update its controlled inputs too.
      const changed = await page.evaluate(() =>
        window.tenon.invoke('sandbox.setSettings', { profile: 'workspace-write' }),
      )
      expect(changed).toEqual({ ok: true, data: { ok: true } })
      await expect(advanced.locator('input[value="workspace-write"]')).toBeChecked()
      await advanced.locator('input[value="read-only"]').click()
      await expect(advanced.locator('input[value="read-only"]')).toBeChecked()
      await closeSettings(page)
      // The location hash must open the new pane directly, as it does the existing sections.
      await page.evaluate(() => {
        window.location.hash = '#settings/permissions'
      })
      await expect(page.getByTestId('sandbox-pane')).toBeVisible()
      await expect(page.getByTestId('sandbox-package-managers')).toBeChecked()
    } finally {
      await app.close()
    }
    const relaunched = await launchTenon({ userData })
    try {
      await openPermissions(relaunched.page)
      await expect(relaunched.page.getByTestId('sandbox-package-managers')).toBeChecked()
      await expect(relaunched.page.getByTestId('sandbox-domain')).toContainText('localhost:3000')
      await relaunched.page.getByTestId('sandbox-advanced').locator('summary').click()
      await expect(
        relaunched.page.locator('input[name="sandbox-profile"][value="read-only"]'),
      ).toBeChecked()
      await expect
        .poll(() => savedSettings(userData))
        .toEqual({
          profile: 'read-only',
          allowedDomains: ['localhost:3000'],
          packageManagers: true,
        })
    } finally {
      await relaunched.app.close()
    }
  })
}

test('04 验收 30: off seam shows an unavailable reason and keeps the fix behind the expander', async () => {
  const userData = makeUserDataDir('sandbox-settings-off')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: { TENON_TEST_SANDBOX: 'off' } })
  try {
    await openPermissions(page)
    const status = page.getByTestId('sandbox-status')
    await expect(status.locator('summary')).toContainText('Sandbox unavailable')
    await expect(status.locator('summary')).toContainText('This is a test seam')
    await expect(page.getByTestId('sandbox-reason-test-seam')).toBeHidden()
    await status.locator('summary').click()
    await expect(page.getByTestId('sandbox-reason-test-seam')).toContainText(
      'TENON_TEST_SANDBOX removed',
    )
    await expect(page.getByTestId('sandbox-reason-test-seam')).toContainText('off')
  } finally {
    await app.close()
  }
})

const workspaceCommand =
  "printf 'run\\n' >> runs.txt; printf ran; : tenon-test-blocked:registry.example.test"

for (const locale of ['zh-CN', 'en'] as const) {
  test(`approval-card-look 验收 4、9 · 04 验收 18 (e2e): with \`off\`, a command card shows the unavailable line (${locale})`, async () => {
    const tree = makeFolderTree('sandbox-off-card', { 'ws/keep.txt': 'keep' })
    const fake = await startFakeAnthropic({
      replies: [
        callsReply(bashCall('off_command', 'printf off')),
        callsReply(bashCall('off_command_allowed', workspaceCommand)),
        textReply('Finished.'),
      ],
    })
    const userData = makeUserDataDir('sandbox-off-card')
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({
      userData,
      env: { ...providerEnv(fake.baseURL), TENON_TEST_SANDBOX: 'off' },
    })
    try {
      await startTask(app, page, join(tree.real, 'ws'))
      await send(page, 'run the command')
      const pending = await waitingApproval(page)
      expect(pending.card.reason).toBe('command')
      expect(pending.card.facts).toEqual({
        command: 'printf off',
        cwd: join(tree.real, 'ws'),
        sandbox: 'unavailable',
      })
      expect(pending.allowScope).toBe('session')
      await expect(page.getByTestId('approval-unavailable')).toHaveText(
        locale === 'zh-CN'
          ? '沙箱不可用，将以你的权限运行'
          : 'Sandbox unavailable; this command will run with your permissions',
      )
      await expect(page.getByTestId('approval-reason')).toHaveCount(0)
      await expect(page.getByTestId('approval-object')).toHaveText('printf off')
      await expect(page.getByTestId('approval-object-secondary')).toHaveText(join(tree.real, 'ws'))
      await expect(page.getByTestId('approval-allow')).toHaveText(
        locale === 'zh-CN' ? '允许（本会话）⏎' : 'Allow (This session)⏎',
      )
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await page.getByTestId('approval-deny').click()
      // A denied card ends the round; nothing runs and the model is not asked again.
      // The one call did not run: its own row, with the answer in its details.
      await expect(await answeredLine(page.getByTestId('tool-row'))).toHaveAttribute(
        'data-outcome',
        'denied',
      )
      expect(fake.requests).toHaveLength(1)

      await send(page, 'run the workspace fixture')
      const allowed = await waitingApproval(page)
      expect(allowed.card.requestId).not.toBe(pending.card.requestId)
      expect(allowed.allowScope).toBe('session')
      expect(allowed.card.reason).toBe('command')
      expect(allowed.card.facts).toEqual({
        command: workspaceCommand,
        cwd: join(tree.real, 'ws'),
        sandbox: 'unavailable',
      })
      const card = page.getByTestId('approval-card')
      await expect(card).toHaveAttribute('data-request-id', allowed.card.requestId)
      const warning = card.getByTestId('approval-unavailable')
      await expect(warning).toHaveText(
        locale === 'en'
          ? 'Sandbox unavailable; this command will run with your permissions'
          : '沙箱不可用，将以你的权限运行',
      )
      await expect(warning).toHaveCSS('color', await tokenColor(warning, '--t-text-warning'))
      await expect(card.getByTestId('approval-object')).toHaveText(workspaceCommand)
      await expect(card.getByTestId('approval-object-secondary')).toHaveText(join(tree.real, 'ws'))
      await expect(card.getByTestId('approval-allow')).toHaveText(
        locale === 'en' ? 'Allow (This session)⏎' : '允许（本会话）⏎',
      )
      await expectActions(card)
      await allowCommand(page)
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Finished.')
      expect(sandboxFacts(userData, 'tool/approval_resolved')).toContainEqual(
        expect.objectContaining({
          decisionKey: allowed.card.requestId,
          grant: expect.objectContaining({ scope: 'session' }),
        }),
      )
    } finally {
      await app.close()
      await fake.close()
      tree.dispose()
    }
  })
}

test('04 验收 32: a blocked command, 在这个任务里允许连接, the next request carries the release note and the allowlist has the host', async () => {
  const tree = makeFolderTree('sandbox-domain', { 'ws/keep.txt': 'keep' })
  const fake = await startFakeAnthropic({
    replies: [
      callsReply(bashCall('blocked_domain', ': tenon-test-blocked:registry.example.test')),
      textReply('Connection blocked.'),
      callsReply(bashCall('next_command', 'printf next')),
      textReply('Finished.'),
    ],
  })
  const userData = makeUserDataDir('sandbox-domain')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, join(tree.real, 'ws'))
    await send(page, 'connect')
    const sessionId = (await waitingApproval(page)).card.sessionId
    await allowCommand(page)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Connection blocked.')
    const receipt = page.getByTestId('sandbox-notice')
    await expect(receipt.getByTestId('receipt-objects')).toHaveText(
      '没能连接 registry.example.test',
    )
    await expect(receipt.getByTestId('receipt-why')).toHaveText('这个网站不在允许连接的列表里')
    const release = receipt.getByTestId('receipt-allow-domain')
    await expect(release).toHaveText('在这个任务里允许连接 registry.example.test')
    await release.click()
    await expect(release).toHaveText('已放行')
    await expect(release).toBeDisabled()
    expect(fake.requests).toHaveLength(2)
    // Session grants feed beforeWrap's hosts; the permanent settings list stays empty.
    expect(sandboxFacts(userData, 'tool/receipt_override')).toMatchObject([
      { action: 'allow-domain', target: 'registry.example.test', via: 'receipt-override' },
    ])
    expect(await sandboxDomainHosts(async (id) => sessionEntries(userData, id), sessionId)).toEqual(
      ['registry.example.test'],
    )
    await openPermissions(page)
    await expect(page.getByTestId('sandbox-domain')).toHaveCount(0)
    await closeSettings(page)
    await send(page, 'continue with another command')
    await allowCommand(page)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Finished.')
    expect(fake.requests).toHaveLength(4)
    const nextMessages = messageBodies(fake)[2]!.messages
    expect(nextMessages).toContainEqual({
      role: 'user',
      content: [
        {
          type: 'text',
          text: '<sandbox_release>\nThe user granted the following permissions:\nCommands may connect to "registry.example.test" for this session.\n</sandbox_release>',
        },
      ],
    })
    await expect(page.getByTestId('user-text')).toHaveCount(2)
    await expect(
      page.getByTestId('user-text').filter({ hasText: '<sandbox_release>' }),
    ).toHaveCount(0)
    expect(fake.unscripted).toBe(0)
  } finally {
    await app.close()
    await fake.close()
    tree.dispose()
  }
})

for (const locale of ['zh-CN', 'en'] as const) {
  test(`approval-card-look 验收 4、9 · 04 验收 32: 允许这条命令下次不受限制地运行一次 runs nothing by itself; the resent command shows the elevated card, runs full-access once, then the next is back in the sandbox (${locale})`, async () => {
    const tree = makeFolderTree('sandbox-rerun', { 'ws/keep.txt': 'keep' })
    const runs = join(tree.real, 'ws/runs.txt')
    const command = workspaceCommand
    const fake = await startFakeAnthropic({
      replies: [
        callsReply(bashCall('blocked_once', command)),
        textReply('Blocked.'),
        callsReply(bashCall('elevated_once', command)),
        callsReply(bashCall('restricted_again', command)),
        textReply('Finished.'),
      ],
    })
    const userData = makeUserDataDir('sandbox-rerun')
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(app, page, join(tree.real, 'ws'))
      await send(page, 'run once')
      expect(existsSync(runs)).toBe(false)
      await allowCommand(page)
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Blocked.')
      expect(readFileSync(runs, 'utf8')).toBe('run\n')
      const release = page.getByTestId('receipt-rerun-unsandboxed')
      await release.click()
      await expect(release).toHaveText(locale === 'en' ? 'Allowed' : '已放行')
      await expect(release).toBeDisabled()
      // Wait beyond a new card's guard: neither a provider call nor a process may start on click.
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      expect(fake.requests).toHaveLength(2)
      expect(readFileSync(runs, 'utf8')).toBe('run\n')
      await expect(page.getByTestId('approval-card')).toHaveCount(0)
      await send(page, 'retry the identical command twice')
      const pending = await waitingApproval(page)
      expect(pending.card.reason).toBe('elevated')
      expect(pending.allowScope).toBe('once')
      await expect(page.getByTestId('approval-reason')).toHaveText(
        locale === 'zh-CN'
          ? '这条命令这一次不受限制地运行，和你在终端里自己运行一样：能读写你能访问的所有文件、能连任何网站。只允许这一次，不会记住。'
          : 'This command will run without restrictions this once, just as if you ran it in a terminal: it can read and write every file you can access and connect to any site. This allows it once only and will not be remembered.',
      )
      await expect(page.getByTestId('approval-object')).toHaveText(command)
      await expect(page.getByTestId('approval-object-secondary')).toHaveText(join(tree.real, 'ws'))
      await expect(page.getByTestId('approval-allow')).toHaveText(
        locale === 'en' ? 'Allow (Just this once)⏎' : '允许（只这一次）⏎',
      )
      const card = page.getByTestId('approval-card')
      await expect(card).toHaveAttribute('data-request-id', pending.card.requestId)
      await expectActions(card)
      expect(readFileSync(runs, 'utf8')).toBe('run\n')
      await allowCommand(page)
      // Its decision uses the binding up. The card's pause does not end the reply, so a binding
      // that outlived its use would bind again here and pause on a second elevated card.
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Finished.')
      expect(readFileSync(runs, 'utf8')).toBe('run\nrun\nrun\n')
      // The first call is a group of its own (the reply's text ends it) and so its own row, whose
      // receipt sits in it. The two calls after the resend are one group: its receipts hang under its
      // line, one for the call that ran in the sandbox again, none for the elevated one.
      await expect(page.getByTestId('step-group')).toHaveCount(2)
      await expect(page.getByTestId('sandbox-notice')).toHaveCount(2)
      await openStepGroups(page)
      const rows = page.getByTestId('tool-row')
      await expect(rows).toHaveCount(3)
      await expect(rows.nth(0).getByTestId('sandbox-notice')).toBeVisible()
      const receipts = page.getByTestId('step-group').nth(1).getByTestId('step-receipts')
      await expect(receipts.getByTestId('sandbox-notice')).toHaveCount(1)
      const elevated = await rows.nth(1).getAttribute('data-call-key')
      const again = await rows.nth(2).getAttribute('data-call-key')
      await expect(receipts.locator(`[data-call-key="${elevated ?? ''}"]`)).toHaveCount(0)
      await expect(
        receipts.locator(`[data-call-key="${again ?? ''}"]`).getByTestId('sandbox-notice'),
      ).toBeVisible()
      expect(
        sandboxFacts(userData, 'tool/permission_decided')
          .filter((p) => p['rejudge'] === undefined)
          .map((p) => p['sandbox']),
      ).toMatchObject([
        { profile: 'workspace-write' },
        { profile: 'full-access', override: { action: 'rerun-unsandboxed' } },
        { profile: 'workspace-write' },
      ])
      expect(sandboxFacts(userData, 'tool/approval_resolved')).toContainEqual(
        expect.objectContaining({
          decisionKey: pending.card.requestId,
          grant: expect.objectContaining({ scope: 'once' }),
        }),
      )
      expect(fake.requests).toHaveLength(5)
      expect(fake.unscripted).toBe(0)
    } finally {
      await app.close()
      await fake.close()
      tree.dispose()
    }
  })
}

test('settings-pages 验收 9、10: 组合尺寸、去重、移除、拒绝及重开后的列表', async () => {
  const userData = makeUserDataDir('site-list')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, contentSize: { width: 1280, height: 900 } })
  try {
    await openPermissions(page)
    const input = page.getByTestId('sandbox-domain-input')
    const add = page.getByTestId('sandbox-domain-add')
    const sites = page.getByTestId('sandbox-domain')
    await expect(input).toHaveCSS('width', '340px')
    await expect(input).toHaveCSS('height', '32px')
    await expect(add).toHaveCSS('height', '28px')
    await expect(add.locator('..')).toHaveCSS('gap', '12px')
    await input.fill('  ')
    await expect(add).toBeDisabled()
    const submit = async (value: string) => {
      await input.fill(value)
      await add.click()
      await expect(input).toBeEnabled()
    }
    const reopen = async () => {
      await closeSettings(page)
      await openPermissions(page)
    }
    await submit('EXAMPLE.COM')
    await expect(sites).toContainText('example.com')
    await submit('example.com')
    await expect(input).toHaveValue('')
    await reopen()
    await expect(sites).toHaveCount(1)
    await expect(sites).toContainText('Commands can connect and upload content.')
    await expect(sites.locator('code')).toHaveText('example.com')
    await sites.getByRole('button').click()
    await expect(sites).toHaveCount(0)
    await reopen()
    await expect(sites).toHaveCount(0)
    const rejected = async (value: string, expected: string[], message: string) => {
      await submit(value)
      await expect(page.getByTestId('sandbox-pane').getByRole('alert')).toContainText(message)
      await expect(input).toHaveValue(value)
      expect(savedSettings(userData)).toMatchObject({ allowedDomains: expected })
      await expect(sites.locator('code')).toHaveText(expected)
      await reopen()
      await expect(sites.locator('code')).toHaveText(expected)
    }
    await rejected('https://example.com', [], 'Address 1 is invalid')
    await rejected('localhost', [], 'Address 1 is invalid')
    await rejected('192.168.1.2', [], 'Address 1 is invalid')
    await submit('localhost:3000')
    await submit('192.168.1.2:3000')
    await expect(sites.filter({ hasText: 'only for clients using the proxy' })).toHaveCount(2)
    await expect(sites.filter({ hasText: 'allowing this port' })).toHaveCount(2)
    const full = Array.from({ length: 256 }, (_, index) => 'site' + index + '.example')
    expect(
      await page.evaluate(
        (allowedDomains) => window.tenon.invoke('sandbox.setSettings', { allowedDomains }),
        full,
      ),
    ).toMatchObject({ ok: true, data: { ok: true } })
    await expect(sites).toHaveCount(256)
    await rejected('one-more.example', full, 'Up to 256')
  } finally {
    await app.close()
  }
})
