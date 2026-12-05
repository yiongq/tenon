/**
 * What the `probe-*` specs share (measurement branch only, never merged): bundling a probe script
 * that needs the REAL store (`src/main/tape/sqlite-store.ts` carries `?raw` imports and the kernel's
 * TypeScript, which a plain Node process cannot load), running it in a child process, and reading
 * which copy of the SQLite driver a process has loaded.
 *
 * The driver. better-sqlite3 13 ships Node-API prebuilds (`prebuilds/<platform>-<arch>.node`, loaded
 * by `lib/<platform>-<arch>.js`); nothing builds it at install time (`gypfile: false`, listed in
 * `ignoredBuiltDependencies`), and electron-builder is told `npmRebuild: false`. Node-API is
 * ABI-stable, so vitest (Node 22), the Playwright runner (Node 22) and Electron's Node (24) all load
 * the same file. `driverFacts` makes that a measurement: the file's SHA-256 is part of every probe's
 * output, taken in the runner and in the process under test.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The repository root, from `apps/desktop/e2e/helpers/`. */
export const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
export const DESKTOP_ROOT = join(REPO_ROOT, 'apps', 'desktop')
export const FIXTURES_DIR = join(DESKTOP_ROOT, 'test', 'support', 'fixtures')

/** `better-sqlite3`'s `lib/index.js` as the desktop app resolves it. */
export const DRIVER_LIB = createRequire(join(DESKTOP_ROOT, 'package.json')).resolve(
  'better-sqlite3',
)

/** The Electron binary: what `require('electron')` is in Node, a path. */
export const ELECTRON_PATH = createRequire(import.meta.url)('electron') as string

interface ResolveArgs {
  readonly path: string
  readonly resolveDir: string
}
interface ResolveResult {
  readonly path: string
  readonly namespace?: string
  readonly external?: boolean
}
interface LoadResult {
  readonly contents: string
  readonly loader: 'js'
}
interface PluginBuild {
  onResolve(options: { filter: RegExp }, callback: (args: ResolveArgs) => ResolveResult): void
  onLoad(
    options: { filter: RegExp; namespace: string },
    callback: (args: { path: string }) => LoadResult,
  ): void
}
interface Esbuild {
  build(options: Record<string, unknown>): Promise<unknown>
}

/**
 * Stands in for `better-sqlite3` in a bundle that wants the store's own connection: every connection
 * the store opens is kept in `connections`, so a script can read `PRAGMA secure_delete` on it, turn it
 * off for a control group, or run a checkpoint on it. The driver itself is the real one.
 */
const SPY_SOURCE = `
import Real from 'better-sqlite3-real'
export const connections = []
export default function Spy(file, options) {
  const db = new Real(file, options)
  connections.push({ db, readonly: options?.readonly === true })
  return db
}
Spy.SqliteError = Real.SqliteError
`

export interface BundleOptions {
  /** Replace `better-sqlite3` by the connection-keeping stand-in (`import { connections } from 'better-sqlite3'`). */
  readonly spyOnConnections?: boolean
}

/**
 * Bundles `entry` (an `.mjs` that imports the store and the kernel from source) into `outfile`. The
 * driver stays external, so it is loaded from where the desktop app resolves it.
 */
export async function bundleProbe(
  entry: string,
  outfile: string,
  options: BundleOptions = {},
): Promise<void> {
  // esbuild is a devDependency of the kernel package, so it is resolved from there.
  const esbuild = createRequire(join(REPO_ROOT, 'packages', 'kernel', 'package.json'))(
    'esbuild',
  ) as Esbuild
  const plugin = {
    name: 'probe',
    setup(build: PluginBuild): void {
      build.onResolve({ filter: /\?raw$/ }, (args) => ({
        path: join(args.resolveDir, args.path.replace(/\?raw$/, '')),
        namespace: 'raw',
      }))
      build.onLoad({ filter: /.*/, namespace: 'raw' }, (args) => ({
        contents: `export default ${JSON.stringify(readFileSync(args.path, 'utf8'))}`,
        loader: 'js',
      }))
      if (options.spyOnConnections === true) {
        build.onResolve({ filter: /^better-sqlite3$/ }, () => ({ path: 'spy', namespace: 'spy' }))
        build.onResolve({ filter: /^better-sqlite3-real$/ }, () => ({
          path: DRIVER_LIB,
          external: true,
        }))
        build.onLoad({ filter: /.*/, namespace: 'spy' }, () => ({
          contents: SPY_SOURCE,
          loader: 'js',
        }))
      } else {
        build.onResolve({ filter: /^better-sqlite3$/ }, () => ({
          path: DRIVER_LIB,
          external: true,
        }))
      }
    },
  }
  await esbuild.build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    // The kernel's own "development" export condition is its TypeScript source.
    conditions: ['development'],
    plugins: [plugin],
    logLevel: 'silent',
    banner: {
      js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
    },
  })
}

/** A directory of this probe's own, removed by `dispose`. */
export function scratchDir(tag: string): { readonly dir: string; dispose(): void } {
  const dir = mkdtempSync(join(tmpdir(), `tenon-probe-${tag}-`))
  return { dir, dispose: () => rmSync(dir, { recursive: true, force: true }) }
}

export interface RunResult {
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
  readonly signal: string | null
}

/** Runs a bundle with the Node that runs the specs. */
export function runWithNode(script: string, args: readonly string[], timeoutMs: number): RunResult {
  const done = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: timeoutMs,
  })
  return { status: done.status, stdout: done.stdout, stderr: done.stderr, signal: done.signal }
}

/**
 * Runs a bundle with the Electron binary as plain Node (`ELECTRON_RUN_AS_NODE=1`): Electron's own
 * Node and V8, no window, no app. The environment is not the runner's: nothing the runner holds
 * (keys, tokens) goes to the child.
 */
export function runInElectronAsNode(
  script: string,
  args: readonly string[],
  timeoutMs: number,
): RunResult {
  const env: Record<string, string> = { ELECTRON_RUN_AS_NODE: '1' }
  for (const name of ['PATH', 'HOME', 'TMPDIR', 'LANG']) {
    const value = process.env[name]
    if (value !== undefined) env[name] = value
  }
  const done = spawnSync(ELECTRON_PATH, [script, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: timeoutMs,
    env,
  })
  return { status: done.status, stdout: done.stdout, stderr: done.stderr, signal: done.signal }
}

/** The last line of a script's output that parses as a JSON object. */
export function lastJsonLine(output: string): Record<string, unknown> {
  const lines = output.trim().split('\n').toReversed()
  for (const line of lines) {
    if (!line.startsWith('{')) continue
    try {
      return JSON.parse(line) as Record<string, unknown>
    } catch {
      // not the line; keep looking
    }
  }
  throw new Error(`no JSON line in the output:\n${output.slice(-2000)}`)
}

export interface DriverFacts {
  readonly node: string
  readonly electron: string | null
  readonly modules: string
  readonly napi: string | null
  readonly platform: string
  readonly arch: string
  /** `better-sqlite3`'s version from its package.json. */
  readonly driverVersion: string
  /** The prebuilt `.node` this platform's `lib/<platform>-<arch>.js` loads. */
  readonly bindingFile: string
  /** Null when no file of that name exists here (a libc variant); the other facts still stand. */
  readonly bindingBytes: number | null
  readonly bindingSha256: string | null
}

/** What this process (the runner) has: the same facts the process under test reports about itself. */
export function driverFacts(): DriverFacts {
  const libDir = dirname(DRIVER_LIB)
  const binding = join(libDir, '..', 'prebuilds', `${process.platform}-${process.arch}.node`)
  const bytes = existsSync(binding) ? readFileSync(binding) : null
  const pkg = JSON.parse(readFileSync(join(libDir, '..', 'package.json'), 'utf8')) as {
    version: string
  }
  return {
    node: process.versions.node,
    electron: process.versions['electron'] ?? null,
    modules: process.versions.modules,
    napi: process.versions.napi ?? null,
    platform: process.platform,
    arch: process.arch,
    driverVersion: pkg.version,
    bindingFile: binding,
    bindingBytes: bytes === null ? null : bytes.length,
    bindingSha256: bytes === null ? null : createHash('sha256').update(bytes).digest('hex'),
  }
}
