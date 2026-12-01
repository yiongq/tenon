/**
 * docs/features/packaging/spec.md 验收 6, the part that needs no package: the OFL file in the repository,
 * `apps/desktop/resources/licenses/OFL-1.1.txt`, which the packages carry as `licenses/OFL-1.1.txt`.
 * NOTICE asks for the full OFL 1.1 text with each of the three bundled fonts, under the copyright line
 * of that font; the file is those three lines, then the license, unchanged.
 *
 * The three lines are literals (and NOTICE is checked to hold the same three). The license's sha256 is
 * a literal too, derived by `test/support/derive-ofl-sha256.mjs`, a script apart from the app: it takes
 * the text from the SIL's license as the font projects ship it unchanged and requires the copies to
 * agree. It is the text from the line of dashes above `SIL OPEN FONT LICENSE Version 1.1 - 26 February
 * 2007` to the end of the file, with the one line feed at its end.
 */
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { readRepoText } from '../support/packaging.js'

/** The copyright line of each font, as NOTICE lists it (taken from the font file itself, name ID 0). */
const FONTS = [
  {
    name: 'Inter',
    copyright: 'Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)',
  },
  {
    name: 'Source Serif 4',
    copyright:
      "© 2014 - 2021 Adobe Systems Incorporated (http://www.adobe.com/), with Reserved Font Name 'Source'",
  },
  {
    name: 'Source Code Pro',
    copyright: "© 2023 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'",
  },
] as const

/** From `node apps/desktop/test/support/derive-ofl-sha256.mjs`. */
const OFL_SHA256 = 'f05e84c3000faf09cf8e445d35018b01fc0d6026953840e9398aeab501b86da2'

it('packaging 验收 6: the repository OFL file starts with the three font copyrights and its body matches the SIL text', () => {
  // NOTICE is where the three lines come from: the literals above are its lines.
  const notice = readRepoText('NOTICE')
  for (const { name, copyright } of FONTS) {
    expect(notice, `NOTICE lists ${name}`).toContain(`- ${name} — ${copyright}`)
  }
  const text = readRepoText('apps/desktop/resources/licenses/OFL-1.1.txt')
  expect(text, 'line feeds only').not.toContain('\r')
  const lines = text.split('\n')
  // Each line is the copyright, or the copyright after the font's name and a dash as NOTICE writes it.
  for (const [index, { name, copyright }] of FONTS.entries()) {
    expect([copyright, `${name} — ${copyright}`], `line ${index + 1}`).toContain(lines[index])
  }
  // Then the license, unchanged: blank lines may separate it from the three lines, nothing else may.
  const body = lines.slice(FONTS.length).join('\n').replace(/^\n+/, '')
  expect(
    body.startsWith(
      '-----------------------------------------------------------\nSIL OPEN FONT LICENSE Version 1.1',
    ),
  ).toBe(true)
  expect(createHash('sha256').update(body, 'utf8').digest('hex')).toBe(OFL_SHA256)
})
