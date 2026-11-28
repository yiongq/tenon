/**
 * What the sandbox's self-test leaves in the logs (docs/features/error-logs/spec.md 验收 17: a
 * normal start has no warn or error line; spec 04 §启动 step 5). The self-test writes a path it must
 * not and the sandbox stops it: that is the self-test passing, and srt reports the stop as a
 * violation keyed by the command id the self-test gave it. The real startup and the real
 * `DesktopSandbox` run over fake srt ports (the wiring of `allowlist.test.ts`), so the id the
 * self-test hands srt is the one the host sandbox meets in the violation store.
 *
 * The three log destinations are the ones main wires: `log` is the warn level of the `host` source,
 * `info` its information level, `unattributedLog` the `sandbox-unattributed` source at warn.
 *
 * What counts as the self-test's own stop is narrow (spec §对 04 的增补, D28): the violation's key
 * is the self-test id exactly, its line holds the random path the self-test wrote, and it comes
 * within 30 seconds of the self-test starting. A violation that misses one of the three is logged
 * like any other. On macOS the monitor reports the real path of the write, so a target under `/var`
 * comes back as `/private/var/…`: that is still the path the self-test wrote. The clock is `Date` itself, held still by fake timers (only `Date` is faked), and
 * an event carries its own time, as srt's events do.
 */
import type { SandboxViolationEvent } from '@anthropic-ai/sandbox-runtime'
import { absolutePath, createMemoryHost } from '@tenon-app/kernel'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as sandboxPorts from '../../src/main/host/sandbox.js'
import type { SrtViolationStore } from '../../src/main/host/sandbox.js'
import * as posturePorts from '../../src/main/host/sandbox-posture.js'
import { createDesktopSandboxRuntime } from '../../src/main/host/sandbox-runtime.js'
import { snapshotEnv } from '../../src/main/host/shell-env.js'
import { wiringFixture } from './wiring-support.js'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

/** The moment the self-test starts: `Date` stands here for as long as a case runs. */
const T0 = Date.parse('2026-11-29T00:00:00.000Z')

/** What srt's log monitor says about the stopped write (macOS wording) for the path the self-test wrote. */
const selfTestLine = (target: string): string => `sh(4242) deny(1) file-write-create ${target}`

/** The line a violation gets in the unattributed log when its key is `id`. */
const unattributed = (id: string, line: string): string =>
  `sandbox: a violation for no open command (key "${id}"): ${line}`

/** srt's violation store, cut down: events kept, a running total, listeners told everything. */
function violationStore(): SrtViolationStore & {
  /**
   * An event as srt records one: the command id, when there is one, travels base64 encoded; `at` is
   * the moment srt stamps it with (now, by default).
   */
  add(line: string, id?: string, at?: Date): void
} {
  const events: SandboxViolationEvent[] = []
  const listeners = new Set<(events: SandboxViolationEvent[]) => void>()
  return {
    add(line, id, at) {
      events.push({
        line,
        ...(id === undefined ? {} : { encodedCommand: Buffer.from(id).toString('base64') }),
        timestamp: at ?? new Date(),
      })
      for (const listener of listeners) listener([...events])
    },
    getTotalCount: () => events.length,
    subscribe(listener) {
      listeners.add(listener)
      listener([...events])
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

interface Started {
  /** What the startup said about the sandbox. */
  readonly state: string
  readonly reasons: readonly string[]
  readonly store: ReturnType<typeof violationStore>
  /** The command ids the self-test handed srt. */
  readonly ids: readonly string[]
  /** The path the self-test wrote, read from the script it handed srt. */
  readonly target: string
  readonly lines: {
    readonly warn: readonly string[]
    readonly info: readonly string[]
    readonly unattributed: readonly string[]
  }
}

/**
 * The desktop's real startup. `blocked and reported`: the sandbox stops the self-test's write and
 * srt reports it under the self-test's id. `blocked`: stopped, and nothing reported (no events yet,
 * or a platform that reports none). `not blocked`: the write gets through.
 */
async function startDesktop(
  selfTest: 'blocked and reported' | 'blocked' | 'not blocked',
  /** The folder `os.tmpdir()` answers with, where the self-test picks its path; default: the machine's own. */
  tmpdir?: string,
): Promise<Started> {
  // Only `Date` is faked, so that the clock is the test's and everything else runs as it does.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
  if (tmpdir !== undefined) vi.stubEnv('TMPDIR', tmpdir)
  const h = wiringFixture()
  const host = createMemoryHost()
  const store = violationStore()
  const ids: string[] = []
  const targets: string[] = []
  const lines = {
    warn: [] as string[],
    info: [] as string[],
    unattributed: [] as string[],
  }
  const fs = {
    ...h.fs,
    lstat: () => ({
      isDirectory: () => true,
      isSymbolicLink: () => false,
      uid: process.getuid?.() ?? 0,
      mode: 0o700,
    }),
    stat: () => ({
      isDirectory: () => true,
      isSymbolicLink: () => false,
      uid: process.getuid?.() ?? 0,
      mode: 0o700,
    }),
  }
  const startupSrt = {
    initialize: vi.fn<posturePorts.SrtStartup['initialize']>(async () => {}),
    checkDependenciesAsync: async () => ({ errors: [], warnings: [] }),
    wrapWithSandboxArgv: vi.fn<posturePorts.SrtStartup['wrapWithSandboxArgv']>(
      async (command, _shell, _config, _abort, _cwd, options) => {
        ids.push(options.commandId)
        // The script writes `echo x > '<target>'`: the path is the one the self-test chose.
        targets.push(/echo x > '([^']+)'/u.exec(command)?.[1] ?? '')
        return { argv: ['/bin/sh', '-c', 'true'], env: {} }
      },
    ),
    cleanupAfterCommand: () => {},
    getWslVersion: () => undefined,
  }
  vi.spyOn(sandboxPorts, 'desktopSandboxFs').mockReturnValue(fs)
  vi.spyOn(sandboxPorts, 'desktopProcessTable').mockReturnValue(h.options.processes)
  vi.spyOn(posturePorts, 'desktopSrtSandbox').mockReturnValue({
    ...h.srt,
    getSandboxViolationStore: () => store,
  })
  vi.spyOn(posturePorts, 'desktopSrtStartup').mockReturnValue(startupSrt)
  vi.spyOn(posturePorts, 'desktopPostureFs').mockReturnValue({
    ...fs,
    lstat: (path) =>
      // The self-test's target is on the disk only when the sandbox did not stop the write.
      path.includes('tenon-sandbox-self-test-') && selfTest !== 'not blocked'
        ? undefined
        : { ...fs.lstat(), isFile: () => false, size: 0, nlink: 1 },
    stat: (path) => ({
      ...fs.stat(),
      isDirectory: () => !path.endsWith('.jar') && !path.endsWith('/apply-seccomp'),
    }),
    readdir: () => [],
    isExecutable: () => true,
    removeEmptyDir: () => {},
    removeFile: () => {},
    removeTree: () => {},
  })
  vi.spyOn(posturePorts, 'desktopPostureProcesses').mockReturnValue({
    list: async () => [],
    kill: () => {},
  })
  vi.spyOn(posturePorts, 'desktopPostureRunner').mockReturnValue(async () => {
    if (selfTest === 'blocked and reported')
      store.add(selfTestLine(targets.at(-1) ?? ''), ids.at(-1))
    return { code: 0, signal: null, stderr: '', timedOut: false }
  })
  vi.spyOn(process, 'chdir').mockImplementation(() => {})

  const runtime = await createDesktopSandboxRuntime({
    host,
    userDataDir: absolutePath('/data'),
    isPackaged: false,
    startupEnv: snapshotEnv({}),
    log: (line) => lines.warn.push(line),
    info: (line) => lines.info.push(line),
    unattributedLog: (line) => lines.unattributed.push(line),
  })
  runtime.bindSessionFolders(async () => [absolutePath('/work/project')])
  const outcome = await runtime.start().outcome
  return {
    state: outcome.state,
    reasons: outcome.reasons.map((reason) => reason.code),
    store,
    ids,
    target: targets.at(-1) ?? '',
    lines,
  }
}

describe('error-logs 验收 17: the sandbox self-test in the logs', () => {
  it('error-logs 验收 17: 复现 a self-test that the sandbox stops as meant leaves no line, at warn or at error, in the unattributed log or the shared one', async () => {
    const started = await startDesktop('blocked and reported')
    expect(started.state).toBe('active')
    // The stop did reach the store: the self-test gave srt one id, and the event was keyed by it.
    expect(started.ids).toHaveLength(1)
    expect(started.lines).toEqual({
      warn: [],
      info: ['sandbox: active'],
      unattributed: [],
    })
    // macOS's log monitor delivers late: the same stop arriving after startup has settled is the same.
    started.store.add(selfTestLine(started.target), started.ids[0])
    expect(started.lines).toEqual({
      warn: [],
      info: ['sandbox: active'],
      unattributed: [],
    })
  })

  it('error-logs 验收 17: a self-test that the sandbox does not stop is still reported: unavailable, self-test-failed, one warn line, and no violation to log', async () => {
    const started = await startDesktop('not blocked')
    expect({ state: started.state, reasons: started.reasons }).toEqual({
      state: 'unavailable',
      reasons: ['self-test-failed'],
    })
    expect(started.lines).toEqual({
      warn: ['sandbox: unavailable (self-test-failed)'],
      info: [],
      unattributed: [],
    })
  })

  it('error-logs 验收 17: every other violation that fits no open command still goes to the unattributed log at warn: a look-alike of the self-test id, no id, an id of no open command, and the self-test id in another case', async () => {
    const started = await startDesktop('blocked')
    const [selfTestId = ''] = started.ids
    expect(selfTestId).toMatch(/^tenon-sandbox-self-test\.[0-9a-f]{32}$/)
    const lookAlike = `tenon-sandbox-self-test.${'0'.repeat(32)}`
    const upper = selfTestId.toUpperCase()
    started.store.add(
      'deny network-outbound a.example.com:443 (host is not on the allow list)',
      lookAlike,
    )
    started.store.add('deny network-outbound b.example.com:443 (host is not on the allow list)')
    started.store.add(
      'deny network-outbound c.example.com:443 (host is not on the allow list)',
      'toolu_01Hx7ZbQe2fXkq3VJt9Lw4Rn',
    )
    started.store.add(
      'deny network-outbound d.example.com:443 (host is not on the allow list)',
      upper,
    )
    expect(started.lines.unattributed).toEqual([
      `sandbox: a violation for no open command (key "${lookAlike}"): deny network-outbound a.example.com:443 (host is not on the allow list)`,
      'sandbox: a violation for no open command (key none): deny network-outbound b.example.com:443 (host is not on the allow list)',
      'sandbox: a violation for no open command (key "toolu_01Hx7ZbQe2fXkq3VJt9Lw4Rn"): deny network-outbound c.example.com:443 (host is not on the allow list)',
      `sandbox: a violation for no open command (key "${upper}"): deny network-outbound d.example.com:443 (host is not on the allow list)`,
    ])
    expect(started.lines.warn).toEqual([])
  })

  it('error-logs 验收 17: the stop counts as the self-test’s only when key, path and time all fit: any path position, 29.999 and 30 seconds in, are not logged', async () => {
    const started = await startDesktop('blocked')
    const [id = ''] = started.ids
    const target = started.target
    expect(target).toMatch(/\/tenon-sandbox-self-test-[0-9a-f]{16}$/)
    const lines = [
      `${target} file-write-create`,
      `sh(4242) deny(1) file-write-create ${target} (flags 0x601)`,
      `sh(4242) deny(1) file-write-create ${target}`,
    ]
    for (const line of lines) {
      for (const after of [0, 1, 29_999, 30_000]) {
        started.store.add(line, id, new Date(T0 + after))
      }
    }
    expect(started.lines).toEqual({ warn: [], info: ['sandbox: active'], unattributed: [] })
  })

  it('error-logs 验收 17: a stop that comes after the 30 seconds or before the self-test began is logged like any other', async () => {
    const started = await startDesktop('blocked')
    const [id = ''] = started.ids
    const line = selfTestLine(started.target)
    for (const at of [T0 + 30_001, T0 + 31_000, T0 + 3_600_000, T0 - 1, T0 - 60_000]) {
      started.store.add(line, id, new Date(at))
    }
    expect(started.lines.unattributed).toEqual([
      unattributed(id, line),
      unattributed(id, line),
      unattributed(id, line),
      unattributed(id, line),
      unattributed(id, line),
    ])
    expect(started.lines.warn).toEqual([])
  })

  it('error-logs 验收 17: the right id on a line that does not hold the path the self-test wrote is logged, however close the path is', async () => {
    const started = await startDesktop('blocked')
    const [id = ''] = started.ids
    const target = started.target
    // The same folder and name but for the last digit; the folder alone; the file name alone; no path.
    const lastDigit = target.endsWith('0') ? '1' : '0'
    const lines = [
      selfTestLine(`${target.slice(0, -1)}${lastDigit}`),
      selfTestLine(target.slice(0, target.lastIndexOf('/'))),
      selfTestLine(target.slice(target.lastIndexOf('/') + 1)),
      'deny network-outbound c.example.com:443 (host is not on the allow list)',
    ]
    for (const line of lines) started.store.add(line, id, new Date(T0 + 1_000))
    expect(started.lines.unattributed).toEqual(lines.map((line) => unattributed(id, line)))
    expect(started.lines.warn).toEqual([])
  })

  it('error-logs 验收 17: the right path and time under a key that is not the self-test id are logged', async () => {
    const started = await startDesktop('blocked')
    const [id = ''] = started.ids
    const line = selfTestLine(started.target)
    const off = `${id.slice(0, -1)}${id.endsWith('0') ? '1' : '0'}`
    started.store.add(line, off, new Date(T0 + 1_000))
    started.store.add(line, undefined, new Date(T0 + 1_000))
    expect(started.lines.unattributed).toEqual([
      unattributed(off, line),
      `sandbox: a violation for no open command (key none): ${line}`,
    ])
    expect(started.lines.warn).toEqual([])
  })

  it('error-logs 验收 17: macOS spells the path with /private in front of the one the self-test wrote and it is still the self-test’s own stop', async () => {
    // What macOS says of a stopped write under its per-user temp folder: `/var` is a link to
    // `/private/var`, and the log monitor reports the real path (<private-notebook> probes/results/step6).
    const started = await startDesktop('blocked', '/var/folders/zz/self_test_probe/T')
    const [id = ''] = started.ids
    expect(started.target).toMatch(
      /^\/var\/folders\/zz\/self_test_probe\/T\/tenon-sandbox-self-test-[0-9a-f]{16}$/u,
    )
    started.store.add(selfTestLine(`/private${started.target}`), id, new Date(T0 + 1_000))
    expect(started.lines).toEqual({ warn: [], info: ['sandbox: active'], unattributed: [] })
  })

  it('error-logs 验收 17: a key that only begins with the self-test id is a different key and is logged', async () => {
    const started = await startDesktop('blocked')
    const [id = ''] = started.ids
    const line = selfTestLine(started.target)
    for (const key of [`${id}x`, `${id}/extra`, `${id}0`]) {
      started.store.add(line, key, new Date(T0 + 1_000))
    }
    expect(started.lines.unattributed).toEqual([
      unattributed(`${id}x`, line),
      unattributed(`${id}/extra`, line),
      unattributed(`${id}0`, line),
    ])
    expect(started.lines.warn).toEqual([])
  })

  it('error-logs 验收 17: the same file name in another folder is not the path the self-test wrote and is logged', async () => {
    const started = await startDesktop('blocked')
    const [id = ''] = started.ids
    const name = started.target.slice(started.target.lastIndexOf('/') + 1)
    expect(name).toMatch(/^tenon-sandbox-self-test-[0-9a-f]{16}$/u)
    const lines = [
      selfTestLine(`/elsewhere/${name}`),
      selfTestLine(`/Users/u/.ssh/${name}`),
      selfTestLine(`/${name}`),
    ]
    for (const line of lines) started.store.add(line, id, new Date(T0 + 1_000))
    expect(started.lines.unattributed).toEqual(lines.map((line) => unattributed(id, line)))
    expect(started.lines.warn).toEqual([])
  })

  it('error-logs 验收 17: one stop that fits all three is not logged while the stops beside it that miss one are', async () => {
    const started = await startDesktop('blocked')
    const [id = ''] = started.ids
    const fits = selfTestLine(started.target)
    const strayLine = 'sh(4242) deny(1) file-write-create /Users/u/.ssh/authorized_keys'
    started.store.add(strayLine, id, new Date(T0 + 500))
    started.store.add(fits, id, new Date(T0 + 500))
    started.store.add(fits, id, new Date(T0 + 40_000))
    expect(started.lines.unattributed).toEqual([
      unattributed(id, strayLine),
      unattributed(id, fits),
    ])
  })
})
