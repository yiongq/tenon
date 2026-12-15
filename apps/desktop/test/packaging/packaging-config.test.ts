/**
 * docs/features/packaging/spec.md §安装包怎么打 read off `apps/desktop/electron-builder.yml` (parsed
 * with `yaml`), `apps/desktop/package.json` and `pnpm-workspace.yaml`: the values the spec names, as
 * the first line of defence for what the smoke can only see on a built package, in CI after a tag.
 * 验收 5 (the package.json keeps its name and has no productName: 规矩 1), 验收 12 (the three fuses),
 * 验收 2 and 4 (the file names, the signing, the depends list) and 验收 3 and 6 (what is copied next
 * to the asar).
 *
 * None of these files has its final form yet, so the cases start red with "does not exist yet" or with
 * the value that is not there. Every expected value is a literal from the spec.
 */
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import {
  desktopPackageJson,
  list,
  readRepoText,
  readRepoYaml,
  rec,
  REPO_ROOT,
  strings,
} from '../support/packaging.js'
import type { Rec } from '../support/packaging.js'

const BUILDER = 'apps/desktop/electron-builder.yml'

function config(): Rec {
  return rec(readRepoYaml(BUILDER), BUILDER)
}

/** electron-builder's file-name templates, which are not template strings of ours. */
const ARTIFACT_NAME = ['tenon_', '${version}', '_', '${arch}', '.', '${ext}'].join('')

/** The nine packages electron-builder 26.18.0 puts in a deb by default (E20), and the three the sandbox needs. */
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

/** Every `extraResources` entry that applies to a platform: the file-wide ones and that platform's. */
function extraResources(platform: 'mac' | 'linux'): { from: string; to: string }[] {
  const flow = config()
  const entries = [
    ...list(flow['extraResources'], 'extraResources'),
    ...list(rec(flow[platform], platform)['extraResources'], `${platform}.extraResources`),
  ]
  return entries.map((entry, index) => {
    // A bare path: copied to the resources folder under its own name.
    if (typeof entry === 'string') return { from: entry, to: '' }
    const one = rec(entry, `extraResources[${index}]`)
    return { from: String(one['from']), to: typeof one['to'] === 'string' ? one['to'] : '' }
  })
}

/** Whether a copy puts a FILE at `destination` in the resources folder (the copy of a folder covers what is in it). */
function lands(entries: { from: string; to: string }[], destination: string): boolean {
  return entries.some(({ from, to }) => {
    const folder = to.replace(/\/$/, '')
    const name = from.split('/').at(-1) ?? ''
    return (
      destination === to ||
      destination === (folder === '' || folder === '.' ? name : `${folder}/${name}`) ||
      (folder !== '' && destination.startsWith(`${folder}/`))
    )
  })
}

it('packaging 验收 5: the desktop package.json keeps its name without productName', () => {
  const pkg = desktopPackageJson()
  expect(pkg['name']).toBe('@tenon-app/desktop')
  expect(pkg).not.toHaveProperty('productName')
  // The name Tenon is given to the installed app by the packaging config, through extraMetadata.
  const flow = config()
  expect(flow['productName']).toBe('Tenon')
  expect(rec(flow['extraMetadata'], 'extraMetadata')['productName']).toBe('Tenon')
})

it('packaging 验收 5: the desktop package.json version is three numeric parts and is no longer the placeholder 0.0.0', () => {
  const version = String(desktopPackageJson()['version'])
  expect(version).toMatch(/^\d+\.\d+\.\d+$/)
  expect(version).not.toBe('0.0.0')
})

it('packaging 工具: electron-builder 26.18.0 and yaml 2.9.1 are pinned exactly in the desktop devDependencies', () => {
  const dev = rec(desktopPackageJson()['devDependencies'], 'devDependencies')
  expect(dev['electron-builder']).toBe('26.18.0')
  expect(dev['yaml']).toBe('2.9.1')
})

it('packaging 工具: kernel and contracts ride in devDependencies, the native modules and the sandbox runtime stay in dependencies', () => {
  const pkg = desktopPackageJson()
  const dependencies = rec(pkg['dependencies'], 'dependencies')
  const dev = rec(pkg['devDependencies'], 'devDependencies')
  for (const bundled of ['@tenon-app/kernel', '@tenon-app/contracts']) {
    expect(dev, `${bundled} in devDependencies`).toHaveProperty(bundled)
    expect(dependencies, `${bundled} not in dependencies`).not.toHaveProperty(bundled)
  }
  for (const external of ['better-sqlite3', '@napi-rs/keyring', '@anthropic-ai/sandbox-runtime']) {
    expect(dependencies, `${external} in dependencies`).toHaveProperty(external)
  }
})

it('packaging 工具: the desktop package.json names the GitHub repository, which a deb needs', () => {
  const repository = desktopPackageJson()['repository']
  const url =
    typeof repository === 'string' ? repository : String(rec(repository, 'repository')['url'])
  expect(url).toMatch(/github\.com[/:]yiongq\/tenon(\.git)?$/)
})

it('packaging 工具: pnpm-workspace keeps strict dependency builds and the empty onlyBuiltDependencies, and ignores electron-winstaller', () => {
  const workspace = rec(readRepoYaml('pnpm-workspace.yaml'), 'pnpm-workspace.yaml')
  expect(workspace['strictDepBuilds']).toBe(true)
  expect(workspace['onlyBuiltDependencies']).toEqual([])
  const ignored = strings(workspace['ignoredBuiltDependencies'], 'ignoredBuiltDependencies')
  // What was there before, and the one build script electron-builder adds (P1).
  for (const name of ['better-sqlite3', 'esbuild', 'lefthook', 'electron-winstaller']) {
    expect(ignored, 'ignoredBuiltDependencies').toContain(name)
  }
})

it('packaging 工具: the config names the app, builds into dist, packs only the bundle in an asar and publishes nothing', () => {
  const flow = config()
  expect(flow['appId']).toBe('com.yiongspace.tenon')
  expect(flow['productName']).toBe('Tenon')
  expect(flow['asar']).toBe(true)
  expect(flow['npmRebuild']).toBe(false)
  expect(flow['publish']).toBeNull()
  expect(rec(flow['directories'], 'directories')['output']).toBe('dist')
  const files = strings(flow['files'], 'files')
  expect(
    files.some((pattern) => pattern === 'out/**' || pattern.startsWith('out/**/')),
    'files has out/**',
  ).toBe(true)
  // Not a narrower pattern like out/**/*.js: the window's html, css and fonts are in out/ too.
  expect(files, 'files has out/**/*, word for word').toContain('out/**/*')
  expect(files, 'files has package.json').toContain('package.json')
  // sandbox-runtime's vendor folder stays out of the asar: the helpers ride beside it (E1).
  expect(
    files.some((pattern) => pattern.startsWith('!') && pattern.includes('sandbox-runtime/vendor')),
    'files leaves out sandbox-runtime/vendor',
  ).toBe(true)
})

it('packaging 验收 12: electronFuses turns off runAsNode, NODE_OPTIONS and the inspect arguments, and sets nothing else', () => {
  const fuses = rec(config()['electronFuses'], 'electronFuses')
  expect(fuses).toEqual({
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
  })
})

it('packaging 验收 2: the macOS target is an arm64 zip named with the version, signed ad hoc with the hardened runtime', () => {
  const mac = rec(config()['mac'], 'mac')
  expect(mac['artifactName']).toBe(ARTIFACT_NAME)
  expect(mac['identity']).toBe('-')
  expect(mac['hardenedRuntime']).toBe(true)
  const targets = list(mac['target'], 'mac.target').map((target) =>
    typeof target === 'string' ? { target, arch: [] } : rec(target, 'mac.target[]'),
  )
  expect(targets.map((one) => one['target'])).toEqual(['zip'])
  expect(strings((targets[0] as Rec)['arch'], 'mac.target[0].arch')).toEqual(['arm64'])
  // The installed app is not notarized: nothing asks for it.
  expect(mac).not.toHaveProperty('notarize')
})

it('packaging 验收 4: the Linux target is an x64 deb called tenon whose depends list holds all twelve packages', () => {
  const flow = config()
  const linux = rec(flow['linux'], 'linux')
  const deb = rec(flow['deb'], 'deb')
  expect(linux['artifactName']).toBe(ARTIFACT_NAME)
  expect(linux['executableName']).toBe('tenon')
  // `dpkg -L tenon` and the Depends of the smoke ask for this name (验收 4).
  expect(deb['packageName']).toBe('tenon')
  expect(linux['maintainer'] ?? deb['maintainer']).toBe(
    'yiongq <11135932+yiongq@users.noreply.github.com>',
  )
  const targets = list(linux['target'], 'linux.target').map((target) =>
    typeof target === 'string' ? { target, arch: [] } : rec(target, 'linux.target[]'),
  )
  expect(targets.map((one) => one['target'])).toEqual(['deb'])
  expect(strings((targets[0] as Rec)['arch'], 'linux.target[0].arch')).toEqual(['x64'])
  // Writing `depends` replaces electron-builder's own list as a whole (E20): all twelve are written.
  expect(strings(deb['depends'], 'deb.depends').toSorted()).toEqual([...DEB_DEPENDS].toSorted())
  // The desktop entry is the one electron-builder writes; nothing in the config adds --no-sandbox.
  expect(JSON.stringify(flow)).not.toContain('--no-sandbox')
})

it('packaging 验收 3: the two sandbox helpers are copied next to the asar on both platforms, and the licenses with them', () => {
  const arch = { mac: 'arm64', linux: 'x64' } as const
  for (const platform of ['mac', 'linux'] as const) {
    const entries = extraResources(platform)
    const seccomp = `sandbox/seccomp/${arch[platform]}/apply-seccomp`
    const jar = 'sandbox/java-proxy-agent/srt-proxy-agent.jar'
    expect(lands(entries, seccomp), `${platform}: a copy puts ${seccomp} there`).toBe(true)
    expect(lands(entries, jar), `${platform}: a copy puts ${jar} there`).toBe(true)
    // ... and they come from the pinned sandbox-runtime, the folder of this platform's architecture.
    const vendor = 'node_modules/@anthropic-ai/sandbox-runtime/vendor/'
    const sources = entries.map(({ from }) => from)
    expect(
      sources.some((from) => from.includes(`${vendor}seccomp/${arch[platform]}`)),
      `${platform}: the apply-seccomp copy comes from ${vendor}seccomp/${arch[platform]}`,
    ).toBe(true)
    expect(
      sources.some((from) => from.includes(`${vendor}java-proxy-agent`)),
      `${platform}: the jar copy comes from ${vendor}java-proxy-agent`,
    ).toBe(true)
  }
})

it('packaging 验收 6: LICENSE, NOTICE and licenses/OFL-1.1.txt are copied into the resources folder on both platforms', () => {
  for (const platform of ['mac', 'linux'] as const) {
    const entries = extraResources(platform)
    expect(lands(entries, 'LICENSE'), `${platform}: LICENSE`).toBe(true)
    expect(lands(entries, 'NOTICE'), `${platform}: NOTICE`).toBe(true)
    expect(lands(entries, 'licenses/OFL-1.1.txt'), `${platform}: licenses/OFL-1.1.txt`).toBe(true)
    const sources = entries.map(({ from }) => from)
    expect(
      sources.some((from) => from.endsWith('LICENSE') && !from.includes('node_modules')),
      `${platform}: the repository's LICENSE`,
    ).toBe(true)
    expect(
      sources.some((from) => from.endsWith('resources/licenses/OFL-1.1.txt')),
      `${platform}: apps/desktop/resources/licenses/OFL-1.1.txt`,
    ).toBe(true)
  }
})

it('packaging 验收 3 and 6: every extraResources source is a file or folder that exists, and LICENSE and NOTICE come from the repository root word for word', () => {
  // `from` is relative to apps/desktop, where electron-builder runs.
  const desktop = join(REPO_ROOT, 'apps', 'desktop')
  for (const platform of ['mac', 'linux'] as const) {
    const entries = extraResources(platform)
    expect(entries.length, `${platform}: extraResources`).toBeGreaterThan(0)
    for (const { from } of entries) {
      // The summary of the third-party licenses is made by the build into out/ (third-party-licenses
      // 验收 9): a checkout that has not been built does not have it, and the smoke reads it in the package.
      if (from === 'out/licenses/THIRD-PARTY-LICENSES.txt') continue
      expect(existsSync(resolve(desktop, from)), `${platform}: ${from} exists`).toBe(true)
    }
    const sources = entries.map(({ from }) => from)
    expect(sources, `${platform}: LICENSE source`).toContain('../../LICENSE')
    expect(sources, `${platform}: NOTICE source`).toContain('../../NOTICE')
    expect(sources, `${platform}: OFL source`).toContain('resources/licenses/OFL-1.1.txt')
    expect(
      sources.filter((from) => from.endsWith('LICENSE') || from.endsWith('NOTICE')),
      `${platform}: no other LICENSE or NOTICE source`,
    ).toEqual(['../../LICENSE', '../../NOTICE'])
  }
})

it('packaging 工具: the copyright line of the config is the second line of NOTICE, word for word', () => {
  // electron-builder writes `Copyright © <year> <productName>` when none is given, and the mac
  // About window shows it (E8, P7): the owner's line has to be set.
  const copyright = 'Copyright 2026 Yiong (yiongq)'
  expect(config()['copyright']).toBe(copyright)
  expect(readRepoText('NOTICE').split('\n')[1]).toBe(copyright)
})

it('packaging 验收 8: the release notes template the draft reads exists and is not empty', () => {
  expect(readRepoText('apps/desktop/packaging/release-notes.md').trim().length).toBeGreaterThan(0)
})

it('reply-parts 复现：两个安装包都随附 OpenAI 图标的完整 MIT 许可', () => {
  const source = 'resources/licenses/MIT-OpenAI.txt'
  const license = readRepoText(`apps/desktop/${source}`)
  expect(license).toBe(readRepoText('docs/ux/design-system/ICONS-LICENSE'))
  expect(readRepoText('NOTICE')).toContain('licenses/MIT-OpenAI.txt')
  expect(license).toContain('Copyright 2025 OpenAI')
  expect(license).toContain('Permission is hereby granted, free of charge')
  expect(license.trim()).toMatch(/OTHER DEALINGS IN THE\s+SOFTWARE\.$/)
  for (const platform of ['mac', 'linux'] as const) {
    expect(extraResources(platform)).toContainEqual({
      from: source,
      to: 'licenses/MIT-OpenAI.txt',
    })
  }
})
