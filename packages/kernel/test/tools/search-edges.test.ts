/**
 * The edges of a search's walk (fix-search-walk 规则 2–9): where it starts, what a link or a failed call
 * does to it, and when its time is up. What it looks at is search-walk.test.ts's.
 */
import { expect, it } from 'vitest'
import { absolutePath } from '../../src/index.js'
import type { HostClock, HostFs } from '../../src/index.js'
import { fill } from '../../src/prompts/index.js'
import { GLOB_TEXTS } from '../../src/tools/builtin/glob.js'
import { GREP_LINE_WORK_MAX, GREP_TEXTS } from '../../src/tools/builtin/grep.js'
import { heldClock, hostWith, recorded, scopeOf, search, textOf } from './search-support.js'

const NEEDLE = 'needle\n'
const NAMES = ['Glob', 'Grep'] as const
const UP = {
  Glob: fill(GLOB_TEXTS.timeUp, { seconds: '30' }),
  Grep: fill(GREP_TEXTS.timeUp, { seconds: '30' }),
}
const NONE = { Glob: GLOB_TEXTS.none, Grep: GREP_TEXTS.none }
/** Stands still like `heldClock`, but gives Grep its turns, so a wrong answer is one and not a hang. */
const steppedClock = () => {
  let now = 0
  const clock: HostClock = {
    now: () => now,
    setTimeout: (run) => {
      queueMicrotask(run)
      return () => undefined
    },
  }
  return { clock, to: (ms: number) => void (now = ms) }
}
const three = () => hostWith({ '/ws/a.ts': NEEDLE, '/ws/b.ts': NEEDLE, '/ws/c.ts': NEEDLE })
/** `fs` with `method` answering null at `path`, as when the entry went between two calls. */
const goneAt = (fs: HostFs, method: string, path: string): HostFs =>
  new Proxy(fs, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key)
      if (typeof value !== 'function') return value
      return async (at: string, ...rest: unknown[]) =>
        key === method && at === path
          ? null
          : (value as (...a: unknown[]) => Promise<unknown>).call(target, at, ...rest)
    },
  })

it.each(NAMES)('fix-search-walk 规则 5: %s goes on at exactly thirty seconds', async (name) => {
  const host = await three()
  const { clock, to } = steppedClock()
  const { fs } = recorded(host.fs, () => to(30_000))
  expect(textOf(await search(name, host, fs, { clock }))).toBe('/ws/a.ts\n/ws/b.ts\n/ws/c.ts')
})

it('fix-search-walk 规则 7: Grep names what it did not search before the files skipped for a long line', async () => {
  const long = 'x'.repeat(Math.floor(GREP_LINE_WORK_MAX / 2007) + 1)
  const host = await hostWith({ '/ws/a.ts': `${long}\n`, '/ws/.git/b.ts': NEEDLE })
  expect(
    textOf(await search('Grep', host, host.fs, { input: { pattern: 'alpha.{0,1000}' } })),
  ).toBe(
    `${GREP_TEXTS.none}\n\n${fill(GREP_TEXTS.passedOver, { names: '.git' })}\n\n${GREP_TEXTS.skipped}\n/ws/a.ts:1`,
  )
})

it.each(NAMES)('fix-search-walk 规则 9: %s fails with an entry whose stat fails', async (name) => {
  const host = await three()
  const { fs } = recorded(
    host.fs,
    undefined,
    ({ method, path }) => method === 'stat' && path === '/ws/b.ts',
  )
  const found = await search(name, host, fs)
  expect(found).toMatchObject({ isError: true, state: 'completed' })
  expect(textOf(found)).toContain('EIO: stat /ws/b.ts')
})

it.each(NAMES)('fix-search-walk 规则 9: %s fails when its root cannot be listed', async (name) => {
  const host = await three()
  const { fs } = recorded(host.fs, undefined, ({ method }) => method === 'readdir')
  const found = await search(name, host, fs)
  expect(found).toMatchObject({ isError: true, state: 'completed' })
  expect(textOf(found)).toContain('EIO: readdir /ws')
})

it.each(NAMES)(
  'fix-search-walk 规则 9: %s goes past a folder below that cannot be listed',
  async (name) => {
    const host = await hostWith({ '/ws/a/x.ts': NEEDLE, '/ws/b.ts': NEEDLE })
    const { fs } = recorded(
      host.fs,
      undefined,
      ({ method, path }) => method === 'readdir' && path === '/ws/a',
    )
    expect(textOf(await search(name, host, fs))).toBe('/ws/b.ts')
  },
)

it.each(['stat', 'realpath'])(
  'fix-search-walk 规则 9: an entry gone when its %s is asked for is passed by',
  async (method) => {
    const host = await three()
    const found = await search('Glob', host, goneAt(host.fs, method, '/ws/b.ts'))
    expect(textOf(found)).toBe('/ws/a.ts\n/ws/c.ts')
  },
)

it.each(NAMES)(
  'fix-search-walk 规则 3: %s says nothing of a link to a credential in them',
  async (name) => {
    const host = await hostWith(
      { '/ws/a.ts': NEEDLE, '/ws2/node_modules/x/.ssh/key': NEEDLE },
      { '/ws/l': '/ws2/node_modules/x/.ssh' },
    )
    const scope = {
      ...scopeOf('/ws', '/ws2'),
      sensitive: {
        credential: [absolutePath('/ws2/node_modules/x/.ssh')],
        autoRunNames: [],
        linkTargets: [],
      },
    }
    const input = { pattern: name === 'Glob' ? '**/*.none' : 'absent' }
    expect(textOf(await search(name, host, host.fs, { scope, input }))).toBe(NONE[name])
  },
)

it('fix-search-walk 规则 5: time spent in a folder is seen at its first entry, and none is looked at', async () => {
  const host = await hostWith({ '/ws/a/x.ts': NEEDLE, '/ws/b.ts': NEEDLE })
  const { clock, late } = heldClock(host)
  const { fs, calls } = recorded(host.fs, ({ method, path }) => {
    if (method === 'readdir' && path === '/ws/a') late()
  })
  expect(textOf(await search('Glob', host, fs, { clock }))).toBe(UP.Glob)
  expect(calls.at(-1)).toEqual({ method: 'readdir', path: '/ws/a' })
})

it('fix-search-walk 规则 5: time spent in an empty folder is seen before the next name', async () => {
  const host = await hostWith({ '/ws/b.ts': NEEDLE })
  await host.fs.mkdirp(absolutePath('/ws/a'))
  const { clock, late } = heldClock(host)
  const { fs, calls } = recorded(host.fs, ({ method, path }) => {
    if (method === 'readdir' && path === '/ws/a') late()
  })
  await search('Glob', host, fs, { clock })
  expect(calls.slice(-1)).toEqual([{ method: 'readdir', path: '/ws/a' }])
})

it.each(NAMES)(
  'fix-search-walk 规则 3: %s follows a link into a folder only named like one',
  async (name) => {
    const host = await hostWith(
      {
        '/ws/node_modules2/a.ts': NEEDLE,
        '/ws/Node_Modules/b.ts': NEEDLE,
        '/ws/my.git/c.ts': NEEDLE,
      },
      { '/ws/l1': '/ws/node_modules2', '/ws/l2': '/ws/Node_Modules', '/ws/l3': '/ws/my.git' },
    )
    expect(textOf(await search(name, host, host.fs)).split('\n')).toEqual([
      '/ws/Node_Modules/b.ts',
      '/ws/l1/a.ts',
      '/ws/l2/b.ts',
      '/ws/l3/c.ts',
      '/ws/my.git/c.ts',
      '/ws/node_modules2/a.ts',
    ])
  },
)

it.each(NAMES)(
  'fix-search-walk 规则 2: %s that starts inside one follows the links there',
  async (name) => {
    // How pnpm lays a package out: `node_modules/x` is a link into the store beside it.
    const host = await hostWith(
      { '/ws/node_modules/.pnpm/x@1/node_modules/x/a.ts': NEEDLE },
      { '/ws/node_modules/x': '/ws/node_modules/.pnpm/x@1/node_modules/x' },
    )
    expect(textOf(await search(name, host, host.fs, { target: '/ws/node_modules' }))).toBe(
      '/ws/node_modules/.pnpm/x@1/node_modules/x/a.ts\n/ws/node_modules/x/a.ts',
    )
  },
)

it('fix-search-walk 规则 3: a credential is passed over on its real path alone', async () => {
  const host = await hostWith({ '/ws/a.ts': NEEDLE, '/ws/.ssh/key': NEEDLE })
  const { fs, calls } = recorded(host.fs)
  const scope = {
    ...scopeOf('/ws'),
    sensitive: { credential: [absolutePath('/ws/.ssh')], autoRunNames: [], linkTargets: [] },
  }
  await search('Glob', host, fs, { scope })
  expect(calls.filter(({ path }) => path.startsWith('/ws/.ssh'))).toEqual([
    { method: 'realpath', path: '/ws/.ssh' },
  ])
})

it('fix-search-walk 规则 4: Grep reads no file its glob leaves out', async () => {
  const host = await hostWith({ '/ws/a.ts': NEEDLE, '/ws/b.md': NEEDLE })
  const { fs, calls } = recorded(host.fs)
  expect(textOf(await search('Grep', host, fs, { input: { glob: '*.md' } }))).toBe('/ws/b.md')
  expect(calls.filter(({ method }) => method === 'readFile')).toEqual([
    { method: 'readFile', path: '/ws/b.md' },
  ])
})

it('fix-search-walk 规则 4: Grep pointed at one file searches it whatever its glob', async () => {
  const host = await three()
  const o = { target: '/ws/a.ts', input: { glob: '*.md', type: 'py' } }
  expect(textOf(await search('Grep', host, host.fs, o))).toBe('/ws/a.ts')
})

it('fix-search-walk 规则 3: an approved credential folder outside the workspace is searched through its own links', async () => {
  const host = await hostWith({ '/out/.ssh/keys/k': NEEDLE }, { '/out/.ssh/l': '/out/.ssh/keys' })
  const scope = {
    ...scopeOf('/ws'),
    sensitive: { credential: [absolutePath('/out/.ssh')], autoRunNames: [], linkTargets: [] },
  }
  const found = await search('Glob', host, host.fs, { scope, target: '/out/.ssh' })
  expect(textOf(found)).toBe('/out/.ssh/keys/k\n/out/.ssh/l/k')
})

it.each(NAMES)(
  'fix-search-walk 规则 3: %s follows a link into a folder with a backslash in its name',
  async (name) => {
    const host = await hostWith(
      { '/ws/a.ts': NEEDLE, '/ws2/d\\.git\\e/h.ts': NEEDLE },
      { '/ws/l': '/ws2/d\\.git\\e' },
    )
    expect(textOf(await search(name, host, host.fs, { scope: scopeOf('/ws', '/ws2') }))).toBe(
      '/ws/a.ts\n/ws/l/h.ts',
    )
  },
)

it.each(NAMES)(
  'fix-search-walk 规则 2: %s that starts in a folder with a backslash in its name starts outside one',
  async (name) => {
    const at = '/ws/x\\node_modules\\y'
    const host = await hostWith({ [`${at}/a.ts`]: NEEDLE, [`${at}/node_modules/p/b.ts`]: NEEDLE })
    expect(textOf(await search(name, host, host.fs, { target: at }))).toBe(`${at}/a.ts`)
  },
)

it.each(NAMES)(
  'fix-search-walk 规则 1: %s finds the files of a folder whose name ends in a backslash as its own',
  async (name) => {
    const host = await hostWith({
      '/ws/a.ts': NEEDLE,
      '/ws/node_modules/x/b.ts': NEEDLE,
      '/ws/node_modules\\/x/own.ts': NEEDLE,
      '/ws/.git/c.ts': NEEDLE,
      '/ws/.git\\/own.ts': NEEDLE,
    })
    const { fs, calls } = recorded(host.fs)
    expect(textOf(await search(name, host, fs))).toBe(
      '/ws/.git\\/own.ts\n/ws/a.ts\n/ws/node_modules\\/x/own.ts',
    )
    const inside = calls.filter(({ path }) => /^\/ws\/(node_modules|\.git)(\/|$)/.test(path))
    expect(inside).toEqual([])
  },
)
