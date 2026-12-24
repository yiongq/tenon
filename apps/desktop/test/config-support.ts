/**
 * A profile with something in every setting, and every way the app saves one: for the tests of what a
 * save may cost the rest of `config.json` (config-read-failure.test.ts, config-kept.test.ts).
 */
import { randomUUID } from 'node:crypto'
import {
  configSchema,
  providerSelect,
  sandboxSetSettings,
  sessionSelectModel,
  workspaceGrant,
  workspaceRevokeAccess,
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
import { createProviderView } from '../src/main/custom-vendors/registry.js'
import {
  createCustomVendor,
  deleteCustomVendor,
  updateCustomVendor,
} from '../src/main/custom-vendors/store.js'
import { createFolderGrants } from '../src/main/folder-grants.js'
import { configPath, writeConfig } from '../src/main/host/profile.js'
import { createMcpConsent } from '../src/main/mcp/consent.js'
import { createMcpStore } from '../src/main/mcp/store.js'
import { registerModelRoutes } from '../src/main/model-routes.js'
import { registerProviderRoutes } from '../src/main/provider-routes.js'
import { registerSandboxRoutes } from '../src/main/sandbox-routes.js'
import { registerWorkspaceRoutes } from '../src/main/workspace.js'
import { wiringFixture } from './sandbox/wiring-support.js'

export const SESSION = '5c1d9a2e-6b3d-4a71-9f52-0c8de7a11b91'
export const VENDOR = 'custom-0b7e1c5a-3d2f-4e6a-9b8c-1d2e3f4a5b6c'
/** A definition whose address may move: the official ones take their own origin only (M6 §点名 (a)). */
export const RELAY = 'relay'
export const OTHER_VENDOR = 'custom-1c8f2d6b-3d2f-4e6a-9b8c-1d2e3f4a5b6c'

export const vendor = (id: string): Config['customVendors'][number] => ({
  id,
  displayName: 'Relay',
  wire: 'openai-chat',
  baseURL: 'https://relay.example/v1',
  models: [{ id: 'model-a', contextLimit: 128_000, maxOutputTokens: 8_000 }],
})
export const connector = (id: string): McpServer => ({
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
export const SEED: Config = configSchema.parse({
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

export const ids = (rows: readonly { readonly id: string }[]): string[] => rows.map((row) => row.id)

const quiet = (): void => {}

export async function rig(seed: Config = SEED) {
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
export type Rig = Awaited<ReturnType<typeof rig>>

export interface Save {
  readonly name: string
  readonly run: (r: Rig) => Promise<unknown>
  /** What the file says once the save is in it; every key not named here stays as it was. */
  readonly after: (saved: Config) => Partial<Config>
}

export const SAVES: readonly Save[] = [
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

export const said = (answer: unknown): string =>
  typeof answer === 'object' && answer !== null && 'ok' in answer && answer.ok === false
    ? String((answer as { code?: unknown }).code)
    : 'answered ok'

/** 「以后都允许」 for a folder: the prefill first, then the grant. */
export const allowAlways = (r: Rig): Promise<unknown> => {
  const { token } = r.grants.mint(SESSION, [absolutePath('/work/c')])
  return r.call(workspaceGrant, { sessionId: SESSION, token, choice: 'always' })
}
