// The one place that decides which licenses the app may bundle (docs/features/third-party-licenses/
// spec.md §接口, 规矩 1): the allow list, the way a license expression is judged, and the Vite plugin
// that applies both to every dependency a build bundles. The summary generator imports the same two
// exports, so the build and the generator cannot disagree.
//
// Adding a license to the list (规矩 6): MIT, BSD, ISC, Apache and the like, an agent may add in a PR,
// with one comment line next to the entry: date, the dependency that brought it in, the PR number.
// GPL, LGPL, MPL and other licenses with a copyleft or extra duty, and any custom or unrecognised one,
// need the owner's explicit approval first.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import rollupPluginLicense from 'rollup-plugin-license'

export const ALLOWED_LICENSES = Object.freeze([
  // The six that the packages in the app carry today (2026-12-04, third-party-licenses spec).
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'MIT',
  'Unlicense',
])

// ---------------------------------------------------------------------------------------------
// chooseLicense

/** The tokens of an SPDX license expression: parentheses, and runs of anything else but white space. */
function tokenize(expression) {
  return expression.match(/[()]|[^\s()]+/gu) ?? []
}

const isOperator = (token) => token === 'AND' || token === 'OR' || token === 'WITH'

/**
 * Parses `tokens` into a tree: OR binds loosest, then AND, then WITH. Returns null for anything that is
 * not one well-formed expression (a dangling operator, an unbalanced parenthesis, two licenses in a
 * row).
 */
function parseExpression(tokens) {
  let at = 0
  const peek = () => tokens[at]

  function parseAtom() {
    const token = peek()
    if (token === undefined || token === ')' || isOperator(token)) return null
    at += 1
    if (token === '(') {
      const inner = parseOr()
      if (inner === null || peek() !== ')') return null
      at += 1
      return inner
    }
    if (peek() !== 'WITH') return { kind: 'id', id: token }
    at += 1
    const exception = peek()
    if (
      exception === undefined ||
      exception === ')' ||
      exception === '(' ||
      isOperator(exception)
    ) {
      return null
    }
    at += 1
    return { kind: 'with', id: token, exception }
  }

  function parseList(kind, operator, parseItem) {
    const first = parseItem()
    if (first === null) return null
    const items = [first]
    while (peek() === operator) {
      at += 1
      const next = parseItem()
      if (next === null) return null
      items.push(next)
    }
    return items.length === 1 ? first : { kind, items }
  }

  const parseAnd = () => parseList('and', 'AND', parseAtom)
  function parseOr() {
    return parseList('or', 'OR', parseAnd)
  }

  const tree = parseOr()
  return tree !== null && at === tokens.length ? tree : null
}

/** What `node` comes to under the allow list: the text of what is in use, or null; `orUsed` marks an OR. */
function choose(node, state) {
  switch (node.kind) {
    case 'id':
      return ALLOWED_LICENSES.includes(node.id) ? node.id : null
    case 'with':
      return ALLOWED_LICENSES.includes(node.id) ? `${node.id} WITH ${node.exception}` : null
    case 'and': {
      const parts = []
      for (const item of node.items) {
        const part = choose(item, state)
        if (part === null) return null
        parts.push(part)
      }
      return parts.join(' AND ')
    }
    default: {
      for (const item of node.items) {
        const part = choose(item, state)
        if (part !== null) {
          state.orUsed = true
          return part
        }
      }
      return null
    }
  }
}

/**
 * The license in use for `expression` (the second column of the summary), or null when it does not
 * pass. WITH binds tighter than AND, AND tighter than OR; `X WITH Y` is judged by X; every branch of an
 * AND has to pass and is written as it came; an OR takes its leftmost branch that passes and is written
 * `<that branch> (declared: <the expression>)`. No license, UNLICENSED, `SEE LICENSE IN …` and what
 * cannot be parsed are null.
 */
export function chooseLicense(expression) {
  if (typeof expression !== 'string') return null
  const text = expression.trim()
  if (text === '' || text.toUpperCase() === 'UNLICENSED' || /^SEE LICENSE IN\b/iu.test(text)) {
    return null
  }
  const tree = parseExpression(tokenize(text))
  if (tree === null) return null
  const state = { orUsed: false }
  const chosen = choose(tree, state)
  if (chosen === null) return null
  return state.orUsed ? `${chosen} (declared: ${text})` : chosen
}

// ---------------------------------------------------------------------------------------------
// licensePlugin

const OUT_LICENSES = fileURLToPath(new URL('../out/licenses', import.meta.url))
const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url))

/** `a` before `b` by code point (`<`, not locale order), so that the output is the same everywhere. */
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** The `Entry` of the spec for a dependency the license plugin found. */
function toEntry(dependency) {
  const { author, repository } = dependency
  return {
    name: String(dependency.name),
    version: String(dependency.version ?? ''),
    license: typeof dependency.license === 'string' ? dependency.license : null,
    licenseText: dependency.licenseText ?? null,
    noticeText: dependency.noticeText ?? null,
    author: author !== null && author !== undefined ? author.name : null,
    repository:
      typeof repository === 'string'
        ? repository
        : repository !== null && repository !== undefined && typeof repository.url === 'string'
          ? repository.url
          : null,
  }
}

/** A module id as a file path: no leading NUL, nothing from a `?` on; null for what is not a file. */
function moduleFile(id) {
  const cleaned = id.replace(/^\0/u, '').replace(/\?.*$/su, '')
  return isAbsolute(cleaned) && existsSync(cleaned) ? cleaned : null
}

/**
 * The plugins of one build (`main`, `preload` or `renderer`): rollup-plugin-license, set to track each
 * version of a package, to leave out private packages and to fail the build on a dependency whose license
 * does not pass `chooseLicense` or that says none; and one that writes `<dir>/<target>.json` (the
 * dependencies the build bundled, as `Entry` objects) and `<dir>/<target>.modules.json` (the files of
 * node_modules that went into the bundle, relative to the repository root), both sorted. Both run only
 * in a build, not in the dev server.
 */
export function licensePlugin(target, dir = OUT_LICENSES) {
  let found = []
  const license = rollupPluginLicense({
    thirdParty: {
      multipleVersions: true,
      includePrivate: false,
      allow: {
        test: (dependency) => chooseLicense(dependency.license) !== null,
        failOnUnlicensed: true,
        failOnViolation: true,
      },
      output: (dependencies) => {
        found = dependencies
      },
    },
  })
  const manifests = {
    name: `tenon-license-manifests-${target}`,
    apply: 'build',
    generateBundle(_options, bundle) {
      const entries = found
        .map(toEntry)
        .toSorted((a, b) => byCode(`${a.name}@${a.version}`, `${b.name}@${b.version}`))
      const files = new Set()
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue
        for (const [id, module] of Object.entries(output.modules)) {
          if (module.renderedLength === 0) continue
          const file = moduleFile(id)
          if (file === null || !file.split(sep).includes('node_modules')) continue
          files.add(relative(REPO_ROOT, file).split(sep).join('/'))
        }
      }
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, `${target}.json`), `${JSON.stringify(entries, null, 2)}\n`)
      writeFileSync(
        join(dir, `${target}.modules.json`),
        `${JSON.stringify([...files].toSorted(byCode), null, 2)}\n`,
      )
    },
  }
  return [{ ...license, apply: 'build' }, manifests]
}
