/**
 * What the package smoke (`test/package-smoke/package-smoke.test.ts`) uses that does not need a built
 * package, so that a unit test can reach it: reading the app's log from a byte offset, and the
 * environment the app is started with on Linux. The smoke file cannot export them: a test file is
 * only ever run.
 */
import { existsSync, readFileSync } from 'node:fs'

/** One line of `main.jsonl` (error-logs spec §日志行): six fixed fields, then the event's own. */
export interface LogRecord {
  readonly v: number
  readonly t: string
  readonly level: string
  readonly ver: string
  readonly pid: number
  readonly event: string
  readonly [field: string]: unknown
}
/** A log line with the byte offset in the file where it begins. */
export interface LogEntry {
  readonly offset: number
  readonly record: LogRecord
}

/** The `event` of the record that stands for a line that could not be read as a log record. */
export const UNPARSEABLE_EVENT = 'unparseable'
/** How much of such a line the stand-in record keeps. */
export const UNPARSEABLE_TEXT_LIMIT = 200

/**
 * The lines of the log file from byte `offset` on, each with the byte offset where its line begins.
 * A line that is not a log record (not JSON, or JSON without `event` and `pid`: the last line of a
 * file being written, a half-written or a mangled line) is not dropped: it becomes a record of
 * level `error`, event `unparseable`, pid 0, whose `text` holds the first 200 characters of the line,
 * so that a check for "no warn or error line" sees it. Only a line that is empty is skipped.
 */
export function readLogEntries(file: string, offset: number): LogEntry[] {
  if (!existsSync(file)) return []
  const bytes = readFileSync(file).subarray(offset)
  const entries: LogEntry[] = []
  for (let start = 0; start < bytes.length;) {
    const newline = bytes.indexOf(0x0a, start)
    const end = newline < 0 ? bytes.length : newline
    const text = bytes.subarray(start, end).toString('utf8')
    if (text.trim() !== '') entries.push({ offset: offset + start, record: recordOf(text) })
    start = end + 1
  }
  return entries
}

function recordOf(text: string): LogRecord {
  try {
    const record = JSON.parse(text) as LogRecord | null
    if (record !== null && typeof record.event === 'string' && typeof record.pid === 'number') {
      return record
    }
  } catch {
    // Not a whole line of JSON: falls through to the stand-in below.
  }
  return {
    v: 0,
    t: '',
    level: 'error',
    ver: '',
    pid: 0,
    event: UNPARSEABLE_EVENT,
    text: text.slice(0, UNPARSEABLE_TEXT_LIMIT),
  }
}

/**
 * `env` without what the test runner put there: every `VITEST*` variable, and `NODE_ENV` when it is
 * `test`. The app on Linux is started from the smoke, a vitest worker; a user's start has none of it.
 */
export function withoutTestRunnerEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const kept: NodeJS.ProcessEnv = {}
  for (const [name, value] of Object.entries(env)) {
    if (name.startsWith('VITEST')) continue
    if (name === 'NODE_ENV' && value === 'test') continue
    kept[name] = value
  }
  return kept
}
