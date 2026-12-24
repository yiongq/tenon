/**
 * Glob and Grep run on a memory host that writes down every `HostFs` call, for the tests of what a
 * search looks at (search-walk.test.ts).
 */
import { absolutePath, createMemoryHost } from '../../src/index.js'
import type { AbsolutePath, HostClock, HostFs, MemoryHost } from '../../src/index.js'
import type { PathScope } from '../../src/permission/workspace.js'
import type { ExecuteQuery, ToolExecution } from '../../src/tools/executor.js'
import { walkFiles } from '../../src/tools/builtin/files.js'
import { globExecutor } from '../../src/tools/builtin/glob.js'
import { grepExecutor } from '../../src/tools/builtin/grep.js'
import { BUILTIN_TOOLS } from '../../src/tools/builtin/index.js'
import { BUILTIN_SERVER_ID } from '../../src/tools/registry.js'

export const WS = absolutePath('/ws')

export const scopeOf = (...roots: string[]): PathScope => ({
  roots: roots.map((root) => absolutePath(root)),
  profileDir: absolutePath('/tenon/prof'),
  ownSpillDir: absolutePath('/tenon/prof/tool-output/s1'),
  protectedFiles: [],
})

const above = (path: string): AbsolutePath =>
  absolutePath(path.slice(0, path.lastIndexOf('/')) || '/')

/** Folders as they are needed, then the files, then the links. */
export async function hostWith(
  files: Readonly<Record<string, string>>,
  links: Readonly<Record<string, string>> = {},
): Promise<MemoryHost> {
  const host = createMemoryHost()
  await host.fs.mkdirp(WS)
  for (const [path, text] of Object.entries(files)) {
    // oxlint-disable-next-line no-await-in-loop -- the folder before the file in it
    await host.fs.mkdirp(above(path))
    // oxlint-disable-next-line no-await-in-loop -- one file at a time
    await host.fs.writeFile(absolutePath(path), text)
  }
  for (const [path, target] of Object.entries(links)) {
    // oxlint-disable-next-line no-await-in-loop -- the folder before the link in it
    await host.fs.mkdirp(above(path))
    host.symlink(absolutePath(path), target)
  }
  return host
}

export interface Call {
  readonly method: string
  readonly path: string
}

/**
 * `fs`, each call written down as it is made: `settled` runs as one answers or fails, and those
 * `fails` picks fail.
 */
export function recorded(
  fs: HostFs,
  settled: (call: Call, index: number) => void = () => undefined,
  fails: (call: Call) => boolean = () => false,
): { readonly fs: HostFs; readonly calls: Call[] } {
  const calls: Call[] = []
  const proxy = new Proxy(fs, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key)
      if (typeof value !== 'function') return value
      return async (path: AbsolutePath, ...rest: unknown[]): Promise<unknown> => {
        const call = { method: String(key), path }
        const index = calls.push(call) - 1
        try {
          if (fails(call)) throw new Error(`EIO: ${call.method} ${call.path}`)
          return await (value as (...args: unknown[]) => Promise<unknown>).call(
            target,
            path,
            ...rest,
          )
        } finally {
          settled(call, index)
        }
      }
    },
  })
  return { fs: proxy, calls }
}

export interface Search {
  readonly input?: Readonly<Record<string, unknown>>
  /** The real path the search starts at, as the loop resolves it; the workspace by default. */
  readonly target?: string
  readonly scope?: PathScope
  readonly signal?: AbortSignal
  readonly clock?: HostClock
}

const EXECUTORS = { Glob: globExecutor, Grep: grepExecutor }
const PATTERNS = { Glob: '**/*', Grep: 'needle' }

export function search(
  name: 'Glob' | 'Grep',
  host: MemoryHost,
  fs: HostFs,
  o: Search = {},
): Promise<ToolExecution> {
  const q: ExecuteQuery = {
    item: {
      source: 'builtin',
      serverId: BUILTIN_SERVER_ID,
      originalName: name,
      name,
      spec: BUILTIN_TOOLS[name].spec({ domainFilter: false }),
      requiresUserInteraction: false,
    },
    input: { pattern: PATTERNS[name], ...o.input },
    signal: o.signal ?? new AbortController().signal,
    target: absolutePath(o.target ?? WS),
    scope: o.scope ?? scopeOf('/ws'),
    fs,
    clock: o.clock ?? host.clock,
  }
  return EXECUTORS[name](q)
}

export function textOf(execution: ToolExecution): string {
  return execution.content.map((block) => (block.type === 'text' ? block.text : '')).join('')
}

/** A clock that stands still until it is put past a search's time. */
export function heldClock(host: MemoryHost): {
  readonly clock: HostClock
  readonly late: () => void
} {
  let now = 0
  return {
    clock: { now: () => now, setTimeout: (run, ms) => host.clock.setTimeout(run, ms) },
    late: () => {
      now = 30_001
    },
  }
}

/** Every file a walk gives, by its path under the root. */
export async function relativesOf(
  fs: HostFs,
  root: AbsolutePath,
  scope: PathScope,
): Promise<string[]> {
  const relatives: string[] = []
  const { signal } = new AbortController()
  for await (const { relative } of walkFiles(fs, root, scope, { signal })) relatives.push(relative)
  return relatives
}
