/**
 * The approval card above the composer (stream-progress §审批卡的位置与排队): in `ComposerSlots`, one
 * at a time, nothing for the batch's later calls, over the approval mode's strips, with no 「正在连接」
 * meanwhile; answered, the focus goes back to the message box. The card itself is 02's, mocked here.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { composerSlot } from '../src/renderer/src/lib/composer-slots.js'
import type { Part } from '../src/renderer/src/runtime/thread-model.js'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import { ComposerSlots } from '../src/renderer/src/components/composer/ComposerSlots.tsx'
import { serverView } from './support/mcp-view.js'

const scene = vi.hoisted(() => ({
  snapshot: {} as Record<string, unknown>,
  servers: [] as unknown[],
  respond: [] as string[],
  focused: 0,
  card: null as null | {
    since: number | null
    onRespond: (decision: 'allow' | 'deny') => void
  },
}))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionStore: () => ({
    sessionId: 'session-1',
    respond: async (decision: string) => {
      scene.respond.push(decision)
    },
    answerQuestion: () => undefined,
  }),
  useSessionSnapshot: () => scene.snapshot,
}))
vi.mock('../src/renderer/src/runtime/mcp-store', () => ({
  useMcp: () => ({ servers: scene.servers }),
}))
vi.mock('../src/renderer/src/runtime/session-ui', async (original) => ({
  ...(await original<object>()),
  composerInput: () => ({
    focus: () => {
      scene.focused += 1
    },
  }),
}))
vi.mock('../src/renderer/src/components/thread/ApprovalCard', async (original) => ({
  ...(await original<object>()),
  ApprovalCard: (props: {
    readonly toolName: string
    readonly input: object
    readonly since: number | null
    readonly onRespond: (decision: 'allow' | 'deny') => void
  }) => {
    scene.card = props
    return createElement('div', {
      'data-testid': 'approval-card',
      'data-tool': props.toolName,
      'data-input': JSON.stringify(props.input),
    })
  },
}))
vi.mock('../src/renderer/src/components/composer/ComposerBanner', () => ({
  ComposerBanner: () => createElement('div', { 'data-testid': 'banner' }),
}))
vi.mock('../src/renderer/src/components/composer/AskWidget', () => ({
  AskWidget: () => createElement('div', { 'data-testid': 'ask-widget' }),
}))
vi.mock('../src/renderer/src/components/composer/ConnectorStatusNotice', () => ({
  ConnectorStatusNotice: (props: { readonly name: string }) =>
    createElement('div', { 'data-testid': 'connecting' }, props.name),
}))

const bash = (callKey: string, command: string): Part => ({
  kind: 'tool',
  callKey,
  name: 'Bash',
  input: { command },
  outcome: null,
  run: 1,
  seenAt: null,
})
const reply = (...parts: Part[]) => ({
  id: 'm1',
  role: 'assistant',
  parts,
  status: 'complete',
  runId: null,
  createdAt: 0,
})
function waitingOn(callKey: string, sessionId = 'session-1', anchorCallKey = callKey) {
  return {
    waitKind: 'approval',
    callKey,
    anchorCallKey,
    card: { sessionId, requestId: 'r1', facts: {} },
  }
}
function snapshot(over: Record<string, unknown>): void {
  scene.snapshot = {
    pending: null,
    pendingCall: null,
    pendingSince: 0,
    model: { turns: [reply(bash('a', 'rm -rf build'), bash('b', 'rm -rf dist'))] },
    ...over,
  }
}
const draw = (): string => renderToStaticMarkup(createElement(ComposerSlots))
const count = (html: string, id: string): number => html.split(`data-testid="${id}"`).length - 1

beforeEach(() => {
  scene.servers = []
  scene.respond = []
  scene.focused = 0
  scene.card = null
})

describe('stream-progress 验收 12: 卡在输入框正上方，高度有上限', () => {
  it('draws the waiting call’s card in the slot above the composer, as high as half the window at most', () => {
    snapshot({ pending: waitingOn('a') })
    const html = draw()
    expect(html).toMatch(/data-testid="approval-card" data-tool="Bash"/)
    expect(html).toContain('data-input="{&quot;command&quot;:&quot;rm -rf build&quot;}"')
    // The outer box caps the height and scrolls inside; the button row stays at its bottom.
    expect(html).toMatch(
      /data-testid="composer-card" class="[^"]*max-h-\[50vh\][^"]*overflow-y-auto/,
    )
    expect(html).toMatch(
      /data-testid="composer-card" class="[^"]*\[&amp;&gt;fieldset&gt;\*:last-child\]:sticky \[&amp;&gt;fieldset&gt;\*:last-child\]:bottom-0 /,
    )
  })

  it('draws a subtask’s card here too, about the subtask’s own call', () => {
    snapshot({
      pending: waitingOn('child:1', 'child-session', 'a'),
      pendingCall: { name: 'Bash', input: { command: 'ls -la' } },
    })
    const html = draw()
    expect(html).toContain('data-input="{&quot;command&quot;:&quot;ls -la&quot;}"')
    // Until the subtask's call is known, there is nothing to show.
    snapshot({ pending: waitingOn('child:1', 'child-session', 'a') })
    expect(count(draw(), 'approval-card')).toBe(0)
  })
})

describe('stream-progress 验收 14: 换卡防抖', () => {
  it('counts the card’s click guard from when this card showed, not from some fixed time', () => {
    snapshot({ pending: waitingOn('a'), pendingSince: 1234 })
    draw()
    expect(scene.card?.since).toBe(1234)
  })
})

describe('stream-progress 验收 13: 一次只出一张，后面的不显示', () => {
  it('shows one card and nothing of the calls that wait their turn after it', () => {
    snapshot({ pending: waitingOn('a') })
    const html = draw()
    expect(count(html, 'approval-card')).toBe(1)
    expect(html).not.toContain('approval-queued')
    expect(html).not.toContain('rm -rf dist')
  })

  it('draws the same box with 0, 1 or 3 calls queued behind the card', () => {
    const drawn = [0, 1, 3].map((queued) => {
      const calls = Array.from({ length: queued }, (_, i) => bash(`q${i}`, `rm -rf out${i}`))
      snapshot({
        pending: waitingOn('a'),
        model: { turns: [reply(bash('a', 'rm -rf build'), ...calls)] },
      })
      return draw()
    })
    expect(new Set(drawn).size).toBe(1)
  })
})

function connecting() {
  const server = serverView()
  server.status = { ...server.status, phase: 'connecting', firstConnect: true }
  return server
}

describe('stream-progress 验收 27: 先后，有卡时没有「正在连接」', () => {
  it('puts the card over the approval mode’s strips', () => {
    snapshot({ pending: waitingOn('a') })
    const html = draw()
    expect(count(html, 'approval-card')).toBe(1)
    expect(html.indexOf('approval-card')).toBeLessThan(html.indexOf('data-testid="banner"'))
  })

  it('question-cards 验收 2 · keeps the connecting line away while a card waits, as while a question does', () => {
    scene.servers = [connecting()]
    snapshot({ pending: waitingOn('a') })
    expect(count(draw(), 'connecting')).toBe(0)
    snapshot({})
    expect(count(draw(), 'connecting')).toBe(1)
    expect(composerSlot('approval', [connecting()])).toEqual({ kind: 'approval' })
    expect(composerSlot('question', [connecting()])).toBeNull()
    expect(composerSlot(null, [connecting()])).toEqual({ kind: 'connecting', name: 'Notes' })
  })

  it('question-cards 验收 1、2 · no question copy, approval or connecting line', () => {
    scene.servers = [connecting()]
    snapshot({
      pending: { waitKind: 'question', callKey: 'q', requestId: 'r9' },
      model: {
        turns: [
          reply({
            kind: 'tool',
            callKey: 'q',
            name: 'AskUserQuestion',
            input: {
              questions: [{ question: 'Which?', options: [{ label: 'A' }, { label: 'B' }] }],
            },
            outcome: null,
            run: 1,
            seenAt: null,
          }),
        ],
      },
    })
    const html = draw()
    expect(count(html, 'ask-widget')).toBe(0)
    expect(count(html, 'connecting')).toBe(0)
    expect(count(html, 'approval-card')).toBe(0)
  })
})

describe('stream-progress 验收 28: 答完焦点回输入框', () => {
  it('answers through the store and puts the focus in the message box', () => {
    snapshot({ pending: waitingOn('a') })
    draw()
    scene.card?.onRespond('allow')
    expect(scene.respond).toEqual(['allow'])
    expect(scene.focused).toBe(1)
  })
})
