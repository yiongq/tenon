/**
 * What an Electron process that goes away leaves in the log (docs/features/error-logs/spec.md
 * §记什么「进程退出」; acceptance 8): the renderer's `render-process-gone` and the other children's
 * `child-process-gone`, one `process.gone` line each, and none for a clean exit.
 *
 * `watchProcessExits` is given a stand-in for Electron's `app`: a plain EventEmitter. It reproduces
 * the parts of the real one the watcher depends on (evidence.md E4, P3), and nothing more:
 *
 *  1. `app` emits two events here. `render-process-gone` calls its listener with
 *     `(event, webContents, details)` and `child-process-gone` with `(event, details)`; the first
 *     argument is Electron's event object, so a watcher that takes the details from the wrong
 *     position reads nothing.
 *  2. `details` of a renderer is `{ reason, exitCode }`; of any other child it is
 *     `{ type, reason, exitCode, serviceName?, name? }`, where `type` names the kind of process
 *     ('GPU', 'Utility', 'Zygote', …) and `name` is there for a utility process only.
 *  3. `reason` is one of 'clean-exit', 'abnormal-exit', 'killed', 'crashed', 'oom', 'launch-failed'
 *     and 'integrity-failure'; `exitCode` is any integer, negative ones included.
 *  4. The renderer never comes through `child-process-gone`, a Node `child_process` never comes
 *     through either of them, and a normal quit makes neither event fire (P3): so nothing here
 *     emits for a process Electron does not report.
 *  5. The events fire as often as processes go away, and Electron never removes the listener.
 *  6. `renderGoneRaw` and `childGoneRaw` hand the listener whatever they are given, as `emit` does:
 *     Electron never sends a details object without a `reason`, with a fractional exit code or with
 *     an empty `type`, but a listener is a plain function that anyone can call with anything, and
 *     the cases that use them are the defensive branches (they pin today's practice; the spec says
 *     only what a normal exit and a crash leave).
 *
 * The log is the real one, on a real folder; what is read back is the file. The real events are the
 * e2e case of the same number (`e2e/error-logs-process.spec.ts`).
 */
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { openLog, readRecords, sweepTempRoots } from './support/error-logs.js'
import { watchProcessExits } from './support/error-logs-seg2.js'

afterEach(sweepTempRoots)

/** Electron's `app` as far as process events go (points 1, 2 and 5 of the header). */
class FakeApp extends EventEmitter {
  /** What Electron does when a renderer goes: `(event, webContents, details)`. */
  renderGone(details: { reason: string; exitCode: number }): void {
    this.emit('render-process-gone', { preventDefault() {} }, { id: 1 }, details)
  }

  /** `render-process-gone` with details of any shape (point 6 of the header). */
  renderGoneRaw(details: unknown): void {
    this.emit('render-process-gone', { preventDefault() {} }, { id: 1 }, details)
  }

  /** `child-process-gone` with details of any shape (point 6 of the header). */
  childGoneRaw(details: unknown): void {
    this.emit('child-process-gone', { preventDefault() {} }, details)
  }

  /** What Electron does when any other child goes: `(event, details)`. */
  childGone(details: {
    type: string
    reason: string
    exitCode: number
    serviceName?: string
    name?: string
  }): void {
    this.emit('child-process-gone', { preventDefault() {} }, details)
  }
}

const goneLines = (dir: string) =>
  readRecords(join(dir, 'main.jsonl')).filter((record) => record.event === 'process.gone')

it('error-logs 验收 8: child-process-gone logs type, reason and exit code and skips clean exits', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  // It listens to the two events Electron reports process exits on.
  expect(app.listenerCount('child-process-gone')).toBeGreaterThanOrEqual(1)
  expect(app.listenerCount('render-process-gone')).toBeGreaterThanOrEqual(1)
  expect(goneLines(dir)).toEqual([])

  app.childGone({ type: 'GPU', reason: 'crashed', exitCode: 139 })
  expect(goneLines(dir)).toHaveLength(1)
  const [gpu] = goneLines(dir)
  expect(gpu).toMatchObject({
    level: 'error',
    event: 'process.gone',
    process: 'GPU',
    reason: 'crashed',
    exitCode: 139,
  })
  // The kind of process is `type`; a process with no `name` leaves none in the line.
  expect(gpu?.['name']).toBeUndefined()

  // A utility process carries its `name`, which is kept beside the type.
  app.childGone({
    type: 'Utility',
    reason: 'abnormal-exit',
    exitCode: 1,
    serviceName: 'network.mojom.NetworkService',
    name: 'Network Service',
  })
  expect(goneLines(dir)).toHaveLength(2)
  expect(goneLines(dir)[1]).toMatchObject({
    level: 'error',
    process: 'Utility',
    name: 'Network Service',
    reason: 'abnormal-exit',
    exitCode: 1,
  })

  // Every way of not exiting cleanly is a line, with its own reason and exit code, however odd.
  const others: Array<[string, string, number]> = [
    ['Zygote', 'killed', 9],
    ['Sandbox helper', 'oom', -1073741571],
    ['Utility', 'launch-failed', 0],
    ['GPU', 'integrity-failure', 4_294_967_295],
  ]
  for (const [type, reason, exitCode] of others) app.childGone({ type, reason, exitCode })
  expect(
    goneLines(dir)
      .slice(2)
      .map((r) => [r['process'], r['reason'], r['exitCode']]),
  ).toEqual(others)

  // A clean exit is not a failure: no line, whatever the kind of process.
  const before = goneLines(dir).length
  app.childGone({ type: 'GPU', reason: 'clean-exit', exitCode: 0 })
  app.childGone({ type: 'Utility', reason: 'clean-exit', exitCode: 0, name: 'Audio Service' })
  expect(goneLines(dir)).toHaveLength(before)

  // The line is a line like the others: version, pid, time with its zone.
  expect(gpu).toMatchObject({ v: 1, ver: '0.0.0', pid: 4242 })
  expect(gpu?.t).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/u)
})

it('error-logs 验收 8: a crashed renderer is logged as the renderer with its reason and exit code, a clean one is not', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)

  app.renderGone({ reason: 'crashed', exitCode: 11 })
  app.renderGone({ reason: 'killed', exitCode: 9 })
  app.renderGone({ reason: 'oom', exitCode: -536870904 })
  expect(goneLines(dir).map((r) => [r.level, r['process'], r['reason'], r['exitCode']])).toEqual([
    ['error', 'renderer', 'crashed', 11],
    ['error', 'renderer', 'killed', 9],
    ['error', 'renderer', 'oom', -536870904],
  ])
  // A renderer carries no `name`.
  expect(goneLines(dir)[0]?.['name']).toBeUndefined()

  // A renderer that left cleanly (its window was closed, say) is not a line.
  app.renderGone({ reason: 'clean-exit', exitCode: 0 })
  expect(goneLines(dir)).toHaveLength(3)
})

it('error-logs 验收 8: the two events do not share a reading: a renderer line and a child line each come from their own event', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  // The same details through the other event: the renderer's has no `type`, so what is logged for
  // it as a child would have no process at all; it must be the event that decides who went.
  app.renderGone({ reason: 'crashed', exitCode: 7 })
  app.childGone({ type: 'GPU', reason: 'crashed', exitCode: 7 })
  expect(goneLines(dir).map((r) => r['process'])).toEqual(['renderer', 'GPU'])
})

it('error-logs 验收 8: process exits are not capped like other sources: a storm of them is every one of them', () => {
  // Spec §限量: `process.gone` is one of the nine kinds that are never capped.
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  for (let i = 0; i < 150; i += 1)
    app.childGone({ type: 'Utility', reason: 'crashed', exitCode: i })
  expect(goneLines(dir)).toHaveLength(150)
  expect(readRecords(join(dir, 'main.jsonl')).filter((r) => r.event === 'log.dropped')).toEqual([])
})

// ---- details Electron does not send, and what is logged for them ---------------------------------------

/** The `process.gone` lines of a log, as [process, reason, exitCode, name]. */
const gone = (dir: string) =>
  goneLines(dir).map((r) => [r['process'], r['reason'], r['exitCode'], r['name']])

// spec 没逐字规定，钉住现有做法：an exit code that is not an integer is logged as -1.
it('error-logs 验收 8: an exit code that is not an integer is logged as -1, from a child and from a renderer', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  const odd: unknown[] = [undefined, 1.5, '9', Number.NaN, null]
  for (const exitCode of odd) {
    app.childGoneRaw({ type: 'GPU', reason: 'crashed', exitCode })
    app.renderGoneRaw({ reason: 'crashed', exitCode })
  }
  expect(gone(dir)).toEqual(
    odd.flatMap(() => [
      ['GPU', 'crashed', -1, undefined],
      ['renderer', 'crashed', -1, undefined],
    ]),
  )
  // An integer is kept as it is, 0 and negative ones included.
  app.childGoneRaw({ type: 'GPU', reason: 'crashed', exitCode: 0 })
  app.childGoneRaw({ type: 'GPU', reason: 'crashed', exitCode: -7 })
  expect(gone(dir).slice(-2)).toEqual([
    ['GPU', 'crashed', 0, undefined],
    ['GPU', 'crashed', -7, undefined],
  ])
})

// spec 没逐字规定，钉住现有做法：a process that went away with no reason given is still a line, reason `unknown`.
it('error-logs 验收 8: a process that went away without a reason is still logged, with the reason unknown', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  app.childGoneRaw({ type: 'Utility', exitCode: 3 })
  app.renderGoneRaw({ exitCode: 4 })
  app.childGoneRaw({ type: 'GPU', reason: 7, exitCode: 5 })
  app.childGoneRaw({ type: 'GPU', reason: null, exitCode: 6 })
  expect(gone(dir)).toEqual([
    ['Utility', 'unknown', 3, undefined],
    ['renderer', 'unknown', 4, undefined],
    ['GPU', 'unknown', 5, undefined],
    ['GPU', 'unknown', 6, undefined],
  ])
  // It is a line at error level like the others, not a quiet one.
  expect(goneLines(dir).map((r) => r.level)).toEqual(['error', 'error', 'error', 'error'])
})

// spec 没逐字规定，钉住现有做法：an empty string is no text, so it is `unknown` or left out.
it('error-logs 验收 8: an empty reason is logged as unknown, and an empty type or name is no type or name', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  app.childGoneRaw({ type: 'GPU', reason: '', exitCode: 1 })
  app.renderGoneRaw({ reason: '', exitCode: 2 })
  app.childGoneRaw({ type: '', reason: 'crashed', exitCode: 3 })
  app.childGoneRaw({ type: 'Utility', reason: 'crashed', exitCode: 4, name: '' })
  expect(gone(dir)).toEqual([
    ['GPU', 'unknown', 1, undefined],
    ['renderer', 'unknown', 2, undefined],
    ['unknown', 'crashed', 3, undefined],
    ['Utility', 'crashed', 4, undefined],
  ])
  // No `name` key at all, not an empty one.
  expect(goneLines(dir).every((r) => !('name' in r))).toBe(true)
})

// spec 没逐字规定，钉住现有做法：a child with no usable type is logged as `process: 'unknown'`.
it('error-logs 验收 8: a child that gives no type is logged as the process unknown, whatever else it gives', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  app.childGoneRaw({ reason: 'crashed', exitCode: 1 })
  app.childGoneRaw({ type: 42, reason: 'killed', exitCode: 9 })
  app.childGoneRaw(null)
  app.childGoneRaw(undefined)
  app.childGoneRaw('crashed')
  expect(gone(dir)).toEqual([
    ['unknown', 'crashed', 1, undefined],
    ['unknown', 'killed', 9, undefined],
    ['unknown', 'unknown', -1, undefined],
    ['unknown', 'unknown', -1, undefined],
    ['unknown', 'unknown', -1, undefined],
  ])
})

// spec 没逐字规定，钉住现有做法：the listeners never throw (the code's own words), whatever the details do when read.
it('error-logs 验收 8: details that throw when they are read do not make a listener throw', () => {
  const { log, dir } = openLog({ packaged: true })
  const app = new FakeApp()
  watchProcessExits(app, log)
  const typeThrows = {
    get type(): string {
      throw new Error('E2E_TYPE_GETTER')
    },
    reason: 'crashed',
    exitCode: 5,
  }
  expect(() => app.childGoneRaw(typeThrows)).not.toThrow()
  // The type is not known, the rest of what Electron said is still a line.
  expect(gone(dir)).toEqual([['unknown', 'crashed', 5, undefined]])

  const reasonThrows = {
    type: 'GPU',
    get reason(): string {
      throw new Error('E2E_REASON_GETTER')
    },
    exitCode: 6,
  }
  expect(() => app.childGoneRaw(reasonThrows)).not.toThrow()
  expect(() => app.renderGoneRaw(reasonThrows)).not.toThrow()
  // Nothing can be said of those, and nothing is.
  expect(gone(dir)).toHaveLength(1)
})
