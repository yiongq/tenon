/**
 * What Glob and Grep look at (fix-search-walk): not into `node_modules` or `.git` unless the search
 * starts inside one, file by file in the order of the whole paths, and for thirty seconds at most,
 * the walk included.
 */
import { expect, it } from 'vitest'
import { absolutePath } from '../../src/index.js'
import type { MemoryHost } from '../../src/index.js'
import { fill } from '../../src/prompts/index.js'
import { UNWALKED } from '../../src/tools/builtin/files.js'
import { GLOB_RESULT_LIMIT, GLOB_TEXTS } from '../../src/tools/builtin/glob.js'
import { GREP_LINE_WORK_MAX, GREP_TEXTS } from '../../src/tools/builtin/grep.js'
import { BUILTIN_TOOLS } from '../../src/tools/builtin/index.js'
import { walkFilesBefore } from './search-before.js'
import { WS, heldClock, hostWith, recorded, scopeOf, search, textOf } from './search-support.js'
import type { Call, Search } from './search-support.js'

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
const GLOB_TIME_UP = fill(GLOB_TEXTS.timeUp, { seconds: '30' })
const NONE = { Glob: GLOB_TEXTS.none, Grep: GREP_TEXTS.none }
const NOT_SEARCHED = (names: string): string => fill(GLOB_TEXTS.passedOver, { names })

/** The paths both tools find, which must be the same ones. */
async function both(host: MemoryHost, o: Search = {}): Promise<string[]> {
  const [globbed, grepped] = [
    await search('Glob', host, host.fs, o),
    await search('Grep', host, host.fs, o),
  ]
  expect(globbed).toMatchObject({ isError: false, state: 'completed' })
  expect(textOf(grepped)).toBe(textOf(globbed))
  return textOf(globbed).split('\n')
}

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

const at = (n: number): string => `/ws/a/f${String(n).padStart(4, '0')}.md`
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

it('fix-search-walk 验收 3: those names are passed over at any depth and whatever they are, and no name like them', async () => {
  const kept = [
    '/ws/.github/a.ts',
    '/ws/.gitignore',
    '/ws/Node_Modules/a.ts',
    '/ws/my.git/a.ts',
    '/ws/node_modules2/a.ts',
    '/ws/packages/p/src/a.ts',
  ]
  const gone = ['/ws/packages/p/node_modules/x/b.ts', '/ws/packages/q/node_modules', '/ws/sub/.git']
  const host = await hostWith(
    Object.fromEntries([...kept, ...gone].map((path) => [path, NEEDLE])),
    {
      '/ws/linked/node_modules': '/ws/packages/p/src',
      '/ws/linked/.git': '/ws/packages/p/src',
    },
  )
  expect(await both(host)).toEqual(kept)
})

it('fix-search-walk 验收 4: a search that starts inside one looks at everything there', async () => {
  const inner = ['/ws/node_modules/x/b.ts', '/ws/node_modules/x/node_modules/y/c.ts']
  const host = await hostWith({
    ...DEPS,
    ...Object.fromEntries(inner.map((path) => [path, NEEDLE])),
    '/ws/.git/modules/m/.git/d.ts': NEEDLE,
    '/ws/packages/b/b.ts': NEEDLE,
    '/ws/packages/b/node_modules/z/e.ts': NEEDLE,
  })
  expect(await both(host, { target: '/ws/node_modules' })).toEqual(inner)
  expect(await both(host, { target: '/ws/node_modules/x' })).toEqual(inner)
  expect(await both(host, { target: '/ws/.git' })).toEqual([
    '/ws/.git/c.ts',
    '/ws/.git/modules/m/.git/d.ts',
  ])
  // What pnpm links `packages/a/node_modules/b` to: the loop hands on the real path, which is outside.
  expect(await both(host, { target: '/ws/packages/b' })).toEqual(['/ws/packages/b/b.ts'])
})

it.each(NAMES)(
  'fix-search-walk 验收 5: %s follows no link into them, on one look at where it leads',
  async (name) => {
    const host = await hostWith(DEPS, { '/ws/deps': '/ws/node_modules/x', '/ws/alias': '/ws/src' })
    const { fs, calls } = recorded(host.fs)
    expect(textOf(await search(name, host, fs))).toBe('/ws/alias/a.ts\n/ws/src/a.ts')
    expect(calls.filter(({ path }) => path.startsWith('/ws/deps'))).toEqual([
      { method: 'realpath', path: '/ws/deps' },
    ])
  },
)

it.each(NAMES)(
  'fix-search-walk 验收 6: %s that finds nothing says which of them it did not search',
  async (name) => {
    const nothing = { input: { pattern: name === 'Glob' ? '**/*.none' : 'absent' } }
    const said = async (host: MemoryHost, o: Search = nothing): Promise<string> =>
      textOf(await search(name, host, host.fs, o))
    expect(await said(await hostWith(DEPS))).toBe(
      `${NONE[name]}\n\n${NOT_SEARCHED('node_modules, .git')}`,
    )
    expect(await said(await hostWith({ '/ws/a.ts': NEEDLE, '/ws/.git': 'gitdir: x' }))).toBe(
      `${NONE[name]}\n\n${NOT_SEARCHED('.git')}`,
    )
    // Through a link, the first of them on its real path.
    const linked = await hostWith(
      { '/ws/a.ts': NEEDLE, '/ws2/node_modules/x/.git/b.ts': NEEDLE },
      { '/ws/l': '/ws2/node_modules/x/.git' },
    )
    expect(await said(linked, { ...nothing, scope: scopeOf('/ws', '/ws2') })).toBe(
      `${NONE[name]}\n\n${NOT_SEARCHED('node_modules')}`,
    )
    expect(await said(await hostWith({ '/ws/a.ts': NEEDLE }))).toBe(NONE[name])
    expect(await said(await hostWith(DEPS), {})).toBe('/ws/src/a.ts')
  },
)

it('fix-search-walk 验收 6: Grep past its last entry has found some, and says nothing of it', async () => {
  const host = await hostWith({ ...DEPS, '/ws/src/b.ts': NEEDLE })
  const past = await search('Grep', host, host.fs, { input: { offset: 5 } })
  expect(textOf(past)).toBe(GREP_TEXTS.none)
})

it('fix-search-walk 验收 7: Glob past its time gives what it had matched, and looks no further', async () => {
  const names = [10, 20, 30, 1700].map((n) => `${at(n).slice(0, -3)}x.md`)
  const files = Object.fromEntries(
    Array.from({ length: 2000 }, (_, n) => [at(n), NEEDLE]).filter(
      ([path]) => ![at(10), at(20), at(30), at(1700)].includes(path!),
    ),
  ) as Record<string, string>
  const host = await hostWith({
    ...files,
    ...Object.fromEntries(names.map((path) => [path, NEEDLE])),
  })
  const late = async (pattern: string) => {
    const held = heldClock(host)
    const { fs, calls } = recorded(host.fs, ({ method, path }) => {
      if (method === 'stat' && path === at(1499)) held.late()
    })
    const found = await search('Glob', host, fs, { clock: held.clock, input: { pattern } })
    expect(found).toMatchObject({ isError: true, state: 'completed' })
    expect(calls.at(-1)).toEqual({ method: 'stat', path: at(1499) })
    return textOf(found)
  }
  expect(await late('**/*x*')).toBe(
    [`${GLOB_TIME_UP}\n`, GLOB_TEXTS.foundBefore, ...names.slice(0, 3)].join('\n'),
  )
  expect(await late('**/*.none')).toBe(GLOB_TIME_UP)
})

it('fix-search-walk 验收 8: Grep past its time while it reads gives the files it had read', async () => {
  const host = await manyWith(10, 20, 30, 1700)
  const { clock, late } = heldClock(host)
  const { fs } = recorded(host.fs, ({ method, path }) => {
    if (method === 'readFile' && path === at(1499)) late()
  })
  expect(textOf(await search('Grep', host, fs, { clock }))).toBe(
    [`${GREP_TIME_UP}\n`, GREP_TEXTS.foundBefore, at(10), at(20), at(30)].join('\n'),
  )
})

/** A folder of a made-up tree: its real path, and what is in it by name. */
interface Folder {
  readonly real: string
  readonly entries: Map<string, 'file' | Folder | { readonly to: Folder | 'file' | null }>
}

/** Numbers in [0, 1) that are the same on every run (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

const PARTS = ['a', 'b', 'a.ts', 'a-b', 'a b', 'a!', 'a0', 'A', '.a', 'é', '😀', 'a_', '~', 'aa']

interface MadeUp {
  readonly host: MemoryHost
  readonly expected: string[]
  readonly looped: boolean
  readonly dangling: boolean
}

/** The same paths folder by folder, each folder's entries by plain name: not the order asked for. */
const byFolder = (paths: readonly string[]): string[] =>
  paths.toSorted((a, b) => {
    const [left, right] = [a.split('/'), b.split('/')]
    const n = left.findIndex((part, index) => part !== right[index])
    return (left[n] ?? '') < (right[n] ?? '') ? -1 : 1
  })

/** A tree on disk, and the paths a search of it must find, worked out from what was made. */
async function madeUp(seed: number): Promise<MadeUp> {
  const next = seeded(seed)
  const pick = <T>(from: readonly T[]): T => from[Math.floor(next() * from.length)] as T
  const folders: Folder[] = []
  const files: Record<string, string> = {}
  const links: Record<string, string> = {}
  const make = (real: string, depth: number): Folder => {
    const folder: Folder = { real, entries: new Map() }
    folders.push(folder)
    for (let n = 0; n < 4; n += 1) {
      const name = pick(PARTS)
      if (folder.entries.has(name)) continue
      if (depth > 0 && next() < 0.45) folder.entries.set(name, make(`${real}/${name}`, depth - 1))
      else {
        folder.entries.set(name, 'file')
        files[`${real}/${name}`] = NEEDLE
      }
    }
    return folder
  }
  const root = make('/ws', 2)
  for (let n = 0; n < 3; n += 1) {
    const folder = pick(folders)
    const name = `${pick(PARTS)}@`
    if (folder.entries.has(name)) continue
    const [to, target] = pick<() => [Folder | 'file' | null, string]>([
      () => {
        const other = pick(folders)
        return [other, other.real]
      },
      () => {
        const file = pick([...Object.keys(files), ''])
        return file === '' ? [null, '/ws/gone'] : ['file', file]
      },
      () => [null, '/ws/gone'],
    ])()
    folder.entries.set(name, { to })
    links[`${folder.real}/${name}`] = target
  }
  const expected: string[] = []
  let looped = false
  const visit = (folder: Folder, path: string, above: readonly string[]): void => {
    if (above.includes(folder.real)) {
      looped = true
      return
    }
    for (const [name, entry] of folder.entries) {
      const to = entry !== 'file' && 'to' in entry ? entry.to : entry
      if (to === 'file') expected.push(`${path}/${name}`)
      else if (to !== null) visit(to, `${path}/${name}`, [...above, folder.real])
    }
  }
  visit(root, '/ws', [])
  const dangling = Object.values(links).includes('/ws/gone')
  return { host: await hostWith(files, links), expected: expected.toSorted(), looped, dangling }
}

const tally = (calls: readonly Call[]): Record<string, number> => {
  const counts: Record<string, number> = {}
  for (const { method } of calls) counts[method] = (counts[method] ?? 0) + 1
  return counts
}

/** The calls a search made before: the whole walk, and for Grep each file then looked at and read. */
async function callsBefore(
  name: 'Glob' | 'Grep',
  host: MemoryHost,
): Promise<Record<string, number>> {
  const { fs, calls } = recorded(host.fs)
  await fs.stat(WS)
  const files = await walkFilesBefore(fs, WS, scopeOf('/ws'), new AbortController().signal)
  for (const { path } of name === 'Grep' ? files : []) {
    // oxlint-disable-next-line no-await-in-loop -- one file at a time, as it was
    await fs.stat(path)
    // oxlint-disable-next-line no-await-in-loop -- one file at a time, as it was
    await fs.readFile(path)
  }
  return tally(calls)
}

it('fix-search-walk 验收 9: with neither name about, 500 made-up trees give every file in the order of whole paths, for no more calls', async () => {
  const kinds = { linked: 0, looped: 0, dangling: 0, reordered: 0 }
  for (let seed = 1; seed <= 500; seed += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one tree at a time
    const { host, expected, looped, dangling } = await madeUp(seed)
    expect(expected.length).toBeLessThanOrEqual(200)
    if (expected.some((path) => path.includes('@/'))) kinds.linked += 1
    if (looped) kinds.looped += 1
    if (dangling) kinds.dangling += 1
    if (expected.join('\n') !== byFolder(expected).join('\n')) kinds.reordered += 1
    for (const name of NAMES) {
      const { fs, calls } = recorded(host.fs)
      // oxlint-disable-next-line no-await-in-loop -- one search at a time
      const found = textOf(await search(name, host, fs))
      expect({ seed, name, found }).toEqual({
        seed,
        name,
        found: expected.length === 0 ? NONE[name] : expected.join('\n'),
      })
      // oxlint-disable-next-line no-await-in-loop -- one search at a time
      const before = await callsBefore(name, host)
      const more = Object.entries(tally(calls)).filter(([m, count]) => count > (before[m] ?? 0))
      expect({ seed, name, more }).toEqual({ seed, name, more: [] })
    }
  }
  // The trees do hold what makes an order or an end go wrong.
  for (const count of Object.values(kinds)) expect(count).toBeGreaterThan(50)
})

/** One with a folder that cannot be listed and two dangling links, one of them last; one that throws. */
const STOPPED: readonly (readonly [
  string,
  () => Promise<{ host: MemoryHost; fails: (call: Call) => boolean }>,
])[] = [
  [
    'a folder that cannot be listed and dangling links',
    async () => ({
      host: await hostWith(
        { '/ws/a/x.ts': NEEDLE, '/ws/closed/y.ts': NEEDLE, '/ws/m.ts': NEEDLE },
        { '/ws/b': '/ws/gone', '/ws/zz': '/ws/gone' },
      ),
      fails: ({ method, path }) => method === 'readdir' && path === '/ws/closed',
    }),
  ],
  [
    'an entry whose stat fails',
    async () => ({
      host: await hostWith({ '/ws/a/x.ts': NEEDLE, '/ws/m.ts': NEEDLE, '/ws/n.ts': NEEDLE }),
      fails: ({ method, path }) => method === 'stat' && path === '/ws/n.ts',
    }),
  ],
]

it.each(STOPPED.flatMap(([what, make]) => NAMES.map((name) => [name, what, make] as const)))(
  'fix-search-walk 验收 10: %s, among %s, stops after whichever call it is stopped in',
  async (name, _what, make) => {
    const { host, fails } = await make()
    const whole = recorded(host.fs, () => undefined, fails)
    await search(name, host, whole.fs)
    expect(whole.calls.length).toBeGreaterThan(5)
    for (let stop = 0; stop < whole.calls.length; stop += 1) {
      const controller = new AbortController()
      const { fs, calls } = recorded(
        host.fs,
        (_call, index) => void (index === stop && controller.abort()),
        fails,
      )
      // oxlint-disable-next-line no-await-in-loop -- one stop at a time
      const found = await search(name, host, fs, { signal: controller.signal })
      expect({ stop, found }).toEqual({
        stop,
        found: { content: [], isError: true, state: 'aborted' },
      })
      expect(calls).toEqual(whole.calls.slice(0, stop + 1))
    }
  },
)

it('fix-search-walk 验收 11: what was out of bounds still is, and the session’s own spill folder is not', async () => {
  const host = await hostWith(
    {
      '/ws/src/a.ts': NEEDLE,
      '/ws/.ssh/key': NEEDLE,
      '/ws/prof/sessions.db': NEEDLE,
      '/ws/prof/tool-output/s1/out.txt': NEEDLE,
      '/ws/prof/tool-output/s2/out.txt': NEEDLE,
      '/out/node_modules/x/b.ts': NEEDLE,
    },
    { '/ws/away': '/out/node_modules/x', '/ws/src/loop': '/ws' },
  )
  const scope = {
    ...scopeOf('/ws'),
    profileDir: absolutePath('/ws/prof'),
    ownSpillDir: absolutePath('/ws/prof/tool-output/s1'),
    sensitive: { credential: [absolutePath('/ws/.ssh')], autoRunNames: ['.git'], linkTargets: [] },
  }
  expect(await both(host, { scope })).toEqual(['/ws/prof/tool-output/s1/out.txt', '/ws/src/a.ts'])
  expect(await both(host, { scope, target: '/ws/prof/tool-output/s1' })).toEqual([
    '/ws/prof/tool-output/s1/out.txt',
  ])
  // A link that leads out of the workspace is not one the model could be sent to search.
  const glob = await search('Glob', host, host.fs, { scope, input: { pattern: '**/*.none' } })
  expect(textOf(glob)).toBe(GLOB_TEXTS.none)
})

it('fix-search-walk 验收 12: both tools say what they do not search, in these words', () => {
  expect(UNWALKED).toEqual(['node_modules', '.git'])
  for (const name of NAMES) {
    expect(BUILTIN_TOOLS[name].spec({ domainFilter: false }).description).toMatch(
      / Anything named node_modules or \.git is not searched unless path is such a folder or inside one\.$/,
    )
  }
  for (const texts of [GLOB_TEXTS, GREP_TEXTS]) {
    expect(texts.passedOver).toBe(
      'Not searched: {names}. To search there, set path to such a folder.',
    )
    expect(texts.foundBefore).toBe('Found before it stopped:')
  }
  expect(GLOB_TEXTS.timeUp).toBe(
    'The search took longer than {seconds} seconds and was stopped. Narrow the path.',
  )
})

it('fix-search-walk 验收 15: a workspace inside one is searched whole, and a second workspace by its links', async () => {
  const inside = ['/p/node_modules/ws/a.ts', '/p/node_modules/ws/node_modules/x/b.ts']
  const host = await hostWith(
    {
      ...Object.fromEntries(inside.map((path) => [path, NEEDLE])),
      '/ws/a.ts': NEEDLE,
      '/ws2/src/c.ts': NEEDLE,
      '/ws2/node_modules/x/d.ts': NEEDLE,
    },
    { '/ws/deps': '/ws2/node_modules/x', '/ws/other': '/ws2/src' },
  )
  const alone = { target: '/p/node_modules/ws', scope: scopeOf('/p/node_modules/ws') }
  expect(await both(host, alone)).toEqual(inside)
  expect(await both(host, { scope: scopeOf('/ws', '/ws2') })).toEqual([
    '/ws/a.ts',
    '/ws/other/c.ts',
  ])
})

it('fix-search-walk 验收 16: Glob stops at the match past its limit, before an entry that would fail it', async () => {
  const paths = Array.from({ length: 1500 }, (_, n) => at(n))
  const host = await hostWith(Object.fromEntries([...paths, '/ws/z'].map((path) => [path, NEEDLE])))
  const { fs, calls } = recorded(
    host.fs,
    undefined,
    ({ method, path }) => method === 'stat' && path === '/ws/z',
  )
  const found = await search('Glob', host, fs)
  expect(found).toMatchObject({ isError: false, state: 'completed' })
  expect(textOf(found)).toBe(
    `${paths.slice(0, GLOB_RESULT_LIMIT).join('\n')}\n\n${fill(GLOB_TEXTS.over, { limit: '1000' })}`,
  )
  expect(calls.at(-1)).toEqual({ method: 'stat', path: at(GLOB_RESULT_LIMIT) })
})

it('fix-search-walk 验收 16: Grep past its time names the files it skipped for a long line, last', async () => {
  const long = 'x'.repeat(Math.floor(GREP_LINE_WORK_MAX / 2007) + 1)
  const host = await hostWith({
    '/ws/a.ts': 'alpha\n',
    '/ws/b.ts': `${long}\n`,
    '/ws/c.ts': 'alpha\n',
  })
  const { clock, late } = heldClock(host)
  const { fs } = recorded(host.fs, ({ method, path }) => {
    if (method === 'stat' && path === '/ws/c.ts') late()
  })
  const input = { pattern: 'alpha.{0,1000}' }
  expect(textOf(await search('Grep', host, fs, { clock, input }))).toBe(
    `${GREP_TIME_UP}\n\n${GREP_TEXTS.foundBefore}\n/ws/a.ts\n\n${GREP_TEXTS.skipped}\n/ws/b.ts:1`,
  )
})

it.each(NAMES)(
  'fix-search-walk 规则 5: %s counts its time from its first call, and looks at no entry past it',
  async (name) => {
    const host = await hostWith(DEPS)
    const { clock, late } = heldClock(host)
    const { fs, calls } = recorded(host.fs, ({ method }) => void (method === 'stat' && late()))
    const timeUp = { Glob: GLOB_TIME_UP, Grep: GREP_TIME_UP }[name]
    expect(textOf(await search(name, host, fs, { clock }))).toBe(timeUp)
    expect(calls.map(({ method }) => method)).toEqual(['stat', 'realpath', 'readdir'])
  },
)

it('fix-search-walk 规则 5: Grep looks at the clock at every entry, those its glob leaves out as well', async () => {
  const host = await manyWith()
  const { clock, late } = heldClock(host)
  const { fs, calls } = recorded(host.fs, ({ method, path }) => {
    if (method === 'stat' && path === at(9)) late()
  })
  const found = await search('Grep', host, fs, { clock, input: { glob: '*.none' } })
  expect(found).toMatchObject({ isError: true, state: 'completed' })
  expect(textOf(found)).toBe(GREP_TIME_UP)
  expect(calls.at(-1)).toEqual({ method: 'stat', path: at(9) })
})
