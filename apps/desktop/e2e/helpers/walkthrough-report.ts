/**
 * The walkthrough report of docs/features/error-logs (plan 3.2.2): one HTML page, for the owner, that
 * says for each scenario what was done, shows a picture where there is one, the log's own line
 * as it was written, the same line made readable, and every check with a tick or a cross.
 *
 * How it is put together, so that whoever makes a scenario work later does not touch this file:
 *
 * - A scenario is a name in `SCENARIOS` below, in the order the page shows them, with the cases
 *   that report on it (`CASES`). Every scenario has its section from the start; one that no case
 *   has reported on reads 「没有运行结果」, and one that some cases have not reported on names them
 *   and is not 「全部通过」.
 * - An e2e case reports on its scenario with `walkthrough('<id>', '<case>')`: `did` (one
 *   sentence), `shot` (a picture), `logLines` (lines of `main.jsonl`, copied byte for byte),
 *   `note`, `box`, `unseen` (what this machine could not look at: said in words, never a tick), and
 *   `check` — a check is the assertion itself, run in a try: the report gets a tick or a cross,
 *   and the case fails at the end if any check did. `run` wraps the whole case body, the start of
 *   the app included, so that a fragment is written whatever happens (an app that does not start is
 *   a cross, not an empty section), and returns the problem instead of throwing, so a case can go on
 *   to a second scenario before it fails.
 * - Each `run` writes a fragment, `reports/walkthrough/data/<id>.json`, with its pictures in
 *   `reports/walkthrough/shots/`. A scenario that several cases report on adds to its fragment.
 * - What is written into a fragment is cleaned first: the home folder is `~`, and the account and
 *   group of an `ls -l` line are placeholders (`maskText`).
 * - `publishWalkthroughReport` reads every fragment and writes `reports/walkthrough/index.html`: one
 *   file, its style inline and its pictures inside it, nothing fetched. It is called from the
 *   `afterAll` of each spec that reports; the last one to run leaves the whole page. Called with
 *   the test's info it also attaches the page to the Playwright report.
 * - The folder is `apps/desktop/reports/`, which CI uploads as the `e2e-report` artifact, so the
 *   page, its fragments and its pictures come along.
 * - The fragments are cleared at the start of each run (Playwright's runner process is the run:
 *   its pid is what a worker's parent is), so a page never mixes two runs.
 *
 * - The end of every section is an answer area for the owner: three options (对 / 不对 / 有疑问) and a
 *   box for a note; at the bottom, a button that copies the answers as a text to paste back into the
 *   conversation (`walkthrough-answers.ts` makes the text). The page has one `<script>` for this and
 *   for nothing else: it keeps the answers in the browser's `localStorage` (the key carries the
 *   report's time), shows how many sections are answered, and copies. Nothing that is written
 *   into the page is put into the script: the script reads the sections' titles from the page's own
 *   `data-` attributes, which is escaped text.
 *
 * The page is in Chinese, for a reader who does not read the code: no function names; the log's
 * own event names appear because they are what the log says.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ElectronApplication, Page, TestInfo } from '@playwright/test'
import { logsDirIn } from './logs-dir.js'
import { formatAnswers, summarizeAnswers } from './walkthrough-answers.js'

export type ScenarioId =
  | 'bad-key'
  | 'lifecycle'
  | 'renderer-error'
  | 'connector-log'
  | 'dev-version'
  | 'renderer-crash'
  | 'main-error'
  | 'unclean-exit'
  | 'startup-failure'
  | 'open-logs'
  | 'flood'

/**
 * The cases that report on each scenario: the names `walkthrough(id, name)` is given. A scenario
 * is complete when each of them has written its part.
 */
export const CASES = {
  'bad-key': ['存一把错的 key 再发一句话'],
  lifecycle: ['用完之后正常退出'],
  'renderer-error': ['界面里同一个错抛三次'],
  'connector-log': ['连接器的日志权限'],
  'dev-version': ['用开发的方式启动'],
  'renderer-crash': ['渲染进程崩一次'],
  'main-error': ['定时器里抛一个没接住的错', '单独的异步失败'],
  'unclean-exit': ['强制结束之后再打开', '启动失败之后再打开'],
  'startup-failure': ['真的提示框', '提示框换成记录（en）', '提示框换成记录（zh-CN）'],
  'open-logs': ['点帮助菜单里的打开日志文件夹'],
  flood: ['一分钟里抛几千个不同的错再退出'],
} as const satisfies Record<ScenarioId, readonly string[]>

/** The name of one case of scenario `I`. */
export type CaseOf<I extends ScenarioId> = (typeof CASES)[I][number]

export interface ScenarioInfo {
  readonly id: ScenarioId
  readonly segment: '段一' | '段二'
  readonly title: string
  /** What the owner would have been asked to try, in one sentence. */
  readonly plain: string
  /** The cases that report on it (`CASES`). */
  readonly cases: readonly string[]
}

/** The scenarios, in the order of the page. */
export const SCENARIOS: readonly ScenarioInfo[] = [
  {
    id: 'bad-key',
    segment: '段一',
    title: '存一把错的 key，发一句话',
    plain:
      '在设置里存一把错的智谱 key，回到对话发一条消息；日志里该多出一行模型请求失败，里面没有这把 key，也没有这句话。',
    cases: CASES['bad-key'],
  },
  {
    id: 'lifecycle',
    segment: '段一',
    title: '正常打开、用一会儿、正常关闭',
    plain:
      '打开 Tenon 再正常退出；日志里该有启动、窗口出来了、沙箱状态、退出，文件夹和文件只有你自己能读。',
    cases: CASES['lifecycle'],
  },
  {
    id: 'renderer-error',
    segment: '段一',
    title: '界面里抛出一个没接住的错',
    plain:
      '界面里连续抛三次同一个错；日志里该是一行报错加一行「共三次」，只记错误级，只带文件名和行号。',
    cases: CASES['renderer-error'],
  },
  {
    id: 'connector-log',
    segment: '段一',
    title: '连接器的日志只有你自己能读',
    plain: '配一个连接器让它写出日志；新写的日志文件该是只有你能读，启动时已有的旧文件也该被收紧。',
    cases: CASES['connector-log'],
  },
  {
    id: 'dev-version',
    segment: '段一',
    title: '开发时启动，每一行的版本是 Tenon 的',
    plain: '用平时开发的方式启动；日志每一行里的版本该是 Tenon 的版本，而不是 Electron 的。',
    cases: CASES['dev-version'],
  },
  {
    id: 'renderer-crash',
    segment: '段二',
    title: '窗口进程崩溃',
    plain: '让窗口的渲染进程崩一次；日志里该多出一行：崩的是窗口进程，原因和退出码。',
    cases: CASES['renderer-crash'],
  },
  {
    id: 'main-error',
    segment: '段二',
    title: '后台抛一个没接住的错',
    plain:
      '在后台抛一个没接住的错、再让一个异步操作失败而没人处理；日志各多一行，Electron 的英文报错框照旧弹出，Tenon 不退出。',
    cases: CASES['main-error'],
  },
  {
    id: 'unclean-exit',
    segment: '段二',
    title: '强制退出之后再打开',
    plain:
      '把 Tenon 强制结束，再打开；这一次的日志里该写着「上次没有正常退出」和上次的启动时间；正常退出之后再打开则没有这一行。',
    cases: CASES['unclean-exit'],
  },
  {
    id: 'startup-failure',
    segment: '段二',
    title: '启动失败时的提示框',
    plain:
      '把数据目录里的一个子文件夹换成同名文件让启动失败；日志里该有这次失败的一行，弹框写明日志在哪个文件夹，Tenon 以退出码 1 结束。',
    cases: CASES['startup-failure'],
  },
  {
    id: 'open-logs',
    segment: '段二',
    title: '帮助菜单里的「打开日志文件夹」',
    plain:
      '点「帮助 → 打开日志文件夹」；Tenon 该把日志文件夹交给系统去打开，打不开时弹框写出路径。',
    cases: CASES['open-logs'],
  },
  {
    id: 'flood',
    segment: '段二',
    title: '一分钟里刷几千条报错再关掉',
    plain:
      '界面一分钟里抛出几千条各不相同的没接住的错，然后正常退出；日志里这一类的行不超过每分钟的上限，有一行写着丢了多少，写下的加丢的正好是主进程自己数到的，启动、窗口、退出的行都在，文件没超过大小上限。',
    cases: CASES.flood,
  },
]

interface Check {
  readonly ok: boolean
  readonly text: string
  readonly detail: string | null
}

interface Shot {
  readonly caption: string
  /** Relative to `reports/walkthrough/`. */
  readonly file: string
}

interface Box {
  readonly caption: string
  readonly title: string
  readonly content: string
}

interface Fragment {
  readonly id: ScenarioId
  /** The cases that have written their part (names from `CASES`). */
  readonly cases: readonly string[]
  readonly did: readonly string[]
  readonly checks: readonly Check[]
  readonly shots: readonly Shot[]
  readonly rawLines: readonly string[]
  readonly notes: readonly { readonly label: string; readonly text: string }[]
  readonly boxes: readonly Box[]
  /** What this machine could not look at, in words; not checks. */
  readonly unseen: readonly string[]
  readonly finishedAt: string
}

// ---- where things are -------------------------------------------------------------------------------

const ROOT = (): string => join(process.cwd(), 'reports', 'walkthrough')
const DATA = (): string => join(ROOT(), 'data')
const SHOTS = (): string => join(ROOT(), 'shots')
const STAMP = (): string => join(ROOT(), 'run.json')

/**
 * Empties the fragments and pictures the first time a run touches the folder: the stamp is the
 * runner's pid, which every worker of one run has as its parent (a worker that is replaced after a
 * failed case sees the same one).
 */
function startRun(): void {
  const run = String(process.ppid)
  let current: string | null = null
  try {
    current = (JSON.parse(readFileSync(STAMP(), 'utf8')) as { run?: string }).run ?? null
  } catch {
    current = null
  }
  if (current === run) return
  rmSync(DATA(), { recursive: true, force: true })
  rmSync(SHOTS(), { recursive: true, force: true })
  mkdirSync(DATA(), { recursive: true })
  mkdirSync(SHOTS(), { recursive: true })
  writeFileSync(STAMP(), JSON.stringify({ run }))
}

let shotCounter = 0

function fragmentPath(id: ScenarioId): string {
  return join(DATA(), `${id}.json`)
}

function readFragment(id: ScenarioId): Fragment | null {
  try {
    return JSON.parse(readFileSync(fragmentPath(id), 'utf8')) as Fragment
  } catch {
    return null
  }
}

// ---- recording --------------------------------------------------------------------------------------

/** The home folder as `~`, as the app's own log writes paths: process output and messages say it in full. */
export function maskHome(text: string): string {
  let home: string
  try {
    home = homedir().replace(/[\\/]+$/u, '')
  } catch {
    return text
  }
  if (home.length < 2) return text
  const escaped = home.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  return text.replace(new RegExp(`${escaped}(?![A-Za-z0-9._-])`, 'gu'), '~')
}

/**
 * The account and the group of every `ls -l` line, which name the person who ran the test, as
 * placeholders; the permission bits, the sizes and the names of the files are what a reader needs.
 */
export function maskListing(text: string): string {
  return text.replace(
    /^([-bcdlps][-rwxsStT]{9}[@+.]?\s+\d+\s+)\S+(\s+)\S+(?=\s)/gmu,
    '$1<账户>$2<组>',
  )
}

/** What every text that came from a process or a folder goes through before it is written into a fragment. */
export function maskText(text: string): string {
  return maskListing(maskHome(text))
}

/** The first lines of an error's message: what a cross says went wrong, not the whole dump. */
function shortMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  // Playwright's messages carry colour escapes.
  // oxlint-disable-next-line no-control-regex -- the escape character is what is being removed
  const plain = text.replace(/\u001b\[[0-9;]*m/gu, '')
  return maskText(plain.split('\n').slice(0, 14).join('\n').slice(0, 1_500))
}

export interface Walkthrough {
  /** One sentence: what was done in this scenario. */
  did(sentence: string): void
  /** A picture of `page`, or of an image already taken (a Buffer), with what it shows. */
  shot(source: Page | Buffer, caption: string): Promise<void>
  /** The lines of the app log that `match` picks, copied as written (`main.jsonl`), in file order. */
  logLines(userData: string, match: (record: Record<string, unknown>) => boolean): void
  /** A labelled block of text: a listing, a file's content. */
  note(label: string, text: string): void
  /** What a box said, as it was given to the system (the box itself is the system's, not a page). */
  box(caption: string, title: string, content: string): void
  /**
   * Something this machine could not look at, said in a line of its own (the real box on a machine
   * with no display). It is never a tick and does not count among the checks that passed.
   */
  unseen(text: string): void
  /** Runs the assertion; a tick if it holds, a cross with what failed if it does not. */
  check(text: string, assertion: () => void | Promise<void>): Promise<void>
  /**
   * Runs the case body, writes the scenario's fragment whatever happened, and returns the problem
   * (a body that threw, or checks that failed) instead of throwing it; see `failIfAny`.
   */
  run(body: (report: Walkthrough) => Promise<void>): Promise<Error | null>
}

/** Throws one error naming every problem a case's `run`s returned; does nothing when there are none. */
export function failIfAny(...problems: Array<Error | null>): void {
  const real = problems.filter((one): one is Error => one !== null)
  if (real.length === 0) return
  throw new Error(real.map((one) => one.message).join('\n\n'))
}

/** The report of one case of one scenario of the page; see the file's head. */
export function walkthrough<I extends ScenarioId>(id: I, caseName: CaseOf<I>): Walkthrough {
  const did: string[] = []
  const checks: Check[] = []
  const shots: Shot[] = []
  const rawLines: string[] = []
  const notes: Array<{ label: string; text: string }> = []
  const boxes: Box[] = []
  const unseen: string[] = []

  const report: Walkthrough = {
    did(sentence) {
      did.push(sentence)
    },
    async shot(source, caption) {
      startRun()
      shotCounter += 1
      const name = `${id}-${Date.now()}-${shotCounter}.png`
      const path = join(SHOTS(), name)
      try {
        if (Buffer.isBuffer(source)) writeFileSync(path, source)
        else await source.screenshot({ path, scale: 'css', timeout: 10_000 })
        shots.push({ caption, file: `shots/${name}` })
      } catch (error) {
        notes.push({ label: `${caption}（没能截到图）`, text: shortMessage(error) })
      }
    },
    logLines(userData, match) {
      const file = join(logsDirIn(userData), 'main.jsonl')
      if (!existsSync(file)) return
      for (const line of readFileSync(file, 'utf8').split('\n')) {
        if (line === '') continue
        try {
          if (match(JSON.parse(line) as Record<string, unknown>)) rawLines.push(line)
        } catch {
          // a torn line is not one a case picks
        }
      }
    },
    note(label, text) {
      notes.push({ label, text: maskText(text) })
    },
    box(caption, title, content) {
      boxes.push({ caption, title: maskText(title), content: maskText(content) })
    },
    unseen(text) {
      unseen.push(text)
    },
    async check(text, assertion) {
      try {
        await assertion()
        checks.push({ ok: true, text, detail: null })
      } catch (error) {
        checks.push({ ok: false, text, detail: shortMessage(error) })
      }
    },
    async run(body) {
      let problem: Error | null = null
      try {
        await body(report)
      } catch (error) {
        problem = error instanceof Error ? error : new Error(String(error))
        checks.push({
          ok: false,
          text: '这一步没能做完，后面的检查没有跑',
          detail: shortMessage(problem),
        })
      }
      write()
      const failed = checks.filter((one) => !one.ok)
      const failure =
        failed.length === 0
          ? null
          : new Error(
              `${id}: ${failed.length} check(s) failed:\n${failed
                .map((one) => `- ${one.text}\n${one.detail ?? ''}`)
                .join('\n')}`,
            )
      // What was written is the fragment's now: a second `run` on this report adds only its own.
      for (const part of [did, checks, shots, rawLines, notes, boxes, unseen]) part.length = 0
      return problem ?? failure
    },
  }

  /** Adds this case's part to the scenario's fragment of this run. */
  function write(): void {
    startRun()
    const before = readFragment(id)
    const merged: Fragment = {
      id,
      cases: [...new Set([...(before?.cases ?? []), caseName])],
      did: [...(before?.did ?? []), ...did],
      checks: [...(before?.checks ?? []), ...checks],
      shots: [...(before?.shots ?? []), ...shots],
      rawLines: [...(before?.rawLines ?? []), ...rawLines],
      notes: [...(before?.notes ?? []), ...notes],
      boxes: [...(before?.boxes ?? []), ...boxes],
      unseen: [...(before?.unseen ?? []), ...unseen],
      finishedAt: new Date().toISOString(),
    }
    writeFileSync(fragmentPath(id), JSON.stringify(merged, null, 2))
  }

  return report
}

// ---- pictures the page cannot take of itself --------------------------------------------------------

/** The window's own picture, from the main process; null when it cannot be had (a window that crashed). */
export async function windowPicture(app: ElectronApplication): Promise<Buffer | null> {
  try {
    const base64 = await Promise.race([
      app.evaluate(async ({ BrowserWindow }) => {
        const contents = BrowserWindow.getAllWindows()[0]?.webContents
        if (contents === undefined) return ''
        return (await contents.capturePage()).toPNG().toString('base64')
      }),
      new Promise<string>((resolve) => setTimeout(() => resolve(''), 5_000)),
    ])
    return base64 === '' ? null : Buffer.from(base64, 'base64')
  } catch {
    return null
  }
}

/** Whether this run is a CI run: a `CI` variable that is set to something. */
function inCi(): boolean {
  const value = process.env['CI']
  return value !== undefined && value !== '' && value !== '0' && value.toLowerCase() !== 'false'
}

/**
 * The whole screen, as far as the machine can give it: in CI, on Linux under a display (there it is
 * a virtual one), with ImageMagick's `import`; null anywhere else, or when the tool is not there.
 * On somebody's own desktop it would picture every window that is open. What a native box looks
 * like is only ever in this picture, so a case that wants it asks, and says so in the report when
 * it is not given (`Walkthrough.unseen`).
 */
export function screenPicture(): Buffer | null {
  if (process.platform !== 'linux' || process.env['DISPLAY'] === undefined || !inCi()) return null
  try {
    return execFileSync('import', ['-window', 'root', 'png:-'], {
      timeout: 10_000,
      maxBuffer: 32 * 1024 * 1024,
    })
  } catch {
    return null
  }
}

// ---- reading the lines ------------------------------------------------------------------------------

const EVENT_NAMES: Readonly<Record<string, string>> = {
  'app.start': '启动',
  'app.unclean-exit': '上次没有正常退出',
  'app.startup-failed': '启动失败',
  'app.quit': '正常退出',
  'window.shown': '窗口出来了',
  'sandbox.posture': '沙箱状态',
  'sandbox.helpers': '交给沙箱的辅助程序',
  'main.uncaught': '后台没接住的错',
  'process.gone': '进程退出',
  'ipc.failed': '界面向后台的请求失败',
  'renderer.error': '界面里没接住的报错',
  'log.dropped': '限量丢掉的行',
  line: '某个模块交来的一行',
}

const str = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value))

/** What the key=value pairs of a model request failure say. */
function modelFailure(line: string): string | null {
  if (!line.includes('attempt failed:')) return null
  const pair = (name: string): string => new RegExp(`${name}=(\\S+)`, 'u').exec(line)?.[1] ?? '?'
  const retry = pair('retryable') === 'true' ? '可以重试' : '不能重试'
  return `模型请求失败：厂商 ${pair('provider')}，模型 ${pair('model')}，种类 ${pair('code')}，HTTP 状态 ${pair('status')}，厂商的码 ${pair('providerCode')}，${retry}`
}

function errorOf(value: unknown): string {
  const error = value as { name?: unknown; code?: unknown; message?: unknown } | null
  if (error === null || typeof error !== 'object') return str(value)
  const code = error.code === undefined ? '' : `（${str(error.code)}）`
  return `${str(error.name)}${code}：${str(error.message)}`
}

/** One sentence for a record, in the reader's words. */
function describe(record: Record<string, unknown>): string {
  switch (record['event']) {
    case 'app.start':
      return `${record['packaged'] === true ? '安装版' : '开发版'}，${str(record['platform'])} ${str(record['arch'])}，数据目录 ${str(record['userData'])}`
    case 'app.unclean-exit':
      return `上次启动于 ${str(record['startedAt'])}，版本 ${str(record['version'])}，没有走到正常退出`
    case 'app.startup-failed':
      return errorOf(record['error'])
    case 'app.quit':
      return '正常退出，运行标记已删除'
    case 'window.shown':
      return '主窗口显示出来了'
    case 'sandbox.posture':
      return `沙箱 ${str(record['state'])}；原因：${str(record['reasons'])}`
    case 'sandbox.helpers':
      return `沙箱用到的辅助程序在 ${str(record['packageDir'])}`
    case 'main.uncaught':
      return `${record['origin'] === 'unhandledRejection' ? '没人处理的异步失败' : '没接住的异常'}：${errorOf(record['error'])}`
    case 'process.gone': {
      const name = record['name'] === undefined ? '' : `（${str(record['name'])}）`
      return `${str(record['process'])}${name} 进程退出：原因 ${str(record['reason'])}，退出码 ${str(record['exitCode'])}`
    }
    case 'ipc.failed':
      return `${str(record['channel'])} 失败，种类 ${str(record['code'])}：${str(record['message'])}`
    case 'renderer.error':
      return `${str(record['message'])}（${str(record['source'])} 第 ${str(record['line'])} 行，共 ${str(record['repeats'])} 次）`
    case 'log.dropped':
      return `${str(record['source'])} 丢掉了 ${str(record['count'])} 条`
    case 'line':
      return (
        modelFailure(str(record['text'])) ?? `[${str(record['source'])}] ${str(record['text'])}`
      )
    default:
      return JSON.stringify(record)
  }
}

// ---- the page ---------------------------------------------------------------------------------------

function escape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/** What a section says of itself when nothing in it can be checked by the machine. */
const UNCHECKABLE = '没法自动看'

function section(info: ScenarioInfo, fragment: Fragment | null, root: string): string {
  const head = `<h2><span class="seg">${info.segment}</span> ${escape(info.title)}</h2><p class="plain">${escape(info.plain)}</p>`
  if (fragment === null) {
    return `<section id="${info.id}">${head}<p class="empty">没有运行结果。对应的用例没有跑到写出结果这一步：被跳过了，或者在开始之前就失败了（看 Playwright 的报告）。</p>${missingLine(info.cases)}${answerBox(info)}</section>`
  }
  const failed = fragment.checks.filter((one) => !one.ok).length
  const missing = missingCases(info, fragment)
  const unseen = fragment.unseen ?? []
  // 「全部通过」 is only for a scenario whose every case has reported and none of whose checks failed;
  // one that has nothing to check but what the machine could not look at is not a pass either.
  const state =
    failed > 0
      ? `<span class="pill bad">${failed} 条没通过 · 共 ${fragment.checks.length} 条</span>`
      : missing.length > 0
        ? `<span class="pill warn">还缺 ${missing.length} 条用例的结果 · 已有的 ${fragment.checks.length} 条检查都通过</span>`
        : onlyUnseen(fragment)
          ? `<span class="pill neutral">${UNCHECKABLE} · 这一节没有检查可跑</span>`
          : `<span class="pill ok">全部通过 · ${fragment.checks.length} 条</span>`
  const stateExtra =
    (failed > 0 && missing.length > 0
      ? ` <span class="pill warn">还缺 ${missing.length} 条用例的结果</span>`
      : '') +
    (unseen.length > 0
      ? ` <span class="pill warn">另有 ${unseen.length} 处这台机器上没能看到</span>`
      : '')
  const missingNote = missing.length > 0 ? missingLine(missing) : ''
  const unseenNote =
    unseen.length > 0
      ? `<h3>这台机器上没能看到的（不算检查）</h3><ul class="unseen">${unseen.map((one) => `<li>${escape(one)}</li>`).join('')}</ul>`
      : ''
  const did = fragment.did.map((one) => `<p class="did">做了什么：${escape(one)}</p>`).join('')
  const shots = fragment.shots
    .map((one) => {
      let src = ''
      try {
        src = `data:image/png;base64,${readFileSync(join(root, one.file)).toString('base64')}`
      } catch {
        return `<p class="empty">（图 ${escape(one.caption)} 找不到了）</p>`
      }
      return `<figure><img alt="${escape(one.caption)}" src="${src}"><figcaption>${escape(one.caption)}</figcaption></figure>`
    })
    .join('')
  const boxes = fragment.boxes
    .map(
      (one) =>
        `<figure class="box"><div class="boxframe"><b>${escape(one.title)}</b><pre>${escape(one.content)}</pre></div><figcaption>${escape(one.caption)}</figcaption></figure>`,
    )
    .join('')
  const raw = fragment.rawLines.length
    ? `<h3>日志原始的一行</h3><pre class="raw">${fragment.rawLines.map(escape).join('\n')}</pre>`
    : ''
  const rows = fragment.rawLines
    .map((line) => {
      try {
        const record = JSON.parse(line) as Record<string, unknown>
        const event = str(record['event'])
        return `<tr><td>${escape(str(record['t']))}</td><td class="lv-${escape(str(record['level']))}">${escape(str(record['level']))}</td><td>${escape(event)}<br><small>${escape(EVENT_NAMES[event] ?? '')}</small></td><td>${escape(describe(record))}</td></tr>`
      } catch {
        return ''
      }
    })
    .join('')
  const tidy = rows
    ? `<h3>整理后的样子</h3><table><thead><tr><th>时间</th><th>级别</th><th>事件</th><th>要点</th></tr></thead><tbody>${rows}</tbody></table>`
    : ''
  const notes = fragment.notes
    .map((one) => `<h3>${escape(one.label)}</h3><pre class="note">${escape(one.text)}</pre>`)
    .join('')
  const checks = `<h3>逐条检查</h3><ul class="checks">${fragment.checks
    .map(
      (one) =>
        `<li class="${one.ok ? 'ok' : 'bad'}"><span class="mark">${one.ok ? '✓' : '✗'}</span> ${escape(one.text)}${one.detail === null ? '' : `<pre class="detail">${escape(one.detail)}</pre>`}</li>`,
    )
    .join('')}</ul>`
  return `<section id="${info.id}">${head}${state}${stateExtra}${missingNote}${did}${shots}${boxes}${raw}${tidy}${notes}${unseenNote}${checks}${answerBox(info)}</section>`
}

/** A section that has no check at all and only says what the machine could not look at. */
function onlyUnseen(fragment: Fragment): boolean {
  return fragment.checks.length === 0 && (fragment.unseen ?? []).length > 0
}

/**
 * The owner's answer to one section: 对 / 不对 / 有疑问, and a box for a note. Nothing is picked at
 * the start. The page's script reads the section's id and title from the `data-` attributes of the
 * fieldset (escaped here, once), and the options and the box from the fieldset's own inputs. The
 * browser is told not to put the controls back itself (`autocomplete="off"`): what the script keeps
 * is the one record of the answers, so the page shows the same after a reload in every browser.
 */
function answerBox(info: ScenarioInfo): string {
  const id = escape(info.id)
  const option = (value: string, label: string): string =>
    `<label class="choice"><input type="radio" name="answer-${id}" value="${value}" autocomplete="off"> ${label}</label>`
  return `<fieldset class="answer" data-answer="${id}" data-title="${escape(info.title)}"><legend>你的回答：这一节对不对？</legend>${option('right', '对')}${option('wrong', '不对')}${option('doubt', '有疑问')}<label class="notelabel" for="note-${id}">说明（可不填）</label><textarea id="note-${id}" rows="3" autocomplete="off" placeholder="想说明的写在这里（可不填）"></textarea></fieldset>`
}

/** The cases of `info` that have not written their part into `fragment`. */
function missingCases(info: ScenarioInfo, fragment: Fragment): string[] {
  const ran = new Set(fragment.cases ?? [])
  return info.cases.filter((name) => !ran.has(name))
}

/** The line that names the cases with no result. */
function missingLine(names: readonly string[]): string {
  if (names.length === 0) return ''
  return `<p class="missing">没有运行结果的用例：${names.map(escape).join('；')}（没跑、被跳过，或在写出结果之前就失败了）</p>`
}

const STYLE = `
:root { color-scheme: light dark; --bg: #fbfaf7; --fg: #1d1d1b; --muted: #6b6a64; --line: #deddd5; --card: #ffffff; --ok: #1b7a43; --bad: #b3261e; --warn: #9a6700; --code: #f1f0ea; }
@media (prefers-color-scheme: dark) { :root { --bg: #191918; --fg: #ecebe4; --muted: #a09f96; --line: #34332f; --card: #222220; --ok: #5fcf8a; --bad: #ff8a80; --warn: #e3b341; --code: #2a2a27; } }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.6 system-ui, -apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif; }
main { max-width: 980px; margin: 0 auto; padding: 24px 16px 64px; }
h1 { font-size: 24px; margin: 0 0 4px; }
h2 { font-size: 19px; margin: 0 0 4px; }
h3 { font-size: 14px; margin: 18px 0 6px; color: var(--muted); font-weight: 600; }
.sub { color: var(--muted); margin: 0 0 20px; }
ul.nav { display: flex; flex-wrap: wrap; gap: 6px 10px; margin: 0 0 24px; padding: 0; list-style: none; }
ul.nav a { color: inherit; text-decoration: none; border: 1px solid var(--line); border-radius: 999px; padding: 2px 10px; font-size: 13px; }
section { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px 18px; margin: 0 0 18px; }
.seg { font-size: 12px; color: var(--muted); border: 1px solid var(--line); border-radius: 4px; padding: 0 5px; vertical-align: 2px; }
.plain { color: var(--muted); margin: 0 0 10px; }
.did { margin: 6px 0; }
.empty { color: var(--muted); font-style: italic; }
.pill { display: inline-block; font-size: 13px; border-radius: 999px; padding: 1px 10px; border: 1px solid currentColor; }
.pill.ok, li.ok .mark { color: var(--ok); }
.pill.bad, li.bad .mark { color: var(--bad); }
.pill.warn { color: var(--warn); }
.missing { color: var(--warn); margin: 6px 0; }
ul.unseen { margin: 0; padding-left: 1.2em; color: var(--muted); }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; background: var(--muted); }
.dot.ok { background: var(--ok); } .dot.bad { background: var(--bad); } .dot.warn { background: var(--warn); }
.dot.neutral { background: transparent; box-shadow: inset 0 0 0 2px var(--muted); }
ul.nav small { color: var(--muted); margin-left: 4px; }
.pill.neutral { color: var(--muted); }
figure { margin: 12px 0; } figure img { max-width: 100%; border: 1px solid var(--line); border-radius: 6px; }
figcaption { font-size: 13px; color: var(--muted); margin-top: 4px; }
.boxframe { max-width: 460px; border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; background: var(--code); }
.boxframe pre { margin: 6px 0 0; white-space: pre-wrap; word-break: break-word; font: inherit; }
pre { background: var(--code); border-radius: 6px; padding: 8px 10px; overflow-x: auto; margin: 0; font: 12.5px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
pre.raw { white-space: pre-wrap; word-break: break-all; }
pre.detail { margin-top: 4px; white-space: pre-wrap; color: var(--muted); }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { text-align: left; vertical-align: top; padding: 5px 8px; border-bottom: 1px solid var(--line); }
td small { color: var(--muted); }
.lv-error { color: var(--bad); font-weight: 600; } .lv-warn { color: var(--warn); font-weight: 600; }
ul.checks { list-style: none; padding: 0; margin: 0; }
ul.checks li { padding: 3px 0; } .mark { font-weight: 700; display: inline-block; width: 1.3em; }
fieldset.answer { margin: 18px 0 0; padding: 8px 14px 12px; border: 1px dashed var(--line); border-radius: 8px; }
fieldset.answer legend { padding: 0 6px; font-weight: 600; font-size: 14px; }
label.choice { display: inline-flex; align-items: center; gap: 5px; margin-right: 20px; padding: 3px 0; cursor: pointer; }
label.notelabel { display: block; margin: 8px 0 4px; font-size: 13px; color: var(--muted); }
textarea { display: block; width: 100%; box-sizing: border-box; font: inherit; padding: 6px 8px; color: inherit; background: var(--card); border: 1px solid var(--line); border-radius: 6px; resize: vertical; }
textarea[readonly] { background: var(--code); font: 12.5px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
button { font: inherit; padding: 5px 16px; color: inherit; background: var(--card); border: 1px solid var(--fg); border-radius: 6px; cursor: pointer; }
.progress { margin: 0 0 20px; } .sum { margin: 0 0 4px; font-weight: 600; }
section.reply label[for] { display: block; margin: 12px 0 4px; font-size: 13px; color: var(--muted); }
:focus-visible { outline: 2px solid var(--fg); outline-offset: 2px; }
`

/**
 * The page's one script: it keeps the owner's answers, says how many sections are answered, and
 * copies them as text. The two functions it uses are the exported ones, written in as they are;
 * the rest is plain DOM, with no text of any section in it (the titles are read from the page).
 * Reading and writing `localStorage` are each in a `try`: a page that cannot keep its answers works
 * all the same. No backslash, backtick or dollar-brace in it: it is a template literal's text.
 */
const PAGE_SCRIPT = `(function () {
${String(formatAnswers)}
${String(summarizeAnswers)}
var root = document.getElementById('answers');
if (!root) return;
var generatedAt = root.dataset.generatedAt || '';
var commit = root.dataset.commit || '';
var storeKey = 'tenon-walkthrough-answers:' + generatedAt;
var areas = Array.prototype.slice.call(document.getElementsByTagName('fieldset'));
var progress = document.getElementById('answer-progress');
var summary = document.getElementById('answer-summary');
var missing = document.getElementById('answer-missing');
var output = document.getElementById('answer-text');
var status = document.getElementById('answer-status');
var button = document.getElementById('answer-copy');

function radiosOf(area) { return Array.prototype.slice.call(area.getElementsByTagName('input')); }
function boxOf(area) { return area.getElementsByTagName('textarea')[0]; }

function read() {
  return areas.map(function (area) {
    var choice = '';
    radiosOf(area).forEach(function (radio) { if (radio.checked) choice = radio.value; });
    return { id: area.dataset.answer || '', title: area.dataset.title || '', choice: choice, note: boxOf(area).value };
  });
}

function show() {
  var sections = read();
  var how = summarizeAnswers(sections);
  progress.textContent = how.line;
  summary.textContent = how.line;
  missing.textContent = how.missing;
  output.value = formatAnswers(generatedAt, commit, sections);
  return sections;
}

function keep(sections) {
  try {
    window.localStorage.setItem(storeKey, JSON.stringify(sections.map(function (one) {
      return { id: one.id, choice: one.choice, note: one.note };
    })));
  } catch (error) { /* the answers work without being kept */ }
}

function restore() {
  var saved = null;
  try { saved = JSON.parse(window.localStorage.getItem(storeKey) || 'null'); } catch (error) { saved = null; }
  if (!Array.isArray(saved)) return;
  saved.forEach(function (one) {
    if (!one || typeof one !== 'object') return;
    areas.forEach(function (area) {
      if (area.dataset.answer !== one.id) return;
      radiosOf(area).forEach(function (radio) { radio.checked = radio.value === one.choice; });
      if (typeof one.note === 'string') boxOf(area).value = one.note;
    });
  });
}

function changed() {
  keep(show());
  status.textContent = '';
}

areas.forEach(function (area) {
  radiosOf(area).forEach(function (radio) { radio.addEventListener('change', changed); });
  boxOf(area).addEventListener('input', changed);
});

button.addEventListener('click', function () {
  show();
  var text = output.value;
  var byHand = function () {
    output.focus();
    output.select();
    status.textContent = '没能自动复制：文字已选中，请按 Ctrl+C（Mac 上按 Command+C）复制。';
  };
  var clipboard = window.navigator && window.navigator.clipboard;
  if (!clipboard || typeof clipboard.writeText !== 'function') { byHand(); return; }
  try {
    clipboard.writeText(text).then(function () { status.textContent = '已复制，可以贴回对话了。'; }, byHand);
  } catch (error) { byHand(); }
});

restore();
show();
})();`

/** The page, from every fragment of this run. */
export function renderReport(
  generatedAt: Date,
  options: {
    /** The short number of the commit the run was on; left out of the answers when null. */
    readonly commit?: string | null
    /** The scenarios to show; default `SCENARIOS` (a case of the tests gives others). */
    readonly scenarios?: readonly ScenarioInfo[]
  } = {},
): string {
  const scenarios = options.scenarios ?? SCENARIOS
  const commit = options.commit ?? ''
  const time = generatedAt.toISOString()
  const root = ROOT()
  const fragments = scenarios.map((info) => readFragment(info.id))
  const nav = scenarios
    .map((info, index) => {
      const fragment = fragments[index] ?? null
      const kind =
        fragment === null
          ? ''
          : fragment.checks.some((one) => !one.ok)
            ? 'bad'
            : missingCases(info, fragment).length > 0
              ? 'warn'
              : onlyUnseen(fragment)
                ? 'neutral'
                : 'ok'
      const hint = kind === 'neutral' ? `<small>${UNCHECKABLE}</small>` : ''
      return `<li><a href="#${escape(info.id)}"><span class="dot ${kind}"></span>${escape(info.title)}${hint}</a></li>`
    })
    .join('')
  const sections = scenarios
    .map((info, index) => section(info, fragments[index] ?? null, root))
    .join('')
  const filled = fragments.filter((one) => one !== null).length
  const failed = fragments.filter((one) => one?.checks.some((check) => !check.ok)).length
  const incomplete = scenarios.filter((info, index) => {
    const fragment = fragments[index] ?? null
    return fragment !== null && missingCases(info, fragment).length > 0
  }).length
  // Nothing is answered when the page is made; the script shows the real state once it runs.
  const none = scenarios.map((info) => ({ title: info.title, choice: '', note: '' }))
  const start = summarizeAnswers(none)
  const panel = `<section id="answers" class="reply" data-generated-at="${escape(time)}" data-commit="${escape(commit)}">
<h2>复制我的回答</h2>
<p id="answer-summary" class="sum">${escape(start.line)}</p>
<p id="answer-missing" class="missing">${escape(start.missing)}</p>
<p class="plain">没答完也可以复制：没答的节会写成「（没答）」。点下面的按钮，再把复制出来的文字贴回对话。回答存在这个浏览器里，刷新页面不会丢。</p>
<p><button type="button" id="answer-copy">复制我的回答</button> <span id="answer-status" role="status" aria-live="polite"></span></p>
<label for="answer-text">会复制的文字（也可以自己选中复制）</label>
<textarea id="answer-text" readonly autocomplete="off" rows="${Math.min(scenarios.length + 3, 18)}">${escape(formatAnswers(time, commit, none))}</textarea>
</section>`
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>错误日志走查报告</title><style>${STYLE}</style></head>
<body><main>
<h1>错误日志走查报告</h1>
<p class="sub">生成于 ${escape(time)} · ${scenarios.length} 个场景，${filled} 个有结果，${failed} 个有没通过的检查，${incomplete} 个还缺用例的结果。每一节先放日志原始的一行，再放整理后的样子。</p>
<p class="progress">每一节的末尾可以选「对 / 不对 / 有疑问」，并写几句说明。<b id="answer-progress">${escape(start.line)}</b> · <a href="#answers">去页面底部复制回答</a></p>
<ul class="nav">${nav}</ul>
${sections}
${panel}
</main>
<script>${PAGE_SCRIPT}</script>
</body></html>
`
}

/**
 * The short number of the commit this run is on, for the answers to say which report they are about:
 * CI's `GITHUB_SHA`, else git's own answer here; null when neither is to be had.
 */
function currentCommit(): string | null {
  const fromCi = process.env['GITHUB_SHA']
  if (fromCi !== undefined && /^[0-9a-f]{7,40}$/iu.test(fromCi)) return fromCi.slice(0, 7)
  try {
    const short = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      timeout: 3_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return /^[0-9a-f]{7,40}$/iu.test(short) ? short : null
  } catch {
    return null
  }
}

/**
 * Writes `reports/walkthrough/index.html` from every fragment so far, and, given the test's info,
 * attaches the page to the Playwright report. Call from `afterAll`; it never throws.
 */
export async function publishWalkthroughReport(info?: TestInfo): Promise<void> {
  try {
    startRun()
    const html = renderReport(new Date(), { commit: currentCommit() })
    writeFileSync(join(ROOT(), 'index.html'), html)
    if (info === undefined) return
    try {
      await info.attach('walkthrough-report.html', { body: html, contentType: 'text/html' })
    } catch {
      // an afterAll that cannot carry an attachment still leaves the file
    }
  } catch {
    // the report is a help to reading a run, never a reason for one to fail
  }
}
