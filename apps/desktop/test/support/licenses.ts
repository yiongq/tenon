/**
 * What the third-party-licenses tests (docs/features/third-party-licenses/spec.md) share:
 *
 * - the two modules under test, `apps/desktop/packaging/license-policy.mjs` and
 *   `third-party-licenses.mjs`. They are plain JavaScript with no declaration file and do not exist
 *   before the work on them starts, so they are imported by a path held in a variable: this file
 *   compiles either way, and a missing module fails the cases (not the type check);
 * - the shapes of the spec's §接口, written here only as far as the tests need them;
 * - the reading of a summary file (§汇总的格式): the first line, the index rows, the numbered texts;
 * - the folder `run` is given: a small, hand-written fixture of a desktop folder inside a repository
 *   (the manifests the plugin would have written, the installed packages, the hand-written
 *   supplement, the style sheets), built fresh in a temporary folder for each case.
 *
 * Every expected value in the cases that use these is a literal from the spec.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { repoPath } from './packaging.js'

export const POLICY_FILE = repoPath('apps/desktop/packaging/license-policy.mjs')
export const GENERATOR_FILE = repoPath('apps/desktop/packaging/third-party-licenses.mjs')
export const THIRD_PARTY_DIR = repoPath('apps/desktop/packaging/third-party')

// ---------------------------------------------------------------------------------------------
// The shapes of the spec's §接口

export type Target = 'main' | 'preload' | 'renderer'

/** `Entry` of a manifest. `author` is `unknown` so that a case can hand in the object form too. */
export interface EntryShape {
  name: string
  version: string
  license: string | null
  licenseText: string | null
  noticeText: string | null
  author: unknown
  repository: string | null
}

export interface PnpmNodeShape {
  name: string
  version: string
  path: string
  dependencies?: Record<string, PnpmNodeShape>
  optionalDependencies?: Record<string, PnpmNodeShape>
  /** Not followed by `collectExternals`: only `dependencies` and `optionalDependencies` are. */
  devDependencies?: Record<string, PnpmNodeShape>
  peerDependencies?: Record<string, PnpmNodeShape>
  /** pnpm 10.29.3 and later print a subtree once; every later occurrence is a childless `deduped`. */
  deduped?: true
  dedupedDependenciesCount?: number
}

export interface PackageRefShape {
  name: string
  version: string
  dir: string
}

export interface CrateShape {
  name: string
  version: string
  license: string
  inferred?: true
}

export type WhereShape = string | { darwin: string; linux: string }

export interface SupplementShape {
  kind: 'inlined' | 'css' | 'font' | 'native' | 'electron'
  name: string
  version?: string
  license: string
  approvedBy?: string
  choose?: string
  crates?: CrateShape[]
  host?: string
  platforms?: string[]
  text?: string
  see?: WhereShape
  where?: WhereShape
  source?: string
}

export interface SummaryInputShape {
  version: string
  platform: string
  bundled: EntryShape[]
  external: EntryShape[]
  supplement: (SupplementShape & { version: string; licenseText: string | null })[]
  spdxText: (id: string) => string | null
}

export interface RunOptions {
  desktopDir: string
  platform: string
  arch: string
  tree: PnpmNodeShape[]
}

export interface PolicyModule {
  ALLOWED_LICENSES: readonly string[]
  chooseLicense: (expr: string | null) => string | null
  licensePlugin: (target: Target, dir?: string) => unknown
}

export interface GeneratorModule {
  collectExternals: (
    tree: PnpmNodeShape[],
    readPackageJson: (dir: string) => object | null,
  ) => PackageRefShape[]
  findInlined: (files: Iterable<{ path: string; text: string }>) => Map<string, string>
  renderSummary: (input: SummaryInputShape) => string
  run: (options: RunOptions) => void
}

async function importModule(file: string): Promise<Record<string, unknown>> {
  if (!existsSync(file)) throw new Error(`${file} does not exist yet`)
  return (await import(/* @vite-ignore */ pathToFileURL(file).href)) as Record<string, unknown>
}

function exported<T>(module: Record<string, unknown>, file: string, name: string): T {
  if (module[name] === undefined) throw new Error(`${file} does not export ${name}`)
  return module[name] as T
}

/** `license-policy.mjs`, with every export the spec lists checked to be there. */
export async function policyModule(): Promise<PolicyModule> {
  const module = await importModule(POLICY_FILE)
  return {
    ALLOWED_LICENSES: exported(module, POLICY_FILE, 'ALLOWED_LICENSES'),
    chooseLicense: exported(module, POLICY_FILE, 'chooseLicense'),
    licensePlugin: exported(module, POLICY_FILE, 'licensePlugin'),
  }
}

/** `third-party-licenses.mjs`, with every export the spec lists checked to be there. */
export async function generatorModule(): Promise<GeneratorModule> {
  const module = await importModule(GENERATOR_FILE)
  return {
    collectExternals: exported(module, GENERATOR_FILE, 'collectExternals'),
    findInlined: exported(module, GENERATOR_FILE, 'findInlined'),
    renderSummary: exported(module, GENERATOR_FILE, 'renderSummary'),
    run: exported(module, GENERATOR_FILE, 'run'),
  }
}

// ---------------------------------------------------------------------------------------------
// Reading a summary (§汇总的格式)

export interface SummaryRow {
  /** The whole line. */
  readonly line: string
  /** `<名>@<版本>`. */
  readonly key: string
  /** The license in use (the second column). */
  readonly license: string
  /** Where it is in the package (the third column). */
  readonly where: string
  /** `text <N>`, `text <N>, notice <M>` or `see <path>` (the fourth column). */
  readonly fullText: string
  /** What follows the fourth column: `source <位置>`, `version inferred`. */
  readonly extra: readonly string[]
}

export interface ParsedSummary {
  readonly lines: readonly string[]
  readonly first: string
  readonly rows: readonly SummaryRow[]
  /** The numbered texts: `-- text <N> --` and what is under it, without blank lines around it. */
  readonly texts: ReadonlyMap<number, string>
  /** The numbers in the order the texts are in the file. */
  readonly textOrder: readonly number[]
}

/** Line feeds only, no white space at a line's end, no blank line at either end of the text. */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/gu, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/^\n+/u, '')
    .replace(/\n+$/u, '')
}

/** The summary cut into its first line, the rows of `== Index ==` and the texts of `== Texts ==`. */
export function parseSummary(text: string): ParsedSummary {
  const lines = text.split('\n')
  const indexAt = lines.indexOf('== Index ==')
  const textsAt = lines.indexOf('== Texts ==')
  if (indexAt < 0) throw new Error('the summary has no "== Index ==" line')
  if (textsAt < indexAt) throw new Error('the summary has no "== Texts ==" line after the index')
  const rows = lines
    .slice(indexAt + 1, textsAt)
    .filter((line) => line.trim() !== '')
    .map((line): SummaryRow => {
      const [key = '', license = '', where = '', fullText = '', ...extra] = line.split(' | ')
      return { line, key, license, where, fullText, extra }
    })
  const texts = new Map<number, string>()
  const textOrder: number[] = []
  let current: { number: number; body: string[] } | null = null
  const close = (): void => {
    if (current !== null) texts.set(current.number, normalizeText(current.body.join('\n')))
  }
  for (const line of lines.slice(textsAt + 1)) {
    const header = /^-- text (\d+) --$/u.exec(line)
    if (header !== null) {
      close()
      current = { number: Number(header[1]), body: [] }
      textOrder.push(current.number)
    } else if (current !== null) {
      current.body.push(line)
    }
  }
  close()
  return { lines, first: lines[0] ?? '', rows, texts, textOrder }
}

/** The numbers a row's `text <N>` / `text <N>, notice <M>` names, in the order written. */
export function textNumbersOf(row: SummaryRow): number[] {
  return [...row.fullText.matchAll(/\b(?:text|notice) (\d+)\b/gu)].map((m) => Number(m[1]))
}

/** The row of `key`, or a thrown message that lists the keys there are. */
export function rowOf(summary: ParsedSummary, key: string): SummaryRow {
  const row = summary.rows.find((one) => one.key === key)
  if (row === undefined) {
    throw new Error(`no row ${key}; rows: ${summary.rows.map((one) => one.key).join(', ')}`)
  }
  return row
}

// ---------------------------------------------------------------------------------------------
// The fixture `run` is given

const tempFolders: string[] = []

/** Removes every fixture folder made since the last call; call it from `afterEach`. */
export function removeFixtures(): void {
  for (const folder of tempFolders.splice(0)) rmSync(folder, { recursive: true, force: true })
}

/** A new empty temporary folder, removed by `removeFixtures`. */
export function makeTempFolder(prefix = 'tenon-licenses-'): string {
  const folder = mkdtempSync(join(tmpdir(), prefix))
  tempFolders.push(folder)
  return folder
}

/** Writes `text` to `file`, making the folders on the way. */
export function writeText(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text, 'utf8')
}

export interface PackageSpec {
  name: string
  version: string
  /** True: a (prod) dependency of the desktop app that `pnpm list` shows, so a package in the app. */
  inTree: boolean
  /** The `license` field of its package.json: `undefined` is `MIT`, `null` leaves the field out. */
  license?: string | null
  /** Other fields of the package.json (`author`, `repository`, …). */
  extraPackageJson?: Record<string, unknown>
  /** The text of its LICENSE file; `undefined` writes one, `null` writes none. */
  licenseFile?: string | null
  /** The text of a NOTICE file, if it has one. */
  noticeFile?: string
  /** Other files of the package, by path inside it. */
  files?: Record<string, string>
}

export interface FixtureSpec {
  /** The version of apps/desktop/package.json. */
  version: string
  /** What the plugin would have written for each build: `<target>.json`. */
  manifests: Record<Target, EntryShape[]>
  /** `<target>.modules.json`: paths relative to the repository root; each file is written. */
  moduleFiles: Record<Target, Record<string, string>>
  /** Packages in `<repo>/node_modules/.pnpm/<dir>/node_modules/<name>/`. */
  packages: PackageSpec[]
  /** Packages found from the desktop folder (`apps/desktop/node_modules/<name>`): version, license. */
  installed: Record<string, { version: string; license: string | null }>
  /** `supplement.json`. */
  supplement: SupplementShape[]
  /** Files of `packaging/third-party/`, by path inside it. */
  thirdParty: Record<string, string>
  /** Style sheets, by path under `apps/desktop/src/`. */
  css: Record<string, string>
}

/**
 * Where a text file named by a supplement entry's `text` is looked for: under `third-party/texts/`
 * (the spec's folder). The same text is also put in `third-party/` itself, so that a `text` that
 * already starts with `texts/` is found too: the spec fixes the folder, not the spelling of the name.
 */
export function bothTextPlaces(name: string, text: string): Record<string, string> {
  return { [`texts/${name}`]: text, [name]: text }
}

const MIT_STANDARD = 'MIT License (the standard SPDX text)\n\nPermission is hereby granted.\n'
const APACHE_STANDARD = 'Apache License 2.0 (the standard SPDX text)\n\nVersion 2.0, January 2004\n'

/**
 * A desktop folder that `run` accepts on every platform: one bundled package, two packages of the
 * app (one that has another package inlined in it, one that has a `.node` file), an inlined package,
 * a native library of that `.node`, a style sheet package and a font package, and the three
 * Electron entries. A case changes what it is about and leaves the rest alone.
 */
export function baselineSpec(): FixtureSpec {
  return {
    version: '0.1.1',
    manifests: {
      main: [
        {
          name: 'bundled-a',
          version: '1.0.0',
          license: 'MIT',
          licenseText: 'MIT License\n\nCopyright (c) Alice\n',
          noticeText: null,
          author: 'Alice',
          repository: 'https://example.test/bundled-a',
        },
      ],
      preload: [],
      renderer: [],
    },
    moduleFiles: { main: {}, preload: {}, renderer: {} },
    packages: [
      {
        name: 'host-pkg',
        version: '1.0.0',
        inTree: true,
        files: {
          'index.mjs':
            '//#region ../../node_modules/.pnpm/inl-x@2.0.0/node_modules/inl-x/index.js\n' +
            'export const inlX = 1\n' +
            '//#endregion\n',
        },
      },
      {
        name: 'native-host',
        version: '3.0.0',
        inTree: true,
        files: { 'prebuilds/native.node': '' },
      },
    ],
    installed: {
      'css-pkg': { version: '5.1.0', license: 'MIT' },
      'font-pkg': { version: '1.0.0', license: 'OFL-1.1' },
      electron: { version: '44.4.1', license: 'MIT' },
    },
    supplement: [
      {
        kind: 'inlined',
        name: 'inl-x',
        version: '2.0.0',
        license: 'MIT',
        host: 'host-pkg@1.0.0',
        text: 'inl-x.txt',
      },
      { kind: 'css', name: 'css-pkg', license: 'MIT', text: 'css-pkg.txt' },
      {
        kind: 'font',
        name: 'font-pkg',
        license: 'OFL-1.1',
        approvedBy: 'packaging §安装包怎么打',
        see: 'licenses/OFL-1.1.txt',
      },
      {
        kind: 'native',
        name: 'native-lib',
        version: '1.2.3',
        license: 'MIT',
        host: 'native-host@3.0.0',
        text: 'native-lib.txt',
        source: 'https://example.test/native-lib',
      },
      {
        kind: 'electron',
        name: 'electron',
        version: '44.4.1',
        license: 'MIT',
        host: 'electron@44.4.1',
        see: { darwin: 'LICENSE.electron.txt', linux: '../LICENSE.electron.txt' },
      },
      {
        kind: 'electron',
        name: 'chromium',
        version: 'electron-44.4.1',
        license: 'LicenseRef-Chromium',
        approvedBy: 'third-party-licenses D3',
        host: 'electron@44.4.1',
        see: { darwin: 'LICENSES.chromium.html', linux: '../LICENSES.chromium.html' },
      },
      {
        kind: 'electron',
        name: 'ffmpeg',
        version: 'electron-44.4.1',
        license: 'LGPL-2.1-or-later',
        approvedBy: 'third-party-licenses D7',
        host: 'electron@44.4.1',
        see: { darwin: 'LICENSES.chromium.html', linux: '../LICENSES.chromium.html' },
      },
    ],
    thirdParty: {
      ...bothTextPlaces('inl-x.txt', 'MIT License\n\nCopyright (c) the inl-x authors\n'),
      ...bothTextPlaces('native-lib.txt', 'MIT License\n\nCopyright (c) the native-lib authors\n'),
      ...bothTextPlaces('css-pkg.txt', 'MIT License\n\nCopyright (c) the css-pkg authors\n'),
      'spdx/MIT.txt': MIT_STANDARD,
      'spdx/Apache-2.0.txt': APACHE_STANDARD,
    },
    css: {
      'styles/theme.css': "@import 'css-pkg';\n@import './local.css';\n",
      'styles/fonts.css':
        "@font-face {\n  src: url('font-pkg/files/f.woff2') format('woff2');\n}\n",
    },
  }
}

export interface Fixture {
  /** The fake repository's root. */
  readonly root: string
  readonly desktopDir: string
  readonly tree: PnpmNodeShape[]
  /** Where `run` writes the summary. */
  readonly summaryFile: string
}

/** The folder of a package under `<root>/node_modules/.pnpm/`, the way pnpm lays it out. */
export function packageFolder(root: string, name: string, version: string): string {
  return join(
    root,
    'node_modules',
    '.pnpm',
    `${name.replace('/', '+')}@${version}`,
    'node_modules',
    name,
  )
}

/** Writes `spec` to a new temporary folder (`<root>/apps/desktop`) and returns where things are. */
export function materialize(spec: FixtureSpec): Fixture {
  const root = makeTempFolder()
  const desktopDir = join(root, 'apps', 'desktop')
  writeText(
    join(desktopDir, 'package.json'),
    `${JSON.stringify({ name: '@tenon-app/desktop', version: spec.version, private: true }, null, 2)}\n`,
  )
  const dependencies: Record<string, PnpmNodeShape> = {}
  for (const pkg of spec.packages) {
    const dir = packageFolder(root, pkg.name, pkg.version)
    const json: Record<string, unknown> = { name: pkg.name, version: pkg.version }
    if (pkg.license !== null) json['license'] = pkg.license ?? 'MIT'
    Object.assign(json, pkg.extraPackageJson ?? {})
    writeText(join(dir, 'package.json'), `${JSON.stringify(json, null, 2)}\n`)
    if (pkg.licenseFile !== null) {
      writeText(
        join(dir, 'LICENSE'),
        pkg.licenseFile ?? `The license of ${pkg.name}\n\nCopyright (c) the ${pkg.name} authors\n`,
      )
    }
    if (pkg.noticeFile !== undefined) writeText(join(dir, 'NOTICE'), pkg.noticeFile)
    for (const [path, text] of Object.entries(pkg.files ?? {})) writeText(join(dir, path), text)
    if (pkg.inTree) {
      dependencies[pkg.name] = { name: pkg.name, version: pkg.version, path: dir }
    }
  }
  for (const [name, { version, license }] of Object.entries(spec.installed)) {
    const json: Record<string, unknown> = { name, version }
    if (license !== null) json['license'] = license
    writeText(join(desktopDir, 'node_modules', name, 'package.json'), `${JSON.stringify(json)}\n`)
  }
  for (const target of ['main', 'preload', 'renderer'] as const) {
    const licenses = join(desktopDir, 'out', 'licenses')
    writeText(
      join(licenses, `${target}.json`),
      `${JSON.stringify(spec.manifests[target], null, 2)}\n`,
    )
    const modules = Object.keys(spec.moduleFiles[target]).toSorted()
    writeText(join(licenses, `${target}.modules.json`), `${JSON.stringify(modules, null, 2)}\n`)
    for (const [path, text] of Object.entries(spec.moduleFiles[target])) {
      writeText(join(root, path), text)
    }
  }
  const third = join(desktopDir, 'packaging', 'third-party')
  writeText(join(third, 'supplement.json'), `${JSON.stringify(spec.supplement, null, 2)}\n`)
  for (const [path, text] of Object.entries(spec.thirdParty)) writeText(join(third, path), text)
  for (const [path, text] of Object.entries(spec.css))
    writeText(join(desktopDir, 'src', path), text)
  return {
    root,
    desktopDir,
    tree: [
      {
        name: '@tenon-app/desktop',
        version: spec.version,
        path: desktopDir,
        dependencies,
      },
    ],
    summaryFile: join(desktopDir, 'out', 'licenses', 'THIRD-PARTY-LICENSES.txt'),
  }
}

/** Runs the generator on the fixture for a platform and returns the summary it wrote. */
export async function runOn(
  fixture: Fixture,
  platform: string,
  arch: string,
  tree: PnpmNodeShape[] = fixture.tree,
): Promise<string> {
  const generator = await generatorModule()
  generator.run({ desktopDir: fixture.desktopDir, platform, arch, tree })
  return readFileSync(fixture.summaryFile, 'utf8')
}

/** The message of whatever `action` throws; fails when it does not throw. */
export function thrownMessage(action: () => unknown): string {
  try {
    action()
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  throw new Error('expected the call to throw, and it did not')
}
