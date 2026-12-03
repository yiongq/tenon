/**
 * docs/features/third-party-licenses/spec.md, `run` on fixtures: 验收 7 (the inlined packages), 13
 * (the style sheets), 14 (what a supplement entry may say), 16 (the host's version), 17 (the platform),
 * and the checks of ① that stop a license that does not pass `chooseLicense` (验收 5).
 *
 * `run({ desktopDir, platform, arch, tree })` reads a desktop folder inside a repository and writes
 * `out/licenses/THIRD-PARTY-LICENSES.txt`, or throws and names what is wrong. The folder is a hand-written
 * fixture (`baselineSpec` in `test/support/licenses.ts`, built fresh into a temporary folder for each
 * case): what the plugin would have written for the three builds, the installed packages, the
 * supplement and the style sheets. It stands in for the real repository on these behaviours: the
 * layout of `<root>/apps/desktop` and `<root>/node_modules/.pnpm/<名>@<版本>/node_modules/<名>`, the
 * paths of the modules lists taken from the repository root, and the packages found from
 * `<desktopDir>/node_modules`. A case changes what it is about in that baseline and leaves the rest.
 *
 * Messages are checked for what the spec asks ("点名": the name of what is wrong; 验收 16: both
 * versions), not for their wording.
 */
import { afterEach, expect, it } from 'vitest'
import {
  baselineSpec,
  bothTextPlaces,
  generatorModule,
  materialize,
  normalizeText,
  parseSummary,
  removeFixtures,
  rowOf,
  runOn,
  textNumbersOf,
  thrownMessage,
  writeText,
} from '../support/licenses.js'
import type {
  EntryShape,
  FixtureSpec,
  ParsedSummary,
  SupplementShape,
} from '../support/licenses.js'

afterEach(removeFixtures)

// ---------------------------------------------------------------------------------------------
// Helpers

async function summaryOf(
  spec: FixtureSpec,
  platform = 'darwin',
  arch = 'arm64',
): Promise<ParsedSummary> {
  return parseSummary(await runOn(materialize(spec), platform, arch))
}

async function failureOf(spec: FixtureSpec, platform = 'darwin', arch = 'arm64'): Promise<string> {
  const generator = await generatorModule()
  const fixture = materialize(spec)
  return thrownMessage(() =>
    generator.run({ desktopDir: fixture.desktopDir, platform, arch, tree: fixture.tree }),
  )
}

function manifestEntry(name: string, version: string, over: Partial<EntryShape> = {}): EntryShape {
  return {
    name,
    version,
    license: 'MIT',
    licenseText: `MIT License\n\nCopyright (c) the ${name} authors\n`,
    noticeText: null,
    author: 'Someone',
    repository: `https://example.test/${name}`,
    ...over,
  }
}

function supplementOf(spec: FixtureSpec, name: string): SupplementShape {
  const found = spec.supplement.find((entry) => entry.name === name)
  if (found === undefined) throw new Error(`the baseline has no supplement entry ${name}`)
  return found
}

function region(directory: string, name: string, file: string): string {
  return `//#region ../../node_modules/.pnpm/${directory}/node_modules/${name}/${file}\nexport const x = 1\n//#endregion\n`
}

const keysOf = (summary: ParsedSummary): string[] => summary.rows.map((row) => row.key)

// ---------------------------------------------------------------------------------------------
// The fixture as it is: what a passing run writes

it('third-party-licenses 验收 7: run writes the summary of a fixture whose found inlined package is in the supplement with the host it names', async () => {
  const fixture = materialize(baselineSpec())
  const text = await runOn(fixture, 'darwin', 'arm64')
  const summary = parseSummary(text)
  expect(summary.first).toBe('Third-party software in Tenon 0.1.1 for macOS arm64')
  expect(keysOf(summary)).toEqual([
    'bundled-a@1.0.0',
    'chromium@electron-44.4.1',
    'css-pkg@5.1.0',
    'electron@44.4.1',
    'ffmpeg@electron-44.4.1',
    'font-pkg@1.0.0',
    'host-pkg@1.0.0',
    'inl-x@2.0.0',
    'native-host@3.0.0',
    'native-lib@1.2.3',
  ])
  expect(rowOf(summary, 'bundled-a@1.0.0').where).toBe('bundled')
  expect(rowOf(summary, 'host-pkg@1.0.0').where).toBe('node_modules')
  expect(rowOf(summary, 'native-host@3.0.0').where).toBe('node_modules')
  expect(rowOf(summary, 'inl-x@2.0.0').where).toBe('inlined in host-pkg@1.0.0')
  expect(rowOf(summary, 'css-pkg@5.1.0').where).toBe('css')
  expect(rowOf(summary, 'font-pkg@1.0.0').where).toBe('font')
  expect(rowOf(summary, 'native-lib@1.2.3').where).toBe('native in native-host@3.0.0')
  expect(rowOf(summary, 'native-lib@1.2.3').extra).toEqual([
    'source https://example.test/native-lib',
  ])
  expect(rowOf(summary, 'electron@44.4.1').where).toBe('electron')
  expect(rowOf(summary, 'font-pkg@1.0.0').license).toBe('OFL-1.1')
  expect(rowOf(summary, 'font-pkg@1.0.0').fullText).toBe('see licenses/OFL-1.1.txt')
  expect(rowOf(summary, 'electron@44.4.1').fullText).toBe('see LICENSE.electron.txt')
  expect(rowOf(summary, 'chromium@electron-44.4.1').license).toBe('LicenseRef-Chromium')
  expect(rowOf(summary, 'chromium@electron-44.4.1').fullText).toBe('see LICENSES.chromium.html')
  expect(rowOf(summary, 'ffmpeg@electron-44.4.1').license).toBe('LGPL-2.1-or-later')
  expect(rowOf(summary, 'ffmpeg@electron-44.4.1').fullText).toBe('see LICENSES.chromium.html')
  // No path of the machine the summary was made on, and the same bytes the second time.
  expect(text).not.toContain(fixture.root)
  expect(await runOn(fixture, 'darwin', 'arm64')).toBe(text)
})

it('third-party-licenses 验收 7: run opens the summary with the version of the desktop package.json it is given', async () => {
  const spec = baselineSpec()
  spec.version = '7.8.9'
  expect((await summaryOf(spec, 'linux', 'x64')).first).toBe(
    'Third-party software in Tenon 7.8.9 for Linux x64',
  )
})

// ---------------------------------------------------------------------------------------------
// 验收 7: the inlined packages

it('third-party-licenses 验收 7: run throws, naming it, when an inlined package is found that is in no manifest and no supplement entry', async () => {
  const spec = baselineSpec()
  const host = spec.packages.find((pkg) => pkg.name === 'host-pkg')
  if (host?.files === undefined) throw new Error('the baseline has no host-pkg')
  host.files['index.mjs'] += region('ghost@1.2.3', 'ghost', 'index.js')
  expect(await failureOf(spec)).toContain('ghost')
})

it('third-party-licenses 验收 7: run takes an inlined package that is in a manifest as covered, and writes it as bundled', async () => {
  const spec = baselineSpec()
  const host = spec.packages.find((pkg) => pkg.name === 'host-pkg')
  if (host?.files === undefined) throw new Error('the baseline has no host-pkg')
  host.files['index.mjs'] += region('ghost@1.2.3', 'ghost', 'index.js')
  spec.manifests.main.push(manifestEntry('ghost', '1.2.3'))
  const summary = await summaryOf(spec)
  expect(keysOf(summary).filter((key) => key === 'ghost@1.2.3')).toHaveLength(1)
  expect(rowOf(summary, 'ghost@1.2.3').where).toBe('bundled')
})

it('third-party-licenses 验收 7: run throws, naming it, when a supplement inlined entry is not found in any file', async () => {
  const spec = baselineSpec()
  const host = spec.packages.find((pkg) => pkg.name === 'host-pkg')
  if (host?.files === undefined) throw new Error('the baseline has no host-pkg')
  host.files['index.mjs'] = 'export const inlX = 1\n'
  expect(await failureOf(spec)).toContain('inl-x')
})

it('third-party-licenses 验收 7: run throws, naming it, when the host an inlined package is found in is not the host its supplement entry names', async () => {
  const spec = baselineSpec()
  spec.packages.push({ name: 'other-pkg', version: '1.0.0', inTree: true })
  supplementOf(spec, 'inl-x').host = 'other-pkg@1.0.0'
  expect(await failureOf(spec)).toContain('inl-x')
})

it('third-party-licenses 验收 7: run finds an inlined package in a file a build bundled, through the modules list of that build', async () => {
  const spec = baselineSpec()
  const file = 'node_modules/.pnpm/host-b@1.0.0/node_modules/host-b/index.mjs'
  spec.manifests.main.push(manifestEntry('host-b', '1.0.0'))
  spec.moduleFiles.main[file] = region('inl-y@1.0.0', 'inl-y', 'index.js')
  const entry: SupplementShape = {
    kind: 'inlined',
    name: 'inl-y',
    version: '1.0.0',
    license: 'MIT',
    host: 'host-b@1.0.0',
    text: 'inl-y.txt',
  }
  spec.thirdParty = {
    ...spec.thirdParty,
    ...bothTextPlaces('inl-y.txt', 'MIT License\n\nCopyright (c) the inl-y authors\n'),
  }
  // Without the supplement entry the package found there is an error ...
  expect(await failureOf(spec)).toContain('inl-y')
  // ... and with it, a row.
  spec.supplement.push(entry)
  const summary = await summaryOf(spec)
  expect(rowOf(summary, 'inl-y@1.0.0').where).toBe('inlined in host-b@1.0.0')
})

// ---------------------------------------------------------------------------------------------
// 验收 5: a license that does not pass chooseLicense stops the run (check ①)

it('third-party-licenses 验收 5: run throws, naming it, when a bundled package of a manifest has a license that does not pass chooseLicense', async () => {
  for (const license of ['GPL-3.0-only', 'MPL-2.0', null]) {
    const spec = baselineSpec()
    const bundled = spec.manifests.main[0]
    if (bundled === undefined) throw new Error('the baseline has no bundled package')
    bundled.license = license
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    expect(await failureOf(spec), `license ${String(license)}`).toContain('bundled-a')
  }
})

it('third-party-licenses 验收 5: run throws, naming it, when a package of the app has a license that does not pass chooseLicense or has none', async () => {
  for (const license of ['GPL-3.0-only', 'LGPL-2.1-or-later', null]) {
    const spec = baselineSpec()
    const host = spec.packages.find((pkg) => pkg.name === 'host-pkg')
    if (host === undefined) throw new Error('the baseline has no host-pkg')
    host.license = license
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    expect(await failureOf(spec), `license ${String(license)}`).toContain('host-pkg')
  }
})

it('third-party-licenses 验收 5: run takes the branch of the allow list of an OR license of a package of the app, and writes it with the declaration', async () => {
  const spec = baselineSpec()
  const host = spec.packages.find((pkg) => pkg.name === 'host-pkg')
  if (host === undefined) throw new Error('the baseline has no host-pkg')
  host.license = '(BSD-3-Clause OR GPL-2.0)'
  const summary = await summaryOf(spec)
  expect(rowOf(summary, 'host-pkg@1.0.0').license).toBe(
    'BSD-3-Clause (declared: (BSD-3-Clause OR GPL-2.0))',
  )
})

// The LICENSE and the NOTICE of a package that is copied into the app are read from its folder, and
// each is a text of the summary that the package's row names.

const APACHE_LICENSE_OF_NOTICED =
  'Apache License of noticed-pkg, its own wording\n\nCopyright (c) Noticed Co\n'
const NOTICE_OF_NOTICED = 'noticed-pkg\nCopyright 2020 Noticed Co\nThe notice of Noticed Co.\n'

it('third-party-licenses 验收 5: run puts the LICENSE and the NOTICE of a package of the app into the summary, each as a text its row names', async () => {
  const spec = baselineSpec()
  spec.packages.push({
    name: 'noticed-pkg',
    version: '2.0.0',
    inTree: true,
    license: 'Apache-2.0',
    licenseFile: APACHE_LICENSE_OF_NOTICED,
    noticeFile: NOTICE_OF_NOTICED,
  })
  const summary = await summaryOf(spec)
  const row = rowOf(summary, 'noticed-pkg@2.0.0')
  expect(row.where).toBe('node_modules')
  expect(row.fullText).toMatch(/^text \d+, notice \d+$/u)
  const [licenseNumber, noticeNumber] = textNumbersOf(row)
  expect(summary.texts.get(licenseNumber ?? -1)).toBe(normalizeText(APACHE_LICENSE_OF_NOTICED))
  expect(summary.texts.get(noticeNumber ?? -1)).toBe(normalizeText(NOTICE_OF_NOTICED))
})

it('third-party-licenses 验收 5: run reads the LICENSE of a package of the app under every file name the spec lists, and its own text, not a standard one', async () => {
  const names = ['LICENSE.md', 'licence.txt', 'COPYING', 'License']
  const spec = baselineSpec()
  for (const [index, name] of names.entries()) {
    spec.packages.push({
      name: `named-${index}`,
      version: '1.0.0',
      inTree: true,
      licenseFile: null,
      files: { [name]: `The words of the file ${name} of named-${index}\n` },
    })
  }
  const summary = await summaryOf(spec)
  for (const [index, name] of names.entries()) {
    const row = rowOf(summary, `named-${index}@1.0.0`)
    const [number] = textNumbersOf(row)
    expect(summary.texts.get(number ?? -1), `the file ${name}`).toBe(
      `The words of the file ${name} of named-${index}`,
    )
  }
})

it('third-party-licenses 验收 5: run reads the NOTICE of a package of the app under the names NOTICE.txt and notice.md, and a package without one has no notice', async () => {
  const names = ['NOTICE.txt', 'notice.md']
  const spec = baselineSpec()
  for (const [index, name] of names.entries()) {
    spec.packages.push({
      name: `with-notice-${index}`,
      version: '1.0.0',
      inTree: true,
      files: { [name]: `The notice ${name} of with-notice-${index}\n` },
    })
  }
  const summary = await summaryOf(spec)
  for (const [index, name] of names.entries()) {
    const row = rowOf(summary, `with-notice-${index}@1.0.0`)
    const numbers = textNumbersOf(row)
    expect(numbers, `the file ${name}`).toHaveLength(2)
    expect(summary.texts.get(numbers[1] ?? -1), `the file ${name}`).toBe(
      `The notice ${name} of with-notice-${index}`,
    )
  }
  expect(rowOf(summary, 'host-pkg@1.0.0').fullText, 'a package without a NOTICE').toMatch(
    /^text \d+$/u,
  )
})

// ---------------------------------------------------------------------------------------------
// 验收 13: the style sheets

it('third-party-licenses 验收 13: run throws, naming it, when a style sheet imports a package that the supplement does not have', async () => {
  const spec = baselineSpec()
  spec.css['styles/theme.css'] += "@import 'foo-css';\n"
  expect(await failureOf(spec)).toContain('foo-css')
})

it('third-party-licenses 验收 13: run throws, naming it, when a style sheet takes a url() from a package that the supplement does not have', async () => {
  const spec = baselineSpec()
  spec.css['styles/fonts.css'] += "@font-face {\n  src: url('ghost-font/files/g.woff2');\n}\n"
  expect(await failureOf(spec)).toContain('ghost-font')
})

it('third-party-licenses 验收 13: run reads style sheets in every folder under src/', async () => {
  const spec = baselineSpec()
  spec.css['renderer/src/deep/down/extra.css'] = "@import 'deep-css';\n"
  expect(await failureOf(spec)).toContain('deep-css')
})

it('third-party-licenses 验收 13: run throws, naming it, when a css or font entry is referenced by no style sheet', async () => {
  const noImport = baselineSpec()
  noImport.css['styles/theme.css'] = "@import './local.css';\n"
  expect(await failureOf(noImport), 'css entry').toContain('css-pkg')
  const noUrl = baselineSpec()
  noUrl.css['styles/fonts.css'] = '/* no font here */\n'
  expect(await failureOf(noUrl), 'font entry').toContain('font-pkg')
})

it('third-party-licenses 验收 13: run throws, naming it, when the license of a css entry is not the license of the installed package', async () => {
  const spec = baselineSpec()
  spec.installed['css-pkg'] = { version: '5.1.0', license: 'ISC' }
  expect(await failureOf(spec)).toContain('css-pkg')
  const font = baselineSpec()
  font.installed['font-pkg'] = { version: '1.0.0', license: 'MIT' }
  expect(await failureOf(font), 'font entry').toContain('font-pkg')
})

it('third-party-licenses 验收 13: run takes the version of a css or font entry from the installed package', async () => {
  const spec = baselineSpec()
  spec.installed['css-pkg'] = { version: '9.9.9', license: 'MIT' }
  spec.installed['font-pkg'] = { version: '8.8.8', license: 'OFL-1.1' }
  const summary = await summaryOf(spec)
  expect(rowOf(summary, 'css-pkg@9.9.9').where).toBe('css')
  expect(rowOf(summary, 'font-pkg@8.8.8').where).toBe('font')
})

it('third-party-licenses 验收 13: run does not count what is in a comment of a style sheet', async () => {
  const spec = baselineSpec()
  spec.css['styles/theme.css'] =
    "/* @import 'ghost-css'; */\n" +
    "/*\n * url('ghost-font/files/x.woff2')\n * @import 'other-ghost';\n */\n" +
    spec.css['styles/theme.css']
  const summary = await summaryOf(spec)
  expect(
    keysOf(summary).filter((key) => key.startsWith('ghost') || key.startsWith('other-ghost')),
  ).toEqual([])
  // A comment does not make an import either: the entry it would have covered is not referenced.
  const hidden = baselineSpec()
  hidden.css['styles/theme.css'] = "/* @import 'css-pkg'; */\n@import './local.css';\n"
  expect(await failureOf(hidden)).toContain('css-pkg')
})

it('third-party-licenses 验收 13: run does not count a path, a fragment, a data URI or an address in a style sheet as a package', async () => {
  const spec = baselineSpec()
  spec.css['styles/extra.css'] = [
    "@import './local.css';",
    "@import '../up.css';",
    "@import '/absolute.css';",
    '.a { background: url(./a.png) }',
    ".b { background: url('../b.png') }",
    '.c { background: url(/c.png) }',
    '.d { fill: url(#gradient) }',
    '.e { background: url(data:image/png;base64,AAAA) }',
    '.f { background: url("https://example.test/f.png") }',
    '.g { background: url(//cdn.example.test/g.png) }',
    '',
  ].join('\n')
  const summary = await summaryOf(spec)
  expect(summary.rows).toHaveLength(10)
})

it('third-party-licenses 验收 13: run takes the first two segments of a scoped package in a style sheet as its name', async () => {
  const spec = baselineSpec()
  spec.css['styles/fonts.css'] =
    "@font-face {\n  src: url('@fontx/inter/files/f.woff2') format('woff2');\n}\n"
  spec.installed['@fontx/inter'] = { version: '3.2.1', license: 'OFL-1.1' }
  delete spec.installed['font-pkg']
  spec.supplement = spec.supplement.map((entry) =>
    entry.name === 'font-pkg' ? { ...entry, name: '@fontx/inter' } : entry,
  )
  const summary = await summaryOf(spec)
  expect(rowOf(summary, '@fontx/inter@3.2.1').where).toBe('font')
})

// ---------------------------------------------------------------------------------------------
// 验收 14: what a supplement entry may say

it('third-party-licenses 验收 14: run throws, naming it, when a supplement license that does not pass chooseLicense has no approvedBy, and accepts it with one', async () => {
  for (const license of ['MPL-2.0', 'GPL-2.0 OR LGPL-2.1']) {
    const without = baselineSpec()
    supplementOf(without, 'inl-x').license = license
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    expect(await failureOf(without), `${license} without approvedBy`).toContain('inl-x')
  }
  const approved = baselineSpec()
  const entry = supplementOf(approved, 'inl-x')
  entry.license = 'MPL-2.0'
  entry.approvedBy = 'third-party-licenses D4'
  expect(rowOf(await summaryOf(approved), 'inl-x@2.0.0').license).toBe('MPL-2.0')
})

it('third-party-licenses 验收 14: run throws, naming it, when the license of a font entry is not on the allow list and the entry has no approvedBy', async () => {
  const spec = baselineSpec()
  delete supplementOf(spec, 'font-pkg').approvedBy
  expect(await failureOf(spec)).toContain('font-pkg')
})

it('third-party-licenses 验收 14: run needs no approvedBy for an OR license that has a branch of the allow list, and writes the branch and the declaration', async () => {
  const spec = baselineSpec()
  supplementOf(spec, 'inl-x').license = 'MIT OR GPL-2.0'
  expect(rowOf(await summaryOf(spec), 'inl-x@2.0.0').license).toBe('MIT (declared: MIT OR GPL-2.0)')
})

/** The libdbus of the real supplement, as a fixture entry: only on Linux x64, one branch chosen. */
function libdbusEntry(choose: string): SupplementShape {
  return {
    kind: 'native',
    name: 'libdbus',
    version: '1.14.4',
    license: 'AFL-2.1 OR GPL-2.0-or-later',
    choose,
    approvedBy: 'third-party-licenses D9',
    host: 'native-host@3.0.0',
    platforms: ['Linux x64'],
    text: 'libdbus.txt',
    source: 'https://example.test/dbus',
  }
}

it('third-party-licenses 验收 14: run throws, naming it, when choose is not one of the branches of the OR license, and writes the chosen branch when it is', async () => {
  const text = bothTextPlaces('libdbus.txt', 'Academic Free License v. 2.1 (a stand-in text)\n')
  const wrong = baselineSpec()
  wrong.supplement.push(libdbusEntry('MIT'))
  wrong.thirdParty = { ...wrong.thirdParty, ...text }
  expect(await failureOf(wrong, 'linux', 'x64')).toContain('libdbus')

  const right = baselineSpec()
  right.supplement.push(libdbusEntry('AFL-2.1'))
  right.thirdParty = { ...right.thirdParty, ...text }
  const summary = await summaryOf(right, 'linux', 'x64')
  const row = rowOf(summary, 'libdbus@1.14.4')
  expect(row.license).toBe('AFL-2.1 (declared: AFL-2.1 OR GPL-2.0-or-later)')
  expect(row.where).toBe('native in native-host@3.0.0')
  expect(row.extra).toEqual(['source https://example.test/dbus'])
  // Only on Linux x64: not on the other release platform.
  expect(keysOf(await summaryOf(right, 'darwin', 'arm64'))).not.toContain('libdbus@1.14.4')
})

it('third-party-licenses 验收 14: run throws, naming it, when a Rust crate of a native entry has a license that does not pass chooseLicense', async () => {
  const spec = baselineSpec()
  supplementOf(spec, 'native-lib').crates = [
    { name: 'good-crate', version: '1.0.0', license: 'MIT' },
    { name: 'bad-crate', version: '0.3.0', license: 'GPL-3.0-only' },
  ]
  expect(await failureOf(spec)).toContain('bad-crate')
})

it('third-party-licenses 验收 14: run writes a row for each Rust crate of a native entry, and none for the entry itself', async () => {
  const spec = baselineSpec()
  supplementOf(spec, 'native-lib').crates = [
    { name: 'crate-a', version: '1.0.0', license: 'MIT' },
    { name: 'crate-b', version: '0.2.0', license: 'Apache-2.0 OR MIT', inferred: true },
  ]
  const summary = await summaryOf(spec)
  const keys = keysOf(summary)
  expect(keys).toContain('crate-a@1.0.0')
  expect(keys).toContain('crate-b@0.2.0')
  expect(keys).not.toContain('native-lib@1.2.3')
  expect(rowOf(summary, 'crate-a@1.0.0').license).toBe('MIT')
  expect(rowOf(summary, 'crate-a@1.0.0').where).toBe('native in native-host@3.0.0')
  expect(rowOf(summary, 'crate-a@1.0.0').extra).toEqual([])
  expect(rowOf(summary, 'crate-b@0.2.0').license).toBe('Apache-2.0 (declared: Apache-2.0 OR MIT)')
  expect(rowOf(summary, 'crate-b@0.2.0').extra).toEqual(['version inferred'])
})

it('third-party-licenses 验收 14: run throws, naming it, when the text file of a supplement entry is not there', async () => {
  const spec = baselineSpec()
  supplementOf(spec, 'inl-x').text = 'missing-file.txt'
  expect(await failureOf(spec)).toContain('inl-x')
})

// ---------------------------------------------------------------------------------------------
// 验收 16: the host's version

it('third-party-licenses 验收 16: run throws, with both versions, when the host of an inlined entry is another version than the one installed', async () => {
  const spec = baselineSpec()
  supplementOf(spec, 'inl-x').host = 'host-pkg@9.9.9'
  const message = await failureOf(spec)
  expect(message).toContain('9.9.9')
  expect(message).toContain('1.0.0')
})

it('third-party-licenses 验收 16: run throws, with both versions, when the host of a native entry is another version than the one installed', async () => {
  const spec = baselineSpec()
  supplementOf(spec, 'native-lib').host = 'native-host@9.9.9'
  const message = await failureOf(spec)
  expect(message).toContain('9.9.9')
  expect(message).toContain('3.0.0')
})

it('third-party-licenses 验收 16: run throws, with both versions, when the host of an electron entry is another version than the installed electron', async () => {
  const spec = baselineSpec()
  supplementOf(spec, 'chromium').host = 'electron@44.4.0'
  const message = await failureOf(spec)
  expect(message).toContain('44.4.0')
  expect(message).toContain('44.4.1')
})

it('third-party-licenses 验收 16: run takes a host from the manifests too, and throws with both versions when that one differs', async () => {
  const spec = baselineSpec()
  const file = 'node_modules/.pnpm/host-b@2.0.0/node_modules/host-b/index.mjs'
  spec.manifests.main.push(manifestEntry('host-b', '2.0.0'))
  spec.moduleFiles.main[file] = region('inl-y@1.0.0', 'inl-y', 'index.js')
  spec.thirdParty = {
    ...spec.thirdParty,
    ...bothTextPlaces('inl-y.txt', 'MIT License\n\nCopyright (c) the inl-y authors\n'),
  }
  spec.supplement.push({
    kind: 'inlined',
    name: 'inl-y',
    version: '1.0.0',
    license: 'MIT',
    host: 'host-b@3.0.0',
    text: 'inl-y.txt',
  })
  const message = await failureOf(spec)
  expect(message).toContain('3.0.0')
  expect(message).toContain('2.0.0')
})

// ---------------------------------------------------------------------------------------------
// 验收 17: the platform

/** The baseline with one entry only for macOS arm64 whose host is not installed anywhere. */
function withMacOnlyEntryWithoutHost(): FixtureSpec {
  const spec = baselineSpec()
  spec.supplement.push({
    kind: 'native',
    name: 'mac-only-lib',
    version: '0.9.0',
    license: 'MIT',
    host: 'mac-host@9.9.9',
    platforms: ['macOS arm64'],
    text: 'native-lib.txt',
    source: 'https://example.test/mac-only-lib',
  })
  return spec
}

const OTHER_PLATFORMS = [
  { platform: 'linux', arch: 'x64', label: 'Linux x64', suffix: '' },
  { platform: 'linux', arch: 'arm64', label: 'linux-arm64', suffix: ' (not a release target)' },
  { platform: 'win32', arch: 'x64', label: 'win32-x64', suffix: ' (not a release target)' },
] as const

it('third-party-licenses 验收 17: run writes the summary on linux x64, linux arm64 and win32 x64 without the entry that is only for macOS arm64, whose host is not installed', async () => {
  for (const { platform, arch, label, suffix } of OTHER_PLATFORMS) {
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    const summary = await summaryOf(withMacOnlyEntryWithoutHost(), platform, arch)
    expect(summary.first, `${platform} ${arch}`).toBe(
      `Third-party software in Tenon 0.1.1 for ${label}${suffix}`,
    )
    expect(keysOf(summary), `${platform} ${arch}`).not.toContain('mac-only-lib@0.9.0')
    expect(keysOf(summary), `${platform} ${arch}`).toContain('native-lib@1.2.3')
  }
})

it('third-party-licenses 验收 17: run opens the summary with the platform and arch joined by a dash and (not a release target) for a platform that is not a release', async () => {
  for (const [platform, arch, first] of [
    ['darwin', 'arm64', 'Third-party software in Tenon 0.1.1 for macOS arm64'],
    ['linux', 'x64', 'Third-party software in Tenon 0.1.1 for Linux x64'],
    [
      'linux',
      'arm64',
      'Third-party software in Tenon 0.1.1 for linux-arm64 (not a release target)',
    ],
    ['win32', 'x64', 'Third-party software in Tenon 0.1.1 for win32-x64 (not a release target)'],
    ['darwin', 'x64', 'Third-party software in Tenon 0.1.1 for darwin-x64 (not a release target)'],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    expect((await summaryOf(baselineSpec(), platform, arch)).first, `${platform} ${arch}`).toBe(
      first,
    )
  }
})

it('third-party-licenses 验收 17: run writes the electron entries with the path of macOS on darwin and the path of Linux on every other system', async () => {
  const darwin = await summaryOf(baselineSpec(), 'darwin', 'arm64')
  expect(rowOf(darwin, 'electron@44.4.1').fullText).toBe('see LICENSE.electron.txt')
  expect(rowOf(darwin, 'chromium@electron-44.4.1').fullText).toBe('see LICENSES.chromium.html')
  expect(rowOf(darwin, 'ffmpeg@electron-44.4.1').fullText).toBe('see LICENSES.chromium.html')
  for (const { platform, arch } of OTHER_PLATFORMS) {
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    const summary = await summaryOf(baselineSpec(), platform, arch)
    expect(rowOf(summary, 'electron@44.4.1').fullText, `${platform} ${arch}`).toBe(
      'see ../LICENSE.electron.txt',
    )
    expect(rowOf(summary, 'chromium@electron-44.4.1').fullText, `${platform} ${arch}`).toBe(
      'see ../LICENSES.chromium.html',
    )
    expect(rowOf(summary, 'ffmpeg@electron-44.4.1').fullText, `${platform} ${arch}`).toBe(
      'see ../LICENSES.chromium.html',
    )
  }
})

/** The baseline with one native entry for each release platform (their host is installed). */
function withOneEntryForEachReleasePlatform(): FixtureSpec {
  const spec = baselineSpec()
  for (const [name, platform] of [
    ['mac-extra', 'macOS arm64'],
    ['linux-extra', 'Linux x64'],
  ] as const) {
    spec.supplement.push({
      kind: 'native',
      name,
      version: '2.0.0',
      license: 'MIT',
      host: 'native-host@3.0.0',
      platforms: [platform],
      text: 'native-lib.txt',
      source: `https://example.test/${name}`,
    })
  }
  return spec
}

it('third-party-licenses 验收 17: on a release platform run keeps the entries without platforms and those that name this platform, on any other platform only those without', async () => {
  const mac = keysOf(await summaryOf(withOneEntryForEachReleasePlatform(), 'darwin', 'arm64'))
  expect(mac).toContain('mac-extra@2.0.0')
  expect(mac).not.toContain('linux-extra@2.0.0')
  expect(mac).toContain('native-lib@1.2.3')
  const linux = keysOf(await summaryOf(withOneEntryForEachReleasePlatform(), 'linux', 'x64'))
  expect(linux).toContain('linux-extra@2.0.0')
  expect(linux).not.toContain('mac-extra@2.0.0')
  expect(linux).toContain('native-lib@1.2.3')
  for (const { platform, arch } of [
    { platform: 'linux', arch: 'arm64' },
    { platform: 'win32', arch: 'x64' },
  ]) {
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    const other = keysOf(await summaryOf(withOneEntryForEachReleasePlatform(), platform, arch))
    expect(other, `${platform} ${arch}`).not.toContain('mac-extra@2.0.0')
    expect(other, `${platform} ${arch}`).not.toContain('linux-extra@2.0.0')
    expect(other, `${platform} ${arch}`).toContain('native-lib@1.2.3')
  }
})

/** The baseline whose one native entry is only for Linux x64: the package with the `.node` has no entry on macOS. */
function withNativeEntryOnlyForLinux(): FixtureSpec {
  const spec = baselineSpec()
  supplementOf(spec, 'native-lib').platforms = ['Linux x64']
  return spec
}

it('third-party-licenses 验收 17: on darwin arm64 run throws, naming it, when a package of the app has a .node file and is not the host of a native entry of this platform', async () => {
  expect(await failureOf(withNativeEntryOnlyForLinux(), 'darwin', 'arm64')).toContain('native-host')
})

it('third-party-licenses 验收 17: on linux x64 run accepts the package with the .node file when a native entry of Linux x64 names it as its host', async () => {
  const summary = await summaryOf(withNativeEntryOnlyForLinux(), 'linux', 'x64')
  expect(rowOf(summary, 'native-lib@1.2.3').where).toBe('native in native-host@3.0.0')
})

it('third-party-licenses 验收 17: on a platform that is not a release run does not ask for a native entry of each package with a .node file', async () => {
  for (const { platform, arch } of [
    { platform: 'linux', arch: 'arm64' },
    { platform: 'win32', arch: 'x64' },
  ]) {
    // oxlint-disable-next-line no-await-in-loop -- one fixture after another, each in its own temporary folder
    const summary = await summaryOf(withNativeEntryOnlyForLinux(), platform, arch)
    expect(keysOf(summary), `${platform} ${arch}`).not.toContain('native-lib@1.2.3')
    expect(keysOf(summary), `${platform} ${arch}`).toContain('native-host@3.0.0')
  }
})

// ---------------------------------------------------------------------------------------------
// 规矩 4, as far as a fixture shows it

it('third-party-licenses 验收 10: run writes a font as a pointer to licenses/OFL-1.1.txt and does not carry the LICENSE the font package has of its own', async () => {
  const fixture = materialize(baselineSpec())
  writeText(
    `${fixture.desktopDir}/node_modules/font-pkg/LICENSE`,
    'FONT-PACKAGE-OWN-LICENSE copyright Google Inc.\n',
  )
  const text = await runOn(fixture, 'darwin', 'arm64')
  expect(text).not.toContain('FONT-PACKAGE-OWN-LICENSE')
  const row = rowOf(parseSummary(text), 'font-pkg@1.0.0')
  expect(row.fullText).toBe('see licenses/OFL-1.1.txt')
})

it('third-party-licenses 验收 14: run throws, naming it, when a font entry carries a text of its own, since a font takes only see', async () => {
  const spec = baselineSpec()
  const font = supplementOf(spec, 'font-pkg')
  font.text = 'font-pkg.txt'
  Object.assign(spec.thirdParty, bothTextPlaces('font-pkg.txt', 'OFL text of the font package\n'))
  expect(await failureOf(spec)).toContain('font-pkg')
})

it('third-party-licenses 验收 14: run throws, naming it, when a font entry has no see', async () => {
  const spec = baselineSpec()
  const font = supplementOf(spec, 'font-pkg')
  delete font.see
  expect(await failureOf(spec)).toContain('font-pkg')
})
