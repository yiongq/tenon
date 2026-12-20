/**
 * Choosing a model (spec 02 §模型选择, §表外模型与不发工具, 01 修补 6; plan step 19): the five layers
 * and the data-flow check in the Run connector (旧 107, 旧 184's connector half), the key bound to
 * its host (旧 49, 旧 109), what `provider.list` gives the menu, and the two session routes.
 * The in-memory host stores per-provider keys and records request URLs and bodies without sending them.
 */
import {
  ANTHROPIC_PROVIDER_ID,
  OLLAMA_PROVIDER_ID,
  ProviderConfigMissingError,
  ZHIPU_PROVIDER_ID,
  anthropicDefinition,
  arrangeFamilies,
  createMemoryHost,
  createMemoryTapeStore,
  createProviderRegistry,
  createSessionService,
  keyFor,
  registerBuiltinProviders,
  zhipuDefinition,
} from '@tenon-app/kernel'
import type {
  AbsolutePath,
  HostAdapter,
  HostSecrets,
  ModelChoice,
  ProviderDefinition,
  ProviderRegistry,
  RunConnector,
  SessionService,
} from '@tenon-app/kernel'
import type { IpcMainLike, ProviderEntryContract } from '@tenon-app/contracts'
import { createCounterIds, createTestLoopPorts, fakeNetwork } from '@tenon-app/kernel/testing'
import { describe, expect, it, vi } from 'vitest'
import { endpointOf } from '../src/main/endpoint.js'
import { readConfig, writeConfig } from '../src/main/host/profile.js'
import { registerModelRoutes } from '../src/main/model-routes.js'
import { registerProviderRoutes } from '../src/main/provider-routes.js'
import { createProviderView } from '../src/main/custom-vendors/registry.js'
import { createRunConnector } from '../src/main/run-assembly.js'
import { confirmHostFor } from '../src/renderer/src/lib/data-flow.js'
import { PLAIN_TEXT_FRAMES as ANTHROPIC_TEXT } from '../../../packages/kernel/test/provider/fixtures/anthropic-sse.js'
import {
  PLAIN_TEXT_FRAMES as OPENAI_TEXT,
  turnFrames,
} from '../../../packages/kernel/test/provider/fixtures/openai-sse.js'
import { startFakeAnthropic } from './support/fake-anthropic.js'
import { ANTHROPIC_ORIGIN, seamNetwork } from './support/seam-network.js'

const SESSION = '5c1d9a2e-6b3d-4a71-9f52-0c8de7a11b91'
const KEY = 'sk-bound-key-1'

type Handler = (event: unknown, payload: unknown) => unknown

/**
 * A definition under another id, whose address may move: 02 不变量 4 and 5 bind a key to its host for
 * every definition, and zhipu and anthropic themselves now take their official origin only (M6
 * §点名 (a)), so the moves below are a relay's. Its rows and the client it builds stay the base's.
 */
function relayOf(base: ProviderDefinition, id: string): ProviderDefinition {
  return { ...base, id }
}
/** zhipu's definition (the OpenAI wire) and anthropic's, as relays. */
const RELAY = 'relay'
const RELAY_ANTHROPIC = 'relay-anthropic'

function registry(): ProviderRegistry {
  const providers = createProviderRegistry()
  registerBuiltinProviders(providers)
  providers.register(relayOf(zhipuDefinition, RELAY))
  providers.register(relayOf(anthropicDefinition, RELAY_ANTHROPIC))
  return providers
}

async function freshHost(secrets?: HostSecrets): Promise<HostAdapter> {
  const memory = createMemoryHost()
  const host: HostAdapter = secrets === undefined ? memory : { ...memory, secrets }
  await host.fs.mkdirp(host.identity.profileDir as AbsolutePath)
  return host
}

function secretKey(host: HostAdapter, providerId: string, name: string): string {
  return keyFor(host.identity, 'provider', providerId, name)
}

interface Routes {
  readonly host: HostAdapter
  call(channel: string, payload: unknown): Promise<unknown>
  list(): Promise<ProviderEntryContract[]>
}

async function routes(
  o: {
    host?: HostAdapter
    env?: Record<string, string>
    isPackaged?: boolean
    sessions?: SessionService | null
    gate?: Promise<void>
  } = {},
): Promise<Routes> {
  const host = o.host ?? (await freshHost())
  const handlers = new Map<string, Handler>()
  const ipcMain: IpcMainLike = {
    handle(channel, listener) {
      handlers.set(channel, listener as Handler)
    },
  }
  const providers = registry()
  registerProviderRoutes({
    ipcMain,
    host,
    providers,
    env: o.env ?? {},
    isPackaged: o.isPackaged ?? false,
    log: () => {},
  })
  registerModelRoutes({
    ipcMain,
    sessions: o.sessions ?? null,
    providers,
    host,
    ...(o.gate === undefined ? {} : { gate: o.gate }),
  })
  const call = async (channel: string, payload: unknown): Promise<unknown> => {
    const handler = handlers.get(channel)
    if (handler === undefined) throw new Error(`no handler for ${channel}`)
    return handler({}, payload)
  }
  return {
    host,
    call,
    async list() {
      const result = (await call('provider.list', {})) as {
        ok: boolean
        data: ProviderEntryContract[]
      }
      expect(result.ok).toBe(true)
      return result.data
    },
  }
}

const entryOf = (entries: readonly ProviderEntryContract[], id: string): ProviderEntryContract => {
  const found = entries.find((entry) => entry.id === id)
  if (found === undefined) throw new Error(`no ${id}`)
  return found
}

describe('provider.list for the menu (01 修补 6)', () => {
  it('claude-5-5-models 验收 16: marks, lists and names each row, with its levels and where the provider sends', async () => {
    const r = await routes()
    const entries = await r.list()
    const anthropic = entryOf(entries, ANTHROPIC_PROVIDER_ID)
    expect(anthropic.endpoint).toEqual({ host: 'api.anthropic.com', reach: 'public' })
    const sonnet = anthropic.models.find((row) => row.id === 'claude-sonnet-5')
    expect(sonnet).toMatchObject({
      mark: 'verified',
      family: 'sonnet',
      familyNameKey: 'model.family.sonnet',
      listing: 'more',
      nameKey: 'model.name.sonnet5',
      purposeKey: 'model.purpose.sonnet5',
      effortLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
      defaultEffort: 'high',
    })
    // Opus 5 is legacy, under 更多模型 ›; Haiku 4.5 thinks on a budget and has no submenu (旧 186).
    expect(anthropic.models.find((row) => row.id === 'claude-opus-5')?.listing).toBe('more')
    expect(
      anthropic.models.find((row) => row.id === 'claude-haiku-4-5-20251001')?.effortLevels,
    ).toBeUndefined()
    expect(anthropic.models.find((row) => row.id === 'claude-haiku-4-5-20251001')?.listing).toBe(
      'more',
    )
    expect(anthropic.models.find((row) => row.id === 'claude-haiku-5-5')).toMatchObject({
      effortLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
      defaultEffort: 'medium',
    })
    const zhipu = entryOf(entries, ZHIPU_PROVIDER_ID)
    expect(zhipu.models.find((row) => row.id === 'glm-5.3-flash')?.effortLevels).toEqual([
      'low',
      'high',
      'max',
    ])
    // Both vendors' rows carry their family, so both settings cards list the pointers first.
    for (const [id, family, familyNameKey] of [
      ['glm-5.3', 'glm', 'model.family.glm'],
      ['glm-5.3-flash', 'glm-flash', 'model.family.glmflash'],
      ['glm-5.3-flashx', 'glm-flashx', 'model.family.glmflashx'],
      ['glm-4.6', 'glm', 'model.family.glm'],
    ] as const)
      expect(zhipu.models.find((row) => row.id === id)).toMatchObject({ family, familyNameKey })
    expect(zhipu.models.find((row) => row.id === 'glm-4.6')?.listing).toBe('more')
    expect(zhipu.models.find((row) => row.id === 'glm-4.6')?.effortLevels).toBeUndefined()
    const ollama = entryOf(entries, OLLAMA_PROVIDER_ID)
    expect(ollama.endpoint).toEqual({ host: 'localhost', reach: 'loopback' })
    expect(ollama.models.every((row) => row.mark === 'local-text-only')).toBe(true)
    expect(ollama.models.find((row) => row.id === 'qwen3:8b')?.effortLevels).toBeUndefined()
    expect(
      ollama.models.every((row) => row.family === undefined && row.familyNameKey === undefined),
    ).toBe(true)
    // The new user's fallback, a definition's first row, is never under 更多模型 ›.
    expect(entries.every((entry) => entry.models[0]?.listing !== 'more')).toBe(true)
  })

  it('names a private Ollama host by its address, not as this computer (旧 185)', async () => {
    const r = await routes()
    await writeConfig(r.host.fs, r.host.identity, {
      providerConfig: { [OLLAMA_PROVIDER_ID]: { baseURL: 'http://192.168.1.20:11434/v1/' } },
    })
    expect(entryOf(await r.list(), OLLAMA_PROVIDER_ID).endpoint).toEqual({
      host: '192.168.1.20',
      reach: 'private',
    })
  })
})

describe('「已配置」 is what this build can use (旧 109)', () => {
  it('counts an environment key on a development build only', async () => {
    const env = { ANTHROPIC_API_KEY: KEY }
    const dev = await routes({ env, isPackaged: false })
    expect(entryOf(await dev.list(), ANTHROPIC_PROVIDER_ID).configured).toBe(true)
    const packaged = await routes({ env, isPackaged: true })
    const entry = entryOf(await packaged.list(), ANTHROPIC_PROVIDER_ID)
    expect(entry.configured).toBe(false)
    expect(entry.configKeys.find((key) => key.name === 'apiKey')?.configured).toBe(false)
  })

  it('does not count a key bound to another host than the one the provider sends to', async () => {
    const host = await freshHost()
    await host.secrets.set(secretKey(host, ANTHROPIC_PROVIDER_ID, 'apiKey'), KEY)
    // The keychain key belongs to the stored (here: default) base URL; the dev variable moves the
    // endpoint elsewhere, so a send would be refused, and the card must not claim it is ready.
    const r = await routes({ host, env: { ANTHROPIC_BASE_URL: 'https://relay.example/' } })
    const entry = entryOf(await r.list(), ANTHROPIC_PROVIDER_ID)
    expect(entry.configKeys.find((key) => key.name === 'apiKey')?.configured).toBe(false)
    expect(entry.configured).toBe(false)
  })

  it('is not ready while one of two keys is bound elsewhere, as the send refuses it (s19-spec-3)', async () => {
    // The keychain apiKey belongs to the saved official address, which is in force; the dev
    // authToken to the relay the dev base URL names. The send refuses while any present key is
    // unbound (step 19's reading ③), so the menu must not list the provider as ready although one
    // credential is usable. The saved address keeps the relay out of force, so this is the binding
    // check and not the official-origin refusal (M6 §点名 (a)).
    const host = await freshHost()
    await writeConfig(host.fs, host.identity, {
      providerConfig: { [ANTHROPIC_PROVIDER_ID]: { baseURL: 'https://api.anthropic.com' } },
    })
    await host.secrets.set(secretKey(host, ANTHROPIC_PROVIDER_ID, 'apiKey'), KEY)
    const env = { ANTHROPIC_AUTH_TOKEN: 'tok-relay', ANTHROPIC_BASE_URL: 'https://relay.example/' }
    const entry = entryOf(await (await routes({ host, env })).list(), ANTHROPIC_PROVIDER_ID)
    expect(entry.refused).toBeUndefined()
    expect(entry.configKeys.find((key) => key.name === 'apiKey')?.configured).toBe(true)
    expect(entry.configKeys.find((key) => key.name === 'authToken')?.configured).toBe(false)
    expect(entry.configured).toBe(false)
    const connector = createRunConnector({ host, providers: registry(), env, log: () => {} })
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice: {
        providerId: ANTHROPIC_PROVIDER_ID,
        modelId: 'claude-sonnet-5',
        effort: null,
        capabilitySource: 'builtin',
      },
      signal: new AbortController().signal,
    })
    expect(() => assembly.provider()).toThrow(ProviderConfigMissingError)
  })
})

describe('02 不变量 4 / 02 不变量 5: the key is bound to its host (A9; 旧 49)', () => {
  // The moves are a relay's: zhipu and anthropic refuse another origin outright (M6 §点名 (a)).
  it('refuses a save that moves the host without the stored key, and writes nothing', async () => {
    const r = await routes()
    await r.host.secrets.set(secretKey(r.host, RELAY, 'apiKey'), KEY)
    expect(
      await r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://gateway.example/api/paas/v4/' },
      }),
    ).toEqual({ ok: true, data: { ok: false, code: 'key-host-binding', configKey: 'baseURL' } })
    expect(await r.host.secrets.get(secretKey(r.host, RELAY, 'apiKey'))).toBe(KEY)
    expect((await readConfig(r.host.fs, r.host.identity)).providerConfig).toEqual({})
    // With the key typed again, the move goes through and the key is the new one.
    expect(
      await r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://gateway.example/api/paas/v4/', apiKey: 'sk-new' },
      }),
    ).toEqual({ ok: true, data: { ok: true } })
    expect(await r.host.secrets.get(secretKey(r.host, RELAY, 'apiKey'))).toBe('sk-new')
  })

  it('asks for every stored credential of an Anthropic-wire definition, and refuses ollama.com for Ollama', async () => {
    const r = await routes()
    await r.host.secrets.set(secretKey(r.host, RELAY_ANTHROPIC, 'apiKey'), KEY)
    await r.host.secrets.set(secretKey(r.host, RELAY_ANTHROPIC, 'authToken'), 'tok')
    const move = { baseURL: 'https://relay.example/' }
    expect(
      await r.call('provider.configure', {
        id: RELAY_ANTHROPIC,
        values: { ...move, apiKey: 'sk-new' },
      }),
    ).toMatchObject({ data: { ok: false, code: 'key-host-binding' } })
    // 「什么都不写」: the typed key is not stored early, and the host still reads as the old one.
    expect(await r.host.secrets.get(secretKey(r.host, RELAY_ANTHROPIC, 'apiKey'))).toBe(KEY)
    expect(await r.host.secrets.get(secretKey(r.host, RELAY_ANTHROPIC, 'authToken'))).toBe('tok')
    expect((await readConfig(r.host.fs, r.host.identity)).providerConfig).toEqual({})
    expect(
      await r.call('provider.configure', {
        id: RELAY_ANTHROPIC,
        values: { ...move, apiKey: 'sk-new', authToken: '' },
      }),
    ).toEqual({ ok: true, data: { ok: true } })
    expect(await r.host.secrets.get(secretKey(r.host, RELAY_ANTHROPIC, 'authToken'))).toBeNull()
    const saved = (await readConfig(r.host.fs, r.host.identity)).providerConfig
    // Ollama declares no secret (its apiKey lives in config.json), so this keychain entry is
    // planted only to see that a refusal neither stores the typed key there nor clears it.
    const ollamaKey = secretKey(r.host, OLLAMA_PROVIDER_ID, 'apiKey')
    await r.host.secrets.set(ollamaKey, 'sk-planted')
    // The fully qualified spellings are the same hosts (s19-safety-6).
    for (const baseURL of [
      'https://ollama.com/v1/',
      'https://eu.ollama.com/v1/',
      'https://ollama.com./v1/',
      'https://api.ollama.com.:443/v1/',
    ]) {
      expect(
        // oxlint-disable-next-line no-await-in-loop -- one save at a time
        await r.call('provider.configure', {
          id: OLLAMA_PROVIDER_ID,
          values: { baseURL, apiKey: 'sk-cloud' },
        }),
      ).toMatchObject({ data: { ok: false, code: 'key-host-binding', configKey: 'baseURL' } })
      // 「config.json 和钥匙串不变」.
      // oxlint-disable-next-line no-await-in-loop -- one save at a time
      expect((await readConfig(r.host.fs, r.host.identity)).providerConfig).toEqual(saved)
      // oxlint-disable-next-line no-await-in-loop -- one save at a time
      expect(await r.host.secrets.get(ollamaKey)).toBe('sk-planted')
    }
  })

  it('stops with no key when the new key cannot be stored, and the send is then refused', async () => {
    const store = new Map<string, string>()
    const secrets: HostSecrets = {
      get: (key) => Promise.resolve(store.get(key) ?? null),
      set: (key, value) => {
        // A keychain that refuses a value this large (2560 bytes on some platforms).
        if (value.length > 2560) return Promise.reject(new Error('the value is too large'))
        store.set(key, value)
        return Promise.resolve()
      },
      delete: (key) => {
        store.delete(key)
        return Promise.resolve()
      },
    }
    const host = await freshHost(secrets)
    const r = await routes({ host })
    store.set(secretKey(host, RELAY, 'apiKey'), KEY)
    const result = await r.call('provider.configure', {
      id: RELAY,
      values: { baseURL: 'https://gateway.example/api/paas/v4/', apiKey: 'x'.repeat(3000) },
    })
    expect(result).toMatchObject({ ok: false })
    expect(store.size).toBe(0)
    expect((await readConfig(host.fs, host.identity)).providerConfig[RELAY]?.['baseURL']).toBe(
      'https://gateway.example/api/paas/v4/',
    )
    // No key: a send is a configuration error, and nothing reaches the network.
    let requests = 0
    const connector = createRunConnector({
      host: {
        ...host,
        network: {
          fetchUntrusted: createMemoryHost().network.fetchUntrusted,
          fetch: () => ((requests += 1), Promise.reject(new Error('no'))),
        },
      } as HostAdapter,
      providers: registry(),
      env: {},
    })
    const choice: ModelChoice = {
      providerId: RELAY,
      modelId: 'glm-5.3-flash',
      effort: null,
      capabilitySource: 'builtin',
    }
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice,
      signal: new AbortController().signal,
    })
    expect(() => assembly.provider()).toThrow(ProviderConfigMissingError)
    expect(requests).toBe(0)
  })

  it('stops with no key when the second of two new keys cannot be stored (s19-spec-4)', async () => {
    const store = new Map<string, string>()
    const secrets: HostSecrets = {
      get: (key) => Promise.resolve(store.get(key) ?? null),
      set: (key, value) => {
        if (value.length > 2560) return Promise.reject(new Error('the value is too large'))
        store.set(key, value)
        return Promise.resolve()
      },
      delete: (key) => {
        store.delete(key)
        return Promise.resolve()
      },
    }
    const host = await freshHost(secrets)
    const r = await routes({ host })
    store.set(secretKey(host, RELAY_ANTHROPIC, 'apiKey'), KEY)
    // apiKey is declared first and stores; authToken is over the keychain's limit and fails.
    const result = await r.call('provider.configure', {
      id: RELAY_ANTHROPIC,
      values: { baseURL: 'https://relay.example/', apiKey: 'sk-new', authToken: 'x'.repeat(3000) },
    })
    expect(result).toMatchObject({ ok: false })
    expect([...store.keys()]).toEqual([])
    expect(
      (await readConfig(host.fs, host.identity)).providerConfig[RELAY_ANTHROPIC]?.['baseURL'],
    ).toBe('https://relay.example/')
  })

  it('stops with no key and the old host when config.json cannot be written after the delete', async () => {
    const memory = createMemoryHost()
    await memory.fs.mkdirp(memory.identity.profileDir as AbsolutePath)
    let failWrite = false
    const host: HostAdapter = {
      ...memory,
      fs: {
        ...memory.fs,
        readFile: (path, opts) => memory.fs.readFile(path, opts),
        stat: (path) => memory.fs.stat(path),
        readdir: (path) => memory.fs.readdir(path),
        mkdirp: (path) => memory.fs.mkdirp(path),
        realpath: (path) => memory.fs.realpath(path),
        identity: (path) => memory.fs.identity(path),
        remove: (path) => memory.fs.remove(path),
        guarded: memory.fs.guarded,
        writeFile: (path, data) =>
          failWrite
            ? Promise.reject(new Error('the disk is full'))
            : memory.fs.writeFile(path, data),
      },
    }
    const r = await routes({ host })
    await host.secrets.set(secretKey(host, RELAY, 'apiKey'), KEY)
    failWrite = true
    const result = await r.call('provider.configure', {
      id: RELAY,
      values: { baseURL: 'https://gateway.example/api/paas/v4/', apiKey: 'sk-new' },
    })
    expect(result).toMatchObject({ ok: false })
    expect(await host.secrets.get(secretKey(host, RELAY, 'apiKey'))).toBeNull()
    expect((await readConfig(host.fs, host.identity)).providerConfig).toEqual({})
  })

  it('keeps each key paired with its host when two saves overlap', async () => {
    const r = await routes()
    await Promise.all([
      r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://one.example/api/paas/v4/', apiKey: 'sk-one' },
      }),
      r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://two.example/api/paas/v4/', apiKey: 'sk-two' },
      }),
    ])
    const baseURL = (await readConfig(r.host.fs, r.host.identity)).providerConfig[RELAY]?.[
      'baseURL'
    ]
    const key = await r.host.secrets.get(secretKey(r.host, RELAY, 'apiKey'))
    expect([baseURL, key]).toEqual(
      baseURL?.includes('two') === true
        ? ['https://two.example/api/paas/v4/', 'sk-two']
        : ['https://one.example/api/paas/v4/', 'sk-one'],
    )
  })

  it('refuses a move while the keychain cannot be read, before config.json is touched', async () => {
    const secrets: HostSecrets = {
      get: () => Promise.reject(new Error('the keychain is locked')),
      set: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    }
    const host = await freshHost(secrets)
    const r = await routes({ host })
    expect(
      await r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://gateway.example/api/paas/v4/' },
      }),
    ).toMatchObject({ data: { ok: false, code: 'key-host-binding' } })
    expect((await readConfig(host.fs, host.identity)).providerConfig).toEqual({})
  })

  it('refuses a move while the keychain cannot be cleared, before config.json is touched', async () => {
    // 「钥匙串读或删出错就整次拒绝、不写 config.json」: the key stays with the host it was saved for.
    const store = new Map<string, string>()
    const secrets: HostSecrets = {
      get: (key) => Promise.resolve(store.get(key) ?? null),
      set: (key, value) => {
        store.set(key, value)
        return Promise.resolve()
      },
      delete: () => Promise.reject(new Error('the keychain is locked')),
    }
    const host = await freshHost(secrets)
    const r = await routes({ host })
    store.set(secretKey(host, RELAY, 'apiKey'), KEY)
    expect(
      await r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://gateway.example/api/paas/v4/', apiKey: 'sk-new' },
      }),
    ).toEqual({ ok: true, data: { ok: false, code: 'key-host-binding', configKey: 'baseURL' } })
    expect((await readConfig(host.fs, host.identity)).providerConfig).toEqual({})
    expect(store.get(secretKey(host, RELAY, 'apiKey'))).toBe(KEY)
  })

  it('asks for no key again when a save keeps the stored host (01 修补 6「key 绑定主机」)', async () => {
    // The host a key is bound to is the STORED base URL's, not the declared default's: a new path
    // on the same relay is no move.
    const r = await routes()
    await writeConfig(r.host.fs, r.host.identity, {
      providerConfig: { [RELAY]: { baseURL: 'https://gateway.example/api/paas/v4/' } },
    })
    await r.host.secrets.set(secretKey(r.host, RELAY, 'apiKey'), KEY)
    expect(
      await r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://gateway.example/v4/' },
      }),
    ).toEqual({ ok: true, data: { ok: true } })
    expect(await r.host.secrets.get(secretKey(r.host, RELAY, 'apiKey'))).toBe(KEY)
    expect((await readConfig(r.host.fs, r.host.identity)).providerConfig[RELAY]?.['baseURL']).toBe(
      'https://gateway.example/v4/',
    )
  })

  it('refuses a send with a key bound elsewhere, before any request (发送前再核一次)', async () => {
    // The saved official address is in force; the environment key belongs to the environment's
    // relay (§点名 (a) leaves this the input that reaches the check).
    const host = await freshHost()
    await writeConfig(host.fs, host.identity, {
      providerConfig: { [ANTHROPIC_PROVIDER_ID]: { baseURL: 'https://api.anthropic.com' } },
    })
    let requests = 0
    const connector = createRunConnector({
      host: {
        ...host,
        network: {
          fetchUntrusted: createMemoryHost().network.fetchUntrusted,
          fetch: () => ((requests += 1), Promise.reject(new Error('no'))),
        },
      } as HostAdapter,
      providers: registry(),
      env: { ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: 'https://relay.example/' },
      log: () => {},
    })
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice: {
        providerId: ANTHROPIC_PROVIDER_ID,
        modelId: 'claude-sonnet-5',
        effort: null,
        capabilitySource: 'builtin',
      },
      signal: new AbortController().signal,
    })
    expect(() => assembly.provider()).toThrow(ProviderConfigMissingError)
    expect(requests).toBe(0)
  })
})

describe('a send reads the key and its host as one save left them (s19-safety-5)', () => {
  it('never pairs a key a save stored for the new host with the old base URL', async () => {
    // The keychain read of a send held open (an unanswered prompt) while a save moves the host:
    // 01 修补 6 「由上面的保存规则与锁保证 key 与地址始终配对」 must hold on the read side too.
    const store = new Map<string, string>()
    const reached = Promise.withResolvers<void>()
    const hold = Promise.withResolvers<void>()
    let first = true
    const secrets: HostSecrets = {
      get: async (key) => {
        if (first) {
          first = false
          reached.resolve()
          await hold.promise
        }
        return store.get(key) ?? null
      },
      set: (key, value) => {
        store.set(key, value)
        return Promise.resolve()
      },
      delete: (key) => {
        store.delete(key)
        return Promise.resolve()
      },
    }
    const host = await freshHost(secrets)
    await writeConfig(host.fs, host.identity, {
      providerConfig: { [RELAY]: { baseURL: 'https://a.example/api/paas/v4/' } },
    })
    store.set(secretKey(host, RELAY, 'apiKey'), 'sk-for-A')
    const sent: Array<{ url: string; auth: string | null }> = []
    const connector = createRunConnector({
      host: {
        ...host,
        network: {
          fetchUntrusted: createMemoryHost().network.fetchUntrusted,
          fetch: (input, init) => {
            sent.push({
              url: String(input),
              auth: new Headers(init?.headers as ConstructorParameters<typeof Headers>[0]).get(
                'authorization',
              ),
            })
            return Promise.reject(new Error('offline'))
          },
        },
      } as HostAdapter,
      providers: registry(),
      env: {},
    })
    const assembling = connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice: {
        providerId: RELAY,
        modelId: 'glm-5.3-flash',
        effort: null,
        capabilitySource: 'builtin',
      },
      signal: new AbortController().signal,
    })
    await reached.promise
    const r = await routes({ host })
    expect(
      await r.call('provider.configure', {
        id: RELAY,
        values: { baseURL: 'https://b.example/api/paas/v4/', apiKey: 'sk-for-B' },
      }),
    ).toEqual({ ok: true, data: { ok: true } })
    hold.resolve()
    const assembly = await assembling
    expect(assembly.endpointOrigin).toBe('https://b.example')
    const provider = assembly.provider()
    const encoded = provider.encode({
      model: assembly.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
      maxTokens: 16,
    })
    try {
      for await (const event of provider.stream(encoded, {
        identity: { runId: 'r1', requestSeq: 1, physicalAttempt: 1 },
      })) {
        if (event.type === 'error') break
      }
    } catch {
      // Offline on purpose: only where it went, and with which key, matters.
    }
    expect(sent.length).toBeGreaterThan(0)
    for (const request of sent) {
      expect(request.url.startsWith('https://b.example/')).toBe(true)
      expect(request.auth).toBe('Bearer sk-for-B')
    }
  })

  it('refuses the send, before any request, while saves keep moving its host during every read', async () => {
    // readSettledInputs gives up after its attempts with `settled: false`: a key that no single
    // save left beside this base URL is a configuration error, never a request.
    const store = new Map<string, string>()
    let host: HostAdapter | null = null
    let saves = 0
    const settings = { [RELAY]: { baseURL: 'https://a.example/api/paas/v4/' } }
    const secrets: HostSecrets = {
      get: async (key) => {
        // Another save moves this provider's host while the keychain is read. A save that leaves
        // its settings as they were cannot unpair a key from them, and does not count (rrE-2).
        if (host !== null) {
          saves += 1
          const baseURL = `https://a${String(saves)}.example/api/paas/v4/`
          await writeConfig(host.fs, host.identity, {
            providerConfig: { [RELAY]: { baseURL } },
          })
        }
        return store.get(key) ?? null
      },
      set: (key, value) => {
        store.set(key, value)
        return Promise.resolve()
      },
      delete: (key) => {
        store.delete(key)
        return Promise.resolve()
      },
    }
    host = await freshHost(secrets)
    await writeConfig(host.fs, host.identity, { providerConfig: settings })
    store.set(secretKey(host, RELAY, 'apiKey'), 'sk-for-A')
    let requests = 0
    const connector = createRunConnector({
      host: {
        ...host,
        network: {
          fetchUntrusted: createMemoryHost().network.fetchUntrusted,
          fetch: () => ((requests += 1), Promise.reject(new Error('no'))),
        },
      } as HostAdapter,
      providers: registry(),
      env: {},
    })
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice: {
        providerId: RELAY,
        modelId: 'glm-5.3-flash',
        effort: null,
        capabilitySource: 'builtin',
      },
      signal: new AbortController().signal,
    })
    expect(() => assembly.provider()).toThrow(
      expect.objectContaining({
        name: 'ProviderConfigMissingError',
        key: 'a key read while no save was moving its host',
      }),
    )
    expect(requests).toBe(0)
  })
})

describe('an environment key and a stored base URL on another host (旧 49, s19-spec-9)', () => {
  it('refuses the send before any request, and does not count the key as configured', async () => {
    // 01 修补 6: an environment key is valid for the environment's base URL or the default only —
    // never for a host config.json names. The saved address is the official one (the only one
    // anthropic takes, M6 §点名 (a)) and the environment's is a relay.
    const host = await freshHost()
    await writeConfig(host.fs, host.identity, {
      providerConfig: { [ANTHROPIC_PROVIDER_ID]: { baseURL: 'https://api.anthropic.com' } },
    })
    const env = { ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: 'https://relay.example/' }
    let requests = 0
    const connector = createRunConnector({
      host: {
        ...host,
        network: {
          fetchUntrusted: createMemoryHost().network.fetchUntrusted,
          fetch: () => ((requests += 1), Promise.reject(new Error('no'))),
        },
      } as HostAdapter,
      providers: registry(),
      env,
      log: () => {},
    })
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice: {
        providerId: ANTHROPIC_PROVIDER_ID,
        modelId: 'claude-sonnet-5',
        effort: null,
        capabilitySource: 'builtin',
      },
      signal: new AbortController().signal,
    })
    expect(() => assembly.provider()).toThrow(ProviderConfigMissingError)
    expect(requests).toBe(0)
    const entry = entryOf(await (await routes({ host, env })).list(), ANTHROPIC_PROVIDER_ID)
    expect(entry.configKeys.find((key) => key.name === 'apiKey')?.configured).toBe(false)
    expect(entry.configured).toBe(false)
  })
})

describe('the five layers and the data-flow check (旧 107, 旧 184)', () => {
  async function resolve(
    o: {
      config?: Parameters<typeof writeConfig>[2]
      env?: Record<string, string>
      profile?: 'chat' | 'cowork'
      sessionChoice?: ModelChoice | null
      previousOrigin?: string | null
      previousModel?: Parameters<RunConnector['resolveChoice']>[0]['previousModel']
      providers?: ProviderRegistry
    } = {},
  ): Promise<unknown> {
    const host = await freshHost()
    if (o.config !== undefined) await writeConfig(host.fs, host.identity, o.config)
    const connector = createRunConnector({
      host,
      providers: createProviderView({
        builtin: o.providers ?? registry(),
        identity: host.identity,
        config: await readConfig(host.fs, host.identity),
      }),
      env: o.env ?? {},
    })
    return connector.resolveChoice({
      sessionId: SESSION,
      profile: o.profile ?? 'chat',
      sessionChoice: o.sessionChoice ?? null,
      previousOrigin: o.previousOrigin ?? null,
      previousModel: o.previousModel ?? null,
    })
  }
  const flash = { id: ZHIPU_PROVIDER_ID, modelId: 'glm-5.3-flash' }
  const opus = { id: ANTHROPIC_PROVIDER_ID, modelId: 'claude-opus-5-5' }

  it.each(['profile', 'provider'] as const)(
    'claude-5-5-models 验收 14: resolves a %s pointer and falls back to its pinned id without changing provider',
    async (layer) => {
      const resolveSaved = (selection: {
        id: string
        modelId: string
        latestOf: string
        source?: 'user'
      }) =>
        resolve({
          config:
            layer === 'profile'
              ? { defaultModelByProfile: { chat: selection } }
              : { provider: selection },
        })
      expect(
        await resolveSaved({ id: 'anthropic', modelId: 'claude-opus-5', latestOf: 'opus' }),
      ).toMatchObject({ modelId: 'claude-opus-5-5', capabilitySource: 'builtin' })
      expect(
        await resolveSaved({ id: 'anthropic', modelId: 'claude-opus-5', latestOf: 'missing' }),
      ).toMatchObject({ modelId: 'claude-opus-5' })
      expect(
        await resolveSaved({ id: 'anthropic', modelId: 'removed', latestOf: 'missing' }),
      ).toMatchObject({ modelId: 'removed', capabilitySource: 'synthesized' })
      expect(
        await resolveSaved({
          id: 'anthropic',
          modelId: 'claude-opus-5',
          latestOf: 'opus',
          source: 'user',
        }),
      ).toMatchObject({ modelId: 'claude-opus-5' })
      expect(
        await resolveSaved({ id: 'ollama', modelId: 'my-local-model', latestOf: 'opus' }),
      ).toMatchObject({ providerId: 'ollama', modelId: 'my-local-model' })
    },
  )

  it('claude-5-5-models 验收 14: a missing Anthropic key refuses the send instead of using configured Zhipu', async () => {
    const network = fakeNetwork([])
    const host = createMemoryHost({ network })
    await host.fs.mkdirp(host.identity.profileDir as AbsolutePath)
    await writeConfig(host.fs, host.identity, {
      provider: { id: 'anthropic', modelId: 'claude-opus-5', latestOf: 'opus' },
    })
    const connector = createRunConnector({
      host,
      providers: registry(),
      env: { ZHIPU_API_KEY: KEY },
    })
    const choice = await connector.resolveChoice({
      sessionId: SESSION,
      profile: 'chat',
      sessionChoice: null,
      previousOrigin: null,
    })
    expect(choice).toMatchObject({ providerId: 'anthropic', modelId: 'claude-opus-5-5' })
    if ('needsConfirm' in choice) throw new Error('unexpected confirmation')
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice,
      signal: new AbortController().signal,
    })
    expect(() => assembly.provider()).toThrow(ProviderConfigMissingError)
    expect(network.callCount).toBe(0)
  })

  it.each(['pointer', 'fifth', 'pinned', 'sonnet'] as const)(
    'claude-5-5-models 验收 15: keeps the previous builtin under %s defaults; fresh and cleared sessions follow the new table',
    async (kind) => {
      const providers = createProviderRegistry()
      const raw = anthropicDefinition.builtinModels.map(({ listing: _listing, ...row }) => row)
      providers.register({
        ...anthropicDefinition,
        builtinModels: arrangeFamilies([
          { ...raw[0]!, id: 'claude-opus-6', family: 'opus', generation: [6, 0] },
          ...raw,
        ]),
      })
      providers.register(zhipuDefinition)
      const selected =
        kind === 'fifth'
          ? undefined
          : kind === 'pinned'
            ? flash
            : kind === 'sonnet'
              ? { ...opus, latestOf: 'sonnet' }
              : { ...opus, latestOf: 'opus' }
      const config = selected === undefined ? {} : { provider: selected }
      const previousModel = {
        providerId: 'anthropic',
        modelId: opus.modelId,
        capabilitySource: 'builtin' as const,
      }
      const expectedNew =
        kind === 'pinned'
          ? flash.modelId
          : kind === 'sonnet'
            ? 'claude-sonnet-5-5'
            : 'claude-opus-6'
      expect(await resolve({ providers, config, previousModel })).toMatchObject({
        modelId: opus.modelId,
      })
      expect(await resolve({ providers, config })).toMatchObject({ modelId: expectedNew })
      expect(await resolve({ providers, config, previousModel: null })).toMatchObject({
        modelId: expectedNew,
      })
      expect(
        await resolve({
          providers,
          config,
          previousModel: { ...previousModel, modelId: 'removed' },
        }),
      ).toMatchObject({ modelId: expectedNew })
    },
  )

  it('claude-5-5-models 验收 15: keeps builtin and user Ollama rows, rejects synthesized and removed instance rows, and checks the retained destination', async () => {
    const previousModel = {
      providerId: 'ollama',
      modelId: 'qwen3:8b',
      capabilitySource: 'builtin' as const,
    }
    expect(
      await resolve({ previousModel, previousOrigin: 'http://localhost:11434' }),
    ).toMatchObject({ modelId: 'qwen3:8b' })
    expect(
      await resolve({
        previousModel: { providerId: previousModel.providerId, modelId: previousModel.modelId },
        previousOrigin: 'http://localhost:11434',
      }),
    ).toMatchObject({ modelId: 'qwen3:8b' })
    expect(
      await resolve({
        previousModel: { ...previousModel, modelId: 'my-local-model', capabilitySource: 'user' },
        previousOrigin: 'http://localhost:11434',
      }),
    ).toMatchObject({ modelId: 'my-local-model', capabilitySource: 'user' })
    expect(
      await resolve({
        previousModel: {
          ...previousModel,
          modelId: 'my-local-model',
          capabilitySource: 'synthesized',
        },
        previousOrigin: 'http://localhost:11434',
      }),
    ).toEqual({ needsConfirm: { host: 'api.anthropic.com' } })
    expect(
      await resolve({
        previousModel,
        previousOrigin: 'http://localhost:11434',
        config: { providerConfig: { ollama: { baseURL: 'https://gpu.example.com/v1/' } } },
      }),
    ).toEqual({ needsConfirm: { host: 'gpu.example.com' } })
    const id = 'custom-11111111-1111-4111-8111-111111111111'
    const config = {
      customVendors: [
        {
          id,
          displayName: 'local',
          wire: 'openai-chat' as const,
          baseURL: 'http://localhost:11434/v1',
          models: [{ id: 'still-listed', contextLimit: 32000, maxOutputTokens: 4096 }],
        },
      ],
    }
    for (const capabilitySource of ['user', 'probed', 'builtin'] as const) {
      expect(
        // oxlint-disable-next-line no-await-in-loop -- independent prior capability sources
        await resolve({
          config,
          previousModel: { providerId: id, modelId: 'still-listed', capabilitySource },
        }),
      ).toMatchObject({ providerId: id, modelId: 'still-listed' })
      expect(
        // oxlint-disable-next-line no-await-in-loop -- independent prior capability sources
        await resolve({
          config,
          previousModel: { providerId: id, modelId: 'removed', capabilitySource },
        }),
      ).toMatchObject({ providerId: 'anthropic', modelId: opus.modelId })
    }
  })

  it('takes ① the session, ② the profile default, ③ provider, ④ the dev variables, ⑤ the first row', async () => {
    const own: ModelChoice = {
      providerId: OLLAMA_PROVIDER_ID,
      modelId: 'qwen3:8b',
      effort: null,
      capabilitySource: 'builtin',
    }
    expect(await resolve({ sessionChoice: own, config: { provider: flash } })).toEqual(own)
    expect(
      await resolve({
        profile: 'cowork',
        config: { provider: flash, defaultModelByProfile: { cowork: opus } },
      }),
    ).toMatchObject({ providerId: ANTHROPIC_PROVIDER_ID, modelId: 'claude-opus-5-5' })
    expect(
      await resolve({
        profile: 'chat',
        config: { provider: flash, defaultModelByProfile: { cowork: opus } },
      }),
    ).toMatchObject({ providerId: ZHIPU_PROVIDER_ID, modelId: 'glm-5.3-flash' })
    expect(
      await resolve({ env: { TENON_PROVIDER: ZHIPU_PROVIDER_ID, TENON_MODEL: 'glm-5.3-flashx' } }),
    ).toMatchObject({ providerId: ZHIPU_PROVIDER_ID, modelId: 'glm-5.3-flashx' })
    expect(await resolve()).toMatchObject({
      providerId: ANTHROPIC_PROVIDER_ID,
      modelId: 'claude-opus-5-5',
      effort: null,
      capabilitySource: 'builtin',
    })
    // A hand-typed default is the user's; a dev variable naming no row is a synthesis.
    expect(
      await resolve({
        config: { provider: { id: ZHIPU_PROVIDER_ID, modelId: 'glm-own', source: 'user' } },
      }),
    ).toMatchObject({ modelId: 'glm-own', capabilitySource: 'user' })
    expect(
      await resolve({ env: { TENON_PROVIDER: ZHIPU_PROVIDER_ID, TENON_MODEL: 'glm-dev-only' } }),
    ).toMatchObject({ modelId: 'glm-dev-only', capabilitySource: 'synthesized' })
  })

  it('asks before a default moves history from this machine or a private host to a public one', async () => {
    expect(await resolve({ previousOrigin: 'http://localhost:11434' })).toEqual({
      needsConfirm: { host: 'api.anthropic.com' },
    })
    expect(await resolve({ previousOrigin: 'http://192.168.1.20:11434' })).toEqual({
      needsConfirm: { host: 'api.anthropic.com' },
    })
    // Public to public, a fresh session, and a choice made in the menu are not asked about.
    expect(await resolve({ previousOrigin: 'https://open.bigmodel.cn' })).toMatchObject({
      providerId: ANTHROPIC_PROVIDER_ID,
    })
    expect(await resolve({ previousOrigin: null })).toMatchObject({
      providerId: ANTHROPIC_PROVIDER_ID,
    })
    expect(
      await resolve({
        previousOrigin: 'http://localhost:11434',
        sessionChoice: {
          providerId: ANTHROPIC_PROVIDER_ID,
          modelId: 'claude-sonnet-5',
          effort: null,
          capabilitySource: 'builtin',
        },
      }),
    ).toMatchObject({ providerId: ANTHROPIC_PROVIDER_ID })
  })

  it('reads a private host as the local side: this machine to a private network is not asked about (开放问题 11)', async () => {
    const ollamaDefault = { id: OLLAMA_PROVIDER_ID, modelId: 'qwen3:8b' }
    expect(
      await resolve({
        previousOrigin: 'http://localhost:11434',
        config: {
          provider: ollamaDefault,
          providerConfig: { [OLLAMA_PROVIDER_ID]: { baseURL: 'http://192.168.1.20:11434/v1/' } },
        },
      }),
    ).toMatchObject({ providerId: OLLAMA_PROVIDER_ID, modelId: 'qwen3:8b' })
  })

  it('compares with where the default sends now: the stored base URL, not the declared one (A9)', async () => {
    // Ollama's declared default is this machine; a stored public host is where the history would go.
    expect(
      await resolve({
        previousOrigin: 'http://localhost:11434',
        config: {
          provider: { id: OLLAMA_PROVIDER_ID, modelId: 'qwen3:8b' },
          providerConfig: { [OLLAMA_PROVIDER_ID]: { baseURL: 'https://gpu.example.com/v1/' } },
        },
      }),
    ).toEqual({ needsConfirm: { host: 'gpu.example.com' } })
    // And Anthropic's declared default is public, but a relay on this machine is not.
    expect(
      await resolve({
        previousOrigin: 'http://localhost:11434',
        config: {
          provider: { id: ANTHROPIC_PROVIDER_ID, modelId: 'claude-sonnet-5' },
          providerConfig: { [ANTHROPIC_PROVIDER_ID]: { baseURL: 'http://127.0.0.1:4000' } },
        },
      }),
    ).toMatchObject({ providerId: ANTHROPIC_PROVIDER_ID })
  })

  it('marks as the user’s only the hand-typed id it runs, not what TENON_MODEL filled in (旧 40, 旧 108)', async () => {
    // A blank hand-typed default (a hand-edited config.json) leaves the model to TENON_MODEL: a
    // synthesis the development variable named, not an id the user typed.
    expect(
      await resolve({
        config: { provider: { id: ZHIPU_PROVIDER_ID, modelId: ' ', source: 'user' } },
        env: { TENON_MODEL: 'glm-dev-only' },
      }),
    ).toMatchObject({
      providerId: ZHIPU_PROVIDER_ID,
      modelId: 'glm-dev-only',
      capabilitySource: 'synthesized',
    })
  })
})

describe('a hand-typed model (旧 40, 旧 108)', () => {
  it('runs on the conservative synthesis: no tools, no vision, no thinking', async () => {
    const host = await freshHost()
    const connector = createRunConnector({ host, providers: registry(), env: {} })
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice: {
        providerId: ZHIPU_PROVIDER_ID,
        modelId: 'glm-own',
        effort: null,
        capabilitySource: 'user',
      },
      signal: new AbortController().signal,
    })
    expect(assembly.capabilitySource).toBe('user')
    expect(assembly.endpointOrigin).toBe('https://open.bigmodel.cn')
    expect(assembly.model).toMatchObject({
      id: 'glm-own',
      supportsToolCalling: false,
      supportsVision: false,
      thinkingPreservationFormat: 'drop',
    })
    expect(assembly.model.thinkingSpec).toBeUndefined()
  })
})

describe('session.selectModel and session.modelChoice', () => {
  async function withSessions(
    o: {
      host?: HostAdapter
      gate?: Promise<void>
      /** Records each call the routes make into the session service. */
      asked?: string[]
    } = {},
  ): Promise<{ r: Routes; sessions: SessionService }> {
    const host = o.host ?? (await freshHost())
    const loop = createTestLoopPorts({})
    const sessions = createSessionService({
      host,
      tape: createMemoryTapeStore({ identity: host.identity }),
      ids: createCounterIds(),
      inspectors: [],
      connector: createRunConnector({ host, providers: registry(), env: {} }),
      protectedFiles: [],
    })
    sessions.bindLoop(loop)
    const asked = o.asked
    const seen: SessionService =
      asked === undefined
        ? sessions
        : {
            ...sessions,
            selectModel: (q) => (asked.push('selectModel'), sessions.selectModel(q)),
            effectiveModelChoice: (q) => (
              asked.push('effectiveModelChoice'),
              sessions.effectiveModelChoice(q)
            ),
          }
    return {
      r: await routes({
        host,
        sessions: seen,
        ...(o.gate === undefined ? {} : { gate: o.gate }),
      }),
      sessions,
    }
  }

  it.each([
    ['provider', 'custom-gone'],
    ['provider', 'unregistered-provider'],
    ['chat', 'custom-gone'],
    ['chat', 'unregistered-provider'],
    ['cowork', 'custom-gone'],
    ['cowork', 'unregistered-provider'],
  ] as const)(
    '复现 claude-5-5-models 验收 16: the menu repairs a dangling %s default for %s',
    async (layer, id) => {
      const { r, sessions } = await withSessions()
      const profile = layer === 'cowork' ? 'cowork' : 'chat'
      if (profile === 'cowork') {
        await sessions.selectProfile({
          sessionId: SESSION,
          profile,
          dedicated: '/home/u/Tenon/workspaces/x' as AbsolutePath,
        })
      }
      const dangling = { id, modelId: 'x' }
      await writeConfig(
        r.host.fs,
        r.host.identity,
        layer === 'provider'
          ? { provider: dangling }
          : { defaultModelByProfile: { [layer]: dangling } },
      )
      expect((await sessions.sessionFacts({ sessionId: SESSION })).chosen).toBeNull()
      expect(
        await r.call('session.selectModel', {
          sessionId: SESSION,
          providerId: 'anthropic',
          modelId: 'claude-opus-5-5',
          effort: null,
        }),
      ).toEqual({ ok: true, data: { ok: true } })
      const saved = { id: 'anthropic', modelId: 'claude-opus-5-5', latestOf: 'opus' }
      const config = await readConfig(r.host.fs, r.host.identity)
      expect(config.provider).toEqual(saved)
      expect(config.defaultModelByProfile[profile]).toEqual(saved)
      expect((await sessions.sessionFacts({ sessionId: SESSION })).chosen).toEqual({
        providerId: 'anthropic',
      })
      expect(await sessions.effectiveModelChoice({ sessionId: SESSION })).toEqual({
        providerId: 'anthropic',
        modelId: saved.modelId,
        effort: null,
        capabilitySource: 'builtin',
      })
    },
  )

  it.each([undefined, 'row'] as const)(
    '复现 claude-5-5-models 验收 16: clicking the current Opus row with intent %s preserves the chat default after a task chooses Haiku',
    async (intent) => {
      const { r, sessions } = await withSessions()
      const task = '7e2f0b1c-3d4a-4b5c-8d6e-9f0a1b2c3d4e'
      const nextChat = '7e2f0b1c-3d4a-4b5c-8d6e-9f0a1b2c3d4f'
      const nextTask = '7e2f0b1c-3d4a-4b5c-8d6e-9f0a1b2c3d50'
      const opus = { id: 'anthropic', modelId: 'claude-opus-5-5', latestOf: 'opus' }
      const haiku = { id: 'anthropic', modelId: 'claude-haiku-4-5-20251001' }
      expect((await sessions.sessionFacts({ sessionId: SESSION })).chosen).toBeNull()
      expect(await sessions.effectiveModelChoice({ sessionId: SESSION })).toMatchObject({
        modelId: opus.modelId,
      })
      expect(
        await r.call('session.selectModel', {
          sessionId: SESSION,
          providerId: opus.id,
          modelId: opus.modelId,
          effort: null,
          ...(intent === undefined ? {} : { intent }),
        }),
      ).toEqual({ ok: true, data: { ok: true } })
      await sessions.selectProfile({
        sessionId: task,
        profile: 'cowork',
        dedicated: '/home/u/Tenon/workspaces/x' as AbsolutePath,
      })
      expect(
        await r.call('session.selectModel', {
          sessionId: task,
          providerId: haiku.id,
          modelId: haiku.modelId,
          effort: null,
        }),
      ).toEqual({ ok: true, data: { ok: true } })
      const config = await readConfig(r.host.fs, r.host.identity)
      expect(config.defaultModelByProfile).toEqual({ chat: opus, cowork: haiku })
      expect(config.provider).toEqual(haiku)
      expect(await sessions.effectiveModelChoice({ sessionId: nextChat })).toMatchObject({
        providerId: opus.id,
        modelId: opus.modelId,
      })
      await sessions.selectProfile({
        sessionId: nextTask,
        profile: 'cowork',
        dedicated: '/home/u/Tenon/workspaces/y' as AbsolutePath,
      })
      expect(await sessions.effectiveModelChoice({ sessionId: nextTask })).toMatchObject({
        modelId: haiku.modelId,
      })
    },
  )

  it('claude-5-5-models 验收 16: clicking the current pinned row writes a family pointer', async () => {
    const { r } = await withSessions()
    const pinned = { id: 'anthropic', modelId: 'claude-opus-5-5' }
    await writeConfig(r.host.fs, r.host.identity, {
      provider: pinned,
      defaultModelByProfile: { chat: pinned, cowork: pinned },
    })
    expect(
      await r.call('session.selectModel', {
        sessionId: SESSION,
        providerId: pinned.id,
        modelId: pinned.modelId,
        effort: null,
        intent: 'row',
      }),
    ).toEqual({ ok: true, data: { ok: true } })
    const pointer = { ...pinned, latestOf: 'opus' }
    const config = await readConfig(r.host.fs, r.host.identity)
    expect(config.provider).toEqual(pointer)
    expect(config.defaultModelByProfile).toEqual({ chat: pointer, cowork: pinned })
  })

  it('claude-5-5-models 验收 16: an effort request for a different row also preserves defaults', async () => {
    const { r, sessions } = await withSessions()
    const before = await readConfig(r.host.fs, r.host.identity)
    expect(
      await r.call('session.selectModel', {
        sessionId: SESSION,
        providerId: 'anthropic',
        modelId: 'claude-sonnet-5-5',
        effort: 'low',
        intent: 'effort',
      }),
    ).toEqual({ ok: true, data: { ok: true } })
    expect(await readConfig(r.host.fs, r.host.identity)).toEqual(before)
    expect(await sessions.effectiveModelChoice({ sessionId: SESSION })).toMatchObject({
      providerId: 'anthropic',
      modelId: 'claude-sonnet-5-5',
      effort: 'low',
    })
  })

  it('claude-5-5-models 验收 16: records the choice and the profile’s default and provider — never the level as a default', async () => {
    const { r, sessions } = await withSessions()
    await sessions.selectProfile({
      sessionId: SESSION,
      profile: 'cowork',
      dedicated: '/home/u/Tenon/workspaces/x' as AbsolutePath,
    })
    expect(
      await r.call('session.selectModel', {
        sessionId: SESSION,
        providerId: ZHIPU_PROVIDER_ID,
        modelId: 'glm-5.3-flash',
        effort: 'high',
      }),
    ).toEqual({ ok: true, data: { ok: true } })
    const config = await readConfig(r.host.fs, r.host.identity)
    expect(config.defaultModelByProfile).toEqual({
      cowork: { id: ZHIPU_PROVIDER_ID, modelId: 'glm-5.3-flash', latestOf: 'glm-flash' },
    })
    expect(config.provider).toEqual({
      id: ZHIPU_PROVIDER_ID,
      modelId: 'glm-5.3-flash',
      latestOf: 'glm-flash',
    })
    expect(await r.call('session.modelChoice', { sessionId: SESSION })).toEqual({
      ok: true,
      data: {
        providerId: ZHIPU_PROVIDER_ID,
        modelId: 'glm-5.3-flash',
        effort: 'high',
        capabilitySource: 'builtin',
      },
    })
  })

  it('refuses a level the row does not list, and any level for a hand-typed id', async () => {
    const { r } = await withSessions()
    for (const [modelId, effort] of [
      ['glm-5.3-flash', 'medium'],
      ['glm-4.6', 'high'],
      ['glm-own', 'high'],
    ] as const) {
      expect(
        // oxlint-disable-next-line no-await-in-loop -- one choice at a time
        await r.call('session.selectModel', {
          sessionId: SESSION,
          providerId: ZHIPU_PROVIDER_ID,
          modelId,
          effort,
        }),
      ).toEqual({ ok: true, data: { ok: false, code: 'invalid-value', configKey: null } })
    }
    // A hand-typed id with no level is the user's (旧 40).
    await r.call('session.selectModel', {
      sessionId: SESSION,
      providerId: ZHIPU_PROVIDER_ID,
      modelId: 'glm-own',
      effort: null,
    })
    expect(await r.call('session.modelChoice', { sessionId: SESSION })).toMatchObject({
      data: { modelId: 'glm-own', capabilitySource: 'user' },
    })
  })

  it('answers neither route until startup recovery is done (plan step 19: 接启动恢复的闸)', async () => {
    const gate = Promise.withResolvers<void>()
    const asked: string[] = []
    const { r } = await withSessions({ gate: gate.promise, asked })
    let answered = 0
    const choosing = r
      .call('session.selectModel', {
        sessionId: SESSION,
        providerId: ZHIPU_PROVIDER_ID,
        modelId: 'glm-5.3-flash',
        effort: null,
      })
      .finally(() => (answered += 1))
    const reading = r
      .call('session.modelChoice', { sessionId: SESSION })
      .finally(() => (answered += 1))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(asked).toEqual([])
    expect(answered).toBe(0)
    expect((await readConfig(r.host.fs, r.host.identity)).provider).toBeNull()
    gate.resolve()
    expect(await choosing).toEqual({ ok: true, data: { ok: true } })
    expect(await reading).toMatchObject({ ok: true })
    expect(asked.toSorted()).toEqual(['effectiveModelChoice', 'selectModel'])
  })

  it('claude-5-5-models 验收 16: writes each profile’s default in the profile’s lock: two choices at once keep both (每个 profile 一把主进程锁)', async () => {
    // The first choice's config read is held (a slow disk) while a second choice, in the other
    // profile, arrives: outside the lock the second would be overwritten by a patch built on the
    // first's stale read.
    const memory = createMemoryHost()
    await memory.fs.mkdirp(memory.identity.profileDir as AbsolutePath)
    let hold: { reached: () => void; release: Promise<void> } | null = null
    const host: HostAdapter = {
      ...memory,
      fs: {
        ...memory.fs,
        readFile: async (path, opts) => {
          const data = await memory.fs.readFile(path, opts)
          const held = hold
          if (held !== null && path.endsWith('config.json')) {
            hold = null
            held.reached()
            await held.release
          }
          return data
        },
        stat: (path) => memory.fs.stat(path),
        readdir: (path) => memory.fs.readdir(path),
        mkdirp: (path) => memory.fs.mkdirp(path),
        realpath: (path) => memory.fs.realpath(path),
        identity: (path) => memory.fs.identity(path),
        remove: (path) => memory.fs.remove(path),
        guarded: memory.fs.guarded,
        writeFile: (path, data) => memory.fs.writeFile(path, data),
      },
    }
    const { r, sessions } = await withSessions({ host })
    const TASK = '7e2f0b1c-3d4a-4b5c-8d6e-9f0a1b2c3d4e'
    await sessions.selectProfile({
      sessionId: TASK,
      profile: 'cowork',
      dedicated: '/home/u/Tenon/workspaces/x' as AbsolutePath,
    })
    // Something read config.json before: the file exists, so each read goes through readFile.
    await writeConfig(host.fs, host.identity, {
      locale: 'en',
      defaultModelByProfile: { cowork: { id: 'anthropic', modelId: 'claude-sonnet-5' } },
    })
    const reached = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    hold = { reached: reached.resolve, release: release.promise }
    const first = r.call('session.selectModel', {
      sessionId: TASK,
      providerId: ANTHROPIC_PROVIDER_ID,
      modelId: 'claude-opus-5-5',
      effort: null,
    })
    await reached.promise
    const second = r.call('session.selectModel', {
      sessionId: SESSION,
      providerId: ZHIPU_PROVIDER_ID,
      modelId: 'glm-5.3-flash',
      effort: null,
    })
    await Promise.race([second, new Promise((resolve) => setTimeout(resolve, 20))])
    release.resolve()
    expect(await first).toEqual({ ok: true, data: { ok: true } })
    expect(await second).toEqual({ ok: true, data: { ok: true } })
    expect((await readConfig(host.fs, host.identity)).defaultModelByProfile).toEqual({
      cowork: { id: ANTHROPIC_PROVIDER_ID, modelId: 'claude-opus-5-5', latestOf: 'opus' },
      chat: { id: ZHIPU_PROVIDER_ID, modelId: 'glm-5.3-flash', latestOf: 'glm-flash' },
    })
  })

  it('falls back to the task default once a task session is cleared, not the chat’s (旧 37, 验收 33)', async () => {
    // The real connector's ② layer: a cleared cowork session carries its profile (resetSession's
    // carry) and no choice, so it reads `defaultModelByProfile.cowork` — not its own old choice, not
    // the chat default, not `provider`.
    const fake = await startFakeAnthropic({ chunks: ['ok'], delayMs: 1 })
    try {
      const memory = createMemoryHost({
        network: seamNetwork({ [ANTHROPIC_ORIGIN]: fake.baseURL }),
      })
      await memory.fs.mkdirp(memory.identity.profileDir as AbsolutePath)
      const host: HostAdapter = memory
      const env = { ANTHROPIC_API_KEY: KEY }
      const loop = createTestLoopPorts({})
      const sessions = createSessionService({
        host,
        tape: createMemoryTapeStore({ identity: host.identity }),
        ids: createCounterIds(),
        inspectors: [],
        connector: createRunConnector({ host, providers: registry(), env }),
        protectedFiles: [],
      })
      sessions.bindLoop(loop)
      const r = await routes({ host, sessions, env })
      await sessions.selectProfile({
        sessionId: SESSION,
        profile: 'cowork',
        dedicated: '/home/u/Tenon/workspaces/x' as AbsolutePath,
      })
      await r.call('session.selectModel', {
        sessionId: SESSION,
        providerId: ANTHROPIC_PROVIDER_ID,
        modelId: 'claude-sonnet-5',
        effort: null,
      })
      const sent = await sessions.send({ sessionId: SESSION, origin: null, text: 'hello' })
      if (sent.status !== 'started') throw new Error(`send answered ${JSON.stringify(sent)}`)
      await loop.runEnded({ runId: sent.runId })
      // Another task's choice moved the task default since; the chat default is something else.
      const opus = { id: ANTHROPIC_PROVIDER_ID, modelId: 'claude-opus-5-5' }
      const haiku = { id: ANTHROPIC_PROVIDER_ID, modelId: 'claude-haiku-4-5-20251001' }
      await writeConfig(host.fs, host.identity, {
        provider: haiku,
        defaultModelByProfile: { chat: haiku, cowork: opus },
      })
      const modelOf = async (): Promise<unknown> =>
        ((await r.call('session.modelChoice', { sessionId: SESSION })) as { data: unknown }).data
      expect(await modelOf()).toMatchObject({ modelId: 'claude-sonnet-5' })
      await sessions.resetSession(SESSION)
      expect(await sessions.sessionFacts({ sessionId: SESSION })).toMatchObject({
        profile: 'cowork',
      })
      expect(await modelOf()).toMatchObject({ modelId: 'claude-opus-5-5' })
    } finally {
      await fake.close()
    }
  })
})

/** Drive the real desktop resolver through kernel facts, without sockets or stored credentials. */
async function runningModels(
  options: {
    local?: 'builtin' | 'user' | 'synthesized'
    providers?: ProviderRegistry
    firstFrames?: readonly string[]
  } = {},
) {
  const reply = {
    kind: 'sse' as const,
    frames: options.local === undefined ? ANTHROPIC_TEXT : OPENAI_TEXT,
  }
  const network = fakeNetwork([
    { ...reply, frames: options.firstFrames ?? reply.frames },
    reply,
    reply,
    reply,
  ])
  const host = createMemoryHost({ network })
  await host.fs.mkdirp(host.identity.profileDir as AbsolutePath)
  const tape = createMemoryTapeStore({ identity: host.identity })
  const loop = createTestLoopPorts({})
  const env: Record<string, string> = options.local === undefined ? { ANTHROPIC_API_KEY: KEY } : {}
  if (options.local === 'synthesized')
    Object.assign(env, { TENON_PROVIDER: 'ollama', TENON_MODEL: 'my-local-model' })
  const providers = options.providers ?? registry()
  const connector = createRunConnector({ host, providers, env })
  const sessions = createSessionService({
    host,
    tape,
    ids: createCounterIds(),
    inspectors: [],
    connector,
    protectedFiles: [],
  })
  sessions.bindLoop(loop)
  if (options.local === 'builtin' || options.local === 'user') {
    await writeConfig(host.fs, host.identity, {
      provider: {
        id: 'ollama',
        modelId: options.local === 'user' ? 'my-local-model' : 'qwen3:8b',
        ...(options.local === 'user' ? { source: 'user' as const } : {}),
      },
    })
  }
  const r = await routes({ host, sessions, env })
  const sendModel = async (sessionId = SESSION) => {
    const sent = await sessions.send({ sessionId, origin: null, text: 'hello' })
    if (sent.status === 'started') {
      const ended = await loop.runEnded({ runId: sent.runId })
      if (ended.reason.code !== 'completed') throw new Error(`Run ended: ${JSON.stringify(ended)}`)
    }
    return sent
  }
  const selected = async () =>
    (await tape.readRange({ sessionId: SESSION, limit: 1000 })).entries.filter(
      (entry) => entry.name === 'session/model_selected',
    )
  return { host, tape, loop, network, sessions, r, sendModel, selected, connector }
}

it('复现：本机首发预建中切到公网，下一轮未经确认携带首轮原文（02-agent-loop 验收 34、model-switch-confirm 验收 1）', async () => {
  const h = await runningModels({ local: 'builtin' })
  await h.host.secrets.set(secretKey(h.host, ZHIPU_PROVIDER_ID, 'apiKey'), KEY)
  const target = entryOf(await h.r.list(), ZHIPU_PROVIDER_ID)
  expect(target).toMatchObject({ configured: true, endpoint: { reach: 'public' } })

  // Pause only the first assembly, before the mailbox records the local endpoint.
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const assemble = h.connector.assemble
  h.connector.assemble = async (q) => {
    h.connector.assemble = assemble
    reached.resolve()
    await release.promise
    return assemble(q)
  }
  const text = 'local-only-first-turn'
  const first = h.sessions.send({ sessionId: SESSION, origin: null, text })
  await reached.promise
  const facts = await h.sessions.sessionFacts({ sessionId: SESSION })
  expect(facts).toMatchObject({ profile: 'chat', established: false, chosen: null })
  const last = endpointOf(facts.lastEndpointOrigin ?? undefined)
  // The composer already shows the sent text, but no endpoint has been recorded yet.
  expect(confirmHostFor(last, target.endpoint, true, null)).toBeNull()
  const choice = {
    sessionId: SESSION,
    providerId: target.id,
    modelId: 'glm-5.3-flash',
    effort: null,
    intent: 'row',
  }
  const pick = h.r.call('session.selectModel', choice)
  release.resolve()
  const started = await first
  if (started.status !== 'started') throw new Error('local Run did not start')
  expect.soft(await pick).toEqual({
    ok: true,
    data: { ok: false, code: 'needs-confirm', host: target.endpoint.host },
  })
  expect((await h.loop.runEnded({ runId: started.runId })).reason.code).toBe('completed')
  expect(endpointOf(h.network.requests[0]?.url)?.reach).toBe('loopback')
  expect(h.network.requests[0]?.bodyText).toContain(text)
  expect.soft((await h.sessions.sessionFacts({ sessionId: SESSION })).chosen).toBeNull()
  expect.soft((await readConfig(h.host.fs, h.host.identity)).provider?.id).toBe('ollama')

  await h.sendModel()
  const outbound = h.network.requests.filter(
    (r) => endpointOf(r.url)?.host === target.endpoint.host,
  )
  expect.soft(outbound.some((r) => r.bodyText?.includes(text))).toBe(false)
  expect(outbound).toHaveLength(0)

  expect(
    await h.r.call('session.selectModel', { ...choice, confirmedHost: target.endpoint.host }),
  ).toEqual({ ok: true, data: { ok: true } })
  expect((await readConfig(h.host.fs, h.host.identity)).provider?.id).toBe(target.id)
  await h.sendModel()
  expect(endpointOf(h.network.requests.at(-1)?.url)?.host).toBe(target.endpoint.host)
  expect(h.network.requests.at(-1)?.bodyText).toContain(text)
})

it('02 验收 34、model-switch-confirm 验收 2: private history requires confirmation of the exact public host, once', async () => {
  const h = await runningModels({ local: 'builtin' })
  await writeConfig(h.host.fs, h.host.identity, {
    providerConfig: { ollama: { baseURL: 'http://192.168.1.20:11434/v1/' } },
  })
  await h.sendModel()
  expect(endpointOf(h.network.requests[0]?.url)?.reach).toBe('private')
  const choice = {
    sessionId: SESSION,
    providerId: 'zhipu',
    modelId: 'glm-5.3-flash',
    effort: null,
    intent: 'row',
  }
  const before = await readConfig(h.host.fs, h.host.identity)
  const refused = { ok: true, data: { ok: false, code: 'needs-confirm', host: 'open.bigmodel.cn' } }
  expect(await h.r.call('session.selectModel', { ...choice, confirmedHost: 'other.test' })).toEqual(
    refused,
  )
  expect(await h.r.call('session.selectModel', { ...choice, intent: 'confirm' })).toEqual(refused)
  expect(await readConfig(h.host.fs, h.host.identity)).toEqual(before)
  expect((await h.sessions.sessionFacts({ sessionId: SESSION })).chosen).toBeNull()
  const saved = { ok: true, data: { ok: true } }
  expect(
    await h.r.call('session.selectModel', { ...choice, confirmedHost: 'open.bigmodel.cn' }),
  ).toEqual(saved)
  expect(
    await h.r.call('session.selectModel', { ...choice, intent: 'effort', effort: 'high' }),
  ).toEqual(saved)
  expect(h.network.callCount).toBe(1)
})

describe('moving an Ollama endpoint with local history', () => {
  const choice = { sessionId: SESSION, providerId: 'ollama', modelId: 'qwen3:8b', effort: null }
  const saved = { ok: true, data: { ok: true } }
  const a = 'first.example.com'
  const b = 'second.example.com'
  type Harness = Awaited<ReturnType<typeof runningModels>>

  const firstText = 'only in the first local turn'

  async function localHistory() {
    const h = await runningModels({ local: 'builtin' })
    const sent = await h.sessions.send({ sessionId: SESSION, origin: null, text: firstText })
    if (sent.status !== 'started') throw new Error('local Run did not start')
    expect((await h.loop.runEnded({ runId: sent.runId })).reason.code).toBe('completed')
    expect(endpointOf(h.network.requests[0]?.url)?.reach).toBe('loopback')
    expect(h.network.requests[0]?.bodyText).toContain(firstText)
    return h
  }

  const move = (h: Harness, host: string) =>
    writeConfig(h.host.fs, h.host.identity, {
      providerConfig: { [choice.providerId]: { baseURL: `https://${host}/v1/` } },
    })

  // Let a real save land during readSettledInputs. Its first read returns the old file and
  // the generation change makes it retry, so the provider is built for B.
  function moveDuringRead(h: Harness, skip: number): void {
    const fs = h.host.fs
    const read = fs.readFile.bind(fs)
    fs.readFile = async (path, options) => {
      const contents = await read(path, options)
      if (path.endsWith('/config.json') && skip-- === 0) {
        fs.readFile = read
        await move(h, b)
      }
      return contents
    }
  }

  it.each(['直接回答', '审批答复', '重启恢复', '装配中改址', '同主机换端口'] as const)(
    '复现：model-switch-confirm 验收 2 提问续跑%s不能把历史发往未确认地址（02 验收 34）',
    async (path) => {
      const question = 'Go ahead?'
      const questions = [
        {
          question,
          header: 'Confirm',
          multiSelect: false,
          options: [
            { label: 'Yes', description: 'Continue' },
            { label: 'No', description: 'Stop' },
          ],
        },
      ]
      const h = await runningModels({
        local: 'builtin',
        firstFrames: turnFrames(
          [],
          [{ id: 'ask', name: 'AskUserQuestion', args: JSON.stringify({ questions }) }],
          'tool_calls',
        ),
      })
      const first = await h.sessions.send({ sessionId: SESSION, origin: null, text: firstText })
      if (first.status !== 'started') throw new Error('local Run did not start')
      expect((await h.loop.runEnded({ runId: first.runId })).reason.code).toBe('paused')
      expect(endpointOf(h.network.requests[0]?.url)?.reach).toBe('loopback')
      await move(h, a)
      expect(await h.r.call('session.selectModel', { ...choice, confirmedHost: a })).toEqual(saved)
      const target = path === '同主机换端口' ? a : b
      if (path !== '装配中改址') await move(h, path === '同主机换端口' ? a + ':8443' : b)
      const reselected = await h.r.call('session.selectModel', choice)
      expect(reselected).toMatchObject(
        path === '装配中改址'
          ? saved
          : {
              data: { code: 'needs-confirm', host: target },
            },
      )
      if (path === '装配中改址') moveDuringRead(h, 0)
      let { sessions, loop, r } = h
      if (path === '重启恢复') {
        const config = await readConfig(h.host.fs, h.host.identity)
        sessions = createSessionService({
          host: h.host,
          tape: h.tape,
          ids: createCounterIds({ start: 1000 }),
          inspectors: [],
          protectedFiles: [],
          connector: createRunConnector({ host: h.host, config, providers: registry(), env: {} }),
        })
        loop = createTestLoopPorts({})
        sessions.bindLoop(loop)
        await sessions.recover()
        r = await routes({ host: h.host, sessions })
      }
      const pending = await sessions.currentPending({ sessionId: SESSION })
      if (pending?.waitKind !== 'question') throw new Error('question missing')
      const before = await h.tape.readRange({ sessionId: SESSION, limit: 1000 })
      const respond = () =>
        sessions.answer({
          sessionId: SESSION,
          kind: 'question',
          requestId: pending.requestId,
          answers: { [question]: ['Yes'] },
          origin: null,
        })
      const result =
        path === '审批答复'
          ? await respond()
          : await sessions.send({ sessionId: SESSION, text: 'typed yes', origin: null })
      await vi.waitFor(() => expect(loop.liveLease(SESSION)).toBeNull())
      expect(h.network.requests.filter((req) => endpointOf(req.url)?.host === target)).toHaveLength(
        0,
      )
      expect(h.network.callCount).toBe(1)
      expect(await h.tape.readRange({ sessionId: SESSION, limit: 1000 })).toEqual(before)
      expect(await sessions.currentPending({ sessionId: SESSION })).toEqual(pending)
      expect(loop.recorded).toContainEqual(
        expect.objectContaining({ type: 'queue-held', host: target }),
      )
      expect(result.status).toBe(path === '审批答复' ? 'refused' : 'held')
      expect(
        await r.call('session.selectModel', {
          ...choice,
          confirmedHost: target,
          intent: 'confirm',
        }),
      ).toEqual(saved)
      if (path === '审批答复') await respond()
      expect((await loop.runEnded()).reason.code).toBe('completed')
      expect(h.network.callCount).toBe(2)
      expect(endpointOf(h.network.requests[1]?.url)?.host).toBe(target)
      expect(h.network.requests[1]?.bodyText).toContain(firstText)
      expect(h.network.requests[1]?.bodyText).toContain(path === '审批答复' ? 'Yes' : 'typed yes')
      expect(loop.queued(SESSION)).toEqual([])
    },
  )

  it.each(['等待恢复', '等待出队'] as const)(
    '复现：model-switch-confirm 验收 2 排队中的确认不能授权点击后才改出的端口（%s）',
    async (delay) => {
      const h = await localHistory()
      await move(h, a)
      expect(await h.sendModel()).toMatchObject({ status: 'held' })
      const queued = h.loop.queued(SESSION)
      const before = await h.tape.readRange({ sessionId: SESSION, limit: 1000 })
      const release = Promise.withResolvers<void>()
      let r = h.r
      let ahead: Promise<unknown> | undefined
      if (delay === '等待恢复') {
        r = await routes({ host: h.host, sessions: h.sessions, gate: release.promise })
      } else {
        const entered = Promise.withResolvers<void>()
        const head = h.tape.head.bind(h.tape)
        h.tape.head = async (id) => {
          h.tape.head = head
          entered.resolve()
          await release.promise
          return head(id)
        }
        const { sessionId, ...model } = choice
        ahead = h.sessions.selectModel({ sessionId, choice: model, origin: null })
        await entered.promise
      }
      const payload = { ...choice, confirmedHost: a, intent: 'confirm' }
      const selection = r.call('session.selectModel', payload)
      await move(h, a + ':8443')
      release.resolve()
      expect(await ahead).toEqual(delay === '等待恢复' ? undefined : { needsConfirm: { host: a } })
      expect
        .soft(await selection)
        .toMatchObject({ data: { ok: false, code: 'needs-confirm', host: a } })
      await vi.waitFor(() => expect(h.loop.liveLease(SESSION)).toBeNull())
      expect(h.network.callCount).toBe(1)
      expect(h.loop.queued(SESSION)).toEqual(queued)
      expect(await h.tape.readRange({ sessionId: SESSION, limit: 1000 })).toEqual(before)
      expect(await h.r.call('session.selectModel', payload)).toEqual(saved)
      expect((await h.loop.runEnded()).reason.code).toBe('completed')
      expect(h.network.callCount).toBe(2)
      expect(new URL(h.network.requests[1]!.url).port).toBe('8443')
    },
  )

  it('复现：model-switch-confirm 验收 2 确认 A 后同一厂商改址 B，旧确认仍能换模型和发送历史', async () => {
    const h = await localHistory()
    await move(h, a)
    const select = (confirmedHost: string) =>
      h.r.call('session.selectModel', { ...choice, confirmedHost })
    expect(await select(a)).toEqual(saved)
    await move(h, b)
    const before = await h.tape.readRange({ sessionId: SESSION, limit: 1000 })
    const refused = {
      ok: true,
      data: { ok: false, code: 'needs-confirm', host: b },
    }
    expect.soft(await select(a)).toEqual(refused)
    expect.soft(await h.r.call('session.selectModel', choice)).toEqual(refused)
    expect.soft(await h.tape.readRange({ sessionId: SESSION, limit: 1000 })).toEqual(before)
    expect.soft(await h.sendModel()).toMatchObject({ status: 'held' })
    expect(h.network.callCount).toBe(1)
    expect(h.loop.recorded).toContainEqual(expect.objectContaining({ type: 'queue-held', host: b }))
    expect(await select(b)).toEqual(saved)
    expect((await h.loop.runEnded()).reason.code).toBe('completed')
    expect(h.network.callCount).toBe(2)
    expect(endpointOf(h.network.requests[1]?.url)?.host).toBe(b)
    expect(h.network.requests[1]?.bodyText).toContain(firstText)
    expect(h.loop.queued(SESSION)).toEqual([])
  })

  it.each(['直接改址', '改回原址', '同主机换端口'] as const)(
    '复现：model-switch-confirm 验收 2 确认后%s，未再点选就发送也要重新确认',
    async (change) => {
      const h = await localHistory()
      await move(h, a)
      expect(await h.r.call('session.selectModel', { ...choice, confirmedHost: a })).toEqual(saved)
      if (change === '同主机换端口') {
        await move(h, a + ':8443')
      } else {
        await move(h, b)
        if (change === '改回原址') await move(h, a)
      }
      expect(await h.sendModel()).toMatchObject({ status: 'held' })
      expect(h.loop.recorded).toContainEqual(
        expect.objectContaining({ type: 'queue-held', host: change === '直接改址' ? b : a }),
      )
      expect(h.network.callCount).toBe(1)
      expect(await h.selected()).toHaveLength(1)
    },
  )

  it('复现：model-switch-confirm 验收 2 客户端已为 A 创建，装配返回前改址 B 要重问 B', async () => {
    const h = await localHistory()
    await move(h, a)
    expect(await h.r.call('session.selectModel', { ...choice, confirmedHost: a })).toEqual(saved)
    const assemble = h.connector.assemble
    h.connector.assemble = async (q) => {
      h.connector.assemble = assemble
      const built = await assemble(q)
      expect(built.endpointOrigin).toBe(`https://${a}`)
      await move(h, b)
      return built
    }
    expect(await h.sendModel()).toMatchObject({ status: 'held' })
    expect(h.loop.recorded).toContainEqual(expect.objectContaining({ type: 'queue-held', host: b }))
    expect(h.network.callCount).toBe(1)
    expect(h.loop.queued(SESSION)).toHaveLength(1)
  })

  it('复现：model-switch-confirm 验收 2 同主机换模型或厂商也不能沿用旧确认', async () => {
    const h = await localHistory()
    await writeConfig(h.host.fs, h.host.identity, {
      providerConfig: {
        ollama: { baseURL: `https://${a}/v1/` },
        [RELAY]: { baseURL: `https://${a}/v1/` },
      },
    })
    expect(await h.r.call('session.selectModel', { ...choice, confirmedHost: a })).toEqual(saved)
    const refused = { ok: true, data: { ok: false, code: 'needs-confirm', host: a } }
    const other = { ...choice, modelId: 'other-model' }
    expect(await h.r.call('session.selectModel', other)).toEqual(refused)
    expect(await h.r.call('session.selectModel', { ...choice, providerId: RELAY })).toEqual(refused)
    expect(await h.r.call('session.selectModel', { ...other, confirmedHost: a })).toEqual(saved)
    expect(await h.r.call('session.selectModel', choice)).toEqual(refused)
    expect(h.network.callCount).toBe(1)
  })

  it('复现：model-switch-confirm 验收 2 重启后旧选择不能恢复未使用的确认', async () => {
    const h = await localHistory()
    await move(h, a)
    expect(await h.r.call('session.selectModel', { ...choice, confirmedHost: a })).toEqual(saved)
    const config = await readConfig(h.host.fs, h.host.identity)
    const facts = await h.tape.readRange({ sessionId: SESSION, limit: 1000 })
    expect(JSON.stringify(facts.entries)).not.toContain(a)
    expect(JSON.stringify(config)).not.toContain('confirmedHost')
    const sessions = createSessionService({
      host: h.host,
      tape: h.tape,
      ids: createCounterIds({ start: 1000 }),
      inspectors: [],
      connector: createRunConnector({ host: h.host, config, providers: registry(), env: {} }),
      protectedFiles: [],
    })
    const loop = createTestLoopPorts({})
    sessions.bindLoop(loop)
    await sessions.recover()
    expect(
      await sessions.send({ sessionId: SESSION, origin: null, text: 'after restart' }),
    ).toMatchObject({ status: 'held' })
    expect(loop.recorded).toContainEqual(expect.objectContaining({ type: 'queue-held', host: a }))
    expect(h.network.callCount).toBe(1)
  })

  it('model-switch-confirm 验收 2 清空会话后，同一会话号的新历史不能沿用旧确认', async () => {
    const h = await localHistory()
    const target = { ...choice, providerId: 'zhipu', modelId: 'glm-5.3-flash', intent: 'confirm' }
    const host = 'open.bigmodel.cn'
    expect(await h.r.call('session.selectModel', { ...target, confirmedHost: host })).toEqual(saved)
    await h.sessions.resetSession(SESSION)
    await h.sendModel()
    expect(endpointOf(h.network.requests[1]?.url)?.reach).toBe('loopback')
    expect(await h.r.call('session.selectModel', target)).toEqual({
      ok: true,
      data: { ok: false, code: 'needs-confirm', host },
    })
    expect(h.network.callCount).toBe(2)
  })

  it('model-switch-confirm 验收 2 同模型重选可发送，只有本会话能使用确认', async () => {
    const h = await localHistory()
    const second = '4ff16d5c-5e2f-475b-9ea4-52a3096ed8df'
    await h.sendModel(second)
    await move(h, a)
    expect(await h.r.call('session.selectModel', { ...choice, confirmedHost: a })).toEqual(saved)
    expect(await h.r.call('session.selectModel', { ...choice, sessionId: second })).toEqual({
      ok: true,
      data: { ok: false, code: 'needs-confirm', host: a },
    })
    expect(await h.r.call('session.selectModel', choice)).toEqual(saved)
    expect(await h.sendModel()).toMatchObject({ status: 'started' })
    expect(h.network.callCount).toBe(3)
    expect(endpointOf(h.network.requests[2]?.url)?.host).toBe(a)
    expect(h.network.requests[2]?.bodyText).toContain(firstText)
  })

  it('复现：model-switch-confirm 验收 2 默认模型装配期间改址，次轮把本机历史发往 B', async () => {
    const h = await localHistory()
    moveDuringRead(h, 1) // resolveChoice first reads the local default.
    const sent = await h.sendModel()
    expect((await readConfig(h.host.fs, h.host.identity)).providerConfig.ollama?.baseURL).toBe(
      `https://${b}/v1/`,
    )
    expect.soft(sent).toMatchObject({ status: 'held' })
    expect(h.network.callCount).toBe(1)
    expect(h.loop.recorded).toContainEqual(expect.objectContaining({ type: 'queue-held', host: b }))
    expect(await h.selected()).toHaveLength(1)
    expect(h.loop.queued(SESSION)).toHaveLength(1)
  })

  it.each(['取队列', '装配'] as const)(
    '复现：model-switch-confirm 验收 2 放出待发消息时%s期间改址，确认 A 却发往 B',
    async (during) => {
      const h = await localHistory()
      await move(h, a)
      expect(await h.sendModel()).toMatchObject({ status: 'held' })
      const queued = h.loop.queued(SESSION)
      expect(queued).toHaveLength(1)
      if (during === '取队列') {
        const peek = h.loop.queue.peek.bind(h.loop.queue)
        h.loop.queue.peek = async (root) => {
          h.loop.queue.peek = peek
          await move(h, b)
          return peek(root)
        }
      } else {
        moveDuringRead(h, 0) // Explicit choice, held confirmation writes no defaults.
      }
      expect(
        await h.r.call('session.selectModel', { ...choice, intent: 'confirm', confirmedHost: a }),
      ).toEqual(saved)
      await vi.waitFor(() => expect(h.loop.liveLease(SESSION)).toBeNull())
      expect(h.network.callCount).toBe(1)
      expect(h.loop.recorded).toContainEqual(
        expect.objectContaining({ type: 'queue-held', host: b }),
      )
      expect(h.loop.queued(SESSION)).toEqual(queued)
      expect(await h.selected()).toHaveLength(1)
      // A second attempt before answering B must not turn the prior confirmation of A into one of B.
      expect(
        await h.sessions.send({ sessionId: SESSION, origin: null, text: 'still local' }),
      ).toMatchObject({ status: 'held' })
      expect(h.network.callCount).toBe(1)
      expect(
        await h.r.call('session.selectModel', { ...choice, intent: 'confirm', confirmedHost: b }),
      ).toEqual(saved)
      expect((await h.loop.runEnded()).reason.code).toBe('completed')
      expect(h.loop.queued(SESSION)).toHaveLength(0)
      expect(h.network.callCount).toBe(2)
      expect(endpointOf(h.network.requests[1]?.url)?.host).toBe(b)
      expect(h.network.requests[1]?.bodyText).toContain(firstText)
    },
  )
})

describe('claude-5-5-models persisted session choices', () => {
  it.each(['builtin', 'user'] as const)(
    'claude-5-5-models 验收 15: %s Ollama remains after defaults move; a public address holds with zero public requests and session.modelChoice does not throw',
    async (local) => {
      const h = await runningModels({ local })
      await h.sendModel()
      await writeConfig(h.host.fs, h.host.identity, {
        provider: { id: 'anthropic', modelId: 'claude-opus-5-5', latestOf: 'opus' },
      })
      const modelId = local === 'user' ? 'my-local-model' : 'qwen3:8b'
      expect(await h.r.call('session.modelChoice', { sessionId: SESSION })).toMatchObject({
        ok: true,
        data: { providerId: 'ollama', modelId, capabilitySource: local },
      })
      await h.sendModel()
      expect((await h.selected()).map((entry) => entry.payload['modelId'])).toEqual([
        modelId,
        modelId,
      ])
      await writeConfig(h.host.fs, h.host.identity, {
        providerConfig: { ollama: { baseURL: 'https://gpu.example.com/v1/' } },
      })
      expect(await h.r.call('session.modelChoice', { sessionId: SESSION })).toMatchObject({
        ok: true,
        data: { modelId },
      })
      expect(await h.sendModel()).toMatchObject({ status: 'held' })
      expect(h.network.callCount).toBe(2)
      expect(
        h.network.requests.every((request) => request.url.startsWith('http://localhost:11434/')),
      ).toBe(true)
      expect(await h.selected()).toHaveLength(2)
    },
  )

  it('claude-5-5-models 验收 15: a synthesized Ollama id follows changed defaults and holds before public requests', async () => {
    const h = await runningModels({ local: 'synthesized' })
    await h.sendModel()
    await writeConfig(h.host.fs, h.host.identity, {
      provider: { id: 'anthropic', modelId: 'claude-opus-5-5' },
    })
    expect(await h.sendModel()).toMatchObject({ status: 'held' })
    expect(h.network.callCount).toBe(1)
  })

  it.each([false, true])(
    'claude-5-5-models 验收 16: confirming a held switch preserves defaults even when they changed to a different row=%s',
    async (moved) => {
      const network = fakeNetwork([
        { kind: 'sse', frames: OPENAI_TEXT },
        { kind: 'sse', frames: ANTHROPIC_TEXT },
      ])
      const host = createMemoryHost({ network })
      await host.fs.mkdirp(host.identity.profileDir as AbsolutePath)
      const tape = createMemoryTapeStore({ identity: host.identity })
      const loop = createTestLoopPorts({})
      const env = { TENON_PROVIDER: 'ollama', TENON_MODEL: 'dev-local', ANTHROPIC_API_KEY: KEY }
      const sessions = createSessionService({
        host,
        tape,
        ids: createCounterIds(),
        inspectors: [],
        connector: createRunConnector({ host, providers: registry(), env }),
        protectedFiles: [],
      })
      sessions.bindLoop(loop)
      const first = await sessions.send({ sessionId: SESSION, origin: null, text: 'local' })
      if (first.status !== 'started') throw new Error('local Run did not start')
      expect((await loop.runEnded({ runId: first.runId })).reason.code).toBe('completed')
      const pinned = { id: 'anthropic', modelId: 'claude-opus-5-5' }
      await writeConfig(host.fs, host.identity, {
        provider: pinned,
        defaultModelByProfile: { chat: pinned, cowork: pinned },
      })
      expect(await sessions.send({ sessionId: SESSION, origin: null, text: 'held' })).toMatchObject(
        {
          status: 'held',
        },
      )
      expect(network.callCount).toBe(1)
      if (moved) {
        const later = { id: 'anthropic', modelId: 'claude-haiku-5-5' }
        await writeConfig(host.fs, host.identity, {
          provider: later,
          defaultModelByProfile: { chat: later, cowork: later },
        })
      }
      const before = await readConfig(host.fs, host.identity)
      const r = await routes({ host, sessions, env })
      expect(
        await r.call('session.selectModel', {
          sessionId: SESSION,
          providerId: 'anthropic',
          modelId: pinned.modelId,
          effort: null,
          intent: 'confirm',
          confirmedHost: 'api.anthropic.com',
        }),
      ).toEqual({ ok: true, data: { ok: true } })
      expect((await loop.runEnded()).reason.code).toBe('completed')
      expect(await readConfig(host.fs, host.identity)).toEqual(before)
      expect(network.callCount).toBe(2)
      const entries = (await tape.readRange({ sessionId: SESSION, limit: 1000 })).entries
      expect(entries.find((entry) => entry.name === 'session/model_choice_set')?.payload).toEqual({
        providerId: 'anthropic',
        modelId: pinned.modelId,
        effort: null,
      })
    },
  )

  it('claude-5-5-models 验收 15: a historical user id newly listed in this build remains user and text-only through assembly and the wire', async () => {
    const network = fakeNetwork([{ kind: 'sse', frames: ANTHROPIC_TEXT }])
    const host = createMemoryHost({ network })
    await host.fs.mkdirp(host.identity.profileDir as AbsolutePath)
    const connector = createRunConnector({
      host,
      providers: registry(),
      env: { ANTHROPIC_API_KEY: KEY },
    })
    const choice = await connector.resolveChoice({
      sessionId: SESSION,
      profile: 'chat',
      sessionChoice: null,
      previousOrigin: 'https://api.anthropic.com',
      previousModel: {
        providerId: 'anthropic',
        modelId: 'claude-sonnet-5-5',
        capabilitySource: 'user',
      },
    })
    expect(choice).toEqual({
      providerId: 'anthropic',
      modelId: 'claude-sonnet-5-5',
      effort: null,
      capabilitySource: 'user',
    })
    if ('needsConfirm' in choice) throw new Error('unexpected confirmation')
    const assembly = await connector.assemble({
      sessionId: SESSION,
      rootSessionId: SESSION,
      choice,
      signal: new AbortController().signal,
    })
    expect(assembly.capabilitySource).toBe('user')
    expect(assembly.model).toMatchObject({
      id: choice.modelId,
      supportsToolCalling: false,
      supportsStreamingToolCalls: false,
      supportsVision: false,
      reasoning: false,
      thinkingPreservationFormat: 'drop',
    })
    // Feed the resolved choice through the real loop: the recognized id must still send no tools.
    const loop = createTestLoopPorts({})
    const tape = createMemoryTapeStore({ identity: host.identity })
    const sessions = createSessionService({
      host,
      tape,
      ids: createCounterIds(),
      inspectors: [],
      connector: { ...connector, resolveChoice: async () => choice },
      protectedFiles: [],
    })
    sessions.bindLoop(loop)
    const sent = await sessions.send({ sessionId: SESSION, origin: null, text: 'hello' })
    if (sent.status !== 'started') throw new Error('Run did not start')
    expect((await loop.runEnded({ runId: sent.runId })).reason.code).toBe('completed')
    expect(network.requests[0]?.body).not.toHaveProperty('tools')
    const entries = (await tape.readRange({ sessionId: SESSION, limit: 1000 })).entries
    expect(entries.find((entry) => entry.name === 'session/model_selected')?.payload).toMatchObject(
      { modelId: choice.modelId, capabilitySource: 'user' },
    )
  })

  it.each([false, true])(
    'claude-5-5-models 验收 15: new and cleared sessions record Opus 6 with pointer=%s; an old row stays until clear',
    async (pointer) => {
      const providers = createProviderRegistry()
      const raw = anthropicDefinition.builtinModels.map(({ listing: _listing, ...row }) => row)
      providers.register({
        ...anthropicDefinition,
        builtinModels: arrangeFamilies([
          { ...raw[0]!, id: 'claude-opus-6', generation: [6, 0] },
          ...raw,
        ]),
      })
      const h = await runningModels({ providers })
      await writeConfig(h.host.fs, h.host.identity, {
        provider: { id: 'anthropic', modelId: 'claude-opus-5-5' },
      })
      await h.sendModel()
      await writeConfig(h.host.fs, h.host.identity, {
        provider: pointer ? { id: 'anthropic', modelId: 'claude-opus-5', latestOf: 'opus' } : null,
      })
      expect(await h.sessions.effectiveModelChoice({ sessionId: SESSION })).toMatchObject({
        modelId: 'claude-opus-5-5',
      })
      await h.sendModel()
      expect((await h.selected()).map((entry) => entry.payload['modelId'])).toEqual([
        'claude-opus-5-5',
        'claude-opus-5-5',
      ])
      await h.sendModel('7e2f0b1c-3d4a-4b5c-8d6e-9f0a1b2c3d4e')
      expect(h.network.requests[2]?.body).toMatchObject({ model: 'claude-opus-6' })
      await h.sessions.resetSession(SESSION)
      await h.sendModel()
      expect((await h.selected()).map((entry) => entry.payload['modelId'])).toEqual([
        'claude-opus-6',
      ])
    },
  )

  it.each(['old-sonnet', 'pinned-opus'] as const)(
    'claude-5-5-models 验收 16: changing effort preserves all defaults before and after ① for %s',
    async (kind) => {
      const h = await runningModels()
      const first = {
        id: 'anthropic',
        modelId: kind === 'old-sonnet' ? 'claude-sonnet-5' : 'claude-opus-5-5',
      }
      await writeConfig(h.host.fs, h.host.identity, { provider: first })
      await h.sendModel()
      const saved =
        kind === 'old-sonnet'
          ? { id: 'anthropic', modelId: 'claude-opus-5-5', latestOf: 'opus' }
          : first
      await writeConfig(h.host.fs, h.host.identity, {
        provider: saved,
        defaultModelByProfile: { chat: saved, cowork: saved },
      })
      const before = await readConfig(h.host.fs, h.host.identity)
      expect((await h.sessions.sessionFacts({ sessionId: SESSION })).chosen).toBeNull()
      expect(
        await h.r.call('session.selectModel', {
          sessionId: SESSION,
          providerId: 'anthropic',
          modelId: first.modelId,
          effort: 'low',
          intent: 'effort',
        }),
      ).toEqual({ ok: true, data: { ok: true } })
      expect(await readConfig(h.host.fs, h.host.identity)).toEqual(before)
      expect(await h.sessions.effectiveModelChoice({ sessionId: SESSION })).toMatchObject({
        modelId: first.modelId,
        effort: 'low',
      })
      const facts = (await h.tape.readRange({ sessionId: SESSION, limit: 1000 })).entries.filter(
        (entry) => entry.name === 'session/model_choice_set',
      )
      expect(facts.map((entry) => entry.payload)).toEqual([
        { providerId: 'anthropic', modelId: first.modelId, effort: 'low' },
      ])
      // Once ① exists, changing effort still leaves every new-session default untouched.
      await h.r.call('session.selectModel', {
        sessionId: SESSION,
        providerId: 'anthropic',
        modelId: first.modelId,
        effort: 'high',
        intent: 'effort',
      })
      expect(await readConfig(h.host.fs, h.host.identity)).toEqual(before)
      expect(await h.sessions.effectiveModelChoice({ sessionId: SESSION })).toMatchObject({
        modelId: first.modelId,
        effort: 'high',
      })
    },
  )

  it.each([
    ['claude-sonnet-5-5', 'sonnet'],
    ['claude-sonnet-5', undefined],
    ['my-model', undefined],
    ['qwen3:8b', undefined],
  ] as const)(
    'claude-5-5-models 验收 16: the menu stores %s as a concrete choice and family=%s as default',
    async (modelId, latestOf) => {
      const h = await runningModels()
      const providerId = modelId === 'qwen3:8b' ? 'ollama' : 'anthropic'
      await h.sessions.createSession({ sessionId: SESSION })
      await h.r.call('session.selectModel', {
        sessionId: SESSION,
        providerId,
        modelId,
        effort: null,
      })
      const selection = {
        id: providerId,
        modelId,
        ...(latestOf === undefined ? {} : { latestOf }),
        ...(modelId === 'my-model' ? { source: 'user' } : {}),
      }
      const config = await readConfig(h.host.fs, h.host.identity)
      expect(config.provider).toEqual(selection)
      expect(config.defaultModelByProfile.chat).toEqual(selection)
      const facts = (await h.tape.readRange({ sessionId: SESSION, limit: 1000 })).entries
      expect(facts.find((entry) => entry.name === 'session/model_choice_set')?.payload).toEqual({
        providerId,
        modelId,
        effort: null,
        ...(modelId === 'my-model' ? { source: 'user' } : {}),
      })
    },
  )
})

it('max-effort-notice 验收 7：真实主机复核拒绝缺失与错误主机', async () => {
  const network = fakeNetwork([
    { kind: 'sse', frames: OPENAI_TEXT },
    { kind: 'sse', frames: ANTHROPIC_TEXT },
  ])
  const host = createMemoryHost({ network })
  await host.fs.mkdirp(host.identity.profileDir as AbsolutePath)
  const tape = createMemoryTapeStore({ identity: host.identity })
  const loop = createTestLoopPorts({})
  const env = { TENON_PROVIDER: 'ollama', TENON_MODEL: 'dev-local', ANTHROPIC_API_KEY: KEY }
  const sessions = createSessionService({
    host,
    tape,
    ids: createCounterIds(),
    inspectors: [],
    connector: createRunConnector({ host, providers: registry(), env }),
    protectedFiles: [],
  })
  sessions.bindLoop(loop)
  const first = await sessions.send({ sessionId: SESSION, origin: null, text: 'local history' })
  if (first.status !== 'started') throw new Error('local Run did not start')
  expect((await loop.runEnded({ runId: first.runId })).reason.code).toBe('completed')

  const pinned = { id: 'anthropic', modelId: 'claude-opus-5-5' }
  await writeConfig(host.fs, host.identity, {
    provider: pinned,
    defaultModelByProfile: { chat: pinned, cowork: pinned },
  })
  const config = await readConfig(host.fs, host.identity)
  expect(
    await sessions.send({ sessionId: SESSION, origin: null, text: 'held message' }),
  ).toMatchObject({ status: 'held' })
  const queued = loop.queued(SESSION)
  expect(queued).toHaveLength(1)
  const records = async () =>
    (await tape.readRange({ sessionId: SESSION, limit: 1000 })).entries.filter(
      (entry) => entry.name === 'session/model_choice_set',
    )
  const r = await routes({ host, sessions, env })
  const choice = {
    sessionId: SESSION,
    providerId: 'anthropic',
    modelId: 'claude-opus-5-5',
    effort: 'max',
    intent: 'effort',
  }
  const needsConfirm = {
    ok: true,
    data: { ok: false, code: 'needs-confirm', host: 'api.anthropic.com' },
  }
  const expectHeld = async () => {
    expect(await records()).toEqual([])
    expect(await r.call('session.modelChoice', { sessionId: SESSION })).toMatchObject({
      ok: true,
      data: { effort: null },
    })
    expect(loop.queued(SESSION)).toEqual(queued)
    expect(network.callCount).toBe(1)
    expect(endpointOf(network.requests[0]?.url)?.reach).toBe('loopback')
    expect(await readConfig(host.fs, host.identity)).toEqual(config)
  }

  expect(await r.call('session.selectModel', choice)).toEqual(needsConfirm)
  await expectHeld()
  expect(
    await r.call('session.selectModel', { ...choice, confirmedHost: 'other.example.com' }),
  ).toEqual(needsConfirm)
  await expectHeld()
  expect(
    await r.call('session.selectModel', { ...choice, confirmedHost: 'api.anthropic.com' }),
  ).toEqual({ ok: true, data: { ok: true } })
  expect((await loop.runEnded()).reason.code).toBe('completed')
  expect(loop.queued(SESSION)).toEqual([])
  expect((await records()).map((entry) => entry.payload)).toEqual([
    { providerId: 'anthropic', modelId: 'claude-opus-5-5', effort: 'max' },
  ])
  expect(network.callCount).toBe(2)
  expect(endpointOf(network.requests[1]?.url)?.host).toBe('api.anthropic.com')
  expect(network.requests[1]?.bodyText).toContain('local history')
  expect(network.requests[1]?.bodyText).toContain('held message')
  expect(network.requests[1]?.body).toMatchObject({ output_config: { effort: 'max' } })
  expect(await readConfig(host.fs, host.identity)).toEqual(config)
})
