/**
 * What Glob and Grep look at (fix-search-walk): not into `node_modules` or `.git` unless the search
 * starts inside one, file by file in the order of the whole paths, and for thirty seconds at most,
 * the walk included.
 */
import { expect, it } from 'vitest'
import { fill } from '../../src/prompts/index.js'
import { GREP_TEXTS } from '../../src/tools/builtin/grep.js'
import { heldClock, hostWith, recorded, search, textOf } from './search-support.js'

const NEEDLE = 'needle\n'
const DEPS = {
  '/ws/src/a.ts': NEEDLE,
  '/ws/node_modules/x/b.ts': NEEDLE,
  '/ws/.git/c.ts': NEEDLE,
}
/** Whether a call was made on `/ws/node_modules`, `/ws/.git` or anything in them. */
const INSIDE = /^\/ws\/(?:node_modules|\.git)(?:\/|$)/
const NAMES = ['Glob', 'Grep'] as const
const GREP_TIME_UP = fill(GREP_TEXTS.timeUp, { seconds: '30' })

it.each(NAMES)(
  '复现: fix-search-walk 验收 1、2: %s does not look into node_modules or .git',
  async (name) => {
    const host = await hostWith(DEPS)
    const { fs, calls } = recorded(host.fs)
    const found = await search(name, host, fs)
    expect(found).toMatchObject({ isError: false, state: 'completed' })
    expect(textOf(found)).toBe('/ws/src/a.ts')
    expect(calls.filter(({ path }) => INSIDE.test(path))).toEqual([])
  },
)

const at = (n: number): string => `/ws/a/f${String(n).padStart(4, '0')}.txt`
/** Two thousand files in one folder, those numbered in `found` with the needle in them. */
const manyWith = (...found: readonly number[]) =>
  hostWith(
    Object.fromEntries(
      Array.from({ length: 2000 }, (_, n) => [at(n), found.includes(n) ? NEEDLE : 'hay\n']),
    ),
  )

it('复现: fix-search-walk 验收 8: Grep past its time during the walk gives what it had found', async () => {
  const host = await manyWith(10, 20, 30, 1700)
  const { clock, late } = heldClock(host)
  const { fs } = recorded(host.fs, ({ method, path }) => {
    if (method === 'stat' && path === at(1499)) late()
  })
  const found = await search('Grep', host, fs, { clock })
  expect(found).toMatchObject({ isError: true, state: 'completed' })
  expect(textOf(found)).toBe(
    [`${GREP_TIME_UP}\n`, GREP_TEXTS.foundBefore, at(10), at(20), at(30)].join('\n'),
  )
})
