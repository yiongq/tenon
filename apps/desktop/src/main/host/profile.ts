import { isUtf8 } from 'node:buffer'
import { createHash } from 'node:crypto'
import { basename } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { appLog } from '../log/app-log.js'
import type { AbsolutePath, HostFs, HostIdentity } from '@tenon-app/kernel'
import {
  CUSTOM_PROVIDER_ID_PATTERN,
  PROFILE_CONFIG_FILE,
  PROFILE_SUBDIRS,
  joinPath,
  profileDirFor,
} from '@tenon-app/kernel'
import type { Config, ConfigPatch, CustomVendorContract } from '@tenon-app/contracts'
import {
  configSchema,
  customVendorSchema,
  mcpServerSchema,
  sandboxDomainSchema,
} from '@tenon-app/contracts'

/**
 * Creates `<root>/profiles/<userId>/<tenantId>/` with its phase-0 sub-directories
 * and returns the identity the kernel will run under.
 */
export async function openProfile(
  fs: HostFs,
  root: AbsolutePath,
  userId: string,
  tenantId: string,
): Promise<HostIdentity> {
  const profileDir = profileDirFor(root, userId, tenantId)
  await fs.mkdirp(profileDir)
  await Promise.all(PROFILE_SUBDIRS.map((sub) => fs.mkdirp(joinPath(profileDir, sub))))
  return { userId, tenantId, profileDir }
}

export function configPath(identity: HostIdentity): AbsolutePath {
  return joinPath(identity.profileDir as AbsolutePath, PROFILE_CONFIG_FILE)
}

/**
 * Where a file about to be saved over is kept (fix-broken-config §接口): named by the first 16 hex
 * digits of its SHA-256, so that the same content is one copy however often it is kept. `nth` counts
 * from 1, which adds nothing to the name; 2 adds `-2`.
 */
export function keptConfigPath(identity: HostIdentity, bytes: Uint8Array, nth = 1): AbsolutePath {
  const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
  const name = `config.kept-${digest}${nth === 1 ? '' : `-${nth}`}.json`
  return joinPath(identity.profileDir as AbsolutePath, name)
}

const codeOf = (cause: unknown): string | undefined => (cause as NodeJS.ErrnoException | null)?.code

/** `config.json` is there and could not be read. Names the reason, never the path: a route may pass it on. */
export class ConfigUnreadableError extends Error {
  constructor(cause: unknown) {
    super(`config.json could not be read (${codeOf(cause) ?? 'unknown'})`, { cause })
    this.name = 'ConfigUnreadableError'
  }
}

/** What `config.json` holds could not be kept, so nothing was saved. Like the above, names no path. */
export class ConfigNotKeptError extends Error {
  constructor(cause: unknown) {
    const code = codeOf(cause) ?? 'unknown'
    super(`config.json was not saved: what it holds could not be kept (${code})`, { cause })
    this.name = 'ConfigNotKeptError'
  }
}

/**
 * A read that nothing is saved from (startup, the send path, what a page shows): a missing or
 * unreadable config falls back to defaults; a corrupt file is not fatal. Under the profile's lock,
 * where what is read decides what is written, it is `readConfigHeld`.
 *
 * M6 §存储: `customVendors` is read entry by entry (`readCustomVendors`), and `providerConfig`'s
 * entries under an instance id are dropped (`withoutInstanceSettings`).
 */
export async function readConfig(
  fs: HostFs,
  identity: HostIdentity,
  log: (line: string) => void = appLog.line('config', 'warn'),
): Promise<Config> {
  try {
    return await readConfigHeld(fs, identity, log)
  } catch (error) {
    if (!(error instanceof ConfigUnreadableError)) throw error
    log(`[config] ${error.message}; the defaults are used for this read`)
    return configSchema.parse({})
  }
}

/**
 * A read whose caller holds the profile's lock (`withConfigLock`) and saves, or refuses to save, by
 * what it says. Throws `ConfigUnreadableError` when the file is there and cannot be read: taken as
 * defaults, a passing failure would be written back over every setting the file still holds. A
 * missing file, and one that does not parse, are defaults here too; `writeConfigHeld` keeps the latter
 * before it writes. A `stat` that fails, the profile folder itself out of reach, is thrown as it is by
 * both reads.
 */
export async function readConfigHeld(
  fs: HostFs,
  identity: HostIdentity,
  log?: (line: string) => void,
): Promise<Config> {
  return (await readHeld(fs, identity, log)).config
}

/** What one read of the file under the lock says, and whether a save would lose something it holds. */
interface HeldConfig {
  readonly config: Config
  /** The file's bytes, when not everything in them came through the read; null otherwise. */
  readonly unread: Uint8Array | null
}

async function readHeld(
  fs: HostFs,
  identity: HostIdentity,
  log: (line: string) => void = appLog.line('config', 'warn'),
): Promise<HeldConfig> {
  const path = configPath(identity)
  if ((await fs.stat(path)) === null) return { config: configSchema.parse({}), unread: null }
  let bytes: Buffer
  let text: string
  try {
    bytes = Buffer.from((await fs.readFile(path)) as Uint8Array)
    // A byte order mark stays in the text, which then does not parse, and a byte that is no UTF-8 is
    // read as U+FFFD: what the desktop's own `readFile` makes of them. A file too long for one string
    // fails here, as it would there.
    text = bytes.toString('utf8')
  } catch (error) {
    throw new ConfigUnreadableError(error)
  }
  const raw = jsonOf(text)
  const config = configFrom(raw, log)
  // Nothing but whitespace, the mark included, is nothing to lose.
  const whole = text.trim() === '' || (isUtf8(bytes) && cameThrough(raw, config))
  return { config, unread: whole ? null : bytes }
}

/** Undefined, which no JSON says, for a text that does not parse. */
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * Whether everything `raw` says is in `read` as it was said. What `read` has besides, the defaults, is
 * no loss. One comparison of the two ends, not a note at each place that drops something: a field
 * added later, and one a newer build wrote, are covered as they are.
 */
function cameThrough(raw: unknown, read: unknown): boolean {
  if (Array.isArray(raw)) {
    return (
      Array.isArray(read) &&
      raw.length === read.length &&
      raw.every((value, index) => cameThrough(value, read[index]))
    )
  }
  if (typeof raw !== 'object' || raw === null) return raw === read
  if (typeof read !== 'object' || read === null || Array.isArray(read)) return false
  const has = read as Record<string, unknown>
  return Object.entries(raw).every(
    ([name, value]) => Object.hasOwn(has, name) && cameThrough(value, has[name]),
  )
}

function configFrom(raw: unknown, log: (line: string) => void): Config {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return configSchema.parse({})
  const { customVendors, mcpServers, sandbox, ...rest } = raw as Record<string, unknown>
  const parsed = configSchema.safeParse(rest)
  const config = parsed.success ? parsed.data : fieldwise(rest)
  return {
    ...config,
    sandbox: readSandbox(sandbox, log),
    providerConfig: withoutInstanceSettings(config.providerConfig),
    customVendors: readCustomVendors(customVendors, log),
    mcpServers: readMcpServers(mcpServers, log),
  }
}

/** A malformed allowlist row costs itself, preserving the chosen profile and preset (04 §配置). */
function readSandbox(value: unknown, log: (line: string) => void): Config['sandbox'] {
  const defaults = configSchema.parse({}).sandbox
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return defaults
  const source = value as Record<string, unknown>
  const domains: string[] = []
  if (Array.isArray(source['allowedDomains'])) {
    const seen = new Set<string>()
    source['allowedDomains'].forEach((entry: unknown, index: number) => {
      const parsed = sandboxDomainSchema.safeParse(entry)
      if (!parsed.success) {
        log(`[config] sandbox.allowedDomains[${index}] dropped: invalid-domain`)
      } else if (!seen.has(parsed.data)) {
        seen.add(parsed.data)
        domains.push(parsed.data)
      }
    })
  }
  if (domains.length > 256) log('[config] sandbox.allowedDomains truncated to 256 entries')
  return {
    profile: source['profile'] === 'read-only' ? 'read-only' : defaults.profile,
    allowedDomains: domains.slice(0, 256),
    packageManagers:
      typeof source['packageManagers'] === 'boolean'
        ? source['packageManagers']
        : defaults.packageManagers,
  }
}

function readMcpServers(value: unknown, log: (line: string) => void): Config['mcpServers'] {
  if (!Array.isArray(value)) return []
  const kept: Config['mcpServers'] = []
  const seen = new Set<string>()
  value.forEach((entry, index) => {
    const parsed = mcpServerSchema.safeParse(entry)
    if (!parsed.success || seen.has(parsed.data.id)) {
      log(
        `[config] mcpServers[${index}] dropped: ${parsed.success ? 'duplicate-id' : 'invalid-schema'}`,
      )
      return
    }
    seen.add(parsed.data.id)
    kept.push(parsed.data)
  })
  return kept
}

/**
 * `providerConfig` with no entry under an instance id. An instance's address is its description's
 * alone (M6 §注册表视图; 推出的读法 3; M6 不变量 3), so the key binding, `provider.list`'s endpoint,
 * `endpointOrigin` and the data-flow check all fall back to the declared default. Applied on read and
 * on write alike — whichever route writes, such an entry reaches neither the file nor a watcher.
 */
function withoutInstanceSettings(
  providerConfig: Config['providerConfig'],
): Config['providerConfig'] {
  return Object.fromEntries(
    Object.entries(providerConfig).filter(([id]) => !CUSTOM_PROVIDER_ID_PATTERN.test(id)),
  )
}

/**
 * `config.json`'s `customVendors`, one entry at a time (M6 §存储; 推出的读法 13). Whole-field
 * fallback would let one bad entry cost every instance, and the next write persist that. So: a row
 * whose id has surrounding whitespace is dropped (Revisions 2026-10-02: a hand edit costs that row,
 * not the instance and its key binding), a repeated model id keeps its first row, an entry the schema
 * refuses is dropped, a repeated instance id keeps its first entry. The log names the entry's index
 * and what failed — schema paths and issue codes only, never a value, so never an address.
 *
 * An address that fails §地址校验 is NOT dropped here: the registry view keeps such an instance and
 * reads it as not configured (`custom-vendors/registry.ts`).
 */
function readCustomVendors(value: unknown, log: (line: string) => void): CustomVendorContract[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    log('[config] customVendors is not a list; read as none')
    return []
  }
  const kept: CustomVendorContract[] = []
  const ids = new Set<string>()
  value.forEach((entry: unknown, index) => {
    const parsed = customVendorSchema.safeParse(readableRows(entry, index, log))
    if (!parsed.success) {
      const reasons = parsed.error.issues.map(
        (issue) => `${issue.path.map(String).join('.') || '(entry)'}: ${issue.code}`,
      )
      log(`[config] customVendors[${index}] dropped (${reasons.join('; ')})`)
      return
    }
    if (ids.has(parsed.data.id)) {
      log(`[config] customVendors[${index}] dropped (its id repeats an earlier entry)`)
      return
    }
    ids.add(parsed.data.id)
    kept.push(parsed.data)
  })
  return kept
}

/**
 * An entry with each model id's first row only, and no row whose id has surrounding whitespace (the
 * schema refuses one, which would drop the whole entry); anything else is left for the schema.
 */
function readableRows(entry: unknown, index: number, log: (line: string) => void): unknown {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return entry
  const models = (entry as Record<string, unknown>)['models']
  if (!Array.isArray(models)) return entry
  const seen = new Set<string>()
  let padded = 0
  const rows = models.filter((row: unknown) => {
    const id =
      typeof row === 'object' && row !== null ? (row as Record<string, unknown>)['id'] : undefined
    if (typeof id !== 'string') return true
    if (id !== id.trim()) {
      padded += 1
      return false
    }
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  if (padded > 0) {
    log(
      `[config] customVendors[${index}]: ${padded} row(s) dropped (id has surrounding whitespace)`,
    )
  }
  return { ...entry, models: rows }
}

/**
 * One bad field costs that field, not the file.
 *
 * Whole-object rejection was survivable while every setting was a scalar, but `provider` is
 * all-or-nothing (`{ id, modelId }`), so a half-written or hand-edited entry would drop the
 * language and the sidebar state too — and the next save would persist those defaults over what
 * the user had chosen. Each declared key is validated on its own and the failures fall back to
 * their declared defaults; an unknown key is dropped, as the schema always did.
 */
function fieldwise(raw: unknown): Config {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return configSchema.parse({})
  const source = raw as Record<string, unknown>
  const kept: Record<string, unknown> = {}
  for (const [name, field] of Object.entries(configSchema.shape)) {
    const value = source[name]
    if (value !== undefined && field.safeParse(value).success) kept[name] = value
  }
  return configSchema.parse(kept)
}

/**
 * One lock per profile (spec 02 01 修补 6「key 绑定主机」): `provider.configure` and every
 * `writeConfig` run through it one at a time, so a key and the base URL it is bound to are always
 * saved as a pair, and two saves never interleave a read and a write.
 */
const configLocks = new Map<string, Promise<unknown>>()
/** Per profile, like the lock: the writes counted so far, and who hears of the next one. */
const generations = new Map<string, number>()
/** Per profile, then per provider: the writes so far that changed that provider's settings. */
const settingsGenerations = new Map<string, Map<string, number>>()
const watchers = new Map<string, Set<(config: Config) => void>>()

export function withConfigLock<T>(identity: HostIdentity, work: () => Promise<T>): Promise<T> {
  const key = identity.profileDir
  const before = configLocks.get(key) ?? Promise.resolve()
  const run = before.then(work, work)
  const settled = run.then(
    () => undefined,
    () => undefined,
  )
  configLocks.set(key, settled)
  void settled.then(() => {
    if (configLocks.get(key) === settled) configLocks.delete(key)
  })
  return run
}

/** Writes a patch under the profile's lock. */
export function writeConfig(
  fs: HostFs,
  identity: HostIdentity,
  patch: ConfigPatch,
): Promise<Config> {
  return withConfigLock(identity, () => writeConfigHeld(fs, identity, patch))
}

/**
 * Writes a patch; the caller already holds the profile's lock (`withConfigLock`). Throws, with the file
 * untouched, when what is there cannot be read, or holds something that did not come through the read
 * and cannot be kept beside it first (fix-broken-config).
 */
export async function writeConfigHeld(
  fs: HostFs,
  identity: HostIdentity,
  patch: ConfigPatch,
): Promise<Config> {
  // An explicit `undefined` in the patch means "leave it alone", not "reset to default".
  const changes = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined))
  const { config: previous, unread } = await readHeld(fs, identity)
  const merged = configSchema.parse({ ...previous, ...changes })
  // M6 不变量 3: what the file, the counts below and the watchers see, never only what a read sees.
  const next = { ...merged, providerConfig: withoutInstanceSettings(merged.providerConfig) }
  if (unread !== null) await keepConfig(fs, identity, unread)
  // Its owner's alone, whatever mode it had: the values a connector is given are in it as typed.
  await replaceConfigFile(fs, configPath(identity), `${JSON.stringify(next, null, 2)}\n`, 0o600)
  // Counted once the file holds it, and never before: a reader that saw the old generation before
  // its read and the same one after cannot have read a key a later save stored (`configGeneration`).
  const key = identity.profileDir
  generations.set(key, configGeneration(identity) + 1)
  const moved = settingsGenerations.get(key) ?? new Map<string, number>()
  settingsGenerations.set(key, moved)
  for (const id of new Set([
    ...Object.keys(previous.providerConfig),
    ...Object.keys(next.providerConfig),
  ])) {
    if (!sameSettings(previous.providerConfig[id], next.providerConfig[id])) {
      moved.set(id, (moved.get(id) ?? 0) + 1)
    }
  }
  // M6 §写入规则: a write that changed an instance's entry — created, renamed, its rows or their
  // snapshots changed, deleted — counts as a change of that instance's settings.
  const vendorsBefore = new Map(previous.customVendors.map((entry) => [entry.id, entry]))
  const vendorsAfter = new Map(next.customVendors.map((entry) => [entry.id, entry]))
  for (const id of new Set([...vendorsBefore.keys(), ...vendorsAfter.keys()])) {
    if (!isDeepStrictEqual(vendorsBefore.get(id), vendorsAfter.get(id))) {
      moved.set(id, (moved.get(id) ?? 0) + 1)
    }
  }
  announceConfig(identity, next)
  return next
}

/**
 * Tells every copy main keeps of the settings what `config.json` says, as a write does, with nothing
 * written. The caller read it under the profile's lock and still holds it.
 */
export function announceConfig(identity: HostIdentity, config: Config): void {
  for (const watcher of watchers.get(identity.profileDir) ?? []) watcher(config)
}

/**
 * Keeps `bytes`, the file about to be saved over, beside it. A name that something else has — a copy
 * the user has since changed, a folder, a link wherever it goes — is left alone for the next one.
 */
async function keepConfig(fs: HostFs, identity: HostIdentity, bytes: Uint8Array): Promise<void> {
  let kept: AbsolutePath
  try {
    kept = await keptAt(fs, identity, bytes)
  } catch (error) {
    throw new ConfigNotKeptError(error)
  }
  // A source of its own: the entries a read drops are logged under `config`, and a source has only so
  // many lines a minute.
  appLog.line(
    'config-kept',
    'warn',
  )(
    `[config] config.json holds something that could not be read; kept as ${basename(kept)} before saving over it`,
  )
}

async function keptAt(
  fs: HostFs,
  identity: HostIdentity,
  bytes: Uint8Array,
): Promise<AbsolutePath> {
  for (let nth = 1; ; nth += 1) {
    const path = keptConfigPath(identity, bytes, nth)
    // oxlint-disable-next-line no-await-in-loop -- the next name only when this one is taken
    const there = await fs.identity(path)
    if (there === null) {
      // oxlint-disable-next-line no-await-in-loop -- the last step of the loop
      await replaceConfigFile(fs, path, bytes, 0o600)
      return path
    }
    // oxlint-disable-next-line no-await-in-loop -- as above
    if (there.kind === 'file' && (await says(fs, path, bytes))) return path
  }
}

/** Whether the file at `path` is `bytes`. One this account may not read is not: it is someone's own. */
async function says(fs: HostFs, path: AbsolutePath, bytes: Uint8Array): Promise<boolean> {
  try {
    return Buffer.compare((await fs.readFile(path)) as Uint8Array, bytes) === 0
  } catch (error) {
    if (codeOf(error) === 'EACCES') return false
    throw error
  }
}

/** A host fs that can replace a file whole, the way `DesktopFs.replaceFile` does. */
interface ReplacingFs extends HostFs {
  replaceFile(
    path: AbsolutePath,
    data: Uint8Array | string,
    opts?: { readonly mode?: number },
  ): Promise<void>
}

/**
 * `config.json`'s every write (M6 §写入规则), and its kept copy's: a temporary file in the same
 * directory, renamed over it, so a read outside the lock sees the old file or the new one, and a
 * write that fails partway leaves the old one and its instances. The desktop host does that
 * (`DesktopFs.replaceFile`); a host without it — the memory host, which swaps a file's whole
 * content in one step anyway — writes as it always has. `HostFs.writeFile` itself is left alone:
 * the agent's Write tool uses it too.
 */
function replaceConfigFile(
  fs: HostFs,
  path: AbsolutePath,
  data: Uint8Array | string,
  mode: number,
): Promise<void> {
  const replacing = fs as Partial<ReplacingFs>
  return typeof replacing.replaceFile === 'function'
    ? replacing.replaceFile(path, data, { mode })
    : fs.writeFile(path, data)
}

/**
 * One more change of a provider's settings, with no write of `config.json` (M6 §写入规则; 推出的读法
 * 12): an instance's key save counts once its keychain write is done — or has failed — whether or not
 * its entry changed, so a probe or a read that began between the two writes cannot keep what it read.
 * The caller holds the profile's lock.
 */
export function countProviderSettingsWrite(identity: HostIdentity, providerId: string): void {
  const key = identity.profileDir
  const moved = settingsGenerations.get(key) ?? new Map<string, number>()
  settingsGenerations.set(key, moved)
  moved.set(providerId, (moved.get(providerId) ?? 0) + 1)
}

/**
 * How many writes this process has made to the profile's `config.json`. A reader of `config.json`
 * and then the keychain that sees the same generation before and after read both as ONE save left
 * them: `provider.configure` stores a moved host's keys only after its config write is counted
 * (01 修补 6「key 绑定主机」: 「由上面的保存规则与锁保证 key 与地址始终配对」 — on the read side too).
 */
export function configGeneration(identity: HostIdentity): number {
  return generations.get(identity.profileDir) ?? 0
}

/**
 * How many writes this process has made that changed one provider's settings in `config.json` — the
 * part of `configGeneration` a read of that provider's keys can be unpaired by. A write of the locale,
 * the sidebar, the folder list, a default model or another provider's settings leaves it, and so does
 * a save that stores this provider's settings as they were: none of them moves the host its keys are
 * bound to (01 修补 6「key 绑定主机」; rrE-2). A count, not a comparison of values, so a save that moves
 * the host away and a second that moves it back still read as two.
 */
export function providerSettingsGeneration(identity: HostIdentity, providerId: string): number {
  return settingsGenerations.get(identity.profileDir)?.get(providerId) ?? 0
}

function sameSettings(
  a: Readonly<Record<string, string>> | undefined,
  b: Readonly<Record<string, string>> | undefined,
): boolean {
  const left = Object.entries(a ?? {})
  const right = b ?? {}
  return left.length === Object.keys(right).length && left.every(([name, v]) => right[name] === v)
}

/** Hears every write and `announceConfig`, with what the file now holds; the returned function stops it. */
export function watchConfig(identity: HostIdentity, watcher: (config: Config) => void): () => void {
  const key = identity.profileDir
  const set = watchers.get(key) ?? new Set<(config: Config) => void>()
  watchers.set(key, set)
  set.add(watcher)
  return () => {
    set.delete(watcher)
  }
}
