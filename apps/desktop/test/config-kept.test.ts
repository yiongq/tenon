/**
 * A `config.json` that says something this build cannot read is kept beside it, byte for byte, before a
 * save writes over it (fix-broken-config). The real `DesktopFs` on temp folders where the file system
 * matters; every way the app saves a setting, on the memory host.
 */
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  configGet,
  configSchema,
  configSet,
  providerConfigure,
  providerSelect,
} from '@tenon-app/contracts'
import type { Config, IpcMainLike } from '@tenon-app/contracts'
import { absolutePath, keyFor, placeOf, zhipuDefinition } from '@tenon-app/kernel'
import type { AbsolutePath, HostAdapter } from '@tenon-app/kernel'
import { afterEach, expect, it, vi } from 'vitest'
import { registerConfigRoutes } from '../src/main/config.js'
import { DesktopFs } from '../src/main/host/fs.js'
import {
  configGeneration,
  configPath,
  keptConfigPath,
  openProfile,
  readConfig,
  watchConfig,
  writeConfig,
} from '../src/main/host/profile.js'
import { appLog, createAppLog } from '../src/main/log/app-log.js'
import type { AppLog } from '../src/main/log/app-log.js'
import { logRouteFailures } from '../src/main/log/watch.js'
import { readSettledInputs } from '../src/main/provider.js'
import {
  OTHER_VENDOR,
  SAVES,
  SEED,
  VENDOR,
  allowAlways,
  connector,
  ids,
  rig,
  said,
  vendor,
} from './config-support.js'
import type { Rig } from './config-support.js'

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`
/** 整份写坏: one comma too many at the end. */
const BROKEN = json(SEED).replace(/\n\}\n$/, ',\n}\n')
/** 只写坏一条: the second vendor has no name. */
const ONE_BAD = json({
  ...SEED,
  customVendors: [vendor(VENDOR), { ...vendor(OTHER_VENDOR), displayName: '' }],
})
const DEFAULTS = configSchema.parse({})
const IS_KEPT = /^config\.kept-[0-9a-f]{16}(?:-\d+)?\.json$/

afterEach(() => {
  vi.restoreAllMocks()
})

/** A profile on disk whose `config.json` is `text`, and what is beside it. */
async function desk(text: string | Uint8Array | null) {
  const root = await mkdtemp(join(tmpdir(), 'tenon-kept-'))
  const fs = new DesktopFs()
  const identity = await openProfile(fs, absolutePath(root), 'local', 'personal')
  const file = configPath(identity)
  const put = (content: string | Uint8Array): Promise<void> => writeFile(file, content)
  if (text !== null) await put(text)
  const kept = async (): Promise<string[]> =>
    (await readdir(identity.profileDir)).filter((name) => name.startsWith('config.kept-'))
  /** How many copies there were each time `config.json` was about to be replaced. */
  const before: number[] = []
  const replace = fs.replaceFile.bind(fs)
  fs.replaceFile = async (path, ...rest) => {
    if (path === file) before.push((await kept()).length)
    return replace(path, ...rest)
  }
  return {
    root,
    fs,
    identity,
    file,
    put,
    kept,
    before,
    beside: (name: string): AbsolutePath => absolutePath(join(identity.profileDir, name)),
    bytes: async (name: string): Promise<Buffer> => readFile(join(identity.profileDir, name)),
    save: () => writeConfig(fs, identity, { locale: 'en' }),
    read: () => readConfig(fs, identity, () => undefined),
  }
}
type Desk = Awaited<ReturnType<typeof desk>>

/** The one copy there is, which must say what `config.json` said. */
async function onlyCopy(d: Desk, content: string | Uint8Array): Promise<string> {
  const names = await d.kept()
  expect(names).toHaveLength(1)
  expect(names[0]).toMatch(IS_KEPT)
  expect((await d.bytes(names[0]!)).equals(Buffer.from(content))).toBe(true)
  return names[0]!
}

it('复现: fix-broken-config 验收 1: a file that does not parse is kept before a save writes over it', async () => {
  const d = await desk(BROKEN)
  await d.save()
  expect(await d.read()).toEqual({ ...DEFAULTS, locale: 'en' })
  const kept = keptConfigPath(d.identity, Buffer.from(BROKEN))
  expect(d.beside(await onlyCopy(d, BROKEN))).toBe(kept)
  expect(d.before).toEqual([1])
})

it('复现: fix-broken-config 验收 2: one bad entry costs a save that entry, and the copy has it', async () => {
  const d = await desk(ONE_BAD)
  await d.save()
  expect(await d.read()).toEqual({ ...SEED, locale: 'en', customVendors: [vendor(VENDOR)] })
  const copy = JSON.parse(String(await d.bytes(await onlyCopy(d, ONE_BAD)))) as Config
  expect(ids(copy.customVendors)).toEqual([VENDOR, OTHER_VENDOR])
  expect(d.before).toEqual([1])
})

/** The real log, in the profile's own folder, for what the app logs through its one instance. */
function openLog(d: Desk): AppLog {
  const log = createAppLog({
    now: () => new Date(),
    pid: process.pid,
    uid: process.getuid!(),
    stderr: () => undefined,
  })
  const home = absolutePath('/srv/u')
  const opened = log.open(d.beside('logs'), { version: '0', packaged: true, home, appDir: home })
  expect(opened.ok).toBe(true)
  vi.spyOn(appLog, 'line').mockImplementation((source, level) => log.line(source, level))
  return log
}

const domains = (...allowedDomains: string[]): string =>
  json({ ...SEED, sandbox: { ...SEED.sandbox, allowedDomains } })
const NOT_READ: readonly (readonly [string, string | Uint8Array])[] = [
  [
    'a connector with no name',
    json({ ...SEED, mcpServers: [connector('notes'), { ...connector('files'), displayName: '' }] }),
  ],
  ['a domain that is none', domains('example.com', 'http://x')],
  ['a domain in capitals', domains('Example.com')],
  ['a field of the wrong kind', json({ ...SEED, folderAccess: '/work/a' })],
  ['half a provider', json({ ...SEED, provider: { id: 'zhipu' } })],
  ['a list where one choice goes', json({ ...SEED, provider: ['zhipu'] })],
  ['one entry where a list goes', json({ ...SEED, customVendors: vendor(VENDOR) })],
  ['a key this build does not know', json({ ...SEED, later: { on: true } })],
  [
    'a key of that name inside an entry',
    json({ ...SEED, customVendors: [{ ...vendor(VENDOR), region: 'eu' }] }),
  ],
  ['a list', json([SEED])],
  ['a byte order mark', `\uFEFF${json(SEED)}`],
  // GB 18030 for one character of a name: the text parses, with the name spoilt.
  [
    'bytes that are no UTF-8',
    Buffer.concat([
      Buffer.from('{"locale":"en","lastWorkspaceFolders":["/'),
      Buffer.from([0xb9, 0xa4]),
      Buffer.from('"]}'),
    ]),
  ],
]

it.each(NOT_READ)('fix-broken-config 验收 3: %s is kept', async (_what, content) => {
  const d = await desk(content)
  await d.save()
  await onlyCopy(d, content)
  expect(d.before).toEqual([1])
})

it.each([
  ['a file read whole', json(SEED)],
  ['one key', '{"locale":"zh-CN"}'],
  ['no file', null],
  ['an empty file', ''],
  ['a line break', '\n'],
  ['only a byte order mark', '\uFEFF\n'],
  // What a byte that is no UTF-8 is read as, but typed: the file is whole.
  ['a replacement character', json({ ...SEED, lastWorkspaceFolders: ['/work/\uFFFD'] })],
])(
  'fix-broken-config 验收 4: %s leaves no copy, however often it is saved',
  async (_what, content) => {
    const d = await desk(content)
    await d.save()
    await d.save()
    await d.save()
    expect(await d.kept()).toEqual([])
    expect(d.before).toEqual([0, 0, 0])
  },
)

it('fix-broken-config 验收 4: what a save wrote is never kept', async () => {
  const d = await desk(BROKEN)
  await d.save()
  await d.save()
  await d.save()
  expect(await d.kept()).toEqual([await onlyCopy(d, BROKEN)])
  expect(d.before).toEqual([1, 1, 1])
})

const system = (code: string | undefined, path: string): Error =>
  Object.assign(
    new Error(`${code}: the system said so, open '${path}'`),
    code === undefined ? {} : { code },
  )

it.each([
  ['ENOSPC', 'ENOSPC'],
  [undefined, 'unknown'],
])(
  'fix-broken-config 验收 5: with no copy made (%s) nothing is saved, and the page and the log name no path',
  async (code, named) => {
    const d = await desk(BROKEN)
    const log = openLog(d)
    const heard = vi.fn<(config: Config) => void>()
    const stop = watchConfig(d.identity, heard)
    const generation = configGeneration(d.identity)
    const files = await readdir(d.identity.profileDir)
    const replace = d.fs.replaceFile
    d.fs.replaceFile = async (path) => {
      throw system(code, path)
    }
    const message = `config.json was not saved: what it holds could not be kept (${named})`
    await expect(d.save()).rejects.toMatchObject({ name: 'ConfigNotKeptError', message })

    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const ipc: IpcMainLike = { handle: (channel, listener) => void handlers.set(channel, listener) }
    const host = { fs: d.fs, identity: d.identity } as unknown as HostAdapter
    registerConfigRoutes(logRouteFailures(ipc, log), host, () => undefined)
    const answer = await handlers.get(configSet.channel)!({}, { locale: 'en' })
    expect(answer).toMatchObject({ ok: false, error: { message } })
    const logged = String(await d.bytes('logs/main.jsonl'))
    expect(logged).toContain(message)
    // No line for a copy that is not there: the last one is what a user goes by.
    expect(logged).not.toContain('config-kept')
    for (const text of [JSON.stringify(answer), logged]) {
      for (const secret of [d.root, 'relay.example', '/work/a']) expect(text).not.toContain(secret)
    }

    expect(String(await d.bytes('config.json'))).toBe(BROKEN)
    expect(await readdir(d.identity.profileDir)).toEqual(files)
    expect(heard).not.toHaveBeenCalled()
    expect(configGeneration(d.identity)).toBe(generation)

    d.fs.replaceFile = replace
    await d.save()
    await onlyCopy(d, BROKEN)
    expect(heard).toHaveBeenCalledOnce()
    stop()
  },
)

it('fix-broken-config 验收 6: a save that fails after the copy says what it always said, and the next adds none', async () => {
  const d = await desk(BROKEN)
  const replace = d.fs.replaceFile
  d.fs.replaceFile = async (path, ...rest) => {
    if (path === d.file) throw system('ENOSPC', path)
    return replace(path, ...rest)
  }
  const line = vi.spyOn(appLog, 'line')
  const own = () => line.mock.calls.filter(([source]) => source === 'config-kept')
  await expect(d.save()).rejects.toThrow(system('ENOSPC', d.file).message)
  // Said as the copy is made, whatever becomes of the save, and again where it is found made.
  expect(own()).toEqual([['config-kept', 'warn']])
  expect(String(await d.bytes('config.json'))).toBe(BROKEN)
  await onlyCopy(d, BROKEN)
  d.fs.replaceFile = replace
  await d.save()
  await onlyCopy(d, BROKEN)
  expect(own()).toHaveLength(2)
  expect((await d.read()).locale).toBe('en')
})

it('fix-broken-config 验收 7: the same content is kept once, other content beside it', async () => {
  const d = await desk(BROKEN)
  await d.save()
  await d.put(BROKEN)
  await d.save()
  const first = await onlyCopy(d, BROKEN)
  await d.put(ONE_BAD)
  await d.save()
  const names = await d.kept()
  expect(names).toHaveLength(2)
  expect(String(await d.bytes(first))).toBe(BROKEN)
  expect(String(await d.bytes(names.find((name) => name !== first)!))).toBe(ONE_BAD)
})

it('fix-broken-config 验收 8: the log names the copy on a line of its own source, and nothing the file says', async () => {
  const d = await desk(ONE_BAD)
  const log = openLog(d)
  const lines = async (): Promise<string[]> =>
    String(await d.bytes('logs/main.jsonl'))
      .split('\n')
      .filter((line) => line.includes('"config-kept"'))
  // A minute's worth of the source the dropped entries are logged under.
  const other = log.line('config', 'warn')
  for (let n = 0; n < 70; n += 1) other(`[config] line ${n}`)
  await d.save()
  const name = await onlyCopy(d, ONE_BAD)
  const own = await lines()
  expect(own).toHaveLength(1)
  expect(own[0]).toContain(
    `[config] config.json holds something that could not be read; kept as ${name} before saving over it`,
  )
  for (const secret of [d.root, 'relay.example', '/work/a', VENDOR])
    expect(own[0]).not.toContain(secret)
  await d.save()
  expect(await lines()).toHaveLength(1)
})

it.each([
  ['a file that does not parse', BROKEN, DEFAULTS],
  ['one bad entry', ONE_BAD, { ...SEED, customVendors: [vendor(VENDOR)] }],
])(
  'fix-broken-config 验收 9: reading %s keeps nothing, writes nothing and reads as before',
  async (_what, content, expected) => {
    const d = await desk(content)
    const files = await readdir(d.identity.profileDir)
    const host = {
      fs: d.fs,
      identity: d.identity,
      secrets: { get: async () => null },
    } as unknown as HostAdapter
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerConfigRoutes(
      { handle: (channel, listener) => void handlers.set(channel, listener) },
      host,
      () => undefined,
    )
    expect(await d.read()).toEqual(expected)
    expect(await handlers.get(configGet.channel)!({}, {})).toEqual({ ok: true, data: expected })
    const { config } = await readSettledInputs({
      host,
      definition: zhipuDefinition,
      env: {},
      log: () => undefined,
    })
    expect(config).toEqual(expected)
    expect(await readdir(d.identity.profileDir)).toEqual(files)
    expect(String(await d.bytes('config.json'))).toBe(content)
    expect(d.before).toEqual([])
  },
)

/** The memory profile with `config.json` as `content`, and the copies each write of it found. */
async function broken(content: string) {
  const r = await rig()
  const { fs, identity } = r.host
  const file = configPath(identity)
  await fs.writeFile(file, content)
  const kept = async (): Promise<string[]> =>
    (await fs.readdir(absolutePath(identity.profileDir))).filter((name) => IS_KEPT.test(name))
  const before: number[] = []
  const write = fs.writeFile.bind(fs)
  Object.assign(fs, {
    writeFile: async (path: AbsolutePath, data: Uint8Array | string) => {
      if (path === file) before.push((await kept()).length)
      return write(path, data)
    },
  })
  const text = async (name: string): Promise<string> =>
    String(await fs.readFile(absolutePath(`${identity.profileDir}/${name}`), { encoding: 'utf8' }))
  return { r, before, kept, text, put: (next: string) => write(file, next) }
}

const save = (r: Rig): Promise<Config> => writeConfig(r.host.fs, r.host.identity, { locale: 'en' })
const KEYS = (r: Rig): string[] => [
  keyFor(r.host.identity, 'provider', VENDOR, 'apiKey'),
  keyFor(r.host.identity, 'provider', OTHER_VENDOR, 'apiKey'),
  keyFor(r.host.identity, 'mcp', 'notes', 'env', 'TOKEN'),
  keyFor(r.host.identity, 'mcp', 'files', 'env', 'TOKEN'),
]
const storeKeys = (r: Rig) =>
  Promise.all(KEYS(r).map((key) => r.host.secrets.set(key, `sk-${key}`)))
const storedKeys = (r: Rig) => Promise.all(KEYS(r).map((key) => r.host.secrets.get(key)))

it('fix-broken-config 验收 10: the one entry copied back leaves what was changed since', async () => {
  const { r, kept, text, put } = await broken(ONE_BAD)
  await storeKeys(r)
  await save(r)
  await SAVES.find(({ name }) => name === 'workspace.revokeAccess')!.run(r)
  const [name] = await kept()
  const copy = JSON.parse(await text(name!)) as Config
  const now = await r.saved()
  const back = { ...copy.customVendors[1]!, displayName: 'Relay' }
  await put(json({ ...now, customVendors: [...now.customVendors, back] }))
  expect(await readConfig(r.host.fs, r.host.identity)).toEqual({
    ...SEED,
    locale: 'en',
    folderAccess: ['/work/a'],
  })
  expect(await storedKeys(r)).toEqual(KEYS(r).map((key) => `sk-${key}`))
})

it('fix-broken-config 验收 10: the whole file put back is what it was, without what was changed since', async () => {
  const { r, kept, text, put } = await broken(BROKEN)
  await storeKeys(r)
  await save(r)
  await allowAlways(r)
  expect((await r.saved()).folderAccess).toEqual(['/work/c'])
  const [name] = await kept()
  await put((await text(name!)).replace(/,\n\}\n$/, '\n}\n'))
  expect(await readConfig(r.host.fs, r.host.identity)).toEqual(SEED)
  expect(await storedKeys(r)).toEqual(KEYS(r).map((key) => `sk-${key}`))
})

interface Way {
  readonly name: string
  readonly run: (r: Rig) => Promise<unknown>
}
const OF_ANY_FILE = new Set([
  'config.set',
  'mcp.save',
  'customVendor.create',
  'sandbox.setSettings',
])
const MORE: readonly Way[] = [
  {
    name: 'a builtin’s address',
    run: (r) =>
      r.call(providerConfigure, { id: 'ollama', values: { baseURL: 'http://127.0.0.1:11500' } }),
  },
  { name: 'a folder allowed for good', run: allowAlways },
  {
    name: 'the default model',
    run: (r) => r.call(providerSelect, { providerId: 'zhipu', modelId: 'glm-5.3' }),
  },
]
const WAYS: readonly (readonly [string, string, Way['run']])[] = [
  ...[...SAVES.filter(({ name }) => OF_ANY_FILE.has(name)), ...MORE].map(
    ({ name, run }) => [name, BROKEN, run] as const,
  ),
  ...[
    ...SAVES,
    ...MORE,
    {
      name: 'the tools of a first connection',
      run: ({ mcp }: Rig) => mcp.pin('notes', [{ name: 'look', definitionHash: 'a'.repeat(64) }]),
    },
  ].map(({ name, run }) => [name, ONE_BAD, run] as const),
]

it.each(WAYS)(
  'fix-broken-config 验收 11: %s keeps the file before it writes',
  async (_name, content, run) => {
    const { r, before, kept, text } = await broken(content)
    expect(said(await run(r))).toBe('answered ok')
    expect(before.length).toBeGreaterThan(0)
    expect(new Set(before)).toEqual(new Set([1]))
    const names = await kept()
    expect(names).toHaveLength(1)
    expect(await text(names[0]!)).toBe(content)
    await save(r)
    expect(await kept()).toEqual(names)
  },
)

it('a change of an entry the file no longer reads as having is refused, with nothing written or kept', async () => {
  const { r, before, kept } = await broken(BROKEN)
  expect(said(await r.mcp.setEnabled('notes', false))).toBe('not-found')
  expect(before).toEqual([])
  expect(await kept()).toEqual([])
})

it('fix-broken-config 验收 12: a copy is where the agent’s file tools may not go', async () => {
  const d = await desk(BROKEN)
  const place = placeOf(keptConfigPath(d.identity, Buffer.from(BROKEN)), {
    profileDir: absolutePath(d.identity.profileDir),
    ownSpillDir: d.beside('tool-output/s'),
    protectedFiles: [],
    roots: [absolutePath(d.root)],
  } as Parameters<typeof placeOf>[1])
  expect(place).toBe('protected')
})

it.each([0o600, 0o644])(
  'fix-broken-config 验收 13: a copy of a file with mode %o is the user’s alone',
  async (mode) => {
    const d = await desk(BROKEN)
    await chmod(d.file, mode)
    await d.save()
    const stats = await lstat(d.beside(await onlyCopy(d, BROKEN)))
    expect(stats.mode & 0o777).toBe(0o600)
    // The file saved is made with the system's default, as before.
    expect((await lstat(d.file)).mode & 0o777).toBe(0o666 & ~process.umask())
  },
)

const TAKEN: readonly (readonly [string, (path: string, d: Desk) => Promise<unknown>])[] = [
  ['a copy the user changed', (path) => writeFile(path, 'mended')],
  ['a copy changed in place', (path) => writeFile(path, BROKEN.replace('zh-CN', 'xx-XX'))],
  [
    'a file that may not be read',
    async (path) => {
      await writeFile(path, 'closed')
      await chmod(path, 0o000)
    },
  ],
  ['a folder', (path) => mkdir(path)],
  [
    'a link to another file',
    async (path, d) => {
      await writeFile(join(d.root, 'other'), 'other')
      await symlink(join(d.root, 'other'), path)
    },
  ],
  [
    'a link to the same content',
    async (path, d) => {
      await writeFile(join(d.root, 'other'), BROKEN)
      await symlink(join(d.root, 'other'), path)
    },
  ],
  ['a link to nothing', (path, d) => symlink(join(d.root, 'gone'), path)],
]

it.each(TAKEN)(
  'fix-broken-config 验收 14: %s under the copy’s name is left alone',
  async (_what, take) => {
    const d = await desk(BROKEN)
    const [first, second] = [1, 2].map((nth) =>
      keptConfigPath(d.identity, Buffer.from(BROKEN), nth),
    ) as [AbsolutePath, AbsolutePath]
    await take(first, d)
    const [stats, target] = [
      await lstat(first),
      await readFile(join(d.root, 'other'), 'utf8').catch(() => null),
    ]
    for (let round = 0; round < 2; round += 1) {
      // oxlint-disable-next-line no-await-in-loop -- the same broken file, put back
      await d.put(BROKEN)
      // oxlint-disable-next-line no-await-in-loop -- and saved over again
      await d.save()
    }
    expect((await d.kept()).map((name) => d.beside(name))).toEqual(
      expect.arrayContaining([first, second]),
    )
    expect(await d.kept()).toHaveLength(2)
    expect(second.endsWith('-2.json')).toBe(true)
    expect(await readFile(second, 'utf8')).toBe(BROKEN)
    const now = await lstat(first)
    expect([now.ino, now.size, now.mtimeMs, now.mode]).toEqual([
      stats.ino,
      stats.size,
      stats.mtimeMs,
      stats.mode,
    ])
    expect(await readFile(join(d.root, 'other'), 'utf8').catch(() => null)).toBe(target)
  },
)

it.each(['EIO', 'EPERM'])(
  'fix-broken-config 验收 14: a copy that cannot be read just now (%s) is not made again',
  async (code) => {
    const d = await desk(BROKEN)
    await d.save()
    const name = await onlyCopy(d, BROKEN)
    await d.put(BROKEN)
    const read = d.fs.readFile.bind(d.fs)
    d.fs.readFile = async (path, opts) => {
      if (path === d.beside(name)) throw system(code, path)
      return read(path, opts)
    }
    const message = `config.json was not saved: what it holds could not be kept (${code})`
    await expect(d.save()).rejects.toMatchObject({ name: 'ConfigNotKeptError', message })
    await onlyCopy(d, BROKEN)
    expect(String(await d.bytes('config.json'))).toBe(BROKEN)
  },
)

it('fix-broken-config 验收 14: a name that cannot be looked at is neither taken nor passed over', async () => {
  const d = await desk(BROKEN)
  const files = await readdir(d.identity.profileDir)
  const look = d.fs.identity.bind(d.fs)
  let looks = 0
  d.fs.identity = async (path) => {
    looks += 1
    // No more than three times, so that a search that goes on ends.
    if (looks > 3) return look(path)
    throw system('EIO', path)
  }
  await expect(d.save()).rejects.toMatchObject({
    name: 'ConfigNotKeptError',
    message: 'config.json was not saved: what it holds could not be kept (EIO)',
    cause: { code: 'EIO' },
  })
  expect(looks).toBe(1)
  expect(await readdir(d.identity.profileDir)).toEqual(files)
  expect(String(await d.bytes('config.json'))).toBe(BROKEN)
})

it('fix-broken-config 规则 1: a file too long for one string is one that cannot be read, as before', async () => {
  const d = await desk(BROKEN)
  const read = d.fs.readFile.bind(d.fs)
  d.fs.readFile = async (path, opts) => {
    const bytes = await read(path, opts)
    // What decoding more than about 512 MB does, without the 512 MB.
    vi.spyOn(Buffer.prototype, 'toString').mockImplementationOnce(() => {
      throw system('ERR_STRING_TOO_LONG', path)
    })
    return bytes
  }
  const log = vi.fn<(line: string) => void>()
  expect(await readConfig(d.fs, d.identity, log)).toEqual(DEFAULTS)
  expect(log).toHaveBeenCalledExactlyOnceWith(
    '[config] config.json could not be read (ERR_STRING_TOO_LONG); the defaults are used for this read',
  )
  await expect(d.save()).rejects.toMatchObject({ name: 'ConfigUnreadableError' })
  expect(await d.kept()).toEqual([])
  expect(d.before).toEqual([])
})

it('fix-broken-config 规则 1: what is kept is what was read, in one read of the file', async () => {
  const d = await desk(BROKEN)
  const read = vi.spyOn(d.fs, 'readFile')
  await d.save()
  expect(read.mock.calls.filter(([path]) => path === d.file)).toHaveLength(1)
  await onlyCopy(d, BROKEN)
})

it('fix-broken-config 规则 4: a copy is named by the start of its SHA-256, and numbered from the second', () => {
  const at = { userId: 'u', tenantId: 't', profileDir: '/p' }
  const names = [undefined, 1, 2].map((nth) => keptConfigPath(at, Buffer.from('abc'), nth))
  expect(names).toEqual([
    '/p/config.kept-ba7816bf8f01cfea.json',
    '/p/config.kept-ba7816bf8f01cfea.json',
    '/p/config.kept-ba7816bf8f01cfea-2.json',
  ])
})
