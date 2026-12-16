/** Render the real feature components; replace only provider state and portal primitives for SSR. */
import { afterEach, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import type { ReactNode } from 'react'
import type * as React from 'react'
import type * as Snapshots from '../src/renderer/src/lib/snapshots.js'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../src/i18n/create-instance.js'
import type { Rounds, RestoreState } from '../src/renderer/src/lib/snapshots.js'
import type { MessageRowContract } from '@tenon-app/contracts'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as restoreDialogModule from '../src/renderer/src/components/thread/RestoreDialog.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as threadTitleMenuModule from '../src/renderer/src/components/thread/ThreadTitleMenu.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as runEndCardModule from '../src/renderer/src/components/thread/RunEndCard.tsx'

const state = vi.hoisted(() => ({
  data: null as Rounds | null,
  flow: null as RestoreState | null,
  controller: null as Snapshots.RestoreFlow | null,
  dismiss: null as (() => void) | null,
  menuClick: null as (() => void) | null,
  thread: false,
  index: 0,
  open: false,
  failed: false,
  record: null as {
    messages: MessageRowContract[]
    round: NonNullable<Rounds>['rounds'][number]
  } | null,
}))
vi.mock('react', async (original) => {
  const actual = await original<typeof React>()
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (!state.thread || state.index >= 3) return actual.useState(initial)
      const key = (['open', 'record', 'failed'] as const)[state.index++]!
      return [state[key], (value: unknown) => Object.assign(state, { [key]: value })]
    },
  }
})
vi.mock('../src/renderer/src/lib/snapshots', async (original) => {
  const actual = await original<typeof Snapshots>()
  return {
    ...actual,
    RestoreFlow: class extends actual.RestoreFlow {
      override getSnapshot = () => state.controller?.getSnapshot() ?? state.flow!
      override cancel = () => state.controller?.cancel()
    },
  }
})
vi.mock('../src/renderer/src/runtime/SnapshotProvider', () => ({
  useSnapshotRounds: () => ({
    sessionId: 'session',
    data: state.data,
    refresh: async () => state.data,
  }),
}))
function content({ children }: { children?: ReactNode }) {
  return createElement('div', null, children)
}
vi.mock('@base-ui/react/dialog', () => ({ Dialog: { Popup: content } }))
vi.mock('../src/renderer/src/components/ui/dialog', () => {
  return {
    Dialog: ({
      children,
      open,
      onOpenChange,
    }: {
      children?: ReactNode
      open: boolean
      onOpenChange: (open: boolean) => void
    }) => {
      if (open) state.dismiss = () => onOpenChange(false)
      return open ? content({ children }) : null
    },
    DialogContent: content,
    DialogPortal: content,
    DialogOverlay: () => null,
    DialogTitle: content,
    DialogDescription: content,
    DialogFooter: content,
  }
})
vi.mock('../src/renderer/src/components/ui/dropdown-menu', () => {
  return {
    DropdownMenu: content,
    DropdownMenuContent: content,
    DropdownMenuTrigger: ({ render }: { render: ReactNode }) => render,
    DropdownMenuItem: ({ children, onClick }: { children?: ReactNode; onClick: () => void }) => {
      state.menuClick = onClick
      return createElement('button', { role: 'menuitem', onClick }, children)
    },
  }
})
const previewReply = (previewKey: string) => ({
  ok: true,
  data: {
    ok: true,
    preview: {
      previewKey,
      restore: ['/work/file'],
      remove: [],
      conflicts: [],
      skipped: [],
    },
  },
})

afterEach(() => {
  state.thread = false
  state.controller = null
  state.dismiss = null
  state.menuClick = null
  vi.unstubAllGlobals()
})

it('05 验收 16、18、52: RestoreDialog renders the full plan, promised skip reason and default keep choices', async () => {
  vi.stubGlobal('window', { tenon: {} })
  const { RestoreLink } = restoreDialogModule
  const i18n = await createI18n('zh-CN', () => {})
  state.flow = {
    phase: 'preview',
    error: null,
    done: null,
    selected: new Set(),
    preview: {
      previewKey: 'key',
      restore: ['/work/changed'],
      remove: ['/work/created'],
      conflicts: ['/work/changed'],
      skipped: [{ path: '/work/excluded', reason: 'excluded', promised: true }],
    },
  }
  const render = () =>
    renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(RestoreLink, { roundRunId: 'round', label: '可还原' }),
      ),
    )
  const html = render()
  expect(html).toContain('命令的副作用、联网请求和被排除的文件无法还原。')
  await i18n.changeLanguage('en')
  expect(render()).toContain(
    'Command side effects, network requests and excluded files cannot be undone.',
  )
  await i18n.changeLanguage('zh-CN')
  for (const value of [
    '/work/changed',
    '/work/created',
    '/work/excluded',
    '卡上标过有快照',
    '确认还原',
  ])
    expect(html.replace(/<[^>]*>/g, '')).toContain(value)
  expect(html).toMatch(/checked=""[^>]*\/>保留/)
  expect(html).not.toMatch(/checked=""[^>]*\/>覆盖/)
  state.flow = { ...state.flow, selected: new Set(['/work/changed']) }
  expect(render()).toMatch(/checked=""[^>]*\/>覆盖/)
  state.flow = { ...state.flow, phase: 'applying' }
  expect(render()).toContain('disabled=""')
  state.flow = {
    phase: 'done',
    error: null,
    preview: null,
    selected: new Set(),
    done: {
      ok: true,
      undoSnapshotId: 'undo',
      restored: 1,
      removed: 1,
      kept: 0,
      skipped: 1,
      failed: ['/work/failed'],
    },
  }
  expect(render().replace(/<[^>]*>/g, '')).toContain('/work/failed')
  expect(render()).toContain('aria-live="polite"')
  expect(render()).not.toContain('确认还原')
  state.flow = { ...state.flow, phase: 'error', done: null, error: 'busy' }
  expect(render()).toContain('role="alert"')
  expect(render()).not.toContain('确认还原')
})

it('05 验收 34: clicking the title menu opens the record and shows current snapshot availability', async () => {
  const { ThreadTitleMenu } = threadTitleMenuModule
  const i18n = await createI18n('zh-CN', () => {})
  state.thread = true
  state.open = false
  state.record = null
  state.failed = false
  state.data = null
  const render = () => {
    state.index = 0
    return renderToStaticMarkup(
      createElement(I18nextProvider, { i18n }, createElement(ThreadTitleMenu)),
    )
  }
  expect(render()).toBe('')
  const round = {
    roundRunId: 'run',
    runIds: ['run'],
    endMessageId: 'end',
    calls: [{ callKey: 'run:0:0', snapshotId: 'snapshot-before' }],
    canRestore: true,
    incompleteCoverage: false,
    commandsWithoutSnapshot: false,
  }
  state.data = { ok: true, status: 'tree', incompleteRestores: [], rounds: [round] }
  const menu = render()
  expect(menu.match(/role="menuitem"/g)).toHaveLength(1)
  expect(menu).toContain('查看本次记录')
  expect(menu).toContain('thread-title-menu')
  expect(state.menuClick).not.toBeNull()
  state.menuClick!()
  expect(state.open).toBe(true)
  expect(render()).toContain(i18n.t('snapshot.loading'))
  state.record = {
    round,
    messages: [
      {
        sessionId: 'session',
        messageId: 'message',
        orderSeq: 1,
        entryId: 1,
        createdAt: 0,
        updatedAt: 0,
        role: 'assistant',
        status: 'complete',
        content: [
          { type: 'tool-request', name: 'Write', id: 'call', input: { file_path: '/work/a' } },
        ],
        calls: [
          {
            callKey: 'run:0:0',
            outcome: {
              state: 'completed',
              effect: 'write',
              isError: false,
              source: null,
              output: 'done',
              reversibility: 'snapshotted',
              permission: { verdict: 'allow', code: 'task-grant', facts: { toolName: 'Write' } },
            },
          },
        ],
      },
    ],
  }
  const record = render()
  expect(record).toContain('session-record')
  for (const value of ['Write', '/work/a', 'snapshot-before'])
    expect(record.replace(/<[^>]*>/g, '')).toContain(value)
  expect(record).toContain('<dd>可以</dd>')
  state.data = { ...state.data, rounds: [{ ...round, canRestore: false }] }
  expect(render()).toContain('<dd>不可以</dd>')
  state.failed = true
  expect(render()).toContain('role="alert"')
  expect(render()).not.toContain('session-record')
})

it.each(
  (
    ['success', 'preview gone', 'preview throws', 'restore throws', 'stale then cancel'] as const
  ).flatMap((result) =>
    (['none', 'unavailable', 'failed'] as const).map((background) => ({ result, background })),
  ),
)(
  'restore-dialog 验收 6、7 · 05 验收 15: $result stays visible until closing refreshes away the restore link (background refresh: $background)',
  async ({ result, background }) => {
    const { RestoreFlow } = await vi.importActual<typeof Snapshots>(
      '../src/renderer/src/lib/snapshots.js',
    )
    const { SummaryLine } = runEndCardModule
    const i18n = await createI18n('zh-CN', () => {})
    const sessionId = '11111111-1111-4111-8111-111111111111'
    const runId = '22222222-2222-4222-8222-222222222222'
    const round = {
      roundRunId: runId,
      runIds: [runId],
      endMessageId: null,
      calls: [],
      canRestore: true,
      incompleteCoverage: false,
      commandsWithoutSnapshot: false,
    }
    state.data = { ok: true, status: 'tree', incompleteRestores: [], rounds: [round] }
    const invoke = vi.fn<(channel: string, request: unknown) => Promise<unknown>>()
    if (result === 'preview throws') invoke.mockRejectedValueOnce(new Error('preview failed'))
    else
      invoke.mockResolvedValueOnce(
        result === 'preview gone'
          ? { ok: true, data: { ok: false, code: 'gone' } }
          : previewReply('key'),
      )
    if (result === 'restore throws') invoke.mockRejectedValueOnce(new Error('restore failed'))
    else if (result === 'stale then cancel')
      invoke
        .mockResolvedValueOnce({ ok: true, data: { ok: false, code: 'stale' } })
        .mockResolvedValueOnce(previewReply('fresh-key'))
    else
      invoke.mockResolvedValueOnce({
        ok: true,
        data: {
          ok: true,
          undoSnapshotId: 'undo',
          restored: 1,
          removed: 0,
          kept: 0,
          skipped: 0,
          failed: [],
        },
      })
    // Model the provider refresh after the restore/retention change. The real controller drives
    // the real SummaryLine + RestoreLink; portal dismissal invokes their onOpenChange callback.
    const refresh = vi.fn<() => void>(() => {
      state.data = {
        ok: true,
        status: 'tree',
        incompleteRestores: [],
        rounds: [{ ...round, canRestore: false }],
      }
    })
    const flow = new RestoreFlow({ invoke }, sessionId, refresh)
    state.controller = flow
    vi.stubGlobal('window', { tenon: { invoke } })
    const render = () =>
      renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n },
          createElement(SummaryLine, {
            summary: background === 'none' ? { write: 1 } : null,
            runId,
          }),
        ),
      )
    await flow.open(runId)
    if (result === 'success' || result === 'restore throws' || result === 'stale then cancel')
      await flow.confirm()
    expect(flow.getSnapshot()).toMatchObject(
      result === 'stale then cancel'
        ? { phase: 'preview', error: 'stale', preview: { previewKey: 'fresh-key' } }
        : { phase: result === 'success' ? 'done' : 'error' },
    )
    expect(invoke.mock.calls.map(([channel]) => channel)).toEqual(
      result === 'stale then cancel'
        ? ['snapshot.preview', 'snapshot.restore', 'snapshot.preview']
        : result === 'success' || result === 'restore throws'
          ? ['snapshot.preview', 'snapshot.restore']
          : ['snapshot.preview'],
    )
    // Focus and timer refreshes may also observe the now-empty list while this dialog is open.
    if (background === 'unavailable')
      state.data = { ...state.data, rounds: [{ ...round, canRestore: false }] }
    else if (background === 'failed') state.data = null
    const html = render()
    const error =
      result === 'preview gone' ? 'gone' : result === 'stale then cancel' ? 'stale' : 'failed'
    expect(html).toContain(
      result === 'success'
        ? '已还原 1 个、删除 0 个、保留 0 个、跳过 0 个；0 个未完成。'
        : i18n.t(`snapshot.error.${error}`),
    )
    expect(html.includes('可还原')).toBe(background === 'none')
    expect(html.includes('确认还原')).toBe(result === 'stale then cancel')
    expect(html.includes('已还原')).toBe(result === 'success')
    expect(html).toContain(result === 'stale then cancel' ? '取消' : '关闭')
    expect(refresh).not.toHaveBeenCalled()
    expect(state.dismiss).not.toBeNull()
    const callsBeforeClose = invoke.mock.calls.length
    state.dismiss!()
    expect(invoke).toHaveBeenCalledTimes(callsBeforeClose)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(state.data?.rounds[0]?.canRestore).toBe(false)
    expect(render()).not.toContain('可还原')
    expect(render()).not.toContain('关闭')
    flow.cancel()
    expect(refresh).toHaveBeenCalledTimes(1)
  },
)

it.each([
  ['allow', '允许', '这一步已放行。'],
  ['ask', '需要你确认', '这一步要你确认。'],
  ['deny', '不允许', '这一步已被拦下。'],
] as const)(
  '06 验收 44: the record shows an unknown summary code under %s verdict with that verdict’s neutral sentence',
  async (verdict, verdictText, sentence) => {
    const { ThreadTitleMenu } = threadTitleMenuModule
    const i18n = await createI18n('zh-CN', () => {})
    const round = {
      roundRunId: 'run',
      runIds: ['run'],
      endMessageId: 'end',
      calls: [{ callKey: 'run:0:0', snapshotId: 'snapshot-before' }],
      canRestore: true,
      incompleteCoverage: false,
      commandsWithoutSnapshot: false,
    }
    state.thread = true
    state.open = true
    state.failed = false
    state.data = { ok: true, status: 'tree', incompleteRestores: [], rounds: [round] }
    state.record = {
      round,
      messages: [
        {
          sessionId: 'session',
          messageId: 'message',
          orderSeq: 1,
          entryId: 1,
          createdAt: 0,
          updatedAt: 0,
          role: 'assistant',
          status: 'complete',
          content: [
            { type: 'tool-request', name: 'Write', id: 'call', input: { file_path: '/work/a' } },
          ],
          calls: [
            {
              callKey: 'run:0:0',
              outcome: {
                state: 'completed',
                effect: 'write',
                isError: false,
                source: null,
                output: 'done',
                reversibility: 'snapshotted',
                permission: { verdict, code: 'unknown' as never, facts: { toolName: 'Write' } },
              },
            },
          ],
        },
      ],
    }
    state.index = 0
    const text = renderToStaticMarkup(
      createElement(I18nextProvider, { i18n }, createElement(ThreadTitleMenu)),
    ).replace(/<[^>]*>/g, '')
    expect(text).toContain(`${verdictText} · ${sentence}`)
    expect(text).not.toContain('returned an object')
  },
)

async function restoreView(locale: 'zh-CN' | 'en' = 'zh-CN') {
  const i18n = await createI18n(locale, () => {})
  const render = () =>
    renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(restoreDialogModule.RestoreLink, { roundRunId: 'round', label: null }),
      ),
    )
  return { render, t: i18n.t }
}

const plainText = (html: string) => html.replace(/<[^>]*>/g, '')

it.each(['zh-CN', 'en'] as const)(
  'restore-dialog 验收 3: 三组含零、动作与跳过原因 %s',
  async (locale) => {
    const { render, t } = await restoreView(locale)
    const preview = previewReply('plan').data.preview
    state.flow = { phase: 'preview', error: null, done: null, selected: new Set(), preview }
    const headings = () => [...render().matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((m) => m[1])
    const zh = locale === 'zh-CN'
    expect(headings()).toEqual(
      zh
        ? ['将还原 1 个', '将删除 0 个新建文件', '将跳过 0 个']
        : ['To restore: 1', 'New files to remove: 0', 'To skip: 0'],
    )
    const reasons = ['excluded', 'not-covered', 'hardlink', 'outside-folders'] as const
    const skipped = reasons.flatMap((reason) => [
      { path: '/work/' + reason, reason },
      { path: '/work/promised-' + reason, reason, promised: true as const },
    ])
    state.flow = { ...state.flow, preview: { ...preview, remove: ['/work/new'], skipped } }
    expect(headings()).toEqual(
      zh
        ? ['将还原 1 个', '将删除 1 个新建文件', '将跳过 8 个']
        : ['To restore: 1', 'New files to remove: 1', 'To skip: 8'],
    )
    const rows = [...render().matchAll(/<li\b[^>]*>(.*?)<\/li>/gs)].map((m) => plainText(m[1]!))
    expect(rows).toEqual([
      '/work/file' + (zh ? '还原' : 'Restore'),
      '/work/new' + (zh ? '删除' : 'Delete'),
      ...skipped.map(
        (item) =>
          item.path +
          (zh ? '跳过' : 'Skip') +
          t(`snapshot.${item.promised ? 'promisedSkip' : 'skip'}.${item.reason}`),
      ),
    ])
  },
)

it('restore-dialog 验收 4、5: 冲突动作带条件，改选不变计数，执行锁定控件', async () => {
  const { render, t } = await restoreView()
  const preview = {
    ...previewReply('key').data.preview,
    remove: ['/work/new'],
    conflicts: ['/work/file', '/work/new'],
  }
  state.flow = { phase: 'preview', error: 'stale', done: null, selected: new Set(), preview }
  const html = render()
  expect(html).toContain(t('snapshot.error.stale'))
  expect(plainText(html)).toContain('/work/file覆盖时还原')
  expect(plainText(html)).toContain('/work/new覆盖时删除')
  expect(html.split(t('snapshot.conflict'))).toHaveLength(3)
  expect(html.match(/checked=""[^>]*\/>保留/g)).toHaveLength(2)
  state.flow = { ...state.flow, selected: new Set(preview.conflicts) }
  expect(plainText(render())).toEqual(plainText(html))
  expect(render().match(/checked=""[^>]*\/>覆盖/g)).toHaveLength(2)
  state.flow = { ...state.flow, phase: 'applying', error: null }
  const locked = render()
  expect(locked).toContain(t('snapshot.applying'))
  expect(locked.match(/<fieldset[^>]*disabled=""/g)).toHaveLength(2)
  expect(locked.match(/<button[^>]*disabled=""/g)).toHaveLength(2)
})

it.each([
  {
    restored: 1,
    removed: 2,
    kept: 3,
    skipped: 4,
    expected: '已还原 1 个、删除 2 个、保留 3 个、跳过 4 个；2 个未完成。',
  },
  {
    restored: 0,
    removed: 0,
    kept: 0,
    skipped: 0,
    expected: '已还原 0 个、删除 0 个、保留 0 个、跳过 0 个；2 个未完成。',
  },
])('restore-dialog 验收 7: 部分完成或全失败 $expected', async ({ expected, ...counts }) => {
  const { render } = await restoreView()
  state.flow = {
    phase: 'done',
    error: null,
    preview: null,
    selected: new Set(),
    done: { ok: true, undoSnapshotId: 'undo', ...counts, failed: ['/work/a', '/work/b'] },
  }
  const html = render()
  expect(plainText(html)).toContain(expected)
  expect([...html.matchAll(/<li\b[^>]*>(.*?)<\/li>/gs)].map((m) => plainText(m[1]!))).toEqual([
    '/work/a',
    '/work/b',
  ])
  expect(html).toContain('关闭')
  expect(html).not.toContain('确认还原')
})

it.each([
  'busy',
  'gone',
  'undo-unavailable',
  'over-budget',
  'not-cowork',
  'stale then gone',
] as const)(
  'restore-dialog 验收 7: 执行被拒或过期后重读失败 %s，只显示对应错误且不重试',
  async (code) => {
    const { RestoreFlow } = await vi.importActual<typeof Snapshots>(
      '../src/renderer/src/lib/snapshots.js',
    )
    const { render, t } = await restoreView()
    const stale = code === 'stale then gone'
    const invoke = vi
      .fn<(channel: string, request: unknown) => Promise<unknown>>()
      .mockResolvedValueOnce(previewReply('key'))
      .mockResolvedValueOnce({ ok: true, data: { ok: false, code: stale ? 'stale' : code } })
    if (stale) invoke.mockResolvedValueOnce({ ok: true, data: { ok: false, code: 'gone' } })
    const changed = vi.fn<() => void>()
    const flow = new RestoreFlow({ invoke }, '11111111-1111-4111-8111-111111111111', changed)
    state.controller = flow
    await flow.open('22222222-2222-4222-8222-222222222222')
    await flow.confirm()
    const html = render()
    expect(html).toContain('role="alert"')
    expect(html).toContain(t(`snapshot.error.${stale ? 'gone' : code}`))
    expect(html).not.toMatch(/已还原|确认还原|aria-live="polite"/)
    expect(html).toContain('关闭')
    expect(changed).not.toHaveBeenCalled()
    state.dismiss!()
    expect(changed).toHaveBeenCalledTimes(1)
    expect(flow.getSnapshot().phase).toBe('closed')
    expect(invoke.mock.calls.map(([channel]) => channel)).toEqual([
      'snapshot.preview',
      'snapshot.restore',
      ...(stale ? ['snapshot.preview'] : []),
    ])
  },
)
