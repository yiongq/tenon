/**
 * A `config.json` that says something this build cannot read is kept beside it, byte for byte, before a
 * save writes over it (fix-broken-config). The real `DesktopFs` on temp folders where the file system
 * matters; every way the app saves a setting, on the memory host.
 */
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { configSchema } from '@tenon-app/contracts'
import type { Config } from '@tenon-app/contracts'
import { absolutePath } from '@tenon-app/kernel'
import type { AbsolutePath } from '@tenon-app/kernel'
import { expect, it } from 'vitest'
import { DesktopFs } from '../src/main/host/fs.js'
import { configPath, openProfile, readConfig, writeConfig } from '../src/main/host/profile.js'
import { OTHER_VENDOR, SEED, VENDOR, ids, vendor } from './config-support.js'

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
  await onlyCopy(d, BROKEN)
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
