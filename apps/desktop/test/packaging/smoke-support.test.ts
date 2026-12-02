/**
 * The two helpers of the package smoke that need no package (`test/support/package-smoke.ts`): reading
 * the app's log from a byte offset without losing a line that cannot be read, and the environment the
 * app is started with on Linux. The smoke's check for "no warn or error line" can only see what these
 * hand it, so a line they drop is a line nobody judges.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  UNPARSEABLE_EVENT,
  UNPARSEABLE_TEXT_LIMIT,
  readLogEntries,
  withoutTestRunnerEnv,
} from '../support/package-smoke.js'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'smoke-support-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const line = (fields: Record<string, unknown>): string =>
  JSON.stringify({ v: 1, t: '2026-12-02T00:00:00.000Z', level: 'info', ver: '0.1.0', ...fields })

function logWith(...lines: string[]): string {
  const file = join(dir, 'main.jsonl')
  writeFileSync(file, lines.join('\n'))
  return file
}

it('packaging 冒烟支撑: a line in the middle that is not JSON stays in the answer as an error record, with the start of its text', () => {
  const long = `{"v":1,"level":"warn","event":"line","text":"${'x'.repeat(400)}`
  const file = logWith(
    line({ pid: 7, event: 'app.start' }),
    long,
    line({ pid: 7, event: 'app.quit' }),
    '',
  )
  const entries = readLogEntries(file, 0)
  expect(entries.map((entry) => entry.record.event)).toEqual([
    'app.start',
    UNPARSEABLE_EVENT,
    'app.quit',
  ])
  const lost = entries[1]?.record
  expect(lost?.level).toBe('error')
  expect(lost?.['text']).toBe(long.slice(0, 200))
  expect(String(lost?.['text']).length).toBe(UNPARSEABLE_TEXT_LIMIT)
  expect(UNPARSEABLE_TEXT_LIMIT).toBe(200)
  // The very check the smoke makes: a warn or error line is found among the entries.
  expect(
    entries.filter(({ record }) => record.level === 'warn' || record.level === 'error'),
  ).toHaveLength(1)
})

it('packaging 冒烟支撑: a last line cut short and a JSON line that is no record are kept too, a blank line is not', () => {
  const file = logWith(
    line({ pid: 7, event: 'app.start' }),
    '',
    '   ',
    '{"v":1,"level":"info","pid":7}', // JSON, but no event
    '[1,2,3]',
    'null',
    '{"v":1,"level":"info","pid":7,"event":"app.qu', // cut off, no newline at the end
  )
  const entries = readLogEntries(file, 0)
  expect(entries.map((entry) => entry.record.event)).toEqual([
    'app.start',
    UNPARSEABLE_EVENT,
    UNPARSEABLE_EVENT,
    UNPARSEABLE_EVENT,
    UNPARSEABLE_EVENT,
  ])
  expect(entries.at(-1)?.record['text']).toBe('{"v":1,"level":"info","pid":7,"event":"app.qu')
})

it('packaging 冒烟支撑: offsets are absolute byte offsets, reading from an offset skips what is before it, and no file is no entries', () => {
  const first = line({ pid: 7, event: 'app.start' })
  const second = 'not json'
  const third = line({ pid: 7, event: 'window.shown', text: '日志' })
  const file = logWith(first, second, third)
  const all = readLogEntries(file, 0)
  expect(all.map((entry) => entry.offset)).toEqual([
    0,
    Buffer.byteLength(first) + 1,
    Buffer.byteLength(`${first}\n${second}`) + 1,
  ])
  // From the start of the third line: only it, with the offset it has in the file.
  const from = all[2]?.offset ?? -1
  const rest = readLogEntries(file, from)
  expect(rest.map((entry) => [entry.offset, entry.record.event])).toEqual([[from, 'window.shown']])
  // From the middle of the second line: what is left of it is no record, and it says so.
  const middle = readLogEntries(file, (all[1]?.offset ?? 0) + 4)
  expect(middle.map((entry) => entry.record.event)).toEqual([UNPARSEABLE_EVENT, 'window.shown'])
  expect(middle[0]?.record['text']).toBe('json')
  expect(readLogEntries(join(dir, 'none.jsonl'), 0)).toEqual([])
})

it('packaging 冒烟支撑: the environment of the app on Linux has no VITEST variable and no NODE_ENV=test, and keeps the rest', () => {
  const given = {
    PATH: '/usr/bin',
    HOME: '/home/runner',
    NODE_ENV: 'test',
    VITEST: 'true',
    VITEST_WORKER_ID: '1',
    VITEST_POOL_ID: '1',
    VITEST_MODE: 'RUN',
    DISPLAY: ':99',
  }
  expect(withoutTestRunnerEnv(given)).toEqual({
    PATH: '/usr/bin',
    HOME: '/home/runner',
    DISPLAY: ':99',
  })
  // NODE_ENV is only the runner's when it says test.
  expect(withoutTestRunnerEnv({ NODE_ENV: 'production' })).toEqual({ NODE_ENV: 'production' })
  // The real environment of this worker, under vitest, has the marker the helper takes out.
  expect(process.env['VITEST']).toBeDefined()
  expect(
    Object.keys(withoutTestRunnerEnv(process.env)).filter((name) => name.startsWith('VITEST')),
  ).toEqual([])
  expect(withoutTestRunnerEnv(process.env)['NODE_ENV']).not.toBe('test')
})
