import { createElement } from 'react'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
// @ts-expect-error TS6142: rendered only; the test project builds without JSX
import * as componentModule from '../src/renderer/src/components/composer/ModelMenu.tsx'

const selection = vi.hoisted(() => ({
  modelId: null as string | null,
  effort: null as string | null,
}))

function group({ children }: { children?: ReactNode }) {
  return createElement('div', null, children)
}

// Render highlighted rows without a browser. Menu placement and pointer behavior remain e2e's job.
vi.mock('../src/renderer/src/components/ui/dropdown-menu', () => {
  return {
    DropdownMenu: group,
    DropdownMenuContent: group,
    DropdownMenuGroup: group,
    DropdownMenuLabel: group,
    DropdownMenuSeparator: () => null,
    DropdownMenuSub: group,
    DropdownMenuSubContent: group,
    DropdownMenuSubTrigger: group,
    DropdownMenuTrigger: group,
    DropdownMenuItem: ({
      children,
      render,
    }: {
      children?: ReactNode
      render?: (props: { children?: ReactNode }, state: { highlighted: boolean }) => ReactNode
    }) => (render ? render({ children }, { highlighted: true }) : group({ children })),
  }
})

vi.mock('@base-ui/react/tooltip', () => {
  return {
    Tooltip: {
      Root: group,
      Portal: group,
      Positioner: group,
      Trigger: ({ render }: { render: ReactNode }) => render,
      Popup: ({ children, ...props }: { children?: ReactNode }) =>
        createElement('div', props, children),
      Arrow: (props: { 'data-slot'?: string }) =>
        createElement('span', {
          'aria-hidden': true,
          'data-slot': props['data-slot'],
          'data-test-arrow': '',
        }),
    },
  }
})
vi.mock('../src/renderer/src/components/settings/SettingsModal', () => ({
  SettingsModal: () => null,
}))
vi.mock('../src/renderer/src/components/composer/TypeModelDialog', () => ({
  TypeModelDialog: () => null,
}))
vi.mock('@assistant-ui/react', () => ({ useAuiState: () => false }))
vi.mock('../src/renderer/src/runtime/conversation', () => ({
  useConversation: () => ({ sessionId: 'session-1' }),
}))
vi.mock('../src/renderer/src/runtime/ChatProvider', () => ({
  useSessionStore: () => ({}),
  useSessionSnapshot: () => ({
    running: false,
    pending: null,
    modelChoice:
      selection.modelId === null
        ? null
        : {
            providerId: 'anthropic',
            modelId: selection.modelId,
            effort: selection.effort,
          },
    facts: { profile: 'chat' },
    heldSeq: 0,
    providers: [
      {
        id: 'anthropic',
        nameKey: 'provider.anthropic.name',
        configured: true,
        configKeys: [{ name: 'baseURL', default: 'https://api.anthropic.com' }],
        endpoint: { host: 'api.anthropic.com', reach: 'public' },
        models: [
          {
            id: 'test-model',
            mark: 'verified',
            listing: 'main',
            effortLevels: ['low', 'high', 'max'],
            defaultEffort: 'max',
          },
        ],
      },
    ],
  }),
}))

it.each(['zh-CN', 'en'] as const)(
  'presentation-r1 验收 13: the destination tooltip fits its unwrapped text with no decorative arrow overflowing its box (%s)',
  async (locale) => {
    const i18n = await createI18n(locale, (message) => {
      throw new Error(message)
    })
    const { ModelMenu } = componentModule
    const markup = renderToStaticMarkup(
      createElement(I18nextProvider, { i18n }, createElement(ModelMenu)),
    )
    const tooltip = /<div[^>]*data-testid="model-row-host-tooltip"[^>]*>(.*?)<\/div>/.exec(markup)
    expect(tooltip).not.toBeNull()
    expect(tooltip?.[0]).toContain('w-max')
    expect(tooltip?.[0]).toContain('max-w-none')
    expect(tooltip?.[0]).toContain('[&amp;&gt;[data-slot=tooltip-arrow]]:hidden')
    expect(tooltip?.[1]).toBe(
      `<span class="whitespace-nowrap">${locale === 'en' ? 'Sends to' : '发往'} api.anthropic.com</span><span aria-hidden="true" data-slot="tooltip-arrow" data-test-arrow=""></span>`,
    )
  },
)

it.each(['zh-CN', 'en'] as const)(
  'presentation-r1 验收 13: a long model id shows whole and wraps instead of ending in an ellipsis (%s)',
  async (locale) => {
    const modelId = 'longmodelidentifierwithoutspaces'.repeat(4)
    selection.modelId = modelId
    try {
      const i18n = await createI18n(locale, (message) => {
        throw new Error(message)
      })
      const { ModelMenu } = componentModule
      const markup = renderToStaticMarkup(
        createElement(I18nextProvider, { i18n }, createElement(ModelMenu)),
      )
      const chip = /<span\b[^>]*data-testid="model-menu-current"[^>]*>([^<]*)<\/span>/.exec(markup)
      expect(chip).not.toBeNull()
      expect(chip?.[1]).toBe(modelId)
      const classes = /class="([^"]*)"/.exec(chip![0])![1]!.split(/\s+/)
      expect(classes).not.toContain('truncate')
      expect(classes).not.toContain('overflow-hidden')
      expect(classes).not.toContain('whitespace-nowrap')
      expect(classes).toContain('wrap-anywhere')
      expect(classes).toContain('whitespace-normal')
      expect(classes).toContain('min-w-0')
    } finally {
      selection.modelId = null
    }
  },
)

it.each([
  ['zh-CN', '高', '最高', '默认', '用量最大', '强度越高想得越细，但回得更慢，额度也用得更快。'],
  [
    'en',
    'High',
    'Max',
    'default',
    'uses the most',
    'Higher effort means more thorough thinking, slower responses, and faster quota use.',
  ],
] as const)(
  'list-and-model-menu 验收 9、10: the chosen level and the two independent tags render in %s',
  async (locale, current, max, defaultTag, highestTag, description) => {
    selection.modelId = 'test-model'
    selection.effort = 'high'
    try {
      const i18n = await createI18n(locale, (message) => {
        throw new Error(message)
      })
      const { ModelMenu } = componentModule
      const markup = renderToStaticMarkup(
        createElement(I18nextProvider, { i18n }, createElement(ModelMenu)),
      )
      expect(markup).toContain(`data-testid="model-effort-current">${current}</span>`)
      expect(markup).toContain(`data-testid="model-effort-note">${description}</p>`)
      expect(markup).toContain(`data-testid="model-effort-name">${max}</span>`)
      expect(markup).toContain(`data-testid="model-effort-default">${defaultTag}</span>`)
      expect(markup).toContain(`data-testid="model-effort-highest">${highestTag}</span>`)
    } finally {
      selection.modelId = null
      selection.effort = null
    }
  },
)
