/**
 * What Read, Glob and Grep share (spec 02 §内置工具与参数「Read」「Glob、Grep」): reading a text file,
 * walking a folder, and matching a glob — all in process, through `HostFs` only.
 *
 * The walk goes by path in code units and follows no link that leads outside the workspace (暂定;
 * the engine and the regex dialect are weighed by the evals in plan step 22, and those two floors stay).
 * It passes over `node_modules` and `.git` unless it starts inside one (fix-search-walk).
 * It skips every file and subtree its scope places `protected` — the rest of the profile directory,
 * other sessions' spill directories, the shell files — without asking or failing; the session's own
 * spill directory is walked (§内置工具的默认档位「Glob、Grep 的遍历」; D11, E4).
 * Every walk checks the stop signal between two `HostFs` calls: once it is set nothing more is read,
 * and the call records `aborted`.
 */
import type { AbsolutePath, FileIdentity, HostFs } from '../../host/adapter.js'
import { isWithin, joinPath } from '../../host/path.js'
import { placeOf, resolvePath, sensitiveName } from '../../permission/workspace.js'
import type { PathScope } from '../../permission/workspace.js'
import { fill } from '../../prompts/index.js'
import type { ToolExecution } from '../executor.js'

/** A file larger than this is not opened (a guard against reading a disk image into memory). */
export const FILE_READ_MAX_BYTES = 64 * 1024 * 1024

/** A file whose first this-many bytes hold a NUL is not text. */
export const BINARY_SNIFF_BYTES = 8192

/** The execution-time failures the file tools share (§参数校验与失败「执行期失败」). */
export const FILE_TEXTS = {
  notFound: 'Nothing exists at {path}.',
  isDirectory: '{path} is a folder, not a file.',
  notDirectory: '{path} is a file, not a folder.',
  notText: '{path} is not a text file.',
  tooLarge: '{path} is {bytes} bytes, larger than the {max} bytes a file tool opens.',
  hostError: 'Reading {path} failed: {message}',
  resolvesElsewhere:
    '{path} now resolves elsewhere, through a link that leads to another path or to none, so nothing was written.',
} as const

/**
 * Whether the real path a write was judged at still names itself, asked just before Write or Edit
 * touches it (spec 02 §「在不在工作区里」第 5 步「文件工具也只对 real 执行」): resolved again, it comes
 * back unchanged — the entry is there and no link leads from it, or it is missing under the same real
 * parents. A link at the path or above it made or swapped since the judgement, a dangling link (a
 * write through it creates the file wherever it points), a loop or a path that no longer resolves:
 * false, and the call writes nothing. A swap between this check and the write stays the known race
 * (第 6 步).
 */
export async function stillNamesItself(fs: HostFs, path: AbsolutePath): Promise<boolean> {
  const now = await resolvePath(fs, path)
  return now.resolved && now.path === path
}

/** What a call answers when the host's filesystem throws: a stop, or an is_error with its message. */
export function whenThrown(error: unknown, path: AbsolutePath): ToolExecution {
  if (error instanceof WalkAborted) return ABORTED
  const message = error instanceof Error ? error.message : String(error)
  return failed(fill(FILE_TEXTS.hostError, { path, message }))
}

/** A call that ran and failed (§参数校验与失败「执行期失败」): is_error, `completed`. */
export function failed(text: string): ToolExecution {
  return { content: [{ type: 'text', text }], isError: true, state: 'completed' }
}

/** A call that ran and succeeded. */
export function succeeded(text: string): ToolExecution {
  return { content: [{ type: 'text', text }], isError: false, state: 'completed' }
}

/** Stopped between two reads: the batch writes the stopped note (§点停止时各状态怎么收). */
export const ABORTED: ToolExecution = { content: [], isError: true, state: 'aborted' }

/** Thrown out of a walk once the stop signal is set; the executor answers `ABORTED`. */
export class WalkAborted extends Error {
  constructor() {
    super('the call was stopped')
    this.name = 'WalkAborted'
  }
}

export function checkSignal(signal: AbortSignal): void {
  if (signal.aborted) throw new WalkAborted()
}

/** A text file's content, or the failure a model gets back. */
export async function readText(
  fs: HostFs,
  path: AbsolutePath,
  signal: AbortSignal,
  guarded = false,
): Promise<{ text: string; stamp?: FileIdentity } | { failure: ToolExecution }> {
  const stat = await fs.stat(path)
  checkSignal(signal)
  if (stat === null) return { failure: failed(fill(FILE_TEXTS.notFound, { path })) }
  if (stat.isDir) return { failure: failed(fill(FILE_TEXTS.isDirectory, { path })) }
  if (stat.size > FILE_READ_MAX_BYTES) {
    return {
      failure: failed(
        fill(FILE_TEXTS.tooLarge, {
          path,
          bytes: String(stat.size),
          max: String(FILE_READ_MAX_BYTES),
        }),
      ),
    }
  }
  const read = guarded
    ? await fs.guarded.read(path)
    : { data: await fs.readFile(path), stamp: null }
  const text = decodeText(read.data)
  checkSignal(signal)
  if (text === null) return { failure: failed(fill(FILE_TEXTS.notText, { path })) }
  return { text, ...(read.stamp === null ? {} : { stamp: read.stamp }) }
}

/** UTF-8, bad bytes as U+FFFD; null when the start of the file holds a NUL (not text). */
export function decodeText(data: Uint8Array | string): string | null {
  if (typeof data === 'string')
    return data.slice(0, BINARY_SNIFF_BYTES).includes('\0') ? null : data
  if (data.subarray(0, BINARY_SNIFF_BYTES).includes(0)) return null
  return new TextDecoder('utf-8').decode(data)
}

/**
 * The lines of a text: split on `\n`, a final `\n` ending the last line rather than opening an empty
 * one. `\r` stays where it is, so a line reads back as the file has it.
 */
export function linesOf(text: string): string[] {
  if (text.length === 0) return []
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines
}

/** One file a walk found: its path as walked, and its path relative to the walk's root with `/`. */
export interface WalkedFile {
  readonly path: AbsolutePath
  readonly relative: string
}

/**
 * Names a search does not go into, unless it starts inside one (fix-search-walk 规则 1–3). The packages
 * a project depends on and git's own files are many times the project, and rarely what is looked for.
 */
export const UNWALKED: readonly string[] = ['node_modules', '.git']

/**
 * How long one search may take, the walk and the reads included: past it Glob and Grep stop with
 * what they found. 暂定，没校准.
 */
export const SEARCH_TIME_BUDGET_MS = 30_000

/** What both searches say beside their results (§提示层): before those found in time, or for none. */
export const SEARCH_TEXTS = {
  foundBefore: 'Found before it stopped:',
  passedOver: 'Not searched: {names}. To search there, set path to such a folder.',
} as const

/** Said of `UNWALKED` in both tools' descriptions. */
export const UNWALKED_NOTE =
  'Anything named node_modules or .git is not searched unless path is such a folder or inside one.'

/** Thrown once a search passes its time; the executor answers with it. */
export class TimeUp extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TimeUp'
  }
}

/** A search past its time: the reason, then what it had found. */
export function cutShort(reason: string, found: readonly string[]): string {
  if (found.length === 0) return reason
  return `${reason}\n\n${SEARCH_TEXTS.foundBefore}\n${found.join('\n')}`
}

/** `none`, and the names passed over when there are any, so that not searched is not read as not there. */
export function nothingFound(none: string, passedOver: ReadonlySet<string>): string {
  const names = UNWALKED.filter((name) => passedOver.has(name))
  if (names.length === 0) return none
  return `${none}\n\n${fill(SEARCH_TEXTS.passedOver, { names: names.join(', ') })}`
}

/** A `HostFs` call, then the stop signal, before anything is made of its answer or its failure. */
export async function stoppable<T>(call: Promise<T>, signal: AbortSignal): Promise<T> {
  try {
    return await call
  } finally {
    checkSignal(signal)
  }
}

export interface WalkOptions {
  readonly signal: AbortSignal
  /** Runs before each entry is looked at, and may throw to end the walk. */
  readonly tick?: () => void
  /** Collects the names passed over, each once. */
  readonly passedOver?: Set<string>
}

/** A folder the walk has looked at and not gone into yet. */
interface Waiting {
  readonly path: AbsolutePath
  readonly real: AbsolutePath
  readonly relative: string
  /** Its name with the `/` every path in it goes on with: where it stands among its siblings. */
  readonly key: string
}

/**
 * Every file under `root`, one at a time, in the order of their whole paths in code units. A link is
 * followed only when its real path is inside one of the scope's roots; a dangling link, a link leading
 * outside and a link back to a folder above it (a loop) are skipped. An entry whose real path the scope
 * places `protected` is skipped, a folder with everything under it — unless the session's own spill
 * directory lies inside it, when only the way down to that directory survives. A folder below the
 * root that cannot be listed is skipped; the root itself throws.
 *
 * An entry named in `UNWALKED` is passed over by its name alone, with no call made on it, and so is a
 * link whose real path goes through such a name — neither when the root itself is inside one: a
 * package's own files lie in nested folders of that name.
 *
 * A file is given as soon as it is seen, so a search stopped halfway has what came before. For the
 * order to be the whole paths', a folder waits until the names after it are past `name/`: `a-b.ts`
 * comes before `a/b.ts`.
 */
export async function* walkFiles(
  fs: HostFs,
  root: AbsolutePath,
  scope: PathScope,
  options: WalkOptions,
): AsyncGenerator<WalkedFile, void> {
  const { signal, tick, passedOver } = options
  const { roots } = scope
  const approvedRoot = (await stoppable(fs.realpath(root), signal)) ?? root
  const everywhere = unwalkedIn(approvedRoot) !== undefined
  const credentialRoot = sensitiveName(root, approvedRoot, scope, false) === 'credential'

  /** The entry `name` of `dir`: a folder, a file, or null when it is skipped. */
  const look = async (
    dir: AbsolutePath,
    real: AbsolutePath,
    prefix: string,
    name: string,
  ): Promise<(Waiting & { readonly isDir: boolean }) | null> => {
    const path = joinPath(dir, name)
    let resolved: AbsolutePath | null
    try {
      resolved = await stoppable(fs.realpath(path), signal)
    } catch (error) {
      if (error instanceof WalkAborted) throw error
      return null // a dangling link or a loop
    }
    if (resolved === null) return null
    const approved = credentialRoot && isWithin(resolved, approvedRoot)
    if (sensitiveName(path, resolved, scope, false) === 'credential' && !approved) return null
    if (resolved !== joinPath(real, name)) {
      const target = resolved
      if (!roots.some((folder) => isWithin(target, folder)) && !approved) return null
      const unwalked = everywhere ? undefined : unwalkedIn(resolved)
      if (unwalked !== undefined) {
        passedOver?.add(unwalked)
        return null
      }
    }
    const stat = await stoppable(fs.stat(path), signal)
    if (stat === null) return null
    // The protected list, skipped quietly (§内置工具的默认档位): the profile directory is walked
    // only on the way to this session's own spill directory.
    if (
      placeOf(resolved, scope) === 'protected' &&
      !(stat.isDir && isWithin(scope.ownSpillDir, resolved))
    )
      return null
    const relative = prefix === '' ? name : `${prefix}/${name}`
    return { path, real: resolved, relative, key: `${name}/`, isDir: stat.isDir }
  }

  async function* walk(
    dir: AbsolutePath,
    real: AbsolutePath,
    prefix: string,
    above: ReadonlySet<string>,
  ): AsyncGenerator<WalkedFile, void> {
    if (above.has(real)) return
    const inside = new Set([...above, real])
    let names: string[]
    try {
      names = (await stoppable(fs.readdir(dir), signal)).toSorted()
    } catch (error) {
      // A folder under the root that cannot be listed is skipped, as ripgrep skips it.
      if (prefix === '' || error instanceof WalkAborted) throw error
      return
    }
    // By key, the next to go into last.
    const waiting: Waiting[] = []
    const next = (before?: string): Waiting | undefined => {
      const last = waiting.at(-1)
      return last === undefined || (before !== undefined && last.key > before)
        ? undefined
        : waiting.pop()
    }
    for (const name of names) {
      for (let folder = next(name); folder !== undefined; folder = next(name)) {
        yield* walk(folder.path, folder.real, folder.relative, inside)
      }
      if (!everywhere && UNWALKED.includes(name)) {
        passedOver?.add(name)
        continue
      }
      tick?.()
      // oxlint-disable-next-line no-await-in-loop -- one entry at a time, the stop checked between
      const entry = await look(dir, real, prefix, name)
      if (entry === null) continue
      if (entry.isDir) {
        const at = waiting.findIndex(({ key }) => key < entry.key)
        waiting.splice(at === -1 ? waiting.length : at, 0, entry)
      } else yield { path: entry.path, relative: entry.relative }
    }
    for (let folder = next(); folder !== undefined; folder = next()) {
      yield* walk(folder.path, folder.real, folder.relative, inside)
    }
  }
  yield* walk(root, approvedRoot, '', new Set())
}

/** The first segment of a path that is a name in `UNWALKED`. */
function unwalkedIn(path: AbsolutePath): string | undefined {
  return path.split(/[\\/]/).find((segment) => UNWALKED.includes(segment))
}

/** A compiled glob: whether a `/`-separated relative path (or a file name) matches it. */
export interface GlobMatcher {
  test(path: string): boolean
}

/**
 * A glob over a `/`-separated relative path (暂定 dialect): `**` any number of folders, `*` and `?`
 * within one segment, `[...]` (`!` or `^` negates), `{a,b}`, `\` escapes. A pattern with no `/`
 * matches the whole path from the root, so `*.ts` matches only top-level files. Throws on a class a
 * regular expression cannot hold.
 *
 * It runs as a set of states stepped one character at a time (a Thompson NFA), never as a
 * backtracking regular expression: `*a*a*a*a*a*a*a*a*b` over a long name took seconds that way, in
 * the process every window is served from, where no stop can land (§内置工具与参数「Read、Glob、Grep
 * 在两次 HostFs 调用之间查中止信号」). The time is the path's length times the pattern's.
 */
export function globMatcher(pattern: string): GlobMatcher {
  const nfa: GlobNfa = { states: [] }
  const start = addState(nfa, null)
  const accept = compileGlob(nfa, pattern, start)
  const closures = nfa.states.map((_, i) => epsilonClosure(nfa, i))
  const initial = closures[start] ?? []
  return {
    test(path: string): boolean {
      let current: readonly number[] = initial
      for (const char of path) {
        const seen = new Set<number>()
        for (const state of current) {
          const { test, next } = nfa.states[state] as GlobState
          if (test === null || !test(char)) continue
          for (const reached of closures[next[0] as number] ?? []) seen.add(reached)
        }
        if (seen.size === 0) return false
        current = [...seen]
      }
      return current.includes(accept)
    },
  }
}

/** A state consumes one character that passes `test`, or (`test` null) moves on without one. */
interface GlobState {
  readonly test: ((char: string) => boolean) | null
  readonly next: number[]
}

interface GlobNfa {
  readonly states: GlobState[]
}

function addState(nfa: GlobNfa, test: GlobState['test']): number {
  return nfa.states.push({ test, next: [] }) - 1
}

function link(nfa: GlobNfa, from: number, to: number): void {
  nfa.states[from]?.next.push(to)
}

/** The consuming states and the accepting one reached from `state` without a character. */
function epsilonClosure(nfa: GlobNfa, state: number): number[] {
  const seen = new Set<number>()
  const stack = [state]
  while (stack.length > 0) {
    const at = stack.pop() as number
    if (seen.has(at)) continue
    seen.add(at)
    const s = nfa.states[at] as GlobState
    if (s.test === null) stack.push(...s.next)
  }
  return [...seen]
}

const notSlash = (char: string): boolean => char !== '/'
const isSlash = (char: string): boolean => char === '/'
/** What `.` matched in the regular expression this replaces: anything but a line terminator. */
const notLineEnd = (char: string): boolean =>
  char !== '\n' && char !== '\r' && char !== '\u2028' && char !== '\u2029'

/** Adds `pattern` after state `from`; answers the state it ends on. */
function compileGlob(nfa: GlobNfa, pattern: string, from: number): number {
  let at = from
  const one = (test: (char: string) => boolean): void => {
    const consume = addState(nfa, test)
    const after = addState(nfa, null)
    link(nfa, at, consume)
    link(nfa, consume, after)
    at = after
  }
  /** Any number of characters passing `test`. */
  const many = (test: (char: string) => boolean): void => {
    const loop = addState(nfa, null)
    const consume = addState(nfa, test)
    link(nfa, at, loop)
    link(nfa, loop, consume)
    link(nfa, consume, loop)
    at = loop
  }
  let i = 0
  while (i < pattern.length) {
    const c = String.fromCodePoint(pattern.codePointAt(i) as number)
    if (c === '*') {
      if (pattern[i + 1] === '*') {
        const slash = pattern[i + 2] === '/'
        if (slash) {
          // `**/`: nothing, or folders — any run of segments each ending in `/`.
          const loop = addState(nfa, null)
          const done = addState(nfa, null)
          const segment = addState(nfa, null)
          const name = addState(nfa, notSlash)
          const end = addState(nfa, isSlash)
          link(nfa, at, loop)
          link(nfa, loop, done)
          link(nfa, loop, segment)
          link(nfa, segment, name)
          link(nfa, name, segment)
          link(nfa, segment, end)
          link(nfa, end, loop)
          at = done
        } else many(notLineEnd)
        i += slash ? 3 : 2
      } else {
        many(notSlash)
        i += 1
      }
    } else if (c === '?') {
      one(notSlash)
      i += 1
    } else if (c === '[') {
      const end = pattern.indexOf(']', i + 2)
      if (end < 0) {
        one((char) => char === '[')
        i += 1
      } else {
        let body = pattern.slice(i + 1, end)
        const negated = body.startsWith('!') || body.startsWith('^')
        if (negated) body = body.slice(1)
        // One class, matched against one character: linear, and it throws as the class would.
        const escaped = body.replaceAll('\\', '\\\\').replaceAll(']', '\\]')
        const cls = new RegExp(`^[${negated ? '^' : ''}${escaped}]$`, 'u')
        one((char) => cls.test(char))
        i = end + 1
      }
    } else if (c === '{') {
      const end = closingBrace(pattern, i)
      if (end < 0) {
        one((char) => char === '{')
        i += 1
      } else {
        const done = addState(nfa, null)
        for (const option of splitTopLevel(pattern.slice(i + 1, end))) {
          const begin = addState(nfa, null)
          link(nfa, at, begin)
          link(nfa, compileGlob(nfa, option, begin), done)
        }
        at = done
        i = end + 1
      }
    } else if (c === '\\' && i + 1 < pattern.length) {
      const escaped = String.fromCodePoint(pattern.codePointAt(i + 1) as number)
      one((char) => char === escaped)
      i += 1 + escaped.length
    } else {
      one((char) => char === c)
      i += c.length
    }
  }
  return at
}

function closingBrace(pattern: string, open: number): number {
  let depth = 0
  for (let i = open; i < pattern.length; i += 1) {
    if (pattern[i] === '\\') i += 1
    else if (pattern[i] === '{') depth += 1
    else if (pattern[i] === '}') {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

function splitTopLevel(body: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < body.length; i += 1) {
    if (body[i] === '\\') i += 1
    else if (body[i] === '{') depth += 1
    else if (body[i] === '}') depth -= 1
    else if (body[i] === ',' && depth === 0) {
      parts.push(body.slice(start, i))
      start = i + 1
    }
  }
  parts.push(body.slice(start))
  return parts
}
