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
 * - The owner answers on the page: every section ends with three options and a box, nothing picked,
 *   in groups of their own; the page has a summary and a copy button, one script that carries the
 *   exported functions as they are and none of the sections' words, and fetches nothing. The page
 *   run in a stand-in for the browser is `error-logs-walkthrough-answers.test.ts`.
 * - A section that has nothing but what the machine could not look at is not green.
 *
 * `walkthrough(...)` writes under the working folder's `reports/walkthrough`; here that is a
 * temporary folder (`process.cwd` is replaced).
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatAnswers, summarizeAnswers } from '../e2e/helpers/walkthrough-answers.js'
import type { ScenarioId, Walkthrough } from '../e2e/helpers/walkthrough-report.js'
import {
  SCENARIOS,
  publishWalkthroughReport,
  renderReport,
  screenPicture,
  walkthrough,
} from '../e2e/helpers/walkthrough-report.js'

const child = vi.hoisted(() => ({ execFileSync: vi.fn<(...args: unknown[]) => Buffer>() }))
vi.mock('node:child_process', () => ({ execFileSync: child.execFileSync }))

/** `walkthrough(id, name)` with a name read from `SCENARIOS` at run time, so not one of the literal names its types allow. */
function open(id: ScenarioId, name: string): Walkthrough {
  return (walkthrough as (id: ScenarioId, name: string) => Walkthrough)(id, name)
}

/** The names of the cases a scenario expects, in order. */
function casesOf(id: string): readonly string[] {
  return SCENARIOS.find((one) => one.id === id)?.cases ?? []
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
      r.unseen(sentence)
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

describe('error-logs 验收 19: what the machine could not look at is not green', () => {
  it('error-logs 验收 19: a section with no check, only a line of what could not be seen, is neutral in the list and in its own label, never 「全部通过」', async () => {
    const [name = ''] = casesOf('open-logs')
    await open('open-logs', name).run(async (r) => {
      r.unseen('这台机器上看不到真的提示框')
    })
    const html = page()
    expect(html).toContain(
      '<li><a href="#open-logs"><span class="dot neutral"></span>帮助菜单里的「打开日志文件夹」<small>没法自动看</small></a></li>',
    )
    const text = textOf(sectionOf(html, 'open-logs'))
    expect(text).toContain('没法自动看')
    expect(text).not.toContain('全部通过')
    expect(sectionOf(html, 'open-logs')).toContain('class="pill neutral"')
    // One check beside it makes it an ordinary section again, with its tick.
    await open('open-logs', name).run(async (r) => {
      await r.check('the line is in the log', () => {})
    })
    const after = page()
    expect(after).toContain('<a href="#open-logs"><span class="dot ok"></span>')
    expect(textOf(sectionOf(after, 'open-logs'))).toContain('全部通过 · 1 条')
  })

  it('error-logs 验收 19: a section that failed or is missing a case keeps its red or amber dot though it also has unseen lines', async () => {
    const [first = ''] = casesOf('unclean-exit')
    await open('unclean-exit', first).run(async (r) => {
      r.unseen('没能看到的一处')
    })
    // No check, one case of two: amber (a case is missing), not neutral.
    expect(page()).toContain('<a href="#unclean-exit"><span class="dot warn"></span>')
    const [other = ''] = casesOf('renderer-crash')
    await open('renderer-crash', other).run(async (r) => {
      r.unseen('没能看到的一处')
      await r.check('fails', () => {
        throw new Error('no')
      })
    })
    expect(page()).toContain('<a href="#renderer-crash"><span class="dot bad"></span>')
  })
})

/** The answer areas of a page: what is inside each fieldset, in the order of the page. */
function answerAreas(html: string): string[] {
  return [...html.matchAll(/<fieldset class="answer"[^>]*>([\s\S]*?)<\/fieldset>/gu)].map(
    (found) => found[1] ?? '',
  )
}

/** Everything of a page that is not its script or its style: what a reader can see, tags and all. */
function withoutCode(html: string): string {
  return html.replace(/<script>[\s\S]*?<\/script>/gu, '').replace(/<style>[\s\S]*?<\/style>/gu, '')
}

describe('error-logs 验收 19: the answer area of the page', () => {
  it('error-logs 验收 19: every section ends with 对, 不对, 有疑问 and a box for a note, each group of its own, and nothing is picked at the start', () => {
    const html = page()
    const areas = answerAreas(html)
    expect(areas).toHaveLength(SCENARIOS.length)
    const names: string[] = []
    areas.forEach((area, index) => {
      const radios = [...area.matchAll(/<input type="radio" name="([^"]+)" value="([^"]+)"/gu)]
      expect(
        radios.map((found) => found[2]),
        `section ${index}`,
      ).toEqual(['right', 'wrong', 'doubt'])
      const group = new Set(radios.map((found) => found[1]))
      expect(group.size, `section ${index}`).toBe(1)
      names.push([...group][0] ?? '')
      // The visible words of the three options.
      expect(
        [...area.matchAll(/<label class="choice"><input[^>]*> ([^<]+)<\/label>/gu)].map(
          (found) => found[1],
        ),
        `section ${index}`,
      ).toEqual(['对', '不对', '有疑问'])
      // One box, empty, with the words the owner asked for; nothing is checked.
      expect(area.match(/<textarea/gu), `section ${index}`).toHaveLength(1)
      expect(area, `section ${index}`).toContain(
        'placeholder="想说明的写在这里（可不填）"></textarea>',
      )
      expect(area, `section ${index}`).not.toMatch(/\schecked\b/u)
      // The script's record is the only one: the browser is not left to put the answers back itself.
      expect(area.match(/autocomplete="off"/gu), `section ${index}`).toHaveLength(4)
    })
    // No two sections share a group, or the options of one would unpick another's.
    expect(new Set(names).size).toBe(SCENARIOS.length)
    expect(names).toEqual(SCENARIOS.map((one) => `answer-${one.id}`))
    // And the fieldset says whose it is, for the script to read.
    expect(
      [...html.matchAll(/<fieldset class="answer" data-answer="([^"]+)"/gu)].map((f) => f[1]),
    ).toEqual(SCENARIOS.map((one) => one.id))
  })

  it('error-logs 验收 19: the answer area is reached with the keyboard and every control has a label that is shown', () => {
    const html = withoutCode(page())
    // Native controls only, none taken out of the tab order or made of something else.
    expect(html).not.toMatch(/tabindex|onclick|onchange|contenteditable/iu)
    expect(html).toContain('<button type="button" id="answer-copy">复制我的回答</button>')
    for (const area of answerAreas(html)) {
      expect(area).toMatch(/<legend>[^<]+<\/legend>/u)
      // The box has its label, tied to it by id.
      const boxId = /<textarea id="([^"]+)"/u.exec(area)?.[1] ?? ''
      expect(boxId).toMatch(/^note-/u)
      expect(area).toContain(`<label class="notelabel" for="${boxId}">说明（可不填）</label>`)
    }
    // The text that is copied has its own label.
    expect(html).toContain('<label for="answer-text">')
  })

  it('error-logs 验收 19: the page has the summary, the list of what is not answered, the copy button and the text that is copied, and the owner’s words are Chinese with no code names', () => {
    const html = page()
    const body = withoutCode(html)
    for (const id of [
      'answer-progress',
      'answer-summary',
      'answer-missing',
      'answer-copy',
      'answer-status',
      'answer-text',
    ]) {
      expect(body.match(new RegExp(`id="${id}"`, 'gu')), `${id}`).toHaveLength(1)
    }
    // Before any script runs it already says nothing is answered, and shows what would be copied.
    const none = SCENARIOS.map((one) => ({ title: one.title, choice: '', note: '' }))
    expect(textOf(body)).toContain(summarizeAnswers(none).line)
    expect(textOf(body)).toContain(summarizeAnswers(none).missing)
    expect(textOf(body)).toContain('error-logs 走查回答（报告生成于 2026-11-29T00:00:00.000Z）')
    // A reader sees no name from the code, in the answer area or anywhere else on the page.
    expect(textOf(body)).not.toMatch(
      /formatAnswers|summarizeAnswers|localStorage|renderReport|clipboard|dataset/u,
    )
    for (const area of answerAreas(html)) expect(area).toMatch(/[\u4e00-\u9fff]/u)
  })

  it('error-logs 验收 19: the page carries the exported functions word for word in its one script, and fetches nothing', () => {
    const html = page()
    expect(html.match(/<script\b/giu)).toHaveLength(1)
    expect(html.match(/<\/script>/giu)).toHaveLength(1)
    const script = /<script>([\s\S]*?)<\/script>/u.exec(html)?.[1] ?? ''
    // The same source as the functions the tests above call, not a second copy of their logic.
    expect(script).toContain(String(formatAnswers))
    expect(script).toContain(String(summarizeAnswers))
    expect(script).not.toMatch(/<!--|<\/script/iu)
    // The page is one file: nothing is loaded, from the network or anywhere else.
    expect(html).not.toMatch(
      /<link\b|<script[^>]*\ssrc=|<iframe|<object|<embed|@import|url\(\s*["']?(?:https?:)?\/\//iu,
    )
    const links = [...html.matchAll(/\b(?:src|href)="([^"]*)"/gu)].map((found) => found[1] ?? '')
    expect(links.filter((link) => /^(?:https?:)?\/\//iu.test(link))).toEqual([])
    expect(links.every((link) => link.startsWith('#') || link.startsWith('data:image/'))).toBe(true)
    expect(script).not.toMatch(
      /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|import\(|eval\(|new Function|document\.write|innerHTML|outerHTML|insertAdjacentHTML/u,
    )
  })

  it('error-logs 验收 19: a title with markup in it is escaped wherever it is written and is nowhere in the script', () => {
    const nasty = '甲<b>"乙"</b>&</script><script>alert(1)</script>'
    const first = SCENARIOS[0]
    if (first === undefined) throw new Error('no scenario')
    const html = renderReport(new Date('2026-11-29T00:00:00Z'), {
      scenarios: [{ ...first, title: nasty }],
    })
    // Not one of its tags or quotes survives as written.
    expect(html).not.toContain(nasty)
    expect(html).not.toContain('<script>alert(1)')
    expect(html).not.toContain('</b>"乙"')
    expect(html.match(/<script\b/giu)).toHaveLength(1)
    expect(html.match(/<\/script>/giu)).toHaveLength(1)
    const escaped =
      '甲&lt;b&gt;&quot;乙&quot;&lt;/b&gt;&amp;&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;'
    expect(html).toContain(`data-title="${escaped}"`)
    expect(html).toContain(`<h2><span class="seg">段一</span> ${escaped}</h2>`)
    expect(html).toContain(`<li><a href="#bad-key"><span class="dot "></span>${escaped}</a></li>`)
    // The script holds the logic and the names of the page's own parts, and none of the title.
    const script = /<script>([\s\S]*?)<\/script>/u.exec(html)?.[1] ?? ''
    expect(script).not.toContain('alert')
    expect(script).not.toContain('乙')
    expect(script).not.toContain(first.title)
  })

  it('error-logs 验收 19: the page says when it was made and on which commit, which the answers repeat', () => {
    const html = renderReport(new Date('2026-11-29T00:00:00Z'), { commit: 'abc1234' })
    expect(html).toContain('data-generated-at="2026-11-29T00:00:00.000Z" data-commit="abc1234"')
    expect(html).toContain('报告生成于 2026-11-29T00:00:00.000Z，提交 abc1234')
    expect(page()).toContain('data-commit=""')
  })
})

describe('error-logs 验收 19: the commit the answers name', () => {
  // `GITHUB_SHA` is set on CI: each case says what it is.
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  const written = (): string =>
    readFileSync(join(cwd, 'reports', 'walkthrough', 'index.html'), 'utf8')

  it('error-logs 验收 19: the page that is published names the commit CI says it is on, in short, and otherwise the one git says', async () => {
    vi.stubEnv('GITHUB_SHA', '0123456789abcdef0123456789abcdef01234567')
    await publishWalkthroughReport()
    expect(written()).toContain('data-commit="0123456"')
    expect(child.execFileSync).not.toHaveBeenCalled()

    vi.stubEnv('GITHUB_SHA', undefined)
    child.execFileSync.mockReturnValue('9f8e7d6\n' as unknown as Buffer)
    await publishWalkthroughReport()
    expect(written()).toContain('data-commit="9f8e7d6"')
    expect(child.execFileSync.mock.calls[0]?.slice(0, 2)).toEqual([
      'git',
      ['rev-parse', '--short=7', 'HEAD'],
    ])
  })

  it('error-logs 验收 19: with neither a CI commit nor a git answer the page says no commit, and the answers leave it out', async () => {
    vi.stubEnv('GITHUB_SHA', 'not a commit')
    child.execFileSync.mockImplementation(() => {
      throw new Error('git: not a repository')
    })
    await publishWalkthroughReport()
    expect(written()).toContain('data-commit=""')
    vi.stubEnv('GITHUB_SHA', undefined)
    child.execFileSync.mockReset()
    child.execFileSync.mockReturnValue('not a number\n' as unknown as Buffer)
    await publishWalkthroughReport()
    expect(written()).toContain('data-commit=""')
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
