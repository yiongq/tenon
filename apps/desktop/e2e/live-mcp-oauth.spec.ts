/**
 * Manual spec 03 acceptance 48. Lead runs this only with the owner present: macOS may ask for
 * keychain access, the system browser needs a Notion login, and one zhipu tool round is paid.
 * The zhipu key comes from this process's environment, else from the repo-root `.env.local`, parsed
 * in this process like live-provider.spec.ts. Never run this file in CI or collect traces.
 * Notion's documented read-only search: https://developers.notion.com/guides/mcp/mcp-supported-tools
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { transformWithEsbuild } from 'vite'
import type { ElectronApplication } from '@playwright/test'
import type { McpServer } from '@tenon-app/contracts'
import { keyFor } from '@tenon-app/kernel'
import type { HostSecrets } from '@tenon-app/kernel'
import { expect, test } from './helpers/test.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { closeSettings, mcpServers, openConnectors } from './helpers/connectors.js'
import { compact, originMapRefusal } from './helpers/live-env.js'
import { named, tapeFacts } from './helpers/tape.js'
import { send, waitingApproval } from './helpers/tools.js'
import { PAST_CLICK_GUARD_MS } from './helpers/navigation.js'
import { CIMD_CLIENT_METADATA_URL } from '../src/main/mcp/runtime.js'

const LIVE = process.env['TENON_LIVE'] === '1'
const ENV_FILE = resolve(process.cwd(), '../../.env.local')
// Parsed into an object, never into process.env (the same reading as live-provider.spec.ts).
const fromFile = LIVE && existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, 'utf8')) : {}
const NOTION_URL = 'https://mcp.notion.com/mcp'
const identity = { tenantId: 'personal' }
const providerAccount = keyFor(identity, 'provider', 'zhipu', 'apiKey')

type MainSecrets = {
  secrets: HostSecrets
  previousProviderKey: string | null
}

/** All declared accounts, including empty slots: never infer cleanup from just the active slot. */
function accountsIn(userData: string, id: string): string[] {
  const config = JSON.parse(readFileSync(configPathIn(userData), 'utf8')) as {
    mcpServers?: McpServer[]
  }
  const server = config.mcpServers?.find((s) => s.id === id)
  if (server?.transport.type !== 'http') return []
  return [
    keyFor(identity, 'mcp', id, 'oauth', 'own', 'secret'),
    ...server.transport.oauth.issuers.flatMap((issuer) =>
      [keyFor(identity, 'mcp', id, 'oauth', issuer, 'client')].concat(
        ['a', 'b'].flatMap((slot) =>
          [0, 1, 2, 3].map((i) =>
            keyFor(identity, 'mcp', id, 'oauth', issuer, 'tokens', slot, String(i)),
          ),
        ),
      ),
    ),
  ]
}

/** Only presence crosses the evaluate boundary; credentials stay in Electron main. */
async function absentAccounts(app: ElectronApplication, accounts: string[]): Promise<boolean[]> {
  return app.evaluate(async (_electron, keys) => {
    const state = (globalThis as { liveMcpSecrets?: MainSecrets }).liveMcpSecrets
    if (!state) throw new Error('live keychain reader was not installed')
    return Promise.all(keys.map(async (key) => (await state.secrets.get(key)) === null))
  }, accounts)
}

/**
 * The SDK stores a client for CIMD too, with the metadata URL as client_id; only a DCR client has
 * another id. The comparison runs in main and only the label crosses the evaluate boundary.
 */
async function clientRoute(
  app: ElectronApplication,
  clients: string[],
): Promise<'CIMD' | 'DCR' | 'none'> {
  return app.evaluate(
    async (_electron, { keys, cimd }) => {
      const state = (globalThis as { liveMcpSecrets?: MainSecrets }).liveMcpSecrets
      if (!state) throw new Error('live keychain reader was not installed')
      const ids = await Promise.all(
        keys.map(async (key) => {
          const raw = await state.secrets.get(key)
          if (raw === null) return null
          try {
            const id = (JSON.parse(raw) as { client_id?: unknown }).client_id
            return typeof id === 'string' ? id : null
          } catch {
            return null
          }
        }),
      )
      const present = ids.filter((id) => id !== null)
      if (present.length === 0) return 'none'
      return present.some((id) => id === cimd) ? 'CIMD' : 'DCR'
    },
    { keys: clients, cimd: CIMD_CLIENT_METADATA_URL },
  )
}

/**
 * Acceptance 48 「令牌只在钥匙串」: decode the token groups inside Electron main and look for their
 * token strings in every file under the profile, whatever its size: files are read in chunks that
 * overlap by the longest token, so no file is skipped. Only counts and relative file names come back.
 */
async function tokenLeaks(
  app: ElectronApplication,
  root: string,
  slotAccounts: string[],
): Promise<{ decoded: number; files: string[] }> {
  return app.evaluate(
    async (_electron, { dir, keys }) => {
      const state = (globalThis as { liveMcpSecrets?: MainSecrets }).liveMcpSecrets
      if (!state) throw new Error('live keychain reader was not installed')
      const { closeSync, openSync, readdirSync, readSync } = process.getBuiltinModule('node:fs')
      const { join, relative } = process.getBuiltinModule('node:path')
      const values = await Promise.all(
        keys.map(async (key) => [key, await state.secrets.get(key)] as const),
      )
      const bySlot = new Map<string, string[]>()
      for (const [key, shard] of values) {
        const group = key.replace(/:\d+$/, '')
        if (shard !== null) bySlot.set(group, [...(bySlot.get(group) ?? []), shard])
      }
      const tokens: string[] = []
      for (const shards of bySlot.values()) {
        try {
          const parts = shards
            .map((shard) => shard.split('.'))
            .toSorted((a, b) => Number(a[2]) - Number(b[2]))
          const encoded = parts.map((part) => part[3] ?? '').join('')
          const json = Buffer.from(encoded, 'base64url').toString('utf8')
          const stored = JSON.parse(json) as Record<string, unknown>
          for (const field of ['access_token', 'refresh_token', 'id_token']) {
            const value = stored[field]
            if (typeof value === 'string' && value.length >= 8) tokens.push(value)
          }
        } catch {
          // An unreadable group carries no token to look for.
        }
      }
      const needles = tokens.map((token) => Buffer.from(token, 'utf8'))
      const longest = Math.max(1, ...needles.map((needle) => needle.length))
      const chunk = 8 * 1024 * 1024
      const holds = (full: string): boolean => {
        const fd = openSync(full, 'r')
        try {
          const buffer = Buffer.alloc(chunk + longest - 1)
          let carried = 0
          for (;;) {
            const read = readSync(fd, buffer, carried, chunk, null)
            const view = buffer.subarray(0, carried + read)
            if (needles.some((needle) => view.includes(needle))) return true
            if (read === 0) return false
            carried = Math.min(longest - 1, view.length)
            buffer.copyWithin(0, view.length - carried, view.length)
          }
        } finally {
          closeSync(fd)
        }
      }
      const files: string[] = []
      const walk = (path: string): void => {
        for (const entry of readdirSync(path, { withFileTypes: true })) {
          const full = join(path, entry.name)
          if (entry.isDirectory()) walk(full)
          else if (entry.isFile() && holds(full)) files.push(relative(dir, full))
        }
      }
      walk(dir)
      return { decoded: tokens.length, files }
    },
    { dir: root, keys: slotAccounts },
  )
}

// Top level: screenshot and video options force a new worker, which a describe group cannot do.
test.use({ trace: 'off', screenshot: 'off', video: 'off' })

test.describe('live mcp oauth · Notion', () => {
  test.skip(!LIVE, 'opt-in only: TENON_LIVE=1, lead and owner present')
  test.describe.configure({ timeout: 600_000 })

  test('03 验收 48: real browser, CIMD or DCR, readonly model call and keychain deletion', async () => {
    // Fail rather than silently bypassing a dangerous setup: a test seam in the runner's
    // environment or in `.env.local` refuses the run. This spec never opens a fixture browser.
    const refusal = originMapRefusal(process.env, fromFile)
    if (refusal !== null) throw new Error(refusal)
    if (process.env['CI']) throw new Error('live OAuth must be run manually without CI')
    const key =
      process.env['TENON_LIVE_ZHIPU_KEY']?.trim() ||
      process.env['ZHIPU_API_KEY']?.trim() ||
      fromFile['ZHIPU_API_KEY']?.trim()
    if (!key) throw new Error('no ZHIPU_API_KEY in the process environment or .env.local')
    const model = process.env['TENON_LIVE_ZHIPU_MODEL']?.trim() || 'glm-5.3-flash'
    const userData = makeUserDataDir('live-notion')
    const id = 'live-notion-' + randomUUID().slice(0, 8)
    seedConfig(userData, { locale: 'en', provider: { id: 'zhipu', modelId: model } })
    const { app, page } = await launchTenon({
      userData,
      secrets: 'keychain',
      env: compact({ ZHIPU_API_KEY: key, TENON_MAX_TOKENS: '8192' }),
    })
    let accounts: string[] = []
    let deleted = false
    try {
      // Load the actual HostSecrets implementation inside main, not a runner-side native binding
      // or a new production IPC route. Transpile only this local module, whose only runtime import
      // is keyring. Keep the owner's existing provider key in main and restore it in finally:
      // a daily-use keychain entry would otherwise override the process key supplied for this run.
      const { code: moduleSource } = await transformWithEsbuild(
        readFileSync(resolve('src/main/host/secrets.ts'), 'utf8'),
        'secrets.ts',
        { format: 'cjs', target: 'node24' },
      )
      await app.evaluate(
        async ({ app: electronApp }, { source, account }) => {
          const { createRequire } = process.getBuiltinModule('node:module')
          const module = { exports: {} as { KeychainSecrets: new () => HostSecrets } }
          new Function('require', 'module', 'exports', source)(
            createRequire(electronApp.getAppPath() + '/package.json'),
            module,
            module.exports,
          )
          const secrets = new module.exports.KeychainSecrets()
          const previousProviderKey = await secrets.get(account)
          ;(globalThis as { liveMcpSecrets?: MainSecrets }).liveMcpSecrets = {
            secrets,
            previousProviderKey,
          }
          const value = process.env['ZHIPU_API_KEY']
          if (!value) throw new Error('zhipu environment key missing in main')
          await secrets.set(account, value)
        },
        { source: moduleSource, account: providerAccount },
      )

      await openConnectors(page)
      await page.getByTestId('connector-add').click()
      await page.getByTestId('mcp-type').selectOption('http')
      await page.getByTestId('mcp-id').fill(id)
      await page.getByTestId('mcp-displayName').fill('Notion live')
      await page.getByTestId('mcp-url').fill(NOTION_URL)
      // No ownClient: acceptance 48 exercises automatic client registration.
      await page.getByTestId('connector-save').click()
      await expect(page.getByTestId('connector-grant')).toContainText('https://mcp.notion.com')
      await page.getByTestId('grant-persistent').click()
      await expect(page.getByTestId('connector-form')).toBeHidden()
      const row = page.getByTestId('connector-' + id)
      await row.getByRole('button', { name: /^Notion live/ }).click()
      // Let the initial connection install its OAuth provider before requesting a login.
      await expect
        .poll(async () => (await mcpServers(page)).find((s) => s.id === id)?.status.phase, {
          timeout: 30_000,
        })
        .toBe('unauthorized')
      await page.getByTestId('connector-login').click()
      // The owner signs in in the real system browser. No shell/openUrl or callback-port seam.
      await expect
        .poll(
          async () => {
            const server = (await mcpServers(page)).find((s) => s.id === id)
            return server?.loggedIn === true && server.status.phase === 'connected'
          },
          { timeout: 120_000 },
        )
        .toBe(true)
      await expect
        .poll(async () => (await mcpServers(page)).find((s) => s.id === id)?.toolViews.length ?? 0)
        .toBeGreaterThan(0)
      const server = (await mcpServers(page)).find((s) => s.id === id)!
      accounts = accountsIn(userData, id)
      expect(accounts.length).toBeGreaterThan(1)
      const clients = accounts.filter((account) => account.endsWith(':client'))
      const slots = accounts.filter((account) => account.includes(':tokens:'))
      // Prevent vacuous cleanup checks: a real token must precede delete. No own client is
      // configured, so the order own > CIMD > DCR leaves CIMD or DCR (spec §登录流程).
      expect((await absentAccounts(app, slots)).some((absent) => !absent)).toBe(true)
      const clientIdentity = await clientRoute(app, clients)
      expect(['CIMD', 'DCR']).toContain(clientIdentity)
      const search = server.toolViews.find((tool) => tool.originalName === 'notion-search')
      expect(search !== undefined && search.unavailable === null).toBe(true)
      if (!search) throw new Error('Notion did not list the documented readonly search tool')
      // A readOnlyHint is never an authorization. Explicitly disable all other MCP tools and keep
      // search on "ask", so the only card approved by this test is this documented read operation.
      for (const tool of server.toolViews) {
        const setting = tool.originalName === search.originalName ? 'ask' : 'never'
        // Serialize settings writes before the first frozen table is assembled.
        // oxlint-disable-next-line no-await-in-loop
        const ok = await page.evaluate(
          async ({ id: serverId, name, setting: value }) => {
            const result = await window.tenon.invoke('mcp.setToolSetting', {
              id: serverId,
              tool: name,
              setting: value,
            })
            const reply = result as { ok: boolean; data?: { ok: boolean } }
            return reply.ok && reply.data?.ok === true
          },
          { id, name: tool.originalName, setting },
        )
        expect(ok).toBe(true)
      }
      await closeSettings(page)
      const query = 'tenon-live-readonly-' + randomUUID()
      await send(
        page,
        `Call only ${search.mappedName} exactly once to search for ${query}. ` +
          'Use a keyword search. Do not call any other tool, create or modify anything. ' +
          'After the result, reply only: live-search-complete.',
      )
      await expect(page.getByTestId('approval-card')).toBeVisible({ timeout: 180_000 })
      const approval = await waitingApproval(page)
      const calls = named(tapeFacts(userData), 'tool/call')
      expect(calls.length).toBe(1)
      expect(calls[0]?.payload['name']).toBe(search.mappedName)
      expect(approval.card.target).toEqual({
        type: 'tool',
        serverId: id,
        toolName: search.originalName,
      })
      const card = page.getByTestId('approval-card')
      await expect(card).toContainText('Notion live')
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-allow').click()
      await expect(page.getByTestId('assistant-text').last()).toContainText(
        'live-search-complete',
        {
          timeout: 180_000,
        },
      )
      await expect(page.getByTestId('composer-stop')).toHaveCount(0, { timeout: 180_000 })
      await expect(page.getByTestId('message-error')).toHaveCount(0)
      const facts = tapeFacts(userData)
      expect(named(facts, 'tool/call').length).toBe(1)
      expect(named(facts, 'execution/dispatch_committed').length).toBe(1)
      expect(named(facts, 'tool/result')[0]?.payload['isError']).toBe(false)
      expect(named(facts, 'execution/tool_outcome')[0]?.payload['state']).toBe('completed')
      expect(named(facts, 'execution/tool_outcome')[0]?.payload['source']).toBeNull()
      // The body/result can contain private Notion data: never attach it or print it.
      const leaks = await tokenLeaks(
        app,
        userData,
        accountsIn(userData, id).filter((a) => a.includes(':tokens:')),
      )
      expect(leaks.decoded).toBeGreaterThan(0)
      expect(leaks.files).toEqual([])
      accounts = [...new Set([...accounts, ...accountsIn(userData, id)])]
      await openConnectors(page)
      await row.getByRole('button', { name: /^Notion live/ }).click()
      await page
        .getByTestId('connector-detail')
        .getByRole('button', { name: 'Delete', exact: true })
        .click()
      await page.getByTestId('connector-delete-confirm').click()
      await expect(row).toHaveCount(0)
      deleted = true
      // The row leaves the list when the pool drops the server, before the keychain deletes finish
      // (store.delete applies first): wait for the route's deletes rather than racing them.
      await expect
        .poll(async () => (await absentAccounts(app, accounts)).every(Boolean), { timeout: 30_000 })
        .toBe(true)
      // The passing-test fixture deletes this isolated profile. Preserve only numeric usage and
      // non-secret observations in stdout so lead can save them under <private-notebook>/live-* and add
      // the actual billed cost. Never print a request, result, token or full Tape entry.
      const usage = named(facts, 'provider/attempt_completed').map((fact) => {
        const values = fact.payload['usage'] as Record<string, unknown> | null
        return Object.fromEntries(
          [
            'inputTokens',
            'outputTokens',
            'cacheReadTokens',
            'cacheWriteTokens',
            'reasoningTokens',
          ].map((field) => {
            const value = values?.[field]
            return [field, typeof value === 'number' && Number.isFinite(value) ? value : null]
          }),
        )
      })
      const summary = {
        date: new Date().toISOString(),
        vendor: 'Notion',
        address: NOTION_URL,
        source: 'spec Open 2 / owner 2026-10-08',
        clientIdentity,
        tools: server.toolViews.length,
        readonlyCall: 'success',
        model,
        usage,
        cost: 'lead records actual billed zhipu cost outside the repository',
      }
      console.info('Notion live summary (no credentials or content):', JSON.stringify(summary))
      test.info().annotations.push({ type: 'live-summary', description: JSON.stringify(summary) })
    } finally {
      try {
        // A timeout or failed model round must not orphan this randomly named connector's tokens.
        // Use the real deletion route, including on partial login; do not erase keychain entries
        // behind the runtime's back. Keep the profile on failure for the lead's investigation.
        if (!deleted) {
          accounts = [...new Set([...accounts, ...accountsIn(userData, id)])]
          const exists = (await mcpServers(page)).some((s) => s.id === id)
          if (exists) {
            const ok = await page.evaluate(async (serverId) => {
              const result = await window.tenon.invoke('mcp.delete', { id: serverId })
              const reply = result as { ok: boolean; data?: { ok: boolean } }
              return reply.ok && reply.data?.ok === true
            }, id)
            expect(ok).toBe(true)
            await expect
              .poll(async () => (await absentAccounts(app, accounts)).every(Boolean), {
                timeout: 30_000,
              })
              .toBe(true)
          }
        }
      } finally {
        try {
          await app.evaluate(async (_electron, account) => {
            const globals = globalThis as { liveMcpSecrets?: MainSecrets }
            const state = globals.liveMcpSecrets
            if (!state) return
            if (state.previousProviderKey === null) await state.secrets.delete(account)
            else await state.secrets.set(account, state.previousProviderKey)
            delete globals.liveMcpSecrets
          }, providerAccount)
        } finally {
          await app.close()
        }
      }
    }
  })
})
