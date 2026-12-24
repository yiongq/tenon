/**
 * A read of `config.json` that fails while the file itself is whole (out of file handles, a volume
 * that hiccups) must never cost what the file holds. Every save reads the file again inside the
 * profile's lock and writes it back whole, and most callers read it once more themselves to build the
 * list they save, so a failure read as "no settings" would be persisted over every connector, custom
 * vendor, folder grant and sandbox rule. Each save below meets a failure at each of its reads in turn.
 *
 * A file that cannot be PARSED is another matter, decided in custom-vendors §存储 (「已知局限（接受）」):
 * the last case here holds it to that.
 */
import { randomUUID } from 'node:crypto'
import {
  configSchema,
  providerConfigure,
  providerSelect,
  sandboxSetSettings,
  sessionSelectModel,
  workspaceGrant,
  workspaceRevokeAccess,
  workspaceUsePrefill,
} from '@tenon-app/contracts'
import type { Config, IpcMainLike, McpServer } from '@tenon-app/contracts'
import {
  absolutePath,
  createMemoryHost,
  createProviderRegistry,
  registerBuiltinProviders,
  zhipuDefinition,
} from '@tenon-app/kernel'
import type { HostFs, McpPool, SessionService } from '@tenon-app/kernel'
import { expect, it, vi } from 'vitest'
import { createProviderView } from '../src/main/custom-vendors/registry.js'
import {
  createCustomVendor,
  deleteCustomVendor,
  saveCustomVendorKey,
  updateCustomVendor,
} from '../src/main/custom-vendors/store.js'
import { createFolderGrants } from '../src/main/folder-grants.js'
import { configPath, readConfig, writeConfig } from '../src/main/host/profile.js'
import { createMcpConsent } from '../src/main/mcp/consent.js'
import { createMcpStore } from '../src/main/mcp/store.js'
import { registerModelRoutes } from '../src/main/model-routes.js'
import { registerProviderRoutes } from '../src/main/provider-routes.js'
import { registerSandboxRoutes } from '../src/main/sandbox-routes.js'
import { registerWorkspaceRoutes } from '../src/main/workspace.js'
import { wiringFixture } from './sandbox/wiring-support.js'

const SESSION = '5c1d9a2e-6b3d-4a71-9f52-0c8de7a11b91'
const VENDOR = 'custom-0b7e1c5a-3d2f-4e6a-9b8c-1d2e3f4a5b6c'
/** A definition whose address may move: the official ones take their own origin only (M6 §点名 (a)). */
const RELAY = 'relay'
const OTHER_VENDOR = 'custom-1c8f2d6b-3d2f-4e6a-9b8c-1d2e3f4a5b6c'

const vendor = (id: string): Config['customVendors'][number] => ({
  id,
  displayName: 'Relay',
  wire: 'openai-chat',
  baseURL: 'https://relay.example/v1',
  models: [{ id: 'model-a', contextLimit: 128_000, maxOutputTokens: 8_000 }],
})
const connector = (id: string): McpServer => ({
  id,
  displayName: id,
  source: 'manual',
  enabled: true,
  transport: { type: 'stdio', command: '/bin/node', args: [], envs: {}, env_keys: [] },
  handshakeTimeoutSec: null,
  callTimeoutSec: null,
  instructions: { enabled: false, pinHash: null },
  consent: null,
  toolsPinned: false,
  tools: {},
})

/** Something in every setting a lost read could empty. */
const SEED: Config = configSchema.parse({
  locale: 'zh-CN',
  provider: { id: 'zhipu', modelId: 'glm-5.3' },
  providerConfig: { zhipu: { baseURL: 'https://open.bigmodel.cn/api/paas/v4/' } },
  defaultModelByProfile: { cowork: { id: 'zhipu', modelId: 'glm-5.3' } },
  lastWorkspaceFolders: ['/work/a'],
  customVendors: [vendor(VENDOR), vendor(OTHER_VENDOR)],
  mcpServers: [connector('notes'), connector('files')],
  sandbox: { profile: 'read-only', allowedDomains: ['example.com'], packageManagers: true },
  folderAccess: ['/work/a', '/work/b'],
})

const ids = (rows: readonly { readonly id: string }[]): string[] => rows.map((row) => row.id)

const quiet = (): void => {}

async function rig(seed: Config = SEED) {
  const host = createMemoryHost({ identity: { profileDir: `/profiles/${randomUUID()}` } })
  await host.fs.mkdirp(absolutePath(host.identity.profileDir))
  await host.fs.mkdirp(absolutePath('/work/a'))
  await host.fs.mkdirp(absolutePath('/work/c'))
  await writeConfig(host.fs, host.identity, seed)

  const file = configPath(host.identity)
  const read = host.fs.readFile.bind(host.fs)
  const reads = { count: 0, failing: 0 }
  const readFile: HostFs['readFile'] = async (path, opts) => {
    if (path !== file) return read(path, opts)
    reads.count += 1
    if (reads.count === reads.failing) {
      throw Object.assign(new Error(`EMFILE: too many open files, open '${file}'`), {
        code: 'EMFILE',
      })
    }
    return read(path, opts)
  }
  Object.assign(host.fs, { readFile })

  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const ipcMain: IpcMainLike = {
    handle: (channel, listener) => void handlers.set(channel, listener),
  }
  const sessions = {
    selectModel: async () => ({ profile: 'chat' }),
    // As the kernel answers (mailbox.ts setWorkspaceTurn): the list as it is now, whatever was added.
    setWorkspace: async ({ change }: { change: { folders: string[] } }) => ({
      ok: true,
      folders: [...new Set(['/work/c', ...change.folders])],
      origin: 'picked',
    }),
    sessionFacts: async () => ({
      established: true,
      profile: 'cowork',
      workspace: { folders: ['/work/c'], origin: 'picked' },
    }),
  } as unknown as SessionService
  const builtin = createProviderRegistry()
  registerBuiltinProviders(builtin)
  builtin.register({ ...zhipuDefinition, id: RELAY })
  const providers = createProviderView({ builtin, identity: host.identity, config: seed })
  const grants = createFolderGrants()
  registerProviderRoutes({ ipcMain, host, providers, env: {}, isPackaged: true, log: quiet })
  registerModelRoutes({ ipcMain, sessions, providers, host })
  registerWorkspaceRoutes({
    ipcMain,
    sessions,
    host,
    home: absolutePath('/srv/u'),
    pickFolders: async () => null,
    grants,
    log: quiet,
  })
  registerSandboxRoutes({
    ipcMain,
    host,
    sandbox: wiringFixture().runtime,
    sessions: null,
    send: () => {},
  })
  const mcp = createMcpStore({
    host,
    apply: () => {},
    pool: () =>
      ({ status: () => [], restart: () => {}, retire: async () => {} }) as unknown as McpPool,
    consent: createMcpConsent(() => {}),
    log: quiet,
  })
  return {
    host,
    mcp,
    grants,
    vendors: { host, log: quiet, uuid: randomUUID },
    /** The route's own answer; a handler that threw rejects, as every direct call below does. */
    async call(route: { readonly channel: string }, payload: unknown): Promise<unknown> {
      const answer = (await handlers.get(route.channel)!({}, payload)) as
        | { ok: true; data: unknown }
        | { ok: false; error: { message: string } }
      if (!answer.ok) throw new Error(answer.error.message)
      return answer.data
    },
    /** Counts from here on, and fails the `nth` read. */
    failRead(nth: number): void {
      reads.count = 0
      reads.failing = nth
    },
    /** Whether the read asked for was reached. */
    failed: () => reads.count >= reads.failing,
    saved: async () => JSON.parse((await read(file, { encoding: 'utf8' })) as string) as Config,
  }
}
type Rig = Awaited<ReturnType<typeof rig>>

interface Save {
  readonly name: string
  readonly run: (r: Rig) => Promise<unknown>
  /** What the file says once the save is in it; every key not named here stays as it was. */
  readonly after: (saved: Config) => Partial<Config>
}

const SAVES: readonly Save[] = [
  {
    name: 'config.set',
    run: (r) => writeConfig(r.host.fs, r.host.identity, { sidebarCollapsed: true }),
    after: () => ({ sidebarCollapsed: true }),
  },
  {
    name: 'mcp.save',
    run: ({ mcp }) => {
      const { enabled: _e, toolsPinned: _p, tools: _t, consent: _c, ...draft } = connector('added')
      return mcp.save({
        mode: 'create',
        draft: { ...draft, instructions: { enabled: false } },
        secrets: { env: {}, headers: {} },
        consent: 'persistent',
      })
    },
    after: (saved) => ({
      mcpServers: [...SEED.mcpServers, ...saved.mcpServers.filter((s) => s.id === 'added')],
    }),
  },
  {
    name: 'mcp.setEnabled',
    run: ({ mcp }) => mcp.setEnabled('notes', false),
    after: () => ({ mcpServers: [{ ...connector('notes'), enabled: false }, connector('files')] }),
  },
  {
    name: 'mcp.delete',
    run: ({ mcp }) => mcp.delete('notes'),
    after: () => ({ mcpServers: [connector('files')] }),
  },
  {
    name: 'mcp.reorder',
    run: ({ mcp }) => mcp.reorder(['files', 'notes']),
    after: () => ({ mcpServers: [connector('files'), connector('notes')] }),
  },
  {
    name: 'customVendor.create',
    run: ({ vendors }) =>
      createCustomVendor(vendors, {
        source: { kind: 'custom', baseURL: 'https://added.example/v1' },
        displayName: 'Added',
        wire: 'openai-chat',
        apiKey: 'sk-added-key',
      }),
    after: (saved) => ({
      customVendors: [
        ...SEED.customVendors,
        ...saved.customVendors.filter((v) => v.displayName === 'Added'),
      ],
    }),
  },
  {
    name: 'customVendor.update',
    run: ({ vendors }) => updateCustomVendor(vendors, { id: VENDOR, displayName: 'Renamed' }),
    after: () => ({
      customVendors: [{ ...vendor(VENDOR), displayName: 'Renamed' }, vendor(OTHER_VENDOR)],
    }),
  },
  {
    name: 'customVendor.delete',
    run: ({ vendors }) => deleteCustomVendor(vendors, VENDOR),
    after: () => ({ customVendors: [vendor(OTHER_VENDOR)] }),
  },
  {
    name: 'provider.select',
    run: (r) => r.call(providerSelect, { providerId: VENDOR, modelId: 'model-a' }),
    after: () => {
      const picked = { id: VENDOR, modelId: 'model-a' }
      return { provider: picked, defaultModelByProfile: { chat: picked, cowork: picked } }
    },
  },
  {
    name: 'session.selectModel',
    run: (r) =>
      r.call(sessionSelectModel, {
        sessionId: SESSION,
        providerId: VENDOR,
        modelId: 'model-a',
        effort: null,
      }),
    after: () => {
      const picked = { id: VENDOR, modelId: 'model-a' }
      return {
        provider: picked,
        defaultModelByProfile: { ...SEED.defaultModelByProfile, chat: picked },
      }
    },
  },
  {
    name: 'sandbox.setSettings',
    run: (r) => r.call(sandboxSetSettings, { packageManagers: false }),
    after: () => ({ sandbox: { ...SEED.sandbox, packageManagers: false } }),
  },
  {
    name: 'workspace.revokeAccess',
    run: (r) => r.call(workspaceRevokeAccess, { folder: '/work/b' }),
    after: () => ({ folderAccess: ['/work/a'] }),
  },
]

const said = (answer: unknown): string =>
  typeof answer === 'object' && answer !== null && 'ok' in answer && answer.ok === false
    ? String((answer as { code?: unknown }).code)
    : 'answered ok'

interface Round {
  readonly outcome: string
  readonly saved: Config
  /** What the same save says next, with the file readable again. */
  readonly again: string
}

/** `save` on a fresh profile once per read of `config.json` it makes, that read failing. */
async function eachReadFailing(
  save: (r: Rig) => Promise<unknown>,
  seed: Config = SEED,
): Promise<Round[]> {
  const rounds: Round[] = []
  for (let nth = 1; ; nth += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    const r = await rig(seed)
    r.failRead(nth)
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    const outcome = await save(r).then(said, String)
    if (!r.failed()) return rounds
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    const saved = await r.saved()
    r.failRead(0)
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    rounds.push({ outcome, saved, again: await save(r).then(said, String) })
  }
}

/** The save failed and said why: not that it is done, nor that what the user chose is not there. */
const SAID_WHY =
  /^(Error: |ConfigUnreadableError: )?(config\.json could not be read \(EMFILE\)|write-failed)$/

it.each(SAVES)(
  '复现: $name loses no saved setting when a read of config.json fails, and says it did not save',
  async ({ run, after }) => {
    // Unharmed first: what the save leaves, and that it is a save at all.
    const whole = await rig()
    expect(said(await run(whole))).toBe('answered ok')
    const done = await whole.saved()
    expect(done).toEqual({ ...SEED, ...after(done) })
    expect(done).not.toEqual(SEED)

    const rounds = await eachReadFailing(run)
    expect(rounds.length).toBeGreaterThan(0)
    for (const round of rounds) {
      expect(round.saved).toEqual(SEED)
      expect(round.outcome).toMatch(SAID_WHY)
      expect(round.again).toBe('answered ok')
    }
  },
)

it('复现: 「以后都允许」 keeps the folders already allowed when a read of config.json fails', async () => {
  const always = (r: Rig): Promise<unknown> => {
    const { token } = r.grants.mint(SESSION, [absolutePath('/work/c')])
    return r.call(workspaceGrant, { sessionId: SESSION, token, choice: 'always' })
  }
  const whole = await rig()
  expect(said(await always(whole))).toBe('answered ok')
  const prefilled = { ...SEED, lastWorkspaceFolders: ['/work/c'] }
  expect(await whole.saved()).toEqual({
    ...prefilled,
    folderAccess: ['/work/a', '/work/b', '/work/c'],
  })

  // Two saves in one answer, the prefill and then the grant: the second failing leaves the first.
  const rounds = await eachReadFailing(always)
  expect(rounds.map((round) => round.saved)).toEqual([SEED, prefilled, prefilled])
  for (const round of rounds) {
    expect(round.outcome).toMatch(SAID_WHY)
    expect(round.again).toBe('answered ok')
  }
})

it('复现: using the last folders keeps their list when a read of config.json fails', async () => {
  const prefill = (r: Rig): Promise<unknown> => r.call(workspaceUsePrefill, { sessionId: SESSION })
  const whole = await rig()
  expect(said(await prefill(whole))).toBe('answered ok')
  expect(await whole.saved()).toEqual({ ...SEED, lastWorkspaceFolders: ['/work/c', '/work/a'] })

  const rounds = await eachReadFailing(prefill)
  expect(rounds.map((round) => round.saved)).toEqual([SEED, SEED, SEED])
  // The second read is of the folders allowed for good: with none known, the answer asks again.
  expect(rounds.map((round) => round.outcome)).toEqual([
    expect.stringMatching(SAID_WHY),
    'answered ok',
    expect.stringMatching(SAID_WHY),
  ])
})

/** What `provider.configure` saves, and what is left when only the default model could not be. */
const PROVIDER_SAVES = [
  {
    what: 'the first key',
    seed: { ...SEED, provider: null, defaultModelByProfile: {} },
    save: { id: 'zhipu', values: { apiKey: 'sk-first-key' } },
    // A key is not in the file: without the default it says what it said.
    withoutDefault: (seed: Config) => seed,
  },
  {
    what: 'a moved address and its key',
    seed: SEED,
    save: { id: RELAY, values: { apiKey: 'sk-moved-key', baseURL: 'https://moved.example/v1' } },
    withoutDefault: (_seed: Config, done: Config) => done,
  },
  {
    what: 'a moved address',
    seed: SEED,
    save: { id: 'ollama', values: { baseURL: 'http://127.0.0.1:11500' } },
    withoutDefault: (_seed: Config, done: Config) => done,
  },
]

it.each(PROVIDER_SAVES)(
  '复现: provider.configure ($what) loses no saved setting when a read of config.json fails',
  async ({ seed, save, withoutDefault }) => {
    const whole = await rig(seed)
    expect(said(await whole.call(providerConfigure, save))).toBe('answered ok')
    const done = await whole.saved()
    expect(done).not.toEqual(seed)

    const rounds = await eachReadFailing((r) => r.call(providerConfigure, save), seed)
    // Its own read and the write's refuse the save. The last read is for the default model a first
    // key sets, after the save is done: its failure is only logged.
    expect(rounds.map((round) => round.saved)).toEqual([seed, seed, withoutDefault(seed, done)])
    expect(rounds.map((round) => round.outcome)).toEqual([
      expect.stringMatching(SAID_WHY),
      expect.stringMatching(SAID_WHY),
      'answered ok',
    ])
    expect(rounds.map((round) => round.again)).toEqual(rounds.map(() => 'answered ok'))
  },
)

it('复现: a custom vendor’s key is not refused as unknown when a read of config.json fails', async () => {
  const r = await rig()
  r.failRead(1)
  await expect(saveCustomVendorKey(r.vendors, VENDOR, 'sk-new-key')).rejects.toThrow(
    'config.json could not be read (EMFILE)',
  )
  r.failRead(0)
  expect(await saveCustomVendorKey(r.vendors, VENDOR, 'sk-new-key')).toEqual({ ok: true })
})

it('a read that nothing is saved from still falls back to the defaults, with one line that names no path', async () => {
  // Startup and the send path take these: a passing failure must not keep the app from opening.
  const r = await rig()
  const log = vi.fn<(line: string) => void>()
  r.failRead(1)
  expect(await readConfig(r.host.fs, r.host.identity, log)).toEqual(configSchema.parse({}))
  expect(log.mock.calls).toEqual([
    ['[config] config.json could not be read (EMFILE); the defaults are used for this read'],
  ])
  expect(ids((await readConfig(r.host.fs, r.host.identity, log)).mcpServers)).toEqual([
    'notes',
    'files',
  ])
  expect(log).toHaveBeenCalledOnce()
})

it('a file that does not parse is read as the defaults and saved over, as custom-vendors §存储 accepts', async () => {
  const r = await rig()
  await r.host.fs.writeFile(configPath(r.host.identity), '{"mcpServers": [,')
  expect(said(await r.mcp.setEnabled('notes', false))).toBe('not-found')
  await writeConfig(r.host.fs, r.host.identity, { locale: 'en' })
  expect(await r.saved()).toEqual(configSchema.parse({ locale: 'en' }))
})
