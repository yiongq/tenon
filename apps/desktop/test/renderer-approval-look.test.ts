/**
 * Static approval-card markup, with the real catalogue and controls. The stores report an empty
 * connector list and no snapshot. For an expanded preview only, start the card's disclosure open
 * and leave the descendant controls alone. Desktop tests exercise the actual clicks and CSS.
 */
import { createElement } from 'react'
import type * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import type { PendingCard } from '../src/renderer/src/runtime/session-store.js'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import { ApprovalCard } from '../src/renderer/src/components/thread/ApprovalCard.tsx'

vi.mock('../src/renderer/src/runtime/mcp-store', () => ({ useMcp: () => ({ servers: [] }) }))
vi.mock('../src/renderer/src/runtime/SnapshotProvider', () => ({
  useSnapshotRounds: () => ({ data: null }),
}))
const disclosure = vi.hoisted(() => ({ open: false }))
vi.mock('react', async (original) => {
  const actual = await original<typeof React>()
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (!disclosure.open || initial !== false) return actual.useState(initial)
      disclosure.open = false
      return actual.useState(true)
    },
  }
})

const file = {
  kind: 'file',
  reason: 'outside-workspace',
  target: { type: 'path', path: '/other/file.txt' },
  toolName: 'Edit',
  input: { old_string: 'before', new_string: 'after' },
  allowScope: 'once',
} as const
const query = {
  kind: 'network',
  reason: 'network',
  target: { type: 'search', query: 'green tea', host: 'search.example' },
  toolName: 'WebSearch',
  input: { query: 'green tea' },
  allowScope: 'session',
} as const
const command = {
  kind: 'command',
  reason: 'command',
  target: { type: 'command', command: 'printf tea', cwd: '/work' },
  toolName: 'Bash',
  input: { command: 'printf tea' },
  allowScope: 'session',
} as const
const connector = {
  kind: 'tool',
  reason: 'interaction-required',
  target: { type: 'tool', serverId: 'notes', toolName: 'send · mail' },
  toolName: 'notes__send',
  input: { recipient: 'reader' },
  allowScope: 'once',
} as const
const url = {
  kind: 'network',
  reason: 'network',
  target: { type: 'url', url: 'https://example.org/path' },
  toolName: 'WebFetch',
  input: { url: 'https://example.org/path' },
  allowScope: 'session',
} as const
type Example = typeof file | typeof command | typeof query | typeof connector | typeof url

async function draw(locale: 'zh-CN' | 'en', example: Example, expanded = false) {
  const i18n = await createI18n(locale, () => {})
  const { toolName, input, allowScope, ...card } = example
  const pending: PendingCard = {
    waitKind: 'approval',
    callKey: 'call',
    anchorCallKey: 'call',
    allowScope,
    card: {
      requestId: 'request',
      sessionId: 'session',
      ...card,
      facts: {},
      reversibility: 'unknown',
    },
  }
  disclosure.open = expanded
  try {
    return renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(ApprovalCard, {
          pending,
          since: 0,
          toolName,
          input,
          onRespond: () => {},
        }),
      ),
    )
  } finally {
    disclosure.open = false
  }
}

function classes(attributes: string | undefined) {
  return /class="([^"]+)"/.exec(attributes ?? '')?.[1]?.split(/\s+/) ?? []
}

function control(html: string, name: string) {
  return new RegExp(`<[^>]+data-testid="approval-${name}"[^>]*>`).exec(html)?.[0]
}

/** Read each label alongside its value, without picking up a repeated name in a reason or receipt. */
function fields(html: string) {
  const rows =
    /<div([^>]*)>(?:<span([^>]*)>([^<]*)<\/span>)?<code([^>]*data-testid="approval-object(?:-secondary)?"[^>]*)>(.*?)<\/code>/gs
  return Array.from(html.matchAll(rows), ([, box, caption, label, value, body]) => {
    expect(classes(box)).toEqual(
      expect.arrayContaining(['bg-alpha-2', 'rounded-[8px]', 'px-3', 'py-2']),
    )
    expect(classes(value)).toEqual(
      expect.arrayContaining(['font-mono', 'text-text-primary', 'whitespace-pre-wrap']),
    )
    expect(classes(box).includes('grid')).toBe(caption !== undefined)
    expect(classes(caption).includes('text-text-muted')).toBe(caption !== undefined)
    return [label?.trim(), body?.replace(/<[^>]+>/g, '')]
  })
}

it.each(['zh-CN', 'en'] as const)(
  'approval-card-look 验收 1、4、6: %s 灰格按原值分列，命令不留空标签',
  async (locale) => {
    const zh = locale === 'zh-CN'
    expect(fields(await draw(locale, file))).toEqual([[zh ? '路径' : 'Path', '/other/file.txt']])
    expect(fields(await draw(locale, command))).toEqual([
      [undefined, 'printf tea'],
      [zh ? '位于' : 'in', '/work'],
    ])
    expect(fields(await draw(locale, query))).toEqual([
      [zh ? '搜索词' : 'Search terms', 'green tea'],
      [zh ? '搜索后端' : 'Search backend', 'search.example'],
    ])
    expect(fields(await draw(locale, url))).toEqual([
      [zh ? '网址' : 'URL', 'https://example.org/path'],
    ])
  },
)

it.each(['zh-CN', 'en'] as const)(
  'approval-card-look 验收 7: %s 连接器、工具和参数各有标签，参数直接可读',
  async (locale) => {
    const zh = locale === 'zh-CN'
    const html = await draw(locale, connector)
    expect(fields(html)).toEqual([
      [zh ? '连接器' : 'Connector', 'notes'],
      [zh ? '工具' : 'Tool', 'send · mail'],
    ])
    const args =
      /data-testid="approval-input"[^>]*><p([^>]*)>([^<]*)<\/p><pre([^>]*)>(.*?)<\/pre>/s.exec(html)
    expect(args?.[2]).toBe(zh ? '参数' : 'Arguments')
    expect(classes(args?.[1])).toContain('text-text-muted')
    expect(classes(args?.[3])).toEqual(expect.arrayContaining(['font-mono', 'wrap-anywhere']))
    expect(args?.[4]?.replaceAll('&quot;', '"')).toBe('{⏎\n  "recipient": "reader"⏎\n}')
    expect(control(html, 'change-toggle')).toBeUndefined()
  },
)

it('approval-card-look 验收 8、9: 普通说明用次色小字，拒绝用灰底、允许用强调色', async () => {
  const html = await draw('zh-CN', file)
  expect(classes(control(html, 'reason'))).toEqual(
    expect.arrayContaining(['text-ui-sm', 'text-text-secondary', 'whitespace-pre-wrap']),
  )
  expect(classes(control(html, 'deny'))).toEqual(
    expect.arrayContaining([
      'bg-alpha-2',
      'text-text-primary',
      'hover:bg-alpha-3',
      'active:bg-alpha-4',
    ]),
  )
  expect(classes(control(html, 'allow'))).toEqual(
    expect.arrayContaining([
      'bg-fill-accent',
      'text-text-on-accent',
      'hover:bg-fill-accent-hover',
      'active:bg-(--t-fill-accent-pressed)',
    ]),
  )
})

it.each([false, true])(
  'approval-card-look 验收 2: 编辑箭头和改动随展开状态同步（%s）',
  async (open) => {
    const html = await draw('zh-CN', file, open)
    const toggle = control(html, 'change-toggle')
    expect(toggle).toContain(`aria-expanded="${open}"`)
    expect(toggle).toContain(`aria-label="${open ? '收起改动' : '展开改动'}"`)
    expect(classes(toggle)).toEqual(expect.arrayContaining(['size-6', 'shrink-0']))
    const arrow = classes(/data-testid="approval-change-toggle"[^>]*><svg([^>]*)>/.exec(html)?.[1])
    expect(arrow).toEqual(expect.arrayContaining(['lucide-chevron-down', 'size-3.5']))
    expect(arrow.filter((name) => name.includes('rotate-'))).toEqual(open ? [] : ['-rotate-90'])
    const values = Array.from(
      html.matchAll(/data-testid="approval-change-(?:label|text)"[^>]*>([^<]*)</g),
      (m) => m[1],
    )
    expect(values).toEqual(open ? ['把这段', 'before', '改成', 'after'] : [])
    expect(control(html, 'change-note')).toBeUndefined()
  },
)
