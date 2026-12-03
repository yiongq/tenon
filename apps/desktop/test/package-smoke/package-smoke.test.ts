/**
 * The smoke of a built package (docs/features/packaging/spec.md §安装包怎么打「冒烟」, 验收 2–7, 11, 12 and
 * 规矩 3 and 7): the package a build job made, unpacked or installed the way a user would, started the
 * way a user would, and judged by what it wrote into its own log and by what is on disk.
 *
 * It runs only where `PACKAGE_SMOKE_DIR` names a folder (the absolute path of a folder the build job
 * made; in it, the one `.zip` or `.deb` that was just built). Without it the whole group is skipped,
 * which is what every ordinary run of the tests does. The group starts the application ONCE per
 * platform; every case below reads what that one start left (`run`).
 *
 * Who wrote what. The cases and what they assert are the test author's and are written out in full
 * here, before anything else was. The "support code" at the end of the file (unpacking, installing,
 * starting, finding the processes, cleaning up, collecting diagnostics) was written afterwards by the
 * implementer, to the types the author left; the assertions did not move. Reading the log from an
 * offset, and the environment the app is started with, live in `test/support/package-smoke.ts`, which
 * a unit test (`test/packaging/smoke-support.test.ts`) reaches without a package. Every expected
 * value is a literal: the file names, the fuse bytes, the log lines, the paths.
 *
 * Not used here, on purpose (规矩 3): Playwright, any `TENON_` variable for the app, `--no-sandbox`.
 * The log path comes from `logsDirIn` of `e2e/helpers/logs-dir.ts`, not from `e2e/helpers/app-log.ts`,
 * which would pull Playwright in.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { logsDirIn } from '../../e2e/helpers/logs-dir.js'
import { parseSummary, rowOf } from '../support/licenses.js'
import {
  UNPARSEABLE_EVENT,
  readLogEntries,
  withoutTestRunnerEnv,
} from '../support/package-smoke.js'
import type { LogEntry, LogRecord } from '../support/package-smoke.js'

// ---------------------------------------------------------------------------------------------
// What the cases expect (literals)

const SMOKE_DIR = process.env['PACKAGE_SMOKE_DIR']
const MAC = process.platform === 'darwin'
const LINUX = process.platform === 'linux'
const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
const VERSION = (
  JSON.parse(readFileSync(join(REPO_ROOT, 'apps/desktop/package.json'), 'utf8')) as {
    version: string
  }
).version

/** Each phase of the run waits at most this long, from the moment its trigger is done (spec §冒烟). */
const PHASE_MS = 60_000
/** Unpacking or installing, the first phase and the second, with room. */
const SETUP_MS = 600_000
const CASE_MS = 120_000

/** The architecture of the package of this platform: the zip is arm64, the deb is x64. */
const ARCH = MAC ? 'arm64' : 'x64'
/** The name each build job's package has (`<name>_<version>_<arch>.<ext>`; the deb's `arch` is amd64). */
const PACKAGE_NAME = MAC ? `tenon_${VERSION}_arm64.zip` : `tenon_${VERSION}_amd64.deb`

/** The one warn the SIGTERM may leave: the host source's note that the sandbox was reset by the signal. */
const SIGNAL_RESET_LINE = 'sandbox: reset by a signal; restricted commands are refused from now on'

/** The twelve packages the deb depends on: electron-builder 26.18.0's nine, and the sandbox's three. */
const DEB_DEPENDS = [
  'libgtk-3-0',
  'libnotify4',
  'libnss3',
  'libxss1',
  'libxtst6',
  'xdg-utils',
  'libatspi2.0-0',
  'libuuid1',
  'libsecret-1-0',
  'bubblewrap',
  'socat',
  'ripgrep',
]

/**
 * Electron 44's fuse wire, as @electron/fuses 1.8.0 writes it into the Electron binary: this sentinel
 * (once), then a version byte (1), a length byte (9), then one state byte per fuse in this order:
 * `0` is off, `1` is on. Read off a stock Electron 44.4.1 (`101100011`), and off the packages in P8.
 */
const FUSE_SENTINEL = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'
const FUSE_WIRE_VERSION = 1
/** The fuses in wire order, with what the packages must have: three off, the rest Electron's default. */
const EXPECTED_FUSES = [
  ['RunAsNode', 'off'],
  ['EnableCookieEncryption', 'off'],
  ['EnableNodeOptionsEnvironmentVariable', 'off'],
  ['EnableNodeCliInspectArguments', 'off'],
  ['EnableEmbeddedAsarIntegrityValidation', 'off'],
  ['OnlyLoadAppFromAsar', 'off'],
  ['LoadBrowserProcessSpecificV8Snapshot', 'off'],
  ['GrantFileProtocolExtraPrivileges', 'on'],
  ['WasmTrapHandlers', 'on'],
] as const
const EXPECTED_FUSE_BYTES = '000000011'

/** Where the installed app keeps its data (`~` as the log writes it), and where a development build does. */
const USER_DATA_LOGGED = MAC ? '~/Library/Application Support/Tenon' : '~/.config/Tenon'
const USER_DATA = MAC
  ? join(homedir(), 'Library', 'Application Support', 'Tenon')
  : join(homedir(), '.config', 'Tenon')
const DEV_DATA = MAC
  ? join(homedir(), 'Library', 'Application Support', '@tenon-app', 'desktop')
  : join(homedir(), '.config', '@tenon-app', 'desktop')

/** Native modules the package must carry, outside the asar: one file of each, for this platform. */
const NATIVE_MODULES = [
  {
    name: 'better-sqlite3',
    file: new RegExp(
      `/node_modules/better-sqlite3/prebuilds/${MAC ? 'darwin-arm64' : 'linux-x64'}\\.node$`,
    ),
  },
  {
    name: '@napi-rs/keyring',
    file: new RegExp(
      `/node_modules/@napi-rs/keyring-${MAC ? 'darwin-arm64' : 'linux-x64-gnu'}/keyring\\.${MAC ? 'darwin-arm64' : 'linux-x64-gnu'}\\.node$`,
    ),
  },
]

/**
 * The third-party summary (docs/features/third-party-licenses/spec.md 验收 1–4): its first line, the
 * version of the Electron the package was built with, and the folder of this platform that holds the
 * two Electron license files (the resources folder on macOS, `/opt/Tenon` on Linux).
 */
const SUMMARY_FIRST_LINE = `Third-party software in Tenon ${VERSION} for ${MAC ? 'macOS arm64' : 'Linux x64'}`
const ELECTRON_VERSION = (
  JSON.parse(readFileSync(join(REPO_ROOT, 'apps/desktop/package.json'), 'utf8')) as {
    devDependencies: { electron: string }
  }
).devDependencies.electron
/** `<名>/package.json` directly under any `node_modules/` of the asar (not one deeper inside a package). */
const PACKAGE_JSON_OF_A_PACKAGE =
  /(?:^|\/)node_modules\/(?:@[^/]+\/[^/]+|[^@/][^/]*)\/package\.json$/u

/** The ids of a license expression, without what `(declared: …)` repeats and without AND, OR, WITH. */
const licenseIds = (license: string): string[] =>
  license
    .replace(/ \(declared: .*\)$/u, '')
    .split(/[\s()]+/u)
    .filter((word) => word !== '' && !['AND', 'OR', 'WITH'].includes(word))

// ---------------------------------------------------------------------------------------------
// What a run leaves behind

/** A process of the app, as `ps` shows it. */
interface AppProcess {
  readonly pid: number
  readonly command: string
}
/** The desktop entry the deb installs: the file, and its `Exec` as words, field codes taken off. */
interface DesktopEntry {
  readonly file: string
  readonly exec: readonly string[]
}
/** Linux: whether the three sandbox tools are there, as packages and as commands. */
interface Tools {
  readonly packages: Readonly<Record<'bubblewrap' | 'socat' | 'ripgrep', boolean>>
  readonly commands: Readonly<Record<'bwrap' | 'socat' | 'rg', boolean>>
}

/** Everything the one start of the app leaves for the cases to read. */
interface Run {
  /** True once the app was started, observed and has quit. */
  done: boolean
  packagePath: string
  /** `Tenon.app` (macOS) or `/opt/Tenon` (Linux). */
  appRoot: string
  /** The resources folder: `<appRoot>/Contents/Resources` or `<appRoot>/resources`. */
  resources: string
  /** The Electron binary the fuses are read from. */
  electronBinary: string
  logFile: string
  userDataExistedBefore: boolean
  devHashBefore: string
  desktopEntry: DesktopEntry | null
  toolsBefore: Tools | null
  toolsAfter: Tools | null
  sysctlBefore: string | null
  sysctlAfterLaunch: string | null
  sysctlAfterQuit: string | null
  /** The size of the log before this start (0 when there was none): "this start" is what follows. */
  launchOffset: number
  /** The size of the log just before the SIGTERM. */
  termOffset: number
  /** The pid of this start's `app.start` line. */
  pid: number
  /** Every line of this start's pid, as read after the quit. */
  entries: LogEntry[]
  /** Every process whose command line holds the app's path, read while the app ran. */
  processes: AppProcess[]
  /** The main process's own environment, read while the app ran. */
  environment: Record<string, string>
  /** Linux: `/proc/<pid>/status` of each renderer process, read while the app ran. */
  rendererStatuses: { pid: number; status: string }[]
  markerGone: boolean
  pidGone: boolean
  /** Whether any case failed (diagnostics are collected only then). */
  failed: boolean
}

const run: Run = {
  done: false,
  packagePath: '',
  appRoot: '',
  resources: '',
  electronBinary: '',
  logFile: '',
  userDataExistedBefore: false,
  devHashBefore: '',
  desktopEntry: null,
  toolsBefore: null,
  toolsAfter: null,
  sysctlBefore: null,
  sysctlAfterLaunch: null,
  sysctlAfterQuit: null,
  launchOffset: 0,
  termOffset: 0,
  pid: 0,
  entries: [],
  processes: [],
  environment: {},
  rendererStatuses: [],
  markerGone: false,
  pidGone: false,
  failed: false,
}

// ---------------------------------------------------------------------------------------------
// Helpers that are part of the assertions (complete)

/** Runs a command to its end and keeps what it said; never throws for a non-zero exit. */
function sh(
  command: string,
  args: readonly string[],
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(command, [...args], {
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 64 * 1024 * 1024,
  })
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

/** Polls `probe` every half second until it answers something other than null; fails with `what` after `ms`. */
async function waitFor<T>(
  what: string,
  ms: number,
  probe: () => Promise<T | null> | T | null,
): Promise<T> {
  const deadline = Date.now() + ms
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop
    const found = await probe()
    if (found !== null) return found
    if (Date.now() >= deadline) throw new Error(`timed out after ${ms} ms waiting for ${what}`)
    // oxlint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}

/** The one package file in the folder, of the platform's kind: nothing else in it is a `.zip` or a `.deb`. */
function onePackageIn(dir: string): string {
  const packages = readdirSync(dir).filter((name) => /\.(zip|deb)$/u.test(name))
  if (packages.length !== 1) {
    throw new Error(
      `${dir} should hold exactly one .zip or .deb, found: ${packages.join(', ') || 'none'}`,
    )
  }
  return join(dir, packages[0] as string)
}

/** Every file below `dir`, as paths. */
function filesBelow(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesBelow(join(dir, entry.name)) : [join(dir, entry.name)],
  )
}

/** A hash of what is in a folder: every path below it, and the bytes of every file. */
function hashDirectory(dir: string): string {
  const hash = createHash('sha256')
  const walk = (folder: string): void => {
    const entries = readdirSync(folder, { withFileTypes: true })
    for (const entry of entries.toSorted((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = join(folder, entry.name)
      hash.update(`${entry.isDirectory() ? 'dir' : 'file'} ${relative(dir, path)}\n`)
      if (entry.isDirectory()) walk(path)
      else hash.update(createHash('sha256').update(readFileSync(path)).digest('hex'))
    }
  }
  walk(dir)
  return hash.digest('hex')
}

/** The fuse wire in an Electron binary: how many times the sentinel is there, and what follows the first. */
function readFuseWire(binary: string): {
  occurrences: number
  version: number
  length: number
  states: string
} {
  const bytes = readFileSync(binary)
  const sentinel = Buffer.from(FUSE_SENTINEL, 'latin1')
  let occurrences = 0
  let first = -1
  for (let at = bytes.indexOf(sentinel); at >= 0; at = bytes.indexOf(sentinel, at + 1)) {
    occurrences += 1
    if (first < 0) first = at
  }
  if (first < 0) return { occurrences: 0, version: -1, length: -1, states: '' }
  const body = first + sentinel.length
  const length = bytes[body + 1] ?? 0
  return {
    occurrences,
    version: bytes[body] ?? -1,
    length,
    states: bytes.subarray(body + 2, body + 2 + length).toString('latin1'),
  }
}

/** The kernel's switch that decides whether an unprivileged process may make a user namespace (Linux). */
function readSysctl(): string | null {
  const file = '/proc/sys/kernel/apparmor_restrict_unprivileged_userns'
  return existsSync(file) ? readFileSync(file, 'utf8').trim() : null
}

/** Whether the three tools the sandbox needs are installed: as packages, and as commands on the PATH. */
function sandboxTools(): Tools {
  const installed = (name: string): boolean => sh('dpkg', ['-s', name]).status === 0
  const onPath = (name: string): boolean => sh('sh', ['-c', `command -v ${name}`]).status === 0
  return {
    packages: {
      bubblewrap: installed('bubblewrap'),
      socat: installed('socat'),
      ripgrep: installed('ripgrep'),
    },
    commands: { bwrap: onPath('bwrap'), socat: onPath('socat'), rg: onPath('rg') },
  }
}

/**
 * The lines of this start: from the first `app.start` after the offset, those of its pid, and every
 * line that could not be read as a record (it has no pid to go by, and the check for "no warn or
 * error line" has to see it).
 */
function thisStart(offset: number): { pid: number | null; entries: LogEntry[] } {
  const all = readLogEntries(run.logFile, offset)
  const start = all.find((entry) => entry.record.event === 'app.start')
  if (start === undefined) return { pid: null, entries: [] }
  return {
    pid: start.record.pid,
    entries: all.filter(
      (entry) => entry.record.pid === start.record.pid || entry.record.event === UNPARSEABLE_EVENT,
    ),
  }
}

function recordsOf(event: string): LogRecord[] {
  return run.entries.map((entry) => entry.record).filter((record) => record.event === event)
}

const isRenderer = (process_: AppProcess): boolean => process_.command.includes('--type=renderer')

// ---------------------------------------------------------------------------------------------
// The run: start the package once, watch it, end it

/** The two waits, the SIGTERM and the facts read in between: what the spec's §冒烟 says, in its order. */
async function startAndWatch(): Promise<void> {
  if (SMOKE_DIR === undefined || !isAbsolute(SMOKE_DIR)) {
    throw new Error('PACKAGE_SMOKE_DIR must be the absolute path of the folder the build job made')
  }
  if (!MAC && !LINUX)
    throw new Error(`the smoke runs on macOS and Linux, not on ${process.platform}`)

  // Before: the package, the data folders. Nothing is touched while the installed app's folder exists.
  run.packagePath = onePackageIn(SMOKE_DIR)
  run.userDataExistedBefore = existsSync(USER_DATA)
  if (run.userDataExistedBefore)
    throw new Error(`${USER_DATA} exists already: the smoke wants a clean runner`)
  mkdirSync(DEV_DATA, { recursive: true })
  writeFileSync(
    join(DEV_DATA, 'package-smoke-sentinel.txt'),
    'the development data must not change\n',
  )
  run.devHashBefore = hashDirectory(DEV_DATA)

  if (MAC) {
    run.appRoot = await unpackMacApp(run.packagePath, join(SMOKE_DIR, 'unpacked'))
    run.resources = join(run.appRoot, 'Contents', 'Resources')
    run.electronBinary = join(
      run.appRoot,
      'Contents',
      'Frameworks',
      'Electron Framework.framework',
      'Electron Framework',
    )
  } else {
    run.toolsBefore = sandboxTools()
    run.sysctlBefore = readSysctl()
    // What was there before is for the cases to judge (验收 4, 规矩 7): one `apt-get install` of the
    // deb has to bring the three.
    await installDebWithApt(run.packagePath)
    run.toolsAfter = sandboxTools()
    run.desktopEntry = await desktopEntryCommand()
    run.appRoot = '/opt/Tenon'
    run.resources = '/opt/Tenon/resources'
    run.electronBinary = '/opt/Tenon/tenon'
  }
  run.logFile = join(logsDirIn(USER_DATA), 'main.jsonl')
  const markerFile = join(logsDirIn(USER_DATA), 'running.json')

  // Start. "This start" is what the log gets after its size now (nothing: 0).
  run.launchOffset = logFileSize(run.logFile)
  await launchApp({
    platform: MAC ? 'darwin' : 'linux',
    appRoot: run.appRoot,
    exec: run.desktopEntry?.exec ?? [],
    outputFile: join(SMOKE_DIR, 'app-output.txt'),
  })

  // First phase, 60 s from the moment the start command came back: `app.start`, `window.shown`, a
  // `sandbox.posture` that says active and `sandbox.helpers`. A posture that is not active ends the
  // wait on the spot, with its reasons.
  const seen = await waitFor(
    'app.start, window.shown, an active sandbox.posture and sandbox.helpers',
    PHASE_MS,
    () => {
      const mine = thisStart(run.launchOffset)
      if (mine.pid === null) return null
      const posture = mine.entries.find((entry) => entry.record.event === 'sandbox.posture')
      if (posture !== undefined && posture.record['state'] !== 'active') {
        throw new Error(
          `the sandbox is ${String(posture.record['state'])}, reasons: ${JSON.stringify(posture.record['reasons'])}`,
        )
      }
      const events = new Set(mine.entries.map((entry) => entry.record.event))
      return ['window.shown', 'sandbox.posture', 'sandbox.helpers'].every((event) =>
        events.has(event),
      )
        ? mine
        : null
    },
  )
  run.pid = seen.pid as number

  // What is read while it runs: the processes, the main one's environment, a renderer's seccomp state.
  run.processes = await listAppProcesses(run.appRoot)
  run.environment = await readProcessEnvironment(run.pid)
  if (LINUX) {
    run.rendererStatuses = await Promise.all(
      run.processes
        .filter(isRenderer)
        .map(async (one) => ({ pid: one.pid, status: await procStatusOf(one.pid) })),
    )
    run.sysctlAfterLaunch = readSysctl()
  }

  // Second phase, 60 s from the signal: `app.quit`, the running marker gone, the process gone.
  run.termOffset = logFileSize(run.logFile)
  sendSignal(run.pid, 'SIGTERM')
  await waitFor('app.quit, the running marker deleted and the process gone', PHASE_MS, () => {
    const quit = thisStart(run.launchOffset).entries.some(
      (entry) => entry.record.event === 'app.quit',
    )
    return quit && !existsSync(markerFile) && !isProcessRunning(run.pid) ? true : null
  })
  run.markerGone = !existsSync(markerFile)
  run.pidGone = !isProcessRunning(run.pid)
  run.entries = thisStart(run.launchOffset).entries
  if (LINUX) run.sysctlAfterQuit = readSysctl()
  run.done = true
}

// ---------------------------------------------------------------------------------------------
// The cases

describe.skipIf(SMOKE_DIR === undefined)('package smoke', { concurrent: false }, () => {
  beforeAll(async () => {
    await startAndWatch()
  }, SETUP_MS)

  afterEach(({ task }) => {
    if (task.result?.state === 'fail') run.failed = true
  })

  afterAll(async () => {
    if (SMOKE_DIR === undefined) return
    const where = run.appRoot === '' ? null : run.appRoot
    try {
      // Diagnostics first, while the processes are still there to be listed.
      if (run.failed || !run.done)
        await collectDiagnostics(join(SMOKE_DIR, 'diagnostics'), {
          appRoot: where,
          userData: USER_DATA,
          pid: run.pid === 0 ? null : run.pid,
        })
    } finally {
      await killLeftovers({ appRoot: where, pid: run.pid === 0 ? null : run.pid })
    }
  }, CASE_MS)

  /** The checks the log gets, the same on both platforms (验收 2, and 验收 4 "同验收 2"). */
  function expectCleanLifecycle(): void {
    const records = run.entries.map((entry) => entry.record)
    expect(run.done, 'the start was observed to its end').toBe(true)
    expect(records.length).toBeGreaterThan(0)
    // The start is the first line (the report of an unclean exit may come before it), installed and
    // with the version of the package.
    const startAt = records.findIndex((record) => record.event === 'app.start')
    expect(startAt, 'an app.start line').toBeGreaterThanOrEqual(0)
    expect(records.slice(0, startAt).map((record) => record.event)).toEqual(
      records.slice(0, startAt).map(() => 'app.unclean-exit'),
    )
    expect(records[startAt]).toMatchObject({
      event: 'app.start',
      level: 'info',
      packaged: true,
      platform: process.platform,
      arch: ARCH,
      ver: VERSION,
    })
    // The window, an active sandbox and its helpers are all there.
    expect(recordsOf('window.shown')).toHaveLength(1)
    expect(recordsOf('sandbox.posture')).toHaveLength(1)
    expect(recordsOf('sandbox.posture')[0]).toMatchObject({ state: 'active' })
    expect(recordsOf('sandbox.helpers')).toHaveLength(1)
    // The quit is the last line, once; the marker is gone and so is the process.
    expect(records.at(-1)).toMatchObject({ event: 'app.quit', level: 'info' })
    expect(recordsOf('app.quit')).toHaveLength(1)
    expect(run.markerGone, 'running.json deleted').toBe(true)
    expect(run.pidGone, 'the process is gone').toBe(true)
    // No warn or error line, but the one the SIGTERM leaves, and only after the SIGTERM.
    const odd = run.entries.filter(
      ({ record }) => record.level === 'warn' || record.level === 'error',
    )
    const named = odd.filter(
      ({ offset, record }) =>
        offset >= run.termOffset &&
        record.level === 'warn' &&
        record.event === 'line' &&
        record['source'] === 'host' &&
        record['text'] === SIGNAL_RESET_LINE,
    )
    expect(named.length, 'the named warn after the SIGTERM').toBeLessThanOrEqual(1)
    expect(
      odd
        .filter((entry) => !named.includes(entry))
        .map(
          ({ record }) =>
            `${record.level} ${record.event} ${JSON.stringify(record['text'] ?? record['reasons'] ?? '')}`,
        ),
      'warn and error lines of this start',
    ).toEqual([])
  }

  /** The processes of the app, found by its path among all processes: a main and a renderer, none with --no-sandbox. */
  function expectProcessesWithOuterSandbox(): void {
    expect(
      run.processes.map((one) => one.pid),
      'the main process is found',
    ).toContain(run.pid)
    expect(run.processes.some(isRenderer), 'at least one --type=renderer process is found').toBe(
      true,
    )
    for (const one of run.processes) {
      expect(one.command, `command line of pid ${one.pid}`).not.toContain('--no-sandbox')
    }
  }

  it.runIf(MAC)(
    'packaging 验收 2: the unzipped app opened with open -n -a logs start, window, active sandbox and helpers, then quits cleanly with no warn or error',
    () => {
      // The file, and what ditto made of it: a Tenon.app with an ad-hoc signature that holds together.
      expect(basename(run.packagePath)).toBe(PACKAGE_NAME)
      expect(run.appRoot.endsWith('/Tenon.app')).toBe(true)
      expect(
        sh('codesign', ['--verify', '--deep', '--strict', run.appRoot]).status,
        'codesign --verify --deep --strict',
      ).toBe(0)
      const detail = sh('codesign', ['-dvv', run.appRoot]).stderr
      expect(detail).toContain('Signature=adhoc')
      expect(detail).toMatch(/flags=0x[0-9a-f]+\((?=[^)]*\badhoc\b)(?=[^)]*\bruntime\b)[^)]*\)/u)
      expect(detail).toContain('Identifier=com.yiongspace.tenon')
      expect(
        sh('plutil', [
          '-extract',
          'CFBundleShortVersionString',
          'raw',
          '-o',
          '-',
          join(run.appRoot, 'Contents', 'Info.plist'),
        ]).stdout.trim(),
        'CFBundleShortVersionString',
      ).toBe(VERSION)
      expectCleanLifecycle()
      expectProcessesWithOuterSandbox()
    },
    CASE_MS,
  )

  it(
    'packaging 验收 3: helpers are plain files outside the asar, native modules sit in app.asar.unpacked and the logged helper paths are under <app>',
    async () => {
      const seccomp = join(run.resources, 'sandbox', 'seccomp', ARCH, 'apply-seccomp')
      const jar = join(run.resources, 'sandbox', 'java-proxy-agent', 'srt-proxy-agent.jar')
      for (const file of [seccomp, jar]) {
        const stat = lstatSync(file)
        expect(stat.isFile(), `${file} is a regular file`).toBe(true)
        expect(stat.isSymbolicLink(), `${file} is not a link`).toBe(false)
        expect(file).not.toContain('.asar')
      }
      expect(lstatSync(seccomp).mode & 0o100, 'apply-seccomp has the execute bit').toBe(0o100)
      // The asar holds no copy of the vendor folder, and the native modules are outside it.
      const entries = await listAsarEntries(join(run.resources, 'app.asar'))
      expect(entries.length, 'entries of app.asar').toBeGreaterThan(0)
      expect(entries.filter((entry) => entry.includes('sandbox-runtime/vendor'))).toEqual([])
      const unpacked = filesBelow(join(run.resources, 'app.asar.unpacked'))
      for (const { name, file } of NATIVE_MODULES) {
        expect(
          unpacked.filter((path) => file.test(path)),
          `${name}: its .node file in app.asar.unpacked`,
        ).toHaveLength(1)
      }
      // What the sandbox was handed, as the log has it (the resources folder is written <app>).
      expect(recordsOf('sandbox.helpers')[0]).toMatchObject({
        packageDir: '<app>',
        applySeccomp: `<app>/sandbox/seccomp/${ARCH}/apply-seccomp`,
        javaAgentJar: '<app>/sandbox/java-proxy-agent/srt-proxy-agent.jar',
      })
      for (const field of ['packageDir', 'applySeccomp', 'javaAgentJar']) {
        expect(
          String(recordsOf('sandbox.helpers')[0]?.[field]),
          `${field} of sandbox.helpers`,
        ).not.toContain('.asar')
      }
    },
    CASE_MS,
  )

  it.runIf(LINUX)(
    'packaging 验收 4: the deb depends on bubblewrap, socat and ripgrep, installs in one go on a clean runner and runs with the Chromium sandbox on',
    () => {
      expect(basename(run.packagePath)).toBe(PACKAGE_NAME)
      // What the deb says it needs: all twelve (the three of the sandbox among them).
      expect(sh('dpkg-deb', ['-f', run.packagePath, 'Architecture']).stdout.trim()).toBe('amd64')
      const depends = sh('dpkg-deb', ['-f', run.packagePath, 'Depends'])
        .stdout.split(',')
        .map((one) => one.trim().split(/[\s(|]/u)[0] ?? '')
      expect([...depends].toSorted()).toEqual(expect.arrayContaining([...DEB_DEPENDS].toSorted()))
      // A clean runner: none of the three before, one install, all three after.
      expect(run.toolsBefore, 'tools before the install').toEqual({
        packages: { bubblewrap: false, socat: false, ripgrep: false },
        commands: { bwrap: false, socat: false, rg: false },
      })
      expect(run.toolsAfter, 'tools after the install').toEqual({
        packages: { bubblewrap: true, socat: true, ripgrep: true },
        commands: { bwrap: true, socat: true, rg: true },
      })
      // The desktop entry starts /opt/Tenon/tenon and never with --no-sandbox.
      expect(run.desktopEntry?.exec[0]).toBe('/opt/Tenon/tenon')
      expect(run.desktopEntry?.exec ?? []).not.toContain('--no-sandbox')
      expectCleanLifecycle()
      expectProcessesWithOuterSandbox()
      // Chromium's own sandbox is on: every renderer is under seccomp, with no new privileges.
      expect(run.rendererStatuses.length, 'renderer processes read').toBeGreaterThan(0)
      for (const { pid, status } of run.rendererStatuses) {
        expect(status, `/proc/${pid}/status`).toMatch(/^Seccomp:\s+2\s*$/mu)
        expect(status, `/proc/${pid}/status`).toMatch(/^NoNewPrivs:\s+1\s*$/mu)
      }
    },
    CASE_MS,
  )

  it(
    'packaging 验收 5: the packaged userData is Tenon and the development data folder is unchanged',
    () => {
      expect(run.userDataExistedBefore, 'the installed app had no data folder before').toBe(false)
      expect(recordsOf('app.start')[0]?.['userData']).toBe(USER_DATA_LOGGED)
      expect(existsSync(USER_DATA), 'the data folder of the installed app now').toBe(true)
      expect(hashDirectory(DEV_DATA), 'the development data folder, by content').toBe(
        run.devHashBefore,
      )
    },
    CASE_MS,
  )

  it(
    'packaging 验收 6: both packages carry LICENSE, NOTICE and licenses/OFL-1.1.txt identical to the repository',
    () => {
      const copies = [
        ['LICENSE', 'LICENSE'],
        ['NOTICE', 'NOTICE'],
        ['licenses/OFL-1.1.txt', 'apps/desktop/resources/licenses/OFL-1.1.txt'],
      ] as const
      for (const [packaged, repository] of copies) {
        const inPackage = readFileSync(join(run.resources, packaged))
        const inRepository = readFileSync(join(REPO_ROOT, repository))
        expect(inPackage.length, `${packaged} is not empty`).toBeGreaterThan(0)
        expect(Buffer.compare(inPackage, inRepository), `${packaged} equals ${repository}`).toBe(0)
      }
    },
    CASE_MS,
  )

  it(
    'packaging 验收 7: every packaged log line carries the package version',
    () => {
      expect(run.entries.length).toBeGreaterThan(0)
      expect(run.entries.map(({ record }) => record.ver)).toEqual(run.entries.map(() => VERSION))
    },
    CASE_MS,
  )

  it(
    'packaging 验收 11: the packaged log has no raw home or resources path and does show ~ and <app>',
    () => {
      const raw = readFileSync(run.logFile, 'utf8')
      const hidden = new Set([
        homedir(),
        realpathSync(homedir()),
        run.resources,
        realpathSync(run.resources),
      ])
      for (const path of hidden) {
        expect(path.length, `${path} is a path to look for`).toBeGreaterThan(1)
        expect(raw, `main.jsonl holds ${path}`).not.toContain(path)
      }
      // The other way round: they are there, written as `~` and `<app>`.
      expect(String(recordsOf('app.start')[0]?.['userData'])).toMatch(/^~\//u)
      expect(recordsOf('sandbox.helpers')[0]?.['packageDir']).toBe('<app>')
    },
    CASE_MS,
  )

  it(
    'packaging 验收 12: the packaged Electron binary has the runAsNode, NODE_OPTIONS and inspect fuses off and the rest at their defaults',
    () => {
      const wire = readFuseWire(run.electronBinary)
      expect(wire.occurrences, `the fuse sentinel in ${run.electronBinary}`).toBe(1)
      expect(wire.version, 'fuse wire version').toBe(FUSE_WIRE_VERSION)
      expect(wire.length, 'number of fuses').toBe(EXPECTED_FUSES.length)
      // One by one: 0x30 ('0') is off, 0x31 ('1') is on.
      for (const [index, [name, state]] of EXPECTED_FUSES.entries()) {
        expect(
          wire.states[index] === '1' ? 'on' : wire.states[index] === '0' ? 'off' : 'other',
          `fuse ${name}`,
        ).toBe(state)
      }
      expect(wire.states).toBe(EXPECTED_FUSE_BYTES)
    },
    CASE_MS,
  )

  it(
    'packaging 规矩 3: the app was started with no TENON_ variable in its environment and nothing gave its processes --no-sandbox',
    () => {
      expect(
        Object.keys(run.environment).length,
        'the main process environment was read',
      ).toBeGreaterThan(0)
      expect(Object.keys(run.environment).filter((name) => name.startsWith('TENON_'))).toEqual([])
      expect(run.processes.map((one) => one.pid)).toContain(run.pid)
      for (const one of run.processes) expect(one.command).not.toContain('--no-sandbox')
    },
    CASE_MS,
  )

  it(
    'packaging 规矩 3: nothing of the test runner reached the app: no VITEST variable and no NODE_ENV=test in its environment',
    () => {
      expect(
        Object.keys(run.environment).length,
        'the main process environment was read',
      ).toBeGreaterThan(0)
      expect(Object.keys(run.environment).filter((name) => name.startsWith('VITEST'))).toEqual([])
      expect(run.environment['NODE_ENV']).not.toBe('test')
    },
    CASE_MS,
  )

  it.runIf(LINUX)(
    'packaging 规矩 7: the runner had none of the sandbox tools before the deb, and the AppArmor switch was 1 before and after the launch',
    () => {
      expect(run.toolsBefore?.packages).toEqual({ bubblewrap: false, socat: false, ripgrep: false })
      expect(run.sysctlBefore, 'kernel.apparmor_restrict_unprivileged_userns before').toBe('1')
      expect(run.sysctlAfterLaunch, 'while the app ran').toBe('1')
      expect(run.sysctlAfterQuit, 'after the quit').toBe('1')
    },
    CASE_MS,
  )

  // ------------------------------------------------------------------------------------------
  // The third-party summary (docs/features/third-party-licenses/spec.md 验收 1–4), read from what the
  // package carries and from `apps/desktop/out/licenses/` that the same runner's build wrote.

  /** The summary the package carries, and the three manifests of the build that made it. */
  const summaryInPackage = (): string =>
    readFileSync(join(run.resources, 'licenses', 'THIRD-PARTY-LICENSES.txt'), 'utf8')
  const licensesOfBuild = join(REPO_ROOT, 'apps', 'desktop', 'out', 'licenses')

  it(
    'third-party-licenses 验收 1: the package carries licenses/THIRD-PARTY-LICENSES.txt, byte for byte the one this runner built, opening with this version and platform, and app.asar has nothing of out/licenses',
    async () => {
      const bytes = readFileSync(join(run.resources, 'licenses', 'THIRD-PARTY-LICENSES.txt'))
      const built = readFileSync(join(licensesOfBuild, 'THIRD-PARTY-LICENSES.txt'))
      expect(
        Buffer.compare(bytes, built),
        'the same bytes as out/licenses/THIRD-PARTY-LICENSES.txt',
      ).toBe(0)
      expect(
        bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])),
        'no byte order mark',
      ).toBe(false)
      expect(bytes.includes(0x0d), 'no carriage return').toBe(false)
      // Valid UTF-8: a decoder that does not repair throws.
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      expect(text.split('\n')[0]).toBe(SUMMARY_FIRST_LINE)
      const entries = await listAsarEntries(join(run.resources, 'app.asar'))
      expect(
        entries.filter((entry) => entry === 'out/licenses' || entry.startsWith('out/licenses/')),
        'entries of app.asar under out/licenses',
      ).toEqual([])
    },
    CASE_MS,
  )

  it(
    'third-party-licenses 验收 2: every package of app.asar and app.asar.unpacked, and every package of the three manifests of the build, is one row of the index',
    async () => {
      const asar = join(run.resources, 'app.asar')
      const unpacked = join(run.resources, 'app.asar.unpacked')
      const packages = new Set<string>()
      const take = (text: string): void => {
        const json = JSON.parse(text) as { name?: string; version?: string; private?: boolean }
        if (json.private !== true) packages.add(`${String(json.name)}@${String(json.version)}`)
      }
      // A file of the asar that was moved to app.asar.unpacked is read there, below.
      for (const entry of await listAsarEntries(asar)) {
        if (!PACKAGE_JSON_OF_A_PACKAGE.test(entry) || existsSync(join(unpacked, entry))) continue
        // oxlint-disable-next-line no-await-in-loop -- one file of the archive after another
        take(await readAsarFile(asar, entry))
      }
      if (existsSync(unpacked)) {
        for (const file of filesBelow(unpacked)) {
          if (PACKAGE_JSON_OF_A_PACKAGE.test(relative(unpacked, file)))
            take(readFileSync(file, 'utf8'))
        }
      }
      for (const target of ['main', 'preload', 'renderer']) {
        const entries = JSON.parse(
          readFileSync(join(licensesOfBuild, `${target}.json`), 'utf8'),
        ) as {
          name: string
          version: string
        }[]
        for (const { name, version } of entries) packages.add(`${name}@${version}`)
      }
      expect(packages.size, 'packages read').toBeGreaterThan(0)
      const keys = parseSummary(summaryInPackage()).rows.map((row) => row.key)
      for (const key of packages) {
        expect(
          keys.filter((one) => one === key),
          `${key}: exactly one row of the index`,
        ).toHaveLength(1)
      }
    },
    CASE_MS,
  )

  it(
    'third-party-licenses 验收 3: exactly glibc and ffmpeg are of the GPL family in the whole index; node-forge, and libdbus on Linux, are written with the license chosen and the one declared',
    () => {
      const summary = parseSummary(summaryInPackage())
      const { rows } = summary
      const family = rows.filter((row) =>
        licenseIds(row.license).some((id) => /^(?:GPL|AGPL|LGPL)-/u.test(id)),
      )
      expect(family.map((row) => row.key).toSorted()).toEqual([
        `ffmpeg@electron-${ELECTRON_VERSION}`,
        'glibc@2.39',
      ])
      const glibc = rowOf(summary, 'glibc@2.39')
      expect(glibc.license).toBe('LGPL-2.1-or-later')
      expect(
        glibc.extra.some((word) => word.startsWith('source ')),
        'glibc has a source',
      ).toBe(true)
      const ffmpeg = rowOf(summary, `ffmpeg@electron-${ELECTRON_VERSION}`)
      expect(ffmpeg.license).toBe('LGPL-2.1-or-later')
      expect(ffmpeg.fullText).toBe(
        MAC ? 'see LICENSES.chromium.html' : 'see ../LICENSES.chromium.html',
      )
      const forge = rows.filter((row) => row.key.startsWith('node-forge@'))
      expect(forge, 'one node-forge row').toHaveLength(1)
      expect(forge[0]?.license).toBe('BSD-3-Clause (declared: (BSD-3-Clause OR GPL-2.0))')
      // libdbus is linked into the Linux keychain module only.
      expect(
        rows.filter((row) => row.key.startsWith('libdbus@')).map((row) => row.license),
        `libdbus rows on ${LINUX ? 'Linux' : 'macOS'}`,
      ).toEqual(LINUX ? ['AFL-2.1 (declared: AFL-2.1 OR GPL-2.0-or-later)'] : [])
    },
    CASE_MS,
  )

  it(
    'third-party-licenses 验收 4: the two Electron license files and the FFmpeg library are there, and the electron, chromium and ffmpeg rows point at the two files',
    () => {
      // macOS keeps the two files in the resources folder; Linux leaves them in /opt/Tenon.
      const home = MAC ? run.resources : run.appRoot
      for (const name of ['LICENSE.electron.txt', 'LICENSES.chromium.html']) {
        expect(statSync(join(home, name)).size, `${name} is not empty`).toBeGreaterThan(0)
      }
      const ffmpegLibrary = MAC
        ? join(
            run.appRoot,
            'Contents',
            'Frameworks',
            'Electron Framework.framework',
            'Versions',
            'A',
            'Libraries',
            'libffmpeg.dylib',
          )
        : join(run.appRoot, 'libffmpeg.so')
      expect(existsSync(ffmpegLibrary), `${ffmpegLibrary} is there`).toBe(true)
      const summary = parseSummary(summaryInPackage())
      for (const [key, file] of [
        [`electron@${ELECTRON_VERSION}`, 'LICENSE.electron.txt'],
        [`chromium@electron-${ELECTRON_VERSION}`, 'LICENSES.chromium.html'],
        [`ffmpeg@electron-${ELECTRON_VERSION}`, 'LICENSES.chromium.html'],
      ] as const) {
        const row = rowOf(summary, key)
        expect(row.fullText.startsWith('see '), `${key}: ${row.fullText}`).toBe(true)
        expect(
          resolvePath(run.resources, row.fullText.slice('see '.length)),
          `${key}: where its see leads`,
        ).toBe(join(home, file))
      }
    },
    CASE_MS,
  )
})

// ---------------------------------------------------------------------------------------------
// Support code: unpacking, installing, starting, finding the processes, reading the log from an
// offset, cleaning up, collecting diagnostics. The cases above read what these leave.

/** What `launchApp` starts. */
interface LaunchRequest {
  readonly platform: 'darwin' | 'linux'
  /** `Tenon.app` or `/opt/Tenon`. */
  readonly appRoot: string
  /** Linux: the desktop entry's `Exec` as words (`/opt/Tenon/tenon`, no field codes). */
  readonly exec: readonly string[]
  /** Linux: where the app's own output goes. */
  readonly outputFile: string
}

/** A process as `ps` lists it. */
interface PsRow extends AppProcess {
  readonly ppid: number
}

/** `sh` with a time limit of its own, for the long steps (an unzip, an apt run). */
function shFor(
  ms: number,
  command: string,
  args: readonly string[],
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(command, [...args], {
    encoding: 'utf8',
    timeout: ms,
    maxBuffer: 64 * 1024 * 1024,
  })
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

/** What a failed command said, cut to the end of it. */
function tailOf(result: { stdout: string; stderr: string }): string {
  return `${result.stderr}\n${result.stdout}`.trim().split('\n').slice(-12).join('\n')
}

/** Every process on the machine: the same `ps` call on macOS and on Linux. */
function processTable(): PsRow[] {
  const listing = sh('ps', ['-axww', '-o', 'pid=,ppid=,command=']).stdout
  return listing.split('\n').flatMap((line) => {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/u.exec(line)
    return match === null
      ? []
      : [{ pid: Number(match[1]), ppid: Number(match[2]), command: match[3] as string }]
  })
}

/** The words of an `Exec` value (Desktop Entry spec quoting), the field codes `%U`, `%f`, ... left out. */
function execWords(value: string): string[] {
  const words: string[] = []
  let current = ''
  let inWord = false
  let quoted = false
  for (let at = 0; at < value.length; at += 1) {
    const char = value[at] as string
    if (quoted) {
      if (char === '"') quoted = false
      else if (char === '\\') {
        at += 1
        current += value[at] ?? ''
      } else current += char
    } else if (char === '"') {
      quoted = true
      inWord = true
    } else if (char === ' ' || char === '\t') {
      if (inWord) words.push(current)
      current = ''
      inWord = false
    } else {
      current += char
      inWord = true
    }
  }
  if (inWord) words.push(current)
  return words
    .filter((word) => !/^%[fFuUdDnNickvm]$/u.test(word))
    .map((word) => word.replaceAll('%%', '%'))
}

/**
 * macOS: unpack `zip` into `into` with `ditto -x -k` (the way a user's system would, no quarantine
 * attribute) and return the absolute path of `<into>/Tenon.app`.
 */
async function unpackMacApp(zip: string, into: string): Promise<string> {
  mkdirSync(into, { recursive: true })
  const result = shFor(SETUP_MS, 'ditto', ['-x', '-k', zip, into])
  if (result.status !== 0) {
    throw new Error(
      `ditto -x -k ${zip} ${into} failed (${String(result.status)}): ${tailOf(result)}`,
    )
  }
  const app = join(into, 'Tenon.app')
  if (!existsSync(app)) {
    throw new Error(`${zip} holds no Tenon.app: ${readdirSync(into).join(', ') || 'nothing'}`)
  }
  return app
}

/**
 * Linux: `sudo apt-get update`, then ONE `sudo apt-get install -y <deb>` of the file. Throws when
 * either fails. Nothing else is installed first.
 */
async function installDebWithApt(deb: string): Promise<void> {
  for (const args of [
    ['apt-get', 'update'],
    ['apt-get', 'install', '-y', deb],
  ]) {
    const result = shFor(SETUP_MS / 2, 'sudo', args)
    if (result.status !== 0) {
      throw new Error(`sudo ${args.join(' ')} failed (${String(result.status)}): ${tailOf(result)}`)
    }
  }
}

/**
 * Linux: the desktop entry the deb installed: the single `.desktop` file among `dpkg -L tenon`
 * (throws unless there is exactly one), and its `Exec` line as words with field codes (`%U`, `%F`,
 * ...) taken off.
 */
async function desktopEntryCommand(): Promise<DesktopEntry> {
  const listed = sh('dpkg', ['-L', 'tenon'])
  if (listed.status !== 0) throw new Error(`dpkg -L tenon failed: ${tailOf(listed)}`)
  const files = listed.stdout.split('\n').filter((line) => line.endsWith('.desktop'))
  if (files.length !== 1) {
    throw new Error(`dpkg -L tenon lists ${files.length} .desktop files: ${files.join(', ')}`)
  }
  const file = files[0] as string
  // The first `Exec` of the `[Desktop Entry]` group (an `[Desktop Action ...]` group has its own).
  let group = ''
  let exec: string | null = null
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const header = /^\[(.+)\]\s*$/u.exec(line)
    if (header !== null) group = header[1] as string
    else if (group === 'Desktop Entry' && exec === null && line.startsWith('Exec=')) {
      exec = line.slice('Exec='.length)
    }
  }
  if (exec === null) throw new Error(`${file} has no Exec line in its Desktop Entry group`)
  return { file, exec: execWords(exec) }
}

/**
 * Starts the app the way a user's system does and returns when the start command has returned.
 * macOS: `open -n -a <appRoot>` (the absolute path of the unpacked app). Linux: `xvfb-run -a` and the
 * entry's `Exec` words, the output written to `outputFile`, the app left running in the background.
 * The default data folder, no arguments, no environment variable of ours (规矩 3).
 */
async function launchApp(q: LaunchRequest): Promise<void> {
  if (q.platform === 'darwin') {
    // `open` hands its own environment to the app: the test runner's variables are taken out first.
    const opened = spawnSync('open', ['-n', '-a', q.appRoot], {
      encoding: 'utf8',
      timeout: 120_000,
      env: withoutTestRunnerEnv(process.env),
    })
    const result = {
      status: opened.status,
      stdout: opened.stdout ?? '',
      stderr: opened.stderr ?? '',
    }
    if (result.status !== 0) {
      throw new Error(
        `open -n -a ${q.appRoot} failed (${String(result.status)}): ${tailOf(result)}`,
      )
    }
    return
  }
  if (q.exec.length === 0) throw new Error('the desktop entry gave no command to start')
  const output = openSync(q.outputFile, 'a')
  try {
    // The way a user's start has it: nothing of the test runner's environment goes to the app.
    const child = spawn('xvfb-run', ['-a', ...q.exec], {
      detached: true,
      env: withoutTestRunnerEnv(process.env),
      stdio: ['ignore', output, output],
    })
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('spawn', () => resolve())
    })
    child.unref()
  } finally {
    closeSync(output)
  }
}

/** The size in bytes of the log file now; 0 when it is not there. */
function logFileSize(file: string): number {
  return existsSync(file) ? statSync(file).size : 0
}

/**
 * Every process on the machine whose command line holds `appRoot`: the main process and all its
 * helper processes, wherever they hang in the process tree (not only the direct children of the
 * main one).
 */
async function listAppProcesses(appRoot: string): Promise<AppProcess[]> {
  return processTable()
    .filter((row) => row.pid !== process.pid && row.command.includes(appRoot))
    .map(({ pid, command }) => ({ pid, command }))
}

/**
 * The environment of a process as it was started: Linux reads `/proc/<pid>/environ`, macOS `ps -E`.
 * Name and value of every variable.
 */
async function readProcessEnvironment(pid: number): Promise<Record<string, string>> {
  const environment: Record<string, string> = {}
  if (LINUX) {
    for (const entry of readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0')) {
      const at = entry.indexOf('=')
      if (at > 0) environment[entry.slice(0, at)] = entry.slice(at + 1)
    }
    return environment
  }
  // `ps -E` prints the command line, then the variables as `NAME=value`, all on one line: a word
  // that starts like an assignment begins a variable, any other word after it continues its value.
  const words = sh('ps', ['-E', '-ww', '-p', String(pid), '-o', 'command='])
    .stdout.trim()
    .split(/\s+/u)
  let name: string | null = null
  for (const word of words) {
    const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/u.exec(word)
    if (assignment !== null) {
      name = assignment[1] as string
      environment[name] = assignment[2] as string
    } else if (name !== null) environment[name] += ` ${word}`
  }
  return environment
}

/** Linux: the text of `/proc/<pid>/status`. */
async function procStatusOf(pid: number): Promise<string> {
  return readFileSync(`/proc/${pid}/status`, 'utf8')
}

/** Whether `pid` is a live process (a zombie waiting to be reaped is not). */
function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
  } catch (error) {
    // EPERM: it is there, it is only not ours to signal; ESRCH: it is gone.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
  const state = sh('ps', ['-o', 'stat=', '-p', String(pid)]).stdout.trim()
  return state !== '' && !state.startsWith('Z')
}

function sendSignal(pid: number, signal: 'SIGTERM' | 'SIGKILL'): void {
  process.kill(pid, signal)
}

/** One read of `length` bytes at `position` of an open file, all of them or an error. */
function readExactly(fd: number, length: number, position: number): Buffer {
  const buffer = Buffer.alloc(length)
  for (let done = 0; done < length;) {
    const count = readSync(fd, buffer, done, length - done, position + done)
    if (count === 0)
      throw new Error(`the file ends after ${position + done} bytes, not ${position + length}`)
    done += count
  }
  return buffer
}

/**
 * The text of the file `entry` (a path inside the archive, `node_modules/x/package.json`) of an asar
 * archive, read the way `listAsarEntries` reads the header: the data of the archive starts after the
 * header, and a file's header node has its `offset` (a string, from the start of the data) and `size`.
 * A file that was moved to `app.asar.unpacked` is not read here (the cases take it from that folder).
 */
async function readAsarFile(asarFile: string, entry: string): Promise<string> {
  const fd = openSync(asarFile, 'r')
  try {
    // The first word is 4, the second is the size of the header (its padding included), the last is the
    // length of the JSON; the data starts 8 bytes plus the size of the header into the file.
    const sizes = readExactly(fd, 16, 0)
    if (sizes.readUInt32LE(0) !== 4) throw new Error(`${asarFile} is not an asar archive`)
    const header = JSON.parse(
      readExactly(fd, sizes.readUInt32LE(12), 16).toString('utf8'),
    ) as AsarNode
    let node: AsarNode | undefined = header
    for (const part of entry.split('/')) node = node?.files?.[part]
    if (node === undefined || node.files !== undefined || node.offset === undefined) {
      throw new Error(`${entry} is not a file stored in ${asarFile}`)
    }
    return readExactly(
      fd,
      node.size ?? 0,
      8 + sizes.readUInt32LE(4) + Number(node.offset),
    ).toString('utf8')
  } finally {
    closeSync(fd)
  }
}

/** A folder or a file of an asar header: a folder has `files`. */
interface AsarNode {
  readonly files?: Readonly<Record<string, AsarNode>>
  /** A file stored in the archive: where its data starts (from the start of the data) and how long. */
  readonly offset?: string
  readonly size?: number
}

/**
 * The names of the entries of an asar archive, as paths inside it (`node_modules/x/y.js`), read from
 * the archive's header. Files that were moved out to `app.asar.unpacked` are listed too: the
 * archive still names them.
 */
async function listAsarEntries(asarFile: string): Promise<readonly string[]> {
  const fd = openSync(asarFile, 'r')
  try {
    // 16 bytes of two nested size fields (Chromium's Pickle), then the header as JSON text: the
    // first word is 4, the last word is the length of the JSON.
    const sizes = readExactly(fd, 16, 0)
    if (sizes.readUInt32LE(0) !== 4) throw new Error(`${asarFile} is not an asar archive`)
    const header = JSON.parse(
      readExactly(fd, sizes.readUInt32LE(12), 16).toString('utf8'),
    ) as AsarNode
    const found: string[] = []
    const walk = (node: AsarNode, prefix: string): void => {
      for (const [name, child] of Object.entries(node.files ?? {})) {
        found.push(`${prefix}${name}`)
        walk(child, `${prefix}${name}/`)
      }
    }
    walk(header, '')
    return found
  } finally {
    closeSync(fd)
  }
}

/**
 * After the cases, success or not: ends `pid` and every process whose command line holds `appRoot`
 * that is still there. Does nothing for a `null`.
 */
async function killLeftovers(q: {
  readonly appRoot: string | null
  readonly pid: number | null
}): Promise<void> {
  const kill = (pid: number): void => {
    try {
      sendSignal(pid, 'SIGKILL')
    } catch {
      // Already gone.
    }
  }
  if (q.pid !== null) kill(q.pid)
  if (q.appRoot === null) return
  // The app's own processes first, so that xvfb-run (Linux) can put its X server away when the
  // app is gone; then whatever is still there.
  for (const one of await listAppProcesses(q.appRoot)) {
    if (!one.command.includes('xvfb-run')) kill(one.pid)
  }
  await new Promise((resolve) => setTimeout(resolve, 1_000))
  for (const one of await listAppProcesses(q.appRoot)) kill(one.pid)
}

/**
 * Only when the group failed: copies into `into` (created) the log folder of `userData`, on Linux the
 * app's own output, the `ps` lines of the app's processes and, on macOS, the files of
 * `~/Library/Logs/DiagnosticReports/Tenon*`. The build job uploads that folder.
 */
async function collectDiagnostics(
  into: string,
  q: { readonly appRoot: string | null; readonly userData: string; readonly pid: number | null },
): Promise<void> {
  mkdirSync(into, { recursive: true })
  const logs = logsDirIn(q.userData)
  if (existsSync(logs)) cpSync(logs, join(into, 'logs'), { recursive: true })
  // `startAndWatch` writes the app's output beside the folder this goes to.
  const output = join(dirname(into), 'app-output.txt')
  if (LINUX && existsSync(output)) cpSync(output, join(into, 'app-output.txt'))
  const mine = processTable().filter(
    (row) =>
      row.pid === q.pid ||
      (q.appRoot !== null && row.command.includes(q.appRoot)) ||
      row.command.includes('Tenon'),
  )
  writeFileSync(
    join(into, 'ps.txt'),
    `${mine.map((row) => `${row.pid} ${row.ppid} ${row.command}`).join('\n')}\n`,
  )
  const reports = join(homedir(), 'Library', 'Logs', 'DiagnosticReports')
  if (MAC && existsSync(reports)) {
    for (const name of readdirSync(reports).filter((one) => one.startsWith('Tenon'))) {
      cpSync(join(reports, name), join(into, 'DiagnosticReports', name), { recursive: true })
    }
  }
}
