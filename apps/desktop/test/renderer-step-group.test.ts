/**
 * A step group as drawn (stream-progress §步骤组; 验收 2, 5, 6, 7, 8, 9, 10, 15, 16, 17, 22, 24, 25): its line in each
 * state, its rows when open, the receipts under it and the card a waiting step holds. Static markup
 * with the real translations; which group and row are open is set through the thread's context,
 * and clicking is e2e's. The session and clock supply pending calls and a fixed time. Tooltip
 * and approval doubles keep their children and tool arguments without mounting the desktop.
 */
import { toolOutcomeViewSchema } from '@tenon-app/contracts'
import type { ToolOutcomeViewContract } from '@tenon-app/contracts'
import type { i18n as I18n } from 'i18next'
import { cloneElement, createElement, isValidElement, useContext } from 'react'
import type { Context, ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import type { Step, StepGroup, StepStatus } from '../src/renderer/src/lib/step-groups.js'
import { CLOSED, toggleGroup, toggleRow } from '../src/renderer/src/lib/step-open.js'
import type { StepOpenState } from '../src/renderer/src/lib/step-open.js'
import { ThinkingWords } from '../src/renderer/src/lib/thinking-words.js'
import type { ToolPart } from '../src/renderer/src/runtime/thread-model.js'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import { ThinkingWordsContext } from '../src/renderer/src/components/thread/ThinkingWord.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as stepGroupModule from '../src/renderer/src/components/thread/StepGroup.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as receiptsModule from '../src/renderer/src/components/thread/receipt-states.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as rowModule from '../src/renderer/src/components/thread/ToolRow.tsx'

const NOW = 1_000_000
const context = vi.hoisted(() => ({
  pending: null as unknown,
  pendingCall: null as unknown,
  runSince: null as number | null,
  answered: new Map<string, unknown>(),
  answeredHosts: new Map<string, string>(),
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
    pendingCall: context.pendingCall,
    pendingSince: 0,
    runSince: context.runSince,
    facts: { profile: 'cowork' },
    answered: context.answered,
    answeredHosts: context.answeredHosts,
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
  ApprovalCard: (props: { readonly toolName: string; readonly input: object }) =>
    createElement('div', {
      'data-testid': 'approval-card',
      'data-tool': props.toolName,
      'data-input': JSON.stringify(props.input),
    }),
}))

// The test project builds without JSX, so the import above is untyped; these are its types.
const { StepGroup: StepGroupView, StepGroupsContext } = stepGroupModule as {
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

/** The group as drawn; the window's word is the first of the list unless `random` picks another. */
function draw(g: StepGroup, open: StepOpenState = CLOSED, random = () => 0): string {
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n: zh },
      createElement(
        StepGroupsContext,
        { value: { groups: [g], open, setOpen: () => undefined } },
        createElement(
          ThinkingWordsContext,
          { value: new ThinkingWords(random) },
          createElement(StepGroupView, { group: g }),
        ),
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
/** Spaces aside: a gap drawn by the layout in one place is a space in the text in another. */
const flat = (value: string | null) => (value ?? '').replaceAll(/\s+/g, '')
const count = (html: string, id: string): number => html.split(`data-testid="${id}"`).length - 1

describe('stream-progress 验收 2: 进行中', () => {
  it('says the call going now, with the seconds since the group began from 8 on', () => {
    const g = group('running', [read('a'), call('b', 'running')], NOW - 12_000)
    const html = draw(g)
    expect(testid(html, 'step-group-line')).toBe('运行 pnpm test· 12 秒')
    expect(html).toContain('animate-ebb')
    expect(count(html, 'tool-row')).toBe(0)
    const early = draw(group('running', [read('a'), call('b', 'running')], NOW - 7_999))
    expect(early).not.toContain('step-group-seconds')
  })

  it('counts from the Run’s start when the group’s first step came in an earlier Run', () => {
    context.runSince = NOW - 9_000
    const html = draw(group('running', [read('a'), call('b', 'running')], null))
    context.runSince = null
    expect(testid(html, 'step-group-seconds')).toBe('· 9 秒')
  })

  it('says 「失败：」 with the failed call until the next call comes, a blocked one does not', () => {
    const failed = call('b', 'failed', 'pnpm test', view({ isError: true }))
    expect(
      testid(draw(group('running', [read('a'), failed, thought('m1:2', 1)])), 'step-group-line'),
    ).toBe('失败：运行 pnpm test')
    const blocked = call('b', 'blocked', 'pnpm test', BLOCKED)
    expect(testid(draw(group('running', [read('a'), blocked])), 'step-group-line')).toBe(
      '思考中…思考中',
    )
  })

  it('writes the seconds after 「失败：」 with a 「·」 and after the rotating word without one, as the wait line', () => {
    const failed = call('b', 'failed', 'pnpm test', view({ isError: true }))
    const after = draw(group('running', [read('a'), failed], NOW - 12_000))
    expect(testid(after, 'step-group-line')).toBe('失败：运行 pnpm test· 12 秒')
    const word = draw(
      group('running', [read('a'), thought('m1:1', 1)], NOW - 12_000),
      CLOSED,
      () => 3.5 / 16,
    )
    expect(testid(word, 'step-group-seconds')).toBe('12 秒')
  })

  it('writes the window’s current rotating word when nothing is going (stream-progress 验收 2、3)', () => {
    const g = group('running', [read('a'), thought('m1:1', 1)])
    expect(
      testid(
        draw(g, CLOSED, () => 3.5 / 16),
        'step-group-word',
      ),
    ).toBe('推敲中')
    expect(
      testid(
        draw(g, CLOSED, () => 15.5 / 16),
        'step-group-word',
      ),
    ).toBe('细想中')
  })

  it('reads one fixed status word for the rotating one, which is hidden from the reader (stream-progress §步骤组「进行中」)', () => {
    const html = draw(group('running', [read('a'), thought('m1:1', 1)]), CLOSED, () => 3.5 / 16)
    const line = html.slice(html.indexOf('data-testid="step-group-line"'))
    expect(line).toMatch(/<span class="sr-only">思考中…<\/span>/)
    expect(line).toMatch(/<span aria-hidden="true" data-testid="step-group-word">推敲中<\/span>/)
  })

  it('shows the seconds from 8 s exactly, counted from the group’s start before the Run’s', () => {
    expect(
      testid(
        draw(group('running', [read('a'), call('b', 'running')], NOW - 8_000)),
        'step-group-seconds',
      ),
    ).toBe('· 8 秒')
    context.runSince = NOW - 30_000
    const html = draw(group('running', [read('a'), call('b', 'running')], NOW - 9_000))
    context.runSince = null
    expect(testid(html, 'step-group-seconds')).toBe('· 9 秒')
  })

  it('says the call going now when calls of its batch wait their turn after it', () => {
    const g = group('running', [read('a'), call('b', 'running'), call('c', 'queued', 'pnpm lint')])
    expect(testid(draw(g), 'step-group-line')).toBe('运行 pnpm test')
  })

  it('drops 「失败：」 once a later call has gone through', () => {
    const failed = call('a', 'failed', 'pnpm lint', view({ isError: true }))
    expect(testid(draw(group('running', [failed, read('b')])), 'step-group-line')).toBe(
      '思考中…思考中',
    )
  })

  it('draws a lone call in progress as its own row, with the dot and the seconds', () => {
    const html = draw(group('running', [call('a', 'running')], NOW - 10_000))
    expect(count(html, 'step-group-line')).toBe(0)
    expect(testid(html, 'tool-row-line')).toBe('运行 pnpm test进行中…· 10 秒')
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

  it('reads 「需要你处理」 for a lone call that waits on its card too', () => {
    const html = draw(group('waiting', [call('a', 'waiting')]))
    expect(testid(html, 'step-group-line')).toBe('需要你处理')
    expect(count(html, 'tool-row')).toBe(0)
  })

  it('draws no row for a queued call, open or closed, and no card', () => {
    context.pending = {
      waitKind: 'approval',
      anchorCallKey: 'a',
      callKey: 'a',
      card: { sessionId: 'session-1', requestId: 'r1' },
    }
    const html = draw(waiting, toggleGroup(CLOSED, waiting))
    context.pending = null
    expect(count(html, 'tool-row')).toBe(1)
    expect(text(html)).toContain('rm -rf build')
    expect(text(html)).not.toContain('rm -rf dist')
    expect(text(html)).not.toContain('rm -rf out')
    expect(html).not.toContain('approval-queued')
    // The card is above the composer (§审批卡的位置与排队), never under its group.
    expect(count(html, 'approval-card')).toBe(0)
  })
})

it.each([
  ['waiting', 'size-3'],
  ['running', 'size-3.5'],
  ['done', 'size-3.5'],
] as const)('approval-card-look 验收 12: %s 组箭头不缩小，收起向右、展开向下', (state, size) => {
  const g = group(state, [read('a'), call('b', state)])
  for (const open of [false, true]) {
    const html = draw(g, open ? toggleGroup(CLOSED, g) : CLOSED)
    const line = /<button[^>]*data-testid="step-group-line"[^>]*>.*?<\/button>/s.exec(html)?.[0]
    expect(line).toContain(`aria-expanded="${open}"`)
    const icon = /<svg[^>]*class="([^"]*lucide-chevron-right[^"]*)"/.exec(line ?? '')?.[1]
    const classes = icon?.split(/\s+/) ?? []
    expect(classes).toContain('shrink-0')
    expect(classes.filter((name) => name.startsWith('size-'))).toEqual([size])
    expect(classes.filter((name) => name.includes('rotate-'))).toEqual(open ? ['rotate-90'] : [])
  }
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
    // A button in the Tab order (验收 19); Enter and Space are e2e's.
    expect(html).toMatch(/<button type="button" data-testid="step-group-line"/)
    expect(html).not.toContain('tabindex')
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

  it('writes hidden characters in a call’s output out, as in its input', () => {
    const odd = call('c', 'done', 'ls', view({ output: 'ok \u202Etxt.exe' }))
    const h = group('done', [read('a'), odd])
    const details = testid(draw(h, toggleRow(toggleGroup(CLOSED, h), h, 'c')), 'tool-row-output')
    expect(details).toContain('ok \\u{202E}txt.exe')
    expect(details).not.toContain('\u202E')
  })

  it('keeps the tabs and line breaks that lay an output out, and its paths', () => {
    const lines = call('c', 'done', 'ls', view({ output: '1\tok\n2\t/home/u/ws/docs/plan.md\n' }))
    const h = group('done', [read('a'), lines])
    const html = draw(h, toggleRow(toggleGroup(CLOSED, h), h, 'c'))
    expect(testid(html, 'tool-row-output')).toContain('1\tok\n2\t')
    expect(testid(html, 'tool-row-output')).not.toContain('\\u{0009}')
    expect(testid(html, 'tool-row-output')).not.toContain('⏎')
    expect(html).toContain('data-slot="path-text"')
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
    expect(html).toMatch(
      /class="max-w-full shrink-0 whitespace-pre-wrap text-text-muted">，1 步没执行</,
    )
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
  it('draws a release done before the group moved to another message as done', async () => {
    const { ReceiptStatesContext } = receiptsModule as {
      readonly ReceiptStatesContext: Context<unknown>
    }
    const { InspectorRelease } = rowModule as {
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

  it('keeps the releases with the thread’s groups, above every message', async () => {
    const { ReceiptStatesContext } = receiptsModule as {
      readonly ReceiptStatesContext: Context<unknown>
    }
    const { StepGroupsProvider } = stepGroupModule as {
      readonly StepGroupsProvider: (props: { readonly children: ReactNode }) => ReactElement
    }
    function Probe(): ReactElement {
      return createElement('i', null, useContext(ReceiptStatesContext) === null ? 'local' : 'kept')
    }
    expect(
      renderToStaticMarkup(createElement(StepGroupsProvider, null, createElement(Probe))),
    ).toBe('<i>kept</i>')
  })
})

describe('stream-progress 验收 6: 一条思考加一个调用的组，收起行同那一步自己的行', () => {
  const ending = (state: string, source: string | null, over = {}) =>
    view({ state: state as never, source: source as never, isError: true, ...over })
  const cases: [string, Step][] = [
    ['stopped', call('a', 'stopped', 'pnpm test', ending('aborted', 'stopped'))],
    ['not run', call('a', 'not-run', 'pnpm test', ending('not-run', 'user-rejected'))],
    ['may have run', call('a', 'uncertain', 'pnpm test', ending('aborted', 'stopped'))],
    ['timed out', call('a', 'failed', 'pnpm test', ending('aborted', 'timed-out'))],
    ['failed', call('a', 'failed', 'pnpm test', view({ isError: true }))],
    ['irreversible', call('a', 'done', 'curl -X POST x', view({ reversibility: 'irreversible' }))],
    ['subtask cut', call('a', 'stopped', 'pnpm test', ending('aborted', 'superseded'))],
  ]

  it.each(cases)(
    '%s: the same words, end marks and closure line as the call drawn alone',
    (_, step) => {
      const alone = draw(group('done', [step]))
      const withThinking = draw(group('done', [thought('m1:0', 2), step]))
      expect(count(withThinking, 'step-group-line')).toBe(1)
      expect(flat(testid(withThinking, 'step-group-line'))).toBe(
        flat(testid(alone, 'tool-row-line')),
      )
      expect(count(withThinking, 'tool-effect-marker')).toBe(count(alone, 'tool-effect-marker'))
      expect(testid(withThinking, 'tool-row-closure')).toBe(testid(alone, 'tool-row-closure'))
    },
  )

  it('ends a call that failed in red and marks one that cannot be undone', () => {
    const failed = draw(group('done', [thought('m1:0', 2), (cases[3] as [string, Step])[1]]))
    expect(failed).toMatch(
      /data-testid="tool-effect-marker" class="shrink-0 text-text-danger">没做成</,
    )
    const marked = draw(group('done', [thought('m1:0', 2), (cases[5] as [string, Step])[1]]))
    expect(count(marked, 'tool-effect-marker')).toBe(1)
    const stopped = draw(group('done', [thought('m1:0', 2), (cases[0] as [string, Step])[1]]))
    expect(testid(stopped, 'tool-row-closure')).toBe(zh.t('closure.stopped'))
  })

  it('says it once when opened: on the call’s own row in the box, not on the line too', () => {
    for (const [, step] of cases) {
      const g = group('done', [thought('m1:0', 2), step])
      const open = draw(g, toggleGroup(CLOSED, g))
      expect(count(open, 'tool-row-closure')).toBeLessThanOrEqual(1)
      expect(count(open, 'tool-effect-marker')).toBeLessThanOrEqual(1)
    }
  })
})

describe('stream-progress 验收 5、25: 展开后每一行的收口句与组行说的结局一致', () => {
  const ended = (state: string, source: string) =>
    view({ state: state as never, source: source as never, isError: true })
  const g = group('done', [
    read('a'),
    call('b', 'not-run', 'pnpm b', ended('not-run', 'stopped')),
    call('c', 'not-run', 'pnpm c', ended('not-run', 'app-exit')),
    call('d', 'uncertain', 'pnpm d', ended('aborted', 'stopped')),
    call('e', 'stopped', 'pnpm e', ended('aborted', 'superseded')),
  ])

  it('says not run, may have run and stopped under the rows the summary counts so', () => {
    const html = draw(g, toggleGroup(CLOSED, g))
    const closures = [...html.matchAll(/data-testid="tool-row-closure"[^>]*>(.*?)<\/p>/g)].map(
      (m) => text(m[1] as string),
    )
    expect(closures).toEqual([
      zh.t('confirm.notRun'),
      zh.t('confirm.notRun'),
      zh.t('step.uncertain'),
      zh.t('closure.stopped'),
    ])
    expect(testid(html, 'step-group-summary')).toContain('1 步可能已执行')
  })
})

describe('stream-progress 验收 7: 行间分隔线，动词与对象两种颜色', () => {
  it('rules a line between rows, and draws the object in the text colour, the verb muted', () => {
    const g = group('done', [read('a'), read('b'), call('c', 'done')])
    const html = draw(g, toggleGroup(CLOSED, g))
    expect(html.split('border-t border-border-subtle').length - 1).toBe(2)
    const row = html.slice(html.indexOf('data-testid="tool-row"'))
    expect(row).toMatch(/class="shrink-0 whitespace-pre text-text-muted">读取了 </)
    expect(row).toMatch(
      /data-param="true" title="[^"]*" class="min-w-0 truncate text-text-primary"/,
    )
  })

  it('wraps a summary of counts alone instead of cutting it: with no object there is nothing to cut', () => {
    const html = draw(group('done', [read('a'), read('b'), call('c', 'done')]))
    const summary = /<span data-testid="step-group-summary"( class="[^"]*")?>([^<]*)<\/span>/.exec(
      html,
    )
    expect(summary?.[2]).toBe('读了 2 个文件，运行了 1 条命令')
    expect(summary?.[1] ?? '').not.toMatch(/\bflex\b|whitespace-pre|truncate/)
  })

  it('puts the counts after the object on a line of their own when they do not fit beside it, never cutting them (stream-progress 验收 22)', () => {
    const failed = (key: string, command: string) =>
      call(key, 'failed', command, view({ isError: true }))
    const html = draw(
      group('done', [
        failed('a', 'pnpm test'),
        failed('b', 'pnpm lint'),
        call('c', 'blocked', 'curl x', BLOCKED),
      ]),
    )
    const summary = html.slice(html.indexOf('data-testid="step-group-summary"'))
    expect(summary).toMatch(
      /^data-testid="step-group-summary" class="flex min-w-0 flex-wrap items-center">/,
    )
    // The object takes what is left of the first line and is cut there alone…
    expect(summary).toMatch(
      /<span data-param="true" title="pnpm test" class="min-w-0 truncate text-text-primary max-w-max grow basis-0">pnpm test<\/span>/,
    )
    // …and the counts after it keep whole, wrapping only if one line is too short for them.
    expect(summary).toMatch(
      /<span class="max-w-full shrink-0 whitespace-pre-wrap text-text-muted">，还有 1 步没做成，1 步被拦下<\/span>/,
    )
    // A tool row's sentence is not a summary: its words still never wrap.
    expect(html).not.toMatch(/data-testid="tool-row"[\s\S]*whitespace-pre-wrap/)
  })

  it('lets the summary shrink, so the object is cut before the count', () => {
    expect(draw(group('done', [read('a'), call('b', 'done')]))).toMatch(
      /data-testid="step-group-summary" class="[^"]*\bmin-w-0\b/,
    )
  })
})

describe('stream-progress 验收 10: 进行中与等卡时回执也在', () => {
  it('keeps a blocked step’s receipt under the line while the group runs or waits', () => {
    const blocked = call('b', 'blocked', 'curl one', BLOCKED)
    for (const g of [
      group('running', [read('a'), blocked, call('c', 'running')]),
      group('waiting', [read('a'), blocked, call('c', 'waiting')]),
    ]) {
      expect(count(draw(g), 'blocked-notice')).toBe(1)
    }
  })
})

describe('stream-progress 验收 15、16、31: 答完的卡在行的详情里', () => {
  const allowed = {
    outcome: 'allowed',
    scope: 'once',
    target: { type: 'url', url: 'https://docs.example/a' },
    subtask: false,
  }
  const fetch: Step = {
    kind: 'tool',
    part: {
      kind: 'tool',
      callKey: 'f',
      name: 'WebFetch',
      input: { url: 'https://docs.example/a' },
      outcome: OK,
      run: 1,
      seenAt: null,
    },
    status: 'done',
  }
  const g = group('done', [read('a'), fetch])

  it('shows nothing of the answer while the row is closed: no row collapses into a stub', () => {
    context.answered = new Map([['f', allowed]])
    const html = draw(g, toggleGroup(CLOSED, g))
    context.answered = new Map()
    expect(count(html, 'approval-answered')).toBe(0)
    expect(count(html, 'tool-row-details')).toBe(0)
  })

  it('names the host the card showed when the row is open', () => {
    context.answered = new Map([['f', allowed]])
    context.answeredHosts = new Map([['f', 'card.example']])
    const html = draw(g, toggleRow(toggleGroup(CLOSED, g), g, 'f'))
    context.answered = new Map()
    context.answeredHosts = new Map()
    expect(testid(html, 'approval-answered')).toContain('card.example')
  })

  it('says a subtask’s answer under the parent’s Agent call, with what it was for', () => {
    const agent: Step = {
      kind: 'tool',
      part: {
        kind: 'tool',
        callKey: 'g',
        name: 'Agent',
        input: { description: 'look', prompt: 'look' },
        outcome: OK,
        run: 1,
        seenAt: null,
      },
      status: 'done',
    }
    const parent = group('done', [read('a'), agent])
    context.answered = new Map([
      [
        'g',
        { ...allowed, scope: 'session', target: { type: 'path', path: '/w/a.txt' }, subtask: true },
      ],
    ])
    const html = draw(parent, toggleRow(toggleGroup(CLOSED, parent), parent, 'g'))
    context.answered = new Map()
    expect(testid(html, 'approval-answered')).toBe('已允许（本次子任务）/w/a.txt')
  })
})

describe('stream-progress 验收 9: 思考行', () => {
  it('writes under a second as 1 second', () => {
    const g = group('done', [thought('m1:0', 0.4), read('a')])
    expect(testid(draw(g, toggleGroup(CLOSED, g)), 'thinking-row')).toBe('思考了 1 秒')
  })
})

describe('stream-progress 验收 10: 连接器要重新登录时，按钮挂在组行下', () => {
  it('offers to sign in again under the line of a group with an unauthorized connector call', () => {
    const denied: Step = {
      kind: 'tool',
      part: {
        kind: 'tool',
        callKey: 'n',
        name: 'notes__echo',
        input: {},
        outcome: view({ effect: 'blocked', state: 'not-run', source: 'connector-unauthorized' }),
        run: 1,
        seenAt: null,
      },
      status: 'failed',
    }
    expect(count(draw(group('done', [read('a'), denied])), 'tool-relogin')).toBe(1)
  })
})
