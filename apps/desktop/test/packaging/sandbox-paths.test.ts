/**
 * docs/features/packaging/spec.md §接口 `sandboxPathsFor` and `helperPaths`, §对 04 的增补, 规矩 2 and
 * 验收 13: where the two sandbox helpers are and which folder is srt's "package dir" (the one folder
 * of the application that is in denyWrite).
 *
 * - Not packaged (`isPackaged` false): as 04 §依赖 has it, the helpers and the package dir are in
 *   node_modules, and `resourcesPath` is not looked at, even when it has a value.
 * - Packaged: both helpers are under `<resourcesPath>/sandbox/…`, never in an asar, and the "package
 *   dir" is the WHOLE application folder: on darwin two levels above the resources folder
 *   (`/x/Tenon.app/Contents/Resources` is `/x/Tenon.app`), on linux one level above (`/opt/Tenon/resources`
 *   is `/opt/Tenon`). A packaged build with no `resourcesPath` is an error, not a fall back; so is one
 *   whose `resourcesPath` is not absolute or has not the shape of a packaged app (darwin: ends in
 *   `<name>.app/Contents/Resources`, linux: in `/resources`, and never reaches up to `/`): a wrong
 *   shape would make a wrong, too wide folder the one that is denied.
 * - The wiring (验收 13, second case): `createDesktopSandboxRuntime` really hands srt that folder, in the
 *   config of `initialize`, the way `test/sandbox/self-test-violation.test.ts` gets at it: the real
 *   desktop startup over fake srt ports. Only the resources folder in denyWrite fails the case. It is
 *   run once per platform and architecture of the packages (darwin arm64, linux x64) on every host, with
 *   `process.platform` and `process.arch` set for the run, so that neither branch of the wiring depends on
 *   the machine the test runs on.
 *
 * `sandboxPathsFor` and the second argument of `helperPaths` do not exist before the work on them
 * starts, so they are reached through the module's namespace: a missing one fails the case ("is not
 * exported yet"), not the type check. Every expected path is a literal.
 */
import { createMemoryHost, absolutePath } from '@tenon-app/kernel'
import type { SandboxRuntimeConfig } from '@anthropic-ai/sandbox-runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as sandboxPorts from '../../src/main/host/sandbox.js'
import * as posturePorts from '../../src/main/host/sandbox-posture.js'
import * as sandboxConfig from '../../src/main/host/sandbox-config.js'
import type { HelperPaths } from '../../src/main/host/sandbox-config.js'
import { createDesktopSandboxRuntime } from '../../src/main/host/sandbox-runtime.js'
import { snapshotEnv } from '../../src/main/host/shell-env.js'
import { wiringFixture } from '../sandbox/wiring-support.js'

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(process, 'resourcesPath')
})

interface PathsQuery {
  readonly isPackaged: boolean
  readonly resourcesPath: string | undefined
  readonly platform: 'darwin' | 'linux'
  readonly arch: string
}
interface Paths {
  readonly helpers: HelperPaths
  readonly srtPackageDir: string
}

/** `sandboxPathsFor` as spec §接口 declares it, or an error that says it is not there yet. */
function sandboxPathsFor(q: PathsQuery): Paths {
  const found = (sandboxConfig as unknown as { sandboxPathsFor?: (q: PathsQuery) => Paths })
    .sandboxPathsFor
  if (typeof found !== 'function') {
    throw new Error('sandboxPathsFor is not exported from sandbox-config.ts yet')
  }
  return found(q)
}

/** `helperPaths` with the `resourcesPath` argument spec §接口 adds. */
function helperPathsIn(arch?: string, resourcesPath?: string | null): HelperPaths {
  const found = sandboxConfig.helperPaths as unknown as (
    arch?: string,
    resourcesPath?: string | null,
  ) => HelperPaths
  return arch === undefined
    ? found()
    : resourcesPath === undefined
      ? found(arch)
      : found(arch, resourcesPath)
}

const MAC_RESOURCES = '/x/Tenon.app/Contents/Resources'
const LINUX_RESOURCES = '/opt/Tenon/resources'

describe('sandboxPathsFor and helperPaths', () => {
  it('packaging 验收 13: packaged builds deny writes to the whole app folder and development builds ignore resourcesPath', () => {
    // Packaged: the application folder is what srt is given as its package dir.
    const cases = [
      { platform: 'darwin', arch: 'arm64', resources: MAC_RESOURCES, root: '/x/Tenon.app' },
      {
        platform: 'darwin',
        arch: 'arm64',
        resources: '/Applications/Tenon.app/Contents/Resources',
        root: '/Applications/Tenon.app',
      },
      {
        platform: 'darwin',
        arch: 'arm64',
        resources: '/Users/some one/Apps/Tenon.app/Contents/Resources',
        root: '/Users/some one/Apps/Tenon.app',
      },
      { platform: 'linux', arch: 'x64', resources: LINUX_RESOURCES, root: '/opt/Tenon' },
      {
        platform: 'linux',
        arch: 'x64',
        resources: '/usr/lib/tenon/resources',
        root: '/usr/lib/tenon',
      },
    ] as const
    for (const { platform, arch, resources, root } of cases) {
      const found = sandboxPathsFor({ isPackaged: true, resourcesPath: resources, platform, arch })
      expect(found.srtPackageDir, `${platform}: ${resources}`).toBe(root)
    }
    // Each platform's own rule: one more level up on darwin than on linux.
    expect(
      sandboxPathsFor({
        isPackaged: true,
        resourcesPath: '/a/b/c.app/Contents/Resources',
        platform: 'darwin',
        arch: 'arm64',
      }).srtPackageDir,
    ).toBe('/a/b/c.app')
    expect(
      sandboxPathsFor({
        isPackaged: true,
        resourcesPath: '/a/b/c/resources',
        platform: 'linux',
        arch: 'x64',
      }).srtPackageDir,
    ).toBe('/a/b/c')
    // Not packaged, with a resources folder that has a value: 04 as it was. The helpers are what
    // `helperPaths(arch)` says, the package dir is the one it names, and nothing of the resources
    // folder or of the application folder is in the answer.
    for (const { platform, arch, resources, root } of cases) {
      const found = sandboxPathsFor({ isPackaged: false, resourcesPath: resources, platform, arch })
      expect(found.helpers, `${platform}, not packaged: helpers`).toEqual(
        sandboxConfig.helperPaths(arch),
      )
      expect(found.srtPackageDir, `${platform}, not packaged: package dir`).toBe(
        found.helpers.packageDir,
      )
      expect(found.helpers.packageDir).toMatch(/\/@anthropic-ai\/sandbox-runtime$/)
      expect(found.helpers.applySeccomp).toBe(
        `${found.helpers.packageDir}/vendor/seccomp/${arch}/apply-seccomp`,
      )
      expect(found.helpers.javaAgentJar).toBe(
        `${found.helpers.packageDir}/vendor/java-proxy-agent/srt-proxy-agent.jar`,
      )
      expect(
        JSON.stringify(found),
        `${platform}, not packaged: no trace of resourcesPath`,
      ).not.toContain(root)
      // And with no resources folder at all it is the same answer, with no error.
      expect(
        sandboxPathsFor({ isPackaged: false, resourcesPath: undefined, platform, arch }),
      ).toEqual(found)
    }
  })

  it('packaging 规矩 2: packaged helper paths are under resourcesPath and hold no .asar, and a packaged build without resourcesPath is an error', () => {
    const cases = [
      { platform: 'darwin', arch: 'arm64', resources: MAC_RESOURCES },
      { platform: 'linux', arch: 'x64', resources: LINUX_RESOURCES },
      { platform: 'linux', arch: 'arm64', resources: LINUX_RESOURCES },
    ] as const
    for (const { platform, arch, resources } of cases) {
      const { helpers } = sandboxPathsFor({
        isPackaged: true,
        resourcesPath: resources,
        platform,
        arch,
      })
      expect(helpers, `${platform} ${arch}`).toEqual({
        packageDir: resources,
        applySeccomp: `${resources}/sandbox/seccomp/${arch}/apply-seccomp`,
        javaAgentJar: `${resources}/sandbox/java-proxy-agent/srt-proxy-agent.jar`,
      })
      expect(JSON.stringify(helpers)).not.toContain('.asar')
    }
    for (const platform of ['darwin', 'linux'] as const) {
      expect(
        () =>
          sandboxPathsFor({ isPackaged: true, resourcesPath: undefined, platform, arch: 'x64' }),
        `${platform}: packaged and no resourcesPath`,
      ).toThrow(Error)
    }
    // The case the rule names: not packaged, resourcesPath has a value: the helpers stay in node_modules.
    const dev = sandboxPathsFor({
      isPackaged: false,
      resourcesPath: LINUX_RESOURCES,
      platform: 'linux',
      arch: 'x64',
    })
    expect(dev.helpers.applySeccomp).not.toContain(LINUX_RESOURCES)
    expect(dev.helpers.applySeccomp).toContain('/vendor/seccomp/x64/apply-seccomp')
    expect(dev.helpers.javaAgentJar).not.toContain(LINUX_RESOURCES)
  })

  it('packaging 规矩 2: a packaged build whose resourcesPath is not absolute is an error, not a path worked out from the current folder', () => {
    const relative = [
      { platform: 'darwin', resources: '' },
      { platform: 'darwin', resources: 'Resources' },
      { platform: 'darwin', resources: './Tenon.app/Contents/Resources' },
      { platform: 'darwin', resources: 'Tenon.app/Contents/Resources' },
      { platform: 'darwin', resources: '../Tenon.app/Contents/Resources' },
      { platform: 'linux', resources: '' },
      { platform: 'linux', resources: 'resources' },
      { platform: 'linux', resources: './resources' },
      { platform: 'linux', resources: 'opt/Tenon/resources' },
      { platform: 'linux', resources: '../Tenon/resources' },
    ] as const
    // No resourcesPath at all says so by name too, not with a type error from deep inside.
    for (const platform of ['darwin', 'linux'] as const) {
      expect(
        () =>
          sandboxPathsFor({ isPackaged: true, resourcesPath: undefined, platform, arch: 'x64' }),
        `${platform}: undefined`,
      ).toThrow(/resourcesPath/)
    }
    for (const { platform, resources } of relative) {
      expect(
        () =>
          sandboxPathsFor({
            isPackaged: true,
            resourcesPath: resources,
            platform,
            arch: platform === 'darwin' ? 'arm64' : 'x64',
          }),
        `${platform}: ${JSON.stringify(resources)}`,
      ).toThrow(/resourcesPath/)
    }
  })

  it('packaging 规矩 2: a packaged build whose resourcesPath has not the shape of its platform is an error, never a wider folder', () => {
    const wrong = [
      // darwin: has to end in `<name>.app/Contents/Resources`
      { platform: 'darwin', resources: '/a/b' },
      { platform: 'darwin', resources: '/Resources' },
      { platform: 'darwin', resources: '/x/Tenon/Contents/Resources' }, // the folder is not an .app
      { platform: 'darwin', resources: '/x/Tenon.app/Resources' }, // no Contents
      { platform: 'darwin', resources: '/x/Tenon.app/Contents' },
      { platform: 'darwin', resources: '/x/Tenon.app/Other/Resources' }, // not Contents
      { platform: 'darwin', resources: '/x/Tenon.app/contents/Resources' }, // another case
      { platform: 'darwin', resources: '/x/Tenon.app/Contents/Resources/sandbox' },
      { platform: 'darwin', resources: '/x/Tenon.app/Contents/resources' }, // another case
      { platform: 'darwin', resources: '/Contents/Resources' }, // nothing above it, let alone an .app
      { platform: 'darwin', resources: LINUX_RESOURCES }, // the other platform's shape
      // linux: has to end in `/resources`, and the folder above it is not `/`
      { platform: 'linux', resources: '/opt/Tenon' },
      { platform: 'linux', resources: '/opt/Tenon/resourcesX' },
      { platform: 'linux', resources: '/opt/Tenon/Resources' },
      { platform: 'linux', resources: '/opt/Tenon/resources/sandbox' },
      { platform: 'linux', resources: '/resources' }, // the whole file system would be denied
      { platform: 'linux', resources: '/' },
      { platform: 'linux', resources: MAC_RESOURCES }, // the other platform's shape
    ] as const
    for (const { platform, resources } of wrong) {
      expect(
        () =>
          sandboxPathsFor({
            isPackaged: true,
            resourcesPath: resources,
            platform,
            arch: platform === 'darwin' ? 'arm64' : 'x64',
          }),
        `${platform}: ${resources}`,
      ).toThrow(/resourcesPath/)
    }
    // The shape is only asked of a packaged build: a development build does not look at it.
    for (const platform of ['darwin', 'linux'] as const) {
      expect(() =>
        sandboxPathsFor({ isPackaged: false, resourcesPath: '/a/b', platform, arch: 'x64' }),
      ).not.toThrow()
    }
  })

  it('packaging 规矩 2: helperPaths takes the resources folder as its second argument, and without one is what it was', () => {
    expect(helperPathsIn('arm64', MAC_RESOURCES)).toEqual({
      packageDir: MAC_RESOURCES,
      applySeccomp: `${MAC_RESOURCES}/sandbox/seccomp/arm64/apply-seccomp`,
      javaAgentJar: `${MAC_RESOURCES}/sandbox/java-proxy-agent/srt-proxy-agent.jar`,
    })
    expect(helperPathsIn('x64', LINUX_RESOURCES)).toEqual({
      packageDir: LINUX_RESOURCES,
      applySeccomp: `${LINUX_RESOURCES}/sandbox/seccomp/x64/apply-seccomp`,
      javaAgentJar: `${LINUX_RESOURCES}/sandbox/java-proxy-agent/srt-proxy-agent.jar`,
    })
    // null is "no resources folder": the development answer, the same as leaving it out.
    expect(helperPathsIn('x64', null)).toEqual(helperPathsIn('x64'))
    expect(helperPathsIn(process.arch, null)).toEqual(helperPathsIn())
    expect(helperPathsIn('x64').applySeccomp).toMatch(/\/vendor\/seccomp\/x64\/apply-seccomp$/)
  })
})

// ---------------------------------------------------------------------------------------------
// The wiring: what createDesktopSandboxRuntime hands srt

/** A platform of the packages, its architecture, and its application folder and resources folder. */
interface Place {
  readonly platform: 'darwin' | 'linux'
  readonly arch: 'arm64' | 'x64'
  readonly resources: string
  readonly root: string
}
const PLACES: readonly Place[] = [
  { platform: 'darwin', arch: 'arm64', resources: MAC_RESOURCES, root: '/x/Tenon.app' },
  { platform: 'linux', arch: 'x64', resources: LINUX_RESOURCES, root: '/opt/Tenon' },
]

/** Runs `body` with `process.platform` and `process.arch` as `place` has them, and puts them back. */
async function asPlatform<T>(place: Place, body: () => Promise<T>): Promise<T> {
  const saved = {
    platform: Object.getOwnPropertyDescriptor(process, 'platform'),
    arch: Object.getOwnPropertyDescriptor(process, 'arch'),
  }
  Object.defineProperty(process, 'platform', { value: place.platform, configurable: true })
  Object.defineProperty(process, 'arch', { value: place.arch, configurable: true })
  try {
    return await body()
  } finally {
    if (saved.platform !== undefined) Object.defineProperty(process, 'platform', saved.platform)
    if (saved.arch !== undefined) Object.defineProperty(process, 'arch', saved.arch)
  }
}

interface Started {
  /** The config `initialize` was given: what srt is handed at startup. */
  readonly session: SandboxRuntimeConfig
  readonly helpers: HelperPaths
}

/**
 * The desktop's real startup over fake srt ports (the wiring of `self-test-violation.test.ts`), with
 * `process.resourcesPath` set the way Electron sets it, and `isPackaged` as given.
 */
async function start(isPackaged: boolean, place: Place): Promise<Started> {
  Object.defineProperty(process, 'resourcesPath', {
    value: place.resources,
    configurable: true,
    writable: true,
  })
  const h = wiringFixture()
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
  const initialize = vi.fn<posturePorts.SrtStartup['initialize']>(async () => {})
  const startupSrt = {
    initialize,
    checkDependenciesAsync: async () => ({ errors: [], warnings: [] }),
    wrapWithSandboxArgv: vi.fn<posturePorts.SrtStartup['wrapWithSandboxArgv']>(async () => ({
      argv: ['/bin/sh', '-c', 'true'],
      env: {},
    })),
    cleanupAfterCommand: () => {},
    getWslVersion: () => undefined,
  }
  vi.spyOn(sandboxPorts, 'desktopSandboxFs').mockReturnValue(fs)
  vi.spyOn(sandboxPorts, 'desktopProcessTable').mockReturnValue(h.options.processes)
  vi.spyOn(posturePorts, 'desktopSrtSandbox').mockReturnValue({
    ...h.srt,
    getSandboxViolationStore: () => ({ getTotalCount: () => 0, subscribe: () => () => {} }),
  })
  vi.spyOn(posturePorts, 'desktopSrtStartup').mockReturnValue(startupSrt)
  vi.spyOn(posturePorts, 'desktopPostureFs').mockReturnValue({
    ...fs,
    // The self-test's own target is on the disk only when the sandbox did not stop the write.
    lstat: (path) =>
      path.includes('tenon-sandbox-self-test-')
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
  vi.spyOn(posturePorts, 'desktopPostureRunner').mockReturnValue(async () => ({
    code: 0,
    signal: null,
    stderr: '',
    timedOut: false,
  }))
  vi.spyOn(process, 'chdir').mockImplementation(() => {})

  const runtime = await createDesktopSandboxRuntime({
    host: createMemoryHost(),
    userDataDir: absolutePath('/data'),
    isPackaged,
    startupEnv: snapshotEnv({}),
    log: () => {},
    info: () => {},
    unattributedLog: () => {},
  })
  runtime.bindSessionFolders(async () => [absolutePath('/work/project')])
  await runtime.start().outcome
  const session = initialize.mock.calls[0]?.[0]
  if (session === undefined) throw new Error('startup never called initialize')
  return { session, helpers: runtime.helpers }
}

/** The paths in a filesystem table of srt's config: a literal entry's path, or a pattern as it is. */
function paths(table: readonly (string | { readonly path: string })[] | undefined): string[] {
  return (table ?? []).map((entry) => (typeof entry === 'string' ? entry : entry.path))
}

describe.each(PLACES)('createDesktopSandboxRuntime as $platform $arch', (place) => {
  it('packaging 验收 13: the packaged runtime hands srt a denyWrite that holds the app root', async () => {
    const { session, helpers } = await asPlatform(place, () => start(true, place))
    // The application folder itself, not only the resources folder inside it.
    expect(paths(session.filesystem?.denyWrite)).toContain(place.root)
    // And the helpers srt is given are the ones in the resources folder, outside any asar.
    expect(session.seccomp?.applyPath).toBe(
      `${place.resources}/sandbox/seccomp/${place.arch}/apply-seccomp`,
    )
    expect(session.javaAgentJarPath).toBe(
      `${place.resources}/sandbox/java-proxy-agent/srt-proxy-agent.jar`,
    )
    expect(helpers).toEqual({
      packageDir: place.resources,
      applySeccomp: `${place.resources}/sandbox/seccomp/${place.arch}/apply-seccomp`,
      javaAgentJar: `${place.resources}/sandbox/java-proxy-agent/srt-proxy-agent.jar`,
    })
    expect(JSON.stringify(session)).not.toContain('.asar')
  })

  it('packaging 验收 13: a development runtime ignores resourcesPath and denies writes to srt’s own package dir as 04 says', async () => {
    const { session, helpers } = await asPlatform(place, () => start(false, place))
    const denied = paths(session.filesystem?.denyWrite)
    const development = sandboxConfig.helperPaths(place.arch)
    expect(denied).toContain(development.packageDir)
    expect(denied).not.toContain(place.root)
    expect(denied).not.toContain(place.resources)
    expect(helpers).toEqual(development)
    expect(JSON.stringify(session)).not.toContain(place.resources)
  })
})
