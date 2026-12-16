/** Real, isolated memory credentials. Only the held read and refused write replace IPC responses. */
import type { ElectronApplication, Page } from '@playwright/test'
import type { Config, IpcResult } from '@tenon-app/contracts'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { COUNT_ROUTES, routeCalls } from './helpers/navigation.js'
import { expect, test } from './helpers/test.js'

async function open(page: Page) {
  await page.getByTestId('account-row').click()
  await page.getByTestId('account-providers').click()
  await expect(page.getByTestId('provider-settings')).toBeVisible()
}

async function save(page: Page) {
  await page.getByTestId('provider-save').click()
  await expect(page.getByTestId('provider-settings')).toBeHidden()
}

async function config(page: Page) {
  const reply = (await page.evaluate(() =>
    window.tenon.invoke('config.get', {}),
  )) as IpcResult<Config>
  if (!reply.ok) throw new Error('config unavailable')
  return reply.data.provider
}

test('settings-pages 验收 1、2、6: 当前厂商字段、说明与行尺寸，切换丢弃三项草稿', async () => {
  const userData = makeUserDataDir('provider-fields')
  const modelId = 'claude-sonnet-5'
  const baseURL = 'https://api.anthropic.com'
  seedConfig(userData, {
    locale: 'zh-CN',
    provider: { id: 'anthropic', modelId },
    providerConfig: {
      anthropic: { baseURL },
      zhipu: { baseURL: 'https://open.bigmodel.cn/api/paas/v4' },
    },
  })
  const { app, page } = await launchTenon({
    userData,
    env: COUNT_ROUTES,
    contentSize: { width: 1280, height: 900 },
  })
  try {
    await open(page)
    const current = page.getByTestId('provider-current')
    const others = page.getByTestId('provider-others')
    const key = page.getByTestId('provider-config-apiKey')
    const url = page.getByTestId('provider-config-baseURL')
    const custom = page.getByTestId('model-custom')
    const names = async () =>
      page
        .locator('input[data-testid^="provider-config-"]')
        .evaluateAll((fields) =>
          fields.map((f) => f.getAttribute('data-testid')?.slice('provider-config-'.length)),
        )
    await expect(current).toHaveText('Anthropic')
    await expect(others.getByRole('button')).toHaveCount(2)
    await expect(others.getByRole('button').first()).toHaveAttribute(
      'data-testid',
      'provider-switch-zhipu',
    )
    await expect(page.getByTestId('provider-switch-anthropic')).toHaveCount(0)
    expect(await names()).toEqual(['apiKey', 'authToken', 'baseURL'])
    await expect(key).toHaveAttribute('type', 'password')
    await expect(key).toHaveAccessibleDescription(/密钥不会写入配置文件/)
    await expect(page.getByTestId('provider-config-authToken')).toHaveAttribute('type', 'password')
    await expect(key).toHaveCSS('width', '340px')
    await expect(key).toHaveCSS('height', '32px')
    const row = key.locator('xpath=../..')
    await expect(row).toHaveCSS('padding-top', '12px')
    await expect(row).toHaveCSS('padding-bottom', '12px')
    await expect(row).toHaveCSS('gap', '12px')
    await expect(row).toHaveCSS('min-height', '56px')
    await expect(current).toHaveCSS('font-size', '15px')
    await expect(current).toHaveCSS('margin-bottom', '2px')
    await expect(others).toHaveCSS('margin-top', '24px')
    await expect(others.getByRole('button').first()).toHaveCSS('min-height', '44px')
    const cancel = page.getByTestId('provider-cancel')
    const submit = page.getByTestId('provider-save')
    await expect(submit).toHaveCSS('height', '36px')
    await expect(cancel).toHaveCSS('height', '36px')
    await expect(submit.locator('..')).toHaveCSS('justify-content', 'flex-end')
    await expect(submit.locator('..')).toHaveCSS('gap', '8px')
    await key.fill('fake-draft')
    await url.fill('https://draft.example')
    await custom.fill('not-stored')
    await page.getByTestId('provider-switch-zhipu').click()
    await expect(current).toHaveAttribute('data-provider', 'zhipu')
    expect(await names()).toEqual(['apiKey', 'baseURL'])
    await expect(url).toHaveValue('https://open.bigmodel.cn/api/paas/v4')
    await expect(key).toHaveValue('')
    await expect(custom).toHaveValue('')
    await page.getByTestId('provider-switch-ollama').click()
    await expect(current).toHaveText('Ollama（本机）')
    expect(await names()).toEqual(['baseURL', 'apiKey'])
    await expect(key).toHaveAttribute('type', 'text')
    await expect(key).not.toHaveAttribute('placeholder', /•/)
    await expect(page.getByText('密钥不会写入配置文件。')).toHaveCount(0)
    await expect(page.getByTestId('provider-status-apiKey')).toHaveCount(0)
    await page.getByTestId('provider-switch-anthropic').click()
    await expect(current).toHaveText('Anthropic')
    await expect(key).toHaveValue('')
    await expect(url).toHaveValue(baseURL)
    await expect(custom).toHaveValue('')
    await expect(page.getByTestId('model-select')).toHaveValue(modelId)
    await expect(page.getByTestId('custom-vendor-new')).toBeVisible()
    expect(await routeCalls(app, 'provider.configure')).toBe(0)
    expect(await routeCalls(app, 'provider.select')).toBe(0)
  } finally {
    await app.close()
  }
})

async function recordEdits(app: ElectronApplication) {
  await app.evaluate(({ ipcMain }) => {
    const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<
      string,
      (...args: unknown[]) => Promise<unknown>
    >
    const original = handlers.get('provider.configure')!
    const edits: unknown[] = []
    Object.assign(globalThis, { edits })
    handlers.set('provider.configure', async (...args) => {
      edits.push(args[1])
      return original(...args)
    })
  })
  return () => app.evaluate(() => (globalThis as typeof globalThis & { edits: unknown[] }).edits)
}

for (const mismatch of [false, true]) {
  test(`settings-pages 验收 4、5、15: 主机匹配 ${!mismatch}，空白提示、取消与原值提交`, async () => {
    const userData = makeUserDataDir('provider-removal')
    seedConfig(userData, { locale: 'zh-CN' })
    const { app, page } = await launchTenon({
      userData,
      env: mismatch ? { ANTHROPIC_BASE_URL: 'https://other.example' } : {},
    })
    try {
      const edits = await recordEdits(app)
      const key = page.getByTestId('provider-config-apiKey')
      const status = page.getByTestId('provider-status-apiKey')
      const placeholder = '•'.repeat(16)
      const check = async (raw: string, original: string) => {
        const before = (await edits()).length
        await open(page)
        await key.fill(original)
        await expect(status).not.toContainText('保存会删除')
        await save(page)
        const edit = async () => {
          await open(page)
          await expect(key).toHaveValue('')
          await expect(status).toContainText(mismatch ? '未配置' : '已配置')
          if (mismatch) await expect(key).not.toHaveAttribute('placeholder', /•/)
          else await expect(key).toHaveAttribute('placeholder', placeholder)
          await expect(page.getByTestId('provider-config-authToken')).not.toHaveAttribute(
            'placeholder',
            /•/,
          )
          await key.fill('x')
          await key.fill(raw)
          await expect(key).not.toHaveAttribute('placeholder', /•/)
          await expect(status).toHaveText('保存会删除本机为此项保存的密钥（如有）。')
        }
        await edit()
        await page.getByTestId('provider-cancel').click()
        await expect(page.getByTestId('provider-settings')).toBeHidden()
        expect((await edits()).slice(before)).toEqual([
          { id: 'anthropic', values: { apiKey: original } },
        ])
        await edit()
        await save(page)
        expect((await edits()).slice(before + 1)).toEqual([
          { id: 'anthropic', values: { apiKey: raw } },
        ])
        await open(page)
        await expect(status).toHaveText('未配置。')
        await expect(key).not.toHaveAttribute('placeholder', /•/)
        await page.getByTestId('provider-cancel').click()
        await expect(page.getByTestId('provider-settings')).toBeHidden()
      }
      await check('  ', 'fake-short')
      await check('\u3000', '  fake-long-value-padded-for-replacement  ')
      if (!mismatch) await check('', 'fake-clear')
    } finally {
      await app.close()
    }
  })
}

test('settings-pages 验收 4、5: 开发回退与双凭据单项占位，未编辑机密不提交', async () => {
  const userData = makeUserDataDir('provider-fallback')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({
    userData,
    env: { ANTHROPIC_AUTH_TOKEN: 'fake-fallback' },
  })
  try {
    const edits = await recordEdits(app)
    await open(page)
    const token = page.getByTestId('provider-config-authToken')
    const key = page.getByTestId('provider-config-apiKey')
    await expect(token).toHaveAttribute('placeholder', '•'.repeat(16))
    await expect(token).toHaveValue('')
    await expect(key).not.toHaveAttribute('placeholder', /•/)
    await page.getByTestId('provider-config-baseURL').fill('https://api.anthropic.com/')
    await save(page)
    expect(await edits()).toEqual([
      { id: 'anthropic', values: { baseURL: 'https://api.anthropic.com/' } },
    ])
    await open(page)
    await token.fill('fake-local')
    await save(page)
    await open(page)
    await token.fill('  ')
    await expect(page.getByTestId('provider-status-authToken')).toContainText('Saving deletes')
    await save(page)
    await open(page)
    await expect(token).toHaveAttribute('placeholder', '•'.repeat(16))
    expect(
      JSON.stringify(await page.evaluate(() => window.tenon.invoke('provider.list', {}))),
    ).not.toContain('fake-')
  } finally {
    await app.close()
  }
})

test('settings-pages 验收 3、14: 表外、固定与手填表内 ID，历史来源不改写', async () => {
  const userData = makeUserDataDir('provider-pin')
  const pinned = { id: 'anthropic', modelId: 'claude-opus-5' }
  const history = { ...pinned, source: 'user', latestOf: 'opus' }
  seedConfig(userData, { locale: 'en', provider: history })
  const { app, page } = await launchTenon({ userData, env: COUNT_ROUTES })
  try {
    const custom = page.getByTestId('model-custom')
    const select = page.getByTestId('model-select')
    await open(page)
    await expect(custom).toHaveValue(pinned.modelId)
    await expect(select).toHaveValue(pinned.modelId)
    expect(await config(page)).toEqual(history)
    expect(await routeCalls(app, 'provider.select')).toBe(0)
    const roundTrip = async (typed: boolean) => {
      await custom.fill('outside-catalog')
      await save(page)
      await open(page)
      await expect(custom).toHaveValue('outside-catalog')
      if (typed) await custom.fill('  ' + pinned.modelId + '  ')
      else await select.selectOption(pinned.modelId)
      await save(page)
      expect(await config(page)).toEqual(pinned)
      await open(page)
      await expect(select).toHaveValue(pinned.modelId)
      await expect(custom).toHaveValue('')
    }
    await roundTrip(true)
    await roundTrip(false)
  } finally {
    await app.close()
  }
})

test('settings-pages 验收 6: 加载禁用、写入失败保留页面和草稿', async () => {
  const userData = makeUserDataDir('provider-load')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData })
  try {
    await app.evaluate(({ ipcMain }) => {
      const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<
        string,
        (...args: unknown[]) => Promise<unknown>
      >
      const original = handlers.get('provider.list')!
      const gate = new Promise<void>((release) => Object.assign(globalThis, { release }))
      handlers.set('provider.list', async (...args) => {
        await gate
        return original(...args)
      })
      handlers.set('provider.configure', async () => ({
        ok: false,
        error: { code: 'handler-failed', message: 'failed' },
      }))
    })
    await open(page)
    await expect(page.getByTestId('provider-loading')).toBeVisible()
    await expect(page.getByTestId('provider-save')).toBeDisabled()
    await app.evaluate(() => (globalThis as typeof globalThis & { release: () => void }).release())
    const key = page.getByTestId('provider-config-apiKey')
    await key.fill('fake-draft')
    await page.getByTestId('provider-save').click()
    await expect(page.getByTestId('provider-error')).toHaveAttribute(
      'data-error-code',
      'unavailable',
    )
    await expect(key).toHaveValue('fake-draft')
  } finally {
    await app.close()
  }
})
