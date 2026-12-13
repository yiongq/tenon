/**
 * The line under the latest turn while a Run is going (components.md `StatusLine`): which words,
 * from what the window already knows — `run.state` and the thread — and when there is no line at
 * all. No kernel event is read that does not already exist.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import {
  ELAPSED_FROM_S,
  PHRASE_EVERY_S,
  THINKING_PHRASES,
  elapsedSeconds,
  shownSeconds,
  statusLineOf,
  thinkingPhrase,
} from '../src/renderer/src/lib/status-line.js'
import type { StatusLineInput } from '../src/renderer/src/lib/status-line.js'
import type { Part, ToolPart, Turn } from '../src/renderer/src/runtime/thread-model.js'
// A literal specifier, so that `vitest related` reaches this file; the test project sets no `--jsx`,
// so the type check does not resolve a .tsx module (as in session-basics-error-views.test.ts).
// @ts-expect-error TS6142: the module is only rendered, never type-checked from here
import { StatusLine } from '../src/renderer/src/components/thread/StatusLine.tsx'
// @ts-expect-error TS6142: as above
import { StepGroupsContext } from '../src/renderer/src/components/thread/StepGroup.tsx'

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

function running(over: Partial<StatusLineInput> & Pick<StatusLineInput, 'turns'>): StatusLineInput {
  return { running: true, since: NOW - 7_400, now: NOW, ...over }
}

describe('statusLineOf', () => {
  it('says nothing while no Run is going', () => {
    expect(
      statusLineOf({
        running: false,
        turns: [userTurn, turn('assistant', 'complete', text)],
        since: null,
        now: NOW,
      }),
    ).toBeNull()
  })

  it('says 思考中 until something comes back: the user message is last', () => {
    expect(statusLineOf(running({ turns: [userTurn] }))).toEqual({ kind: 'thinking' })
    expect(statusLineOf(running({ turns: [] }))).toEqual({ kind: 'thinking' })
    // A new Run (a resume, 「继续」) has not drawn its reply yet: the old complete one is not it.
    expect(
      statusLineOf(running({ turns: [userTurn, turn('assistant', 'complete', text)] })),
    ).toEqual({ kind: 'thinking' })
  })

  it('steps aside while a thinking block is the tail: the block says 「思考中」 itself', () => {
    expect(
      statusLineOf(running({ turns: [userTurn, turn('assistant', 'running', thinking)] })),
    ).toBeNull()
    // Once text follows the thinking, the line is back.
    expect(
      statusLineOf(running({ turns: [userTurn, turn('assistant', 'running', thinking, text)] })),
    ).toEqual({ kind: 'writing' })
  })

  it('says 正在干活 while a command approved on its card runs, before the new Run has written anything', () => {
    // The reply that asked ended when it paused; the answer started a new Run, which runs the call.
    const asked = turn('assistant', 'complete', text, tool())
    expect(statusLineOf(running({ turns: [userTurn, asked] }))).toEqual({
      kind: 'working',
      seconds: 7,
    })
    // Not while the call still waits on its card (a sub-agent's card keeps the Run going).
    expect(statusLineOf(running({ turns: [userTurn, asked], waitingOn: ['run:1:0'] }))).toEqual({
      kind: 'thinking',
    })
    // Settled, it is no longer work in progress.
    const settled = turn(
      'assistant',
      'complete',
      tool({ state: 'completed' } as ToolPart['outcome']),
    )
    expect(statusLineOf(running({ turns: [userTurn, settled] }))).toEqual({ kind: 'thinking' })
  })

  it('says 撰写中 while text is the latest thing', () => {
    expect(
      statusLineOf(running({ turns: [userTurn, turn('assistant', 'running', thinking, text)] })),
    ).toEqual({ kind: 'writing' })
  })

  it('says 正在干活 with the seconds since the Run began while a tool call is the latest thing', () => {
    const calling = [userTurn, turn('assistant', 'running', text, tool())]
    expect(statusLineOf(running({ turns: calling }))).toEqual({ kind: 'working', seconds: 7 })
    // The model's next step after a result is still work, not thinking.
    const answered = tool({ state: 'completed' } as ToolPart['outcome'])
    expect(
      statusLineOf(
        running({ turns: [userTurn, turn('assistant', 'running', answered)], now: NOW + 3_000 }),
      ),
    ).toEqual({ kind: 'working', seconds: 10 })
  })

  it('counts no negative or missing seconds', () => {
    const calling = [userTurn, turn('assistant', 'running', tool())]
    expect(statusLineOf(running({ turns: calling, since: null }))).toEqual({
      kind: 'working',
      seconds: 0,
    })
    expect(statusLineOf(running({ turns: calling, since: NOW + 5_000 }))).toEqual({
      kind: 'working',
      seconds: 0,
    })
  })

  it('says nothing once stopped, while the Run is still closing: no copy of its own (02 停止与发送)', () => {
    expect(
      statusLineOf({
        running: false,
        turns: [userTurn, turn('assistant', 'running', text)],
        since: NOW - 4_000,
        now: NOW,
      }),
    ).toBeNull()
  })
})

describe('the wait before the first word', () => {
  it('counts whole seconds from the start of the Run, never below zero, and none before it is heard of', () => {
    expect(elapsedSeconds(NOW - 7_400, NOW)).toBe(7)
    expect(elapsedSeconds(NOW - 999, NOW)).toBe(0)
    expect(elapsedSeconds(NOW + 5_000, NOW)).toBe(0)
    expect(elapsedSeconds(null, NOW)).toBe(0)
  })

  it('goes through the phrases a new one every 8 s, the first being the word the line always had, and starts over after the last', () => {
    expect(PHRASE_EVERY_S).toBe(8)
    expect(THINKING_PHRASES[0]).toBe('status.thinking')
    expect(thinkingPhrase(0)).toBe(THINKING_PHRASES[0])
    expect(thinkingPhrase(7)).toBe(THINKING_PHRASES[0])
    expect(thinkingPhrase(8)).toBe(THINKING_PHRASES[1])
    expect(thinkingPhrase(15)).toBe(THINKING_PHRASES[1])
    expect(thinkingPhrase(16)).toBe(THINKING_PHRASES[2])
    expect(thinkingPhrase(8 * (THINKING_PHRASES.length - 1))).toBe(THINKING_PHRASES.at(-1))
    expect(thinkingPhrase(8 * THINKING_PHRASES.length)).toBe(THINKING_PHRASES[0])
    expect(thinkingPhrase(8 * THINKING_PHRASES.length + 8)).toBe(THINKING_PHRASES[1])
    // A clock that went backwards still reads a phrase.
    expect(thinkingPhrase(-3)).toBe(THINKING_PHRASES[0])
  })

  it('has every phrase in both catalogues, all different, in plain words', async () => {
    expect(THINKING_PHRASES.length).toBeGreaterThanOrEqual(4)
    for (const lng of ['zh-CN', 'en'] as const) {
      // oxlint-disable-next-line no-await-in-loop -- two instances, built one after the other
      const { t } = await createI18n(lng, () => {})
      const words = THINKING_PHRASES.map((key) => t(key))
      expect(new Set(words).size).toBe(words.length)
      for (const word of words) expect(word).toMatch(/^\S.*…$/u)
    }
  })

  it('shows seconds on 正在干活 from the start, on 思考中 from the fifth, and never on 撰写中', () => {
    expect(ELAPSED_FROM_S).toBe(5)
    expect(shownSeconds({ kind: 'working', seconds: 0 }, 0)).toBe(0)
    expect(shownSeconds({ kind: 'working', seconds: 12 }, 12)).toBe(12)
    expect(shownSeconds({ kind: 'thinking' }, 0)).toBeNull()
    expect(shownSeconds({ kind: 'thinking' }, 4)).toBeNull()
    expect(shownSeconds({ kind: 'thinking' }, 5)).toBe(5)
    expect(shownSeconds({ kind: 'thinking' }, 72)).toBe(72)
    expect(shownSeconds({ kind: 'writing' }, 30)).toBeNull()
  })
})

const statusLineHtml = async (): Promise<string> => {
  const i18n = await createI18n('en', () => {})
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(StatusLine)))
}

describe('StatusLine and the one-second clock', () => {
  const snapshot = (over: Record<string, unknown>) => {
    scene.snapshot = { running: true, runSince: 90_000, pending: null, ...over }
  }

  beforeEach(() => {
    scene.clockReads = 0
  })

  it('reads the clock when a line is shown', async () => {
    snapshot({ model: { turns: [userTurn] } })
    expect(await statusLineHtml()).toContain('data-testid="status-line"')
    expect(scene.clockReads).toBeGreaterThan(0)
  })

  it.each([
    ['no Run is going', { running: false, model: { turns: [userTurn] } }],
    [
      'a thinking block is the tail of the reply',
      { model: { turns: [userTurn, turn('assistant', 'running', thinking)] } },
    ],
  ])('does not read the clock when there is no line: %s', async (_, over) => {
    snapshot(over)
    expect(await statusLineHtml()).toBe('')
    expect(scene.clockReads).toBe(0)
  })
})

const withGroups = async (state: string): Promise<string> => {
  const i18n = await createI18n('en', () => {})
  const groups = [{ key: 'g', firstTurnId: 'm1', steps: [], state, startedAt: null }]
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(
        StepGroupsContext,
        { value: { groups, open: { groups: new Set(), rows: new Set() }, setOpen: () => {} } },
        createElement(StatusLine),
      ),
    ),
  )
}

describe('stream-progress 验收 2: 组在进行中或等卡时不出状态行', () => {
  it.each(['running', 'waiting'])('leaves the progress to a %s group’s own line', async (state) => {
    scene.snapshot = {
      running: true,
      runSince: 90_000,
      pending: null,
      model: { turns: [userTurn] },
    }
    expect(await withGroups(state)).toBe('')
    expect(await withGroups('done')).toContain('data-testid="status-line"')
  })
})
