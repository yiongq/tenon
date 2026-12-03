// Writes the third-party license summary that every package carries as
// licenses/THIRD-PARTY-LICENSES.txt (docs/features/third-party-licenses/spec.md §接口, §汇总的格式).
//
// It runs after electron-vite build (the desktop `build` script) and reads only what is on this machine:
// the three manifests the license plugin wrote to out/licenses/, the installed packages, the
// hand-written supplement in packaging/third-party/ and the style sheets under src/, plus the output of
// `pnpm list`. Nothing here touches the network.
//
//   collectExternals  the packages electron-builder copies into the app, from the `pnpm list` tree
//   findInlined       the packages a pre-bundled dependency has inlined into its own code files
//   renderSummary     the text of the summary, from the entries it is given
//   run               the checks of the spec's 「run 的核对」 ①–⑤, then writes the summary
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chooseLicense } from './license-policy.mjs'

// ---------------------------------------------------------------------------------------------
// Small helpers

/** `a` before `b` by code point (not locale order), so that the output is the same everywhere. */
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

const keyOf = (item) => `${item.name}@${item.version}`

/** `name@version` as `{ name, version }`; the version starts after the last `@` that is not at 0. */
function splitKey(key) {
  const at = key.lastIndexOf('@')
  return at > 0 ? { name: key.slice(0, at), version: key.slice(at + 1) } : null
}

/** Line feeds only, no white space at a line's end, no blank line at either end of the text. */
function normalizeText(text) {
  return text
    .replace(/^﻿/u, '')
    .replace(/\r\n?/gu, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/^\n+/u, '')
    .replace(/\n+$/u, '')
}

const isBlank = (text) => typeof text !== 'string' || text.trim() === ''

/** The license ids a license in use is written with: no `(declared: …)`, no AND, no WITH exception. */
function licenseIds(inUse) {
  return inUse
    .replace(/ \(declared: [\s\S]*\)$/u, '')
    .split(' AND ')
    .map((part) => (part.split(' WITH ')[0] ?? part).trim())
}

/** The top-level OR branches of an expression, with one pair of parentheses around all of it taken off. */
function orBranches(expression) {
  let text = expression.trim()
  while (text.startsWith('(') && text.endsWith(')')) {
    let depth = 0
    let wraps = true
    for (let at = 0; at < text.length - 1; at += 1) {
      if (text[at] === '(') depth += 1
      else if (text[at] === ')') depth -= 1
      if (depth === 0) {
        wraps = false
        break
      }
    }
    if (!wraps) break
    text = text.slice(1, -1).trim()
  }
  const branches = []
  let depth = 0
  let from = 0
  for (const match of text.matchAll(/[()]|\s+OR\s+/gu)) {
    if (match[0] === '(') depth += 1
    else if (match[0] === ')') depth -= 1
    else if (depth === 0) {
      branches.push(text.slice(from, match.index).trim())
      from = match.index + match[0].length
    }
  }
  branches.push(text.slice(from).trim())
  return branches
}

// ---------------------------------------------------------------------------------------------
// collectExternals

/**
 * The packages in the app: from the root of the `pnpm list` tree along `dependencies` and
 * `optionalDependencies` (what electron-builder follows), once for each `名@版本`, in order. A private
 * package is not one of them (its own dependencies are still followed), and neither is one whose
 * folder is not on this machine (an optional package of another platform).
 *
 * pnpm 10.29.3 and later print a repeated subtree once: every later occurrence is a childless
 * `deduped` placeholder with the same `path`, and it can come before the node that has the children.
 * A placeholder is a package of the app but has nothing to walk, and does not count as the walk of
 * its folder, which is done at the node that has the children.
 */
export function collectExternals(tree, readPackageJson) {
  const found = new Map()
  const seen = new Set()
  const visit = (node, key) => {
    const manifest = readPackageJson(node.path)
    if (manifest === null) return
    const name = manifest.name ?? node.name ?? node.from ?? key
    const version = manifest.version ?? node.version
    if (manifest.private !== true && !found.has(`${name}@${version}`)) {
      found.set(`${name}@${version}`, { name, version, dir: node.path })
    }
    if (node.deduped === true || seen.has(node.path)) return
    seen.add(node.path)
    walkChildren(node)
  }
  const walkChildren = (node) => {
    for (const field of ['dependencies', 'optionalDependencies']) {
      for (const [key, child] of Object.entries(node[field] ?? {})) visit(child, key)
    }
  }
  for (const root of tree) walkChildren(root)
  return [...found.values()].toSorted((a, b) => byCode(keyOf(a), keyOf(b)))
}

// ---------------------------------------------------------------------------------------------
// findInlined

const CODE_FILE = /\.(?:js|mjs|cjs)$/u
const PNPM_FOLDER = /\.pnpm\/([^/\n]+)\/node_modules\/((?:@[^/\n]+\/)?[^/\n]+)\//u
const REGION_MARK =
  /\/\/#region [^\n]*?\.pnpm\/([^/\n]+)\/node_modules\/((?:@[^/\n]+\/)?[^/\n]+)\//gu

/** `名@版本` of a `.pnpm/<目录>/node_modules/<名>/` folder: the version is cut at the first `_` or `(`. */
function pnpmPackage(directory, name) {
  const prefix = `${name.replace('/', '+')}@`
  if (!directory.startsWith(prefix)) return null
  const version = directory.slice(prefix.length).split(/[_(]/u)[0]
  return version === undefined || version === '' ? null : `${name}@${version}`
}

/**
 * The packages that code files have inlined, as `名@版本` → the package the file is in (`名@版本`). A
 * pre-bundled dependency leaves `//#region ../../node_modules/.pnpm/<目录>/node_modules/<名>/…` before
 * what it took in; only .js, .mjs and .cjs files count (a .d.ts or a source map only names types).
 */
export function findInlined(files) {
  const found = new Map()
  for (const { path, text } of files) {
    if (!CODE_FILE.test(path) || !text.includes('//#region')) continue
    const place = PNPM_FOLDER.exec(path.replaceAll('\\', '/'))
    const host = place === null ? null : pnpmPackage(place[1], place[2])
    for (const mark of text.matchAll(REGION_MARK)) {
      const inlined = pnpmPackage(mark[1], mark[2])
      if (inlined === null || inlined === host || found.has(inlined)) continue
      found.set(inlined, host ?? '(unknown package)')
    }
  }
  return found
}

// ---------------------------------------------------------------------------------------------
// renderSummary

const WHERE_ORDER = {
  bundled: 0,
  node_modules: 1,
  inlined: 2,
  css: 3,
  font: 4,
  native: 5,
  electron: 6,
}
const RELEASE_PLATFORMS = new Set(['macOS arm64', 'Linux x64'])

/** A `Where` for this platform string: the macOS value on macOS, the Linux one everywhere else. */
function whereFor(value, platform) {
  if (typeof value !== 'object' || value === null) return value
  return platform.startsWith('macOS') || platform.startsWith('darwin') ? value.darwin : value.linux
}

/** The name of whoever wrote a package: a string as it is, an object by its `name`. */
function holderOf(author) {
  if (typeof author === 'string') return author.trim()
  if (author !== null && typeof author === 'object' && typeof author.name === 'string') {
    return author.name.trim()
  }
  return ''
}

/** The license in use for a supplement entry: what it chose, or what it says (an approved one). */
function supplementLicense(entry) {
  if (entry.choose !== undefined) return `${entry.choose} (declared: ${entry.license})`
  return chooseLicense(entry.license) ?? entry.license
}

function describeLicense(license) {
  return license === null || license === undefined ? 'no license' : `license ${license}`
}

/**
 * The text of the summary (UTF-8, line feeds only, one at the end). See the spec's 「汇总的格式」: a first
 * line, a few lines of explanation, `== Index ==` with one row per `名@版本` in code point order, and
 * `== Texts ==` with the numbered full texts, a text that is the same after normalizing only once.
 */
export function renderSummary(input) {
  const { version, platform, spdxText } = input
  const rows = new Map()
  const rowFor = (key) => {
    let row = rows.get(key)
    if (row === undefined) {
      row = {
        key,
        tokens: new Map(),
        pkg: null,
        supplement: null,
        crate: null,
        licenseText: null,
        noticeText: null,
        extra: [],
      }
      rows.set(key, row)
    }
    return row
  }
  const takePackage = (row, order, token, entry) => {
    row.tokens.set(order, token)
    row.pkg ??= entry
    if (isBlank(row.licenseText) && !isBlank(entry.licenseText)) row.licenseText = entry.licenseText
    if (isBlank(row.noticeText) && !isBlank(entry.noticeText)) row.noticeText = entry.noticeText
  }
  for (const entry of input.bundled.toSorted((a, b) => byCode(keyOf(a), keyOf(b)))) {
    takePackage(rowFor(keyOf(entry)), WHERE_ORDER.bundled, 'bundled', entry)
  }
  for (const entry of input.external.toSorted((a, b) => byCode(keyOf(a), keyOf(b)))) {
    takePackage(rowFor(keyOf(entry)), WHERE_ORDER.node_modules, 'node_modules', entry)
  }
  for (const entry of input.supplement.toSorted((a, b) => byCode(keyOf(a), keyOf(b)))) {
    const host = entry.host ?? ''
    const kindToken = {
      inlined: `inlined in ${host}`,
      css: 'css',
      font: 'font',
      native: `native in ${host}`,
      electron: 'electron',
    }[entry.kind]
    if (entry.crates !== undefined) {
      for (const crate of entry.crates) {
        const row = rowFor(`${crate.name}@${crate.version}`)
        row.tokens.set(WHERE_ORDER.native, `native in ${host}`)
        row.crate = crate
      }
      continue
    }
    const row = rowFor(keyOf(entry))
    row.tokens.set(WHERE_ORDER[entry.kind], whereFor(entry.where, platform) ?? kindToken)
    row.supplement ??= entry
    if (isBlank(row.licenseText) && !isBlank(entry.licenseText)) row.licenseText = entry.licenseText
    if (entry.source !== undefined) row.extra.push(`source ${entry.source}`)
  }

  const texts = new Map()
  const numberOf = (text) => {
    const normalized = normalizeText(text)
    let number = texts.get(normalized)
    if (number === undefined) {
      number = texts.size + 1
      texts.set(normalized, number)
    }
    return number
  }
  /** The standard SPDX texts of the license in use, each after the line `describe(id)` gives. */
  const standardText = (key, inUse, describe) => {
    const blocks = licenseIds(inUse).map((id) => {
      const standard = spdxText(id)
      if (isBlank(standard)) throw new Error(`${key}: no standard text of ${id} to use`)
      return `${describe(id)}\n${normalizeText(standard)}`
    })
    return blocks.join('\n\n')
  }

  const lines = []
  for (const row of [...rows.values()].toSorted((a, b) => byCode(a.key, b.key))) {
    let license
    let fullText
    if (row.crate !== null) {
      license = chooseLicense(row.crate.license)
      if (license === null) {
        throw new Error(
          `${row.key}: ${describeLicense(row.crate.license)} does not pass the allow list`,
        )
      }
      fullText = `text ${numberOf(
        standardText(
          row.key,
          license,
          (id) => `Standard SPDX text of ${id}; crate copyright notices not reproduced.`,
        ),
      )}`
    } else if (row.pkg !== null) {
      license = chooseLicense(row.pkg.license)
      if (license === null) {
        throw new Error(
          `${row.key}: ${describeLicense(row.pkg.license)} does not pass the allow list`,
        )
      }
      fullText = textOf(row, license, row.pkg)
    } else {
      const entry = row.supplement
      license = supplementLicense(entry)
      const see = whereFor(entry.see, platform)
      fullText = see === undefined ? textOf(row, license, null) : `see ${see}`
    }
    const where = [...row.tokens.entries()]
      .toSorted(([a], [b]) => a - b)
      .map(([, token]) => token)
      .join(', ')
    const extra =
      row.crate !== null ? (row.crate.inferred === true ? ['version inferred'] : []) : row.extra
    lines.push([row.key, license, where, fullText, ...extra].join(' | '))
  }

  /** `text N` or `text N, notice M` for a row, from its text, its NOTICE or the standard text. */
  function textOf(row, license, pkg) {
    let body = row.licenseText
    if (isBlank(body)) {
      const author = pkg === null ? '' : holderOf(pkg.author)
      const repository = pkg?.repository
      const name = splitKey(row.key)?.name ?? row.key
      const holder =
        author !== ''
          ? author
          : `the ${name} authors${typeof repository === 'string' && repository !== '' ? ` (${repository})` : ''}`
      body = standardText(
        row.key,
        license,
        (id) => `Generated from the SPDX text of ${id}. Copyright holder: ${holder}`,
      )
    }
    const text = `text ${numberOf(body)}`
    return isBlank(row.noticeText) ? text : `${text}, notice ${numberOf(row.noticeText)}`
  }

  const release = RELEASE_PLATFORMS.has(platform)
  const output = [
    `Third-party software in Tenon ${version} for ${platform}${release ? '' : ' (not a release target)'}`,
    '',
    'This file lists the third-party components in this package: the license each one is used under,',
    'where it is in the package, and the full text of that license. It is generated when Tenon is built.',
    '',
    'Each line of the index reads: name@version | license in use | where in the package | full text.',
    '- "A (declared: B)": the package declares B, an OR choice, and Tenon uses it under A.',
    '- "bundled": compiled into the JavaScript of Tenon; "node_modules": a package copied into the app;',
    '  "inlined in X": the code of a package that X has built into its own files; "css", "font": taken',
    '  in by a style sheet; "native in X": a native library linked into the binary of X; "electron":',
    '  part of the Electron runtime. A path in "where" is relative to the resources folder.',
    '- "text N": the full text is number N under Texts; "notice M": the NOTICE file of the package.',
    '- "see PATH": the full text is the file PATH of this package, relative to the resources folder.',
    '- "source URL": where the source of a native library can be had.',
    '- "version inferred": the version of a Rust library is worked out, not read from the binary: from the',
    '  dependency graph of its crate, and for std, core and alloc from the Rust release the binary was',
    '  built with. Rust libraries are listed by name, version and license, with one standard text for',
    '  each license; their copyright notices are not reproduced.',
    '',
    '== Index ==',
    ...lines,
    '',
    '== Texts ==',
  ]
  for (const [text, number] of [...texts.entries()].toSorted(([, a], [, b]) => a - b)) {
    output.push('', `-- text ${number} --`, text)
  }
  return `${output.join('\n')}\n`
}

// ---------------------------------------------------------------------------------------------
// run

/** The files below `folder`, as paths; a symbolic link is not followed. */
function* filesBelow(folder) {
  for (const item of readdirSync(folder, { withFileTypes: true }).toSorted((a, b) =>
    byCode(a.name, b.name),
  )) {
    const path = join(folder, item.name)
    if (item.isDirectory()) yield* filesBelow(path)
    else if (item.isFile()) yield path
  }
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

/** The package.json in `dir`, or null when the folder is not there. */
function readPackageJsonIn(dir) {
  const file = join(dir, 'package.json')
  return existsSync(file) ? readJson(file) : null
}

/** The text of the first file of `dir` (not of the folders below it) whose name matches `pattern`. */
function readNamedFile(dir, pattern) {
  if (!existsSync(dir)) return null
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((item) => item.isFile() && pattern.test(item.name))
    .map((item) => item.name)
    .toSorted(byCode)
  return names[0] === undefined ? null : readFileSync(join(dir, names[0]), 'utf8')
}

const LICENSE_FILE = /^(?:licen[sc]e|copying)(?:\.(?:md|txt))?$/iu
const NOTICE_FILE = /^notice(?:\.(?:md|txt))?$/iu

/** The license field of a package.json as an SPDX expression, or null (the old `licenses` list too). */
function licenseOf(manifest) {
  const { license, licenses } = manifest
  if (typeof license === 'string') return license
  if (typeof license?.type === 'string') return license.type
  if (Array.isArray(licenses) && licenses.length > 0) {
    return `(${licenses.map((one) => (typeof one === 'string' ? one : one.type)).join(' OR ')})`
  }
  return null
}

/** The name in an author field: an object's `name`, or a string without its `<email>` and `(url)`. */
function authorOf(manifest) {
  const { author } = manifest
  if (typeof author === 'string') {
    return (
      author
        .replace(/<[^>]*>/gu, '')
        .replace(/\([^)]*\)/gu, '')
        .trim() || null
    )
  }
  return typeof author?.name === 'string' && author.name !== '' ? author.name : null
}

function repositoryOf(manifest) {
  const { repository } = manifest
  if (typeof repository === 'string') return repository
  return typeof repository?.url === 'string' ? repository.url : null
}

/** The `Entry` of a package that is copied into the app, read from its folder. */
function entryOfPackage(ref) {
  const manifest = readJson(join(ref.dir, 'package.json'))
  return {
    name: ref.name,
    version: ref.version,
    license: licenseOf(manifest),
    licenseText: readNamedFile(ref.dir, LICENSE_FILE),
    noticeText: readNamedFile(ref.dir, NOTICE_FILE),
    author: authorOf(manifest),
    repository: repositoryOf(manifest),
  }
}

/** The `@import` and `url()` references of a style sheet that are neither paths, fragments nor addresses. */
function barePackages(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//gu, '')
  const references = [
    ...[...text.matchAll(/@import\s+(?:url\(\s*)?(["'])([^"']+)\1/gu)].map((m) => m[2]),
    ...[...text.matchAll(/url\(\s*(["']?)([^'")\s]+)\1\s*\)/gu)].map((m) => m[2]),
  ]
  const names = new Set()
  for (const reference of references) {
    const value = reference.trim()
    if (value === '' || /^[./#]/u.test(value) || /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(value)) continue
    const segments = value.split('/')
    names.add(value.startsWith('@') ? segments.slice(0, 2).join('/') : segments[0])
  }
  return names
}

/**
 * Makes the summary for one platform: the checks ①–⑤ of the spec, then the text. Throws an error that
 * names everything that is wrong, and writes nothing, when a check fails.
 */
export function run({ desktopDir, platform, arch, tree }) {
  const root = resolve(desktopDir, '..', '..')
  const licensesDir = join(desktopDir, 'out', 'licenses')
  const thirdParty = join(desktopDir, 'packaging', 'third-party')
  const problems = []
  const version = String(readJson(join(desktopDir, 'package.json')).version)

  const label =
    platform === 'darwin' && arch === 'arm64'
      ? 'macOS arm64'
      : platform === 'linux' && arch === 'x64'
        ? 'Linux x64'
        : `${platform}-${arch}`
  const release = RELEASE_PLATFORMS.has(label)
  const resolvePath = (value) => {
    const chosen =
      typeof value === 'object' && value !== null
        ? platform === 'darwin'
          ? value.darwin
          : value.linux
        : value
    return typeof chosen === 'string' ? chosen.replaceAll('<arch>', arch) : undefined
  }

  // The supplement of this platform: entries without `platforms`, and on a release platform those that
  // name it.
  const supplement = readJson(join(thirdParty, 'supplement.json')).filter(
    (entry) => entry.platforms === undefined || (release && entry.platforms.includes(label)),
  )

  // What the three builds bundled.
  const bundled = new Map()
  const moduleFiles = new Set()
  for (const target of ['main', 'preload', 'renderer']) {
    for (const entry of readJson(join(licensesDir, `${target}.json`))) {
      if (!bundled.has(keyOf(entry))) bundled.set(keyOf(entry), entry)
    }
    for (const file of readJson(join(licensesDir, `${target}.modules.json`))) {
      moduleFiles.add(resolve(root, file))
    }
  }

  // What is copied into the app.
  const externalRefs = collectExternals(tree, readPackageJsonIn)
  const external = externalRefs.map(entryOfPackage)

  // ① Every package has a license that passes.
  for (const entry of [...bundled.values(), ...external]) {
    if (chooseLicense(entry.license) === null) {
      problems.push(
        `${keyOf(entry)}: ${describeLicense(entry.license)} does not pass the allow list`,
      )
    }
  }

  // ② The packages that other packages have inlined.
  const scanned = []
  const nativeFiles = new Set()
  const codeFiles = new Set(moduleFiles)
  for (const ref of externalRefs) {
    for (const file of filesBelow(ref.dir)) {
      if (CODE_FILE.test(file)) codeFiles.add(file)
      else if (file.endsWith('.node')) nativeFiles.add(keyOf(ref))
    }
  }
  for (const file of [...codeFiles].toSorted(byCode)) {
    if (CODE_FILE.test(file) && existsSync(file))
      scanned.push({ path: file, text: readFileSync(file, 'utf8') })
  }
  const inlined = findInlined(scanned)
  const inlinedEntries = new Map(
    supplement.filter((entry) => entry.kind === 'inlined').map((entry) => [keyOf(entry), entry]),
  )
  for (const [key, host] of inlined) {
    const entry = inlinedEntries.get(key)
    if (entry === undefined) {
      if (!bundled.has(key)) {
        problems.push(
          `${key}: inlined in ${host}, and in no manifest and no inlined entry of the supplement`,
        )
      }
    } else if (entry.host !== host) {
      problems.push(`${key}: found inlined in ${host}, but the supplement says ${entry.host}`)
    }
  }
  for (const key of inlinedEntries.keys()) {
    if (!inlined.has(key))
      problems.push(`${key}: the supplement lists it as inlined, but no file has it`)
  }

  // ③ The packages that only a style sheet takes in.
  const sheetNames = new Set()
  const srcDir = join(desktopDir, 'src')
  if (existsSync(srcDir)) {
    for (const file of filesBelow(srcDir)) {
      if (file.endsWith('.css')) {
        for (const name of barePackages(readFileSync(file, 'utf8'))) sheetNames.add(name)
      }
    }
  }
  const sheetEntries = supplement.filter((entry) => entry.kind === 'css' || entry.kind === 'font')
  const installedOf = (name) => readPackageJsonIn(join(desktopDir, 'node_modules', name))
  const sheetVersions = new Map()
  for (const name of [...sheetNames].toSorted(byCode)) {
    if (!sheetEntries.some((entry) => entry.name === name)) {
      problems.push(
        `${name}: a style sheet takes it in, and the supplement has no css or font entry for it`,
      )
    }
  }
  for (const entry of sheetEntries) {
    if (!sheetNames.has(entry.name)) {
      problems.push(
        `${entry.name}: a ${entry.kind} entry of the supplement that no style sheet refers to`,
      )
    }
    const installed = installedOf(entry.name)
    if (installed === null) {
      problems.push(
        `${entry.name}: a ${entry.kind} entry of the supplement whose package is not installed`,
      )
      continue
    }
    if (licenseOf(installed) !== entry.license) {
      problems.push(
        `${entry.name}: the supplement says ${entry.license}, the installed package says ${licenseOf(installed)}`,
      )
    }
    sheetVersions.set(entry.name, String(installed.version))
  }

  // ④ What each entry of the supplement says.
  const versionsOfHost = (name) => {
    const versions = new Set()
    for (const entry of [...bundled.values(), ...external])
      if (entry.name === name) versions.add(entry.version)
    if (name === 'electron') {
      const installed = installedOf('electron')
      if (installed !== null) versions.add(String(installed.version))
    }
    return versions
  }
  const readText = (name) => {
    for (const file of [join(thirdParty, 'texts', name), join(thirdParty, name)]) {
      if (existsSync(file)) return readFileSync(file, 'utf8')
    }
    return null
  }
  const nativeHosts = new Set(
    supplement.filter((entry) => entry.kind === 'native').map((entry) => entry.host),
  )
  const items = []
  for (const entry of supplement) {
    const entryProblems = problems.length
    const title = `${entry.name}${entry.version === undefined ? '' : `@${entry.version}`}`
    if (chooseLicense(entry.license) === null && isBlank(entry.approvedBy)) {
      problems.push(
        `${title}: ${describeLicense(entry.license)} does not pass the allow list and has no approvedBy`,
      )
    }
    if (entry.choose !== undefined && !orBranches(entry.license).includes(entry.choose)) {
      problems.push(`${title}: choose ${entry.choose} is not a branch of ${entry.license}`)
    }
    for (const crate of entry.crates ?? []) {
      if (chooseLicense(crate.license) === null) {
        problems.push(
          `${crate.name}@${crate.version}: ${describeLicense(crate.license)} does not pass the allow list`,
        )
      }
    }
    if (entry.kind !== 'css' && entry.kind !== 'font' && entry.version === undefined) {
      problems.push(`${title}: an entry of kind ${entry.kind} has no version`)
    }
    if (['inlined', 'native', 'electron'].includes(entry.kind)) {
      const host = entry.host === undefined ? null : splitKey(entry.host)
      if (host === null) {
        problems.push(`${title}: an entry of kind ${entry.kind} needs a host written name@version`)
      } else {
        const versions = versionsOfHost(host.name)
        if (!versions.has(host.version)) {
          problems.push(
            `${title}: host ${entry.host} but ${
              versions.size === 0
                ? 'it is not installed'
                : `the installed version is ${[...versions].join(', ')}`
            }`,
          )
        }
      }
    }
    if (entry.kind === 'native' && isBlank(entry.source)) {
      problems.push(`${title}: a native entry needs a source`)
    }
    if (entry.kind === 'font' && (entry.see === undefined || entry.text !== undefined)) {
      problems.push(`${title}: a font entry takes only see`)
    }
    let licenseText = null
    if (entry.text !== undefined) {
      licenseText = readText(entry.text)
      if (licenseText === null) problems.push(`${title}: the text file ${entry.text} is not there`)
    } else if (entry.kind === 'css') {
      licenseText = readNamedFile(join(desktopDir, 'node_modules', entry.name), LICENSE_FILE)
    } else if (entry.crates === undefined && entry.see === undefined) {
      problems.push(`${title}: an entry needs a text or a see`)
    }
    if (problems.length > entryProblems) continue
    const item = {
      ...entry,
      version: entry.version ?? sheetVersions.get(entry.name) ?? '',
      licenseText,
    }
    const where = resolvePath(entry.where)
    const see = resolvePath(entry.see)
    delete item.where
    delete item.see
    if (where !== undefined) item.where = where
    if (see !== undefined) item.see = see
    items.push(item)
  }

  // ⑤ On a release platform every package with a .node file is the host of a native entry.
  if (release) {
    for (const key of [...nativeFiles].toSorted(byCode)) {
      if (!nativeHosts.has(key)) {
        problems.push(`${key}: has a .node file and is not the host of a native entry for ${label}`)
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `third-party license check failed:\n${problems.map((one) => `- ${one}`).join('\n')}`,
    )
  }

  const spdxText = (id) => {
    const file = join(thirdParty, 'spdx', `${id}.txt`)
    return /^[A-Za-z0-9.+-]+$/u.test(id) && existsSync(file) ? readFileSync(file, 'utf8') : null
  }
  const summary = renderSummary({
    version,
    platform: label,
    bundled: [...bundled.values()],
    external,
    supplement: items,
    spdxText,
  })
  mkdirSync(licensesDir, { recursive: true })
  writeFileSync(join(licensesDir, 'THIRD-PARTY-LICENSES.txt'), summary)
}

// ---------------------------------------------------------------------------------------------
// The command line

/** Makes the summary of this machine: a failure deletes the old summary, says why on stderr and is 1. */
function main() {
  const desktopDir = fileURLToPath(new URL('..', import.meta.url))
  try {
    const listed = execFileSync('pnpm', ['list', '--prod', '--json', '--depth', 'Infinity'], {
      cwd: desktopDir,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    run({ desktopDir, platform: process.platform, arch: process.arch, tree: JSON.parse(listed) })
    return 0
  } catch (error) {
    rmSync(join(desktopDir, 'out', 'licenses', 'THIRD-PARTY-LICENSES.txt'), { force: true })
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    return 1
  }
}

// Run only as the entry file, not when a test imports it.
if (
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = main()
}
