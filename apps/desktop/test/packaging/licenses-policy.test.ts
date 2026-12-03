/**
 * docs/features/third-party-licenses/spec.md 验收 15 (规矩 1: the allow list and the way a license
 * expression is judged live only in `license-policy.mjs`) and the part of 验收 14 that is about the
 * allow list itself (规矩 5: no GPL family in it, no `blessing`, no `AFL-2.1`).
 *
 * `chooseLicense` is judged against the §接口 text: the result is "the license in use" or `null`;
 * precedence WITH > AND > OR; `X WITH Y` looks at X; every branch of an AND has to pass and is written
 * as it came; an OR takes the leftmost branch that passes and is written `<that branch> (declared:
 * <the whole expression>)`; null, empty, UNLICENSED, `SEE LICENSE IN …` and what cannot be parsed are
 * `null`. Every input and every result below is a literal.
 *
 * The module does not exist before the work on it starts (`test/support/licenses.ts` imports it by a
 * path held in a variable), so the cases start red with "does not exist yet".
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { policyModule } from '../support/licenses.js'
import { readRepoText, repoPath } from '../support/packaging.js'

/** The six the list starts with (§接口). */
const STARTING_SIX = ['Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MIT', 'Unlicense']

/** [expression, what `chooseLicense` gives]. */
const CHOSEN: readonly (readonly [string, string | null])[] = [
  // One license of the list: itself.
  ['MIT', 'MIT'],
  ['Apache-2.0', 'Apache-2.0'],
  ['BSD-2-Clause', 'BSD-2-Clause'],
  ['BSD-3-Clause', 'BSD-3-Clause'],
  ['ISC', 'ISC'],
  ['Unlicense', 'Unlicense'],
  // One that is not in the list, whatever family it is of.
  ['GPL-3.0-only', null],
  ['GPL-2.0', null],
  ['LGPL-2.1-or-later', null],
  ['AGPL-3.0-only', null],
  ['MPL-2.0', null],
  ['blessing', null],
  ['AFL-2.1', null],
  ['0BSD', null],
  ['OFL-1.1', null],
  ['something-nobody-knows', null],
  // OR: the leftmost branch that passes, written with the whole expression after it.
  ['MIT OR Apache-2.0', 'MIT (declared: MIT OR Apache-2.0)'],
  ['Apache-2.0 OR MIT', 'Apache-2.0 (declared: Apache-2.0 OR MIT)'],
  ['MIT OR Apache-2.0 OR ISC', 'MIT (declared: MIT OR Apache-2.0 OR ISC)'],
  ['GPL-2.0 OR MIT', 'MIT (declared: GPL-2.0 OR MIT)'],
  ['MIT OR GPL-2.0', 'MIT (declared: MIT OR GPL-2.0)'],
  ['(BSD-3-Clause OR GPL-2.0)', 'BSD-3-Clause (declared: (BSD-3-Clause OR GPL-2.0))'],
  ['BSD-3-Clause OR GPL-2.0', 'BSD-3-Clause (declared: BSD-3-Clause OR GPL-2.0)'],
  ['GPL-2.0 OR LGPL-2.1', null],
  ['AFL-2.1 OR GPL-2.0-or-later', null],
  ['Unlicense OR MIT', 'Unlicense (declared: Unlicense OR MIT)'],
  // AND: every branch has to pass; what passes is written as it came.
  ['MIT AND ISC', 'MIT AND ISC'],
  ['MIT AND Apache-2.0', 'MIT AND Apache-2.0'],
  ['MIT AND GPL-3.0-only', null],
  ['GPL-3.0-only AND MIT', null],
  // WITH: `X WITH Y` is judged by X, and the exception does not tighten anything.
  ['Apache-2.0 WITH LLVM-exception', 'Apache-2.0 WITH LLVM-exception'],
  ['GPL-2.0-only WITH Classpath-exception-2.0', null],
  [
    'Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT',
    'Apache-2.0 WITH LLVM-exception (declared: Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT)',
  ],
  // Precedence: AND binds tighter than OR, so the OR is between `ISC AND MIT` and `GPL-3.0-only`.
  ['ISC AND MIT OR GPL-3.0-only', 'ISC AND MIT (declared: ISC AND MIT OR GPL-3.0-only)'],
  ['GPL-3.0-only AND ISC OR MIT', 'MIT (declared: GPL-3.0-only AND ISC OR MIT)'],
  ['MIT OR GPL-3.0-only AND ISC', 'MIT (declared: MIT OR GPL-3.0-only AND ISC)'],
  // No license, or none that can be read.
  ['', null],
  ['UNLICENSED', null],
  ['SEE LICENSE IN LICENSE.txt', null],
  ['SEE LICENSE IN LICENSE', null],
  ['MIT OR', null],
  ['MIT AND', null],
  ['(MIT', null],
  ['MIT)', null],
  ['OR MIT', null],
  ['MIT ISC', null],
]

it('third-party-licenses 验收 15: chooseLicense judges null, one license, OR, AND, WITH and precedence the way §接口 says', async () => {
  const { chooseLicense } = await policyModule()
  expect(chooseLicense(null)).toBeNull()
  for (const [expression, expected] of CHOSEN) {
    expect(chooseLicense(expression), `chooseLicense(${JSON.stringify(expression)})`).toBe(expected)
  }
})

it('third-party-licenses 验收 14: ALLOWED_LICENSES holds the starting six, no GPL family, no blessing and no AFL-2.1', async () => {
  const { ALLOWED_LICENSES } = await policyModule()
  expect(Array.isArray(ALLOWED_LICENSES)).toBe(true)
  for (const id of STARTING_SIX) expect(ALLOWED_LICENSES, `${id} is on the list`).toContain(id)
  for (const id of ALLOWED_LICENSES) {
    expect(id, `${id} is not of the GPL family`).not.toMatch(/^(?:GPL|AGPL|LGPL)-/u)
  }
  expect(ALLOWED_LICENSES).not.toContain('blessing')
  expect(ALLOWED_LICENSES).not.toContain('AFL-2.1')
})

/** Every `.mjs` file of `apps/desktop/packaging/`, and the Vite config: what 验收 15 reads. */
function filesOfRule1(): { file: string; text: string }[] {
  const folder = repoPath('apps/desktop/packaging')
  const names = readdirSync(folder).filter((name) => name.endsWith('.mjs'))
  return [
    {
      file: 'apps/desktop/electron.vite.config.ts',
      text: readRepoText('apps/desktop/electron.vite.config.ts'),
    },
    ...names.map((name) => ({
      file: `apps/desktop/packaging/${name}`,
      text: readRepoText(join('apps/desktop/packaging', name)),
    })),
  ]
}

/** How often `id` is written as a quoted literal ('…', "…" or `…`). */
function quotedCount(text: string, id: string): number {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  return [...text.matchAll(new RegExp(`(['"\`])${escaped}\\1`, 'gu'))].length
}

it('third-party-licenses 验收 15: a license of the allow list is a quoted literal only in the ALLOWED_LICENSES of license-policy.mjs, once each', async () => {
  const { ALLOWED_LICENSES } = await policyModule()
  const files = filesOfRule1()
  const policy = files.find(({ file }) => file === 'apps/desktop/packaging/license-policy.mjs')
  expect(policy, 'license-policy.mjs is among the files read').toBeDefined()
  // The text of the ALLOWED_LICENSES declaration: from its name to the end of its array.
  const declared = /ALLOWED_LICENSES\s*=\s*(?:Object\.freeze\()?\s*\[[^\]]*\]/u.exec(
    policy?.text ?? '',
  )
  expect(declared, 'ALLOWED_LICENSES is declared with an array literal').not.toBeNull()
  const ids = [...new Set([...STARTING_SIX, ...ALLOWED_LICENSES])]
  for (const id of ids) {
    expect(quotedCount(declared?.[0] ?? '', id), `${id} in the ALLOWED_LICENSES array`).toBe(1)
    for (const { file, text } of files) {
      const outside =
        file === 'apps/desktop/packaging/license-policy.mjs'
          ? text.replace(declared?.[0] ?? '', '')
          : text
      expect(
        quotedCount(outside, id),
        `${id} as a quoted literal in ${file}, outside the array`,
      ).toBe(0)
    }
  }
})
