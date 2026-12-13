/**
 * The wait line (stream-progress §状态行「等待行」, 验收 3): a Run going and nothing of this round
 * drawn yet → a dot and the rotating word, the seconds from 8 s on; a screen reader hears one 「思考中」
 * that never changes. A group in progress or waiting, a thinking block, text being written: no line.
 */
import { createElement } from 'react'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import {
  SECONDS_FROM_S,
  elapsedSeconds,
  shownSeconds,
  waitingLineOf,
} from '../src/renderer/src/lib/status-line.js'
import { ThinkingWords } from '../src/renderer/src/lib/thinking-words.js'
import type { Part, ToolPart, Turn } from '../src/renderer/src/runtime/thread-model.js'
// A literal specifier, so that `vitest related` reaches this file; the test project sets no `--jsx`,
// so the type check does not resolve a .tsx module (as in session-basics-error-views.test.ts).
// @ts-expect-error TS6142: the module is only rendered, never type-checked from here
import { StatusLine } from '../src/renderer/src/components/thread/StatusLine.tsx'
// @ts-expect-error TS6142: as above
import { StepGroupsContext } from '../src/renderer/src/components/thread/StepGroup.tsx'
// @ts-expect-error TS6142: as above
import { ThinkingWordsContext } from '../src/renderer/src/components/thread/ThinkingWord.tsx'

const scene = vi.hoisted(() => ({
  snapshot: {} as Record<string, unknown>,
  clockReads: 0,
}))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionSnapshot: () => scene.snapshot,
}))
vi.mock('../src/renderer/src/runtime/clock', () => ({
  useSecondNow: () => {
    scene.clockReads += 1
    return 100_000
  },
}))

const NOW = 100_000

function turn(role: Turn['role'], status: Turn['status'], ...parts: Part[]): Turn {
  return { id: `${role}-${String(parts.length)}`, role, parts, status, runId: null, createdAt: 0 }
}
const userTurn = turn('user', 'complete', { kind: 'text', text: 'hi' })
const thinking: Part = { kind: 'thinking', text: 'hm', startedAt: null, endedAt: null }
const text: Part = { kind: 'text', text: 'Answer' }
const tool = (outcome: ToolPart['outcome'] = null): Part => ({
  kind: 'tool',
  callKey: 'run:1:0',
  name: 'Read',
  input: {},
  outcome,
  run: 1,
  seenAt: null,
})

describe('waitingLineOf', () => {
  it('is off while no Run is going, a stopped one still closing included (02 停止与发送)', () => {
    expect(waitingLineOf({ running: false, turns: [userTurn] })).toBe(false)
    expect(
      waitingLineOf({ running: false, turns: [userTurn, turn('assistant', 'running', text)] }),
    ).toBe(false)
  })

  it('is on until something of this round comes back', () => {
    expect(waitingLineOf({ running: true, turns: [] })).toBe(true)
    expect(waitingLineOf({ running: true, turns: [userTurn] })).toBe(true)
    // A new Run (a resume, 「继续」) has not drawn its reply yet: the old complete one is not it.
    expect(
      waitingLineOf({ running: true, turns: [userTurn, turn('assistant', 'complete', text)] }),
    ).toBe(true)
    expect(waitingLineOf({ running: true, turns: [userTurn, turn('assistant', 'running')] })).toBe(
      true,
    )
  })

  it.each([
    ['a thinking block (its group says it)', thinking],
    ['text being written', text],
    ['a tool call (its group says it)', tool()],
    [
      'a settled tool call (its group goes on)',
      tool({ state: 'completed' } as ToolPart['outcome']),
    ],
  ])('is off once this round has drawn %s', (_, part) => {
    expect(
      waitingLineOf({ running: true, turns: [userTurn, turn('assistant', 'running', part)] }),
    ).toBe(false)
  })
})

describe('the seconds on the wait line', () => {
  it('counts whole seconds from the start of the Run, never below zero, and none before it is heard of', () => {
    expect(elapsedSeconds(NOW - 7_400, NOW)).toBe(7)
    expect(elapsedSeconds(NOW - 999, NOW)).toBe(0)
    expect(elapsedSeconds(NOW + 5_000, NOW)).toBe(0)
    expect(elapsedSeconds(null, NOW)).toBe(0)
  })

  it('shows them from 8 s on', () => {
    expect(SECONDS_FROM_S).toBe(8)
    expect(shownSeconds(0)).toBeNull()
    expect(shownSeconds(7)).toBeNull()
    expect(shownSeconds(8)).toBe(8)
    expect(shownSeconds(72)).toBe(72)
  })
})

/** The line as drawn in zh-CN, its word picked by `random`, with these groups on the page. */
async function drawn(random: () => number, groups: readonly object[] = []): Promise<string> {
  const i18n = await createI18n('zh-CN', () => {})
  const inner: ReactElement = createElement(
    ThinkingWordsContext,
    { value: new ThinkingWords(random) },
    createElement(StatusLine),
  )
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(
        StepGroupsContext,
        { value: { groups, open: { groups: new Set(), rows: new Set() }, setOpen: () => {} } },
        inner,
      ),
    ),
  )
}
const testid = (html: string, id: string): string | null =>
  new RegExp(`data-testid="${id}"[^>]*>([^<]*)<`).exec(html)?.[1] ?? null

describe('StatusLine', () => {
  const snapshot = (over: Record<string, unknown>) => {
    scene.snapshot = {
      running: true,
      runSince: NOW - 7_400,
      pending: null,
      model: { turns: [userTurn] },
      ...over,
    }
  }

  beforeEach(() => {
    scene.clockReads = 0
  })

  it('is a status region with the dot, the window’s current word and one 「思考中」 for a screen reader', async () => {
    snapshot({})
    const html = await drawn(() => 3.5 / 16)
    expect(html).toMatch(/^<output data-testid="status-line"/)
    expect(html).toContain('animate-ebb')
    expect(html).toContain('<span class="sr-only">思考中…</span>')
    expect(html).toMatch(/aria-hidden="true" data-testid="status-phrase">推敲中</)
    expect(testid(html, 'status-elapsed')).toBeNull()
    expect(scene.clockReads).toBeGreaterThan(0)
  })

  it('writes the seconds after the word from 8 s, in minutes and seconds from 60, hidden from a screen reader', async () => {
    snapshot({ runSince: NOW - 8_000 })
    const at8 = await drawn(() => 0)
    expect(at8).toMatch(/aria-hidden="true" data-testid="status-elapsed">8 秒</)
    snapshot({ runSince: NOW - 65_000 })
    expect(testid(await drawn(() => 0), 'status-elapsed')).toBe('1 分 5 秒')
  })

  it.each([
    ['no Run is going', { running: false }],
    [
      'a thinking block is the tail of the reply',
      { model: { turns: [userTurn, turn('assistant', 'running', thinking)] } },
    ],
    ['text is being written', { model: { turns: [userTurn, turn('assistant', 'running', text)] } }],
  ])('is not there, and reads no clock, when %s', async (_, over) => {
    snapshot(over)
    expect(await drawn(() => 0)).toBe('')
    expect(scene.clockReads).toBe(0)
  })
})

const group = (state: string) => ({
  key: 'g',
  firstTurnId: 'm1',
  steps: [],
  state,
  startedAt: null,
})

describe('stream-progress 验收 2: 组在进行中或等卡时不出状态行', () => {
  it.each(['running', 'waiting'])('leaves the progress to a %s group’s own line', async (state) => {
    scene.snapshot = {
      running: true,
      runSince: 90_000,
      pending: null,
      model: { turns: [userTurn] },
    }
    expect(await drawn(() => 0, [group(state)])).toBe('')
    expect(await drawn(() => 0, [group('done')])).toContain('data-testid="status-line"')
  })
})
