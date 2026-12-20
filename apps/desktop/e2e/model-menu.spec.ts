// The fake providers stream and record requests at the real provider wire formats. IPC doubles below
// replay the catalogue's row/default/level shape, a refused selection write and main's needs-confirm
// reply. A paused reply preserves its original result while the real pending-send flow can advance.
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { startFakeOpenAI } from '../test/support/fake-openai.js'
import type { FakeOpenAI } from '../test/support/fake-openai.js'
import type { ElectronApplication, Locator, Page } from '@playwright/test'
import type {
  Config,
  IpcResult,
  ProviderEntryContract,
  SessionModelChoice,
} from '@tenon-app/contracts'
import { contrastOf } from './helpers/contrast.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import type { LaunchedApp } from './helpers/launch.js'
import { COUNT_ROUTES, routeCalls } from './helpers/navigation.js'
import { heldRouteArrived, holdRoute } from './helpers/sessions.js'
import { named, tapeFacts } from './helpers/tape.js'
import { expect, test } from './helpers/test.js'
import {
  ANTHROPIC_ORIGIN,
  ZHIPU_ORIGIN,
  originMap,
  providerEnv,
  pushesOf,
  recordPushes,
  send,
} from './helpers/tools.js'

/** A `chat.queue` push as main sent it. */
interface QueuePush {
  readonly items: ReadonlyArray<{ readonly queuedId: string; readonly text: string }>
  readonly held?: { readonly host: string }
}

/** zhipu's default endpoint, which nothing here sends to. */
const ZHIPU_HOST = 'open.bigmodel.cn'
const LOCAL_INSTANCE = 'custom-11111111-1111-4111-8111-111111111111'
const LOCAL_MODEL = 'qwen3:8b'

function localSeed(baseURL: string) {
  return {
    locale: 'en' as const,
    provider: { id: LOCAL_INSTANCE, modelId: LOCAL_MODEL },
    customVendors: [
      {
        id: LOCAL_INSTANCE,
        displayName: 'Local fixture',
        wire: 'openai-chat' as const,
        baseURL,
        models: [{ id: LOCAL_MODEL, contextLimit: 32000, maxOutputTokens: 4096 }],
      },
    ],
  }
}

async function removeLocal(page: Page): Promise<void> {
  expect(
    await page.evaluate((id) => window.tenon.invoke('customVendor.delete', { id }), LOCAL_INSTANCE),
  ).toEqual({ ok: true, data: { ok: true } })
}

const HELD_FOR_ZHIPU = `Earlier messages will be sent to ${ZHIPU_HOST}`

async function defaultsOf(page: Page): Promise<Pick<Config, 'provider' | 'defaultModelByProfile'>> {
  const result = (await page.evaluate(() =>
    window.tenon.invoke('config.get', {}),
  )) as IpcResult<Config>
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error('config.get failed')
  return {
    provider: result.data.provider,
    defaultModelByProfile: result.data.defaultModelByProfile,
  }
}

/**
 * The model menu in the real shell (spec 02 §模型菜单与输入框; plan step 19: 旧 38, 旧 39, the menu
 * half of 旧 186 and 旧 37). A fake endpoint stands in for each provider that is sent to. zhipu and
 * anthropic keep their official public hosts — the origin map test seam sends their requests to the
 * fakes (M6 §点名「测试接缝」) — so the confirmation before history leaves this computer can be seen;
 * the history on this computer uses a loopback fake.
 */
let anthropic: FakeAnthropic | undefined
let ollama: FakeOpenAI | undefined
let zhipu: FakeOpenAI | undefined

test.afterEach(async () => {
  await anthropic?.close()
  await ollama?.close()
  await zhipu?.close()
  anthropic = undefined
  ollama = undefined
  zhipu = undefined
})

test('presentation-r1 验收 9、claude-5-5-models 验收 9、list-and-model-menu 验收 12: no host in an official row; hover and keyboard highlight show 发往 <host>, the row’s description says the same; the confirmation still names the host and nothing is sent before it', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  ollama = await startFakeOpenAI({ chunks: ['local answer'], delayMs: 5 })
  const userData = makeUserDataDir('model-menu')
  seedConfig(userData, { locale: 'en', providerConfig: { ollama: { baseURL: ollama.baseURL } } })
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    // Nothing chosen: the first row, and its default level.
    await expect(page.getByTestId('model-menu-current')).toHaveText('Opus 5.5 · Medium')
    await page.getByTestId('model-menu-trigger').click()
    const menu = page.getByTestId('model-menu')
    await expect(menu).toBeVisible()
    await expect(menu.locator('[data-testid^="model-row-anthropic-"]')).toHaveCount(4)
    expect(
      await menu
        .locator('[data-testid^="model-row-anthropic-"]')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-testid'))),
    ).toEqual([
      'model-row-anthropic-claude-opus-5-5',
      'model-row-anthropic-claude-sonnet-5-5',
      'model-row-anthropic-claude-haiku-5-5',
      'model-row-anthropic-claude-fable-5-1',
    ])
    const haiku55Lines = page
      .getByTestId('model-row-anthropic-claude-haiku-5-5')
      .locator(':scope > span:last-child > span')
    await expect(haiku55Lines.first()).toHaveText('Haiku 5.5')
    await expect(haiku55Lines.last()).toHaveText('Lowest cost')
    // Official rows keep their destination in the tooltip and persistent description.
    const sonnet = page.getByTestId('model-row-anthropic-claude-sonnet-5-5')
    await expect(sonnet).not.toContainText('api.anthropic.com')
    await expect(sonnet).not.toContainText('This computer')
    // The second line keeps only the purpose; the first keeps the model's display name.
    const sonnetLines = sonnet.locator(':scope > span:last-child > span')
    await expect(sonnetLines.first()).toHaveText('Sonnet 5.5')
    await expect(sonnetLines.last()).toHaveText('Balanced speed and capability')
    await expect(sonnet).toHaveAttribute('aria-describedby', /.+/)
    await expect(sonnet).toHaveAccessibleDescription('Sends to api.anthropic.com')
    const tooltip = page.getByTestId('model-row-host-tooltip').and(page.locator('[data-open]'))
    await sonnet.hover()
    await expect(tooltip).toHaveText('Sends to api.anthropic.com')
    await page.mouse.move(0, 0)
    await page.keyboard.press('End')
    await expect(tooltip).toBeHidden()
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowDown')
    await expect(sonnet).toHaveAttribute('data-highlighted', '')
    await expect(tooltip).toHaveText('Sends to api.anthropic.com')
    await expect(sonnet).toHaveAccessibleDescription('Sends to api.anthropic.com')
    await expect(sonnet).not.toContainText('claude-sonnet-5')
    await expect(page.getByTestId('model-row-ollama-qwen3:8b')).toContainText(
      'This computer · text conversation only',
    )
    // No key for zhipu: one greyed row that opens the settings card, no zhipu model to pick.
    await expect(page.getByTestId('model-unconfigured-zhipu')).toHaveText(
      'Zhipu GLM · Add an API key in Settings',
    )
    await expect(page.locator('[data-testid^="model-row-zhipu-"]')).toHaveCount(0)
    // Opus 5 waits under 更多模型 ›, not in the main list.
    await expect(page.getByTestId('model-row-anthropic-claude-opus-5')).toHaveCount(0)
    await page.getByTestId('model-more').click()
    await expect(page.getByTestId('model-row-anthropic-claude-opus-5')).toBeVisible()
    await expect(page.getByTestId('model-row-anthropic-claude-sonnet-5')).toBeVisible()
    // Haiku thinks on a budget: once chosen, no thinking submenu.
    await page.getByTestId('model-row-anthropic-claude-haiku-4-5-20251001').click()
    await expect(page.getByTestId('model-menu-current')).toHaveText('Haiku 4.5')
    await page.getByTestId('model-menu-trigger').click()
    await expect(page.getByTestId('model-effort')).toHaveCount(0)
    await page.getByTestId('model-unconfigured-zhipu').click()
    await expect(page.getByTestId('provider-settings')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('provider-settings')).toBeHidden()
    // A local history still needs the unchanged confirmation before it goes to the official host.
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-row-ollama-qwen3:8b').hover()
    await expect(tooltip).toHaveText('Stays on this computer')
    await expect(page.getByTestId('model-row-ollama-qwen3:8b')).toHaveAccessibleDescription(
      'Stays on this computer',
    )
    await page.getByTestId('model-row-ollama-qwen3:8b').click()
    await send(page, 'keep this local')
    await expect(page.getByTestId('assistant-text')).toHaveText('local answer')
    await page.getByTestId('model-menu-trigger').click()
    await sonnet.click()
    await expect(page.getByTestId('model-confirm')).toContainText(
      'Earlier messages will be sent to api.anthropic.com',
    )
    expect(anthropic.requests).toHaveLength(0)
    expect(ollama.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('presentation-r1 验收 9、list-and-model-menu 验收 12: a refused provider’s header says its address can’t be used', async () => {
  const userData = makeUserDataDir('model-menu-refused')
  seedConfig(userData, {
    locale: 'en',
    providerConfig: { anthropic: { baseURL: 'https://gateway.example' } },
  })
  const { app, page } = await launchTenon({ userData, env: { ANTHROPIC_API_KEY: 'e2e-key' } })
  try {
    await page.getByTestId('model-menu-trigger').click()
    const header = page.getByTestId('model-unconfigured-anthropic')
    await expect(header).toHaveText("Anthropic · Its address can't be used; fix it in Settings")
    await expect(page.locator('[data-testid^="model-row-anthropic-"]')).toHaveCount(0)
    await header.click()
    await expect(page.getByTestId('provider-settings')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('names a private Ollama host by its address: only a loopback one reads as this computer (旧 185, 旧 219)', async () => {
  // Nothing is sent: the row's host line comes from `provider.list` alone.
  const userData = makeUserDataDir('model-menu-private')
  seedConfig(userData, {
    locale: 'en',
    providerConfig: { ollama: { baseURL: 'http://192.168.1.20:11434/v1/' } },
  })
  const { app, page } = await launchTenon({ userData })
  try {
    await page.getByTestId('model-menu-trigger').click()
    await expect(page.getByTestId('model-menu')).toBeVisible()
    const row = page.getByTestId('model-row-ollama-qwen3:8b')
    await expect(row).toContainText('192.168.1.20 · text conversation only')
    await expect(row).not.toContainText('This computer')
  } finally {
    await app.close()
  }
})

test('asks before history on this computer goes to a public host, and can open a new chat instead (旧 38)', async () => {
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
  const userData = makeUserDataDir('model-confirm')
  seedConfig(userData, {
    locale: 'en',
    provider: { id: 'ollama', modelId: 'qwen3:8b' },
    providerConfig: { ollama: { baseURL: ollama.baseURL } },
  })
  const { app, page } = await launchTenon({ userData, env: { ZHIPU_API_KEY: 'e2e-zhipu-key' } })
  try {
    await page.getByTestId('composer-input').fill('keep this local')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('assistant-message').getByTestId('assistant-text')).toHaveText(
      'local answer',
    )
    expect(ollama.requests).toHaveLength(1)
    // An Ollama request never carries tools (旧 41).
    expect(ollama.requests[0]?.body).not.toHaveProperty('tools')

    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-row-zhipu-glm-5.3-flash').click()
    // The menu turns into the confirmation, in place: no native dialog.
    await expect(page.getByTestId('model-confirm')).toContainText(
      'Earlier messages will be sent to open.bigmodel.cn',
    )
    // Backing out leaves the session's choice as it was (旧 185).
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(page.getByTestId('model-menu-current')).toHaveText('qwen3:8b')
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-row-zhipu-glm-5.3-flash').click()
    await page.getByTestId('model-confirm-new-chat').click()
    // A new, empty chat on the new model; the old one sent nothing more anywhere.
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 Flash · Max')
    expect(ollama.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('model-switch-confirm 验收 1、2: needs-confirm reopens the menu, rechecks a moved host and allows cancelling and choosing again', async () => {
  ollama = await startFakeOpenAI({ chunks: ['local answer'] })
  const userData = makeUserDataDir('model-reopen')
  seedConfig(userData, {
    locale: 'en',
    provider: { id: 'ollama', modelId: LOCAL_MODEL },
    providerConfig: { ollama: { baseURL: ollama.baseURL } },
  })
  const { app, page } = await launchTenon({
    userData,
    env: originMap({
      'https://first.example.com': ollama.baseURL,
      'https://second.example.com': ollama.baseURL,
    }),
  })
  const move = async (host: string) => {
    expect(
      await page.evaluate(
        (baseURL) =>
          window.tenon.invoke('provider.configure', { id: 'ollama', values: { baseURL } }),
        `https://${host}/v1/`,
      ),
    ).toEqual({ ok: true, data: { ok: true } })
  }
  try {
    await send(page, 'keep this local')
    await expect(page.getByTestId('assistant-text')).toHaveText('local answer')
    const trigger = page.getByTestId('model-menu-trigger')
    const menu = page.getByTestId('model-menu')
    const row = page.getByTestId('model-row-ollama-qwen3:8b')
    const confirm = page.getByTestId('model-confirm')
    const release = await holdRoute(app, 'session.selectModel')
    await trigger.click()
    await row.click()
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    // The menu saw a local row. Only the main-process refusal can open it again.
    await move('first.example.com')
    await release()
    await expect(confirm).toContainText('Earlier messages will be sent to first.example.com')
    await move('second.example.com')
    await page.getByTestId('model-confirm-switch').click()
    await expect(confirm).toContainText('Earlier messages will be sent to second.example.com')
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    expect(named(tapeFacts(userData), 'session/model_choice_set')).toHaveLength(0)
    await trigger.click()
    await expect(row).toContainText('second.example.com')
    await row.click()
    await expect(confirm).toContainText('Earlier messages will be sent to second.example.com')
    await page.getByTestId('model-confirm-switch').click()
    await expect(menu).toBeHidden()
    expect(named(tapeFacts(userData), 'session/model_choice_set')).toHaveLength(1)
    expect(ollama.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('asks by where the history went, not by the model in effect, and a typed model’s row names its host as the others do (A9, A15, s19-spec-1)', async () => {
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
  const userData = makeUserDataDir('model-public')
  seedConfig(userData, {
    locale: 'en',
    provider: { id: 'ollama', modelId: 'qwen3:8b' },
    providerConfig: { ollama: { baseURL: ollama.baseURL } },
  })
  // Anthropic on its own public host this time: a key and no base URL. Nothing is sent to it.
  const { app, page } = await launchTenon({
    userData,
    env: { ZHIPU_API_KEY: 'e2e-zhipu-key', ANTHROPIC_API_KEY: 'e2e-anthropic-key' },
  })
  try {
    await page.getByTestId('composer-input').fill('some history')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('assistant-text')).toHaveText('local answer')
    const current = page.getByTestId('model-menu-current')
    const trigger = page.getByTestId('model-menu-trigger')
    // This computer → a public host: the confirmation, then the switch.
    await trigger.click()
    await page.getByTestId('model-row-zhipu-glm-5.3-flash').click()
    await page.getByTestId('model-confirm-switch').click()
    await expect(current).toHaveText('GLM-5.3 Flash · Max')
    // A level of the session's own choice goes where the switch was just confirmed: asked nothing
    // more, though no Run has gone there yet (rrE-1).
    await trigger.click()
    await page.getByTestId('model-effort').hover()
    await page.getByTestId('model-effort-high').click()
    await expect(current).toHaveText('GLM-5.3 Flash · High')
    await expect(page.getByTestId('model-confirm')).toHaveCount(0)
    // Nothing has gone to zhipu yet, so another public host is asked about too, by its own name:
    // the menu compares with where the history went, not with the model in effect (a public host
    // to another after the history did go out asks nothing: renderer-data-flow.test.ts).
    await trigger.click()
    await page.getByTestId('model-row-anthropic-claude-sonnet-5-5').click()
    await expect(page.getByTestId('model-confirm')).toContainText(
      'Earlier messages will be sent to api.anthropic.com',
    )
    await page.getByTestId('model-confirm-switch').click()
    await expect(current).toHaveText('Sonnet 5.5 · High')

    // A model typed for Ollama: its row is unverified, on 「This computer」 like Ollama's own.
    await trigger.click()
    // Neither hover nor native window focus is dependable under every xvfb/CI setup. Try the
    // pointer path briefly, then use programmatic focus and the submenu's navigation key.
    const menu = page.getByTestId('model-menu')
    await expect(menu).toBeVisible()
    await expect(menu).toHaveAttribute('data-open', '')
    const more = page.getByTestId('model-more')
    await expect(more).toBeVisible()
    await expect(more).toBeEnabled()
    await more.hover()
    const submenu = page.getByTestId('model-more-menu')
    try {
      await expect.poll(() => submenu.isVisible(), { timeout: 2000 }).toBe(true)
    } catch {
      await more.focus()
      await more.press('ArrowRight')
    }
    await expect.poll(() => submenu.isVisible()).toBe(true)
    await expect(submenu).toBeVisible()
    await expect(page.getByTestId('model-type-ollama')).toBeVisible()
    await page.getByTestId('model-type-ollama').click()
    await page.getByTestId('type-model-input').fill('my-local-model')
    await page.getByTestId('type-model-use').click()
    await expect(current).toHaveText('my-local-model')
    await trigger.click()
    await expect(page.getByTestId('model-row-ollama-my-local-model')).toContainText(
      'Unverified · text conversation only · This computer',
    )
    expect(ollama.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('claude-5-5-models 验收 15: a round held for a public host opens the menu on the same confirmation (间接切公网, §模型菜单与输入框)', async () => {
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
  const userData = makeUserDataDir('model-held')
  seedConfig(userData, localSeed(ollama.baseURL))
  const { app, page } = await launchTenon({ userData, env: { ZHIPU_API_KEY: 'e2e-zhipu-key' } })
  try {
    await page.getByTestId('composer-input').fill('keep this local')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('assistant-text')).toHaveText('local answer')
    await removeLocal(page)
    // The default moves to a public host in the settings card — not through this session's menu.
    await page.getByTestId('account-row').click()
    await page.getByTestId('account-providers').click()
    await page.getByTestId('provider-switch-zhipu').click()
    await page.getByTestId('model-select').selectOption('glm-5.3-flash')
    await page.getByTestId('provider-save').click()
    await expect(page.getByTestId('provider-settings')).toBeHidden()
    await expect(page.getByTestId('model-menu')).toHaveCount(0)

    // The next message would take this history there: the kernel holds the round, and the menu
    // opens by itself on the confirmation the menu's own switch shows.
    await page.getByTestId('composer-input').fill('and this?')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('model-confirm')).toContainText(
      'Earlier messages will be sent to open.bigmodel.cn',
    )
    await expect(page.getByTestId('queued-bubble')).toContainText('and this?')
    expect(ollama.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

/**
 * The session of the held-round tests below: a conversation on a loopback instance, removed before the
 * default moved to zhipu's public host in the settings card, then a message the kernel holds for it —
 * the menu open on its confirmation, closed again with Esc, the message queued and held.
 */
async function heldRound(page: Page, server: FakeOpenAI): Promise<void> {
  await page.getByTestId('composer-input').fill('keep this local')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('assistant-text')).toHaveText('local answer')
  await removeLocal(page)
  await page.getByTestId('account-row').click()
  await page.getByTestId('account-providers').click()
  await page.getByTestId('provider-switch-zhipu').click()
  await page.getByTestId('model-select').selectOption('glm-5.3-flash')
  await page.getByTestId('provider-save').click()
  await expect(page.getByTestId('provider-settings')).toBeHidden()

  await page.getByTestId('composer-input').fill('and this?')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('model-menu')).toBeHidden()
  await expect(page.getByTestId('queued-bubble')).toContainText('and this?')
  expect(server.requests).toHaveLength(1)
}

/**
 * The held-round session's app: Ollama on a loopback fake, and zhipu's and anthropic's official
 * origins sent to fakes of their own, which a regression that sent the history anyway would reach
 * instead of a vendor (`zhipu`, `anthropic`).
 */
async function launchHeld(tag: string): Promise<LaunchedApp & { server: FakeOpenAI }> {
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
  zhipu = await startFakeOpenAI({ chunks: ['zhipu'], delayMs: 5 })
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const server = ollama
  const userData = makeUserDataDir(tag)
  seedConfig(userData, localSeed(server.baseURL))
  const launched = await launchTenon({
    userData,
    env: {
      ZHIPU_API_KEY: 'e2e-zhipu-key',
      ...originMap({ [ZHIPU_ORIGIN]: zhipu.baseURL, [ANTHROPIC_ORIGIN]: anthropic.baseURL }),
    },
  })
  return { ...launched, server }
}

const EFFORT_NOTE =
  'Higher effort means more thorough thinking, slower responses, and faster quota use.'

async function expectEffortMarks(max: Locator): Promise<void> {
  await expect(max.getByTestId('model-effort-name')).toHaveText('Max')
  await expect(max.getByTestId('model-effort-default')).toHaveText('default')
  await expect(max.getByTestId('model-effort-highest')).toHaveText('uses the most')
  await expect(max.locator('[data-testid^="model-effort-"]')).toHaveText([
    'Max',
    '',
    'default',
    'uses the most',
  ])
}

async function expectWarningContrast(tag: Locator): Promise<void> {
  const { ink, background, expected } = await tag.evaluate((element) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')!
    const styles = getComputedStyle(element)
    const sample = (css: string) => {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = css.trim()
      context.fillRect(0, 0, 1, 1)
      return [...context.getImageData(0, 0, 1, 1).data]
    }
    const warning = sample(styles.getPropertyValue('--t-text-warning'))
    const surface = sample(styles.getPropertyValue('--t-surface-0'))
    return {
      ink: sample(styles.color),
      background: sample(styles.backgroundColor),
      expected: {
        ink: warning,
        background: [
          ...warning.slice(0, 3).map((value, i) => Math.round(value * 0.14 + surface[i]! * 0.86)),
          255,
        ],
      },
    }
  })
  expect({ ink, background }).toEqual(expected)
  expect(
    contrastOf(`rgb(${ink.slice(0, 3).join(',')})`, `rgb(${background.slice(0, 3).join(',')})`),
  ).toBeGreaterThanOrEqual(4.5)
}

test('list-and-model-menu 验收 11、14: 复现 the check clears a long model ID in a narrow menu', async () => {
  const userData = makeUserDataDir('model-long-check')
  const modelId = 'longmodelidentifierwithoutspaces'.repeat(4)
  seedConfig(userData, { locale: 'en', provider: { id: 'zhipu', modelId } })
  const { app, page } = await launchTenon({ userData, env: { ZHIPU_API_KEY: 'e2e-zhipu-key' } })
  try {
    await page.setViewportSize({ width: 800, height: 520 })
    await expect(page.getByTestId('model-menu-current')).toHaveText(modelId)
    await page.getByTestId('model-menu-trigger').click()
    const row = page.getByTestId(`model-row-zhipu-${modelId}`)
    await expect(row).toBeChecked()
    const label = row.getByText(modelId, { exact: true })
    const check = row.getByTestId('model-selection-check')
    await check.scrollIntoViewIfNeeded()
    await expect(check).toBeInViewport({ ratio: 1 })
    const textEnd = await label.evaluate((element) => {
      const text = document.createRange()
      text.selectNodeContents(element)
      return text.getBoundingClientRect().right
    })
    expect((await check.boundingBox())!.x).toBeGreaterThan(textEnd)
  } finally {
    await app.close()
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`list-and-model-menu 验收 11: right-hand check and stable warning contrast in ${colorScheme}`, async () => {
    const userData = makeUserDataDir(`model-colors-${colorScheme}`)
    seedConfig(userData, { locale: 'en', provider: { id: 'zhipu', modelId: 'glm-5.3' } })
    const { app, page } = await launchTenon({ userData, env: { ZHIPU_API_KEY: 'e2e-zhipu-key' } })
    try {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      const trigger = page.getByTestId('model-menu-trigger')
      const effort = page.getByTestId('model-effort')
      const current = page.getByTestId('model-row-zhipu-glm-5.3')
      const other = page.getByTestId('model-row-zhipu-glm-5.3-flash')
      await trigger.click()
      await expect(current).toBeChecked()
      await expect(other).not.toBeChecked()
      const currentLabel = await current
        .locator(':scope > span:last-child > span:first-child')
        .boundingBox()
      const otherLabel = await other
        .locator(':scope > span:last-child > span:first-child')
        .boundingBox()
      const modelCheck = await current.getByTestId('model-selection-check').boundingBox()
      expect(currentLabel!.x).toBe(otherLabel!.x)
      expect(modelCheck!.x).toBeGreaterThan(currentLabel!.x)
      await expect(other.getByTestId('model-selection-check')).toHaveCount(0)

      await effort.hover()
      const max = page.getByTestId('model-effort-max')
      const low = page.getByTestId('model-effort-low')
      const warning = max.getByTestId('model-effort-highest')
      await expectEffortMarks(max)
      const [maxName, lowName, check, defaultTag, costTag] = await Promise.all([
        max.getByTestId('model-effort-name').boundingBox(),
        low.getByTestId('model-effort-name').boundingBox(),
        max.getByTestId('model-effort-check').boundingBox(),
        max.getByTestId('model-effort-default').boundingBox(),
        warning.boundingBox(),
      ])
      expect(maxName!.x).toBe(lowName!.x)
      expect(check!.x).toBeGreaterThan(maxName!.x + maxName!.width)
      expect(defaultTag!.x).toBeGreaterThan(check!.x + check!.width)
      expect(costTag!.x).toBeGreaterThan(defaultTag!.x + defaultTag!.width)
      await expect(low.getByTestId('model-effort-check')).toHaveCount(0)
      await expect(max).toBeChecked()
      await expectWarningContrast(warning) // selected
      await low.click()
      await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 · Low')
      await trigger.click()
      await effort.hover()
      await expect(max).not.toBeChecked()
      await expect(max).not.toHaveAttribute('data-highlighted', '')
      await expectWarningContrast(warning) // ordinary
      await max.hover()
      await expect(max).toHaveAttribute('data-highlighted', '')
      await expectWarningContrast(warning) // hover
      await page.mouse.down()
      try {
        expect(await max.evaluate((row) => row.matches(':active'))).toBe(true)
        await expectWarningContrast(warning) // pressed
      } finally {
        await page.mouse.up()
      }
    } finally {
      await app.close()
    }
  })
}

test('list-and-model-menu 验收 9、13: keyboard entry, left preference, scrolling and staged Escape', async () => {
  const userData = makeUserDataDir('effort-placement')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: { ANTHROPIC_API_KEY: 'e2e-key' } })
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 1920, height: 900 })
    const trigger = page.getByTestId('model-menu-trigger')
    const menu = page.getByTestId('model-menu')
    const effort = page.getByTestId('model-effort')
    const levels = page.getByTestId('model-effort-levels')
    const more = page.getByTestId('model-more')
    const enterEffort = async (): Promise<void> => {
      await trigger.press('Enter')
      await expect(page.getByTestId('model-row-anthropic-claude-opus-5-5')).toBeFocused()
      await page.keyboard.press('End')
      await expect(page.getByTestId('model-manage')).toBeFocused()
      await page.keyboard.press('ArrowUp')
      await expect(more).toBeFocused()
      await page.keyboard.press('ArrowUp')
      await expect(effort).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await expect(levels.getByTestId('model-effort-low')).toBeFocused()
    }
    await enterEffort()
    await expect(effort.getByTestId('model-effort-current')).toHaveText('中')
    await expect(levels.getByTestId('model-effort-note')).toHaveText(
      '强度越高想得越细，但回得更慢，额度也用得更快。',
    )
    await expect(levels).toHaveAttribute('data-side', 'left')
    const mainBox = (await menu.boundingBox())!
    const levelsBox = (await levels.boundingBox())!
    expect(mainBox.width).toBe(311)
    expect(levelsBox.width).toBe(260)
    expect(mainBox.x - levelsBox.x - levelsBox.width).toBeCloseTo(6)
    await page.keyboard.press('Escape')
    await expect(levels).toBeHidden()
    await expect(effort).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(more).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('model-more-menu')).toHaveAttribute('data-side', 'right')
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()

    // A reduced CSS viewport also models the space available at high zoom.
    await page.setViewportSize({ width: 500, height: 215 })
    await enterEffort()
    await expect(levels).not.toHaveAttribute('data-side', 'left')
    await expect
      .poll(() => levels.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(0)
    await page.keyboard.press('End')
    const last = levels.getByTestId('model-effort-max')
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport({ ratio: 1 })
    expect(await levels.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    await page.keyboard.press('Escape')
    await expect(levels).toBeHidden()
    await expect(effort).toBeFocused()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
  } finally {
    await app.close()
  }
})

test('claude-5-5-models 验收 16: the effort submenu preserves all three pinned defaults in a new session · list-and-model-menu 验收 10', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['unused'] })
  const userData = makeUserDataDir('model-effort-defaults')
  const pinned = { id: 'anthropic', modelId: 'claude-opus-5-5' }
  seedConfig(userData, {
    locale: 'en',
    provider: pinned,
    defaultModelByProfile: { chat: pinned, cowork: pinned },
  })
  const { app, page } = await launchTenon({
    userData,
    env: { ...providerEnv(anthropic.baseURL), ZHIPU_API_KEY: 'e2e-zhipu-key' },
  })
  try {
    await expect(page.getByTestId('model-menu-current')).toHaveText('Opus 5.5 · Medium')
    const before = await defaultsOf(page)
    expect(before).toEqual({
      provider: pinned,
      defaultModelByProfile: { chat: pinned, cowork: pinned },
    })
    await page.getByTestId('model-menu-trigger').click()
    await expect(page.getByTestId('model-menu')).toBeVisible()
    await page.getByTestId('model-effort').hover()
    await expect(page.getByTestId('model-effort-levels')).toBeVisible()
    const levels = page.getByTestId('model-effort-levels')
    await expect(levels.getByTestId('model-effort-name')).toHaveText([
      'Low',
      'Medium',
      'High',
      'Extra high',
      'Max',
    ])
    const medium = levels.getByTestId('model-effort-medium')
    const high = levels.getByTestId('model-effort-high')
    await expect(medium).toBeChecked()
    await expect(medium.getByTestId('model-effort-default')).toHaveText('default')
    await expect(high).not.toBeChecked()
    await expect(
      levels.getByTestId('model-effort-max').getByTestId('model-effort-highest'),
    ).toHaveText('uses the most')
    await high.click()
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(page.getByTestId('model-menu-current')).toHaveText('Opus 5.5 · High')
    expect(await defaultsOf(page)).toEqual(before)
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-effort').hover()
    await expect(high).toBeChecked()
    await expect(medium).not.toBeChecked()
    await expect(medium.getByTestId('model-effort-default')).toHaveText('default')
    await expect(
      levels.getByTestId('model-effort-max').getByTestId('model-effort-highest'),
    ).toHaveText('uses the most')
    await page.keyboard.press('Escape')
    await page.getByTestId('model-row-anthropic-claude-sonnet-5-5').click()
    await expect(page.getByTestId('model-menu-current')).toHaveText('Sonnet 5.5 · High')
    const sonnet = { id: 'anthropic', modelId: 'claude-sonnet-5-5', latestOf: 'sonnet' }
    expect(await defaultsOf(page)).toEqual({
      provider: sonnet,
      defaultModelByProfile: { chat: sonnet, cowork: pinned },
    })
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-effort').hover()
    await expect(high).toBeChecked()
    await expect(high.getByTestId('model-effort-default')).toHaveText('default')
    await page.keyboard.press('Escape')
    await page.getByTestId('model-row-zhipu-glm-5.3').click()
    await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 · Max')
    const glm = { id: 'zhipu', modelId: 'glm-5.3', latestOf: 'glm' }
    const afterRowSelection = {
      provider: glm,
      defaultModelByProfile: { chat: glm, cowork: pinned },
    }
    expect(await defaultsOf(page)).toEqual(afterRowSelection)
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-effort').hover()
    await expect(levels.getByTestId('model-effort-name')).toHaveText(['Low', 'High', 'Max'])
    await expect(levels.getByTestId('model-effort-max')).toBeChecked()
    await expectEffortMarks(levels.getByTestId('model-effort-max'))
    await high.click()
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 · High')
    expect(await defaultsOf(page)).toEqual(afterRowSelection)
  } finally {
    await app.close()
  }
})

test('claude-5-5-models 验收 16: switching on the held-round confirmation preserves all three defaults', async () => {
  const { app, page, server } = await launchHeld('model-held-defaults')
  try {
    await heldRound(page, server)
    const pinned = { id: 'zhipu', modelId: 'glm-5.3-flash' }
    const before = await defaultsOf(page)
    expect(before).toEqual({
      provider: pinned,
      defaultModelByProfile: { chat: pinned, cowork: pinned },
    })
    // Re-open the held confirmation through the same send-now path as the existing hold tests.
    await page.getByTestId('queued-send-now').click()
    await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
    expect(zhipu?.requests).toHaveLength(0)
    await page.getByTestId('model-confirm-switch').click()
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(page.getByTestId('queued-bubble')).toHaveCount(0)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('zhipu')
    expect(zhipu?.requests).toHaveLength(1)
    expect(server.requests).toHaveLength(1)
    expect(await defaultsOf(page)).toEqual(before)
  } finally {
    await app.close()
  }
})

// A queue push while the round is held carries `held` again; the confirmation the user closed stays
// closed (§模型菜单与输入框: it opens once per hold).
test('editing the held message leaves the closed confirmation closed (间接切公网, §模型菜单与输入框)', async () => {
  const { app, page, server } = await launchHeld('model-held-edit')
  try {
    await heldRound(page, server)
    await recordPushes(app)
    const bubble = page.getByTestId('queued-bubble')
    await bubble.getByTestId('queued-edit').click()
    await bubble.getByTestId('queued-edit-input').fill('and this, edited?')
    await bubble.getByTestId('queued-edit-save').click()
    await expect(bubble).toContainText('and this, edited?')
    // main pushed the edited queue, still held for the same host...
    await expect
      .poll(async () => (await pushesOf<QueuePush>(app, 'chat.queue')).at(-1))
      .toMatchObject({ items: [{ text: 'and this, edited?' }], held: { host: ZHIPU_HOST } })
    // ...which is no new hold: the menu stays closed.
    await page.waitForTimeout(500)
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(page.getByTestId('model-confirm')).toHaveCount(0)
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('「立即发送」 on the held message is held again for the same host, and the confirmation opens again (间接切公网, §模型菜单与输入框)', async () => {
  // Each needsConfirm is a new hold (§主进程与 kernel 的循环接口「间接切公网」): the queue push names
  // the same host, so it is the route's own answer that reopens the menu (step 20 round 4).
  const { app, page, server } = await launchHeld('model-held-send-now')
  try {
    await heldRound(page, server)
    const bubble = page.getByTestId('queued-bubble')
    await bubble.getByTestId('queued-send-now').click()
    await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
    await expect(bubble).toContainText('and this?')
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('复现：model-switch-confirm 验收 2 迟到的改档预判覆盖已打开的待发确认', async () => {
  const { app, page, server } = await launchHeld('model-stale-effort')
  try {
    await heldRound(page, server)
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-effort').hover()
    await expect(page.getByTestId('model-effort-high')).toBeVisible()
    const release = await holdRoute(app, 'session.facts')
    await page.getByTestId('model-effort-high').click()
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await page.getByTestId('queued-send-now').click()
    await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
    await release()
    // Wait for the earlier facts reply and the renderer's next paint before accepting the hold.
    await page.evaluate(async () => {
      const latest = (await window.tenon.invoke('session.latest', { limit: 1 })) as {
        data: { sessionId: string }
      }
      await window.tenon.invoke('session.facts', { sessionId: latest.data.sessionId })
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    })
    await page.getByTestId('model-confirm-switch').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('zhipu')
    await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 Flash · Max')
    expect(zhipu?.requests).toHaveLength(1)
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('复现：model-switch-confirm 验收 2 待发刷新中点击旧模型行不得提交', async () => {
  const { app, page, server } = await launchHeld('model-held-old-row')
  try {
    await heldRound(page, server)
    const trigger = page.getByTestId('model-menu-trigger')
    const menu = page.getByTestId('model-menu')
    const row = page.getByTestId('model-row-ollama-qwen3:8b')
    await expect(menu).toHaveCount(0)
    await trigger.click()
    await expect(row).toContainText('This computer')
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)

    const requests = await watchSelections(app)
    const release = await holdRoute(app, 'session.modelChoice')
    try {
      await page.getByTestId('queued-send-now').click()
      await expect.poll(() => heldRouteArrived(app)).toBe(true)
      await awaitRendererAfterReply(page)
      if (
        (await trigger.getAttribute('aria-expanded')) === 'false' &&
        (await trigger.isEnabled())
      ) {
        await trigger.click()
      }
      if ((await row.isVisible()) && (await row.isEnabled())) await row.click()
      await awaitRendererAfterReply(page)
      expect(await requests.calls()).toEqual([])
      await expect(page.getByTestId('queued-bubble')).toContainText('and this?')
      expect(server.requests).toHaveLength(1)
      expect(zhipu?.requests).toHaveLength(0)
      expect(anthropic?.requests).toHaveLength(0)
    } finally {
      await release()
    }
    await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
  } finally {
    await app.close()
  }
})

test('复现：max-effort-notice 验收 8 待发刷新中手填模型不能覆盖确认', async () => {
  const { app, page, server } = await launchHeld('model-held-manual-entry')
  try {
    await heldRound(page, server)
    const trigger = page.getByTestId('model-menu-trigger')
    const menu = page.getByTestId('model-menu')
    const more = page.getByTestId('model-more')
    const manual = page.getByTestId('model-type-ollama')
    const dialog = page.getByTestId('type-model')
    const confirm = page.getByTestId('model-confirm')
    const queue = page.getByTestId('queued-bubble')
    // Intercept any stale manual choice before it reaches the host's real selection handler.
    const requests = await watchSelections(app, [{ fail: true }])
    await expect(menu).toHaveCount(0)
    const release = await holdRoute(app, 'session.modelChoice')
    try {
      await page.getByTestId('queued-send-now').click()
      await expect.poll(() => heldRouteArrived(app)).toBe(true)
      await awaitRendererAfterReply(page)
      await trigger.click()
      await more.hover()
      await expect(manual).toBeVisible()
      if (await manual.isEnabled()) await manual.click()
      await expect(queue).toContainText('and this?')
      expect(await requests.calls()).toEqual([])
    } finally {
      await release()
    }

    await expect(confirm).toHaveCount(1)
    await expect(confirm).toContainText(HELD_FOR_ZHIPU)
    await awaitRendererAfterReply(page)
    const staleDialog = await dialog.isVisible()
    if (staleDialog) {
      await page.getByTestId('type-model-input').fill('qwen3:8b')
      await page.getByTestId('type-model-use').click()
      await awaitRendererAfterReply(page)
    }
    expect(await requests.calls()).toEqual([])
    expect(staleDialog).toBe(false)
    await expect(confirm).toBeVisible()
    await expect(queue).toContainText('and this?')
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(queue).toContainText('and this?')

    await trigger.click()
    await expect(confirm).toHaveCount(0)
    await more.hover()
    await manual.click()
    await expect(dialog).toBeVisible()
    await page.getByTestId('type-model-cancel').click()
    await expect(dialog).toBeHidden()
    await expect(queue).toContainText('and this?')
    expect(await requests.calls()).toEqual([])
    expect(server.requests).toHaveLength(1)
    expect(zhipu?.requests).toHaveLength(0)
    expect(anthropic?.requests).toHaveLength(0)
  } finally {
    await app.close()
  }
})

test('复现：model-switch-confirm 验收 2 真实 needs-confirm 迟到不得覆盖已显示的待发确认', async () => {
  const { app, page, server } = await launchHeld('model-late-confirm')
  try {
    await heldRound(page, server)
    await expect(page.getByTestId('model-menu')).toHaveCount(0)
    await page.getByTestId('model-menu-trigger').click()
    const row = page.getByTestId('model-row-ollama-qwen3:8b')
    await expect(row).toContainText('This computer')
    // Only the transport is mapped to a fake. Main now sees a public host on the stale local row.
    expect(
      await page.evaluate(
        (origin) =>
          window.tenon.invoke('provider.configure', {
            id: 'ollama',
            values: { baseURL: origin + '/v1/' },
          }),
        ANTHROPIC_ORIGIN,
      ),
    ).toEqual({ ok: true, data: { ok: true } })
    const reply = await app.evaluateHandle(({ ipcMain }) => {
      const table = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
        string,
        (...args: unknown[]) => unknown
      >
      const channel = 'session.selectModel'
      const original = table.get(channel)
      if (original === undefined) throw new Error('no selection handler')
      const gate = Promise.withResolvers<void>()
      const response = Promise.withResolvers<unknown>()
      table.set(channel, async (...args) => {
        table.set(channel, original)
        const result = await original(...args)
        response.resolve(result)
        await gate.promise
        return result
      })
      return { release: gate.resolve, response: response.promise }
    })
    await row.click()
    expect(await reply.evaluate((pending) => pending.response)).toMatchObject({
      data: { code: 'needs-confirm', host: 'api.anthropic.com' },
    })
    // Start the real selection before the hold makes the old list unavailable.
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('model-menu')).toHaveCount(0)
    const releaseModel = await holdRoute(app, 'session.modelChoice')
    await page.getByTestId('queued-send-now').click()
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    await releaseModel()
    const confirm = page.getByTestId('model-confirm')
    await expect(confirm).toContainText(HELD_FOR_ZHIPU)
    await reply.evaluate((pending) => pending.release())
    await awaitRendererAfterReply(page)
    await expect(confirm).toContainText(HELD_FOR_ZHIPU)
    await page.getByTestId('model-confirm-switch').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('zhipu')
    expect(zhipu?.requests).toHaveLength(1)
    expect(anthropic?.requests).toHaveLength(0)
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('withdrawing the held message clears the hold, and the next message held anew opens the confirmation again (间接切公网, §模型菜单与输入框)', async () => {
  const { app, page, server } = await launchHeld('model-held-again')
  try {
    await heldRound(page, server)
    await recordPushes(app)
    const bubble = page.getByTestId('queued-bubble')
    await bubble.getByTestId('queued-withdraw').click()
    await expect(bubble).toHaveCount(0)
    // With nothing left to hold, main pushes the empty queue with no hold.
    await expect
      .poll(async () => (await pushesOf<QueuePush>(app, 'chat.queue')).at(-1))
      .toEqual({ sessionId: expect.any(String), items: [] })
    await page.waitForTimeout(300)
    await expect(page.getByTestId('model-menu')).toBeHidden()

    await page.getByTestId('composer-input').fill('one more?')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
    await expect(bubble).toContainText('one more?')
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('claude-5-5-models 验收 15: a round held for one public host, confirmed after the default moved to another, names the host 「切换」 sends to (s19-safety-3)', async () => {
  // Held for zhipu, closed with Esc; then the default moves again, to a second public host, while
  // the round stays held. Back in the session the confirmation opens again and must name where the
  // choice 「切换」 commits sends now, not the host the kernel held for.
  const { app, page, server } = await launchHeld('model-held-moved')
  try {
    await heldRound(page, server)
    const saved = await page.evaluate(async () => {
      const configured = await window.tenon.invoke('provider.configure', {
        id: 'anthropic',
        values: { apiKey: 'e2e-anthropic-key' },
      })
      const selected = await window.tenon.invoke('provider.select', {
        providerId: 'anthropic',
        modelId: 'claude-sonnet-5',
      })
      return [configured, selected]
    })
    expect(saved).toEqual([
      { ok: true, data: { ok: true } },
      { ok: true, data: { ok: true } },
    ])
    // Back to the session: the reloaded window restores it, main replays its held queue, and the
    // menu opens by itself (phase 2 has no session list to leave and come back through).
    await page.reload()
    const confirm = page.getByTestId('model-confirm')
    await expect(confirm).toContainText('Earlier messages will be sent to api.anthropic.com')
    await expect(confirm).not.toContainText(ZHIPU_HOST)
    await expect(page.getByTestId('queued-bubble')).toContainText('and this?')
    await page.getByTestId('model-confirm-switch').click()
    // The held message went out on what the page named: the Run's record says api.anthropic.com,
    // its fake got it, and zhipu got nothing.
    const lastHost = (): Promise<string | undefined> =>
      page.evaluate(async () => {
        const latest = (await window.tenon.invoke('session.latest', { limit: 1 })) as {
          data: { sessionId: string } | null
        }
        if (latest.data === null) return undefined
        const facts = (await window.tenon.invoke('session.facts', {
          sessionId: latest.data.sessionId,
        })) as { data: { lastEndpoint?: { host: string } } }
        return facts.data.lastEndpoint?.host
      })
    await expect.poll(lastHost).toBe('api.anthropic.com')
    await expect(page.getByTestId('queued-bubble')).toHaveCount(0)
    expect(anthropic?.requests).toHaveLength(1)
    expect(zhipu?.requests).toHaveLength(0)
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('claude-5-5-models 验收 15: a session on this computer whose default moved to a public host asks on any row or level of it (s19-spec-1, 验收 34)', async () => {
  // The session never chose: it runs on the profile's default, which the settings card then moves
  // to zhipu. The model in effect is public, the history is not — every choice in its menu, the
  // ticked default's own row and a thinking level included, asks first, and nothing is sent.
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
  // zhipu's official origin goes to a fake of its own: a regression that sent would reach it.
  zhipu = await startFakeOpenAI({ chunks: ['zhipu'], delayMs: 5 })
  const server = ollama
  const userData = makeUserDataDir('model-indirect')
  seedConfig(userData, localSeed(server.baseURL))
  const { app, page } = await launchTenon({
    userData,
    env: { ...COUNT_ROUTES, ...originMap({ [ZHIPU_ORIGIN]: zhipu.baseURL }) },
  })
  try {
    await page.getByTestId('composer-input').fill('keep this local')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('assistant-text')).toHaveText('local answer')
    await removeLocal(page)
    const saved = await page.evaluate(async () => {
      const configured = await window.tenon.invoke('provider.configure', {
        id: 'zhipu',
        values: { apiKey: 'e2e-zhipu-key' },
      })
      const selected = await window.tenon.invoke('provider.select', {
        providerId: 'zhipu',
        modelId: 'glm-5.3-flash',
      })
      return [configured, selected]
    })
    expect(saved).toEqual([
      { ok: true, data: { ok: true } },
      { ok: true, data: { ok: true } },
    ])
    const trigger = page.getByTestId('model-menu-trigger')
    const confirm = page.getByTestId('model-confirm')
    const asked = HELD_FOR_ZHIPU

    // The default's own row, ticked as the model in effect (the menu reads it on opening).
    await trigger.click()
    await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 Flash · Max')
    await page.getByTestId('model-row-zhipu-glm-5.3-flash').click()
    await expect(confirm).toContainText(asked)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('model-menu')).toBeHidden()
    // A level of it. Its highest level is also its default, and says both (s19-spec-5).
    await trigger.click()
    await page.getByTestId('model-effort').hover()
    await expectEffortMarks(page.getByTestId('model-effort-max'))
    await page.getByTestId('model-effort-high').click()
    await expect(confirm).toContainText(asked)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('model-menu')).toBeHidden()
    // Only the newest GLM generation and the two separate Flash families are in the main list.
    // evaluateAll does not wait for the menu to render, so wait on the count first.
    await trigger.click()
    await expect(page.locator('[data-testid^="model-row-zhipu-"]')).toHaveCount(3)
    expect(
      await page
        .locator('[data-testid^="model-row-zhipu-"]')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-testid'))),
    ).toEqual([
      'model-row-zhipu-glm-5.3',
      'model-row-zhipu-glm-5.3-flash',
      'model-row-zhipu-glm-5.3-flashx',
    ])
    await page.getByTestId('model-more').click()
    await expect(page.getByTestId('model-row-zhipu-glm-4.6')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('model-menu')).toBeHidden()
    // A model typed for it.
    await trigger.click()
    await page.getByTestId('model-more').click()
    await page.getByTestId('model-type-zhipu').click()
    await page.getByTestId('type-model-input').fill('glm-own')
    await page.getByTestId('type-model-use').click()
    await expect(confirm).toContainText(asked)
    await page.keyboard.press('Escape')

    // Nothing was chosen and nothing sent: the session is where it was.
    await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 Flash · Max')
    expect(await routeCalls(app, 'session.selectModel')).toBe(0)
    expect(await routeCalls(app, 'chat.send')).toBe(1)
    expect(server.requests).toHaveLength(1)
    expect(zhipu.requests).toHaveLength(0)
  } finally {
    await app.close()
  }
})

test('in a task, the text-only rows are greyed and say why: Ollama’s and a typed model’s (旧 40, 旧 108, 验收 35)', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const userData = makeUserDataDir('model-task-rows')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    const trigger = page.getByTestId('model-menu-trigger')
    const current = page.getByTestId('model-menu-current')
    const menu = page.getByTestId('model-menu')
    const reason = 'Working in a folder needs a model that can use tools'
    // A chat lists them as any other row.
    await trigger.click()
    await expect(page.getByTestId('model-row-ollama-qwen3:8b')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await page.keyboard.press('Escape')
    // A closing menu stays on screen until its exit has played out, and its rows still answer: wait
    // for it to be gone, so the next open is a new menu and no row below is read off the old one.
    await expect(menu).toBeHidden()

    await page.getByTestId('folder-toggle').click()
    await expect(page.getByTestId('folder-toggle')).toHaveAttribute('aria-checked', 'true')
    await trigger.click()
    await expect(menu).toBeVisible()
    const ollamaRow = page.getByTestId('model-row-ollama-qwen3:8b')
    await expect(ollamaRow).toHaveAttribute('aria-disabled', 'true')
    await expect(ollamaRow).toContainText(reason)
    // A verified row stays selectable.
    await expect(page.getByTestId('model-row-anthropic-claude-sonnet-5-5')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    )
    // A greyed row does nothing. The row takes no pointer events, so only a `force` click can be
    // made; `force` does not wait for the row to be on screen, so that is asserted first.
    await expect(ollamaRow).toBeVisible()
    await ollamaRow.click({ force: true })
    await expect(current).toHaveText('Opus 5.5 · Medium')

    // A typed id holds text conversations only: its row, once it is the session's, is greyed too.
    await page.getByTestId('model-more').click()
    await page.getByTestId('model-type-anthropic').click()
    await page.getByTestId('type-model-input').fill('claude-own-model')
    await page.getByTestId('type-model-use').click()
    await expect(current).toHaveText('claude-own-model')
    await expect(menu).toBeHidden()
    await trigger.click()
    await expect(menu).toBeVisible()
    const typedRow = page.getByTestId('model-row-anthropic-claude-own-model')
    await expect(typedRow).toHaveAttribute('aria-disabled', 'true')
    await expect(typedRow).toContainText(reason)
  } finally {
    await app.close()
  }
})

test('list-and-model-menu 验收 9: while a reply streams, the thinking levels say a change starts with the next message and restarts the cache (旧 186)', async () => {
  const hold = deferred()
  anthropic = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'text', text: 'Still ' },
          { type: 'wait', until: hold.promise },
          { type: 'text', text: 'going.' },
        ],
        delayMs: 5,
      },
    ],
  })
  const userData = makeUserDataDir('model-cache-note')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    await send(page, 'a long answer')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Still')
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-effort').hover()
    await expect(page.getByTestId('model-effort-current')).toHaveText('Medium')
    await expect(page.getByTestId('model-next-message')).toHaveText(
      'Takes effect from the next message',
    )
    await expect(page.getByTestId('model-effort-note')).toHaveText(EFFORT_NOTE)
    await expect(page.getByTestId('model-next-message-cache')).toHaveText(
      'Takes effect from the next message · Changing it makes the cache start over',
    )
    hold.resolve()
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('「用新模型开新会话」 during a Run asks to leave first: staying keeps the session, stopping opens the empty one (旧 185)', async () => {
  // One reply on Ollama, held open after its first chunk: a Run in progress, history on this computer.
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5, holdAfter: 1 })
  const server = ollama
  const userData = makeUserDataDir('model-new-chat-leave')
  seedConfig(userData, {
    locale: 'en',
    provider: { id: 'ollama', modelId: 'qwen3:8b' },
    providerConfig: { ollama: { baseURL: server.baseURL } },
  })
  const { app, page } = await launchTenon({ userData, env: { ZHIPU_API_KEY: 'e2e-zhipu-key' } })
  try {
    await send(page, 'keep this local')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('local')
    const dialog = page.getByTestId('leave-run')
    const newChatWithZhipu = async (): Promise<void> => {
      await page.getByTestId('model-menu-trigger').click()
      await page.getByTestId('model-row-zhipu-glm-5.3-flash').click()
      await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
      await page.getByTestId('model-confirm-new-chat').click()
      await expect(dialog).toBeVisible()
    }
    await newChatWithZhipu()
    await dialog.getByTestId('leave-stay').click()
    await expect(dialog).toBeHidden()
    // Nothing moved: the same session, its Run still going.
    await expect(page.getByTestId('user-text')).toHaveText('keep this local')
    await expect(page.getByTestId('composer-stop')).toBeVisible()

    await newChatWithZhipu()
    await dialog.getByTestId('leave-stop').click()
    // A new, empty chat on the new model, none of the old content.
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(page.getByTestId('user-message')).toHaveCount(0)
    await expect(page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 Flash · Max')
    expect(server.requests).toHaveLength(1)
  } finally {
    server.release()
    await app.close()
  }
})

test('writes the default model only when the card’s model field changed (旧 187)', async () => {
  const userData = makeUserDataDir('model-card')
  seedConfig(userData, { locale: 'en', provider: { id: 'anthropic', modelId: 'claude-opus-5-5' } })
  const { app, page } = await launchTenon({ userData })
  try {
    // presentation-r1 §点名 (b): acceptance 33's premise is that all three defaults exist.
    expect(
      await page.evaluate(() =>
        window.tenon.invoke('provider.select', {
          providerId: 'anthropic',
          modelId: 'claude-opus-5-5',
        }),
      ),
    ).toEqual({ ok: true, data: { ok: true } })
    await page.getByTestId('account-row').click()
    await page.getByTestId('account-providers').click()
    await page.getByTestId('provider-switch-zhipu').click()
    await page.getByTestId('provider-config-apiKey').fill('e2e-zhipu-key')
    await page.getByTestId('provider-save').click()
    await expect(page.getByTestId('provider-settings')).toBeHidden()
    const untouched = (await page.evaluate(() => window.tenon.invoke('config.get', {}))) as {
      data: { provider: unknown; defaultModelByProfile: unknown }
    }
    expect(untouched.data.provider).toEqual({ id: 'anthropic', modelId: 'claude-opus-5-5' })
    expect(untouched.data.defaultModelByProfile).toEqual({
      chat: { id: 'anthropic', modelId: 'claude-opus-5-5' },
      cowork: { id: 'anthropic', modelId: 'claude-opus-5-5' },
    })
    // Changing the field writes both profiles' defaults and `provider`.
    await page.getByTestId('account-row').click()
    await page.getByTestId('account-providers').click()
    await page.getByTestId('provider-switch-zhipu').click()
    await page.getByTestId('model-select').selectOption('glm-5.3-flash')
    await page.getByTestId('provider-save').click()
    await expect(page.getByTestId('provider-settings')).toBeHidden()
    const changed = (await page.evaluate(() => window.tenon.invoke('config.get', {}))) as {
      data: { provider: unknown; defaultModelByProfile: unknown }
    }
    const selection = { id: 'zhipu', modelId: 'glm-5.3-flash' }
    expect(changed.data.provider).toEqual(selection)
    expect(changed.data.defaultModelByProfile).toEqual({ chat: selection, cowork: selection })
  } finally {
    await app.close()
  }
})

test('keeps a default per profile: a new session in each starts on it (旧 37)', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const userData = makeUserDataDir('model-profiles')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    // The chat on screen chooses X in the menu.
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-row-anthropic-claude-opus-5-5').click()
    await expect(page.getByTestId('model-menu-current')).toHaveText('Opus 5.5 · Medium')
    // A task session (its mode chosen over IPC here, not through the switch) chooses Y.
    const choice = await page.evaluate(async () => {
      const task = crypto.randomUUID()
      const chat = crypto.randomUUID()
      await window.tenon.invoke('session.selectProfile', { sessionId: task, profile: 'cowork' })
      await window.tenon.invoke('session.selectModel', {
        sessionId: task,
        providerId: 'anthropic',
        modelId: 'claude-haiku-4-5-20251001',
        effort: null,
      })
      // New sessions of each profile start on that profile's default.
      const nextTask = crypto.randomUUID()
      await window.tenon.invoke('session.selectProfile', { sessionId: nextTask, profile: 'cowork' })
      return {
        task: await window.tenon.invoke('session.modelChoice', { sessionId: nextTask }),
        chat: await window.tenon.invoke('session.modelChoice', { sessionId: chat }),
      }
    })
    expect(choice.task).toMatchObject({ ok: true, data: { modelId: 'claude-haiku-4-5-20251001' } })
    expect(choice.chat).toMatchObject({ ok: true, data: { modelId: 'claude-opus-5-5' } })
  } finally {
    await app.close()
  }
})

test('presentation-r1 验收 11 / presentation-r1 不变量 7: with history only on this computer, 改用 a public provider opens its confirmation and sends nothing to it before 切换', async () => {
  ollama = await startFakeOpenAI({ chunks: ['local history'] })
  zhipu = await startFakeOpenAI({ chunks: ['public reply'] })
  const userData = makeUserDataDir('blocked-local-to-public')
  seedConfig(userData, localSeed(ollama.baseURL))
  const { app, page } = await launchTenon({
    userData,
    env: {
      ...COUNT_ROUTES,
      ZHIPU_API_KEY: 'e2e-public-key',
      ...originMap({ [ZHIPU_ORIGIN]: zhipu.baseURL }),
    },
  })
  try {
    await send(page, 'stays local')
    await expect(page.getByTestId('assistant-text')).toHaveText('local history')
    await removeLocal(page)
    // A different window/settings card moves the default to a provider without a key.
    expect(
      await page.evaluate(() =>
        window.tenon.invoke('provider.select', {
          providerId: 'anthropic',
          modelId: 'claude-opus-5-5',
        }),
      ),
    ).toEqual({ ok: true, data: { ok: true } })
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(page.getByTestId('composer-send-block')).toHaveAttribute(
      'data-reason',
      'modelUnusable',
    )
    await expect(page.getByTestId('composer-switch-model')).toHaveText(
      // §输入框: the first listing: 'main' row in catalogue order, not the provider's default.
      'Switch to Zhipu GLM GLM-5.3',
    )
    await page.getByTestId('composer-switch-model').click()
    await expect(page.getByTestId('model-menu')).toBeVisible()
    await expect(page.getByTestId('model-confirm')).toContainText(HELD_FOR_ZHIPU)
    expect(await routeCalls(app, 'session.selectModel')).toBe(0)
    // The local history already recorded Ollama; the public target must remain unselected.
    expect(
      named(tapeFacts(userData), 'session/model_selected').filter(
        (fact) => fact.payload['providerId'] === 'zhipu',
      ),
    ).toHaveLength(0)
    expect(zhipu.requests).toHaveLength(0)
    expect(ollama.requests).toHaveLength(1)
    await page.getByTestId('model-confirm-switch').click()
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(page.getByTestId('composer-send-block')).toHaveCount(0)
    expect(await routeCalls(app, 'session.selectModel')).toBe(1)
    await send(page, 'now public')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('public reply')
    expect(zhipu.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

const OPUS = { id: 'anthropic', modelId: 'claude-opus-5-5' }
const GLM = { id: 'zhipu', modelId: 'glm-5.3' }
const USE_MAX = 'Use Max'
const USE_MEDIUM = 'Use Medium'
const KEEP_EFFORT = 'Keep current effort'
const NOTICE = 'Most tasks don’t need Max effort'
const USE_NOTE =
  'Max may not give you a better answer. It takes much longer and uses more of your quota.'

function effortNotice(page: Page, title = NOTICE): Locator {
  return page.getByRole('dialog', { name: title })
}

async function pickEffort(page: Page, effort: string): Promise<void> {
  const trigger = page.getByTestId('model-menu-trigger')
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click()
  await clickEffortInOpenMenu(page, effort)
}

async function clickEffortInOpenMenu(page: Page, effort: string): Promise<void> {
  await page.getByTestId('model-effort').hover()
  await page.getByTestId(`model-effort-${effort}`).click()
}

interface SelectionRequest {
  readonly sessionId: string
  readonly providerId: string
  readonly modelId: string
  readonly effort: string | null
  readonly intent?: 'row' | 'effort' | 'confirm'
  readonly confirmedHost?: string
  readonly capabilitySource?: SessionModelChoice['capabilitySource']
}

interface SelectionReply {
  readonly host?: string
  readonly fail?: boolean
  readonly pause?: boolean
}

/** Observe the real route, optionally replaying one main-process refusal per scripted request. */
async function watchSelections(app: ElectronApplication, replies: readonly SelectionReply[] = []) {
  const handle = await app.evaluateHandle(({ ipcMain }, scripted) => {
    const routes = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
      string,
      (event: unknown, payload: unknown) => unknown
    >
    const route = routes.get('session.selectModel')
    if (route === undefined) throw new Error('no session.selectModel handler')
    const calls: SelectionRequest[] = []
    const gate = Promise.withResolvers<void>()
    routes.set('session.selectModel', async (event, payload) => {
      const reply = scripted[calls.length]
      calls.push(payload as SelectionRequest)
      if (reply?.pause) await gate.promise
      if (reply?.host !== undefined)
        return { ok: true, data: { ok: false, code: 'needs-confirm', host: reply.host } }
      if (reply?.fail)
        return { ok: true, data: { ok: false, code: 'invalid-value', configKey: null } }
      return route(event, payload)
    })
    return { calls, release: gate.resolve }
  }, replies)
  return {
    calls: () => handle.evaluate(({ calls }) => calls),
    release: () => handle.evaluate(({ release }) => release()),
  }
}

type Catalogue = 'no-medium' | 'default-max' | 'empty' | 'unavailable' | 'no-effort' | 'loading'

/** Keep the genuine list shape and change only its rows or its read result. */
async function replaceCatalogue(app: ElectronApplication, variant: Catalogue) {
  const handle = await app.evaluateHandle(({ ipcMain }, kind) => {
    const routes = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
      string,
      (event: unknown, payload: unknown) => unknown
    >
    const route = routes.get('provider.list')
    if (route === undefined) throw new Error('no provider.list handler')
    const gate = Promise.withResolvers<void>()
    let reads = 0
    routes.set('provider.list', async (event, payload) => {
      reads++
      if (kind === 'loading') await gate.promise
      if (kind === 'empty') return { ok: true, data: [] }
      if (kind === 'unavailable') throw new Error('controlled catalogue read failure')
      const result = (await route(event, payload)) as IpcResult<ProviderEntryContract[]>
      if (!result.ok || kind === 'loading') return result
      const data = structuredClone(result.data)
      const model = data
        .find((entry) => entry.id === 'anthropic')
        ?.models.find((row) => row.id === 'claude-opus-5-5')
      if (model === undefined) throw new Error('missing fixture model')
      if (kind === 'no-effort') {
        delete model.defaultEffort
        delete model.effortLevels
      } else if (kind === 'no-medium') {
        model.defaultEffort = 'low'
        model.effortLevels = ['low', 'high', 'max']
      } else {
        model.defaultEffort = 'max'
      }
      return { ok: true, data }
    })
    return { readCount: () => reads, release: gate.resolve }
  }, variant)
  return {
    reads: () => handle.evaluate(({ readCount }) => readCount()),
    release: () => handle.evaluate(({ release }) => release()),
  }
}

async function launchEffort(
  tag: string,
  options: { locale?: 'en' | 'zh-CN'; provider?: typeof OPUS } = {},
) {
  const userData = makeUserDataDir(tag)
  const pinned = options.provider ?? OPUS
  seedConfig(userData, {
    locale: options.locale ?? 'en',
    provider: pinned,
    defaultModelByProfile: { chat: pinned, cowork: pinned },
  })
  return {
    ...(await launchTenon({
      userData,
      env: { ANTHROPIC_API_KEY: 'e2e-test-key', ZHIPU_API_KEY: 'e2e-test-key' },
    })),
    userData,
  }
}

test('max-effort-notice 验收 1：用中和用最高只提交实际选择', async () => {
  const { app, page } = await launchEffort('effort-recommend-medium')
  try {
    const requests = await watchSelections(app)
    const current = page.getByTestId('model-menu-current')
    await expect(current).toHaveText('Opus 5.5 · Medium')
    const dialog = effortNotice(page)
    const useMax = dialog.getByRole('button', { name: USE_MAX })
    const useMedium = dialog.getByRole('button', { name: USE_MEDIUM })

    await pickEffort(page, 'max')
    await expect(dialog).toBeVisible()
    await expect(current).toHaveText('Opus 5.5 · Medium')
    expect(await requests.calls()).toEqual([])
    expect((await useMax.boundingBox())!.x).toBeLessThan((await useMedium.boundingBox())!.x)
    await useMedium.click()
    await expect(dialog).toBeHidden()
    await expect.poll(requests.calls).toEqual([
      {
        sessionId: expect.any(String),
        providerId: 'anthropic',
        modelId: 'claude-opus-5-5',
        effort: 'medium',
        intent: 'effort',
      },
    ])

    await pickEffort(page, 'low')
    await expect(current).toHaveText('Opus 5.5 · Low')
    await pickEffort(page, 'max')
    await expect(dialog).toBeVisible()
    expect((await requests.calls()).map((call) => call.effort)).toEqual(['medium', 'low'])
    await useMedium.click()
    await expect(current).toHaveText('Opus 5.5 · Medium')

    await pickEffort(page, 'high')
    await expect(current).toHaveText('Opus 5.5 · High')
    await pickEffort(page, 'max')
    await expect(dialog).toBeVisible()
    expect((await requests.calls()).map((call) => call.effort)).toEqual([
      'medium',
      'low',
      'medium',
      'high',
    ])
    await useMax.click()
    await expect(current).toHaveText('Opus 5.5 · Max')
    expect((await requests.calls()).map((call) => call.effort)).toEqual([
      'medium',
      'low',
      'medium',
      'high',
      'max',
    ])
  } finally {
    await app.close()
  }
})

for (const { variant, provider, name, start } of [
  { variant: 'GLM', provider: GLM, name: 'GLM-5.3', start: 'low' },
  { variant: 'no-medium', provider: OPUS, name: 'Opus 5.5', start: 'high' },
  { variant: 'default-max', provider: OPUS, name: 'Opus 5.5', start: 'low' },
] as const) {
  test(`max-effort-notice 验收 2：无中档或默认最高可保持原档 · ${variant}`, async () => {
    const { app, page } = await launchEffort('effort-keep-' + variant, { provider })
    try {
      if (variant !== 'GLM') {
        await replaceCatalogue(app, variant)
        await page.reload()
      }
      const requests = await watchSelections(app)
      const current = page.getByTestId('model-menu-current')
      await expect(current).toHaveText(`${name} · ${variant === 'no-medium' ? 'Low' : 'Max'}`)
      await pickEffort(page, start)
      await expect(current).toHaveText(`${name} · ${start === 'low' ? 'Low' : 'High'}`)
      await pickEffort(page, 'max')
      const dialog = effortNotice(page)
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('button', { name: USE_MEDIUM })).toHaveCount(0)
      await dialog.getByRole('button', { name: KEEP_EFFORT }).click()
      await expect(dialog).toBeHidden()
      await expect(current).toHaveText(`${name} · ${start === 'low' ? 'Low' : 'High'}`)
      expect((await requests.calls()).map((call) => call.effort)).toEqual([start])

      await pickEffort(page, 'max')
      await dialog.getByRole('button', { name: USE_MAX }).click()
      await expect(current).toHaveText(`${name} · Max`)
      expect((await requests.calls()).map((call) => call.effort)).toEqual([start, 'max'])
    } finally {
      await app.close()
    }
  })
}

test('max-effort-notice 验收 3：重复、默认、恢复及缺行不提醒 · 已有会话', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['unused'] })
  zhipu = await startFakeOpenAI({ chunks: ['fake answer'] })
  const userData = makeUserDataDir('effort-no-automatic-notice')
  seedConfig(userData, {
    locale: 'en',
    provider: OPUS,
    defaultModelByProfile: { chat: OPUS, cowork: OPUS },
  })
  const env = {
    ...providerEnv(anthropic.baseURL, { [ZHIPU_ORIGIN]: zhipu.baseURL }),
    ZHIPU_API_KEY: 'e2e-test-key',
  }
  const first = await launchTenon({ userData, env })
  try {
    const { page, app } = first
    const current = page.getByTestId('model-menu-current')
    const requests = await watchSelections(app)
    await expect(current).toHaveText('Opus 5.5 · Medium')
    await pickEffort(page, 'high')
    await expect(current).toHaveText('Opus 5.5 · High')
    await expect(effortNotice(page)).toBeHidden()
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-row-zhipu-glm-5.3').click()
    await expect(current).toHaveText('GLM-5.3 · Max')
    await expect(effortNotice(page)).toBeHidden()
    await pickEffort(page, 'max')
    await expect
      .poll(async () => (await requests.calls()).map((call) => call.effort))
      .toEqual(['high', null, 'max'])
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(effortNotice(page)).toBeHidden()
    await send(page, 'a saved conversation')
    await expect(page.getByTestId('assistant-text')).toHaveText('fake answer')
  } finally {
    await first.app.close()
  }
  const reopened = await launchTenon({ userData, env })
  try {
    await expect(reopened.page.getByTestId('user-text')).toHaveText('a saved conversation')
    await expect(reopened.page.getByTestId('model-menu-current')).toHaveText('GLM-5.3 · Max')
    await expect(effortNotice(reopened.page)).toBeHidden()
  } finally {
    await reopened.app.close()
  }
})

for (const mode of ['loading', 'empty', 'unavailable', 'no-effort'] as const) {
  test(`max-effort-notice 验收 3：重复、默认、恢复及缺行不提醒 · ${mode}`, async () => {
    const { app, page } = await launchEffort('missing-effort-' + mode)
    try {
      const catalogue = await replaceCatalogue(app, mode)
      const requests = await watchSelections(app)
      await page.reload()
      await expect.poll(catalogue.reads).toBeGreaterThan(0)
      await page.getByTestId('model-menu-trigger').click()
      await expect(page.getByTestId('model-menu')).toBeVisible()
      if (mode === 'no-effort')
        await expect(page.getByTestId('model-row-anthropic-claude-opus-5-5')).toBeVisible()
      else await expect(page.getByTestId('model-row-anthropic-claude-opus-5-5')).toHaveCount(0)
      await expect(page.getByTestId('model-effort')).toHaveCount(0)
      await expect(effortNotice(page)).toBeHidden()
      expect(await requests.calls()).toEqual([])
      await catalogue.release()
    } finally {
      await app.close()
    }
  })
}

async function chooseMaxWithKeyboard(page: Page): Promise<void> {
  const trigger = page.getByTestId('model-menu-trigger')
  await expect(page.getByTestId('model-menu')).toHaveCount(0)
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  // Scrolling a row under the stationary pointer can move focus to that row.
  await page.mouse.move(0, 0)
  await trigger.press('Enter')
  await expect(page.getByTestId('model-row-anthropic-claude-opus-5-5')).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByTestId('model-manage')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByTestId('model-more')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByTestId('model-effort')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('model-effort-low')).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByTestId('model-effort-max')).toBeFocused()
  await page.keyboard.press('Enter')
}

for (const locale of ['en', 'zh-CN'] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`max-effort-notice 验收 4：紧凑弹窗双语、键盘与取消 · ${locale} · ${colorScheme}`, async () => {
      const { app, page } = await launchEffort('notice-keyboard', { locale })
      try {
        const english = locale === 'en'
        const trigger = page.getByTestId('model-menu-trigger')
        const requests = await watchSelections(app)
        const dialog = effortNotice(page, english ? NOTICE : '多数任务用不着最高档')
        const description = dialog.getByText(
          english ? USE_NOTE : '最高档不一定答得更好，但会慢很多，额度也用得更快。',
        )
        const useMax = dialog.getByRole('button', { name: english ? USE_MAX : '用最高' })
        const medium = dialog.getByRole('button', { name: english ? USE_MEDIUM : '用中' })
        const keep = dialog.getByRole('button', { name: english ? KEEP_EFFORT : '保持当前档' })
        const close = dialog.getByRole('button', { name: english ? 'Close' : '关闭' })
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.getByTestId('model-menu-current')).toHaveText(
          english ? 'Opus 5.5 · Medium' : 'Opus 5.5 · 中',
        )
        await chooseMaxWithKeyboard(page)
        await expect(medium).toBeFocused()
        await expect(description).toBeVisible()
        await expect.poll(async () => (await dialog.boundingBox())?.width).toBe(340)
        const box = (await dialog.boundingBox())!
        const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
        expect(box.width).toBe(340)
        expect(box.x * 2 + box.width).toBeCloseTo(viewport.width, 0)
        expect(box.y * 2 + box.height).toBeCloseTo(viewport.height, 0)
        const leftAction = (await useMax.boundingBox())!
        const rightAction = (await medium.boundingBox())!
        expect(rightAction.x - leftAction.x - leftAction.width).toBeCloseTo(8)
        const closeBox = (await close.boundingBox())!
        expect(closeBox.x).toBeGreaterThan(box.x + box.width / 2)
        expect(closeBox.y).toBeLessThan(rightAction.y)
        await page.keyboard.press('Tab')
        await expect(dialog.locator(':focus')).toHaveCount(1)
        await page.keyboard.press('Shift+Tab')
        await expect(medium).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(dialog.locator(':focus')).toHaveCount(1)
        await page.keyboard.press('Tab')
        await expect(medium).toBeFocused()

        await page.keyboard.press('Escape')
        await expect(dialog).toBeHidden()
        await expect(trigger).toBeFocused()
        expect(await requests.calls()).toEqual([])

        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0]!.setContentSize(800, 520),
        )
        await page.waitForFunction(() => innerWidth === 800 && innerHeight === 520)
        await chooseMaxWithKeyboard(page)
        await expect(medium).toBeFocused()
        await expect(description).toBeInViewport({ ratio: 1 })
        expect(
          await description.evaluate((element) => ({
            clipped:
              element.scrollHeight > element.clientHeight ||
              element.scrollWidth > element.clientWidth,
          })),
        ).toEqual({ clipped: false })
        await expect.poll(async () => (await dialog.boundingBox())?.width).toBe(340)
        const narrowBox = (await dialog.boundingBox())!
        expect(narrowBox.x).toBeGreaterThanOrEqual(12)
        expect(800 - narrowBox.x - narrowBox.width).toBeGreaterThanOrEqual(12)
        await close.click()
        await expect(dialog).toBeHidden()
        await expect(trigger).toBeFocused()
        expect(await requests.calls()).toEqual([])

        await chooseMaxWithKeyboard(page)
        await expect(medium).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(dialog).toBeHidden()
        await expect
          .poll(async () => (await requests.calls()).map((call) => call.effort))
          .toEqual(['medium'])
        await expect(trigger).toBeFocused()

        await trigger.click()
        await page.getByTestId('model-row-zhipu-glm-5.3').click()
        await expect(page.getByTestId('model-menu-current')).toHaveText(
          english ? 'GLM-5.3 · Max' : 'GLM-5.3 · 最高',
        )
        await pickEffort(page, 'high')
        await expect(page.getByTestId('model-menu-current')).toHaveText(
          english ? 'GLM-5.3 · High' : 'GLM-5.3 · 高',
        )
        await chooseMaxWithKeyboard(page)
        await expect(keep).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(dialog.locator(':focus')).toHaveCount(1)
        await page.keyboard.press('Shift+Tab')
        await expect(keep).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(dialog).toBeHidden()
        await expect(trigger).toBeFocused()
        expect((await requests.calls()).map((call) => call.effort)).toEqual([
          'medium',
          null,
          'high',
        ])
      } finally {
        await app.close()
      }
    })
  }
}

test('max-effort-notice 验收 5：只改档、下一条生效与失败保留', async () => {
  const wait = deferred()
  anthropic = await startFakeAnthropic({
    chunks: ['second answer'],
    replies: [
      {
        steps: [
          { type: 'text', text: 'first ' },
          { type: 'wait', until: wait.promise },
          { type: 'text', text: 'answer' },
        ],
      },
    ],
  })
  const userData = makeUserDataDir('effort-next-message')
  seedConfig(userData, {
    locale: 'en',
    provider: OPUS,
    defaultModelByProfile: { chat: OPUS, cowork: OPUS },
  })
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    const current = page.getByTestId('model-menu-current')
    await send(page, 'first question')
    await expect(page.getByTestId('assistant-text')).toHaveText('first')
    await expect(current).toHaveText('Opus 5.5 · Medium')
    const defaults = await defaultsOf(page)
    const requests = await watchSelections(app, [
      {},
      { fail: true },
      {},
      { fail: true, pause: true },
    ])
    await page.getByTestId('model-menu-trigger').click()
    await page.getByTestId('model-effort').hover()
    await expect(page.getByTestId('model-next-message')).toHaveText(
      'Takes effect from the next message',
    )
    await expect(page.getByTestId('model-next-message-cache')).toHaveText(
      'Takes effect from the next message · Changing it makes the cache start over',
    )
    await page.getByTestId('model-effort-max').click()
    await effortNotice(page).getByRole('button', { name: USE_MAX }).click()
    await expect(current).toHaveText('Opus 5.5 · Max')
    expect(await requests.calls()).toEqual([
      {
        sessionId: expect.any(String),
        providerId: 'anthropic',
        modelId: 'claude-opus-5-5',
        effort: 'max',
        intent: 'effort',
      },
    ])
    expect(anthropic.requests).toHaveLength(1)
    expect(anthropic.requests[0]?.body).not.toMatchObject({ output_config: { effort: 'max' } })
    wait.resolve()
    await expect(page.getByTestId('assistant-text')).toHaveText('first answer')
    await send(page, 'second question')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('second answer')
    expect(anthropic.requests).toHaveLength(2)
    expect(anthropic.requests[1]?.body).toMatchObject({ output_config: { effort: 'max' } })

    await pickEffort(page, 'high')
    await expect(page.getByTestId('model-menu')).toBeHidden()
    await expect(current).toHaveText('Opus 5.5 · Max')
    expect((await requests.calls()).map((call) => call.effort)).toEqual(['max', 'high'])
    expect(await defaultsOf(page)).toEqual(defaults)
    expect(
      named(tapeFacts(userData), 'session/model_choice_set').map((fact) => fact.payload['effort']),
    ).toEqual(['max'])

    // An answer to the notice must obey the same failure rules as an ordinary level pick.
    await pickEffort(page, 'high')
    await expect(current).toHaveText('Opus 5.5 · High')
    const before = await requests.calls()
    expect(before.map((call) => call.effort)).toEqual(['max', 'high', 'high'])
    await pickEffort(page, 'max')
    const dialog = effortNotice(page)
    await expect(dialog).toBeVisible()
    expect(await requests.calls()).toEqual(before)
    await dialog.getByRole('button', { name: USE_MAX }).click()
    await expect(dialog).toBeHidden()
    const expected = [...before, before[0]]
    await expect.poll(requests.calls).toEqual(expected)
    await expect(current).toHaveText('Opus 5.5 · High')
    await requests.release()
    await awaitRendererAfterReply(page)
    await expect(current).toHaveText('Opus 5.5 · High')
    await expect(dialog).toBeHidden()
    await expect(page.getByTestId('model-menu')).toBeHidden()
    expect(await requests.calls()).toEqual(expected)
    expect(await defaultsOf(page)).toEqual(defaults)
    expect(anthropic.requests).toHaveLength(2)
    expect(
      named(tapeFacts(userData), 'session/model_choice_set').map((fact) => fact.payload['effort']),
    ).toEqual(['max', 'high'])
  } finally {
    wait.resolve()
    await app.close()
  }
})

const ANTHROPIC_HOST = 'api.anthropic.com'
const ANTHROPIC_CONFIRM = 'Earlier messages will be sent to api.anthropic.com'
const HELD_TEXT = 'waiting for the pending send'

/** Establish real local history, then move the default to an official public origin mapped to a fake. */
async function launchPublicEffort(tag: string, streaming = false) {
  const local = await startFakeOpenAI({
    chunks: ['local ', 'answer'],
    delayMs: 5,
    ...(streaming ? { holdAfter: 1 } : {}),
  })
  ollama = local
  const target = await startFakeAnthropic({ chunks: ['public answer'] })
  anthropic = target
  const userData = makeUserDataDir(tag)
  seedConfig(userData, localSeed(local.baseURL))
  const launched = await launchTenon({ userData, env: providerEnv(target.baseURL) })
  const { app, page } = launched
  try {
    await send(page, 'keep this local')
    await expect(page.getByTestId('assistant-text')).toHaveText(
      streaming ? 'local' : 'local answer',
    )
    if (!streaming) await expect(page.getByTestId('composer-stop')).toBeHidden()
    await removeLocal(page)
    expect(
      await page.evaluate(
        ({ id: providerId, modelId }) =>
          window.tenon.invoke('provider.select', { providerId, modelId }),
        OPUS,
      ),
    ).toEqual({ ok: true, data: { ok: true } })
    await page.getByTestId('model-menu-trigger').click()
    await expect(page.getByTestId('model-menu-current')).toHaveText('Opus 5.5 · Medium')
    const sessionId = await page.evaluate(async () => {
      const latest = (await window.tenon.invoke('session.latest', { limit: 1 })) as {
        ok: boolean
        data: { sessionId: string }
      }
      if (!latest.ok) throw new Error('session.latest failed')
      return latest.data.sessionId
    })
    return { ...launched, userData, local, target, sessionId }
  } catch (error) {
    local.release()
    await app.close()
    throw error
  }
}

for (const action of ['medium', 'max', 'cancel', 'new-chat'] as const) {
  test(`max-effort-notice 验收 6：菜单预判后切换、取消或另开会话 · ${action}`, async () => {
    const { app, page, userData, local, target, sessionId } = await launchPublicEffort(
      'effort-menu-preflight',
      action === 'new-chat',
    )
    try {
      const defaults = await defaultsOf(page)
      const requests = await watchSelections(app)
      const confirm = page.getByTestId('model-confirm')
      const current = page.getByTestId('model-menu-current')
      const dialog = effortNotice(page)
      const selected = action === 'medium' ? 'medium' : 'max'
      await pickEffort(page, 'max')
      await expect(dialog).toBeVisible()
      await expect(confirm).toBeHidden()
      expect(await requests.calls()).toEqual([])
      await dialog
        .getByRole('button', { name: selected === 'medium' ? USE_MEDIUM : USE_MAX })
        .click()
      await expect(confirm).toContainText(ANTHROPIC_CONFIRM)
      await expect(dialog).toBeHidden()
      expect(await requests.calls()).toEqual([])
      expect(named(tapeFacts(userData), 'session/model_choice_set')).toEqual([])
      expect(local.requests).toHaveLength(1)
      expect(target.requests).toHaveLength(0)
      await expect(page.getByTestId('queued-bubble')).toHaveCount(0)

      if (action === 'cancel') {
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('model-menu')).toBeHidden()
        await expect(current).toHaveText('Opus 5.5 · Medium')
        expect(await requests.calls()).toEqual([])
        expect(named(tapeFacts(userData), 'session/model_choice_set')).toEqual([])
      } else if (action === 'new-chat') {
        await page.getByTestId('model-confirm-new-chat').click()
        const leave = page.getByTestId('leave-run')
        await expect(leave).toBeVisible()
        await leave.getByTestId('leave-stay').click()
        await expect(leave).toBeHidden()
        await expect(page.getByTestId('user-text')).toHaveText('keep this local')
        await expect(page.getByTestId('composer-stop')).toBeVisible()
        await pickEffort(page, 'max')
        await dialog.getByRole('button', { name: USE_MAX }).click()
        await expect(confirm).toContainText(ANTHROPIC_CONFIRM)
        await page.getByTestId('model-confirm-new-chat').click()
        await leave.getByTestId('leave-stop').click()
        await expect(page.getByTestId('thread-empty')).toBeVisible()
        await expect(page.getByTestId('user-text')).toHaveCount(0)
        await expect(current).toHaveText('Opus 5.5 · Max')
        const calls = await requests.calls()
        expect(calls).toHaveLength(2)
        for (const call of calls) {
          expect(call.sessionId).not.toBe(sessionId)
          expect(call).toEqual({
            sessionId: expect.any(String),
            providerId: 'anthropic',
            modelId: 'claude-opus-5-5',
            effort: 'max',
            intent: 'row',
          })
        }
        expect(named(tapeFacts(userData), 'session/model_choice_set')).toEqual([])
      } else {
        await page.getByTestId('model-confirm-switch').click()
        await expect(page.getByTestId('model-menu')).toBeHidden()
        await expect(current).toHaveText(`Opus 5.5 · ${selected === 'max' ? 'Max' : 'Medium'}`)
        expect(await requests.calls()).toEqual([
          {
            sessionId,
            providerId: 'anthropic',
            modelId: 'claude-opus-5-5',
            effort: selected,
            intent: 'effort',
            confirmedHost: ANTHROPIC_HOST,
          },
        ])
        expect(
          named(tapeFacts(userData), 'session/model_choice_set').map((fact) => fact.payload),
        ).toEqual([{ providerId: 'anthropic', modelId: 'claude-opus-5-5', effort: selected }])
        expect(await defaultsOf(page)).toEqual(defaults)
      }
      expect(target.requests).toHaveLength(0)
    } finally {
      local.release()
      await app.close()
    }
  })
}

test('max-effort-notice 验收 7：模拟主机变化后菜单重问', async () => {
  const { app, page } = await launchEffort('effort-reconfirm-host')
  try {
    await expect(page.getByTestId('model-menu-current')).toHaveText('Opus 5.5 · Medium')
    const requests = await watchSelections(app, [
      { host: 'first.example.com' },
      { host: 'second.example.com' },
    ])
    const confirm = page.getByTestId('model-confirm')
    const switchHost = page.getByTestId('model-confirm-switch')
    const dialog = effortNotice(page)
    await pickEffort(page, 'max')
    await expect(dialog).toBeVisible()
    expect(await requests.calls()).toEqual([])
    await dialog.getByRole('button', { name: USE_MAX }).click()
    await expect(confirm).toContainText('Earlier messages will be sent to first.example.com')
    await expect(dialog).toBeHidden()
    const [first] = await requests.calls()
    const choice = {
      sessionId: expect.any(String),
      providerId: 'anthropic',
      modelId: 'claude-opus-5-5',
      effort: 'max',
      intent: 'effort',
    }
    expect(first).toEqual(choice)
    await switchHost.click()
    await expect(confirm).toContainText('Earlier messages will be sent to second.example.com')
    await expect(dialog).toBeHidden()
    expect(await requests.calls()).toEqual([
      first,
      { ...choice, sessionId: first!.sessionId, confirmedHost: 'first.example.com' },
    ])
    await switchHost.click()
    await expect(confirm).toBeHidden()
    await expect(dialog).toBeHidden()
    await expect(page.getByTestId('model-menu-current')).toHaveText('Opus 5.5 · Max')
    expect(await requests.calls()).toEqual([
      first,
      { ...choice, sessionId: first!.sessionId, confirmedHost: 'first.example.com' },
      { ...choice, sessionId: first!.sessionId, confirmedHost: 'second.example.com' },
    ])
  } finally {
    await app.close()
  }
})

/** Hold a single genuine facts reply as produced before the later real queued send. */
async function pauseMenuFacts(app: ElectronApplication) {
  const handle = await app.evaluateHandle(({ ipcMain }) => {
    const routes = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
      string,
      (event: unknown, payload: unknown) => unknown
    >
    const route = routes.get('session.facts')
    if (route === undefined) throw new Error('no session.facts handler')
    const gate = Promise.withResolvers<void>()
    const asked = Promise.withResolvers<unknown>()
    routes.set('session.facts', async (event, payload) => {
      routes.set('session.facts', route)
      const response = await route(event, payload)
      asked.resolve(response)
      await gate.promise
      return response
    })
    return { response: asked.promise, release: gate.resolve }
  })
  return {
    release: () => handle.evaluate(({ release }) => release()),
    response: () => handle.evaluate(({ response }) => response),
  }
}

async function sendIntoHold(page: Page, sessionId: string): Promise<void> {
  // The real queue can update while the menu or notice owns input focus. Use the normal send route
  // to model a send already in flight, so main still decides whether to hold and sends its own push.
  expect(
    await page.evaluate((payload) => window.tenon.invoke('chat.send', payload), {
      sessionId,
      text: HELD_TEXT,
    }),
  ).toEqual({ ok: true, data: { accepted: true, status: 'held' } })
  await expect(page.getByTestId('queued-bubble')).toContainText(HELD_TEXT)
}

async function awaitRendererAfterReply(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await window.tenon.invoke('session.latest', { limit: 1 })
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
  })
}

type HeldAction = 'cancel' | 'switch'

async function finishHeld(page: Page, action: HeldAction): Promise<void> {
  if (action === 'cancel') {
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('queued-bubble')).toContainText(HELD_TEXT)
  } else {
    await page.getByTestId('model-confirm-switch').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('public answer')
    await expect(page.getByTestId('queued-bubble')).toHaveCount(0)
  }
  await expect(page.getByTestId('model-menu')).toBeHidden()
}

function confirmedPending(sessionId: string): SelectionRequest {
  return {
    sessionId,
    providerId: 'anthropic',
    modelId: 'claude-opus-5-5',
    effort: null,
    intent: 'confirm',
    confirmedHost: ANTHROPIC_HOST,
    capabilitySource: 'builtin',
  }
}

async function reopenAfterHeld(page: Page): Promise<void> {
  // The closed popup can remain mounted while it animates out.
  const menu = page.getByTestId('model-menu')
  const trigger = page.getByTestId('model-menu-trigger')
  await expect(menu).toHaveCount(0)
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('model-confirm')).toHaveCount(0)
  await expect(page.getByTestId('model-effort')).toBeVisible()
  await clickEffortInOpenMenu(page, 'max')
}

for (const arrival of ['before-pick', 'before-answer'] as const) {
  for (const action of ['cancel', 'switch'] as const) {
    test(`max-effort-notice 验收 8：待发确认优先于预判及补问 · ${arrival} · ${action}`, async () => {
      const { app, page, userData, target, sessionId } = await launchPublicEffort(
        'effort-held-before-answer',
      )
      try {
        const requests = await watchSelections(app)
        const dialog = effortNotice(page)
        if (arrival === 'before-answer') {
          await pickEffort(page, 'max')
          await expect(dialog).toBeVisible()
        }
        await sendIntoHold(page, sessionId)
        await expect(page.getByTestId('model-confirm')).toContainText(ANTHROPIC_CONFIRM)
        await expect(page.getByTestId('model-effort-max')).toHaveCount(0)
        await expect(dialog).toBeHidden()
        expect(await requests.calls()).toEqual([])
        expect(named(tapeFacts(userData), 'session/model_choice_set')).toEqual([])
        expect(target.requests).toHaveLength(0)

        await finishHeld(page, action)
        expect(await requests.calls()).toEqual(
          action === 'cancel' ? [] : [confirmedPending(sessionId)],
        )
        expect(target.requests).toHaveLength(action === 'cancel' ? 0 : 1)
        await expect(dialog).toBeHidden()
        await reopenAfterHeld(page)
        await expect(dialog).toBeVisible()
        expect(await requests.calls()).toEqual(
          action === 'cancel' ? [] : [confirmedPending(sessionId)],
        )
      } finally {
        await app.close()
      }
    })
  }
}

for (const stale of ['level', 'notice', 'confirmation'] as const) {
  for (const action of ['cancel', 'switch'] as const) {
    test(`复现：max-effort-notice 验收 8 待发刷新中不接受旧选择 · ${stale} · ${action}`, async () => {
      const { app, page, userData, target, sessionId } =
        await launchPublicEffort('effort-held-refresh')
      try {
        const requests = await watchSelections(app)
        const dialog = effortNotice(page)
        const confirm = page.getByTestId('model-confirm')
        const max = page.getByTestId('model-effort-max')
        const useMax = dialog.getByRole('button', { name: USE_MAX })
        const switchHost = page.getByTestId('model-confirm-switch')
        const staleAction = { level: max, notice: useMax, confirmation: switchHost }[stale]
        if (stale === 'level') {
          await page.getByTestId('model-effort').hover()
        } else {
          await clickEffortInOpenMenu(page, 'max')
          if (stale === 'confirmation') {
            await useMax.click()
            await expect(confirm).toContainText(ANTHROPIC_CONFIRM)
            await expect(dialog).toBeHidden()
          }
        }
        await expect(staleAction).toBeVisible()
        await expect(staleAction).toBeEnabled()

        const release = await holdRoute(app, 'session.modelChoice')
        try {
          await sendIntoHold(page, sessionId)
          await expect.poll(() => heldRouteArrived(app)).toBe(true)
          await awaitRendererAfterReply(page)
          // The old surface can be removed or disabled while the pending choice is being read.
          if ((await staleAction.isVisible()) && (await staleAction.isEnabled())) {
            await staleAction.click()
          }
          await awaitRendererAfterReply(page)
          expect(await requests.calls()).toEqual([])
          expect(named(tapeFacts(userData), 'session/model_choice_set')).toEqual([])
          expect(target.requests).toHaveLength(0)
          await expect(page.getByTestId('queued-bubble')).toContainText(HELD_TEXT)
          await expect(dialog).toBeHidden()
        } finally {
          await release()
        }

        await expect(confirm).toContainText(ANTHROPIC_CONFIRM)
        await expect(dialog).toBeHidden()
        await finishHeld(page, action)
        const expected = action === 'cancel' ? [] : [confirmedPending(sessionId)]
        expect(await requests.calls()).toEqual(expected)
        expect(target.requests).toHaveLength(action === 'cancel' ? 0 : 1)
        expect(
          named(tapeFacts(userData), 'session/model_choice_set').map((fact) => fact.payload),
        ).toEqual(
          action === 'cancel'
            ? []
            : [{ providerId: 'anthropic', modelId: 'claude-opus-5-5', effort: null }],
        )
        await expect(dialog).toBeHidden()
        await reopenAfterHeld(page)
        await expect(dialog).toBeVisible()
        expect(await requests.calls()).toEqual(expected)
      } finally {
        await app.close()
      }
    })
  }
}

for (const source of ['preflight', 'main-refusal'] as const) {
  for (const order of ['effort-first', 'pending-open', 'pending-finished'] as const) {
    for (const action of ['cancel', 'switch'] as const) {
      test(`max-effort-notice 验收 8：待发确认优先于预判及补问 · ${source} · ${order} · ${action}`, async () => {
        const { app, page, userData, target, sessionId } =
          await launchPublicEffort('effort-pending-priority')
        try {
          const dialog = effortNotice(page)
          const confirm = page.getByTestId('model-confirm')
          const requests = await watchSelections(
            app,
            source === 'main-refusal' ? [{ host: ANTHROPIC_HOST, pause: true }] : [],
          )
          await pickEffort(page, 'max')
          await expect(dialog).toBeVisible()
          const facts = source === 'preflight' ? await pauseMenuFacts(app) : undefined
          if (source === 'main-refusal') {
            // Show the genuine local history to main and redact it only from the renderer's
            // one advisory read, so the choice reaches main's independent check.
            await omitMenuHistoryOnce(app)
          }
          await dialog.getByRole('button', { name: USE_MAX }).click()
          await expect(dialog).toBeHidden()
          const attempt = {
            sessionId,
            providerId: 'anthropic',
            modelId: 'claude-opus-5-5',
            effort: 'max',
            intent: 'effort',
          }
          const before = source === 'preflight' ? [] : [attempt]
          if (facts === undefined) {
            await expect.poll(requests.calls).toEqual(before)
          } else {
            expect(await facts.response()).toMatchObject({
              ok: true,
              data: { lastEndpoint: { reach: 'loopback' } },
            })
          }
          const release = facts?.release ?? requests.release

          if (order === 'effort-first') {
            await release()
            await expect(confirm).toContainText(ANTHROPIC_CONFIRM)
          }
          await sendIntoHold(page, sessionId)
          await expect(confirm).toContainText(ANTHROPIC_CONFIRM)
          if (order === 'pending-open') {
            await release()
            await awaitRendererAfterReply(page)
            await expect(confirm).toContainText(ANTHROPIC_CONFIRM)
          }
          expect(named(tapeFacts(userData), 'session/model_choice_set')).toEqual([])
          expect(target.requests).toHaveLength(0)
          expect(await requests.calls()).toEqual(before)

          await finishHeld(page, action)
          if (order === 'pending-finished') {
            await release()
            await awaitRendererAfterReply(page)
          }
          const finalCalls = action === 'cancel' ? before : [...before, confirmedPending(sessionId)]
          expect(await requests.calls()).toEqual(finalCalls)
          expect(target.requests).toHaveLength(action === 'cancel' ? 0 : 1)
          await expect(dialog).toBeHidden()
          await expect(page.getByTestId('model-menu')).toBeHidden()
          await reopenAfterHeld(page)
          await expect(dialog).toBeVisible()
          expect(await requests.calls()).toEqual(finalCalls)
          expect(
            named(tapeFacts(userData), 'session/model_choice_set').map((fact) => fact.payload),
          ).toEqual(
            action === 'cancel'
              ? []
              : [{ providerId: 'anthropic', modelId: 'claude-opus-5-5', effort: null }],
          )
        } finally {
          await app.close()
        }
      })
    }
  }
}

/** Simulate an advisory facts read that does not yet report an endpoint. */
async function omitMenuHistoryOnce(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    const routes = (ipcMain as unknown as Record<string, unknown>)['_invokeHandlers'] as Map<
      string,
      (event: unknown, payload: unknown) => unknown
    >
    const route = routes.get('session.facts')
    if (route === undefined) throw new Error('no session.facts handler')
    routes.set('session.facts', async (event, payload) => {
      routes.set('session.facts', route)
      const response = (await route(event, payload)) as IpcResult<{ lastEndpoint?: unknown }>
      if (!response.ok) return response
      const { lastEndpoint: _endpoint, ...data } = response.data
      return { ok: true, data }
    })
  })
}
