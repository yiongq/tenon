// PROBE (probe/packaging-p8, never merged): P8 (k). Writes the one connector the in-app probe uses
// into the installed app's config.json (merging with what is there), with the launch consent
// computed by the kernel's own helpers, exactly as apps/desktop/src/main/mcp/runtime.ts does.
// usage: node mk-config.mjs <kernel dist index.js> <config.json> <node> <stub.mjs> <stub out file>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'

const [kernelIndex, configPath, node, stub, stubOut] = process.argv.slice(2)
const { canonicalJson, sha256Hex } = await import(pathToFileURL(kernelIndex).href)

const transport = {
  type: 'stdio',
  command: node,
  args: [stub],
  envs: { P8_STUB_OUT: stubOut },
  env_keys: [],
}
// launchHash in runtime.ts, stdio case.
const launchHash = sha256Hex(
  canonicalJson({
    type: transport.type,
    command: transport.command,
    args: transport.args,
    envs: transport.envs,
    env_keys: transport.env_keys.toSorted(),
  }),
)
const server = {
  id: 'p8stub',
  displayName: 'P8 stub',
  source: 'manual',
  enabled: true,
  transport,
  handshakeTimeoutSec: null,
  callTimeoutSec: null,
  instructions: { enabled: false, pinHash: null },
  consent: { launchHash },
  toolsPinned: false,
  tools: {},
}
const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) : {}
config.mcpServers = [server]
mkdirSync(dirname(configPath), { recursive: true })
writeFileSync(configPath, JSON.stringify(config, null, 2))
process.stdout.write(
  `wrote ${configPath}: connector ${server.id}, launchHash ${launchHash.slice(0, 12)}…\n`,
)
