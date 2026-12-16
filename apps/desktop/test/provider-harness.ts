import {
  createMemoryHost,
  createProviderRegistry,
  registerBuiltinProviders,
} from '@tenon-app/kernel'
import type { AbsolutePath, FetchLike, HostAdapter, ProviderDefinition } from '@tenon-app/kernel'
import type { ConfigPatch, IpcMainLike, ProviderEntryContract } from '@tenon-app/contracts'
import { expect } from 'vitest'
import { createProviderView } from '../src/main/custom-vendors/registry.js'
import { readConfig, writeConfig } from '../src/main/host/profile.js'
import { registerProviderRoutes } from '../src/main/provider-routes.js'

type Handler = (event: unknown, ...args: unknown[]) => unknown

interface Harness {
  readonly host: HostAdapter
  readonly lines: string[]
  call(channel: string, payload: unknown): Promise<unknown>
  list(): Promise<ProviderEntryContract[]>
  entry(id: string): Promise<ProviderEntryContract>
}

/**
 * The profile directory exists before main registers a route: `openProfile` creates it. `env` is a
 * development build's environment; `fetch` the host network's (the memory host's when absent).
 */
export async function providerHarness(
  extra: readonly ProviderDefinition[] = [],
  options: {
    env?: Record<string, string>
    fetch?: FetchLike
    config?: ConfigPatch
    isPackaged?: boolean
  } = {},
): Promise<Harness> {
  const handlers = new Map<string, Handler>()
  const ipcMain: IpcMainLike = {
    handle(channel, listener) {
      handlers.set(channel, listener)
    },
  }
  const memory = createMemoryHost()
  const host =
    options.fetch === undefined
      ? memory
      : createMemoryHost({ network: { ...memory.network, fetch: options.fetch } })
  await host.fs.mkdirp(host.identity.profileDir as AbsolutePath)
  const providers = createProviderRegistry()
  registerBuiltinProviders(providers)
  for (const definition of extra) providers.register(definition)
  if (options.config !== undefined) await writeConfig(host.fs, host.identity, options.config)
  const view = createProviderView({
    builtin: providers,
    identity: host.identity,
    config: await readConfig(host.fs, host.identity),
  })
  const lines: string[] = []
  registerProviderRoutes({
    ipcMain,
    host,
    providers: view,
    env: options.env ?? {},
    isPackaged: options.isPackaged === true,
    log: (line) => void lines.push(line),
  })

  const call = async (channel: string, payload: unknown): Promise<unknown> => {
    const handler = handlers.get(channel)
    if (!handler) throw new Error(`no handler for ${channel}`)
    return await handler({}, payload)
  }
  const list = async (): Promise<ProviderEntryContract[]> => {
    const result = (await call('provider.list', {})) as {
      ok: boolean
      data: ProviderEntryContract[]
    }
    expect(result.ok).toBe(true)
    return result.data
  }
  return {
    host,
    lines,
    call,
    list,
    async entry(id) {
      const found = (await list()).find((candidate) => candidate.id === id)
      if (found === undefined) throw new Error(`no provider entry for ${id}`)
      return found
    },
  }
}
