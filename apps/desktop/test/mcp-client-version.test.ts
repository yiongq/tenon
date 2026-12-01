/**
 * docs/features/packaging/spec.md §对 03 的增补 and 验收 7, the desktop's unit half: the version in the
 * options of `createDesktopMcp` is handed to the connection pool as it is, and without one the pool is
 * given none (so the kernel's default `0.0.0` stays). What a connector's server is then told is the
 * kernel's `test/mcp/client-version.test.ts`; that the started app hands over `app.getVersion()` is
 * `e2e/packaging-version.spec.ts`.
 */
import { absolutePath, createMemoryHost, createMcpPool } from '@tenon-app/kernel'
import type * as Kernel from '@tenon-app/kernel'
import { afterEach, expect, it, vi } from 'vitest'
import { readConfig } from '../src/main/host/profile.js'
import { createDesktopMcp } from '../src/main/mcp/controller.js'
import { createSchemaWorker } from '../src/main/mcp/schema-worker.js'

// The real pool, watched: the case reads what `createDesktopMcp` called it with.
vi.mock('@tenon-app/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof Kernel>()
  return { ...actual, createMcpPool: vi.fn<typeof Kernel.createMcpPool>(actual.createMcpPool) }
})

const closers: (() => Promise<void>)[] = []
afterEach(async () => {
  vi.mocked(createMcpPool).mockClear()
  await Promise.all(closers.splice(0).map((close) => close()))
})

/** A desktop MCP controller over a memory host, with the options `clientVersion` is judged by. */
async function desktopMcp(clientVersion?: string): Promise<void> {
  const host = createMemoryHost()
  await host.fs.mkdirp(absolutePath(host.identity.profileDir))
  const mcp = createDesktopMcp({
    host,
    config: await readConfig(host.fs, host.identity),
    home: absolutePath('/home/fixture'),
    baseEnv: async () => ({ PATH: '/usr/bin:/bin' }),
    uuid: () => crypto.randomUUID(),
    changed: () => {},
    schemaValidator: createSchemaWorker(),
    ...(clientVersion === undefined ? {} : { clientVersion }),
  })
  closers.push(async () => {
    const closing = mcp.close({ deadlineMs: 0 })
    host.advance(0)
    await closing
  })
}

it('packaging 验收 7: the version in the options of createDesktopMcp goes to the pool as it is, and none goes when none is given', async () => {
  await desktopMcp('7.8.9')
  expect(vi.mocked(createMcpPool).mock.calls.map(([options]) => options.clientVersion)).toEqual([
    '7.8.9',
  ])
  vi.mocked(createMcpPool).mockClear()
  await desktopMcp()
  const [options] = vi.mocked(createMcpPool).mock.calls[0] ?? []
  expect(options).toBeDefined()
  expect(options).not.toHaveProperty('clientVersion')
})
