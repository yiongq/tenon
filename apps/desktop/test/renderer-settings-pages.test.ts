/** Render the real provider form with a read snapshot and a draft, without a window or keychain. */
import { createElement } from 'react'
import type * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
// @ts-expect-error TS6142: the test project builds without JSX
import { ProviderSettings } from '../src/renderer/src/components/settings/ProviderSettings.tsx'

// @ts-expect-error TS6142: the test project builds without JSX
import { FolderAccessSection } from '../src/renderer/src/components/settings/FolderAccessSection.tsx'

const snapshot = vi.hoisted(() => ({ initial: [] as unknown[] }))
vi.mock('react', async (original) => {
  const actual = await original<typeof React>()
  return {
    ...actual,
    useState: (value: unknown) =>
      actual.useState(snapshot.initial.length ? snapshot.initial.shift() : value),
  }
})
vi.mock('../src/renderer/src/components/ui/dialog', () => ({
  DialogHeader: 'header',
  DialogTitle: 'h2',
  DialogDescription: 'p',
  DialogFooter: 'footer',
  DialogClose: () => null,
}))
vi.mock('../src/renderer/src/components/settings/CustomVendorSection', () => ({
  CustomVendorSection: () => null,
}))

async function render(configured: boolean, raw: string | null, locale: 'zh-CN' | 'en' = 'zh-CN') {
  const i18n = await createI18n(locale, () => {})
  const key = { name: 'apiKey', secret: true, configured, labelKey: 'settings.providers.title' }
  const entry = {
    id: 'anthropic',
    nameKey: 'settings.providers.title',
    configKeys: [key],
    models: [],
  }
  const draft = {
    providerId: entry.id,
    modelId: '',
    customModel: '',
    values: { apiKey: raw ?? '' },
    edited: raw === null ? [] : ['apiKey'],
    secretKeys: ['apiKey'],
  }
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(() => {
        // Supply only the provider's four read states, leaving child hooks untouched.
        snapshot.initial = [[entry], {}, null, draft]
        return ProviderSettings({ open: true, embedded: true, onOpenChange: () => {} })
      }),
    ),
  )
}

for (const raw of ['  ', '\u3000']) {
  it(`复现：settings-pages 验收 5: 主机匹配，保存前提示删除 U+${raw.charCodeAt(0).toString(16)}`, async () => {
    expect(await render(true, raw)).toContain('保存会删除本机为此项保存的密钥（如有）。')
  })
  it(`复现：settings-pages 验收 15: 主机不匹配，保存前提示删除 U+${raw.charCodeAt(0).toString(16)}`, async () => {
    expect(await render(false, raw)).toContain('保存会删除本机为此项保存的密钥（如有）。')
  })
}

it.each(['zh-CN', 'en'] as const)(
  'settings-pages 验收 3、4、5、15: %s empty catalog, placeholder and deletion',
  async (locale) => {
    const html = await render(true, null, locale)
    expect(html).not.toContain('data-testid="model-select"')
    expect(html).toContain('data-testid="model-custom"')
    expect(html).toContain('placeholder="' + '•'.repeat(16) + '"')
    expect(html).toContain(locale === 'en' ? 'Configured.' : '已配置。')
    expect(await render(false, null, locale)).not.toContain('•')
    const removal =
      locale === 'en'
        ? 'Saving deletes any key saved on this device for this field.'
        : '保存会删除本机为此项保存的密钥（如有）。'
    expect(html).not.toContain(removal)
    expect(await render(false, '', locale)).toContain(removal)
    const replacing = await render(true, '  replacement  ', locale)
    expect(replacing).not.toContain(removal)
    expect(replacing).not.toContain('•')
    expect(replacing).toContain('value="  replacement  "')
  },
)

it.each(['zh-CN', 'en'] as const)(
  'settings-pages 验收 8、13: %s folder list waits for data and explains each revocation',
  async (locale) => {
    const i18n = await createI18n(locale, () => {})
    const folders = (list: string[] | null) =>
      renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n },
          createElement(() => {
            snapshot.initial = [list]
            return FolderAccessSection()
          }),
        ),
      )
    expect(folders(null)).not.toContain('folder-access-empty')
    expect(folders([])).toContain('folder-access-empty')
    const html = folders(['/one', '/two\u202E'])
    expect(html).not.toContain('folder-access-empty')
    expect(html.match(/data-testid="folder-access-revoke"/g)).toHaveLength(2)
    expect(html).toContain('\\u{202E}')
    expect(html).toContain(
      locale === 'en'
        ? 'Tasks already using this folder keep access. After revocation, selecting it again requires confirmation.'
        : '正在用的任务仍能访问。撤销后，下次再选这个文件夹要重新确认。',
    )
  },
)
