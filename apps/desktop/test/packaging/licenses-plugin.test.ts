/**
 * docs/features/third-party-licenses/spec.md 验收 8: `licensePlugin` in the three builds, and what a
 * minimal real Vite build does with it.
 *
 * Two kinds of case. The text of `electron.vite.config.ts` is read to see that the main, preload and
 * renderer builds each mount `licensePlugin('<target>')` (the config itself is not run: it needs
 * Electron's tooling and `__dirname`). And a small project is built with Vite's `build` API, with
 * `licensePlugin(target, dir)` as its only plugin: the project is a temporary folder with an entry file
 * and a few packages written under its `node_modules/`, which stand in for the dependencies the
 * three real builds bundle. They reproduce what the plugin has to do with a bundled package (judge its
 * license with `chooseLicense`, name it when it fails, skip a private one, keep both versions of a
 * package, write the two files); they do not reproduce Electron or the real dependency tree.
 *
 * What a case may expect of the two files is what §接口 says: `<dir>/<target>.json` is a sorted list of
 * `Entry` (`name`, `version`, `license`, `licenseText`, `noticeText`, `author`, `repository`;
 * missing is `null`), `<dir>/<target>.modules.json` is the sorted list of the files of `node_modules`
 * that went into the bundle, with a leading `\0` and everything from a `?` on taken off, only those that
 * are on disk, relative to the repository root.
 *
 * The module does not exist before the work on it starts: the cases start red with "does not exist yet".
 */
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { build } from 'vite'
import type { PluginOption } from 'vite'
import { afterEach, expect, it } from 'vitest'
import { makeTempFolder, policyModule, removeFixtures, writeText } from '../support/licenses.js'
import type { EntryShape, Target } from '../support/licenses.js'
import { REPO_ROOT, readRepoText } from '../support/packaging.js'

afterEach(removeFixtures)

// ---------------------------------------------------------------------------------------------
// The config: three builds, one plugin each

it('third-party-licenses 验收 8: electron.vite.config.ts imports licensePlugin from packaging/license-policy.mjs and mounts it in the main, preload and renderer builds, once each', () => {
  const text = readRepoText('apps/desktop/electron.vite.config.ts')
  expect(text).toMatch(
    /import\s*\{[^}]*\blicensePlugin\b[^}]*\}\s*from\s*['"]\.\/packaging\/license-policy\.mjs['"]/u,
  )
  const main = text.search(/\bmain:\s*\{/u)
  const preload = text.search(/\bpreload:\s*\{/u)
  const renderer = text.search(/\brenderer:\s*\{/u)
  expect(main, 'main: { … }').toBeGreaterThanOrEqual(0)
  expect(preload, 'preload: { … }').toBeGreaterThan(main)
  expect(renderer, 'renderer: { … }').toBeGreaterThan(preload)
  const sections: Record<Target, string> = {
    main: text.slice(main, preload),
    preload: text.slice(preload, renderer),
    renderer: text.slice(renderer),
  }
  for (const target of ['main', 'preload', 'renderer'] as const) {
    const calls = [...sections[target].matchAll(/\blicensePlugin\(\s*(['"])(\w+)\1/gu)].map(
      (m) => m[2],
    )
    expect(
      calls,
      `the ${target} build mounts licensePlugin('${target}') once and no other target`,
    ).toEqual([target])
  }
})

// ---------------------------------------------------------------------------------------------
// The plugin: only in build

type PluginLike = { name?: string; apply?: unknown }

/** The plugins of a `PluginOption`: nested lists flattened, what is not an object left out. */
function plugins(option: unknown): PluginLike[] {
  if (Array.isArray(option)) return option.flatMap((one) => plugins(one))
  return option !== null && typeof option === 'object' ? [option as PluginLike] : []
}

it("third-party-licenses 验收 8: licensePlugin returns plugins of which one is `apply: 'build'`, so that the dev server does not run it", async () => {
  const { licensePlugin } = await policyModule()
  for (const target of ['main', 'preload', 'renderer'] as const) {
    const found = plugins(licensePlugin(target, join(makeTempFolder(), 'licenses')))
    expect(found.length, `${target}: plugins`).toBeGreaterThan(0)
    expect(
      found.some((one) => one.apply === 'build'),
      `${target}: one plugin is apply: 'build'`,
    ).toBe(true)
  }
})

// ---------------------------------------------------------------------------------------------
// A minimal project and its build

interface FakePackage {
  name: string
  version?: string
  /** `undefined` is `MIT`; `null` leaves the field out. */
  license?: string | null
  private?: boolean
  author?: unknown
  repository?: unknown
  /** The text of its LICENSE file; none when left out. */
  licenseFile?: string
  noticeFile?: string
  /** A CommonJS package, which the build turns into virtual `\0…?commonjs-…` modules besides the file. */
  cjs?: boolean
  /** The packages it imports (their names; each resolves from its own `node_modules/`). */
  imports?: string[]
}

const MIT_FILE =
  'MIT License\n\nCopyright (c) Alice\n\nPermission is hereby granted, free of charge.\n'

const identifier = (name: string): string =>
  name.replace(/[^A-Za-z0-9]+(.)?/gu, (_, next: string | undefined) => (next ?? '').toUpperCase())

function writeFake(nodeModules: string, pkg: FakePackage): void {
  const folder = join(nodeModules, pkg.name)
  const json: Record<string, unknown> = {
    name: pkg.name,
    version: pkg.version ?? '1.0.0',
    type: pkg.cjs === true ? 'commonjs' : 'module',
    main: 'index.js',
  }
  if (pkg.license !== null) json['license'] = pkg.license ?? 'MIT'
  if (pkg.private === true) json['private'] = true
  if (pkg.author !== undefined) json['author'] = pkg.author
  if (pkg.repository !== undefined) json['repository'] = pkg.repository
  writeText(join(folder, 'package.json'), `${JSON.stringify(json, null, 2)}\n`)
  const id = identifier(pkg.name)
  const imports = (pkg.imports ?? []).map((name) => `import { ${identifier(name)} } from '${name}'`)
  const uses = (pkg.imports ?? []).map((name) => identifier(name))
  writeText(
    join(folder, 'index.js'),
    pkg.cjs === true
      ? `module.exports = { ${id}: ${JSON.stringify(pkg.name)} }\n`
      : `${imports.join('\n')}\nexport const ${id} = [${JSON.stringify(pkg.name)}${uses.map((one) => `, ${one}`).join('')}]\n`,
  )
  if (pkg.licenseFile !== undefined) writeText(join(folder, 'LICENSE'), pkg.licenseFile)
  if (pkg.noticeFile !== undefined) writeText(join(folder, 'NOTICE'), pkg.noticeFile)
}

interface Built {
  readonly root: string
  readonly outDir: string
}

/**
 * Builds a project whose entry imports every package of `packages` (written under its
 * `node_modules/`; `extra` writes anything else first, given the project's root), with `licensePlugin`
 * as the only plugin and the two files written to `<root>/licenses`.
 */
async function buildProject(
  packages: FakePackage[],
  options: { target?: Target; extra?: (root: string) => void } = {},
): Promise<Built> {
  const { licensePlugin } = await policyModule()
  const root = makeTempFolder('tenon-plugin-')
  for (const pkg of packages) writeFake(join(root, 'node_modules'), pkg)
  options.extra?.(root)
  const lines = packages.map((pkg) =>
    pkg.cjs === true
      ? `import ${identifier(pkg.name)} from '${pkg.name}'`
      : `import { ${identifier(pkg.name)} } from '${pkg.name}'`,
  )
  writeText(
    join(root, 'entry.js'),
    `${lines.join('\n')}\nexport const all = [${packages.map((pkg) => identifier(pkg.name)).join(', ')}]\n`,
  )
  const outDir = join(root, 'licenses')
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [licensePlugin(options.target ?? 'main', outDir) as PluginOption],
    build: {
      lib: { entry: 'entry.js', formats: ['es'], fileName: 'bundle' },
      outDir: join(root, 'dist'),
      emptyOutDir: true,
      minify: false,
    },
  })
  return { root, outDir }
}

function manifestOf(built: Built, target: Target = 'main'): EntryShape[] {
  return JSON.parse(readFileSync(join(built.outDir, `${target}.json`), 'utf8')) as EntryShape[]
}

function modulesOf(built: Built, target: Target = 'main'): string[] {
  return JSON.parse(readFileSync(join(built.outDir, `${target}.modules.json`), 'utf8')) as string[]
}

const BUILD_MS = 60_000

// ---------------------------------------------------------------------------------------------
// 验收 8: a package that fails the policy stops the build, naming it

/**
 * The message of the error a build of `packages` ends with; fails when the build passes. The module
 * is loaded first, so that one that is not there fails the case as what it is.
 */
async function buildError(packages: FakePackage[]): Promise<string> {
  await policyModule()
  try {
    await buildProject(packages)
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  throw new Error('the build was expected to fail, and it passed')
}

it(
  'third-party-licenses 验收 8: a build that bundles a GPL-3.0-only package fails and the error has its name',
  async () => {
    const message = await buildError([
      { name: 'fake-mit', license: 'MIT', licenseFile: MIT_FILE },
      { name: 'fake-gpl', license: 'GPL-3.0-only', licenseFile: 'GNU GENERAL PUBLIC LICENSE\n' },
    ])
    expect(message).toContain('fake-gpl')
    // The same package with an MIT license builds: it is the license that stopped the build.
    const control = await buildProject([
      { name: 'fake-mit', license: 'MIT', licenseFile: MIT_FILE },
      { name: 'fake-gpl', license: 'MIT', licenseFile: MIT_FILE },
    ])
    expect(manifestOf(control).map((entry) => entry.name)).toEqual(['fake-gpl', 'fake-mit'])
  },
  BUILD_MS,
)

it(
  'third-party-licenses 验收 8: a build that bundles a package that says no license fails and the error has its name',
  async () => {
    const message = await buildError([
      { name: 'fake-mit', license: 'MIT', licenseFile: MIT_FILE },
      { name: 'fake-unlicensed', license: null },
    ])
    expect(message).toContain('fake-unlicensed')
    // The same package with a license builds.
    const control = await buildProject([
      { name: 'fake-mit', license: 'MIT', licenseFile: MIT_FILE },
      { name: 'fake-unlicensed', license: 'MIT' },
    ])
    expect(manifestOf(control).map((entry) => entry.name)).toEqual(['fake-mit', 'fake-unlicensed'])
  },
  BUILD_MS,
)

it(
  'third-party-licenses 验收 8: a package whose license is not on the allow list fails the build, whatever family it is of',
  async () => {
    for (const [name, license] of [
      ['fake-mpl', 'MPL-2.0'],
      ['fake-agpl', 'AGPL-3.0-only'],
      ['fake-and', 'MIT AND GPL-3.0-only'],
      ['fake-blessing', 'blessing'],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one build after another: each is a Vite build with its own project
      const message = await buildError([{ name, license, licenseFile: 'text\n' }])
      expect(message, `${name}: ${license}`).toContain(name)
    }
  },
  BUILD_MS,
)

it(
  'third-party-licenses 验收 8: a package with an OR license that has a branch on the allow list passes the build',
  async () => {
    const built = await buildProject([
      { name: 'fake-or', license: '(MIT OR GPL-3.0-only)', licenseFile: MIT_FILE },
    ])
    expect(manifestOf(built).map((entry) => `${entry.name}@${entry.version}`)).toEqual([
      'fake-or@1.0.0',
    ])
  },
  BUILD_MS,
)

// ---------------------------------------------------------------------------------------------
// 验收 8: what a passing build writes

it(
  'third-party-licenses 验收 8: a build of an MIT package passes and writes <target>.json and <target>.modules.json',
  async () => {
    for (const target of ['main', 'preload', 'renderer'] as const) {
      // oxlint-disable-next-line no-await-in-loop -- one build after another: each is a Vite build with its own project
      const built = await buildProject(
        [
          {
            name: 'fake-mit',
            version: '1.2.3',
            license: 'MIT',
            author: { name: 'Alice' },
            repository: { type: 'git', url: 'https://example.test/fake-mit.git' },
            licenseFile: MIT_FILE,
          },
        ],
        { target },
      )
      expect(existsSync(join(built.outDir, `${target}.json`)), `${target}.json`).toBe(true)
      expect(
        existsSync(join(built.outDir, `${target}.modules.json`)),
        `${target}.modules.json`,
      ).toBe(true)
      const [entry, ...rest] = manifestOf(built, target)
      expect(rest, `${target}: one package`).toEqual([])
      // The fields §接口 gives an Entry, and nothing else.
      expect(Object.keys(entry ?? {}).toSorted()).toEqual([
        'author',
        'license',
        'licenseText',
        'name',
        'noticeText',
        'repository',
        'version',
      ])
      expect(entry).toMatchObject({
        name: 'fake-mit',
        version: '1.2.3',
        license: 'MIT',
        noticeText: null,
      })
      expect(entry?.licenseText).toContain('Permission is hereby granted')
      expect(String(entry?.author)).toContain('Alice')
      expect(String(entry?.repository)).toContain('example.test/fake-mit')
    }
  },
  BUILD_MS,
)

it(
  'third-party-licenses 验收 8: an Entry has null for what the package does not have, and the text of its NOTICE when it has one',
  async () => {
    const built = await buildProject([
      { name: 'fake-bare', license: 'MIT' },
      {
        name: 'fake-notice',
        license: 'Apache-2.0',
        licenseFile: 'Apache License text\n',
        noticeFile: 'Notice of the authors\n',
      },
    ])
    const entries = Object.fromEntries(manifestOf(built).map((entry) => [entry.name, entry]))
    expect(entries['fake-bare']).toMatchObject({
      licenseText: null,
      noticeText: null,
      author: null,
      repository: null,
    })
    expect(entries['fake-notice']?.noticeText).toContain('Notice of the authors')
    expect(entries['fake-notice']?.licenseText).toContain('Apache License text')
  },
  BUILD_MS,
)

it(
  'third-party-licenses 验收 8: <target>.json lists the packages in order whatever order they are imported in',
  async () => {
    const built = await buildProject([
      { name: 'zeta-pkg', license: 'MIT', licenseFile: MIT_FILE },
      { name: 'alpha-pkg', license: 'ISC', licenseFile: 'ISC text\n' },
      { name: 'mid-pkg', license: 'MIT', licenseFile: MIT_FILE },
    ])
    expect(manifestOf(built).map((entry) => entry.name)).toEqual([
      'alpha-pkg',
      'mid-pkg',
      'zeta-pkg',
    ])
  },
  BUILD_MS,
)

it(
  'third-party-licenses 验收 8: a private package is left out of the list and does not fail the build whatever its license says',
  async () => {
    const built = await buildProject([
      { name: 'fake-mit', license: 'MIT', licenseFile: MIT_FILE },
      { name: 'fake-private', license: 'GPL-3.0-only', private: true },
    ])
    expect(manifestOf(built).map((entry) => entry.name)).toEqual(['fake-mit'])
  },
  BUILD_MS,
)

it(
  'third-party-licenses 验收 8: both versions of a package that is bundled in two versions are in the list',
  async () => {
    const built = await buildProject(
      [
        { name: 'dup', version: '1.0.0', license: 'MIT', licenseFile: MIT_FILE },
        { name: 'lib-a', license: 'MIT', licenseFile: MIT_FILE, imports: ['dup'] },
      ],
      {
        // lib-a has its own, newer dup next to it: the one its import resolves to.
        extra: (root) =>
          writeFake(join(root, 'node_modules', 'lib-a', 'node_modules'), {
            name: 'dup',
            version: '2.0.0',
            license: 'MIT',
            licenseFile: MIT_FILE,
          }),
      },
    )
    expect(manifestOf(built).map((entry) => `${entry.name}@${entry.version}`)).toEqual([
      'dup@1.0.0',
      'dup@2.0.0',
      'lib-a@1.0.0',
    ])
  },
  BUILD_MS,
)

// ---------------------------------------------------------------------------------------------
// 验收 8: the modules list

it(
  'third-party-licenses 验收 8: <target>.modules.json lists the node_modules files that went into the bundle, sorted, once each, relative to the repository root and on disk',
  async () => {
    const built = await buildProject([
      { name: 'zeta-pkg', license: 'MIT', licenseFile: MIT_FILE },
      { name: 'alpha-cjs', license: 'MIT', licenseFile: MIT_FILE, cjs: true },
      { name: 'alpha-pkg', license: 'MIT', licenseFile: MIT_FILE },
    ])
    const modules = modulesOf(built)
    expect(modules.length, 'files listed').toBeGreaterThanOrEqual(3)
    expect(modules, 'sorted').toEqual(modules.toSorted())
    expect(new Set(modules).size, 'once each').toBe(modules.length)
    for (const file of modules) {
      expect(isAbsolute(file), `${file} is relative`).toBe(false)
      expect(file, `${file}: no \\0`).not.toContain('\0')
      expect(file, `${file}: nothing from a ?`).not.toContain('?')
      expect(file, `${file} is a file of node_modules`).toContain('node_modules/')
      expect(
        existsSync(resolve(REPO_ROOT, file)),
        `${file} is on disk, from the repository root`,
      ).toBe(true)
    }
    // The three files of the packages are there, whether the package is ES module or CommonJS (the
    // latter is also several virtual modules `\0…?commonjs-…` that are not files).
    for (const name of ['zeta-pkg', 'alpha-cjs', 'alpha-pkg']) {
      expect(
        modules.filter((file) => file.endsWith(`node_modules/${name}/index.js`)),
        `${name}/index.js once`,
      ).toHaveLength(1)
    }
    // The project's own entry is not a file of node_modules.
    expect(modules.filter((file) => file.endsWith('entry.js'))).toEqual([])
  },
  BUILD_MS,
)

it('third-party-licenses 验收 8: <target>.modules.json leaves out a module of node_modules that rendered no code, and keeps the ones that did', async () => {
  // Rollup 4 does not list a module that rendered nothing in `chunk.modules` (checked with
  // tree-shaken, empty and bare-imported modules), so a real build cannot show this: the bundle is
  // handed to the plugin by hand.
  const { licensePlugin } = await policyModule()
  const root = makeTempFolder('tenon-plugin-')
  const rendered = join(root, 'node_modules', 'rendered-pkg', 'index.js')
  const empty = join(root, 'node_modules', 'empty-pkg', 'index.js')
  writeText(rendered, 'export const a = 1\n')
  writeText(empty, '\n')
  const outDir = join(root, 'licenses')
  const manifests = plugins(licensePlugin('main', outDir)).find((one) =>
    one.name?.includes('manifests'),
  )
  const generateBundle = (manifests as { generateBundle?: (...args: unknown[]) => void })
    .generateBundle
  expect(generateBundle, 'the plugin that writes the lists has generateBundle').toBeTypeOf(
    'function',
  )
  generateBundle?.call(
    {},
    {},
    {
      'bundle.js': {
        type: 'chunk',
        modules: { [rendered]: { renderedLength: 18 }, [empty]: { renderedLength: 0 } },
      },
    },
  )
  const modules = modulesOf({ root, outDir })
  expect(
    modules.filter((file) => file.endsWith('node_modules/rendered-pkg/index.js')),
  ).toHaveLength(1)
  expect(modules.filter((file) => file.includes('empty-pkg'))).toEqual([])
})
