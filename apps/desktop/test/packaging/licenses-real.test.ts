/**
 * docs/features/third-party-licenses/spec.md, the real repository: the installed
 * `@modelcontextprotocol/client@2.3.1` (验收 7), the hand-written supplement
 * `apps/desktop/packaging/third-party/supplement.json` and its text files (验收 10, 14), and the
 * style sheets of the app (验收 13).
 *
 * Nothing here runs `run`: that needs the manifests the three builds write, and a build is not made
 * by a unit test. What the supplement says is checked against the spec's own words (§验收标准 10 and
 * 14), with every name, version, host, license and approval written out as a literal below; the
 * versions that are not the spec's own (the desktop package.json's) are read from it, so that a
 * version bump of better-sqlite3 or Electron does not need a change here.
 *
 * The files do not exist before the work on them starts: the cases start red with "does not exist yet".
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { generatorModule, policyModule, THIRD_PARTY_DIR } from '../support/licenses.js'
import type { PnpmNodeShape, SupplementShape } from '../support/licenses.js'
import { readRepoJson, readRepoText, rec, repoPath } from '../support/packaging.js'

// ---------------------------------------------------------------------------------------------
// What the cases read

const SUPPLEMENT_FILE = join(THIRD_PARTY_DIR, 'supplement.json')

function supplement(): SupplementShape[] {
  if (!existsSync(SUPPLEMENT_FILE)) throw new Error(`${SUPPLEMENT_FILE} does not exist yet`)
  const parsed = JSON.parse(readFileSync(SUPPLEMENT_FILE, 'utf8')) as unknown
  if (!Array.isArray(parsed)) throw new Error('supplement.json should be a list')
  return parsed as SupplementShape[]
}

function entry(name: string, kind: SupplementShape['kind']): SupplementShape {
  const found = supplement().filter((one) => one.name === name && one.kind === kind)
  expect(found, `exactly one ${kind} entry ${name}`).toHaveLength(1)
  return found[0] as SupplementShape
}

function desktopVersions(): Record<string, string> {
  const pkg = rec(readRepoJson('apps/desktop/package.json'), 'apps/desktop/package.json')
  const versions: Record<string, string> = {}
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, version] of Object.entries(rec(pkg[field], field)))
      versions[name] = String(version)
  }
  return versions
}

/** A text file of an entry: under `third-party/texts/`, or (a `text` that says `texts/…`) under `third-party/`. */
function textFile(name: string): string | null {
  for (const file of [join(THIRD_PARTY_DIR, 'texts', name), join(THIRD_PARTY_DIR, name)]) {
    if (existsSync(file) && statSync(file).isFile()) return file
  }
  return null
}

function filesBelow(folder: string): string[] {
  const found: string[] = []
  for (const name of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, name.name)
    if (name.isDirectory()) found.push(...filesBelow(path))
    else if (name.isFile()) found.push(path)
  }
  return found
}

// ---------------------------------------------------------------------------------------------
// 验收 6: the real `pnpm list` tree

/** The package.json in `dir`, or null when the folder is not on this machine. */
function manifestIn(dir: string): { name?: string; version?: string; private?: boolean } | null {
  const file = join(dir, 'package.json')
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as { name?: string; version?: string })
    : null
}

it('third-party-licenses 验收 6: collectExternals on the real pnpm list tree finds every package the tree names, the ones behind a deduped placeholder too', async () => {
  const { collectExternals } = await generatorModule()
  const tree = JSON.parse(
    execFileSync('pnpm', ['list', '--prod', '--json', '--depth', 'Infinity'], {
      cwd: repoPath('apps/desktop'),
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  ) as PnpmNodeShape[]
  // The oracle: every node of the JSON along dependencies and optionalDependencies, with no
  // "seen" set, so that a placeholder and the full node behind it are both read. A folder that is
  // not on this machine (an optional package of another platform) and a private package are not
  // packages of the app, the same as in `collectExternals`.
  const named = new Set<string>()
  const visit = (node: PnpmNodeShape): void => {
    const manifest = manifestIn(node.path)
    if (manifest === null) return
    if (manifest.private !== true)
      named.add(`${manifest.name ?? node.name}@${manifest.version ?? node.version}`)
    for (const children of [node.dependencies, node.optionalDependencies]) {
      for (const child of Object.values(children ?? {})) visit(child)
    }
  }
  for (const root of tree) {
    for (const children of [root.dependencies, root.optionalDependencies]) {
      for (const child of Object.values(children ?? {})) visit(child)
    }
  }
  const found = collectExternals(tree, manifestIn)
  expect(found.length, 'the packages of the app that pnpm lists').toBeGreaterThan(10)
  expect(found.map((one) => `${one.name}@${one.version}`).toSorted()).toEqual([...named].toSorted())
}, 60_000)

// ---------------------------------------------------------------------------------------------
// 验收 7: the installed @modelcontextprotocol/client

const CLIENT = '@modelcontextprotocol/client@2.3.1'
const CLIENT_FOLDER = repoPath(
  'node_modules/.pnpm/@modelcontextprotocol+client@2.3.1/node_modules/@modelcontextprotocol/client',
)

/** The six packages the client's dist has inlined, and the one the main build lists anyway. */
const INLINED_IN_CLIENT: Readonly<Record<string, string>> = {
  'ajv@8.18.0': CLIENT,
  'ajv-formats@3.0.1': CLIENT,
  'fast-uri@3.1.0': CLIENT,
  'fast-deep-equal@3.1.3': CLIENT,
  'json-schema-traverse@1.0.0': CLIENT,
  'content-type@1.0.5': CLIENT,
}

it('third-party-licenses 验收 7: findInlined on the installed @modelcontextprotocol/client@2.3.1 finds the six inlined packages and @cfworker/json-schema@4.1.1, all in it', async () => {
  const { findInlined } = await generatorModule()
  expect(existsSync(CLIENT_FOLDER), 'the client is installed').toBe(true)
  // Every file of the package, not only the code: the .d.ts and .map files name more packages (jose,
  // json-schema-typed) that the dist does not inline.
  const files = filesBelow(CLIENT_FOLDER).map((path) => ({
    path,
    text: readFileSync(path, 'utf8'),
  }))
  expect(files.length, 'files of the client').toBeGreaterThan(10)
  const found = findInlined(files)
  expect(Object.fromEntries(found)).toEqual({
    ...INLINED_IN_CLIENT,
    '@cfworker/json-schema@4.1.1': CLIENT,
  })
})

it('third-party-licenses 验收 7: the supplement has exactly the six inlined entries of the client, each with the client as its host and a text file', () => {
  const inlined = supplement().filter((one) => one.kind === 'inlined')
  const written = Object.fromEntries(
    inlined.map((one) => [`${one.name}@${String(one.version)}`, one.host]),
  )
  expect(written).toEqual(INLINED_IN_CLIENT)
  expect(inlined, 'one entry for each').toHaveLength(6)
  for (const one of inlined) {
    expect(one.text, `${one.name}: text`).toEqual(expect.any(String))
    expect(
      textFile(String(one.text)),
      `${one.name}: the text file ${String(one.text)}`,
    ).not.toBeNull()
    expect(one.platforms, `${one.name}: no platforms`).toBeUndefined()
  }
})

// ---------------------------------------------------------------------------------------------
// 验收 10: the real supplement

it('third-party-licenses 验收 10: every text file a supplement entry names is there and is not empty', () => {
  const named = supplement().filter((one) => one.text !== undefined)
  expect(named.length, 'entries with a text file').toBeGreaterThan(0)
  for (const one of named) {
    const file = textFile(String(one.text))
    expect(file, `${one.name}: ${String(one.text)} exists`).not.toBeNull()
    expect(
      readFileSync(file ?? '', 'utf8').trim().length,
      `${one.name}: ${String(one.text)} is not empty`,
    ).toBeGreaterThan(0)
  }
})

it('third-party-licenses 验收 10: glibc 2.39 is an entry of every platform, hosted by @anthropic-ai/sandbox-runtime@0.0.79, with where and source', () => {
  const glibc = entry('glibc', 'native')
  expect(glibc.version).toBe('2.39')
  expect(glibc.host).toBe('@anthropic-ai/sandbox-runtime@0.0.79')
  expect(glibc.platforms, 'no platforms: both').toBeUndefined()
  expect(glibc.where).toBe('sandbox/seccomp/<arch>/apply-seccomp')
  expect(glibc.license).toBe('LGPL-2.1-or-later')
  expect(glibc.source, 'source').toEqual(expect.stringMatching(/^https?:\/\/\S+$/u))
  expect(glibc.text, 'text').toEqual(expect.any(String))
})

it('third-party-licenses 验收 10: sqlite 3.53.4 is an entry hosted by better-sqlite3 of the version in the desktop package.json, with a source', () => {
  const sqlite = entry('sqlite', 'native')
  expect(sqlite.version).toBe('3.53.4')
  expect(sqlite.host).toBe(`better-sqlite3@${desktopVersions()['better-sqlite3']}`)
  expect(sqlite.license).toBe('blessing')
  expect(sqlite.source, 'source').toEqual(expect.stringMatching(/^https?:\/\/\S+$/u))
})

it('third-party-licenses 验收 10: the keychain module has one native entry for each release platform, hosted by that platform package, with its Rust crates', () => {
  // The crates of the entries are those of keyring 2.1.0 (evidence 2.2): a new version means a new list.
  expect(desktopVersions()['@napi-rs/keyring']).toBe('2.1.0')
  for (const [host, platform] of [
    ['@napi-rs/keyring-darwin-arm64@2.1.0', 'macOS arm64'],
    ['@napi-rs/keyring-linux-x64-gnu@2.1.0', 'Linux x64'],
  ] as const) {
    const found = supplement().filter((one) => one.kind === 'native' && one.host === host)
    expect(found, `one native entry hosted by ${host}`).toHaveLength(1)
    const crates = found[0]?.crates ?? []
    expect(found[0]?.platforms, `${host}: platforms`).toEqual([platform])
    expect(crates.length, `${host}: crates`).toBeGreaterThan(0)
    const seen = new Set<string>()
    for (const crate of crates) {
      expect(crate.name, `${host}: crate name`).toEqual(expect.stringMatching(/^[A-Za-z0-9_-]+$/u))
      expect(crate.version, `${crate.name}: version`).toEqual(
        expect.stringMatching(/^\d+\.\d+\.\d+/u),
      )
      expect(crate.license, `${crate.name}: license`).toEqual(expect.any(String))
      expect(
        crate.inferred === undefined || crate.inferred === true,
        `${crate.name}: inferred is true or absent`,
      ).toBe(true)
      expect(
        seen.has(`${crate.name}@${crate.version}`),
        `${host}: ${crate.name}@${crate.version} once`,
      ).toBe(false)
      seen.add(`${crate.name}@${crate.version}`)
    }
  }
})

it('third-party-licenses 验收 10: the Rust crates of each keychain entry include the standard library group the .node files carry, with the versions the binaries show', () => {
  // evidence 2.2: the `/rust/deps/<名>-<版本>/` paths in both binaries give the versions of what the
  // standard library vendors; the standard library itself has no crate version, and its version is the
  // toolchain's: both binaries carry the commit of the rustc 1.98.1 release, so it is marked inferred.
  const vendored = [
    ['addr2line', '0.25.1', 'Apache-2.0 OR MIT'],
    ['gimli', '0.32.3', 'MIT OR Apache-2.0'],
    ['hashbrown', '0.17.1', 'MIT OR Apache-2.0'],
    ['rustc-demangle', '0.1.27', 'MIT OR Apache-2.0'],
  ] as const
  const standard = ['alloc', 'core', 'std'] as const
  for (const [host, own] of [
    ['@napi-rs/keyring-darwin-arm64@2.1.0', ['object', '0.37.3', 'Apache-2.0 OR MIT']],
    ['@napi-rs/keyring-linux-x64-gnu@2.1.0', ['miniz_oxide', '0.8.9', 'MIT OR Zlib OR Apache-2.0']],
  ] as const) {
    const found = supplement().find((one) => one.kind === 'native' && one.host === host)
    const crates = found?.crates ?? []
    const crate = (name: string, version: string): (typeof crates)[number] | undefined =>
      crates.find((one) => one.name === name && one.version === version)
    for (const [name, version, license] of [...vendored, own]) {
      expect(crate(name, version)?.license, `${host}: ${name}@${version}`).toBe(license)
      expect(
        crate(name, version)?.inferred,
        `${host}: ${name}@${version} is read from the path`,
      ).toBe(undefined)
    }
    for (const name of standard) {
      expect(crate(name, '1.98.1')?.license, `${host}: ${name}@1.98.1`).toBe('MIT OR Apache-2.0')
      expect(crate(name, '1.98.1')?.inferred, `${host}: ${name}@1.98.1 is inferred`).toBe(true)
    }
  }
})

it('third-party-licenses 验收 10: libdbus is hosted by the Linux package that has the .node, and says its place by that, not by a where', () => {
  const libdbus = entry('libdbus', 'native')
  expect(libdbus.host).toBe('@napi-rs/keyring-linux-x64-gnu@2.1.0')
  expect(libdbus.where, 'where').toBeUndefined()
})

it('third-party-licenses 验收 10: libdbus 1.14.4 is an entry of Linux x64 only, chooses AFL-2.1, has the AFL-2.1 text and a source', () => {
  const libdbus = entry('libdbus', 'native')
  expect(libdbus.version).toBe('1.14.4')
  expect(libdbus.platforms).toEqual(['Linux x64'])
  expect(libdbus.license).toBe('AFL-2.1 OR GPL-2.0-or-later')
  expect(libdbus.choose).toBe('AFL-2.1')
  expect(libdbus.host, 'host').toEqual(expect.any(String))
  expect(libdbus.source, 'source').toEqual(expect.stringMatching(/^https?:\/\/\S+$/u))
  const file = textFile(String(libdbus.text))
  expect(file, 'its text file').not.toBeNull()
  const text = readFileSync(file ?? '', 'utf8')
  expect(text).toContain('Academic Free License')
  expect(text).toMatch(/v\.\s*2\.1/u)
})

it('third-party-licenses 验收 10: electron, chromium and ffmpeg are entries of the installed Electron, pointing at the two files Electron ships', () => {
  const electronVersion = desktopVersions()['electron']
  const host = `electron@${electronVersion}`
  const electron = entry('electron', 'electron')
  const chromium = entry('chromium', 'electron')
  const ffmpeg = entry('ffmpeg', 'electron')
  expect(electron.version).toBe(electronVersion)
  expect(chromium.version).toBe(`electron-${electronVersion}`)
  expect(ffmpeg.version).toBe(`electron-${electronVersion}`)
  for (const one of [electron, chromium, ffmpeg]) {
    expect(one.host, `${one.name}: host`).toBe(host)
    expect(one.platforms, `${one.name}: both platforms`).toBeUndefined()
    expect(one.text, `${one.name}: see, no text of its own`).toBeUndefined()
  }
  expect(electron.license).toBe('MIT')
  expect(chromium.license).toBe('LicenseRef-Chromium')
  expect(ffmpeg.license).toBe('LGPL-2.1-or-later')
  expect(electron.see).toEqual({ darwin: 'LICENSE.electron.txt', linux: '../LICENSE.electron.txt' })
  expect(chromium.see).toEqual({
    darwin: 'LICENSES.chromium.html',
    linux: '../LICENSES.chromium.html',
  })
  expect(ffmpeg.see).toEqual({
    darwin: 'LICENSES.chromium.html',
    linux: '../LICENSES.chromium.html',
  })
})

const FONTS = [
  '@fontsource-variable/inter',
  '@fontsource-variable/source-code-pro',
  '@fontsource-variable/source-serif-4',
] as const

it("third-party-licenses 验收 10: the three font packages are font entries that have only see: 'licenses/OFL-1.1.txt'", () => {
  const fonts = supplement().filter((one) => one.kind === 'font')
  expect(fonts.map((one) => one.name).toSorted()).toEqual([...FONTS])
  for (const font of fonts) {
    expect(font.see, `${font.name}: see`).toBe('licenses/OFL-1.1.txt')
    expect(font.license, `${font.name}: license`).toBe('OFL-1.1')
    // Nothing else: no text of the package's own LICENSE, no version (the installed package's is read).
    expect(Object.keys(font).toSorted(), `${font.name}: its fields`).toEqual([
      'approvedBy',
      'kind',
      'license',
      'name',
      'see',
    ])
  }
})

// ---------------------------------------------------------------------------------------------
// 验收 14: the real supplement's approvals and crate licenses

it('third-party-licenses 验收 14: every real entry whose license does not pass chooseLicense has an approvedBy, written third-party-licenses D<N> (fonts: packaging §安装包怎么打)', async () => {
  const { chooseLicense } = await policyModule()
  const entries = supplement()
  // Every one whose license is not chosen by chooseLicense has an approvedBy ...
  const unapproved = entries
    .filter((one) => chooseLicense(one.license) === null && typeof one.approvedBy !== 'string')
    .map((one) => `${one.name}: ${one.license}`)
  expect(unapproved, 'entries that need an approvedBy and have none').toEqual([])
  // ... and every approvedBy that is written names a decision of this spec or the packaging spec.
  for (const one of entries.filter((entry_) => entry_.approvedBy !== undefined)) {
    expect(one.approvedBy, `${one.name}: approvedBy`).toMatch(
      /^(?:third-party-licenses D\d+|packaging §安装包怎么打)$/u,
    )
  }
})

it('third-party-licenses 验收 14: the approvals name the decisions: glibc D4, chromium D3, ffmpeg D7, sqlite D8, libdbus D9, the fonts packaging §安装包怎么打', () => {
  expect(entry('glibc', 'native').approvedBy).toBe('third-party-licenses D4')
  expect(entry('chromium', 'electron').approvedBy).toBe('third-party-licenses D3')
  expect(entry('ffmpeg', 'electron').approvedBy).toBe('third-party-licenses D7')
  expect(entry('sqlite', 'native').approvedBy).toBe('third-party-licenses D8')
  expect(entry('libdbus', 'native').approvedBy).toBe('third-party-licenses D9')
  for (const name of FONTS)
    expect(entry(name, 'font').approvedBy, `${name}: approvedBy`).toBe('packaging §安装包怎么打')
})

it('third-party-licenses 验收 14: every Rust crate of the real supplement has a license that passes chooseLicense, and the standard text of the one in use is in spdx/', async () => {
  const { chooseLicense } = await policyModule()
  const withCrates = supplement().filter((one) => one.crates !== undefined)
  expect(withCrates.length, 'entries with crates').toBeGreaterThanOrEqual(2)
  for (const one of withCrates) {
    for (const crate of one.crates ?? []) {
      const chosen = chooseLicense(crate.license)
      expect(chosen, `${crate.name}@${crate.version}: ${crate.license}`).not.toBeNull()
      // The license in use, cut into the ids of its AND branches, without a WITH exception.
      const ids = String(chosen)
        .replace(/ \(declared: .*\)$/u, '')
        .split(/\s+AND\s+/u)
        .map((branch) =>
          branch
            .replace(/\s+WITH\s+.*$/u, '')
            .replace(/[()]/gu, '')
            .trim(),
        )
      for (const id of ids) {
        const file = join(THIRD_PARTY_DIR, 'spdx', `${id}.txt`)
        expect(existsSync(file), `${crate.name}: spdx/${id}.txt`).toBe(true)
        expect(
          readFileSync(file, 'utf8').trim().length,
          `spdx/${id}.txt is not empty`,
        ).toBeGreaterThan(0)
      }
    }
  }
})

// ---------------------------------------------------------------------------------------------
// 验收 13: the style sheets of the app

/** `text` without its block comments. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//gu, '')
}

/** The first segment of a bare package name (two when it starts with @), or null for a path, fragment or address. */
function barePackage(reference: string): string | null {
  const value = reference.trim()
  if (value === '' || /^[./#]/u.test(value) || /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(value)) return null
  const segments = value.split('/')
  return value.startsWith('@') ? segments.slice(0, 2).join('/') : (segments[0] ?? null)
}

it('third-party-licenses 验收 13: the style sheets of the app take tailwindcss, tw-animate-css, shadcn and the three @fontsource-variable fonts, which are the css and font entries of the supplement', () => {
  const sheets = filesBelow(repoPath('apps/desktop/src')).filter((path) => path.endsWith('.css'))
  expect(sheets.length, 'style sheets').toBeGreaterThan(0)
  const found = new Set<string>()
  for (const sheet of sheets) {
    const text = withoutComments(readFileSync(sheet, 'utf8'))
    const references = [
      ...[...text.matchAll(/@import\s+(?:url\(\s*)?(['"])([^'"]+)\1/gu)].map((m) => m[2] ?? ''),
      ...[...text.matchAll(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/gu)].map((m) => m[2] ?? ''),
    ]
    for (const reference of references) {
      const name = barePackage(reference)
      if (name !== null) found.add(name)
    }
  }
  expect([...found].toSorted()).toEqual([
    '@fontsource-variable/inter',
    '@fontsource-variable/source-code-pro',
    '@fontsource-variable/source-serif-4',
    'shadcn',
    'tailwindcss',
    'tw-animate-css',
  ])
  const written = supplement()
    .filter((one) => one.kind === 'css' || one.kind === 'font')
    .map((one) => one.name)
    .toSorted()
  expect(written).toEqual([...found].toSorted())
  expect(
    supplement()
      .filter((one) => one.kind === 'css')
      .map((one) => one.name)
      .toSorted(),
  ).toEqual(['shadcn', 'tailwindcss', 'tw-animate-css'])
  // The version of such an entry is the installed package's: it does not write one.
  for (const one of supplement().filter((entry_) => entry_.kind === 'css')) {
    expect(one.version, `${one.name}: no version of its own`).toBeUndefined()
  }
  // The comment in theme.css names `@import 'shadcn/tailwind.css'` as well as importing it for real: both
  // are the same name, and a comment alone would not have made the entry (the fixture cases cover that).
  expect(readRepoText('apps/desktop/src/styles/theme.css')).toContain(
    "@import 'shadcn/tailwind.css'",
  )
})
