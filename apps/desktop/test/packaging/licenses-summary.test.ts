/**
 * docs/features/third-party-licenses/spec.md 验收 5: `renderSummary` on hand-written inputs, read
 * back with `parseSummary` (`test/support/licenses.ts`), against §汇总的格式. The cases are about the
 * index (one row per `名@版本`, in code point order, the "where" column, the text column), the
 * numbered texts (one copy of a text that is the same after line feeds are unified, trailing white
 * space and blank lines at either end are dropped; first appearance numbering), a package that has
 * no LICENSE (the SPDX text with the line before it), the choice made by an OR, the Rust crates of a
 * native entry, and an input that has a license that does not pass `chooseLicense`.
 *
 * Every expected string is a literal. The text numbers are checked for what the spec fixes (they start
 * at 1 and are given by first appearance; a row's numbers name the text it has), not for which
 * number a given text gets.
 */
import { expect, it } from 'vitest'
import {
  generatorModule,
  normalizeText,
  parseSummary,
  rowOf,
  textNumbersOf,
} from '../support/licenses.js'
import type { EntryShape, SummaryInputShape } from '../support/licenses.js'

const MIT_TEXT = 'MIT License\n\nCopyright (c) Scope\n\nPermission is hereby granted.\n'
/** The same words as MIT_TEXT with CRLF line ends, white space at the ends of lines and blank lines around. */
const MIT_TEXT_UNTIDY =
  '\n\nMIT License\r\n\r\nCopyright (c) Scope   \r\n\r\nPermission is hereby granted.\t\r\n\r\n\r\n'

function entry(over: Partial<EntryShape> & Pick<EntryShape, 'name' | 'version'>): EntryShape {
  return {
    license: 'MIT',
    licenseText: MIT_TEXT,
    noticeText: null,
    author: 'Someone',
    repository: 'https://example.test/someone',
    ...over,
  }
}

/** An entry with the paths of the machine it was read on added, which the summary must not carry. */
function withPaths(one: EntryShape, paths: Record<string, string>): EntryShape {
  return { ...one, ...paths }
}

/** An input that says nothing yet: the cases fill in what they are about. */
function input(over: Partial<SummaryInputShape>): SummaryInputShape {
  return {
    version: '0.1.1',
    platform: 'macOS arm64',
    bundled: [],
    external: [],
    supplement: [],
    spdxText: () => null,
    ...over,
  }
}

const SPDX: Record<string, string> = {
  MIT: 'The standard text of MIT.\n',
  'Apache-2.0': 'The standard text of Apache-2.0.\n',
  ISC: 'The standard text of ISC.\n',
  Unlicense: 'The standard text of Unlicense.\n',
}
const spdxText = (id: string): string | null => SPDX[id] ?? null

it('third-party-licenses 验收 5: renderSummary opens with the version and the platform and has an index and a texts part', async () => {
  const { renderSummary } = await generatorModule()
  const text = renderSummary(
    input({
      version: '0.1.1',
      platform: 'macOS arm64',
      bundled: [entry({ name: 'alpha', version: '1.0.0' })],
    }),
  )
  expect(text.split('\n')[0]).toBe('Third-party software in Tenon 0.1.1 for macOS arm64')
  const linux = renderSummary(
    input({
      version: '0.2.0',
      platform: 'Linux x64',
      bundled: [entry({ name: 'alpha', version: '1.0.0' })],
    }),
  )
  expect(linux.split('\n')[0]).toBe('Third-party software in Tenon 0.2.0 for Linux x64')
  for (const output of [text, linux]) {
    expect(output.startsWith('﻿'), 'no byte order mark').toBe(false)
    expect(output, 'line feeds only').not.toContain('\r')
    expect(output.endsWith('\n'), 'ends with a line feed').toBe(true)
    expect(output.endsWith('\n\n'), 'and only one').toBe(false)
    expect(output.split('\n')).toContain('== Index ==')
    expect(output.split('\n')).toContain('== Texts ==')
    expect(output.indexOf('== Index ==')).toBeLessThan(output.indexOf('== Texts =='))
  }
})

it('third-party-licenses 验收 5: every 名@版本 is one row, in code point order, and a package in both lists is bundled, node_modules', async () => {
  const { renderSummary } = await generatorModule()
  const summary = parseSummary(
    renderSummary(
      input({
        bundled: [
          entry({ name: 'alpha', version: '1.0.0' }),
          entry({ name: 'Zeta', version: '1.0.0' }),
          entry({ name: '@scope/pkg', version: '1.0.0' }),
          entry({ name: 'alpha', version: '10.0.0', license: 'ISC', licenseText: 'ISC text\n' }),
        ],
        external: [
          entry({ name: 'alpha', version: '2.0.0' }),
          entry({ name: 'a-b', version: '1.0.0' }),
          entry({ name: 'alpha', version: '1.0.0' }),
        ],
      }),
    ),
  )
  // Code point order: `@` < uppercase < `-` < lowercase letters; `alpha@1.0.0` < `alpha@10.0.0` < `alpha@2.0.0`.
  expect(summary.rows.map((row) => row.key)).toEqual([
    '@scope/pkg@1.0.0',
    'Zeta@1.0.0',
    'a-b@1.0.0',
    'alpha@1.0.0',
    'alpha@10.0.0',
    'alpha@2.0.0',
  ])
  expect(rowOf(summary, 'alpha@1.0.0').where).toBe('bundled, node_modules')
  expect(rowOf(summary, 'alpha@10.0.0').where).toBe('bundled')
  expect(rowOf(summary, 'alpha@2.0.0').where).toBe('node_modules')
  expect(rowOf(summary, 'a-b@1.0.0').where).toBe('node_modules')
  expect(rowOf(summary, 'Zeta@1.0.0').where).toBe('bundled')
  expect(rowOf(summary, 'alpha@10.0.0').license).toBe('ISC')
  expect(rowOf(summary, 'alpha@1.0.0').license).toBe('MIT')
})

it('third-party-licenses 验收 5: the same text, however its line ends and edges are written, is one numbered text', async () => {
  const { renderSummary } = await generatorModule()
  const summary = parseSummary(
    renderSummary(
      input({
        bundled: [
          entry({ name: 'one', version: '1.0.0', licenseText: MIT_TEXT }),
          entry({ name: 'two', version: '1.0.0', licenseText: MIT_TEXT_UNTIDY }),
          entry({ name: 'three', version: '1.0.0', license: 'ISC', licenseText: 'ISC text\n' }),
        ],
      }),
    ),
  )
  const one = textNumbersOf(rowOf(summary, 'one@1.0.0'))
  const two = textNumbersOf(rowOf(summary, 'two@1.0.0'))
  const three = textNumbersOf(rowOf(summary, 'three@1.0.0'))
  expect(one).toHaveLength(1)
  expect(two, 'the same text has the same number').toEqual(one)
  expect(three).toHaveLength(1)
  expect(three[0]).not.toBe(one[0])
  expect(rowOf(summary, 'one@1.0.0').fullText).toBe(`text ${one[0]}`)
  expect(summary.texts.size, 'two texts, not three').toBe(2)
  expect(summary.texts.get(one[0] as number)).toBe(normalizeText(MIT_TEXT))
  expect(summary.texts.get(three[0] as number)).toBe('ISC text')
})

it('third-party-licenses 验收 5: texts are numbered from 1 by first appearance and are set apart by one blank line', async () => {
  const { renderSummary } = await generatorModule()
  const output = renderSummary(
    input({
      bundled: [
        entry({ name: 'b', version: '1.0.0', license: 'ISC', licenseText: 'ISC text\n' }),
        entry({ name: 'a', version: '1.0.0', licenseText: MIT_TEXT }),
        entry({ name: 'c', version: '1.0.0', license: 'Apache-2.0', licenseText: 'Apache text\n' }),
      ],
    }),
  )
  const summary = parseSummary(output)
  // Read the rows from the first to the last, the fields from left to right: the numbers appear as 1, 2, 3.
  const seen: number[] = []
  for (const row of summary.rows) {
    for (const number of textNumbersOf(row)) if (!seen.includes(number)) seen.push(number)
  }
  expect(seen).toEqual([1, 2, 3])
  expect(summary.textOrder, 'the texts are in the file in the order of their numbers').toEqual([
    1, 2, 3,
  ])
  // Between two texts there is one blank line: the next header is preceded by exactly one.
  const lines = output.split('\n')
  for (const number of [2, 3]) {
    const header = lines.indexOf(`-- text ${number} --`)
    expect(header).toBeGreaterThan(1)
    expect(lines[header - 1], `the line before the header of text ${number}`).toBe('')
    expect(lines[header - 2], `and the one before that is not blank`).not.toBe('')
  }
})

it('third-party-licenses 验收 5: a NOTICE is a second text of the row, text <N>, notice <M>', async () => {
  const { renderSummary } = await generatorModule()
  const summary = parseSummary(
    renderSummary(
      input({
        bundled: [
          entry({
            name: 'apache-lib',
            version: '1.0.0',
            license: 'Apache-2.0',
            licenseText: 'Apache text\n',
            noticeText: 'This product includes software of the Apache lib authors.\n',
          }),
          entry({
            name: 'plain',
            version: '1.0.0',
            license: 'Apache-2.0',
            licenseText: 'Apache text\n',
          }),
        ],
      }),
    ),
  )
  const row = rowOf(summary, 'apache-lib@1.0.0')
  expect(row.fullText).toMatch(/^text \d+, notice \d+$/u)
  const [license, notice] = textNumbersOf(row)
  expect(license).not.toBe(notice)
  expect(summary.texts.get(license as number)).toBe('Apache text')
  expect(summary.texts.get(notice as number)).toBe(
    'This product includes software of the Apache lib authors.',
  )
  // The row without a NOTICE names no notice, and shares the license text.
  expect(rowOf(summary, 'plain@1.0.0').fullText).toBe(`text ${license}`)
})

it('third-party-licenses 验收 5: a package with no LICENSE gets the SPDX text, with the generated line before it, an author given as an object or a string', async () => {
  const { renderSummary } = await generatorModule()
  const summary = parseSummary(
    renderSummary(
      input({
        spdxText,
        external: [
          entry({
            name: 'by-object',
            version: '1.0.0',
            licenseText: null,
            author: { name: 'Jane Doe', email: 'jane@example.test' },
            repository: 'https://example.test/by-object',
          }),
          entry({
            name: 'by-string',
            version: '1.0.0',
            license: 'ISC',
            licenseText: null,
            author: 'John Roe',
            repository: 'https://example.test/by-string',
          }),
          entry({
            name: 'by-nobody',
            version: '1.0.0',
            license: 'Apache-2.0',
            licenseText: null,
            author: null,
            repository: 'https://example.test/by-nobody',
          }),
        ],
      }),
    ),
  )
  const body = (key: string): string => {
    const [number] = textNumbersOf(rowOf(summary, key))
    return summary.texts.get(number as number) ?? ''
  }
  expect(body('by-object@1.0.0')).toBe(
    'Generated from the SPDX text of MIT. Copyright holder: Jane Doe\nThe standard text of MIT.',
  )
  expect(body('by-string@1.0.0')).toBe(
    'Generated from the SPDX text of ISC. Copyright holder: John Roe\nThe standard text of ISC.',
  )
  expect(body('by-nobody@1.0.0')).toBe(
    'Generated from the SPDX text of Apache-2.0. Copyright holder: the by-nobody authors (https://example.test/by-nobody)\nThe standard text of Apache-2.0.',
  )
})

it('third-party-licenses 验收 5: an OR is written with the branch in use and the declared expression, and the SPDX text is that branch', async () => {
  const { renderSummary } = await generatorModule()
  const summary = parseSummary(
    renderSummary(
      input({
        spdxText,
        external: [
          entry({
            name: 'node-forge-like',
            version: '1.4.0',
            license: '(BSD-3-Clause OR GPL-2.0)',
            licenseText: 'BSD-3-Clause text\n',
          }),
          entry({
            name: 'dual',
            version: '1.0.0',
            license: 'Apache-2.0 OR MIT',
            licenseText: null,
            author: 'Dual Author',
          }),
        ],
      }),
    ),
  )
  expect(rowOf(summary, 'node-forge-like@1.4.0').license).toBe(
    'BSD-3-Clause (declared: (BSD-3-Clause OR GPL-2.0))',
  )
  expect(rowOf(summary, 'dual@1.0.0').license).toBe('Apache-2.0 (declared: Apache-2.0 OR MIT)')
  const [number] = textNumbersOf(rowOf(summary, 'dual@1.0.0'))
  expect(summary.texts.get(number as number)).toBe(
    'Generated from the SPDX text of Apache-2.0. Copyright holder: Dual Author\nThe standard text of Apache-2.0.',
  )
})

it('third-party-licenses 验收 5: the same input in another order gives the same bytes, and nothing of the input paths is in them', async () => {
  const { renderSummary } = await generatorModule()
  const bundled = [
    entry({ name: 'alpha', version: '1.0.0', licenseText: MIT_TEXT }),
    entry({
      name: 'beta',
      version: '2.0.0',
      license: 'ISC',
      licenseText: 'ISC text\n',
      noticeText: 'A notice\n',
    }),
    entry({ name: 'gamma', version: '3.0.0', license: 'Apache-2.0', licenseText: 'Apache text\n' }),
  ].map((one) =>
    withPaths(one, {
      dir: '/Users/fixture-user/work/node_modules/x',
      file: '/home/fixture-user/y',
    }),
  )
  const external = [
    entry({ name: 'delta', version: '1.0.0', licenseText: MIT_TEXT_UNTIDY }),
    entry({ name: 'alpha', version: '1.0.0', licenseText: MIT_TEXT }),
  ].map((one) => withPaths(one, { dir: '/Users/fixture-user/work/node_modules/y' }))
  const supplement = [
    {
      kind: 'inlined' as const,
      name: 'inl',
      version: '1.0.0',
      license: 'MIT',
      host: 'delta@1.0.0',
      licenseText: MIT_TEXT,
      text: '/Users/fixture-user/work/packaging/third-party/texts/inl.txt',
    },
    {
      kind: 'css' as const,
      name: 'sheet',
      version: '2.0.0',
      license: 'MIT',
      licenseText: MIT_TEXT,
    },
  ]
  const forward = renderSummary(input({ spdxText, bundled, external, supplement }))
  const backward = renderSummary(
    input({
      spdxText,
      bundled: bundled.toReversed(),
      external: external.toReversed(),
      supplement: supplement.toReversed(),
    }),
  )
  expect(backward).toBe(forward)
  expect(forward).not.toContain('fixture-user')
  expect(forward).not.toContain('/Users/')
})

it('third-party-licenses 验收 5: a supplement entry is one row with its own where, a bundled and inlined package is one row, and a native one has its source', async () => {
  const { renderSummary } = await generatorModule()
  const sheetText = 'MIT License\n\nCopyright (c) the sheet authors\n'
  const summary = parseSummary(
    renderSummary(
      input({
        bundled: [entry({ name: 'ajv', version: '8.18.0' })],
        external: [entry({ name: 'host', version: '1.0.0' })],
        supplement: [
          {
            kind: 'inlined',
            name: 'ajv',
            version: '8.18.0',
            license: 'MIT',
            host: 'host@1.0.0',
            licenseText: MIT_TEXT,
          },
          {
            kind: 'inlined',
            name: 'fast-uri',
            version: '3.1.0',
            license: 'BSD-3-Clause',
            host: 'host@1.0.0',
            licenseText: 'BSD text\n',
          },
          { kind: 'css', name: 'sheet', version: '2.0.0', license: 'MIT', licenseText: sheetText },
          {
            kind: 'font',
            name: 'a-font',
            version: '5.3.0',
            license: 'OFL-1.1',
            approvedBy: 'packaging §安装包怎么打',
            see: 'licenses/OFL-1.1.txt',
            licenseText: null,
          },
          {
            kind: 'native',
            name: 'sqlite',
            version: '3.53.4',
            license: 'blessing',
            approvedBy: 'third-party-licenses D8',
            host: 'host@1.0.0',
            source: 'https://example.test/sqlite',
            licenseText: 'The author disclaims copyright.\n',
          },
          {
            kind: 'native',
            name: 'glibc',
            version: '2.39',
            license: 'LGPL-2.1-or-later',
            approvedBy: 'third-party-licenses D4',
            host: 'host@1.0.0',
            where: 'sandbox/seccomp/arm64/apply-seccomp',
            source: 'https://example.test/glibc-2.39',
            licenseText: 'GNU LESSER GENERAL PUBLIC LICENSE\n',
          },
          {
            kind: 'electron',
            name: 'ffmpeg',
            version: 'electron-44.4.1',
            license: 'LGPL-2.1-or-later',
            approvedBy: 'third-party-licenses D7',
            host: 'electron@44.4.1',
            see: 'LICENSES.chromium.html',
            licenseText: null,
          },
        ],
      }),
    ),
  )
  expect(rowOf(summary, 'ajv@8.18.0').where, 'bundled and inlined: one row').toBe(
    'bundled, inlined in host@1.0.0',
  )
  expect(summary.rows.filter((row) => row.key === 'ajv@8.18.0')).toHaveLength(1)
  expect(rowOf(summary, 'fast-uri@3.1.0').where).toBe('inlined in host@1.0.0')
  expect(rowOf(summary, 'fast-uri@3.1.0').license).toBe('BSD-3-Clause')
  expect(rowOf(summary, 'sheet@2.0.0').where).toBe('css')
  expect(rowOf(summary, 'a-font@5.3.0').where).toBe('font')
  expect(rowOf(summary, 'a-font@5.3.0').fullText).toBe('see licenses/OFL-1.1.txt')
  const sqlite = rowOf(summary, 'sqlite@3.53.4')
  expect(sqlite.license).toBe('blessing')
  expect(sqlite.where).toBe('native in host@1.0.0')
  expect(sqlite.extra).toEqual(['source https://example.test/sqlite'])
  const glibc = rowOf(summary, 'glibc@2.39')
  expect(glibc.license).toBe('LGPL-2.1-or-later')
  expect(glibc.where, 'a where written in the supplement is used').toBe(
    'sandbox/seccomp/arm64/apply-seccomp',
  )
  expect(glibc.extra).toEqual(['source https://example.test/glibc-2.39'])
  const ffmpeg = rowOf(summary, 'ffmpeg@electron-44.4.1')
  expect(ffmpeg.where).toBe('electron')
  expect(ffmpeg.fullText).toBe('see LICENSES.chromium.html')
  expect(summary.texts.get(textNumbersOf(glibc)[0] as number)).toBe(
    'GNU LESSER GENERAL PUBLIC LICENSE',
  )
})

it('third-party-licenses 验收 5: a choose is written as the branch chosen with the declared expression, and its text is that of the branch', async () => {
  const { renderSummary } = await generatorModule()
  const summary = parseSummary(
    renderSummary(
      input({
        external: [entry({ name: 'keyring-like', version: '2.1.0' })],
        supplement: [
          {
            kind: 'native',
            name: 'libdbus',
            version: '1.14.4',
            license: 'AFL-2.1 OR GPL-2.0-or-later',
            choose: 'AFL-2.1',
            approvedBy: 'third-party-licenses D9',
            host: 'keyring-like@2.1.0',
            source: 'https://example.test/dbus-1.14.4',
            licenseText: 'The Academic Free License v. 2.1\n',
          },
        ],
      }),
    ),
  )
  const row = rowOf(summary, 'libdbus@1.14.4')
  expect(row.license).toBe('AFL-2.1 (declared: AFL-2.1 OR GPL-2.0-or-later)')
  expect(row.where).toBe('native in keyring-like@2.1.0')
  expect(row.extra).toEqual(['source https://example.test/dbus-1.14.4'])
  expect(summary.texts.get(textNumbersOf(row)[0] as number)).toBe(
    'The Academic Free License v. 2.1',
  )
})

it('third-party-licenses 验收 5: a native entry with crates has no row of its own, each crate has one, in order, a guessed version is marked and a license has one text', async () => {
  const { renderSummary } = await generatorModule()
  const summary = parseSummary(
    renderSummary(
      input({
        spdxText,
        external: [entry({ name: 'keyring-like', version: '2.1.0' })],
        supplement: [
          {
            kind: 'native',
            name: 'keyring-rust-libraries',
            version: '2.1.0',
            license: 'MIT',
            host: 'keyring-like@2.1.0',
            source: 'https://example.test/keyring-node',
            crates: [
              { name: 'serde', version: '1.0.229', license: 'MIT OR Apache-2.0' },
              { name: 'anyhow', version: '1.0.104', license: 'MIT OR Apache-2.0' },
              { name: 'memchr', version: '2.8.3', license: 'Unlicense OR MIT', inferred: true },
              {
                name: 'rustix',
                version: '1.1.4',
                license: 'Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT',
              },
              { name: 'libloading', version: '0.9.1', license: 'ISC', inferred: true },
            ],
            licenseText: null,
          },
        ],
      }),
    ),
  )
  expect(summary.rows.map((row) => row.key)).toEqual([
    'anyhow@1.0.104',
    'keyring-like@2.1.0',
    'libloading@0.9.1',
    'memchr@2.8.3',
    'rustix@1.1.4',
    'serde@1.0.229',
  ])
  expect(
    summary.rows.some((row) => row.key.startsWith('keyring-rust-libraries@')),
    'the entry itself has no row',
  ).toBe(false)
  const anyhow = rowOf(summary, 'anyhow@1.0.104')
  expect(anyhow.license).toBe('MIT (declared: MIT OR Apache-2.0)')
  expect(anyhow.where).toBe('native in keyring-like@2.1.0')
  expect(anyhow.fullText).toMatch(/^text \d+$/u)
  expect(anyhow.extra, 'a version that is not guessed has nothing after the text').toEqual([])
  expect(rowOf(summary, 'memchr@2.8.3').license).toBe('Unlicense (declared: Unlicense OR MIT)')
  expect(rowOf(summary, 'memchr@2.8.3').extra).toEqual(['version inferred'])
  expect(rowOf(summary, 'libloading@0.9.1').extra).toEqual(['version inferred'])
  expect(rowOf(summary, 'serde@1.0.229').extra).toEqual([])
  // The text of a crate is the standard text of the license in use, with the line before it; a license
  // used by two crates has one text.
  expect(textNumbersOf(rowOf(summary, 'serde@1.0.229'))).toEqual(textNumbersOf(anyhow))
  expect(summary.texts.get(textNumbersOf(anyhow)[0] as number)).toBe(
    'Standard SPDX text of MIT; crate copyright notices not reproduced.\nThe standard text of MIT.',
  )
  // WITH: the id before it, in the use, and a text of Apache-2.0 for it.
  const rustix = rowOf(summary, 'rustix@1.1.4')
  expect(rustix.license).toBe(
    'Apache-2.0 WITH LLVM-exception (declared: Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT)',
  )
  expect(summary.texts.get(textNumbersOf(rustix)[0] as number)).toBe(
    'Standard SPDX text of Apache-2.0; crate copyright notices not reproduced.\nThe standard text of Apache-2.0.',
  )
  expect(summary.texts.get(textNumbersOf(rowOf(summary, 'memchr@2.8.3'))[0] as number)).toBe(
    'Standard SPDX text of Unlicense; crate copyright notices not reproduced.\nThe standard text of Unlicense.',
  )
})

it('third-party-licenses 验收 5: a package whose license does not pass chooseLicense is an error that names it, and so is one with no license', async () => {
  const { renderSummary } = await generatorModule()
  expect(() =>
    renderSummary(
      input({ bundled: [entry({ name: 'gpl-thing', version: '1.2.3', license: 'GPL-3.0-only' })] }),
    ),
  ).toThrow(/gpl-thing/u)
  expect(() =>
    renderSummary(
      input({ external: [entry({ name: 'weird-thing', version: '4.5.6', license: 'AFL-2.1' })] }),
    ),
  ).toThrow(/weird-thing/u)
  expect(() =>
    renderSummary(
      input({ external: [entry({ name: 'bare-thing', version: '1.0.0', license: null })] }),
    ),
  ).toThrow(/bare-thing/u)
  expect(() =>
    renderSummary(
      input({ bundled: [entry({ name: 'ok-thing', version: '1.0.0', license: 'MIT' })] }),
    ),
  ).not.toThrow()
})
