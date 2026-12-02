/**
 * docs/features/packaging/spec.md 验收 7 and §对 03 的增补: the version a connector's server is told
 * at the handshake. `McpPoolOptions` gets one optional member, `clientVersion`; the pool hands it to
 * both kinds of connection, stdio and HTTP, as the version of the client info, and without it the
 * version stays `0.0.0`. The name stays `tenon-kernel` either way.
 *
 * What is read here is what the SERVER saw: a real stdio child (test/support/fixtures/handshake-recorder.mjs)
 * that writes the client info it was introduced with to a file, and the HTTP fixture's request
 * log (the `initialize` request's `clientInfo`). Nothing is read back from the client's own
 * options, and every expected value is a literal.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { absolutePath, createMemoryHost } from '../../src/index.js'
import { createMcpPool } from '../../src/mcp/pool.js'
import type { McpPoolOptions, McpServerRuntime } from '../../src/mcp/pool.js'
import { startHttpFixture } from '../support/http-fixture.js'
import { createNodeProcess } from '../support/node-process.js'

const RECORDER = new URL('../support/fixtures/handshake-recorder.mjs', import.meta.url).pathname

const cleanup: (() => Promise<void> | void)[] = []
afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((fn) => fn()))
})

interface ClientInfo {
  readonly name: string
  readonly version: string
}

function runtime(transport: McpServerRuntime['transport']): McpServerRuntime {
  return {
    serverId: 'fixture',
    launchHash: 'launch',
    consented: true,
    transport,
    handshakeTimeoutMs: 30_000,
    callTimeoutMs: 5_000,
    rank: 0,
    toolsPinned: false,
    pins: {},
    instructions: { enabled: false, pinHash: null },
  }
}

/**
 * Connects a real pool to one server and returns the client info the server was told. The option
 * is written the way spec §接口 writes it, `clientVersion?: string` on `McpPoolOptions`; the type
 * here allows it before the interface has it, so that this file compiles either way.
 */
async function handshake(
  transport: McpServerRuntime['transport'],
  clientVersion: string | undefined,
): Promise<void> {
  const host = createMemoryHost({ process: createNodeProcess() })
  const current = runtime(transport)
  const options: McpPoolOptions & { readonly clientVersion?: string } = {
    host,
    ids: { uuid: () => crypto.randomUUID() },
    baseEnv: async () => ({ PATH: '/bin' }),
    homeDir: absolutePath('/'),
    resolveCommand: async (command) => ({ ok: true, path: absolutePath(command) }),
    runtimeOf: () => current,
    log: () => {},
    onPin: async () => {},
    onIssuer: async () => {},
    onChange: () => {},
    ...(clientVersion === undefined ? {} : { clientVersion }),
  }
  const pool = createMcpPool(options)
  cleanup.push(() => {
    const closing = pool.close({ deadlineMs: 0 })
    host.advance(0)
    return closing
  })
  pool.apply([current])
  await vi.waitFor(() => expect(pool.status()[0]?.phase).toBe('connected'), { timeout: 15_000 })
}

/** The client info a stdio server was told, from the file the fixture server wrote. */
async function stdioClientInfo(clientVersion: string | undefined): Promise<ClientInfo[]> {
  const dir = mkdtempSync(join(tmpdir(), 'tenon-client-version-'))
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }))
  const record = join(dir, 'client-info.jsonl')
  await handshake(
    { type: 'stdio', command: process.execPath, args: [RECORDER, record], envs: {}, envKeys: [] },
    clientVersion,
  )
  return readFileSync(record, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as ClientInfo)
}

/** The client info an HTTP server was told, from the fixture's log of the `initialize` request. */
async function httpClientInfo(clientVersion: string | undefined): Promise<ClientInfo[]> {
  const fixture = await startHttpFixture({ era: 'legacy' })
  cleanup.push(() => fixture.close())
  await handshake(
    {
      type: 'http',
      url: fixture.url,
      fetch,
      protocol: 'legacy',
      headerKeys: [],
      oauth: { issuers: [], ownClient: null, clientMetadataUrl: null, dcrRedirectPort: 53280 },
    },
    clientVersion,
  )
  return fixture.requests
    .filter((request) => request.method === 'initialize')
    .map((request) => (request.body['params'] as { clientInfo: ClientInfo }).clientInfo)
}

it('packaging 验收 7: stdio and HTTP handshakes report clientVersion and fall back to 0.0.0', async () => {
  // Given: both kinds of connection tell their server the version the pool was given, and the name
  // `tenon-kernel` of old.
  expect(await stdioClientInfo('7.8.9'), 'stdio, clientVersion given').toEqual([
    { name: 'tenon-kernel', version: '7.8.9' },
  ])
  expect(await httpClientInfo('7.8.9'), 'HTTP, clientVersion given').toEqual([
    { name: 'tenon-kernel', version: '7.8.9' },
  ])
  // Not given: the version stays 0.0.0 on both.
  expect(await stdioClientInfo(undefined), 'stdio, no clientVersion').toEqual([
    { name: 'tenon-kernel', version: '0.0.0' },
  ])
  expect(await httpClientInfo(undefined), 'HTTP, no clientVersion').toEqual([
    { name: 'tenon-kernel', version: '0.0.0' },
  ])
})
