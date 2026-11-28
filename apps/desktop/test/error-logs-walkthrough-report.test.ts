/**
 * The walkthrough report's rules for what it shows (docs/features/error-logs plan 3.2.2; spec 验收
 * 19; the second-round reviews of segment two). The report is test support, `e2e/helpers/walkthrough-report.ts`,
 * but what it shows the owner is what he answers 「对」 to, so its rules are tested here with made-up
 * scenario data: no browser, no app.
 *
 * - A scenario that several cases report on is not 「全部通过」 while one of them has not reported:
 *   the case that is missing is named. A section whose only run stopped before it began (the app
 *   would not start) shows the failure, never 「没有运行结果」.
 * - What the machine could not look at (the real box on a machine without a display) is said in a line
 *   of its own and is never counted among the checks that passed.
 * - What goes into the report is cleaned first: the home folder is `~`, the account and group of an
 *   `ls -l` line are placeholders, a whole-screen picture is taken only in CI.
 * - Every case of the three e2e specs that report starts its app inside `run`, so a start that fails
 *   is a cross in its section.
 *
 * `walkthrough(...)` writes under the working folder's `reports/walkthrough`; here that is a
 * temporary folder (`process.cwd` is replaced).
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScenarioId, Walkthrough } from '../e2e/helpers/walkthrough-report.js'
import {
  SCENARIOS,
  renderReport,
  screenPicture,
  walkthrough,
} from '../e2e/helpers/walkthrough-report.js'

const child = vi.hoisted(() => ({ execFileSync: vi.fn<(...args: unknown[]) => Buffer>() }))
vi.mock('node:child_process', () => ({ execFileSync: child.execFileSync }))

// What the report gets in the fix that follows these tests, typed loosely so that they compile until
// then; the fix drops the loose typing.

/** `walkthrough(id, name)`: the case's own name is the second argument. */
function open(id: ScenarioId, name: string): Walkthrough {
  return (walkthrough as (id: ScenarioId, name?: string) => Walkthrough)(id, name)
}

/** The names of the cases a scenario expects, in order. */
function casesOf(id: string): readonly string[] {
  const info = SCENARIOS.find((one) => one.id === id) as
    | { readonly cases?: readonly string[] }
    | undefined
  return info?.cases ?? []
}

/** The line for what this machine could not look at. */
function unseen(r: Walkthrough, text: string): void {
  ;(r as Walkthrough & { unseen?: (text: string) => void }).unseen?.(text)
}

let cwd = ''

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'tenon-walkthrough-report-'))
  vi.spyOn(process, 'cwd').mockReturnValue(cwd)
})

afterEach(() => {
  vi.restoreAllMocks()
  child.execFileSync.mockReset()
  rmSync(cwd, { recursive: true, force: true })
})

/** One section of the page as markup. */
function sectionOf(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}">`)
  expect(start, `section ${id}`).toBeGreaterThanOrEqual(0)
  return html.slice(start, html.indexOf('</section>', start))
}

/** What a reader sees of markup: the tags gone and the four escapes undone. */
function textOf(markup: string): string {
  return markup
    .replace(/<[^>]*>/gu, ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replace(/\s+/gu, ' ')
}

const page = (): string => renderReport(new Date('2026-11-29T00:00:00Z'))

describe('error-logs 验收 19: what a section of the walkthrough report says', () => {
  it('error-logs 验收 19: the scenarios and the cases each expects are listed, the flood one included', () => {
    expect(SCENARIOS.map((one) => [one.id, casesOf(one.id).length])).toEqual([
      ['bad-key', 1],
      ['lifecycle', 1],
      ['renderer-error', 1],
      ['connector-log', 1],
      ['dev-version', 1],
      ['renderer-crash', 1],
      ['main-error', 2],
      ['unclean-exit', 2],
      ['startup-failure', 3],
      ['open-logs', 1],
      ['flood', 1],
    ])
  })

  it('error-logs 验收 19: a case that did not run is named, and the scenario is not 「全部通过」 until every case has', async () => {
    const [first = '', second = ''] = casesOf('main-error')
    expect([first, second].every((name) => name !== '')).toBe(true)

    await open('main-error', first).run(async (r) => {
      await r.check('the first case’s check', () => {})
    })
    const half = textOf(sectionOf(page(), 'main-error'))
    expect(half).not.toContain('全部通过')
    expect(half).toContain(second)
    expect(half).toContain('没有运行结果的用例')

    await open('main-error', second).run(async (r) => {
      await r.check('the second case’s check', () => {})
    })
    const whole = textOf(sectionOf(page(), 'main-error'))
    expect(whole).toContain('全部通过 · 2 条')
    expect(whole).not.toContain('没有运行结果的用例')
  })

  it('error-logs 验收 19: a case that did not run does not hide the checks that failed in the one that did', async () => {
    const [first = ''] = casesOf('unclean-exit')
    await open('unclean-exit', first).run(async (r) => {
      await r.check('a check that holds', () => {})
      await r.check('a check that fails', () => {
        throw new Error('expected 1, got 2')
      })
    })
    const text = textOf(sectionOf(page(), 'unclean-exit'))
    expect(text).toContain('1 条没通过 · 共 2 条')
    expect(text).toContain('expected 1, got 2')
    expect(text).not.toContain('全部通过')
    expect(text).toContain('没有运行结果的用例')
  })

  it('error-logs 验收 19: a run that stopped before its first step shows the failure, not an empty section', async () => {
    const [name = ''] = casesOf('startup-failure')
    const problem = await open('startup-failure', name).run(async () => {
      throw new Error('the app did not start: no pid')
    })
    expect(problem?.message).toContain('the app did not start: no pid')
    const text = textOf(sectionOf(page(), 'startup-failure'))
    expect(text).toContain('1 条没通过 · 共 1 条')
    expect(text).toContain('这一步没能做完，后面的检查没有跑')
    expect(text).toContain('the app did not start: no pid')
    expect(text).not.toContain('没有运行结果。')
  })

  it('error-logs 验收 19: a second run of the same report adds its own checks once, not the first run’s again', async () => {
    const [name = ''] = casesOf('open-logs')
    const report = open('open-logs', name)
    await report.run(async (r) => {
      await r.check('first run', () => {})
    })
    await report.run(async (r) => {
      await r.check('second run', () => {})
    })
    const text = textOf(sectionOf(page(), 'open-logs'))
    expect(text.match(/first run/gu)).toHaveLength(1)
    expect(text.match(/second run/gu)).toHaveLength(1)
    expect(text).toContain('全部通过 · 2 条')
  })
})

describe('error-logs 验收 19: what the machine could not look at is not a check', () => {
  it('error-logs 验收 19: an unseen line is shown in words, outside the list of checks, and does not add to the count of those that passed', async () => {
    const [name = ''] = casesOf('open-logs')
    const sentence = '这台机器上看不到真的提示框，框里的文字来自记录'
    await open('open-logs', name).run(async (r) => {
      await r.check('the line is in the log', () => {})
      unseen(r, sentence)
    })
    const markup = sectionOf(page(), 'open-logs')
    const text = textOf(markup)
    expect(text).toContain(sentence)
    expect(text).toContain('全部通过 · 1 条')
    // Not among the ticks and crosses.
    expect(markup).not.toMatch(
      new RegExp(`<li class="[^"]*"><span class="mark">[^<]*</span> ${sentence}`, 'u'),
    )
  })
})

describe('error-logs 验收 19: what goes into the report is cleaned first', () => {
  it('error-logs 验收 19: the account and the group of an ls -l line are placeholders, the rest of the line stays', async () => {
    const [name = ''] = casesOf('lifecycle')
    await open('lifecycle', name).run(async (r) => {
      r.note(
        '日志文件夹里有什么（ls -l）',
        [
          'drwx------ 3 alice staff 96 Nov 29 10:00 /tmp/x/logs',
          '',
          'total 16',
          '-rw------- 1 alice staff 1024 Nov 29 10:00 main.jsonl',
          '-rw-------@ 1 runner docker 5 Nov 29 10:00 running.json',
        ].join('\n'),
      )
    })
    const text = textOf(sectionOf(page(), 'lifecycle'))
    for (const account of ['alice', 'staff', 'runner', 'docker']) {
      expect(text, `${account}`).not.toContain(account)
    }
    expect(text).toContain('drwx------ 3 <账户> <组> 96 Nov 29 10:00 /tmp/x/logs')
    expect(text).toContain('-rw------- 1 <账户> <组> 1024 Nov 29 10:00 main.jsonl')
    expect(text).toContain('-rw-------@ 1 <账户> <组> 5 Nov 29 10:00 running.json')
    expect(text).toContain('total 16')
  })

  it('error-logs 验收 19: the home folder is ~ in the text of a failed check and in a note, wherever the process output put it', async () => {
    const home = homedir()
    const [name = ''] = casesOf('dev-version')
    await open('dev-version', name).run(async (r) => {
      r.note(
        '进程输出',
        `Error: cannot open ${home}/Library/tenon/x.log\n  at ${home}/app/main.js:1`,
      )
      await r.check('a check whose error carries process output', () => {
        throw new Error(`the app did not quit on SIGTERM:\nENOENT ${home}/tenon/out/main/index.js`)
      })
    })
    const text = textOf(sectionOf(page(), 'dev-version'))
    expect(text).not.toContain(home)
    expect(text).toContain('cannot open ~/Library/tenon/x.log')
    expect(text).toContain('at ~/app/main.js:1')
    expect(text).toContain('ENOENT ~/tenon/out/main/index.js')
  })
})

describe('error-logs 验收 19: the picture of the whole screen', () => {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')

  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'linux', configurable: true })
    child.execFileSync.mockReturnValue(Buffer.from('png'))
    vi.stubEnv('DISPLAY', ':99')
  })

  afterEach(() => {
    if (platform !== undefined) Object.defineProperty(process, 'platform', platform)
    vi.unstubAllEnvs()
  })

  it('error-logs 验收 19: on a Linux desktop that is not CI the screen is not taken, though a display and the tool are there', () => {
    vi.stubEnv('CI', undefined)
    expect(screenPicture()).toBeNull()
    expect(child.execFileSync).not.toHaveBeenCalled()
  })

  it('error-logs 验收 19: in CI, on Linux, under a display, the screen is taken', () => {
    vi.stubEnv('CI', 'true')
    expect(screenPicture()?.toString()).toBe('png')
    expect(child.execFileSync).toHaveBeenCalledTimes(1)
    expect(child.execFileSync.mock.calls[0]?.[0]).toBe('import')
  })

  it('error-logs 验收 19: with no display, or off Linux, it is not taken even in CI', () => {
    vi.stubEnv('CI', 'true')
    vi.stubEnv('DISPLAY', undefined)
    expect(screenPicture()).toBeNull()
    vi.stubEnv('DISPLAY', ':99')
    Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true })
    expect(screenPicture()).toBeNull()
    expect(child.execFileSync).not.toHaveBeenCalled()
  })
})

describe('error-logs 验收 19: a case starts its app inside run', () => {
  const specs = ['error-logs-walkthrough', 'error-logs-process', 'error-logs-restart']

  it('error-logs 验收 19: in every case that reports, the first launchTenon or spawnTenon comes after run opens', () => {
    const offenders: string[] = []
    for (const spec of specs) {
      const source = readFileSync(
        fileURLToPath(new URL(`../e2e/${spec}.spec.ts`, import.meta.url)),
        'utf8',
      )
      // A case begins at a `test(` that starts its line.
      for (const block of source.split(/\n(?=test\()/u)) {
        if (!block.startsWith('test(') || !block.includes('walkthrough(')) continue
        const run = block.search(/\.run\(/u)
        const launch = block.search(/\b(?:launchTenon|spawnTenon)\(/u)
        if (launch !== -1 && (run === -1 || launch < run)) {
          offenders.push(`${spec}: ${/^test\('([^']*)'/u.exec(block)?.[1] ?? block.slice(0, 60)}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })
})
