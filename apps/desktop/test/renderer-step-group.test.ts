/**
 * A step group as drawn (stream-progress §步骤组; 验收 2, 7, 8, 9, 10, 17, 22, 24): its line in each
 * state, its rows when open, the receipts under it and the card a waiting step holds. Static markup
 * with the real translations; which group and row are open is set through the thread's context,
 * and clicking is e2e's.
 */
import { toolOutcomeViewSchema } from '@tenon-app/contracts'
import type { ToolOutcomeViewContract } from '@tenon-app/contracts'
import type { i18n as I18n } from 'i18next'
import { cloneElement, createElement, isValidElement } from 'react'
import type { Context, ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import type { Step, StepGroup, StepStatus } from '../src/renderer/src/lib/step-groups.js'
import { CLOSED, toggleGroup, toggleRow } from '../src/renderer/src/lib/step-open.js'
import type { StepOpenState } from '../src/renderer/src/lib/step-open.js'
import type { ToolPart } from '../src/renderer/src/runtime/thread-model.js'

const NOW = 1_000_000
const context = vi.hoisted(() => ({
  pending: null as unknown,
  runSince: null as number | null,
}))

function passthrough({ children }: { children?: ReactNode }) {
  return createElement('div', null, children)
}
vi.mock('@base-ui/react/tooltip', () => ({
  Tooltip: {
    Root: passthrough,
    Portal: passthrough,
    Positioner: passthrough,
    Trigger: ({ render, children, ...props }: { render?: ReactNode; children?: ReactNode }) =>
      isValidElement<{ children?: ReactNode }>(render)
        ? cloneElement(render, props, children ?? render.props.children)
        : createElement('span', props, children),
    Popup: ({ children, ...props }: { children?: ReactNode }) =>
      createElement('div', props, children),
    Arrow: (props: object) => createElement('span', props),
  },
}))
vi.mock('@assistant-ui/react', () => ({ useAui: () => ({}), useAuiState: () => undefined }))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionStore: () => ({ sessionId: 'session-1' }),
  useSessionSnapshot: () => ({
    pending: context.pending,
    pendingCall: null,
    pendingSince: 0,
    runSince: context.runSince,
    facts: { profile: 'cowork' },
    answered: new Map(),
    answeredHosts: new Map(),
    asked: new Map(),
    model: { turns: [] },
  }),
}))
vi.mock('../src/renderer/src/runtime/mcp-store', () => ({ useMcp: () => ({ servers: [] }) }))
vi.mock('../src/renderer/src/runtime/SnapshotProvider', () => ({
  useSnapshotRounds: () => ({ sessionId: 'session-1', data: null, refresh: async () => null }),
}))
vi.mock('../src/renderer/src/runtime/clock', () => ({ useSecondNow: () => NOW }))
vi.mock('../src/renderer/src/components/thread/ApprovalCard', async (original) => ({
  ...(await original<object>()),
  ApprovalCard: () => createElement('div', { 'data-testid': 'approval-card' }),
}))

// A path tsc does not follow: it builds tests without JSX.
const stepGroupPath = '../src/renderer/src/components/thread/StepGroup.tsx'
const { StepGroup: StepGroupView, StepGroupsContext } = (await import(stepGroupPath)) as {
  readonly StepGroup: (props: { readonly group: StepGroup }) => ReactElement | null
  readonly StepGroupsContext: Context<unknown>
}

function view(over: Partial<ToolOutcomeViewContract> = {}): ToolOutcomeViewContract {
  return toolOutcomeViewSchema.parse({
    effect: 'read',
    state: 'completed',
    source: null,
    isError: false,
    output: '',
    ...over,
  })
}
const OK = view()
const BLOCKED = view({ state: 'not-run', source: 'policy', isError: true })

function call(
  callKey: string,
  status: StepStatus,
  command = 'pnpm test',
  outcome: ToolOutcomeViewContract | null = status === 'done' ? OK : null,
): Step {
  const part: ToolPart = {
    kind: 'tool',
    callKey,
    name: 'Bash',
    input: { command },
    outcome,
    run: 1,
    seenAt: null,
  }
  return { kind: 'tool', part, status }
}
const read = (callKey: string): Step => ({
  kind: 'tool',
  part: {
    kind: 'tool',
    callKey,
    name: 'Read',
    input: { file_path: `/src/${callKey}.ts` },
    outcome: OK,
    run: 1,
    seenAt: null,
  },
  status: 'done',
})
const thought = (key: string, seconds: number | null): Step => ({
  kind: 'thinking',
  part: {
    kind: 'thinking',
    text: 'First sentence. Then more.',
    startedAt: seconds === null ? null : 0,
    endedAt: seconds === null ? null : seconds * 1000,
  },
  key,
})
function group(
  state: StepGroup['state'],
  steps: Step[],
  startedAt: number | null = null,
): StepGroup {
  const first = steps[0]
  return {
    key: first === undefined ? 'g' : first.kind === 'tool' ? first.part.callKey : first.key,
    firstTurnId: 'm1',
    steps,
    state,
    startedAt,
  }
}

let zh: I18n
beforeAll(async () => {
  zh = await createI18n('zh-CN', () => {})
})

function draw(g: StepGroup, open: StepOpenState = CLOSED): string {
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n: zh },
      createElement(
        StepGroupsContext,
        { value: { groups: [g], open, setOpen: () => undefined } },
        createElement(StepGroupView, { group: g }),
      ),
    ),
  )
}
const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
/** The text of the first element carrying this test id. */
function testid(html: string, id: string): string | null {
  const at = html.indexOf(`data-testid="${id}"`)
  if (at < 0) return null
  const start = html.lastIndexOf('<', at)
  const tag = /^<(\w+)/.exec(html.slice(start))?.[1] as string
  let depth = 0
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g')
  re.lastIndex = start
  for (let m = re.exec(html); m !== null; m = re.exec(html)) {
    depth += m[1] === '/' ? -1 : 1
    if (depth === 0) return text(html.slice(start, m.index + m[0].length))
  }
  return null
}
const count = (html: string, id: string): number => html.split(`data-testid="${id}"`).length - 1

describe('stream-progress 验收 2: 进行中', () => {
  it('says the call going now, with the seconds since the group began from 8 on', () => {
    const g = group('running', [read('a'), call('b', 'running')], NOW - 12_000)
    const html = draw(g)
    expect(testid(html, 'step-group-line')).toBe('运行 pnpm test12 秒')
    expect(html).toContain('animate-ebb')
    expect(count(html, 'tool-row')).toBe(0)
    const early = draw(group('running', [read('a'), call('b', 'running')], NOW - 7_999))
    expect(early).not.toContain('step-group-seconds')
  })

  it('counts from the Run’s start when the group’s first step came in an earlier Run', () => {
    context.runSince = NOW - 9_000
    const html = draw(group('running', [read('a'), call('b', 'running')], null))
    context.runSince = null
    expect(testid(html, 'step-group-seconds')).toBe('9 秒')
  })

  it('says 「失败：」 with the failed call until the next call comes, a blocked one does not', () => {
    const failed = call('b', 'failed', 'pnpm test', view({ isError: true }))
    expect(
      testid(draw(group('running', [read('a'), failed, thought('m1:2', 1)])), 'step-group-line'),
    ).toBe('失败：运行 pnpm test')
    const blocked = call('b', 'blocked', 'pnpm test', BLOCKED)
    expect(testid(draw(group('running', [read('a'), blocked])), 'step-group-line')).toBe('思考中…')
  })

  it('draws a lone call in progress as its own row, with the dot and the seconds', () => {
    const html = draw(group('running', [call('a', 'running')], NOW - 10_000))
    expect(count(html, 'step-group-line')).toBe(0)
    expect(testid(html, 'tool-row-line')).toBe('运行 pnpm test进行中…10 秒')
    expect(html).toContain('step-group-dot')
  })

  it('keeps a batch with a queued call a group, its open row open as the next one waits', () => {
    // After 「允许」 the first call runs while the second is queued, then the second gets its card:
    // one shape throughout, so the row opened on the first stays open (§步骤组「排队的步骤」).
    const running = group('running', [read('a'), call('b', 'queued')], NOW)
    const open = toggleRow(toggleGroup(CLOSED, running), running, 'a')
    const html = draw(running, open)
    expect(count(html, 'step-group-line')).toBe(1)
    expect(count(html, 'tool-row')).toBe(1)
    expect(count(html, 'tool-row-details')).toBe(1)
    const waiting = group('waiting', [read('a'), call('b', 'waiting')])
    expect(count(draw(waiting, open), 'tool-row-details')).toBe(1)
  })
})

describe('stream-progress 验收 24: 等你处理', () => {
  const waiting = group('waiting', [
    call('a', 'waiting', 'rm -rf build'),
    call('b', 'queued', 'rm -rf dist'),
    call('c', 'queued', 'rm -rf out'),
  ])

  it('reads 「需要你处理」 by a still amber dot, with no seconds', () => {
    const html = draw(waiting)
    expect(testid(html, 'step-group-line')).toBe('需要你处理')
    expect(html).toContain('bg-fill-warning')
    expect(html).not.toContain('animate-ebb')
    expect(html).not.toContain('step-group-seconds')
  })

  it('draws no row for a queued call, open or closed, and the card once', () => {
    context.pending = {
      waitKind: 'approval',
      anchorCallKey: 'a',
      callKey: 'a',
      card: { sessionId: 'session-1', requestId: 'r1' },
    }
    const html = draw(waiting, toggleGroup(CLOSED, waiting))
    context.pending = null
    expect(count(html, 'tool-row')).toBe(1)
    expect(text(html)).not.toContain('rm -rf dist')
    expect(count(html, 'approval-card')).toBe(1)
  })
})

describe('stream-progress 验收 7、8、9: 展开、一次一行、思考行', () => {
  const failed = call('b', 'failed', 'pnpm lint', view({ isError: true, output: 'boom' }))
  const g = group('done', [thought('m1:0', 2), read('a'), failed])

  it('opens into a box of closed rows: the thinking for its time, the failed call in red', () => {
    const closed = draw(g)
    expect(closed).toContain('aria-expanded="false"')
    expect(closed).not.toContain('step-group-box')
    const html = draw(g, toggleGroup(CLOSED, g))
    expect(html).toContain('aria-expanded="true"')
    expect(count(html, 'step-group-box')).toBe(1)
    expect(testid(html, 'thinking-row')).toBe('思考了 2 秒')
    expect(html).not.toContain('First sentence')
    expect(html).not.toContain('thinking-block')
    expect(count(html, 'tool-row-details')).toBe(0)
    expect(html).toMatch(/text-text-danger[^>]*>没做成</)
  })

  it('opens one row at a time: the failed one shows its input and its error', () => {
    const html = draw(g, toggleRow(toggleGroup(CLOSED, g), g, 'b'))
    expect(count(html, 'tool-row-details')).toBe(1)
    expect(testid(html, 'tool-row-details')).toContain('command: pnpm lint')
    expect(testid(html, 'tool-row-details')).toContain('boom')
  })

  it('opens a thinking row into its text', () => {
    expect(draw(g, toggleRow(toggleGroup(CLOSED, g), g, 'm1:0'))).toContain('First sentence')
  })
})

describe('stream-progress 验收 10: 回执挂在组行下', () => {
  const g = group('done', [
    read('a'),
    call('b', 'blocked', 'curl one', BLOCKED),
    call('c', 'blocked', 'curl two', BLOCKED),
  ])

  it('shows each receipt under the line, opening with its step’s sentence, open or closed', () => {
    for (const state of [CLOSED, toggleGroup(CLOSED, g)]) {
      const html = draw(g, state)
      expect(count(html, 'blocked-notice')).toBe(2)
      const steps = [...html.matchAll(/data-testid="receipt-step"[^>]*>(.*?)<\/p>/g)].map((m) =>
        text(m[1] as string),
      )
      expect(steps).toEqual(['运行 curl one', '运行 curl two'])
      // Above the box when open.
      const box = html.indexOf('step-group-box')
      expect(box < 0 || html.indexOf('step-receipts') < box).toBe(true)
    }
  })
})

describe('stream-progress 验收 17、22: 小结的字与不可信文本', () => {
  it('writes a refused batch as not run, naming the first', () => {
    const notRun = view({ state: 'not-run', source: 'user-rejected', isError: true })
    const g = group('done', [
      call('a', 'not-run', 'rm x', notRun),
      call('b', 'not-run', 'rm y', notRun),
    ])
    expect(testid(draw(g), 'step-group-summary')).toBe('没执行：运行 rm x，还有 1 步没执行')
  })

  it('keeps a command’s text in its own cut piece, markup as text, and the count whole', () => {
    const failed = view({ isError: true })
    const g = group('done', [
      call('a', 'failed', `<b>x</b>${'y'.repeat(2000)}`, failed),
      call('b', 'not-run', 'z', view({ state: 'not-run', source: 'user-rejected', isError: true })),
    ])
    const html = draw(g)
    expect(html).not.toContain('<b>x</b>')
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(html).toMatch(/data-param="true" title="[^"]*" class="min-w-0 truncate[^"]*"/)
    expect(html).toMatch(/class="shrink-0 whitespace-pre text-text-muted">，1 步没执行</)
  })
})

describe('stream-progress §步骤组: 只有一个调用的组', () => {
  it('draws a lone finished call as its own row, saying what it did', () => {
    const html = draw(group('done', [call('a', 'done')]))
    expect(count(html, 'step-group-line')).toBe(0)
    expect(testid(html, 'tool-row-line')).toBe('运行了 pnpm test')
  })

  it('writes a lone call that did not run as 「没执行：」 with no closure line', () => {
    const notRun = view({ state: 'not-run', source: 'stopped', isError: true })
    const html = draw(group('done', [call('a', 'not-run', 'pnpm test', notRun)]))
    expect(testid(html, 'tool-row-line')).toBe('没执行：运行 pnpm test')
    expect(html).not.toContain('tool-row-closure')
  })

  it('writes a lone call its Run left behind as 「可能已执行」', () => {
    const html = draw(group('done', [call('a', 'uncertain')]))
    expect(testid(html, 'tool-row-line')).toBe('运行 pnpm test可能已执行')
    expect(html).not.toContain('tool-row-closure')
  })
})

describe('stream-progress §步骤组: 回执的放行状态在消息流之上', () => {
  const receiptsPath = '../src/renderer/src/components/thread/receipt-states.tsx'
  const rowPath = '../src/renderer/src/components/thread/ToolRow.tsx'

  it('draws a release done before the group moved to another message as done', async () => {
    const { ReceiptStatesContext } = (await import(receiptsPath)) as {
      readonly ReceiptStatesContext: Context<unknown>
    }
    const { InspectorRelease } = (await import(rowPath)) as {
      readonly InspectorRelease: (props: { readonly callKey: string }) => ReactElement
    }
    const drawn = (states: ReadonlyMap<string, string>, callKey: string): string =>
      renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n: zh },
          createElement(
            ReceiptStatesContext,
            { value: { states, set: () => undefined } },
            createElement(InspectorRelease, { callKey }),
          ),
        ),
      )
    const kept = new Map([['inspector:a', 'released']])
    // Remounted wherever the group is now drawn, the receipt reads the release by its call.
    expect(text(drawn(kept, 'a'))).toContain('已放行')
    expect(drawn(kept, 'a')).toMatch(/data-testid="receipt-allow-once"[^>]*disabled/)
    expect(text(drawn(kept, 'b'))).toContain('允许这一次')
  })
})
