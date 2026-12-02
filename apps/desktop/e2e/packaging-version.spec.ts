import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mcpServerSchema } from '@tenon-app/contracts'
import { launchHash } from '../src/main/mcp/runtime.js'
import { killSpawnedApps, quitBySigterm, spawnTenon } from './helpers/app-process.js'
import { makeUserDataDir, seedConfig } from './helpers/launch.js'
import { expect, test } from './helpers/test.js'

/**
 * docs/features/packaging/spec.md 验收 7 and §对 03 的增补, the desktop's half: the connection pool the
 * desktop builds is given the application's version, so a connector's server is told that version at
 * the handshake and not the kernel's default 0.0.0. The unit case for the pool is
 * `packages/kernel/test/mcp/client-version.test.ts`; what only a started app shows is that
 * `createDesktopMcp` hands the pool `app.getVersion()`.
 *
 * The app is started the way a development start does it (`electron .`, `spawnTenon` with the entry
 * `app`), so that `app.getVersion()` is the version of `apps/desktop/package.json`: Playwright's own
 * launcher hands Electron the built file, and then the version is Electron's. The connector is a stub
 * stdio server that writes the client info it was told to a file (the kernel's
 * `handshake-recorder.mjs`), and the profile is seeded with its consent.
 */
const RECORDER = fileURLToPath(
  new URL('../../../packages/kernel/test/support/fixtures/handshake-recorder.mjs', import.meta.url),
)

test.afterEach(async () => {
  await killSpawnedApps()
})

test('packaging 验收 7: the app started from package.json reports its version to a stub stdio MCP server', async () => {
  // The version of the app: not the kernel's default, or this case could not tell the two apart.
  const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version
  expect(version).not.toBe('0.0.0')
  const userData = makeUserDataDir('packaging-version')
  const record = join(makeUserDataDir('packaging-version-record'), 'client-info.jsonl')
  const server = mcpServerSchema.parse({
    id: 'recorder',
    displayName: 'Handshake recorder',
    source: 'manual',
    enabled: true,
    transport: {
      type: 'stdio',
      command: process.execPath,
      args: [RECORDER, record],
      envs: {},
      env_keys: [],
    },
    handshakeTimeoutSec: null,
    callTimeoutSec: null,
    consent: null,
    toolsPinned: false,
    tools: {},
    instructions: { enabled: false, pinHash: null },
  })
  server.consent = { launchHash: launchHash(server) }
  seedConfig(userData, { locale: 'en', mcpServers: [server] })

  const app = spawnTenon({ userData, entry: 'app' })
  await expect
    .poll(() => existsSync(record) && readFileSync(record, 'utf8').includes('\n'), {
      timeout: 45_000,
      message: `the stub server was told nothing; the app said:\n${app.output()}`,
    })
    .toBe(true)
  const told = readFileSync(record, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as { name: string; version: string })
  expect(told).toEqual([{ name: 'tenon-kernel', version }])
  await quitBySigterm(app)
})
