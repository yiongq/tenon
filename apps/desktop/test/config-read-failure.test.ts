/**
 * A read of `config.json` that fails while the file itself is whole (out of file handles, a volume
 * that hiccups) must never cost what the file holds. Every save reads the file again inside the
 * profile's lock and writes it back whole, and most callers read it once more themselves to build the
 * list they save, so a failure read as "no settings" would be persisted over every connector, custom
 * vendor, folder grant and sandbox rule. Each save below meets a failure at each of its reads in turn.
 *
 * A file that cannot be PARSED is another matter, decided in custom-vendors §存储 (「已知局限（接受）」):
 * the last case here holds it to that.
 */
import { configSchema, providerConfigure, workspaceUsePrefill } from '@tenon-app/contracts'
import type { Config } from '@tenon-app/contracts'
import { expect, it, vi } from 'vitest'
import { saveCustomVendorKey } from '../src/main/custom-vendors/store.js'
import { configPath, readConfig, writeConfig } from '../src/main/host/profile.js'
import {
  allowAlways,
  RELAY,
  SAVES,
  SEED,
  SESSION,
  VENDOR,
  ids,
  rig,
  said,
  type Rig,
} from './config-support.js'

const prefill = (r: Rig): Promise<unknown> => r.call(workspaceUsePrefill, { sessionId: SESSION })

interface Round {
  readonly outcome: string
  readonly saved: Config
  /** What the same save says next, with the file readable again. */
  readonly again: string
}

/** `save` on a fresh profile once per read of `config.json` it makes, that read failing. */
async function eachReadFailing(
  save: (r: Rig) => Promise<unknown>,
  seed: Config = SEED,
): Promise<Round[]> {
  const rounds: Round[] = []
  for (let nth = 1; ; nth += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    const r = await rig(seed)
    r.failRead(nth)
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    const outcome = await save(r).then(said, String)
    if (!r.failed()) return rounds
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    const saved = await r.saved()
    r.failRead(0)
    // oxlint-disable-next-line no-await-in-loop -- one read fails per round
    rounds.push({ outcome, saved, again: await save(r).then(said, String) })
  }
}

/** The save failed and said why: not that it is done, nor that what the user chose is not there. */
const SAID_WHY =
  /^(Error: |ConfigUnreadableError: )?(config\.json could not be read \(EMFILE\)|write-failed)$/

it.each(SAVES)(
  '复现: $name loses no saved setting when a read of config.json fails, and says it did not save',
  async ({ run, after }) => {
    // Unharmed first: what the save leaves, and that it is a save at all.
    const whole = await rig()
    expect(said(await run(whole))).toBe('answered ok')
    const done = await whole.saved()
    expect(done).toEqual({ ...SEED, ...after(done) })
    expect(done).not.toEqual(SEED)

    const rounds = await eachReadFailing(run)
    expect(rounds.length).toBeGreaterThan(0)
    for (const round of rounds) {
      expect(round.saved).toEqual(SEED)
      expect(round.outcome).toMatch(SAID_WHY)
      expect(round.again).toBe('answered ok')
    }
  },
)

it('复现: 「以后都允许」 keeps the folders already allowed when a read of config.json fails', async () => {
  const whole = await rig()
  expect(said(await allowAlways(whole))).toBe('answered ok')
  const prefilled = { ...SEED, lastWorkspaceFolders: ['/work/c'] }
  expect(await whole.saved()).toEqual({
    ...prefilled,
    folderAccess: ['/work/a', '/work/b', '/work/c'],
  })

  // Two saves in one answer, the prefill and then the grant: the second failing leaves the first.
  const rounds = await eachReadFailing(allowAlways)
  expect(rounds.map((round) => round.saved)).toEqual([SEED, prefilled, prefilled])
  for (const round of rounds) {
    expect(round.outcome).toMatch(SAID_WHY)
    expect(round.again).toBe('answered ok')
  }
})

it('复现: using the last folders keeps their list when a read of config.json fails', async () => {
  const whole = await rig()
  expect(said(await prefill(whole))).toBe('answered ok')
  expect(await whole.saved()).toEqual({ ...SEED, lastWorkspaceFolders: ['/work/c', '/work/a'] })

  const rounds = await eachReadFailing(prefill)
  expect(rounds.map((round) => round.saved)).toEqual([SEED, SEED, SEED])
  // The second read is of the folders allowed for good: with none known, the answer asks again.
  expect(rounds.map((round) => round.outcome)).toEqual([
    expect.stringMatching(SAID_WHY),
    'answered ok',
    expect.stringMatching(SAID_WHY),
  ])
})

/** What `provider.configure` saves, and what is left when only the default model could not be. */
const PROVIDER_SAVES = [
  {
    what: 'the first key',
    seed: { ...SEED, provider: null, defaultModelByProfile: {} },
    save: { id: 'zhipu', values: { apiKey: 'sk-first-key' } },
    // A key is not in the file: without the default it says what it said.
    withoutDefault: (seed: Config) => seed,
  },
  {
    what: 'a moved address and its key',
    seed: SEED,
    save: { id: RELAY, values: { apiKey: 'sk-moved-key', baseURL: 'https://moved.example/v1' } },
    withoutDefault: (_seed: Config, done: Config) => done,
  },
  {
    what: 'a moved address',
    seed: SEED,
    save: { id: 'ollama', values: { baseURL: 'http://127.0.0.1:11500' } },
    withoutDefault: (_seed: Config, done: Config) => done,
  },
]

it.each(PROVIDER_SAVES)(
  '复现: provider.configure ($what) loses no saved setting when a read of config.json fails',
  async ({ seed, save, withoutDefault }) => {
    const whole = await rig(seed)
    expect(said(await whole.call(providerConfigure, save))).toBe('answered ok')
    const done = await whole.saved()
    expect(done).not.toEqual(seed)

    const rounds = await eachReadFailing((r) => r.call(providerConfigure, save), seed)
    // Its own read and the write's refuse the save. The last read is for the default model a first
    // key sets, after the save is done: its failure is only logged.
    expect(rounds.map((round) => round.saved)).toEqual([seed, seed, withoutDefault(seed, done)])
    expect(rounds.map((round) => round.outcome)).toEqual([
      expect.stringMatching(SAID_WHY),
      expect.stringMatching(SAID_WHY),
      'answered ok',
    ])
    expect(rounds.map((round) => round.again)).toEqual(rounds.map(() => 'answered ok'))
  },
)

it('复现: a custom vendor’s key is not refused as unknown when a read of config.json fails', async () => {
  const r = await rig()
  r.failRead(1)
  await expect(saveCustomVendorKey(r.vendors, VENDOR, 'sk-new-key')).rejects.toThrow(
    'config.json could not be read (EMFILE)',
  )
  r.failRead(0)
  expect(await saveCustomVendorKey(r.vendors, VENDOR, 'sk-new-key')).toEqual({ ok: true })
})

it('a read that nothing is saved from still falls back to the defaults, with one line that names no path', async () => {
  // Startup and the send path take these: a passing failure must not keep the app from opening.
  const r = await rig()
  const log = vi.fn<(line: string) => void>()
  r.failRead(1)
  expect(await readConfig(r.host.fs, r.host.identity, log)).toEqual(configSchema.parse({}))
  expect(log.mock.calls).toEqual([
    ['[config] config.json could not be read (EMFILE); the defaults are used for this read'],
  ])
  expect(ids((await readConfig(r.host.fs, r.host.identity, log)).mcpServers)).toEqual([
    'notes',
    'files',
  ])
  expect(log).toHaveBeenCalledOnce()
})

it('a file that does not parse is read as the defaults and saved over, as custom-vendors §存储 accepts', async () => {
  const r = await rig()
  await r.host.fs.writeFile(configPath(r.host.identity), '{"mcpServers": [,')
  expect(said(await r.mcp.setEnabled('notes', false))).toBe('not-found')
  await writeConfig(r.host.fs, r.host.identity, { locale: 'en' })
  expect(await r.saved()).toEqual(configSchema.parse({ locale: 'en' }))
})
