import type * as React from 'react'
import { createElement, isValidElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { i18n as I18n } from 'i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { configSchema } from '@tenon-app/contracts'
import type { SandboxView, SessionFactsResponse } from '@tenon-app/contracts'
import { createI18n } from '../src/i18n/create-instance.js'
import { modeMenuItems, showsAutoBanner } from '../src/renderer/src/lib/approval-mode.js'
import type { Downgrade } from '../src/renderer/src/lib/approval-mode.js'
import { answerFolderGrant, pendingGrantOf } from '../src/renderer/src/lib/folder-grant.js'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as menuModule from '../src/renderer/src/components/composer/ApprovalModeMenu.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as bannerModule from '../src/renderer/src/components/composer/ComposerBanner.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as sectionModule from '../src/renderer/src/components/settings/ApprovalDefaultSection.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as grantModule from '../src/renderer/src/components/settings/GrantDialog.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as chipModule from '../src/renderer/src/components/composer/FolderChip.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as paneModule from '../src/renderer/src/components/settings/SandboxPane.tsx'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as accessModule from '../src/renderer/src/components/settings/FolderAccessSection.tsx'

// 06 第三段的档位界面（§界面「档位菜单」「横幅」「说明条」「降档提示」「设置」）。组件在一次真实的
// 渲染里当函数调用，拿到它返回的元素树，再直接点树上的 handler；store 那一半在 session-store 的测试里。
// Server rendering has no effects. Supply the config.get result and capture config.set updates.
const defaults = vi.hoisted(() => ({ loaded: false, mode: 'manual', busy: false, cursor: 0 }))
vi.mock('react', async (original) => {
  const actual = await original<typeof React>()
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (!defaults.loaded || defaults.cursor >= 2) return actual.useState(initial)
      const key = defaults.cursor++ === 0 ? 'mode' : 'busy'
      return [defaults[key], (next: unknown) => Object.assign(defaults, { [key]: next })]
    },
  }
})
let language: I18n
let zh: I18n
let en: I18n
const store = {
  sessionId: 'session-1',
  setApprovalMode: vi.fn<(mode: 'manual' | 'auto') => Promise<boolean>>(async () => true),
  dismissAutoNotice: vi.fn<() => Promise<void>>(async () => {}),
  dismissDowngrade: vi.fn<() => void>(),
}
const context: {
  facts: SessionFactsResponse | null
  autoNotice: boolean
  downgrade: Downgrade | null
  status: 'tree' | 'warming' | 'file-only' | 'unavailable' | null
} = { facts: null, autoNotice: false, downgrade: null, status: null }
const refresh = vi.fn<() => Promise<null>>(async () => null)
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: language.t.bind(language) }) }))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionStore: () => store,
  useSessionSnapshot: () => ({
    facts: context.facts,
    autoNotice: context.autoNotice,
    downgrade: context.downgrade,
  }),
}))
vi.mock('../src/renderer/src/runtime/SnapshotProvider', () => ({
  useSnapshotRounds: () => ({
    sessionId: 'session-1',
    data: context.status === null ? null : { status: context.status },
    refresh,
  }),
}))

function fail(message: string): never {
  throw new Error(message)
}
beforeAll(async () => {
  zh = await createI18n('zh-CN', fail)
  en = await createI18n('en', fail)
})
beforeEach(() => {
  language = zh
  context.facts = null
  context.autoNotice = false
  context.downgrade = null
  context.status = null
  vi.clearAllMocks()
})

function task(
  approvalMode: 'manual' | 'auto',
  extra: Partial<SessionFactsResponse> = {},
): SessionFactsResponse {
  return {
    established: false,
    profile: 'cowork',
    workspace: { folders: ['/dedicated/session-1'], origin: 'dedicated' },
    approvalMode,
    ...extra,
  }
}
const CHAT: SessionFactsResponse = {
  established: false,
  profile: 'chat',
  workspace: null,
  approvalMode: 'manual',
}

/** What a component returns, from inside a real render (so its hooks run). */
function treeOf(component: () => ReactElement | null): ReactElement | null {
  let out: ReactElement | null = null
  renderToStaticMarkup(
    createElement(() => {
      out = component()
      return null
    }),
  )
  return out
}
type Element = ReactElement<Record<string, unknown> & { children?: ReactNode }>
function walk(node: ReactNode, visit: (element: Element) => void): void {
  if (Array.isArray(node)) for (const child of node) walk(child, visit)
  else if (isValidElement(node)) {
    const element = node as Element
    visit(element)
    walk(element.props.children, visit)
    if (isValidElement(element.props.render)) walk(element.props.render, visit)
  }
}
function byTestId(root: ReactNode, id: string): Element[] {
  const found: Element[] = []
  walk(root, (element) => {
    if (element.props['data-testid'] === id) found.push(element)
  })
  return found
}
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement(node)) return textOf((node as Element).props.children)
  return ''
}
function radioValue(root: ReactNode): unknown {
  let value: unknown
  walk(root, (element) => {
    if (typeof element.props.onValueChange === 'function') value = element.props.value
  })
  return value
}
function onValueChange(root: ReactNode): (value: string) => void {
  let handler: ((value: string) => void) | undefined
  walk(root, (element) => {
    if (typeof element.props.onValueChange === 'function') {
      handler = element.props.onValueChange as (value: string) => void
    }
  })
  return handler!
}

describe('06 验收 31: the mode menu shows two modes in task sessions only', () => {
  it('has no menu outside a task, and both modes, the current one ticked, in a task draft', async () => {
    const { ApprovalModeMenu } = menuModule
    context.facts = CHAT
    expect(treeOf(ApprovalModeMenu)).toBeNull()
    expect(modeMenuItems(CHAT)).toEqual([])
    expect(modeMenuItems(null)).toEqual([])

    for (const mode of ['manual', 'auto'] as const) {
      context.facts = task(mode)
      const tree = treeOf(ApprovalModeMenu)
      expect(byTestId(tree, 'approval-mode-trigger')[0]?.props['data-mode']).toBe(mode)
      expect(radioValue(tree)).toBe(mode)
      expect(byTestId(tree, 'approval-mode-manual')).toHaveLength(1)
      expect(byTestId(tree, 'approval-mode-auto')).toHaveLength(1)
    }
    const tree = treeOf(ApprovalModeMenu)
    expect(textOf(byTestId(tree, 'approval-mode-manual'))).toBe('手动会改动的都先问你。')
    expect(textOf(byTestId(tree, 'approval-mode-auto'))).toBe(
      '自动工作区里能还原的改动和沙箱里的命令不再问你；撤不回的、越出文件夹的、按规则拦下的照样问。',
    )
  })

  it('keeps auto choosable with the no-snapshot line, refreshing the state as the menu opens', async () => {
    const { ApprovalModeMenu } = menuModule
    context.facts = task('manual')
    for (const status of ['tree', 'warming', 'file-only'] as const) {
      context.status = status
      expect(byTestId(treeOf(ApprovalModeMenu), 'approval-mode-no-snapshot')).toEqual([])
    }
    context.status = 'unavailable'
    const tree = treeOf(ApprovalModeMenu)
    const line = byTestId(byTestId(tree, 'approval-mode-auto'), 'approval-mode-no-snapshot')
    expect(textOf(line)).toBe('这个任务没法留底，改动照样问你')
    // Only under auto: manual asks for changes anyway.
    expect(byTestId(byTestId(tree, 'approval-mode-manual'), 'approval-mode-no-snapshot')).toEqual(
      [],
    )
    expect(byTestId(tree, 'approval-mode-no-snapshot')).toHaveLength(1)
    expect(byTestId(tree, 'approval-mode-auto')[0]?.props.disabled).toBeUndefined()
    let opened: ((open: boolean) => void) | undefined
    walk(tree, (element) => {
      if (
        element.props['data-testid'] === undefined &&
        typeof element.props.onOpenChange === 'function'
      )
        opened = element.props.onOpenChange as (open: boolean) => void
    })
    opened?.(true)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('writes a choice only when it changes', async () => {
    const { ApprovalModeMenu } = menuModule
    context.facts = task('manual')
    const choose = onValueChange(treeOf(ApprovalModeMenu))
    choose('manual')
    expect(store.setApprovalMode).not.toHaveBeenCalled()
    choose('auto')
    expect(store.setApprovalMode).toHaveBeenCalledWith('auto')
    // A choice closes the menu, so its backdrop never covers the notice the switch brings.
    for (const item of ['manual', 'auto'])
      expect(
        byTestId(treeOf(ApprovalModeMenu), `approval-mode-${item}`)[0]?.props.closeOnClick,
      ).toBe(true)
  })

  it('has no auto item, and no banner, while the policy turns auto off (D40)', async () => {
    const { ApprovalModeMenu } = menuModule
    const { ComposerBanner } = bannerModule
    context.facts = task('manual', { autoModeDisabled: true })
    const tree = treeOf(ApprovalModeMenu)
    expect(byTestId(tree, 'approval-mode-manual')).toHaveLength(1)
    expect(byTestId(tree, 'approval-mode-auto')).toEqual([])
    expect(renderToStaticMarkup(createElement(ComposerBanner))).toBe('')
    // Even a fact the kernel has not folded yet never shows the banner.
    expect(showsAutoBanner(task('auto', { autoModeDisabled: true }))).toBe(false)
  })
})

describe('06 验收 32: the auto banner stays and clicking it returns to manual', () => {
  it('shows in auto with no way to close it, and is one button back to manual', async () => {
    const { AutoBanner, ComposerBanner } = bannerModule
    context.facts = task('auto', { established: true })
    const markup = renderToStaticMarkup(createElement(ComposerBanner))
    expect(markup).toContain('data-testid="auto-banner"')
    expect(markup).toContain('自动档：能还原的改动不再问你')
    expect(markup).toContain('切回手动')
    expect(markup).not.toContain('downgrade-close')
    expect(markup.match(/<button/g)).toHaveLength(1)
    const banner = treeOf(AutoBanner)!
    ;(banner.props as { onClick: () => void }).onClick()
    expect(store.setApprovalMode).toHaveBeenCalledWith('manual')
    // Once the task is manual the banner is gone.
    context.facts = task('manual', { established: true })
    expect(renderToStaticMarkup(createElement(ComposerBanner))).toBe('')
    expect(showsAutoBanner(CHAT)).toBe(false)
  })
})

describe('06 验收 33: the auto notice shows once and links to the permissions pane', () => {
  it('says what goes unasked, what is still asked and how to restore; 「设置」 opens 「权限与网络」', async () => {
    const { AutoNotice, ComposerBanner } = bannerModule
    context.facts = task('auto')
    context.autoNotice = true
    const markup = renderToStaticMarkup(createElement(ComposerBanner))
    expect(markup).toContain('data-testid="auto-notice"')
    expect(markup).toContain('href="#settings/permissions"')
    for (const key of ['title', 'unasked', 'asked', 'restore', 'settings', 'dismiss'] as const) {
      expect(markup).toContain(zh.t(`approvalMode.notice.${key}`))
    }
    let dismiss: (() => void) | undefined
    walk(treeOf(AutoNotice), (element) => {
      if (element.props['data-testid'] === 'auto-notice-dismiss')
        dismiss = element.props.onClick as () => void
    })
    dismiss?.()
    expect(store.dismissAutoNotice).toHaveBeenCalledTimes(1)
    // A notice left over once the task went back to manual does not show.
    context.facts = task('manual')
    expect(renderToStaticMarkup(createElement(ComposerBanner))).toBe('')
  })
})

describe('approval-card-look 验收 13 · 06 验收 34: the downgrade line says consecutive or round, can close, without the banner', () => {
  it.each([
    ['zh-CN', 'consecutive', 3, '连着被拦了 3 次，已停下并切回手动档'],
    ['zh-CN', 'round', 20, '这一轮被拦了 20 次，已停下并切回手动档'],
    ['en', 'consecutive', 3, 'Blocked 3 times in a row. Stopped and switched back to manual.'],
    ['en', 'round', 20, 'Blocked 20 times this round. Stopped and switched back to manual.'],
  ] as const)('%s %s', async (locale, scope, count, sentence) => {
    const { ComposerBanner, DowngradeLine } = bannerModule
    language = locale === 'en' ? en : zh
    context.facts = task('manual', { established: true })
    context.downgrade = { scope, count }
    const markup = renderToStaticMarkup(createElement(ComposerBanner))
    expect(markup).toContain(sentence)
    expect(markup).not.toContain('auto-banner')
    expect(markup).toContain(locale === 'en' ? '>Got it</button>' : '>知道了</button>')
    let close: (() => void) | undefined
    walk(treeOf(DowngradeLine), (element) => {
      if (element.props['data-testid'] === 'downgrade-close')
        close = element.props.onClick as () => void
    })
    close?.()
    expect(store.dismissDowngrade).toHaveBeenCalledTimes(1)
  })
})

describe('06 验收 35: the permissions pane lists mode, folder access, allowlist, advanced', () => {
  it('settings-pages 验收 7: changes only the new-task default through config.set', async () => {
    const { ApprovalDefaultSection } = sectionModule
    const invoked: Array<{ channel: string; input: unknown }> = []
    vi.stubGlobal('window', {
      tenon: {
        invoke: async (channel: string, input: unknown) => {
          invoked.push({ channel, input })
          return { ok: true, data: configSchema.parse({ approvalMode: 'auto' }) }
        },
      },
    })
    const tree = treeOf(ApprovalDefaultSection)
    const markup = renderToStaticMarkup(createElement(ApprovalDefaultSection))
    expect(markup).toContain('审批档')
    expect(markup).toContain('新任务默认用这一档；正在用的任务不变。')
    expect(byTestId(tree, 'approval-default-trigger')[0]?.props.disabled).toBe(true)
    defaults.loaded = true
    defaults.cursor = 0
    onValueChange(treeOf(ApprovalDefaultSection))('auto')
    expect(defaults.busy).toBe(true)
    defaults.cursor = 0
    const pending = treeOf(ApprovalDefaultSection)
    expect(radioValue(pending)).toBe('manual')
    expect(byTestId(pending, 'approval-default-trigger')[0]?.props.disabled).toBe(true)
    defaults.loaded = false
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(invoked).toEqual([{ channel: 'config.set', input: { approvalMode: 'auto' } }])
    expect(defaults.mode).toBe('auto')
    expect(defaults.busy).toBe(false)
    vi.stubGlobal('window', {
      tenon: {
        invoke: async () => ({ ok: false, error: { code: 'handler-failed', message: 'failed' } }),
      },
    })
    defaults.loaded = true
    defaults.cursor = 0
    onValueChange(treeOf(ApprovalDefaultSection))('manual')
    await new Promise((resolve) => setTimeout(resolve, 0))
    defaults.cursor = 0
    expect(radioValue(treeOf(ApprovalDefaultSection))).toBe('auto')
    defaults.loaded = false
    expect(defaults.busy).toBe(false)
    vi.unstubAllGlobals()
  })
})

describe('06 验收 36: folder grants ask once, persist on always, and revoke for later picks', () => {
  const GRANT = { token: 'token-1', folders: ['/work/a', '/work/b'] }

  it('opens the dialog only for a pick that added nothing yet', () => {
    const ok = { ok: true as const, folders: ['/dedicated/s'], origin: 'dedicated' as const }
    expect(pendingGrantOf({ ok: true, data: { ...ok, pendingGrant: GRANT } })).toEqual(GRANT)
    expect(pendingGrantOf({ ok: true, data: ok })).toBeNull()
    expect(pendingGrantOf({ ok: true, data: { ok: false, code: 'root-folder' } })).toBeNull()
    expect(
      pendingGrantOf({ ok: false, error: { code: 'handler-failed', message: 'x' } }),
    ).toBeNull()
  })

  it('answers with the token alone; 「取消」 calls nothing', async () => {
    const invoked: Array<{ channel: string; input: unknown }> = []
    const bridge = {
      invoke: async (channel: string, input: unknown) => {
        invoked.push({ channel, input })
        return { ok: true, data: { ok: true, folders: ['/work/a', '/work/b'], origin: 'picked' } }
      },
    }
    expect(answerFolderGrant(bridge, 'session-1', GRANT, 'cancel')).toBeNull()
    await answerFolderGrant(bridge, 'session-1', GRANT, 'session')
    await answerFolderGrant(bridge, 'session-1', GRANT, 'always')
    expect(invoked).toEqual([
      {
        channel: 'workspace.grant',
        input: { sessionId: 'session-1', token: 'token-1', choice: 'session' },
      },
      {
        channel: 'workspace.grant',
        input: { sessionId: 'session-1', token: 'token-1', choice: 'always' },
      },
    ])
  })

  it('names the folders and offers 取消 / 以后都允许 / 允许, focus on 取消', async () => {
    const { FolderGrantDialog } = grantModule
    const onChoose = vi.fn<(choice: string) => void>()
    const one = treeOf(() => FolderGrantDialog({ folders: ['/work/a'], onChoose }))
    expect(textOf(one)).toContain('允许访问这个文件夹')
    const two = treeOf(() => FolderGrantDialog({ folders: GRANT.folders, onChoose }))
    expect(textOf(two)).toContain('允许访问这 2 个文件夹')
    const paths: unknown[] = []
    walk(byTestId(two, 'folder-grant-paths'), (element) => {
      if (typeof element.props.text === 'string') paths.push(element.props.text)
    })
    expect(paths).toEqual(GRANT.folders)
    // A direction control in a folder name is drawn, not obeyed (02 ②′).
    const tricky: string[] = []
    walk(
      treeOf(() => FolderGrantDialog({ folders: ['/work/\u202Eexe.txt'], onChoose })),
      (element) => {
        if (typeof element.props.text === 'string') tricky.push(element.props.text)
      },
    )
    expect(tricky).toEqual(['/work/\\u{202E}exe.txt'])
    const buttons: Element[] = []
    walk(two, (element) => {
      if (
        String(element.props['data-testid'] ?? '').startsWith('folder-grant-') &&
        element.props.onClick
      )
        buttons.push(element)
    })
    expect(buttons.map((button) => button.props['data-testid'])).toEqual([
      'folder-grant-cancel',
      'folder-grant-always',
      'folder-grant-session',
    ])
    expect(buttons.map((button) => textOf(button))).toEqual(['取消', '以后都允许', '允许'])
    let content: Element | undefined
    walk(two, (element) => {
      if (element.props['data-testid'] === 'folder-grant') content = element
    })
    expect(content?.props.initialFocus).toBe(buttons[0]?.props.ref)
    for (const button of buttons) (button.props.onClick as () => void)()
    expect(onChoose.mock.calls.map(([choice]) => choice)).toEqual(['cancel', 'always', 'session'])
  })

  it('puts a way to the kept list in the folder popover, and lists it in settings for revoking', async () => {
    const { FolderChip } = chipModule
    const { FolderAccessSection } = accessModule
    context.facts = task('manual', {
      workspace: { folders: ['/work/a'], origin: 'picked' },
    })
    const link = byTestId(
      treeOf(() => FolderChip({})),
      'folder-access-settings',
    )[0]
    expect(link?.props.href).toBe('#settings/permissions')
    const markup = renderToStaticMarkup(createElement(FolderAccessSection))
    expect(markup).toContain('文件夹访问')
    expect(markup).not.toContain('folder-access-empty')
  })
})

describe('06 验收 35: the permissions pane lists mode, folder access, allowlist, advanced', () => {
  it('stacks approval mode, folder access, then the allowlist and 「高级」', async () => {
    const { SandboxPane, SandboxFields } = paneModule
    const { ApprovalDefaultSection } = sectionModule
    const { FolderAccessSection } = accessModule
    vi.stubGlobal('window', { tenon: { invoke: async () => ({ ok: false }), on: () => () => {} } })
    const pane = treeOf(SandboxPane)!
    const groups = (pane as Element).props.children as Element
    const children = ([] as ReactNode[]).concat(groups.props.children).filter(isValidElement)
    expect(children[0]?.type).toBe(ApprovalDefaultSection)
    expect(children[1]?.type).toBe(FolderAccessSection)
    vi.unstubAllGlobals()
    const view: SandboxView = {
      posture: { state: 'active', profile: 'workspace-write' },
      platform: 'linux',
      reasons: [],
      settings: { profile: 'workspace-write', allowedDomains: [], packageManagers: false },
      preset: { domains: [], writable: [] },
    }
    const markup = renderToStaticMarkup(
      createElement(SandboxFields, {
        view,
        error: null,
        draft: '',
        busy: false,
        onDraft: () => {},
        onSave: async () => {},
      }),
    )
    expect(markup.indexOf('sandbox-allowlist-title')).toBeGreaterThan(-1)
    expect(markup.indexOf('sandbox-allowlist-title')).toBeLessThan(
      markup.indexOf('data-testid="sandbox-advanced"'),
    )
  })
})

it('settings-pages 验收 7、13: two localized consequences stay separate from the session menu', () => {
  context.facts = task('manual')
  for (const locale of [zh, en]) {
    language = locale
    const tree = treeOf(sectionModule.ApprovalDefaultSection)
    const auto = textOf(byTestId(tree, 'approval-default-auto'))
    const manual = textOf(byTestId(tree, 'approval-default-manual'))
    expect(manual).toContain(locale === zh ? '改动前' : 'before making changes')
    for (const phrase of locale === zh
      ? [
          '免问不保证能还原',
          '单个文件无法留底',
          '写入或编辑',
          '只有文件级快照',
          'macOS 沙箱命令',
          'Linux 命令',
          '越界',
          '没有快照的删除',
        ]
      : [
          'does not guarantee',
          'individual file',
          'write or edit',
          'file snapshots only',
          'macOS',
          'Linux',
          'outside',
          'deletion without a snapshot',
        ]) {
      expect(auto).toContain(phrase)
    }
    const session = textOf(byTestId(treeOf(menuModule.ApprovalModeMenu), 'approval-mode-auto'))
    expect(session).toBe(
      locale.t('approvalMode.auto.name') + locale.t('approvalMode.auto.description'),
    )
    expect(session).not.toBe(auto)
  }
})
