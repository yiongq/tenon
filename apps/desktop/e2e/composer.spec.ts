import { readFileSync, writeFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { startFakeOpenAI } from '../test/support/fake-openai.js'
import type { FakeOpenAI } from '../test/support/fake-openai.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import {
  COUNT_ROUTES,
  endCodes,
  newChatFromMenu,
  newChatFromSidebar,
  routeCalls,
} from './helpers/navigation.js'
import { expect, test } from './helpers/test.js'
import { providerEnv, recordPushes, send } from './helpers/tools.js'

/**
 * The composer's two rules the second review reopened (spec 02 §模型菜单与输入框「输入框」; plan step
 * 20): 「发送」 is disabled, with its reason, while the session is a task on a model that cannot send
 * tools — and only while it is (A15, §表外模型与不发工具); and Esc from the composer stops the Run
 * the stop button stands for, sending nothing typed (components.md:82).
 *
 * Also here: the box takes the keyboard when it is drawn (the window opening, a new conversation),
 * and a held Enter sends once (docs/ux/components.md §2 「输入框」).
 */
let anthropic: FakeAnthropic | undefined
let ollama: FakeOpenAI | undefined

test.afterEach(async () => {
  await anthropic?.close()
  await ollama?.close()
  anthropic = undefined
  ollama = undefined
})

/** The thread's user turns by text, and each assistant turn by its failure card's code (or none). */
async function threadOrder(page: Page): Promise<string[]> {
  return await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[data-testid="user-message"], [data-testid="assistant-message"]',
      ),
    ].map((turn) =>
      turn.getAttribute('data-testid') === 'user-message'
        ? `user: ${turn.querySelector('[data-testid="user-text"]')?.textContent ?? ''}`
        : `end: ${turn.querySelector('[data-testid="failure-card"]')?.getAttribute('data-code') ?? ''}`,
    ),
  )
}

test('a new session whose only model is text-only: 任务 disables 「发送」 and says why, 对话 enables it again (§模型菜单与输入框「提示与禁发」, A15)', async () => {
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
  const server = ollama
  const userData = makeUserDataDir('composer-text-only')
  // Ollama is the one provider there is (no key for anthropic or zhipu): both profiles' model.
  seedConfig(userData, {
    locale: 'zh-CN',
    provider: { id: 'ollama', modelId: 'qwen3:8b' },
    providerConfig: { ollama: { baseURL: server.baseURL } },
  })
  const { app, page } = await launchTenon({ userData, env: COUNT_ROUTES })
  try {
    const modes = page.getByTestId('folder-toggle')
    const block = page.getByTestId('composer-send-block')
    const sendButton = page.getByTestId('composer-send')
    const input = page.getByTestId('composer-input')
    await expect(modes).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByTestId('model-menu-current')).toHaveText('qwen3:8b')
    await input.fill('what can you do?')
    // A text conversation on it is fine.
    await expect(sendButton).toBeEnabled()
    await expect(block).toHaveCount(0)

    await page.getByTestId('folder-toggle').click()
    await expect(modes).toHaveAttribute('aria-checked', 'true')
    await expect(block).toHaveAttribute('data-reason', 'textOnlyTask')
    await expect(block).toHaveText('这个模型不能用工具。换一个模型，或关掉「在文件夹里工作」。')
    await expect(sendButton).toBeDisabled()
    // The reason is the button's description, not just text nearby.
    await expect(sendButton).toHaveAttribute('aria-describedby', 'composer-send-block')
    // Neither key sends it either.
    await input.fill('what can you do?')
    await input.press('Enter')
    await input.press('ControlOrMeta+Enter')
    await page.waitForTimeout(300)
    expect(await routeCalls(app, 'chat.send')).toBe(0)
    expect(await routeCalls(app, 'chat.sendNow')).toBe(0)
    await expect(page.getByTestId('user-message')).toHaveCount(0)
    expect(server.requests).toHaveLength(0)

    await page.getByTestId('folder-toggle').click()
    await expect(modes).toHaveAttribute('aria-checked', 'false')
    await expect(block).toHaveCount(0)
    await input.fill('what can you do?')
    await expect(sendButton).toBeEnabled()
    await input.press('Enter')
    await expect(page.getByTestId('user-text')).toHaveText('what can you do?')
    await expect(page.getByTestId('assistant-text')).toHaveText('local answer')
    expect(await routeCalls(app, 'chat.send')).toBe(1)
    expect(server.requests).toHaveLength(1)
    // A text conversation: no tools went out with it.
    expect(server.requests[0]?.body).not.toHaveProperty('tools')
  } finally {
    await app.close()
  }
})

// The mode switch changes the profile without the model menu, and the model in effect is that
// profile's default until one is chosen (§模型菜单与输入框): the menu follows the switch, so 「发送」
// is judged against the model the task would actually run on.
test('the model menu follows the mode switch: a task on its own verified default may send, though the chat’s model is text-only (§模型菜单与输入框「提示与禁发」)', async () => {
  ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const userData = makeUserDataDir('composer-profile-defaults')
  seedConfig(userData, {
    locale: 'en',
    provider: { id: 'ollama', modelId: 'qwen3:8b' },
    providerConfig: { ollama: { baseURL: ollama.baseURL } },
  })
  const file = configPathIn(userData)
  const config = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  config['defaultModelByProfile'] = {
    chat: { id: 'ollama', modelId: 'qwen3:8b' },
    cowork: { id: 'anthropic', modelId: 'claude-opus-5-5' },
  }
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`)
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    const modes = page.getByTestId('folder-toggle')
    const current = page.getByTestId('model-menu-current')
    const block = page.getByTestId('composer-send-block')
    const sendButton = page.getByTestId('composer-send')
    await page.getByTestId('composer-input').fill('what can you do?')
    await expect(current).toHaveText('qwen3:8b')
    await expect(sendButton).toBeEnabled()

    await page.getByTestId('folder-toggle').click()
    await expect(modes).toHaveAttribute('aria-checked', 'true')
    await expect(current).toHaveText('Opus 5.5 · Medium')
    await expect(block).toHaveCount(0)
    await expect(sendButton).toBeEnabled()

    await page.getByTestId('folder-toggle').click()
    await expect(modes).toHaveAttribute('aria-checked', 'false')
    await expect(current).toHaveText('qwen3:8b')
    await expect(block).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('presentation-r1 验收 10: no toggle after the first message; a task keeps its chip; selectProfile answers established', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const userData = makeUserDataDir('composer-established')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    await expect(page.getByTestId('folder-toggle')).toHaveAccessibleName('Work in a folder')
    await page.getByTestId('folder-toggle').click()
    await expect(page.getByTestId('folder-chip')).toHaveText('Session folder')
    await send(page, 'hello')
    await expect(page.getByTestId('assistant-text')).toHaveText('ok')
    await expect(page.getByTestId('folder-toggle')).toHaveCount(0)
    await expect(page.getByTestId('composer-lead').getByTestId('folder-chip')).toBeVisible()
    const result = await page.evaluate(async () => {
      const latest = (await window.tenon.invoke('session.latest', { limit: 1 })) as {
        data: { sessionId: string } | null
      }
      if (latest.data === null) throw new Error('no established session')
      return await window.tenon.invoke('session.selectProfile', {
        sessionId: latest.data.sessionId,
        profile: 'chat',
      })
    })
    expect(result).toEqual({ ok: true, data: { ok: false, code: 'established' } })
    await page.reload()
    await expect(page.getByTestId('assistant-text')).toHaveText('ok')
    await expect(page.getByTestId('folder-toggle')).toHaveCount(0)
    await expect(page.getByTestId('composer-lead').getByTestId('folder-chip')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('Esc in the composer stops a Run whose answer has not begun, and sends nothing typed there (§模型菜单与输入框「停止与发送」)', async () => {
  const hold = deferred()
  // The stream opens and says nothing until the test lets it (it never does).
  anthropic = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'wait', until: hold.promise },
          { type: 'text', text: 'never shown' },
        ],
      },
    ],
  })
  const server = anthropic
  const userData = makeUserDataDir('composer-esc')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({
    userData,
    env: { ...providerEnv(server.baseURL), ...COUNT_ROUTES },
  })
  try {
    await recordPushes(app)
    await send(page, 'think first')
    await expect(page.getByTestId('composer-stop')).toBeVisible()
    await expect.poll(() => server.requests.length).toBe(1)
    // The next message half typed while it waits: Esc is still the stop, not a send or a queue.
    const input = page.getByTestId('composer-input')
    await input.fill('then this')
    await expect(input).toBeFocused()
    await page.keyboard.press('Escape')

    await expect.poll(() => endCodes(app)).toEqual(['user-stopped'])
    expect(await routeCalls(app, 'chat.stop')).toBe(1)
    await expect.poll(() => server.aborted).toBe(true)
    await expect(page.getByTestId('composer-stop')).toHaveCount(0)
    expect(await routeCalls(app, 'chat.send')).toBe(1)
    expect(await routeCalls(app, 'chat.sendNow')).toBe(0)
    await expect(page.getByTestId('queued-bubble')).toHaveCount(0)
    // The Run wrote nothing: its end goes on a turn of its own, under the message it stopped.
    await expect(page.getByTestId('failure-card')).toHaveAttribute('data-code', 'user-stopped')
    expect(await threadOrder(page)).toEqual(['user: think first', 'end: user-stopped'])

    // Nothing left to stop: another Esc sends no stop.
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    expect(await routeCalls(app, 'chat.stop')).toBe(1)
    expect(server.requests).toHaveLength(1)
  } finally {
    hold.resolve()
    await app.close()
  }
})

test('the composer takes the keyboard when the window opens and when a new conversation starts: typing needs no click', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const userData = makeUserDataDir('composer-focus')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(anthropic.baseURL) })
  try {
    const input = page.getByTestId('composer-input')
    // Past the restore of the last conversation, which says so under the box and sends nothing.
    await expect(page.getByTestId('composer-disclaimer')).toBeVisible()
    // The window has just opened: what is typed lands in the box without a click.
    await expect(input).toBeFocused()
    await page.keyboard.type('first')
    await expect(input).toHaveValue('first')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('assistant-text')).toHaveText('ok')

    // 「新对话」 of the sidebar: the button that was pressed goes with the old window contents, and
    // the new box has the keyboard.
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('')
    await page.keyboard.type('second')
    await expect(input).toHaveValue('second')

    // File › New Chat, with the keyboard on nothing at all: the box is drawn anew and takes it.
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    })
    await newChatFromMenu(app)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('')
  } finally {
    await app.close()
  }
})

test('a held Enter sends once: its repeats send nothing and type no new line, and a held Shift+Enter keeps typing them', async () => {
  anthropic = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const userData = makeUserDataDir('composer-held-enter')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({
    userData,
    env: { ...providerEnv(anthropic.baseURL), ...COUNT_ROUTES },
  })
  try {
    const input = page.getByTestId('composer-input')
    const replies = page.getByTestId('assistant-text')
    // A reply is over when its text is there and the Run's stop button has gone.
    const over = async (count: number): Promise<void> => {
      await expect(replies).toHaveCount(count)
      await expect(page.getByTestId('composer-stop')).toHaveCount(0)
    }
    await expect(page.getByTestId('composer-disclaimer')).toBeVisible()

    // Playwright marks every `down` of a key that is already down as a repeat. The first press sends.
    await input.fill('one')
    await page.keyboard.down('Enter')
    await expect.poll(() => routeCalls(app, 'chat.send')).toBe(1)
    await over(1)
    await expect(input).toHaveValue('')
    // Something typed meanwhile and the key still down: the repeat neither sends it nor types a new line.
    await input.fill('two')
    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter')
    await page.waitForTimeout(300)
    expect(await routeCalls(app, 'chat.send')).toBe(1)
    await expect(input).toHaveValue('two')
    // Let go and press again: a new press sends.
    await page.keyboard.up('Enter')
    await page.keyboard.press('Enter')
    await expect.poll(() => routeCalls(app, 'chat.send')).toBe(2)
    await over(2)
    await expect(input).toHaveValue('')

    // Cmd/Ctrl+Enter is held back the same way.
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'
    await input.fill('three')
    await page.keyboard.down(modifier)
    await page.keyboard.down('Enter')
    await expect.poll(() => routeCalls(app, 'chat.send')).toBe(3)
    await over(3)
    await input.fill('four')
    await page.keyboard.down('Enter')
    await page.waitForTimeout(300)
    expect(await routeCalls(app, 'chat.send')).toBe(3)
    expect(await routeCalls(app, 'chat.sendNow')).toBe(0)
    await expect(input).toHaveValue('four')
    await page.keyboard.up('Enter')
    await page.keyboard.up(modifier)

    // Shift+Enter is a new line, and a held one goes on typing them.
    await input.fill('x')
    await page.keyboard.down('Shift')
    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    await page.keyboard.up('Shift')
    await expect(input).toHaveValue('x\n\n')
    expect(await routeCalls(app, 'chat.send')).toBe(3)
  } finally {
    await app.close()
  }
})
