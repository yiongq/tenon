/**
 * docs/features/third-party-licenses/spec.md 验收 6 (`collectExternals`) and the fixture half of
 * 验收 7 (`findInlined`), against §接口.
 *
 * `collectExternals(tree, readPackageJson)` is given the nodes `pnpm list` shows for apps/desktop and
 * a function that reads a package's package.json from its folder. Here the tree is hand-written and
 * `readPackageJson` is a lookup in a literal table, so what is checked is the walk: from the root
 * along `dependencies` and `optionalDependencies`, `private` packages left out, one entry for each
 * `名@版本`, in order. The result does not depend on the order the tree lists things in, which the
 * cases check by handing in the same tree twice, the second time with every list reversed.
 *
 * `findInlined(files)` reads the `.pnpm/<目录>/node_modules/<名>/` marker that a pre-bundled package
 * leaves in its code files; the paths and texts below are the shapes the installed
 * `@modelcontextprotocol/client@2.3.1` has (the real dist is read in `licenses-real.test.ts`).
 *
 * The modules do not exist before the work on them starts: the cases start red with "does not exist
 * yet".
 */
import { expect, it } from 'vitest'
import { generatorModule } from '../support/licenses.js'
import type { PnpmNodeShape } from '../support/licenses.js'

// ---------------------------------------------------------------------------------------------
// collectExternals

/** What `readPackageJson` answers: the package.json of a folder, by the folder. */
const MANIFESTS: Readonly<Record<string, object>> = {
  '/app': { name: '@tenon-app/desktop', version: '0.1.1', private: true },
  '/p/alpha-1': { name: 'alpha', version: '1.0.0' },
  '/p/beta-1': { name: 'beta', version: '1.0.0' },
  '/p/gamma-1': { name: 'gamma', version: '1.0.0' },
  '/p/delta-1': { name: 'delta', version: '1.0.0' },
  '/p/epsilon-1': { name: 'epsilon', version: '1.0.0' },
  '/p/dup-1': { name: 'dup', version: '1.0.0' },
  '/p/dup-2': { name: 'dup', version: '2.0.0' },
  '/p/shared-1': { name: 'shared', version: '1.0.0' },
  '/p/internal-1': { name: '@tenon-app/internal', version: '0.0.0', private: true },
  '/p/peer-only-1': { name: 'peer-only', version: '1.0.0' },
  '/p/dev-only-1': { name: 'dev-only', version: '1.0.0' },
  '/p/optional-1': { name: 'optional-dep', version: '1.0.0' },
  '/p/under-optional-1': { name: 'under-optional', version: '1.0.0' },
  '/p/zeta-1': { name: 'zeta', version: '1.0.0' },
}
const readPackageJson = (dir: string): object | null => MANIFESTS[dir] ?? null

function node(
  name: string,
  version: string,
  path: string,
  more: Partial<PnpmNodeShape> = {},
): PnpmNodeShape {
  return { name, version, path, ...more }
}

/** The same tree with every list of dependencies written in the opposite order, all the way down. */
function reversed(tree: PnpmNodeShape[]): PnpmNodeShape[] {
  const flip = (
    map: Record<string, PnpmNodeShape> | undefined,
  ): Record<string, PnpmNodeShape> | undefined =>
    map === undefined
      ? undefined
      : Object.fromEntries(
          Object.entries(map)
            .toReversed()
            .map(([key, child]) => [key, reverse(child)]),
        )
  const reverse = (one: PnpmNodeShape): PnpmNodeShape => {
    const copy: PnpmNodeShape = { name: one.name, version: one.version, path: one.path }
    const dependencies = flip(one.dependencies)
    const optionalDependencies = flip(one.optionalDependencies)
    const devDependencies = flip(one.devDependencies)
    const peerDependencies = flip(one.peerDependencies)
    if (dependencies !== undefined) copy.dependencies = dependencies
    if (optionalDependencies !== undefined) copy.optionalDependencies = optionalDependencies
    if (devDependencies !== undefined) copy.devDependencies = devDependencies
    if (peerDependencies !== undefined) copy.peerDependencies = peerDependencies
    return copy
  }
  return tree.toReversed().map(reverse)
}

const names = (found: { name: string }[]): string[] => found.map(({ name }) => name)

const ALPHA = node('alpha', '1.0.0', '/p/alpha-1')
const GAMMA = node('gamma', '1.0.0', '/p/gamma-1')

it('third-party-licenses 验收 6: collectExternals follows dependencies and optionalDependencies from the root, all the way down, and gives the root no entry', async () => {
  const { collectExternals } = await generatorModule()
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', {
          dependencies: { gamma: GAMMA },
        }),
        beta: node('beta', '1.0.0', '/p/beta-1'),
      },
      optionalDependencies: {
        'optional-dep': node('optional-dep', '1.0.0', '/p/optional-1', {
          dependencies: {
            'under-optional': node('under-optional', '1.0.0', '/p/under-optional-1'),
          },
        }),
      },
    }),
  ]
  const expected = [
    { name: 'alpha', version: '1.0.0', dir: '/p/alpha-1' },
    { name: 'beta', version: '1.0.0', dir: '/p/beta-1' },
    { name: 'gamma', version: '1.0.0', dir: '/p/gamma-1' },
    { name: 'optional-dep', version: '1.0.0', dir: '/p/optional-1' },
    { name: 'under-optional', version: '1.0.0', dir: '/p/under-optional-1' },
  ]
  expect(collectExternals(tree, readPackageJson)).toEqual(expected)
  expect(
    collectExternals(reversed(tree), readPackageJson),
    'in the opposite listing order',
  ).toEqual(expected)
})

it('third-party-licenses 验收 6: collectExternals leaves out a package that is only a peer or a dev dependency, and one that is private', async () => {
  const { collectExternals } = await generatorModule()
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', {
          peerDependencies: { 'peer-only': node('peer-only', '1.0.0', '/p/peer-only-1') },
          devDependencies: { 'dev-only': node('dev-only', '1.0.0', '/p/dev-only-1') },
        }),
        '@tenon-app/internal': node('@tenon-app/internal', '0.0.0', '/p/internal-1'),
      },
    }),
  ]
  const expected = [{ name: 'alpha', version: '1.0.0', dir: '/p/alpha-1' }]
  expect(collectExternals(tree, readPackageJson)).toEqual(expected)
  expect(collectExternals(reversed(tree), readPackageJson)).toEqual(expected)
})

it('third-party-licenses 验收 6: collectExternals takes a package that is a peer of one and a dependency of another, once', async () => {
  const { collectExternals } = await generatorModule()
  const shared = node('shared', '1.0.0', '/p/shared-1')
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', { peerDependencies: { shared } }),
        beta: node('beta', '1.0.0', '/p/beta-1', { dependencies: { shared } }),
      },
    }),
  ]
  expect(collectExternals(tree, readPackageJson).map(({ name }) => name)).toEqual([
    'alpha',
    'beta',
    'shared',
  ])
})

it('third-party-licenses 验收 6: collectExternals gives one entry for a package that two others depend on', async () => {
  const { collectExternals } = await generatorModule()
  const shared = node('shared', '1.0.0', '/p/shared-1')
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', { dependencies: { shared } }),
        beta: node('beta', '1.0.0', '/p/beta-1', { dependencies: { shared } }),
        shared,
      },
    }),
  ]
  const found = collectExternals(tree, readPackageJson)
  expect(found.filter(({ name }) => name === 'shared')).toEqual([
    { name: 'shared', version: '1.0.0', dir: '/p/shared-1' },
  ])
  expect(found).toHaveLength(3)
})

it('third-party-licenses 验收 6: collectExternals keeps one entry for each version of a package that is there in two versions', async () => {
  const { collectExternals } = await generatorModule()
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', {
          dependencies: { dup: node('dup', '1.0.0', '/p/dup-1') },
        }),
        beta: node('beta', '1.0.0', '/p/beta-1', {
          dependencies: { dup: node('dup', '2.0.0', '/p/dup-2') },
        }),
      },
    }),
  ]
  const expected = [
    { name: 'alpha', version: '1.0.0', dir: '/p/alpha-1' },
    { name: 'beta', version: '1.0.0', dir: '/p/beta-1' },
    { name: 'dup', version: '1.0.0', dir: '/p/dup-1' },
    { name: 'dup', version: '2.0.0', dir: '/p/dup-2' },
  ]
  expect(collectExternals(tree, readPackageJson)).toEqual(expected)
  expect(collectExternals(reversed(tree), readPackageJson)).toEqual(expected)
})

it('third-party-licenses 验收 6: collectExternals puts its entries in one order whatever order the tree lists them in', async () => {
  const { collectExternals } = await generatorModule()
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        zeta: node('zeta', '1.0.0', '/p/zeta-1'),
        beta: node('beta', '1.0.0', '/p/beta-1'),
        epsilon: node('epsilon', '1.0.0', '/p/epsilon-1'),
        alpha: ALPHA,
        delta: node('delta', '1.0.0', '/p/delta-1'),
      },
    }),
  ]
  expect(names(collectExternals(tree, readPackageJson))).toEqual([
    'alpha',
    'beta',
    'delta',
    'epsilon',
    'zeta',
  ])
  expect(names(collectExternals(reversed(tree), readPackageJson))).toEqual([
    'alpha',
    'beta',
    'delta',
    'epsilon',
    'zeta',
  ])
})

// pnpm 10.29.3 and later print a repeated subtree once: every later occurrence is a childless
// placeholder (`deduped: true`) with the same `path` as the one that has the children, and the
// placeholder can come first. electron-builder puts the packages of the subtree into the app, so the
// walk has to go below the one that has the children, not stop at the placeholder.
it('third-party-licenses 验收 6: collectExternals goes below the full node of a package whose deduped placeholder came first', async () => {
  const { collectExternals } = await generatorModule()
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', { deduped: true, dedupedDependenciesCount: 1 }),
        beta: node('beta', '1.0.0', '/p/beta-1', {
          dependencies: {
            alpha: node('alpha', '1.0.0', '/p/alpha-1', { dependencies: { gamma: GAMMA } }),
          },
        }),
      },
    }),
  ]
  expect(collectExternals(tree, readPackageJson)).toEqual([
    { name: 'alpha', version: '1.0.0', dir: '/p/alpha-1' },
    { name: 'beta', version: '1.0.0', dir: '/p/beta-1' },
    { name: 'gamma', version: '1.0.0', dir: '/p/gamma-1' },
  ])
})

it('third-party-licenses 验收 6: collectExternals gives the same list when the full node comes first and the deduped placeholder after it', async () => {
  const { collectExternals } = await generatorModule()
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        beta: node('beta', '1.0.0', '/p/beta-1', {
          dependencies: {
            alpha: node('alpha', '1.0.0', '/p/alpha-1', { dependencies: { gamma: GAMMA } }),
          },
        }),
        alpha: node('alpha', '1.0.0', '/p/alpha-1', { deduped: true, dedupedDependenciesCount: 1 }),
      },
    }),
  ]
  expect(collectExternals(tree, readPackageJson)).toEqual([
    { name: 'alpha', version: '1.0.0', dir: '/p/alpha-1' },
    { name: 'beta', version: '1.0.0', dir: '/p/beta-1' },
    { name: 'gamma', version: '1.0.0', dir: '/p/gamma-1' },
  ])
})

it('third-party-licenses 验收 6: collectExternals goes below the full node of a package whose deduped placeholder sits under an earlier package', async () => {
  const { collectExternals } = await generatorModule()
  // The placeholder is under alpha, the full node of the same package under beta, which is listed
  // later: gamma is only in the subtree of the full node, and the placeholder is met first.
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', {
          dependencies: {
            delta: node('delta', '1.0.0', '/p/delta-1', {
              deduped: true,
              dedupedDependenciesCount: 1,
            }),
          },
        }),
        beta: node('beta', '1.0.0', '/p/beta-1', {
          dependencies: {
            delta: node('delta', '1.0.0', '/p/delta-1', { dependencies: { gamma: GAMMA } }),
          },
        }),
      },
    }),
  ]
  expect(names(collectExternals(tree, readPackageJson))).toEqual([
    'alpha',
    'beta',
    'delta',
    'gamma',
  ])
})

it('third-party-licenses 验收 6: collectExternals still lists a package that only has a deduped placeholder, without a subtree to walk', async () => {
  const { collectExternals } = await generatorModule()
  const tree = [
    node('@tenon-app/desktop', '0.1.1', '/app', {
      dependencies: {
        alpha: node('alpha', '1.0.0', '/p/alpha-1', { deduped: true, dedupedDependenciesCount: 2 }),
      },
    }),
  ]
  expect(collectExternals(tree, readPackageJson)).toEqual([
    { name: 'alpha', version: '1.0.0', dir: '/p/alpha-1' },
  ])
})

it('third-party-licenses 验收 6: collectExternals of a root with nothing under it is an empty list', async () => {
  const { collectExternals } = await generatorModule()
  expect(collectExternals([node('@tenon-app/desktop', '0.1.1', '/app')], readPackageJson)).toEqual(
    [],
  )
  expect(collectExternals([], readPackageJson)).toEqual([])
})

// ---------------------------------------------------------------------------------------------
// findInlined

const CLIENT_DIST =
  '/repo/node_modules/.pnpm/@modelcontextprotocol+client@2.3.1/node_modules/@modelcontextprotocol/client/dist'
const CLIENT = '@modelcontextprotocol/client@2.3.1'

function region(directory: string, name: string, file: string): string {
  return `//#region ../../node_modules/.pnpm/${directory}/node_modules/${name}/${file}\nexport const x = 1\n//#endregion\n`
}

function asObject(found: Map<string, string>): Record<string, string> {
  return Object.fromEntries([...found].toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

it('third-party-licenses 验收 7: findInlined reads the name, the version and the host of a package inlined into a code file, peer suffix and scope included', async () => {
  const { findInlined } = await generatorModule()
  const found = findInlined([
    {
      path: `${CLIENT_DIST}/ajvProvider-97rDpkRx.mjs`,
      text: region('ajv@8.18.0', 'ajv', 'dist/core.js'),
    },
    {
      path: `${CLIENT_DIST}/ajvProvider-1b6pVpkg.cjs`,
      text: region('ajv-formats@3.0.1_ajv@8.18.0', 'ajv-formats', 'dist/index.js'),
    },
    {
      path: `${CLIENT_DIST}/cfWorkerProvider-BylNJ1R5.mjs`,
      text: region('@cfworker+json-schema@4.1.1', '@cfworker/json-schema', 'dist/esm/validate.js'),
    },
  ])
  expect(found).toBeInstanceOf(Map)
  expect(asObject(found)).toEqual({
    '@cfworker/json-schema@4.1.1': CLIENT,
    'ajv-formats@3.0.1': CLIENT,
    'ajv@8.18.0': CLIENT,
  })
})

it('third-party-licenses 验收 7: findInlined cuts the version at the first _ or ( of the folder name, in the package and in the host', async () => {
  const { findInlined } = await generatorModule()
  const found = findInlined([
    {
      path: '/repo/node_modules/.pnpm/@modelcontextprotocol+node@2.1.1_@modelcontextprotocol+server@2.3.1/node_modules/@modelcontextprotocol/node/dist/index.mjs',
      text: [
        region('ajv-formats@3.0.1(ajv@8.18.0)', 'ajv-formats', 'dist/index.js'),
        region('fast-uri@3.1.0', 'fast-uri', 'index.js'),
      ].join('\n'),
    },
  ])
  expect(asObject(found)).toEqual({
    'ajv-formats@3.0.1': '@modelcontextprotocol/node@2.1.1',
    'fast-uri@3.1.0': '@modelcontextprotocol/node@2.1.1',
  })
})

it('third-party-licenses 验收 7: findInlined reads a package inlined at several places in several files once', async () => {
  const { findInlined } = await generatorModule()
  const found = findInlined([
    {
      path: `${CLIENT_DIST}/a.mjs`,
      text: [
        region('ajv@8.18.0', 'ajv', 'dist/core.js'),
        region('ajv@8.18.0', 'ajv', 'dist/ajv.js'),
      ].join('\n'),
    },
    { path: `${CLIENT_DIST}/b.cjs`, text: region('ajv@8.18.0', 'ajv', 'dist/compile/index.js') },
    { path: `${CLIENT_DIST}/c.js`, text: region('content-type@1.0.5', 'content-type', 'index.js') },
  ])
  expect(asObject(found)).toEqual({
    'ajv@8.18.0': CLIENT,
    'content-type@1.0.5': CLIENT,
  })
})

it('third-party-licenses 验收 7: findInlined takes only .js, .mjs and .cjs files: what .d.ts, .d.mts, .map, .json and .md files mention does not count', async () => {
  const { findInlined } = await generatorModule()
  const marker = region('jose@6.2.2', 'jose', 'dist/types/index.d.ts')
  const found = findInlined([
    { path: `${CLIENT_DIST}/index-B-4n9P0J.d.mts`, text: marker },
    { path: `${CLIENT_DIST}/index-C-9xTQ1h.d.cts`, text: marker },
    { path: `${CLIENT_DIST}/types.d.ts`, text: marker },
    { path: `${CLIENT_DIST}/index.mjs.map`, text: JSON.stringify({ sources: [marker] }) },
    { path: `${CLIENT_DIST}/data.json`, text: marker },
    { path: `${CLIENT_DIST}/README.md`, text: marker },
    {
      path: `${CLIENT_DIST}/index.mjs`,
      text: region('fast-deep-equal@3.1.3', 'fast-deep-equal', 'index.js'),
    },
  ])
  expect(asObject(found)).toEqual({ 'fast-deep-equal@3.1.3': CLIENT })
})

it('third-party-licenses 验收 7: findInlined of code that has no marker, or of no files, is an empty map', async () => {
  const { findInlined } = await generatorModule()
  expect(
    findInlined([{ path: `${CLIENT_DIST}/plain.mjs`, text: 'export const x = 1\n' }]).size,
  ).toBe(0)
  expect(findInlined([]).size).toBe(0)
})

it('third-party-licenses 验收 7: findInlined takes files from any iterable, a generator included', async () => {
  const { findInlined } = await generatorModule()
  function* files(): Generator<{ path: string; text: string }> {
    yield {
      path: `${CLIENT_DIST}/a.mjs`,
      text: region('json-schema-traverse@1.0.0', 'json-schema-traverse', 'index.js'),
    }
    yield { path: `${CLIENT_DIST}/b.mjs`, text: region('fast-uri@3.1.0', 'fast-uri', 'index.js') }
  }
  expect(asObject(findInlined(files()))).toEqual({
    'fast-uri@3.1.0': CLIENT,
    'json-schema-traverse@1.0.0': CLIENT,
  })
})
