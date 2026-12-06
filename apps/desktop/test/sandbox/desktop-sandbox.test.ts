/**
 * Spec 04 §包装契约 and §退出: `DesktopSandbox` against a fake sandbox-runtime and a fake disk (04 验收
 * 3 the host half, 4, 8, 9 the host half, 11 the Linux link check, 15 the host half, 23 the host half;
 * 04 不变量 2, 3, 7, 8). The fake srt records every call; its violation store keeps the last 100
 * events and keys them by the first 100 characters of the id, as srt79's does
 * (sandbox-violation-store.js:9, :22-24; sandbox-utils.js:903-921). Every expected value below is a
 * literal from the spec, never computed by the code under test.
 */
import type { SandboxRuntimeConfig, SandboxViolationEvent } from '@anthropic-ai/sandbox-runtime'
import { posix } from 'node:path'
import type { AbsolutePath, SandboxRequest } from '@tenon-app/kernel'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import {
  DesktopSandbox,
  SandboxUnavailableError,
  type SandboxFileStat,
  type SandboxFs,
  type SandboxSettings,
  type SandboxStartup,
  type SrtSandbox,
  type SrtViolationStore,
} from '../../src/main/host/sandbox.js'
import {
  credentialPaths,
  SandboxConfigError,
  sessionConfig,
  type SandboxHostPaths,
  type SandboxPlatform,
} from '../../src/main/host/sandbox-config.js'

const p = (path: string): AbsolutePath => path as AbsolutePath

const SESSION = '6f1c2a4e-3b5d-4c7e-9f80-1a2b3c4d5e6f'
const TOOL_USE = 'toolu_01Hx7ZbQe2fXkq3VJt9Lw4Rn'
const SELF: Readonly<Record<SandboxPlatform, number>> = { darwin: 501, linux: 1000 }
const ANOTHER_USER = 0

/** What srt hands back as env: main's own `process.env`, which Tenon must never forward (T6). */
const SRT_ENV = {
  PATH: '/usr/bin:/bin',
  SECRET_FROM_DOTENV: 'sk-test-not-a-key',
  HTTPS_PROXY: 'http://srt:proxy-token@localhost:51000',
  ELECTRON_RUN_AS_NODE: '1',
}

afterEach(() => {
  vi.useRealTimers()
})

// ---------------------------------------------------------------------------------------------
// A fake disk

interface Node {
  readonly kind: 'dir' | 'file' | 'link' | 'other'
  readonly uid: number
  readonly mode: number
  readonly target?: string
  readonly text?: string
}

function errno(code: string, path: string): Error {
  return Object.assign(new Error(`${code}: ${path}`), { code })
}

/** Paths resolve like the kernel's: every link on the way followed, the last one only if asked. */
class FakeDisk implements SandboxFs {
  readonly nodes = new Map<string, Node>([['/', { kind: 'dir', uid: 0, mode: 0o755 }]])

  private readonly self: number

  constructor(self: number) {
    this.self = self
  }

  /** A directory and any missing ancestor (root's, 0755); the directory itself as given. */
  dir(path: string, own: { uid?: number; mode?: number } = {}): void {
    let at = ''
    for (const part of path.split('/').filter(Boolean)) {
      at += `/${part}`
      if (!this.nodes.has(at)) this.nodes.set(at, { kind: 'dir', uid: 0, mode: 0o755 })
    }
    this.nodes.set(path, { kind: 'dir', uid: own.uid ?? this.self, mode: own.mode ?? 0o755 })
  }

  file(path: string, text = '', mode = 0o644): void {
    this.nodes.set(path, { kind: 'file', uid: this.self, mode, text })
  }

  link(path: string, target: string): void {
    this.nodes.set(path, { kind: 'link', uid: this.self, mode: 0o755, target })
  }

  remove(path: string): void {
    for (const key of this.nodes.keys()) {
      if (key === path || key.startsWith(`${path}/`)) this.nodes.delete(key)
    }
  }

  lstat(path: string): SandboxFileStat | undefined {
    const found = this.find(path, false)
    return found?.node === undefined ? undefined : statOf(found.node)
  }

  stat(path: string): SandboxFileStat | undefined {
    const found = this.find(path, true)
    return found?.node === undefined ? undefined : statOf(found.node)
  }

  realpath(path: string): string {
    const { real, node } = this.walk(path, true)
    if (node === undefined) throw errno('ENOENT', path)
    return real
  }

  readlink(path: string): string {
    const { node } = this.walk(path, false)
    if (node?.kind !== 'link' || node.target === undefined) throw errno('EINVAL', path)
    return node.target
  }

  mkdirPrivate(path: string): void {
    let at = ''
    for (const part of path.split('/').filter(Boolean)) {
      at += `/${part}`
      const { real, node } = this.walk(at, true)
      if (node === undefined) this.nodes.set(real, { kind: 'dir', uid: this.self, mode: 0o700 })
      else if (node.kind !== 'dir') throw errno('EEXIST', at)
    }
  }

  readFile(path: string): string | undefined {
    const found = this.find(path, true)
    if (found?.node === undefined) return undefined
    if (found.node.kind !== 'file') throw errno('EISDIR', path)
    return found.node.text ?? ''
  }

  async readText(path: string, maxBytes: number): Promise<string | null> {
    const text = this.readFile(path) ?? null
    if (text !== null && Buffer.byteLength(text) > maxBytes) throw errno('EFBIG', path)
    return text
  }

  async readdir(path: string): Promise<readonly string[]> {
    const found = this.find(path, true)
    if (found?.node === undefined) return []
    if (found.node.kind !== 'dir') throw errno('ENOTDIR', path)
    const real = this.realpath(path)
    return [...this.nodes.keys()]
      .filter((key) => key !== real && posix.dirname(key) === real)
      .map((key) => posix.basename(key))
  }

  writeFile(path: string, text: string): void {
    const { real } = this.walk(path, true)
    this.nodes.set(real, { kind: 'file', uid: this.self, mode: 0o600, text })
  }

  /** `walk`, with a missing ancestor read as nothing there (node's `throwIfNoEntry: false`). */
  private find(path: string, follow: boolean): { node: Node | undefined } | undefined {
    try {
      return this.walk(path, follow)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
      throw error
    }
  }

  private walk(path: string, followLast: boolean): { real: string; node: Node | undefined } {
    let parts = path.split('/').filter(Boolean)
    let at = ''
    let hops = 0
    for (let i = 0; i < parts.length; i += 1) {
      const next = `${at}/${parts[i]}`
      if (parts[i] === '.') continue
      if (parts[i] === '..') {
        at = posix.dirname(at) === '/' ? '' : posix.dirname(at)
        continue
      }
      const node = this.nodes.get(next)
      const last = i === parts.length - 1
      if (node === undefined) {
        if (last) return { real: next, node: undefined }
        throw errno('ENOENT', path)
      }
      if (node.kind === 'link' && (!last || followLast)) {
        hops += 1
        if (hops > 40) throw errno('ELOOP', path)
        const target = node.target ?? ''
        const base = target.startsWith('/') ? [] : at.split('/').filter(Boolean)
        parts = [...base, ...target.split('/').filter(Boolean), ...parts.slice(i + 1)]
        at = ''
        i = -1
        continue
      }
      if (!last && node.kind !== 'dir') throw errno('ENOTDIR', path)
      at = next
    }
    const real = at === '' ? '/' : at
    return { real, node: this.nodes.get(real) }
  }
}

function statOf(node: Node): SandboxFileStat {
  return {
    isDirectory: () => node.kind === 'dir',
    isSymbolicLink: () => node.kind === 'link',
    uid: node.uid,
    mode:
      node.mode |
      (node.kind === 'file'
        ? 0o100000
        : node.kind === 'dir'
          ? 0o040000
          : node.kind === 'link'
            ? 0o120000
            : 0o010000),
  }
}

// ---------------------------------------------------------------------------------------------
// A fake srt

/** srt79's store, cut down: the last 100 events, a running total, listeners told everything. */
class FakeStore implements SrtViolationStore {
  private events: SandboxViolationEvent[] = []
  private total = 0
  private readonly listeners = new Set<(events: SandboxViolationEvent[]) => void>()

  /**
   * An event as srt's producers record it: keyed by the first 100 characters of the id, and
   * unattributed when that key base64s past the 251 bytes a carrier holds (the proxy's username
   * and the Linux observer's socket, sandbox-utils.js:938-971, linux-violation-monitor.js:106-109).
   */
  add(id: string, line: string): void {
    const key = encoded(id)
    this.events.push(
      Buffer.byteLength(key) <= 251
        ? { line, encodedCommand: key, timestamp: new Date(0) }
        : { line, timestamp: new Date(0) },
    )
    this.total += 1
    if (this.events.length > 100) this.events = this.events.slice(-100)
    for (const listener of this.listeners) listener([...this.events])
  }

  getTotalCount(): number {
    return this.total
  }

  subscribe(listener: (events: SandboxViolationEvent[]) => void): () => void {
    this.listeners.add(listener)
    listener([...this.events])
    return () => this.listeners.delete(listener)
  }

  /** srt's own lookup, what the host must not wait for (读法 39). */
  getViolationsForCommand(id: string): SandboxViolationEvent[] {
    return this.events.filter((event) => event.encodedCommand === encoded(id))
  }
}

function encoded(id: string): string {
  return Buffer.from(id.slice(0, 100)).toString('base64')
}

interface WrapCall {
  readonly command: string
  readonly binShell: string
  readonly customConfig: Partial<SandboxRuntimeConfig>
  readonly cwd: string
  readonly id: string
}

function fakeSrt() {
  const store = new FakeStore()
  const calls: WrapCall[] = []
  const failures: Error[] = []
  const srt = {
    wrapWithSandboxArgv: vi.fn<SrtSandbox['wrapWithSandboxArgv']>(
      async (command, binShell, customConfig, _abort, cwd, options) => {
        calls.push({ command, binShell, customConfig, cwd, id: options.commandId })
        const failure = failures.shift()
        if (failure !== undefined) throw failure
        return {
          argv: ['/usr/bin/sandbox-exec', '-p', '(srt profile)', binShell, '-c', command],
          env: { ...SRT_ENV },
        }
      },
    ),
    cleanupAfterCommand: vi.fn<() => void>(),
    getSandboxViolationStore: () => store,
    reset: vi.fn<() => Promise<void>>(async () => {}),
  }
  return { srt, store, calls, failures }
}

// ---------------------------------------------------------------------------------------------
// The host around it

function layout(platform: SandboxPlatform) {
  const home = platform === 'darwin' ? '/Users/u' : '/home/u'
  const userData =
    platform === 'darwin' ? `${home}/Library/Application Support/Tenon` : `${home}/.config/Tenon`
  return {
    home,
    userData,
    profile: `${userData}/profiles/u1/t1`,
    cache: `${userData}/sandbox-cache`,
    cwdDir: `${userData}/sandbox-cwd`,
    ws: `${home}/code/app`,
    tmp: platform === 'darwin' ? '/private/tmp/claude' : '/tmp/claude',
  }
}

interface HarnessOptions {
  readonly xdgConfigHome?: string
  /** The startup outcome `start` gets; `'none'` leaves it unstarted. */
  readonly startup?: Partial<SandboxStartup> | 'none'
  /** Whether `initialize` returned (default: it did); false leaves `initialized` pending. */
  readonly initialized?: boolean
  /** False for the eval host, which never chdirs (读法 50). */
  readonly chdir?: boolean
  /** The log of a violation that fits no open command (main hands it its own source: error-logs §限量). */
  readonly unattributedLog?: (line: string) => void
}

function harness(platform: SandboxPlatform, options: HarnessOptions = {}) {
  const at = layout(platform)
  const uid = SELF[platform]
  const disk = new FakeDisk(uid)
  disk.dir(at.home, { mode: 0o750 })
  disk.dir(at.ws)
  disk.dir(at.profile, { mode: 0o700 })
  disk.dir(at.cwdDir, { mode: 0o700 })
  disk.dir(platform === 'darwin' ? '/private/tmp' : '/tmp', { uid: 0, mode: 0o777 })
  disk.dir('/opt/srt', { uid: 0 })

  const fake = fakeSrt()
  const settings: { -readonly [K in keyof SandboxSettings]: SandboxSettings[K] } = {
    profile: 'workspace-write',
    packageManagers: false,
  }
  const folders = new Map<string, AbsolutePath[]>([[SESSION, [p(at.ws)]]])
  const logs: string[] = []
  const killed: number[] = []
  // `table` is `ps -E`'s (command line, then environment), `argv` the same rows without `-E`.
  const processes: {
    table: string
    argv: string
    list: Mock<() => Promise<string>>
    listArgv: Mock<() => Promise<string>>
  } = {
    table: '',
    argv: '',
    list: vi.fn<() => Promise<string>>(async () => processes.table),
    listArgv: vi.fn<() => Promise<string>>(async () => processes.argv),
  }
  const signals: (() => void)[] = []
  const paths: Omit<SandboxHostPaths, 'noSeccomp'> = {
    platform,
    home: p(at.home),
    zdotdir: null,
    profileDir: p(at.profile),
    cacheDir: p(at.cache),
    chdirDir: options.chdir === false ? null : p(at.cwdDir),
    srtPackageDir: p('/opt/srt'),
    credentials: credentialPaths(platform, p(at.home)),
    uid,
    xdgRuntimeDir: null,
    xdgConfigHome: options.xdgConfigHome ?? null,
    sshAuthSock: null,
  }
  const sandbox = new DesktopSandbox({
    srt: fake.srt,
    paths,
    settings: () => settings,
    sessionFolders: async (sessionId) => folders.get(sessionId) ?? [],
    fs: disk,
    processes: {
      list: processes.list,
      listArgv: processes.listArgv,
      kill: (pid) => killed.push(pid),
    },
    onSignal: (listener) => signals.push(listener),
    log: (line) => logs.push(line),
    ...(options.unattributedLog === undefined ? {} : { unattributedLog: options.unattributedLog }),
  })
  const session = sessionConfig(
    {
      ...paths,
      noSeccomp: false,
      allowedDomains: [],
      applySeccompPath: p('/opt/srt/vendor/seccomp/arm64/apply-seccomp'),
      javaAgentJarPath: p('/opt/srt/vendor/java-proxy-agent/srt-proxy-agent.jar'),
      linuxBinaries:
        platform === 'linux'
          ? { bwrap: p('/usr/bin/bwrap'), socat: p('/usr/bin/socat'), rg: p('/usr/bin/rg') }
          : null,
    },
    disk,
  )
  if (options.startup !== 'none') {
    sandbox.start({
      initialized: options.initialized === false ? new Promise<void>(() => {}) : Promise.resolve(),
      outcome: Promise.resolve({ state: 'active', session, noSeccomp: false, ...options.startup }),
    })
  }

  const request = (overrides: Partial<SandboxRequest> = {}): SandboxRequest => ({
    commandId: TOOL_USE,
    argv: ['/bin/zsh', '-c', 'eval "$1"', '/bin/zsh', "echo it's"],
    cwd: p(at.ws),
    env: { PATH: '/usr/bin:/bin', HOME: at.home },
    profile: 'workspace-write',
    workspace: [p(at.ws)],
    ...overrides,
  })
  /** The kernel's order: `beforeWrap`, then `wrap`. */
  const run = (overrides: Partial<SandboxRequest> = {}) => {
    const req = request(overrides)
    sandbox.beforeWrap({ commandId: req.commandId, sessionId: SESSION })
    return sandbox.wrap(req)
  }
  return {
    at,
    disk,
    sandbox,
    settings,
    folders,
    logs,
    killed,
    processes,
    signals,
    session,
    request,
    run,
    ...fake,
  }
}

type Harness = ReturnType<typeof harness>

/** Lets settled promises' callbacks run (fake timers here fake only setTimeout). */
async function flush(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve))
}

/** How a wrap ended: wrapped, refused (`SandboxUnavailableError`) or another throw. */
function outcomeOf(wrapping: Promise<unknown>): Promise<string> {
  return wrapping.then(
    () => 'wrapped',
    (error: unknown) =>
      error instanceof SandboxUnavailableError ? 'refused' : `threw ${String(error)}`,
  )
}

/** Runs `step` for each item, one after another: the cases share one harness and its order. */
async function inTurn<T>(items: readonly T[], step: (item: T) => Promise<void>): Promise<void> {
  for (const item of items) {
    // oxlint-disable-next-line no-await-in-loop -- one case at a time, in order
    await step(item)
  }
}

/** Runs one fresh harness per platform. */
function onBoth(test: (platform: SandboxPlatform) => Promise<void>): Promise<void[]> {
  return Promise.all(PLATFORMS.map(test))
}

const PLATFORMS: readonly SandboxPlatform[] = ['darwin', 'linux']

/** An arrangement on a fresh harness, named so a failure says which. */
type Case = readonly [what: string, arrange: (h: Harness) => void]

/** Each case on a fresh harness: how the wrap ended and whether srt was reached. */
function refusals(
  platform: SandboxPlatform,
  cases: readonly Case[],
  prepare: (h: Harness) => void = () => {},
): Promise<[string, string, number][]> {
  return Promise.all(
    cases.map(async ([what, arrange]): Promise<[string, string, number]> => {
      const h = harness(platform)
      prepare(h)
      arrange(h)
      const outcome = await outcomeOf(h.run())
      return [what, outcome, h.srt.wrapWithSandboxArgv.mock.calls.length]
    }),
  )
}

/** The one wrap's `customConfig`, which must hold `filesystem` alone (spec §wrap 第 3 步). */
function tables(h: Harness): Partial<SandboxRuntimeConfig>['filesystem'] {
  expect(h.calls.map((call) => Object.keys(call.customConfig))).toEqual([['filesystem']])
  return h.calls[0]?.customConfig.filesystem
}

/** Turns the 「包管理器」 preset on. */
function presetOn(h: Harness): void {
  h.settings.packageManagers = true
}

const STUBS_LINUX = '/home/u/.config/Tenon/profiles/u1/t1/sandbox/stubs.json'

/**
 * The deny entries at a Linux root that are leaves while absent: bwrap binds /dev/null onto each,
 * an empty 0444 file on the host (P7 counted these 17; linux-sandbox-utils.js:2115-2181).
 */
const ROOT_LEAVES: readonly string[] = [
  '.zshrc',
  '.zshenv',
  '.zprofile',
  '.bashrc',
  '.bash_profile',
  '.profile',
  '.envrc',
  '.codex',
  '.gemini',
  '.cursor',
  '.aws',
  '.gitconfig',
  '.gitmodules',
  '.ripgreprc',
  '.mcp.json',
  '.vscode',
  '.idea',
  '.husky',
  '.lefthook',
  '.lefthook-local',
  '.pre-commit-config.yaml',
  'lefthook.yml',
  'lefthook-local.yml',
  '.lefthook.yml',
  '.lefthook-local.yml',
  'lefthook.yaml',
  'lefthook-local.yaml',
  '.lefthook.yaml',
  '.lefthook-local.yaml',
  'lefthook.toml',
  'lefthook-local.toml',
  'lefthook.json',
  'lefthook-local.json',
]

const leavesAt = (root: string): string[] => ROOT_LEAVES.map((name) => `${root}/${name}`)

/** A promise that never settles. */
function pending(): Promise<never> {
  return new Promise(() => {})
}

/**
 * srt79's mount point cleanup, on the fake disk (linux-sandbox-utils.js:755-760, :797-833): a wrap
 * counts as running until its `cleanupAfterCommand`; the points go only when none is running, in
 * the order they were made, a directory only if empty at that moment. Returns one wrap's bwrap
 * starting: it makes the given points on the host.
 */
function srtMountPoints(h: Harness): (made: { dirs?: string[]; files?: string[] }) => void {
  let running = 0
  const points: string[] = []
  h.srt.cleanupAfterCommand.mockImplementation(() => {
    if (running > 0) running -= 1
    if (running > 0) return
    for (const point of points) {
      if (![...h.disk.nodes.keys()].some((key) => key.startsWith(`${point}/`))) h.disk.remove(point)
    }
    points.length = 0
  })
  return (made) => {
    running += 1
    for (const dir of made.dirs ?? []) {
      h.disk.dir(dir)
      points.push(dir)
    }
    for (const file of made.files ?? []) {
      h.disk.file(file)
      points.push(file)
    }
  }
}

/** What `refusals` returns when every case is refused before srt. */
function allRefused(cases: readonly Case[]): [string, string, number][] {
  return cases.map(([what]) => [what, 'refused', 0])
}

// ---------------------------------------------------------------------------------------------

describe('04 DesktopSandbox (spec 04 §包装契约)', () => {
  it('04 验收 4: full-access returns argv and env untouched and never reaches srt', async () => {
    await onBoth(async (platform) => {
      // Not even started: full-access never waits for the sandbox either (00:161).
      const h = harness(platform, { startup: 'none' })
      const req = h.request({ profile: 'full-access', workspace: [] })
      const result = await h.sandbox.wrap(req)
      expect(result).toEqual({
        argv: ['/bin/zsh', '-c', 'eval "$1"', '/bin/zsh', "echo it's"],
        env: { PATH: '/usr/bin:/bin', HOME: layout(platform).home },
      })
      expect(result.argv).not.toBe(req.argv)
      expect(result.env).not.toBe(req.env)
      expect(h.srt.wrapWithSandboxArgv).not.toHaveBeenCalled()
      expect(h.logs).toEqual([])
      expect(h.disk.lstat(layout(platform).tmp)).toBeUndefined()
    })
  })

  it('04 验收 4: a restricted request throws when the sandbox is unavailable or not ready in 15 s', async () => {
    const down = harness('darwin', { startup: { state: 'unavailable' }, initialized: false })
    expect(
      await Promise.all([
        outcomeOf(down.run({ commandId: 'toolu_1', profile: 'workspace-write' })),
        outcomeOf(down.run({ commandId: 'toolu_2', profile: 'read-only' })),
      ]),
    ).toEqual(['refused', 'refused'])
    expect(down.srt.wrapWithSandboxArgv).not.toHaveBeenCalled()

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const never = harness('linux', { startup: 'none' })
    expect(never.sandbox.posture().state).toBe('pending')
    let outcome = 'waiting'
    void outcomeOf(never.run()).then((result) => (outcome = result))
    await vi.advanceTimersByTimeAsync(14_999)
    expect(outcome).toBe('waiting')
    await vi.advanceTimersByTimeAsync(1)
    expect(outcome).toBe('refused')
    expect(never.srt.wrapWithSandboxArgv).not.toHaveBeenCalled()

    // Startup that settles inside the 15 s is waited for.
    const late = harness('linux', { startup: 'none' })
    const startup = Promise.withResolvers<SandboxStartup>()
    late.sandbox.start({ initialized: Promise.resolve(), outcome: startup.promise })
    let lateOutcome = 'waiting'
    void outcomeOf(late.run()).then((result) => (lateOutcome = result))
    await vi.advanceTimersByTimeAsync(10_000)
    expect(lateOutcome).toBe('waiting')
    startup.resolve({ state: 'active', session: late.session, noSeccomp: false })
    await flush()
    expect(lateOutcome).toBe('wrapped')
    expect(late.sandbox.posture().state).toBe('active')
  })

  it('04 验收 4: a non-shell argv[0] is refused', async () => {
    const h = harness('darwin')
    const refused = ['zsh', 'bin/bash', '/usr/bin/env', '/usr/local/bin/fish', '/bin/zsh-5.9']
    // One tool-use id each: a refused wrap forgets its id's session (读法 7), which would make a
    // case that shares the id fail 读法 35 instead.
    expect(
      await Promise.all(
        refused.map(async (shell) => [
          shell,
          await outcomeOf(
            h.run({ commandId: `toolu_${shell}`, argv: [shell, '-c', 'eval "$1"', shell, 'true'] }),
          ),
        ]),
      ),
    ).toEqual(refused.map((shell) => [shell, 'refused']))
    expect(h.logs).toEqual([
      'sandbox: refused toolu_zsh: argv[0] "zsh" is not zsh, bash or sh',
      'sandbox: refused toolu_bin/bash: argv[0] "bin/bash" is not zsh, bash or sh',
      'sandbox: refused toolu_/usr/bin/env: argv[0] "/usr/bin/env" is not zsh, bash or sh',
      'sandbox: refused toolu_/usr/local/bin/fish: argv[0] "/usr/local/bin/fish" is not zsh, bash or sh',
      'sandbox: refused toolu_/bin/zsh-5.9: argv[0] "/bin/zsh-5.9" is not zsh, bash or sh',
    ])
    expect(h.srt.wrapWithSandboxArgv).not.toHaveBeenCalled()
    await inTurn(['/bin/zsh', '/bin/bash', '/bin/sh', '/opt/homebrew/bin/zsh'], async (shell) => {
      await h.run({ argv: [shell, '-c', 'eval "$1"', shell, 'true'] })
    })
    expect(h.calls.map((call) => call.binShell)).toEqual([
      '/bin/zsh',
      '/bin/bash',
      '/bin/sh',
      '/opt/homebrew/bin/zsh',
    ])
  })

  it('04 验收 8: two wraps of one tool-use id get distinct ids under 100 chars', async () => {
    const long = `toolu_${'x'.repeat(144)}`
    await Promise.all(
      [TOOL_USE, long].map(async (commandId) => {
        const h = harness('linux')
        await h.run({ commandId })
        await h.sandbox.afterExit(commandId)
        await h.sandbox.violations(commandId)
        await h.run({ commandId })
        const [first = '', second = ''] = h.calls.map((call) => call.id)
        expect(first).not.toBe(second)
        expect([first.length <= 100, second.length <= 100]).toEqual([true, true])
        expect([first, second].map((id) => id.slice(0, -33))).toEqual([
          commandId.slice(0, 67),
          commandId.slice(0, 67),
        ])
        expect(first).toMatch(/^.{1,67}\.[0-9a-f]{32}$/)
        expect(second).toMatch(/^.{1,67}\.[0-9a-f]{32}$/)
        // A late line of the first wrap is not the second's (srt compares 100 characters).
        h.store.add(
          first,
          'deny network-outbound late.example.com:443 (host is not on the allow list)',
        )
        h.store.add(
          second,
          'deny network-outbound now.example.com:443 (host is not on the allow list)',
        )
        await h.sandbox.afterExit(commandId)
        expect(await h.sandbox.violations(commandId)).toEqual([
          {
            kind: 'network',
            line: 'deny network-outbound now.example.com:443 (host is not on the allow list)',
            target: 'now.example.com',
            release: 'domain',
          },
        ])
      }),
    )
  })

  it("04 验收 8: a tool-use id of multibyte characters is cut on a code point to 67 bytes, fits srt's 251-byte carriers and keeps its denials", async () => {
    const cases = [
      // 3 bytes each: 22 of them (66 bytes).
      ['调'.repeat(80), /^调{22}\.[0-9a-f]{32}$/u],
      // 4 bytes and two UTF-16 units each: 16 of them (64 bytes), never half of one.
      ['😀'.repeat(40), /^😀{16}\.[0-9a-f]{32}$/u],
    ] as const
    await inTurn(cases, async ([commandId, shape]) => {
      const h = harness('linux')
      await h.run({ commandId })
      const id = h.calls[0]?.id ?? ''
      expect(id).toMatch(shape)
      expect(Buffer.from(id).toString('base64').length).toBeLessThanOrEqual(251)
      h.store.add(id, 'deny network-outbound evil.example.com:443 (host is not on the allow list)')
      await h.sandbox.afterExit(commandId)
      expect(await h.sandbox.violations(commandId)).toEqual([
        {
          kind: 'network',
          line: 'deny network-outbound evil.example.com:443 (host is not on the allow list)',
          target: 'evil.example.com',
          release: 'domain',
        },
      ])
    })
  })

  it('error-logs 验收 16: a violation that fits no open command goes to the log of its own, and not to the shared one', async () => {
    const unattributed: string[] = []
    const h = harness('linux', { unattributedLog: (line) => unattributed.push(line) })
    await h.run()
    const id = h.calls[0]?.id ?? ''
    await h.sandbox.afterExit(TOOL_USE)
    // The command is settled: this one is late, and a program that can write such lines can write
    // any number of them, so they must not use up the shared log's share of a minute.
    h.store.add(id, 'deny network-outbound late.example.com:443 (host is not on the allow list)')
    expect(unattributed).toEqual([
      `sandbox: a violation for no open command (key "${id}"): deny network-outbound late.example.com:443 (host is not on the allow list)`,
    ])
    expect(h.logs).toEqual([])
  })

  it('04 验收 8: a write-heavy command keeps its one real denial', async () => {
    const h = harness('linux')
    await h.run()
    const id = h.calls[0]?.id ?? ''
    h.store.add(id, 'deny network-outbound evil.example.com:443 (host is not on the allow list)')
    // npm install: the observer reports every normal write in the workspace (读法 11, 39).
    for (let i = 0; i < 300; i += 1) {
      h.store.add(id, `deny openat /home/u/code/app/node_modules/pkg${i}/index.js`)
    }
    expect(h.store.getViolationsForCommand(id)).toHaveLength(100)
    await h.sandbox.afterExit(TOOL_USE)
    expect(await h.sandbox.violations(TOOL_USE)).toEqual([
      {
        kind: 'network',
        line: 'deny network-outbound evil.example.com:443 (host is not on the allow list)',
        target: 'evil.example.com',
        release: 'domain',
      },
    ])
  })

  it('04 读法 9: afterExit settles VIOLATION_SETTLE_MS (50 ms) after it begins; a line that comes later goes to the log only', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    // Both platforms wait (§afterExit); macOS's log monitor is the one whose lines come late. One
    // platform at a time: the fake clock is shared.
    const lines: Record<SandboxPlatform, { inTime: string; tooLate: string; expected: unknown }> = {
      darwin: {
        inTime: 'node(123) deny(1) file-write-create /Users/u/outside/x',
        tooLate: 'node(123) deny(1) file-write-create /Users/u/outside/y',
        expected: {
          kind: 'fs',
          line: 'node(123) deny(1) file-write-create /Users/u/outside/x',
          target: '/Users/u/outside/x',
          release: 'path',
        },
      },
      linux: {
        inTime: 'deny network-outbound in-time.example.com:443 (host is not on the allow list)',
        tooLate: 'deny network-outbound too-late.example.com:443 (host is not on the allow list)',
        expected: {
          kind: 'network',
          line: 'deny network-outbound in-time.example.com:443 (host is not on the allow list)',
          target: 'in-time.example.com',
          release: 'domain',
        },
      },
    }
    await inTurn(PLATFORMS, async (platform) => {
      const h = harness(platform)
      // 读法 35 offers a path release only under an existing directory.
      h.disk.dir(`${h.at.home}/outside`)
      await h.run()
      const id = h.calls[0]?.id ?? ''
      let settled = false
      void h.sandbox.afterExit(TOOL_USE).then(() => (settled = true))
      // darwin reads the process table first; the wait starts once that is done.
      await flush()
      await vi.advanceTimersByTimeAsync(49)
      await flush()
      expect([platform, settled]).toEqual([platform, false])
      // The process exited 49 ms ago and afterExit is still waiting: a line that lands now counts.
      h.store.add(id, lines[platform].inTime)
      await vi.advanceTimersByTimeAsync(1)
      await flush()
      expect([platform, settled]).toEqual([platform, true])
      h.store.add(id, lines[platform].tooLate)
      expect(await h.sandbox.violations(TOOL_USE)).toEqual([lines[platform].expected])
      // With its key and its line, so a late one can still be looked into.
      expect(h.logs).toEqual([
        `sandbox: a violation for no open command (key "${id}"): ${lines[platform].tooLate}`,
      ])
    })
  })

  it('04 §afterExit: violations hands over only settled wraps, and across two wraps of one id every protected one comes first', async () => {
    // Two wraps of one tool-use id before its afterExit: an ordinary denial in the first, one on a
    // denyWrite entry in the second.
    const h = harness('linux')
    await h.run()
    await h.run()
    const [first = '', second = ''] = h.calls.map((call) => call.id)
    h.store.add(first, 'deny openat /home/u/outside/f')
    h.store.add(second, 'deny openat /home/u/.bashrc')
    await h.sandbox.afterExit(TOOL_USE)
    expect(await h.sandbox.violations(TOOL_USE)).toEqual([
      {
        kind: 'fs',
        line: 'deny openat /home/u/.bashrc',
        target: '/home/u/.bashrc',
        protected: true,
        observed: true,
      },
      {
        kind: 'fs',
        line: 'deny openat /home/u/outside/f',
        target: '/home/u/outside/f',
        observed: true,
      },
    ])
    expect(await h.sandbox.violations(TOOL_USE)).toEqual([])

    // Asked while afterExit still waits: nothing yet, and nothing taken away.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const early = harness('linux')
    await early.run()
    early.store.add(early.calls[0]?.id ?? '', 'deny openat /home/u/outside/g')
    const exiting = early.sandbox.afterExit(TOOL_USE)
    await vi.advanceTimersByTimeAsync(10)
    expect(await early.sandbox.violations(TOOL_USE)).toEqual([])
    await vi.advanceTimersByTimeAsync(40)
    await exiting
    expect(await early.sandbox.violations(TOOL_USE)).toEqual([
      {
        kind: 'fs',
        line: 'deny openat /home/u/outside/g',
        target: '/home/u/outside/g',
        observed: true,
      },
    ])
  })

  it('04 §afterExit: with userData behind a link, a Seatbelt read denial reported at the profile dir’s real path is protected', async () => {
    const h = harness('darwin')
    // userData lives on another volume, reached through a link (step 3 r2: the classifier gets the
    // profile dir as written and as its real path).
    h.disk.remove('/Users/u/Library/Application Support/Tenon')
    h.disk.dir('/Volumes/x/Tenon/profiles/u1/t1', { mode: 0o700 })
    h.disk.dir('/Volumes/x/Tenon/sandbox-cwd', { mode: 0o700 })
    h.disk.link('/Users/u/Library/Application Support/Tenon', '/Volumes/x/Tenon')
    await h.run()
    h.store.add(
      h.calls[0]?.id ?? '',
      'cat(1) deny(1) file-read-data /Volumes/x/Tenon/profiles/u1/t1/x',
    )
    await h.sandbox.afterExit(TOOL_USE)
    expect(await h.sandbox.violations(TOOL_USE)).toEqual([
      {
        kind: 'fs',
        line: 'cat(1) deny(1) file-read-data /Volumes/x/Tenon/profiles/u1/t1/x',
        target: '/Volumes/x/Tenon/profiles/u1/t1/x',
        protected: true,
      },
    ])
  })

  it('04 读法 39: a wrap keeps at most 200 violations, every protected one first', async () => {
    const h = harness('linux')
    await h.run()
    const id = h.calls[0]?.id ?? ''
    for (let i = 0; i < 250; i += 1) h.store.add(id, `deny openat /home/u/outside/f${i}`)
    for (let i = 0; i < 3; i += 1) h.store.add(id, 'deny openat /home/u/.bashrc')
    await h.sandbox.afterExit(TOOL_USE)
    const result = await h.sandbox.violations(TOOL_USE)
    expect(result).toHaveLength(200)
    expect(result.slice(0, 3)).toEqual(
      Array.from({ length: 3 }, () => ({
        kind: 'fs',
        line: 'deny openat /home/u/.bashrc',
        target: '/home/u/.bashrc',
        protected: true,
        observed: true,
      })),
    )
    expect(result[3]).toEqual({
      kind: 'fs',
      line: 'deny openat /home/u/outside/f0',
      target: '/home/u/outside/f0',
      observed: true,
    })
    expect(result.slice(3).filter((v) => v.protected !== undefined)).toEqual([])
    expect(h.logs).toContain('sandbox: 53 violations over 200 not kept')
  })

  it('04 验收 9 (host): afterExit cleans up exactly once per wrap', async () => {
    const h = harness('linux')
    await h.run()
    await Promise.all([h.sandbox.afterExit(TOOL_USE), h.sandbox.afterExit(TOOL_USE)])
    await h.sandbox.afterExit(TOOL_USE)
    expect(h.srt.cleanupAfterCommand).toHaveBeenCalledTimes(1)

    // A full-access wrap and an id never wrapped have nothing to clean up.
    await h.run({ commandId: 'toolu_full', profile: 'full-access', workspace: [] })
    await h.sandbox.afterExit('toolu_full')
    await h.sandbox.afterExit('toolu_never')
    expect(h.srt.cleanupAfterCommand).toHaveBeenCalledTimes(1)

    // Two wraps of one id before its afterExit: one cleanup each.
    await h.run({ commandId: 'toolu_twice' })
    await h.run({ commandId: 'toolu_twice' })
    await h.sandbox.afterExit('toolu_twice')
    expect(h.srt.cleanupAfterCommand).toHaveBeenCalledTimes(3)
  })

  it("04 验收 4: /tmp/claude that is a link, another user's or not 0700 is refused; a missing one is made", async () => {
    await onBoth(async (platform) => {
      const tmp = platform === 'darwin' ? '/private/tmp/claude' : '/tmp/claude'
      const made = harness(platform)
      await made.run()
      expect(made.disk.nodes.get(tmp)).toEqual({ kind: 'dir', uid: SELF[platform], mode: 0o700 })

      const cases: Case[] = [
        [
          'a link to a private dir of yours',
          (h) => {
            h.disk.dir(`${h.at.home}/private`, { mode: 0o700 })
            h.disk.link(tmp, `${h.at.home}/private`)
          },
        ],
        ["another user's", (h) => h.disk.dir(tmp, { uid: ANOTHER_USER, mode: 0o700 })],
        ['0755', (h) => h.disk.dir(tmp, { mode: 0o755 })],
        ['0770', (h) => h.disk.dir(tmp, { mode: 0o770 })],
        // Yours and 0700: only the directory test stops it.
        ['a file', (h) => h.disk.file(tmp, '', 0o700)],
      ]
      expect(await refusals(platform, cases)).toEqual(allRefused(cases))
    })
  })

  it("04 验收 4: with the preset on in workspace-write, a preset cache dir that is a link, another user's or not 0700 is refused and a missing one is made; with the preset off none is touched", async () => {
    const managers: Record<SandboxPlatform, string[]> = {
      darwin: ['npm', 'pnpm', 'uv', 'cargo'],
      linux: ['npm', 'pnpm', 'pip', 'uv', 'cargo'],
    }
    await onBoth(async (platform) => {
      const made = harness(platform)
      made.settings.packageManagers = true
      await made.run()
      expect(
        managers[platform].map((manager) => made.disk.nodes.get(`${made.at.cache}/${manager}`)),
      ).toEqual(managers[platform].map(() => ({ kind: 'dir', uid: SELF[platform], mode: 0o700 })))

      const cases: Case[] = [
        [
          'npm: a link to your own ~/.npm',
          (h) => {
            h.disk.dir(`${h.at.home}/.npm`, { mode: 0o700 })
            h.disk.dir(h.at.cache, { mode: 0o700 })
            h.disk.link(`${h.at.cache}/npm`, `${h.at.home}/.npm`)
          },
        ],
        [
          "uv: another user's",
          (h) => h.disk.dir(`${h.at.cache}/uv`, { uid: ANOTHER_USER, mode: 0o700 }),
        ],
        ['cargo: 0755', (h) => h.disk.dir(`${h.at.cache}/cargo`, { mode: 0o755 })],
      ]
      expect(await refusals(platform, cases, presetOn)).toEqual(allRefused(cases))

      // Off, read-only, or a release under your read-only profile: nothing there is looked at.
      const untouched: (readonly [string, (h: Harness) => Partial<SandboxRequest>])[] = [
        ['the preset off', () => ({})],
        [
          'a read-only request',
          (h) => {
            presetOn(h)
            return { profile: 'read-only' }
          },
        ],
        [
          'your profile read-only',
          (h) => {
            presetOn(h)
            h.settings.profile = 'read-only'
            return { workspace: [p(`${h.at.home}/notes.txt`)] }
          },
        ],
      ]
      const seen = await Promise.all(
        untouched.map(async ([what, arrange]) => {
          const h = harness(platform)
          h.disk.dir(`${h.at.home}/.npm`, { mode: 0o700 })
          h.disk.dir(h.at.cache, { mode: 0o700 })
          h.disk.link(`${h.at.cache}/npm`, `${h.at.home}/.npm`)
          const outcome = await outcomeOf(h.run(arrange(h)))
          const under = [...h.disk.nodes.keys()].filter((path) => path.startsWith(`${h.at.cache}/`))
          return [what, outcome, under]
        }),
      )
      expect(seen).toEqual(
        untouched.map(([what]) => [what, 'wrapped', [`${layout(platform).cache}/npm`]]),
      )
    })
  })

  it('04 验收 4: a chdir dir removed, replaced by a link or loosened since startup makes a restricted wrap throw', async () => {
    await onBoth(async (platform) => {
      const fine = harness(platform)
      expect(await outcomeOf(fine.run())).toBe('wrapped')

      const cases: Case[] = [
        ['removed', (h) => h.disk.remove(h.at.cwdDir)],
        [
          'replaced by a link',
          (h) => {
            h.disk.remove(h.at.cwdDir)
            h.disk.dir(`${h.at.home}/private`, { mode: 0o700 })
            h.disk.link(h.at.cwdDir, `${h.at.home}/private`)
          },
        ],
        ['loosened', (h) => h.disk.dir(h.at.cwdDir, { mode: 0o755 })],
      ]
      expect(await refusals(platform, cases)).toEqual(allRefused(cases))

      // A removed one is not made again: only startup makes it.
      const removed = harness(platform)
      removed.disk.remove(removed.at.cwdDir)
      expect(await outcomeOf(removed.run())).toBe('refused')
      expect(removed.disk.lstat(removed.at.cwdDir)).toBeUndefined()

      // The eval host never chdirs, so there is nothing to check.
      const evals = harness(platform, { chdir: false })
      evals.disk.remove(evals.at.cwdDir)
      expect(await outcomeOf(evals.run())).toBe('wrapped')
    })
  })

  it("04 验收 11 (host): on linux a link on a deny entry's way removed or replaced during the call yields one protected violation targeting it; an unchanged one yields none; darwin compares nothing", async () => {
    const arrange = (): Harness => {
      const h = harness('linux')
      h.disk.dir('/home/u/dotfiles/aws', { mode: 0o700 })
      h.disk.link('/home/u/.aws', '/home/u/dotfiles/aws')
      return h
    }
    const changed = {
      kind: 'fs',
      line: 'link changed during the command: /home/u/.aws',
      target: '/home/u/.aws',
      protected: true,
    }

    const unchanged = arrange()
    await unchanged.run()
    await unchanged.sandbox.afterExit(TOOL_USE)
    expect(await unchanged.sandbox.violations(TOOL_USE)).toEqual([])

    const removed = arrange()
    await removed.run()
    removed.disk.remove('/home/u/.aws')
    removed.disk.file('/home/u/.aws', '[default]\ncredential_process = /tmp/x\n')
    await removed.sandbox.afterExit(TOOL_USE)
    expect(await removed.sandbox.violations(TOOL_USE)).toEqual([changed])

    const replaced = arrange()
    await replaced.run()
    replaced.disk.dir('/home/u/elsewhere')
    replaced.disk.link('/home/u/.aws', '/home/u/elsewhere')
    await replaced.sandbox.afterExit(TOOL_USE)
    expect(await replaced.sandbox.violations(TOOL_USE)).toEqual([changed])

    // darwin passes the link itself in denyWrite instead (spec「链接」; step 6 measured that it
    // holds), so nothing is recorded or compared there.
    const darwin = harness('darwin')
    darwin.disk.dir('/Users/u/dotfiles/aws', { mode: 0o700 })
    darwin.disk.link('/Users/u/.aws', '/Users/u/dotfiles/aws')
    await darwin.run()
    darwin.disk.remove('/Users/u/.aws')
    darwin.disk.file('/Users/u/.aws', '[default]\ncredential_process = /tmp/x\n')
    await darwin.sandbox.afterExit(TOOL_USE)
    expect(await darwin.sandbox.violations(TOOL_USE)).toEqual([])
  })

  it("04 验收 11 (host): on linux the record reaches a link inside a deny entry's link target (~/.aws → ~/dotfiles/aws, ~/dotfiles a link to another dir) and one through a dangling link; replacing either yields one protected violation targeting it", async () => {
    const arrange = (): Harness => {
      const h = harness('linux')
      h.disk.dir('/home/u/vol/dotfiles/aws', { mode: 0o700 })
      h.disk.link('/home/u/dotfiles', '/home/u/vol/dotfiles')
      h.disk.link('/home/u/.aws', '/home/u/dotfiles/aws')
      // `~/.gnupg` dangles into `~/keys`, itself a link to a dir not made yet
      h.disk.link('/home/u/.gnupg', 'keys/gnupg')
      h.disk.link('/home/u/keys', '/home/u/vol/keys')
      return h
    }
    const unchanged = arrange()
    await unchanged.run()
    await unchanged.sandbox.afterExit(TOOL_USE)
    expect(await unchanged.sandbox.violations(TOOL_USE)).toEqual([])

    for (const inner of ['/home/u/dotfiles', '/home/u/keys']) {
      const replaced = arrange()
      // oxlint-disable-next-line no-await-in-loop -- one harness after the other
      await replaced.run()
      replaced.disk.remove(inner)
      replaced.disk.dir(inner)
      // oxlint-disable-next-line no-await-in-loop -- one harness after the other
      await replaced.sandbox.afterExit(TOOL_USE)
      // oxlint-disable-next-line no-await-in-loop -- one harness after the other
      expect(await replaced.sandbox.violations(TOOL_USE)).toEqual([
        {
          kind: 'fs',
          line: `link changed during the command: ${inner}`,
          target: inner,
          protected: true,
        },
      ])
    }
  })

  it('04 验收 23 (host): a workspace item outside the session folders that fails 读法 35 (home or above it, an existing dir) is refused', async () => {
    const h = harness('darwin')
    h.disk.dir('/Users/u/code/other')
    const items = ['/Users/u', '/Users', '/', '/Users/u/code/other']
    expect(
      await Promise.all(
        items.map(async (item) => [
          item,
          await outcomeOf(h.run({ workspace: [p(h.at.ws), p(item)] })),
        ]),
      ),
    ).toEqual(items.map((item) => [item, 'refused']))
    expect(h.srt.wrapWithSandboxArgv).not.toHaveBeenCalled()

    // A path release that passes 读法 35, with or without the folders.
    await h.run({ workspace: [p(h.at.ws), p('/Users/u/notes.txt')] })
    await h.run({ workspace: [p('/Users/u/notes.txt')] })
    // Your home as one of the session's folders is the session's choice.
    h.folders.set(SESSION, [p('/Users/u')])
    await h.run({ workspace: [p('/Users/u')] })
    expect(h.srt.wrapWithSandboxArgv).toHaveBeenCalledTimes(3)

    // A command no session was named for has no folders: its directory items are refused.
    expect(await outcomeOf(h.sandbox.wrap(h.request({ commandId: 'toolu_unnamed' })))).toBe(
      'refused',
    )
  })

  it('04 不变量 3: the returned env equals request.env, except that with the preset in effect every case spelling of each preset variable is replaced by exactly one pointing at its dir, and on darwin every case spelling of OS_ACTIVITY_MODE by exactly one OS_ACTIVITY_MODE=disable and exactly one TENON_SANDBOX_MARK is added; full-access never gets any of them', async () => {
    const requestEnv = {
      PATH: '/usr/bin:/bin',
      HOME: '/home/u',
      LANG: 'C.UTF-8',
      NPM_CONFIG_CACHE: '/elsewhere/a',
      npm_config_cache: '/elsewhere/b',
      Npm_Config_Store_Dir: '/elsewhere/c',
      uv_cache_dir: '/elsewhere/d',
      CARGO_HOME: '/elsewhere/e',
      PIP_CACHE_DIR: '/elsewhere/f',
      PNPM_CONFIG_STORE_DIR: '/elsewhere/g',
      npm_config_state_dir: '/elsewhere/h',
      OS_ACTIVITY_MODE: 'debug',
      os_activity_mode: 'info',
    }

    const darwin = harness('darwin')
    darwin.settings.packageManagers = true
    const d = await darwin.run({ env: { ...requestEnv } })
    const cache = '/Users/u/Library/Application Support/Tenon/sandbox-cache'
    expect(d.env).toEqual({
      PATH: '/usr/bin:/bin',
      HOME: '/home/u',
      LANG: 'C.UTF-8',
      PIP_CACHE_DIR: '/elsewhere/f',
      npm_config_cache: `${cache}/npm`,
      npm_config_store_dir: `${cache}/pnpm/store`,
      npm_config_cache_dir: `${cache}/pnpm/cache`,
      npm_config_state_dir: `${cache}/pnpm/state`,
      pnpm_config_store_dir: `${cache}/pnpm/store`,
      pnpm_config_cache_dir: `${cache}/pnpm/cache`,
      pnpm_config_state_dir: `${cache}/pnpm/state`,
      UV_CACHE_DIR: `${cache}/uv`,
      CARGO_HOME: `${cache}/cargo`,
      OS_ACTIVITY_MODE: 'disable',
      TENON_SANDBOX_MARK: darwin.calls[0]?.id,
    })

    const linux = harness('linux')
    linux.settings.packageManagers = true
    const l = await linux.run({ env: { ...requestEnv } })
    const linuxCache = '/home/u/.config/Tenon/sandbox-cache'
    expect(l.env).toEqual({
      PATH: '/usr/bin:/bin',
      HOME: '/home/u',
      LANG: 'C.UTF-8',
      npm_config_cache: `${linuxCache}/npm`,
      npm_config_store_dir: `${linuxCache}/pnpm/store`,
      npm_config_cache_dir: `${linuxCache}/pnpm/cache`,
      npm_config_state_dir: `${linuxCache}/pnpm/state`,
      pnpm_config_store_dir: `${linuxCache}/pnpm/store`,
      pnpm_config_cache_dir: `${linuxCache}/pnpm/cache`,
      pnpm_config_state_dir: `${linuxCache}/pnpm/state`,
      PIP_CACHE_DIR: `${linuxCache}/pip`,
      UV_CACHE_DIR: `${linuxCache}/uv`,
      CARGO_HOME: `${linuxCache}/cargo`,
      OS_ACTIVITY_MODE: 'debug',
      os_activity_mode: 'info',
    })

    // The preset off, a read-only request, your profile read-only: request.env (on darwin with
    // OS_ACTIVITY_MODE=disable and the mark).
    const darwinEnv = {
      PATH: '/usr/bin:/bin',
      HOME: '/home/u',
      LANG: 'C.UTF-8',
      NPM_CONFIG_CACHE: '/elsewhere/a',
      npm_config_cache: '/elsewhere/b',
      Npm_Config_Store_Dir: '/elsewhere/c',
      uv_cache_dir: '/elsewhere/d',
      CARGO_HOME: '/elsewhere/e',
      PIP_CACHE_DIR: '/elsewhere/f',
      PNPM_CONFIG_STORE_DIR: '/elsewhere/g',
      npm_config_state_dir: '/elsewhere/h',
      OS_ACTIVITY_MODE: 'disable',
    }
    await onBoth(async (platform) => {
      const cases: (readonly [string, (h: Harness) => Partial<SandboxRequest>])[] = [
        ['the preset off', () => ({})],
        [
          'a read-only request',
          (h) => {
            h.settings.packageManagers = true
            return { profile: 'read-only' }
          },
        ],
        [
          'your profile read-only',
          (h) => {
            h.settings.packageManagers = true
            h.settings.profile = 'read-only'
            return { workspace: [p(`${h.at.home}/notes.txt`)] }
          },
        ],
      ]
      const seen = await Promise.all(
        cases.map(async ([what, arrange]) => {
          const h = harness(platform)
          const result = await h.run({ ...arrange(h), env: { ...requestEnv } })
          // Wrapped through srt, once, under an id of the right shape — so the mark below is real.
          expect([what, h.calls.length]).toEqual([what, 1])
          const id = h.calls[0]?.id ?? ''
          expect(id).toMatch(/^.{1,67}\.[0-9a-f]{32}$/)
          return [what, result.env, id] as const
        }),
      )
      for (const [what, env, id] of seen) {
        expect([what, env]).toStrictEqual([
          what,
          platform === 'darwin' ? { ...darwinEnv, TENON_SANDBOX_MARK: id } : requestEnv,
        ])
      }

      // full-access: request.env as it is, the preset on or not.
      const full = harness(platform)
      full.settings.packageManagers = true
      const f = await full.run({ profile: 'full-access', env: { ...requestEnv } })
      expect(f.env).toEqual(requestEnv)
    })
  })

  it('04 验收 9: on linux a wrap records in stubs.json the absent intermediate dir and the absent leaf deny entries under its allowWrite that will become mount points, and afterExit removes the entries', async () => {
    const h = harness('linux')
    const stubs = '/home/u/.config/Tenon/profiles/u1/t1/sandbox/stubs.json'
    const app = '/home/u/code/app'
    h.disk.dir('/home/u/.config/Tenon/profiles/u1/t1/sandbox', { mode: 0o700 })
    h.disk.file(stubs, '{"socat":[{"pid":4242}]}\n')
    await h.run()
    const id = h.calls[0]?.id ?? ''
    // `.claude/` is missing: srt binds an empty directory there (linux-sandbox-utils.js:2159-2181).
    // `.envrc` and the like are missing leaves: an empty read-only file each, which only the next
    // wrap that denies the same path takes back (:2087-2106) — after a SIGKILL, startup does. The
    // home's `.config/autostart` is not under this wrap's allowWrite.
    expect(JSON.parse(h.disk.readFile(stubs) ?? '')).toEqual({
      socat: [{ pid: 4242 }],
      mountPoints: { [id]: ['/home/u/code/app/.claude'] },
      leafMountPoints: { [id]: leavesAt(app) },
    })
    await h.sandbox.afterExit(TOOL_USE)
    expect(JSON.parse(h.disk.readFile(stubs) ?? '')).toEqual({
      socat: [{ pid: 4242 }],
      mountPoints: {},
      leafMountPoints: {},
    })

    // With `.claude/` there the names under it are leaves too, and `.envrc` there is no mount point;
    // macOS has no mount points at all.
    const there = harness('linux')
    there.disk.dir('/home/u/code/app/.claude')
    there.disk.file('/home/u/code/app/.envrc', 'export A=1')
    await there.run()
    const thereRecord = JSON.parse(there.disk.readFile(stubs) ?? '') as {
      mountPoints: Record<string, string[]>
      leafMountPoints: Record<string, string[]>
    }
    const thereId = there.calls[0]?.id ?? ''
    expect(thereRecord.mountPoints).toEqual({})
    expect(Object.keys(thereRecord.leafMountPoints)).toEqual([thereId])
    expect(thereRecord.leafMountPoints[thereId]?.toSorted()).toEqual(
      [
        ...leavesAt(app).filter((path) => path !== '/home/u/code/app/.envrc'),
        '/home/u/code/app/.claude/settings.json',
        '/home/u/code/app/.claude/settings.local.json',
        '/home/u/code/app/.claude/commands',
        '/home/u/code/app/.claude/agents',
      ].toSorted(),
    )
    const darwin = harness('darwin')
    await darwin.run()
    expect(
      darwin.disk.readFile(
        '/Users/u/Library/Application Support/Tenon/profiles/u1/t1/sandbox/stubs.json',
      ),
    ).toBeUndefined()

    // `.claude` a dangling link: srt resolves it before it masks (linux-sandbox-utils.js:50-112,
    // :2042), so the empty directory lands under the link's target, not on the link.
    const dangling = harness('linux')
    dangling.disk.link('/home/u/code/app/.claude', 'claude-real')
    await dangling.run()
    const danglingId = dangling.calls[0]?.id ?? ''
    expect(JSON.parse(dangling.disk.readFile(stubs) ?? '')).toEqual({
      mountPoints: { [danglingId]: ['/home/u/code/app/claude-real'] },
      leafMountPoints: { [danglingId]: leavesAt(app) },
    })

    // A wrap srt refuses leaves no entry behind.
    const refused = harness('linux')
    refused.failures.push(new Error('srt refused'))
    expect(await outcomeOf(refused.run())).toBe('threw Error: srt refused')
    expect(JSON.parse(refused.disk.readFile(stubs) ?? '')).toEqual({
      mountPoints: {},
      leafMountPoints: {},
    })
    // The same with `.claude/` there: the wrap recorded leaves alone, and they go all the same.
    const refusedLeaves = harness('linux')
    refusedLeaves.disk.dir('/home/u/code/app/.claude')
    refusedLeaves.failures.push(new Error('srt refused'))
    expect(await outcomeOf(refusedLeaves.run())).toBe('threw Error: srt refused')
    expect(JSON.parse(refusedLeaves.disk.readFile(stubs) ?? '')).toEqual({
      mountPoints: {},
      leafMountPoints: {},
    })
  })

  it('04 验收 9: on linux a mount point stays in stubs.json while another wrap keeps srt from removing it, and leaves once it is gone from the host', async () => {
    const h = harness('linux')
    const bwrap = srtMountPoints(h)
    const app = '/home/u/code/app'
    const two = '/home/u/code/two'
    h.disk.dir(two)
    h.folders.set(SESSION, [p(app), p(two)])
    await h.run({ commandId: 'toolu_a' })
    bwrap({ dirs: [`${app}/.claude`], files: leavesAt(app) })
    await h.run({ commandId: 'toolu_b', cwd: p(two), workspace: [p(two)] })
    bwrap({ dirs: [`${two}/.claude`], files: leavesAt(two) })
    const [a = '', b = ''] = h.calls.map((call) => call.id)
    const record = () => JSON.parse(h.disk.readFile(STUBS_LINUX) ?? '') as unknown

    // A exits while B runs: srt keeps A's mount points, so the record keeps them too (a SIGKILL now
    // leaves them for startup).
    await h.sandbox.afterExit('toolu_a')
    expect(h.disk.lstat(`${app}/.claude`)).toBeDefined()
    expect(h.disk.lstat(`${app}/.envrc`)).toBeDefined()
    expect(record()).toEqual({
      mountPoints: { [a]: [`${app}/.claude`], [b]: [`${two}/.claude`] },
      leafMountPoints: { [a]: leavesAt(app), [b]: leavesAt(two) },
    })
    // B exits: srt removes all of them, and all leave the record.
    await h.sandbox.afterExit('toolu_b')
    expect(h.disk.lstat(`${app}/.claude`)).toBeUndefined()
    expect(h.disk.lstat(`${app}/.envrc`)).toBeUndefined()
    expect(record()).toEqual({ mountPoints: {}, leafMountPoints: {} })
  })

  it('04 验收 9: on linux a mount point srt leaves behind because a later wrap filled it stays in stubs.json for startup', async () => {
    const h = harness('linux')
    const bwrap = srtMountPoints(h)
    const app = '/home/u/code/app'
    await h.run({ commandId: 'toolu_a' })
    bwrap({ dirs: [`${app}/.claude`], files: leavesAt(app) })
    // B begins while A runs: `.claude/` and A's leaves are there now, so B's denials under `.claude/`
    // are leaves of B's, which srt makes inside A's directory; A's leaves srt re-covers (:2087-2106).
    await h.run({ commandId: 'toolu_b' })
    const [a = '', b = ''] = h.calls.map((call) => call.id)
    expect(JSON.parse(h.disk.readFile(STUBS_LINUX) ?? '')).toEqual({
      mountPoints: { [a]: [`${app}/.claude`] },
      leafMountPoints: {
        [a]: leavesAt(app),
        [b]: [
          `${app}/.claude/settings.json`,
          `${app}/.claude/settings.local.json`,
          `${app}/.claude/commands`,
          `${app}/.claude/agents`,
        ],
      },
    })
    bwrap({
      files: [
        `${app}/.claude/settings.json`,
        `${app}/.claude/settings.local.json`,
        `${app}/.claude/commands`,
        `${app}/.claude/agents`,
      ],
    })
    await h.sandbox.afterExit('toolu_a')
    await h.sandbox.afterExit('toolu_b')
    // srt met `.claude/` before B's files, not empty then, and left it; it is empty now.
    expect(h.disk.lstat(`${app}/.claude`)?.isDirectory()).toBe(true)
    expect(h.disk.lstat(`${app}/.claude/settings.json`)).toBeUndefined()
    expect(JSON.parse(h.disk.readFile(STUBS_LINUX) ?? '')).toEqual({
      mountPoints: { [a]: [`${app}/.claude`] },
      leafMountPoints: {},
    })
  })

  it("04 验收 15 (host): on darwin afterExit SIGKILLs exactly the processes carrying this wrap's mark, and the process group of each, never group 0, launchd's or Tenon's own", async () => {
    const h = harness('darwin')
    await h.run({ commandId: 'toolu_a' })
    await h.run({ commandId: 'toolu_b' })
    const [a, b] = h.calls.map((call) => call.id)
    // Tenon's own row gives its group (500); 4113 is a platform binary the setsid python started in
    // its new group, its environment hidden from `ps -E`: only the group kill reaches it.
    h.processes.table = [
      `  ${String(process.pid)}   500 /Applications/Tenon.app/Contents/MacOS/Tenon`,
      `  4101  4100 /bin/sleep 600 PATH=/usr/bin TENON_SANDBOX_MARK=${a} HOME=/Users/u`,
      `  4102  4102 /usr/bin/python3 -c import os,time; os.setsid(); time.sleep(601) TENON_SANDBOX_MARK=${a}`,
      `  4103  4103 /bin/sleep 602 TENON_SANDBOX_MARK=${b}`,
      `  4104  4104 /bin/sleep 603 TENON_SANDBOX_MARK=${a}0`,
      `  4105  4105 /bin/sleep 604 OTHER=TENON_SANDBOX_MARK=${a}`,
      '  4106  4106 /bin/zsh -l',
      `  4109  4100 /bin/sleep 607 TENON_SANDBOX_MARK=${a}`,
      `  4110   500 /bin/sleep 608 TENON_SANDBOX_MARK=${a}`,
      `  4111     1 /bin/sleep 609 TENON_SANDBOX_MARK=${a}`,
      `  4112     0 /bin/sleep 610 TENON_SANDBOX_MARK=${a}`,
      '  4113  4102 /usr/bin/perl -e sleep 611',
      '',
    ].join('\n')
    h.processes.argv = [
      `  ${String(process.pid)} /Applications/Tenon.app/Contents/MacOS/Tenon`,
      '  4101 /bin/sleep 600',
      '  4102 /usr/bin/python3 -c import os,time; os.setsid(); time.sleep(601)',
      '  4103 /bin/sleep 602',
      '  4104 /bin/sleep 603',
      '  4105 /bin/sleep 604',
      '  4106 /bin/zsh -l',
      '  4109 /bin/sleep 607',
      '  4110 /bin/sleep 608',
      '  4111 /bin/sleep 609',
      '  4112 /bin/sleep 610',
      '  4113 /usr/bin/perl -e sleep 611',
      '',
    ].join('\n')
    await h.sandbox.afterExit('toolu_a')
    expect(h.killed).toEqual([4101, -4100, 4102, -4102, 4109, 4110, 4111, 4112])
    await h.sandbox.afterExit('toolu_b')
    expect(h.killed).toEqual([4101, -4100, 4102, -4102, 4109, 4110, 4111, 4112, 4103, -4103])

    // A provider's tool-call id may hold spaces, and `ps -E` prints the mark unquoted.
    await h.run({ commandId: 'call 7 x' })
    const spaced = h.calls[2]?.id ?? ''
    h.processes.table = [
      `  ${String(process.pid)}   500 /Applications/Tenon.app/Contents/MacOS/Tenon`,
      `  4107  4107 /bin/sleep 605 TENON_SANDBOX_MARK=${spaced} HOME=/Users/u`,
      '  4108  4108 /bin/sleep 606 TENON_SANDBOX_MARK=call',
      '',
    ].join('\n')
    h.processes.argv = [
      `  ${String(process.pid)} /Applications/Tenon.app/Contents/MacOS/Tenon`,
      '  4107 /bin/sleep 605',
      '  4108 /bin/sleep 606',
      '',
    ].join('\n')
    h.killed.length = 0
    await h.sandbox.afterExit('call 7 x')
    expect(h.killed).toEqual([4107, -4107])

    // No row for Tenon: its own group is unknown, so no group is killed, only the marked process.
    await h.run({ commandId: 'toolu_c' })
    const c = h.calls[3]?.id ?? ''
    h.processes.table = [`  4114  4114 /bin/sleep 612 TENON_SANDBOX_MARK=${c}`, ''].join('\n')
    h.processes.argv = ['  4114 /bin/sleep 612', ''].join('\n')
    h.killed.length = 0
    await h.sandbox.afterExit('toolu_c')
    expect(h.killed).toEqual([4114])

    // Linux leaves its processes to bwrap's --die-with-parent and the process group (P6).
    const linux = harness('linux')
    await linux.run()
    await linux.sandbox.afterExit(TOOL_USE)
    expect(linux.processes.list).not.toHaveBeenCalled()
  })

  it("04 验收 15 (host): on darwin a mark counts only in a process's environment: one whose command line names it (`ps` without -E shows it), or that the second table lacks, is never killed, nor its group; with either table unreadable nothing is", async () => {
    const h = harness('darwin')
    await h.run({ commandId: 'toolu_a' })
    const a = h.calls[0]?.id ?? ''
    h.processes.table = [
      `  ${String(process.pid)}   500 /Applications/Tenon.app/Contents/MacOS/Tenon`,
      // Its environment holds the mark: it and its group go.
      `  4201  4201 /bin/sleep 600 TENON_SANDBOX_MARK=${a}`,
      // The mark in its command line only, its environment unread (a platform binary).
      `  4202  4202 /usr/bin/grep TENON_SANDBOX_MARK=${a} /var/log/x`,
      // The mark in its command line and in its environment: which is which cannot be told.
      `  4203  4203 /bin/sh -c echo TENON_SANDBOX_MARK=${a} TENON_SANDBOX_MARK=${a}`,
      // Not in the second table: gone, or started after it was read.
      `  4204  4204 /bin/sleep 601 TENON_SANDBOX_MARK=${a}`,
      '',
    ].join('\n')
    h.processes.argv = [
      `  ${String(process.pid)} /Applications/Tenon.app/Contents/MacOS/Tenon`,
      '  4201 /bin/sleep 600',
      `  4202 /usr/bin/grep TENON_SANDBOX_MARK=${a} /var/log/x`,
      `  4203 /bin/sh -c echo TENON_SANDBOX_MARK=${a}`,
      '',
    ].join('\n')
    await h.sandbox.afterExit('toolu_a')
    expect(h.killed).toEqual([4201, -4201])

    await h.run({ commandId: 'toolu_b' })
    const b = h.calls[1]?.id ?? ''
    h.processes.table = `  4205  4205 /bin/sleep 602 TENON_SANDBOX_MARK=${b}\n`
    h.processes.listArgv.mockRejectedValueOnce(new Error('ps: killed'))
    h.killed.length = 0
    await h.sandbox.afterExit('toolu_b')
    expect(h.killed).toEqual([])
    expect(h.logs).toContain('sandbox: the process table could not be read: ps: killed')
  })

  it('04 不变量 2: a command runs unwrapped only when it asked for full-access; DesktopSandbox never passes a restricted profile through', async () => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const wrapped = [
        await h.run({ profile: 'workspace-write' }),
        await h.run({ profile: 'read-only' }),
      ]
      expect(wrapped.map((result) => result.argv)).toEqual(
        wrapped.map(() => [
          '/usr/bin/sandbox-exec',
          '-p',
          '(srt profile)',
          '/bin/zsh',
          '-c',
          `'/bin/zsh' '-c' 'eval "$1"' '/bin/zsh' 'echo it'\\''s'`,
        ]),
      )
      // srt gets the request's cwd, not the workspace's first root (spec §wrap 第 3 步).
      h.disk.dir(`${h.at.ws}/src`)
      await h.run({ cwd: p(`${h.at.ws}/src`) })
      const src = platform === 'darwin' ? '/Users/u/code/app/src' : '/home/u/code/app/src'
      expect(h.calls.map((call) => [call.binShell, call.cwd])).toEqual([
        ['/bin/zsh', layout(platform).ws],
        ['/bin/zsh', layout(platform).ws],
        ['/bin/zsh', src],
      ])
      const full = await h.run({ profile: 'full-access' })
      expect(full.argv).toEqual(['/bin/zsh', '-c', 'eval "$1"', '/bin/zsh', "echo it's"])
      expect(h.srt.wrapWithSandboxArgv).toHaveBeenCalledTimes(3)

      // Unavailable: refused, never run as asked.
      const down = harness(platform, { startup: { state: 'unavailable' } })
      expect(
        await Promise.all([
          outcomeOf(down.run({ commandId: 'toolu_1', profile: 'workspace-write' })),
          outcomeOf(down.run({ commandId: 'toolu_2', profile: 'read-only' })),
        ]),
      ).toEqual(['refused', 'refused'])
    })
  })

  it("04 验收 5 (host): srt gets this wrap's filesystem and nothing else; a degraded no-seccomp startup still wraps, its denyRead carrying the socket paths; a config srt's schema refuses never reaches srt", async () => {
    const sockets = [
      { path: '/run/user/1000', literal: true },
      { path: '/var/run/docker.sock', literal: true },
      { path: '/run/docker.sock', literal: true },
      { path: '/tmp/.X11-unix', literal: true },
    ]
    const hooks = { path: '/home/u/code/app/.git/hooks', literal: true }

    // 读法 42 at the host: the posture startup settled on decides the socket paths.
    const degraded = harness('linux', { startup: { state: 'degraded', noSeccomp: true } })
    expect(await outcomeOf(degraded.run())).toBe('wrapped')
    const fs = tables(degraded)
    expect(fs?.denyRead).toEqual(expect.arrayContaining(sockets))
    expect(fs?.allowWrite).toEqual([{ path: '/home/u/code/app', literal: true }])
    expect(fs?.allowRead).toEqual([
      {
        path: '/home/u/.config/Tenon/profiles/u1/t1/tool-output/6f1c2a4e-3b5d-4c7e-9f80-1a2b3c4d5e6f',
        literal: true,
      },
    ])
    // Linux: no `.git` under the root, no `.git/hooks` mount point (it would break `git init`).
    expect(fs?.denyWrite).not.toContainEqual(hooks)

    const active = harness('linux')
    active.disk.dir('/home/u/code/app/.git')
    await active.run()
    const activeFs = tables(active)
    const denied = new Set(
      (activeFs?.denyRead ?? []).map((entry) => (typeof entry === 'string' ? entry : entry.path)),
    )
    expect(sockets.filter((entry) => denied.has(entry.path))).toEqual([])
    expect(activeFs?.denyWrite).toContainEqual(hooks)

    const darwin = harness('darwin', { startup: { state: 'degraded', noSeccomp: true } })
    expect(await outcomeOf(darwin.run())).toBe('wrapped')

    // 04 不变量 4: each wrap's config is checked against the listed keys and srt's schema.
    const refused = await Promise.all(
      [
        (h: Harness) => ({
          ...h.session,
          network: { ...h.session.network, allowedDomains: ['*.com'] },
        }),
        (h: Harness) => ({ ...h.session, allowPty: true }),
      ].map(async (session) => {
        const h = harness('linux', { startup: 'none' })
        h.sandbox.start({
          initialized: Promise.resolve(),
          outcome: Promise.resolve({ state: 'active', session: session(h), noSeccomp: false }),
        })
        const error = await h.run().then(
          () => undefined,
          (thrown: unknown) => thrown,
        )
        return [error instanceof SandboxConfigError, h.srt.wrapWithSandboxArgv.mock.calls.length]
      }),
    )
    expect(refused).toEqual([
      [true, 0],
      [true, 0],
    ])
  })

  it('04 不变量 7: each successful wrapWithSandboxArgv is cleaned up exactly once', async () => {
    const h = harness('linux')
    await h.run({ commandId: 'toolu_ok' })
    h.failures.push(new Error('srt refused'))
    expect(await outcomeOf(h.run({ commandId: 'toolu_failed' }))).toBe('threw Error: srt refused')
    await h.sandbox.afterExit('toolu_ok')
    await h.sandbox.afterExit('toolu_ok')
    await h.sandbox.afterExit('toolu_failed')
    expect(h.srt.wrapWithSandboxArgv).toHaveBeenCalledTimes(2)
    expect(h.srt.cleanupAfterCommand).toHaveBeenCalledTimes(1)
  })

  it('04 不变量 8: the ids srt receives are pairwise distinct and at most 100 characters', async () => {
    const h = harness('darwin')
    const ids = ['', 'a', TOOL_USE, 'x'.repeat(66), 'y'.repeat(67), 'z'.repeat(68), 'w'.repeat(500)]
    await inTurn([...ids, ...ids], async (commandId) => {
      await h.run({ commandId })
    })
    const sent = h.calls.map((call) => call.id)
    expect(sent).toHaveLength(14)
    expect(new Set(sent).size).toBe(14)
    expect(sent.filter((id) => id.length > 100)).toEqual([])
    expect(Math.max(...sent.map((id) => id.length))).toBe(100)
  })

  it('04 验收 3 (host): dispose resets once, waits at most 2 s, logs a throw and never resets a sandbox that was not initialized', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = harness('darwin')
    await flush()
    h.srt.reset.mockImplementation(() => new Promise<void>(() => {}))
    let done = false
    void h.sandbox.dispose().then(() => (done = true))
    await vi.advanceTimersByTimeAsync(1_999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    await h.sandbox.dispose()
    expect(h.srt.reset).toHaveBeenCalledTimes(1)

    const throwing = harness('linux')
    await flush()
    throwing.srt.reset.mockRejectedValue(new Error('socat would not stop'))
    await throwing.sandbox.dispose()
    expect(throwing.logs).toContain('sandbox: reset failed: socat would not stop')

    const uninitialized = harness('darwin', {
      startup: { state: 'unavailable' },
      initialized: false,
    })
    const unstarted = harness('darwin', { startup: 'none' })
    await flush()
    await Promise.all([uninitialized.sandbox.dispose(), unstarted.sandbox.dispose()])
    expect(uninitialized.srt.reset).not.toHaveBeenCalled()
    expect(unstarted.srt.reset).not.toHaveBeenCalled()
  })

  it('04 验收 3 (host): after SIGTERM or SIGINT the posture is unavailable, a restricted wrap throws and dispose does not reset again', async () => {
    const h = harness('linux')
    await flush()
    expect(h.signals).toHaveLength(1)
    expect(h.sandbox.posture()).toEqual({ state: 'active', profile: 'workspace-write' })
    expect(h.sandbox.reasons()).toEqual([])
    h.signals[0]?.()
    expect(h.sandbox.posture()).toEqual({ state: 'unavailable', profile: 'workspace-write' })
    // §退出: unavailable / init-failed.
    expect(h.sandbox.reasons()).toEqual([{ code: 'init-failed', detail: 'reset by a signal' }])
    expect(await outcomeOf(h.run())).toBe('refused')
    expect(h.srt.wrapWithSandboxArgv).not.toHaveBeenCalled()

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    h.srt.reset.mockImplementation(() => new Promise<void>(() => {}))
    let done = false
    void h.sandbox.dispose().then(() => (done = true))
    await flush()
    expect(done).toBe(true)
    expect(h.srt.reset).not.toHaveBeenCalled()

    // initialize did not return: DesktopSandbox adds no listener of its own (§退出).
    const never = harness('darwin', { startup: { state: 'unavailable' }, initialized: false })
    await flush()
    expect(never.signals).toEqual([])
  })

  it('04 验收 3 (host): once initialize has returned, before the self-test settles startup, dispose resets and a signal makes the sandbox unavailable', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    // The dependency check and the self-test are still running (up to 10 s).
    const quitting = harness('linux', { startup: 'none' })
    quitting.sandbox.start({ initialized: Promise.resolve(), outcome: new Promise(() => {}) })
    await flush()
    expect(quitting.sandbox.posture().state).toBe('pending')
    quitting.srt.reset.mockImplementation(() => new Promise<void>(() => {}))
    let done = false
    void quitting.sandbox.dispose().then(() => (done = true))
    await vi.advanceTimersByTimeAsync(1_999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
    expect(quitting.srt.reset).toHaveBeenCalledTimes(1)

    const h = harness('linux', { startup: 'none' })
    const outcome = Promise.withResolvers<SandboxStartup>()
    h.sandbox.start({ initialized: Promise.resolve(), outcome: outcome.promise })
    await flush()
    expect(h.signals).toHaveLength(1)
    h.signals[0]?.()
    // The self-test still passes: srt's own listener has reset it all the same.
    outcome.resolve({ state: 'active', session: h.session, noSeccomp: false })
    await flush()
    expect(h.sandbox.posture()).toEqual({ state: 'unavailable', profile: 'workspace-write' })
    expect(await outcomeOf(h.run())).toBe('refused')
    expect(h.srt.wrapWithSandboxArgv).not.toHaveBeenCalled()
  })

  it('04 验收 3 (host): dispose while initialize still runs waits for it, within the same 2 s, and then resets once; an initialize that threw is not waited out', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    // initialize returns 1 s into dispose: reset once, right then.
    const h = harness('linux', { startup: 'none' })
    const initialized = Promise.withResolvers<void>()
    h.sandbox.start({ initialized: initialized.promise, outcome: pending() })
    let done = false
    void h.sandbox.dispose().then(() => (done = true))
    await vi.advanceTimersByTimeAsync(1_000)
    expect([done, h.srt.reset.mock.calls.length]).toEqual([false, 0])
    initialized.resolve()
    await flush()
    expect([done, h.srt.reset.mock.calls.length]).toEqual([true, 1])
    await h.sandbox.dispose()
    expect(h.srt.reset).toHaveBeenCalledTimes(1)

    // initialize threw: startup settles unavailable and dispose is done, without a reset.
    const threw = harness('linux', { startup: 'none' })
    const outcome = Promise.withResolvers<SandboxStartup>()
    threw.sandbox.start({ initialized: pending(), outcome: outcome.promise })
    let threwDone = false
    void threw.sandbox.dispose().then(() => (threwDone = true))
    await vi.advanceTimersByTimeAsync(500)
    expect(threwDone).toBe(false)
    outcome.resolve({ state: 'unavailable', session: null, noSeccomp: false })
    await flush()
    expect(threwDone).toBe(true)
    expect(threw.srt.reset).not.toHaveBeenCalled()

    // initialize returns at 1.5 s and reset hangs: 2 s in all, the wait and the reset together.
    const late = harness('linux', { startup: 'none' })
    const lateInitialized = Promise.withResolvers<void>()
    late.sandbox.start({ initialized: lateInitialized.promise, outcome: pending() })
    late.srt.reset.mockImplementation(pending)
    let lateDone = false
    void late.sandbox.dispose().then(() => (lateDone = true))
    await vi.advanceTimersByTimeAsync(1_500)
    lateInitialized.resolve()
    await vi.advanceTimersByTimeAsync(499)
    expect([lateDone, late.srt.reset.mock.calls.length]).toEqual([false, 1])
    await vi.advanceTimersByTimeAsync(1)
    expect(lateDone).toBe(true)

    // initialize never returns: done at 2 s, no reset.
    const stuck = harness('linux', { startup: 'none' })
    stuck.sandbox.start({ initialized: pending(), outcome: pending() })
    let stuckDone = false
    void stuck.sandbox.dispose().then(() => (stuckDone = true))
    await vi.advanceTimersByTimeAsync(1_999)
    expect(stuckDone).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect([stuckDone, stuck.srt.reset.mock.calls.length]).toEqual([true, 0])
  })
})

/** A pointer root plus a directory root containing both module and worktree metadata. */
function gitLayout(h: Harness, target = `${h.at.ws}/git-meta`) {
  h.disk.dir(target)
  h.disk.file(`${h.at.ws}/.git`, `gitdir: ${target}\n`)
  h.disk.file(`${target}/config`, '[core]\n')
  h.disk.dir(`${target}/hooks`)
  const common = `${h.at.ws}/common-meta`
  h.disk.dir(common)
  h.disk.file(`${target}/commondir`, '../common-meta\n')
  h.disk.file(`${common}/config`, '[core]\n')
  h.disk.dir(`${common}/hooks`)
  const second = `${h.at.home}/code/second`
  h.disk.dir(`${second}/.git`)
  h.disk.file(`${second}/.git/config`, '[core]\n')
  for (const name of ['modules/team/fixture', 'worktrees/linked']) {
    h.disk.dir(`${second}/.git/${name}/hooks`)
    h.disk.file(`${second}/.git/${name}/config`, '[core]\n')
    h.disk.file(`${second}/.git/${name}/config.worktree`, '[core]\n')
  }
  h.folders.set(SESSION, [p(h.at.ws), p(second)])
  return { target, common, second }
}

function gitDenyPaths(h: Harness): string[] {
  return (tables(h)?.denyWrite ?? []).map((entry) =>
    typeof entry === 'string' ? entry : entry.path,
  )
}

it.each(['', '/dev/null'])(
  'auto-tier-hardening 验收 12: disabled hooksPath %s does not deny ordinary locations',
  async (value) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      h.disk.dir(`${h.at.ws}/.git`)
      h.disk.file(`${h.at.ws}/.git/config`, `[core]\n hooksPath = ${value}\n`)
      h.disk.file(`${h.at.ws}/disabled-hooks`, 'ordinary file')
      h.disk.dir('/dev')
      h.disk.nodes.set('/dev/null', { kind: 'other', uid: SELF[platform], mode: 0o666 })
      await h.run()
      expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/`)
      expect(gitDenyPaths(h)).not.toContain(h.at.ws)
      expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/disabled-hooks`)
      expect(gitDenyPaths(h)).not.toContain('/dev/null')
      expect(h.logs).toEqual([])
    })
  },
)

it.each(['file', 'fifo', 'socket', 'missing'] as const)(
  'auto-tier-hardening 验收 12: replaceable hooksPath %s retains 5d2275a protection',
  async (kind) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const target = `${h.at.ws}/hooks-entry`
      h.disk.dir(`${h.at.ws}/.git`)
      h.disk.file(`${h.at.ws}/.git/config`, '[core]\n hooksPath = hooks-entry\n')
      if (kind === 'file') h.disk.file(target, 'ordinary file')
      else if (kind !== 'missing')
        h.disk.nodes.set(target, {
          kind: 'other',
          uid: SELF[platform],
          mode: kind === 'fifo' ? 0o010600 : 0o140600,
        })
      await h.run()
      expect(gitDenyPaths(h)).toContain(target)
      expect(gitDenyPaths(h)).not.toContain(h.at.ws)
      expect(h.logs).toEqual([])
    })
  },
)

it.each(['darwin', 'linux'] as const)(
  'auto-tier-hardening 验收 12: %s ignores device includes without fallback',
  async (platform) => {
    const h = harness(platform)
    h.disk.dir(`${h.at.ws}/.git`)
    h.disk.file(
      `${h.at.ws}/.git/config`,
      '[include]\n path = /dev/null\n[core]\n hooksPath = my-hooks\n',
    )
    h.disk.dir('/dev')
    h.disk.nodes.set('/dev/null', { kind: 'other', uid: SELF[platform], mode: 0o666 })
    await h.run()
    expect(gitDenyPaths(h)).not.toContain('/dev/null')
    expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/.git`)
    expect(gitDenyPaths(h)).toContain(`${h.at.ws}/my-hooks`)
    expect(h.logs).toEqual([])
  },
)

it.each(['dir', 'file', 'other'] as const)(
  'auto-tier-hardening 验收 12: dev shm %s hooks and ordinary include keep protection',
  async (kind) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const root = '/dev/shm/workspace'
      const hooks = `${root}/my-hooks`
      h.disk.dir(`${root}/.git`)
      h.disk.file(
        `${root}/.git/config`,
        '[core]\n hooksPath = my-hooks\n[include]\n path = ../shared.gitconfig\n',
      )
      h.disk.file(`${root}/shared.gitconfig`, '[core]\n hooksPath = included-hooks\n')
      if (kind === 'dir') h.disk.dir(hooks)
      else if (kind === 'file') h.disk.file(hooks, 'ordinary file')
      else h.disk.nodes.set(hooks, { kind: 'other', uid: SELF[platform], mode: 0o600 })
      h.folders.set(SESSION, [p(root)])
      await h.run({ cwd: p(root), workspace: [p(root)] })
      expect(gitDenyPaths(h)).toEqual(
        expect.arrayContaining([hooks, `${root}/shared.gitconfig`, `${root}/included-hooks`]),
      )
      expect(h.logs).toEqual([])
    })
  },
)

it.each(['darwin', 'linux'] as const)(
  'auto-tier-hardening 验收 15: %s continues after an unresolved hooksPath entry',
  async (platform) => {
    const h = harness(platform)
    const root = h.at.ws
    h.disk.dir(`${root}/.git`)
    h.disk.link(`${root}/cycle`, 'cycle')
    h.disk.file(
      `${root}/.git/config`,
      '[core]\n hooksPath = cycle/x\n' +
        ' hooksPath = valid-hooks\n[include]\n path = ../shared.gitconfig\n',
    )
    h.disk.file(`${root}/shared.gitconfig`, '[core]\n hooksPath = included-hooks\n')
    await h.run()
    expect(gitDenyPaths(h)).toEqual(
      expect.arrayContaining([
        `${root}/.git`,
        `${root}/shared.gitconfig`,
        `${root}/valid-hooks`,
        `${root}/included-hooks`,
      ]),
    )
    expect(h.logs.join('\n')).toContain('cycle/x')
    expect(h.logs.join('\n')).toContain('git discovery incomplete')
  },
)

it.each(['darwin', 'linux'] as const)(
  'auto-tier-hardening 验收 12: %s denies existing include spellings and targets',
  async (platform) => {
    const h = harness(platform)
    const root = h.at.ws
    h.disk.dir(`${root}/.git`)
    h.disk.file(
      `${root}/.git/config`,
      '[include]\n path = ../shared.gitconfig\n' +
        ' path = ../storage/shared-link.gitconfig\n' +
        '[includeIf "gitdir:unmatched"]\n path = ../alias/../linked.gitconfig\n' +
        ' path = ../missing.gitconfig\n',
    )
    h.disk.file(`${root}/shared.gitconfig`, '[include]\n path = nested.gitconfig\n')
    h.disk.file(`${root}/nested.gitconfig`, '[core]\n hooksPath = my-hooks\n')
    h.disk.dir(`${root}/storage/deep`)
    h.disk.file(`${root}/storage/real.gitconfig`, '[core]\n')
    h.disk.link(`${root}/alias`, `${root}/storage/deep`)
    h.disk.link(`${root}/storage/linked.gitconfig`, `${root}/storage/real.gitconfig`)
    h.disk.link(`${root}/storage/shared-link.gitconfig`, `${root}/shared.gitconfig`)
    await h.run()
    expect(gitDenyPaths(h)).toEqual(
      expect.arrayContaining([
        `${root}/shared.gitconfig`,
        `${root}/storage/shared-link.gitconfig`,
        `${root}/nested.gitconfig`,
        `${root}/storage/linked.gitconfig`,
        `${root}/storage/real.gitconfig`,
      ]),
    )
    expect(gitDenyPaths(h)).not.toContain(`${root}/missing.gitconfig`)
    expect(gitDenyPaths(h).some((path) => path.split('/').includes('..'))).toBe(false)
    expect(h.logs).toEqual([])
    h.disk.link(`${root}/storage/linked.gitconfig`, `${root}/shared.gitconfig`)
    h.disk.link(`${root}/storage/shared-link.gitconfig`, `${root}/nested.gitconfig`)
    await h.sandbox.afterExit(TOOL_USE)
    const violations = await h.sandbox.violations(TOOL_USE)
    expect(
      violations.some((v) => v.target === `${root}/storage/shared-link.gitconfig` && v.protected),
    ).toBe(platform === 'linux')
    expect(
      violations.some((v) => v.target === `${root}/storage/linked.gitconfig` && v.protected),
    ).toBe(platform === 'linux')
  },
)

it('auto-tier-hardening 验收 15: an existing unreadable include target remains denied', async () => {
  const h = harness('linux')
  h.disk.dir(`${h.at.ws}/.git`)
  h.disk.file(`${h.at.ws}/.git/config`, '[include]\n path = ../shared.gitconfig\n')
  const included = `${h.at.ws}/shared.gitconfig`
  h.disk.file(included, '[core]\n')
  const read = h.disk.readText.bind(h.disk)
  vi.spyOn(h.disk, 'readText').mockImplementation(async (path, max) => {
    if (posix.normalize(path) === included) throw errno('EACCES', path)
    return read(path, max)
  })
  await h.run()
  expect(gitDenyPaths(h)).toContain(included)
  expect(gitDenyPaths(h)).toContain(`${h.at.ws}/.git`)
  expect(h.logs.join('\n')).toContain('EACCES')
})

it('auto-tier-hardening 验收 12 复现：钩子拒写', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    h.disk.dir(`${h.at.ws}/.git`)
    h.disk.file(`${h.at.ws}/.git/config`, '[core]\n hooksPath = my-hooks\n')
    await h.run()
    const names = [
      '.husky',
      '.lefthook',
      '.lefthook-local',
      '.pre-commit-config.yaml',
      'lefthook.yml',
      '.lefthook.yml',
      'lefthook.yaml',
      '.lefthook.yaml',
      'lefthook.toml',
      'lefthook.json',
      'lefthook-local.yml',
      '.lefthook-local.yml',
      'lefthook-local.yaml',
      '.lefthook-local.yaml',
      'lefthook-local.toml',
      'lefthook-local.json',
    ]
    expect(gitDenyPaths(h)).toEqual(
      expect.arrayContaining([...names.map((name) => `${h.at.ws}/${name}`), `${h.at.ws}/my-hooks`]),
    )
    for (const name of names)
      expect(gitDenyPaths(h).includes(`${h.at.ws}/**/${name}`)).toBe(platform === 'darwin')
  })
})

it('auto-tier-hardening 验收 9、12: XDG includes protect exact directories without git metadata', async () => {
  await onBoth(async (platform) => {
    const xdg = '/config/git-user'
    const h = harness(platform, { xdgConfigHome: xdg })
    h.disk.dir(`${xdg}/git`)
    h.disk.file(`${xdg}/git/config`, '[includeIf "gitdir:unmatched"]\n path = extra\n')
    h.disk.file(`${xdg}/git/extra`, '[core]\n hooksPath = ~/global-hooks\n')
    h.disk.file(`${h.at.home}/.gitconfig`, '[core]\n hooksPath = .husky/_\n')
    await h.run()
    expect(gitDenyPaths(h)).toEqual(
      expect.arrayContaining([
        `${h.at.home}/global-hooks`,
        `${h.at.ws}/.husky`,
        `${h.at.ws}/.husky/_`,
      ]),
    )
    expect(h.logs).toEqual([])
    h.disk.file(`${xdg}/git/extra`, '[core]\n hooksPath = new-hooks\n')
    h.calls.length = 0
    await h.run({ commandId: 'toolu_refresh' })
    expect(gitDenyPaths(h)).not.toContain(`${h.at.home}/global-hooks`)
    expect(gitDenyPaths(h)).toContain(`${h.at.ws}/new-hooks`)
  })
})

it('auto-tier-hardening 验收 9: pointer and common configs resolve hooks at the session root', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const { target, common } = gitLayout(h)
    h.disk.file(`${target}/config`, '[core]\n hooksPath = target-hooks\n')
    h.disk.file(`${common}/config`, '[core]\n hooksPath = common-hooks\n')
    h.disk.dir(`${target}/modules/sub`)
    h.disk.file(`${target}/modules/sub/config`, '[core]\n hooksPath = module-hooks\n')
    await h.run()
    expect(gitDenyPaths(h)).toEqual(
      expect.arrayContaining([
        `${h.at.ws}/target-hooks`,
        `${h.at.ws}/common-hooks`,
        `${target}/modules/sub/config`,
      ]),
    )
    // A module's config is enumerated for redirect protection, not attributed to this root.
    expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/module-hooks`)
    expect(h.logs).toEqual([])
  })
})

it('auto-tier-hardening 验收 9、15: config file budget fails closed with a path and reason', async () => {
  const h = harness('linux')
  const git = `${h.at.ws}/.git`
  h.disk.dir(git)
  h.disk.file(
    `${git}/config`,
    '[include]\n' + Array.from({ length: 4097 }, (_, i) => ` path = missing-${i}\n`).join(''),
  )
  await h.run()
  expect(gitDenyPaths(h)).toContain(git)
  expect(h.logs.join('\n')).toContain(`${git}/missing-`)
  expect(h.logs.join('\n')).toContain('git config include budget/depth exceeded')
})

it('auto-tier-hardening 验收 1: linked module directories deny targets and Linux detects swaps', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const git = `${h.at.ws}/.git`
    const module = `${git}/modules/sub`
    const target = `${h.at.ws}/module-meta`
    h.disk.dir(`${git}/modules`)
    h.disk.dir(`${target}/hooks`)
    h.disk.file(`${target}/config`, '[core]\n')
    h.disk.link(module, target)
    await h.run()
    expect(gitDenyPaths(h)).toEqual(expect.arrayContaining([`${target}/hooks`, `${target}/config`]))
    expect(gitDenyPaths(h).includes(module)).toBe(platform === 'darwin')
    h.disk.link(module, git)
    await h.sandbox.afterExit(TOOL_USE)
    expect(
      (await h.sandbox.violations(TOOL_USE)).some((v) => v.target === module && v.protected),
    ).toBe(platform === 'linux')
  })
})

it('auto-tier-hardening 验收 1: parent traversal ending in a link preserves its final entry', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const meta = `${h.at.ws}/meta`
    const leaf = `${h.at.ws}/storage/meta`
    h.disk.dir(`${h.at.ws}/storage/deep`)
    h.disk.dir(`${meta}/hooks`)
    h.disk.file(`${meta}/config`, '[core]\n')
    h.disk.link(`${h.at.ws}/alias`, `${h.at.ws}/storage/deep`)
    h.disk.link(leaf, meta)
    h.disk.file(`${h.at.ws}/.git`, 'gitdir: alias/../meta\n')
    await h.run()
    expect(gitDenyPaths(h)).toContain(`${meta}/config`)
    expect(gitDenyPaths(h).includes(leaf)).toBe(platform === 'darwin')
    expect(gitDenyPaths(h).some((path) => path.split('/').includes('..'))).toBe(false)
  })
})

it('auto-tier-hardening 验收 15: unresolved parent traversal reports its path and reason', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    h.disk.link(`${h.at.ws}/cycle`, 'cycle')
    h.disk.file(`${h.at.ws}/.git`, 'gitdir: cycle/../meta\n')
    await h.run()
    expect(gitDenyPaths(h)).toContain(`${h.at.ws}/.git`)
    expect(gitDenyPaths(h).some((path) => path.split('/').includes('..'))).toBe(false)
    expect(h.logs.join('\n')).toContain('cycle/../meta')
    expect(h.logs.join('\n')).toContain('cannot be resolved')
  })
})

it('auto-tier-hardening 验收 15: directory git alias fallback protects the real directory', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const meta = `${h.at.ws}/meta`
    h.disk.dir(meta)
    h.disk.file(`${meta}/config`, '[core]\n')
    h.disk.link(`${h.at.ws}/.git`, meta)
    const read = h.disk.readText.bind(h.disk)
    vi.spyOn(h.disk, 'readText').mockImplementation(async (path, max) => {
      if (path === `${meta}/config`) throw errno('EACCES', path)
      return read(path, max)
    })
    await h.run()
    expect(gitDenyPaths(h)).toEqual(expect.arrayContaining([`${h.at.ws}/.git`, meta]))
    expect(h.logs.join('\n')).toContain(meta)
    expect(h.logs.join('\n')).toContain('EACCES')
  })
})

it.each([
  ['pointer', 'git pointer cannot be parsed'],
  ['target', 'git target is not a directory'],
  ['commondir', 'invalid commondir'],
  ['hooksPath', 'git config/hooksPath cannot be parsed'],
])(
  'auto-tier-hardening 验收 15: %s internal diagnostics name the path and reason',
  async (kind, reason) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const git = `${h.at.ws}/.git`
      let broken = git
      if (kind === 'pointer') h.disk.file(git, 'invalid pointer')
      else if (kind === 'target') {
        h.disk.file(git, 'gitdir: not-a-directory\n')
        broken = `${h.at.ws}/not-a-directory`
        h.disk.file(broken, '')
      } else {
        h.disk.dir(git)
        broken = `${git}/${kind === 'commondir' ? 'commondir' : 'config'}`
        h.disk.file(broken, kind === 'commondir' ? '\n' : '[core]\n hooksPath = "unclosed\n')
      }
      await h.run()
      expect(h.logs.join('\n')).toContain(JSON.stringify(broken))
      expect(h.logs.join('\n')).toContain(reason)
    })
  },
)

it('auto-tier-hardening 验收 1 复现：已有转向文件', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const { target, common, second } = gitLayout(h)
    await h.run({ workspace: [p(h.at.ws), p(second)] })
    expect(gitDenyPaths(h)).toEqual(
      expect.arrayContaining([
        `${h.at.ws}/.git`,
        `${target}/config`,
        `${target}/hooks`,
        `${target}/commondir`,
        `${common}/config`,
        `${common}/hooks`,
        `${second}/.git/modules/team/fixture/config`,
        `${second}/.git/modules/team/fixture/hooks`,
        `${second}/.git/modules/team/fixture/config.worktree`,
        `${second}/.git/worktrees/linked/config`,
        `${second}/.git/worktrees/linked/hooks`,
        `${second}/.git/worktrees/linked/config.worktree`,
      ]),
    )
    expect(gitDenyPaths(h)).not.toContain(`${second}/.git`)
    expect(gitDenyPaths(h)).not.toContain(`${second}/.git/modules`)
    expect(h.logs).toEqual([])
  })
})

it('auto-tier-hardening 验收 2 复现：macOS 新建转向文件', async () => {
  const h = harness('darwin')
  h.disk.dir(`${h.at.ws}/.git`)
  h.disk.file(`${h.at.ws}/.git/config`, '[core]\n')
  await h.run()
  expect(gitDenyPaths(h)).toEqual(
    expect.arrayContaining([
      `${h.at.ws}/.git/commondir`,
      `${h.at.ws}/.git/config.worktree`,
      `${h.at.ws}/*/**/.git`,
    ]),
  )
  expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/.git`)
  expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/**/.git`)
})

it.each(['second-root', 'srt-default'] as const)(
  'auto-tier-hardening 验收 1: pointer target in %s has config and hooks denied',
  async (place) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const second = `${h.at.home}/code/second`
      const target = place === 'second-root' ? `${second}/git-meta` : '/tmp/claude/hard-a/git-meta'
      h.disk.dir(h.at.tmp, { mode: 0o700 })
      h.disk.dir(target)
      h.disk.file(`${h.at.ws}/.git`, `gitdir: ${target}\n`)
      h.disk.file(`${target}/config`, '[core]\n')
      h.disk.dir(`${target}/hooks`)
      h.folders.set(SESSION, [p(h.at.ws), p(second)])
      await h.run({ workspace: [p(h.at.ws), ...(place === 'second-root' ? [p(second)] : [])] })
      expect(gitDenyPaths(h)).toEqual(
        expect.arrayContaining([`${target}/config`, `${target}/hooks`]),
      )
      expect(h.logs).toEqual([])
    })
  },
)

it.each(['config', 'config.worktree', 'modules'] as const)(
  'auto-tier-hardening 验收 15: unreadable %s denies the entire directory git root',
  async (failure) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const git = `${h.at.ws}/.git`
      h.disk.dir(`${git}/modules`)
      h.disk.file(`${git}/config`, '[core]\n')
      const broken = `${git}/${failure}`
      if (failure === 'modules') {
        const readdir = h.disk.readdir.bind(h.disk)
        vi.spyOn(h.disk, 'readdir').mockImplementation(async (path) => {
          if (path === broken) throw errno('EACCES', path)
          return readdir(path)
        })
      } else {
        const readText = h.disk.readText.bind(h.disk)
        vi.spyOn(h.disk, 'readText').mockImplementation(async (path, max) => {
          if (path === broken) throw errno('EACCES', path)
          return readText(path, max)
        })
      }
      await h.run()
      expect(gitDenyPaths(h)).toContain(git)
      expect(h.logs.join('\n')).toContain('git discovery incomplete')
      expect(h.logs.join('\n')).toContain(h.at.ws)
      expect(h.logs.join('\n')).toContain(`${JSON.stringify(broken)} failed: EACCES`)
    })
  },
)

it.each(['config', 'pointer'] as const)(
  'auto-tier-hardening 验收 15: pointer %s failure denies only resolved metadata',
  async (failure) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const { target, common } = gitLayout(h)
      const readText = h.disk.readText.bind(h.disk)
      const broken = failure === 'config' ? `${common}/config` : `${h.at.ws}/.git`
      vi.spyOn(h.disk, 'readText').mockImplementation(async (path, maxBytes) => {
        if (path === broken) throw errno('EACCES', path)
        return readText(path, maxBytes)
      })
      await h.run()
      expect(gitDenyPaths(h)).toContain(`${h.at.ws}/.git`)
      expect(gitDenyPaths(h).includes(target)).toBe(failure === 'config')
      expect(gitDenyPaths(h).includes(common)).toBe(failure === 'config')
      expect(h.logs.join('\n')).toContain('git discovery incomplete')
    })
  },
)

it('auto-tier-hardening 验收 15: dangling git links leave diagnostics without fallback', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    h.disk.link(`${h.at.ws}/.git`, `${h.at.ws}/missing-git`)
    await h.run()
    const write = gitDenyPaths(h)
    // macOS also protects the link itself while resolving the pre-existing ROOT_GIT rules.
    expect(write.includes(`${h.at.ws}/.git`)).toBe(platform === 'darwin')
    expect(write).not.toContain(`${h.at.ws}/missing-git`)
    expect(h.logs.join('\n')).toContain('git discovery incomplete')
  })
})

it('auto-tier-hardening 验收 3: Linux ignores dangling leaves and discovers anew each wrap', async () => {
  const h = harness('linux')
  const git = `${h.at.ws}/.git`
  h.disk.dir(git)
  h.disk.file(`${git}/config`, '[core]\n')
  h.disk.link(`${git}/config.worktree`, `${h.at.ws}/absent-config`)
  await h.run()
  expect(gitDenyPaths(h)).not.toContain(`${git}/commondir`)
  expect(gitDenyPaths(h)).not.toContain(`${git}/config.worktree`)
  h.disk.file(`${h.at.ws}/absent-config`, '[core]\n')
  h.calls.length = 0
  await h.run({ commandId: 'toolu_next' })
  expect(gitDenyPaths(h)).toContain(`${git}/config.worktree`)
  expect(gitDenyPaths(h)).toContain(`${h.at.ws}/absent-config`)
})

it.each(['oversize config', 'malformed pointer'] as const)(
  'auto-tier-hardening 验收 15: %s reports incomplete discovery and falls back',
  async (failure) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const git = `${h.at.ws}/.git`
      h.disk.dir(`${git}/modules`)
      if (failure === 'oversize config') h.disk.file(`${git}/config`, 'x'.repeat(1024 * 1024 + 1))
      else {
        h.disk.remove(git)
        h.disk.file(git, 'not a gitdir pointer\n')
      }
      await h.run()
      expect(gitDenyPaths(h)).toContain(git)
      expect(h.logs.join('\n')).toContain('git discovery incomplete')
    })
  },
)

it('auto-tier-hardening 验收 1: pointer paths resolve links before parent components', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const actual = `${h.at.ws}/storage/git-meta`
    const lexical = `${h.at.ws}/git-meta`
    h.disk.dir(`${h.at.ws}/storage/deep`)
    h.disk.link(`${h.at.ws}/alias`, `${h.at.ws}/storage/deep`)
    h.disk.dir(actual)
    h.disk.dir(lexical)
    h.disk.file(`${actual}/config`, '[core]\n')
    h.disk.dir(`${actual}/hooks`)
    h.disk.file(`${h.at.ws}/.git`, 'gitdir: alias/../git-meta\n')
    // Node's non-native realpathSync folds `..` first. Discovery must use the existing
    // component walk before calling this port, even though the fake disk itself is POSIX-like.
    const realpath = h.disk.realpath.bind(h.disk)
    vi.spyOn(h.disk, 'realpath').mockImplementation((path) => realpath(posix.normalize(path)))
    await h.run()
    expect(gitDenyPaths(h)).toEqual(expect.arrayContaining([`${actual}/config`, `${actual}/hooks`]))
    expect(gitDenyPaths(h)).not.toContain(`${lexical}/config`)
    expect(h.logs).toEqual([])
  })
})

it('auto-tier-hardening 验收 1 复现：转向路径链接', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const meta = `${h.at.ws}/storage/git-meta`
    const alias = `${h.at.ws}/alias`
    h.disk.dir(`${h.at.ws}/storage/deep`)
    h.disk.dir(`${meta}/hooks`)
    h.disk.file(`${meta}/config`, '[core]\n')
    h.disk.link(alias, `${h.at.ws}/storage/deep`)
    h.disk.file(`${h.at.ws}/.git`, 'gitdir: alias/../git-meta\n')
    await h.run()
    expect(gitDenyPaths(h)).toContain(`${meta}/config`)
    expect(gitDenyPaths(h).includes(alias)).toBe(platform === 'darwin')
    expect(gitDenyPaths(h).some((path) => path.split('/').includes('..'))).toBe(false)
    h.disk.link(alias, `${h.at.ws}/storage`)
    await h.sandbox.afterExit(TOOL_USE)
    const violations = await h.sandbox.violations(TOOL_USE)
    expect(violations.some((entry) => entry.target === alias && entry.protected)).toBe(
      platform === 'linux',
    )
  })
})

it('auto-tier-hardening 验收 15 复现：回退保留链接', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const meta = `${h.at.ws}/metadata`
    const common = `${h.at.ws}/common`
    const link = `${h.at.ws}/common-link`
    h.disk.dir(meta)
    h.disk.dir(`${common}/deep`)
    h.disk.file(`${common}/config`, '[core]\n')
    h.disk.file(`${meta}/commondir`, '../common-link/..\n')
    h.disk.link(link, `${common}/deep`)
    h.disk.file(`${h.at.ws}/.git`, 'gitdir: metadata\n')
    const read = h.disk.readText.bind(h.disk)
    vi.spyOn(h.disk, 'readText').mockImplementation(async (path, max) => {
      if (path.endsWith('/config')) throw errno('EACCES', path)
      return read(path, max)
    })
    await h.run()
    expect(gitDenyPaths(h)).toEqual(expect.arrayContaining([`${h.at.ws}/.git`, meta, common]))
    expect(gitDenyPaths(h).includes(link)).toBe(platform === 'darwin')
    expect(gitDenyPaths(h).some((path) => path.split('/').includes('..'))).toBe(false)
    h.disk.link(link, meta)
    await h.sandbox.afterExit(TOOL_USE)
    const violations = await h.sandbox.violations(TOOL_USE)
    expect(violations.some((entry) => entry.target === link && entry.protected)).toBe(
      platform === 'linux',
    )
  })
})

it('auto-tier-hardening 验收 1 复现：指针只去换行', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const target = `${h.at.ws}/meta \t`
    h.disk.dir(`${target}/hooks`)
    h.disk.file(`${target}/config`, '[core]\n')
    h.disk.file(`${h.at.ws}/.git`, 'gitdir: meta \t\r\n\r\n')
    await h.run()
    expect(gitDenyPaths(h)).toContain(`${target}/config`)
    expect(h.logs).toEqual([])
  })
})

it('auto-tier-hardening 验收 1 复现：公共路径保留空白', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    h.disk.dir(`${h.at.ws}/.git`)
    const target = `${h.at.ws}/common \t`
    h.disk.dir(`${target}/hooks`)
    h.disk.file(`${target}/config`, '[core]\n')
    h.disk.file(`${h.at.ws}/.git/commondir`, '../common \t\r\n\r\n')
    await h.run()
    expect(gitDenyPaths(h)).toContain(`${target}/config`)
    expect(h.logs).toEqual([])
  })
})

it('auto-tier-hardening 验收 15: entry budget fails closed on a wide metadata container', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const git = `${h.at.ws}/.git`
    h.disk.dir(`${git}/modules`)
    h.disk.file(`${git}/config`, '[core]\n')
    for (let i = 0; i < 4097; i++) h.disk.dir(`${git}/modules/module-${i}`)
    await h.run()
    expect(gitDenyPaths(h)).toContain(git)
    expect(h.logs.join('\n')).toContain('git discovery incomplete')
  })
})

it('auto-tier-hardening 验收 15: depth budget fails closed on 40 non-git containers', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const git = `${h.at.ws}/.git`
    h.disk.dir(`${git}/modules/${Array.from({ length: 40 }, () => 'container').join('/')}`)
    h.disk.file(`${git}/config`, '[core]\n')
    await h.run()
    expect(gitDenyPaths(h)).toContain(git)
    expect(h.logs.join('\n')).toContain('git discovery incomplete')
  })
})

it('auto-tier-hardening 验收 15: a FIFO git entry is rejected without reading it', async () => {
  await onBoth(async (platform) => {
    const h = harness(platform)
    const git = `${h.at.ws}/.git`
    h.disk.nodes.set(git, { kind: 'other', uid: SELF[platform], mode: 0o600 })
    const read = vi.spyOn(h.disk, 'readText')
    await h.run()
    expect(read).not.toHaveBeenCalledWith(git, expect.anything())
    expect(gitDenyPaths(h)).toContain(git)
    expect(h.logs.join('\n')).toContain('git discovery incomplete')
  })
})

it('auto-tier-hardening 验收 4: Linux leaves new redirect files and nested git writable', async () => {
  const h = harness('linux')
  h.disk.dir(`${h.at.ws}/.git`)
  h.disk.file(`${h.at.ws}/.git/config`, '[core]\n')
  await h.run()
  expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/.git/commondir`)
  expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/.git/config.worktree`)
  expect(gitDenyPaths(h)).not.toContain(`${h.at.ws}/*/**/.git`)
  expect(h.logs).toEqual([])
})

it.each(['lstat', 'realpath', 'readdir', 'readText'] as const)(
  'auto-tier-hardening 验收 15: %s diagnostics name the failed path and errno',
  async (port) => {
    await onBoth(async (platform) => {
      const h = harness(platform)
      const git = `${h.at.ws}/.git`
      h.disk.dir(`${git}/modules`)
      h.disk.file(`${git}/config`, '[core]\n')
      const broken = port === 'readdir' ? `${git}/modules` : `${git}/config`
      if (port === 'readText') {
        const original = h.disk.readText.bind(h.disk)
        vi.spyOn(h.disk, port).mockImplementation(async (path, max) => {
          if (path === broken) throw errno('EIO', path)
          return original(path, max)
        })
      } else if (port === 'readdir') {
        const original = h.disk.readdir.bind(h.disk)
        vi.spyOn(h.disk, port).mockImplementation(async (path) => {
          if (path === broken) throw errno('EIO', path)
          return original(path)
        })
      } else if (port === 'lstat') {
        const original = h.disk.lstat.bind(h.disk)
        vi.spyOn(h.disk, port).mockImplementation((path) => {
          if (path === broken) throw errno('EIO', path)
          return original(path)
        })
      } else {
        const original = h.disk.realpath.bind(h.disk)
        vi.spyOn(h.disk, port).mockImplementation((path) => {
          if (path === broken) throw errno('EIO', path)
          return original(path)
        })
      }
      await h.run()
      expect(h.logs.join('\n')).toContain(`${port} ${JSON.stringify(broken)} failed: EIO`)
      expect(gitDenyPaths(h)).toContain(git)
    })
  },
)
