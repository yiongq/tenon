import type { Locale } from './helpers/launch.js'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { COUNT_ROUTES, newChatFromSidebar, routeCalls } from './helpers/navigation.js'
import { expect, test } from './helpers/test.js'
import { providerEnv } from './helpers/tools.js'

/**
 * What a conversation with no message shows (docs/ux/components.md §3 「空对话」): a greeting for the
 * part of the day in the assistant's serif, and three starters. A starter puts its sentence in the
 * message box and the keyboard there; it sends nothing, and the user may edit it first. Which greeting
 * the hour gives is in test/renderer-greeting.test.ts, against a clock it is handed; here the real
 * window is whatever hour it is, so the greeting is read as any of the three.
 */
let fake: FakeAnthropic | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
})

const COPY = {
  en: {
    greeting: /^Good (morning|afternoon|evening)\. What would you like to do\?$/,
    starters: [
      'Help me see what is in this folder',
      'Make the text below clearer',
      'Explain a concept I do not understand',
    ],
  },
  'zh-CN': {
    greeting: /^(上午好|下午好|晚上好)，想做点什么？$/,
    starters: ['帮我梳理一下这个文件夹里有什么', '把下面这段话改得更清楚', '解释一个我不懂的概念'],
  },
} as const satisfies Record<Locale, { greeting: RegExp; starters: readonly string[] }>

for (const locale of ['en', 'zh-CN'] as const) {
  test(`an empty conversation greets and offers three starters; a starter fills the box, focuses it and sends nothing (${locale})`, async () => {
    fake = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
    const userData = makeUserDataDir(`empty-thread-${locale}`)
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({
      userData,
      env: { ...providerEnv(fake.baseURL), ...COUNT_ROUTES },
    })
    try {
      const copy = COPY[locale]
      const input = page.getByTestId('composer-input')
      const starters = page.getByTestId('thread-starter')
      // Past the restore of the last conversation, which keeps to its one muted line.
      await expect(page.getByTestId('composer-disclaimer')).toBeVisible()
      await expect(page.getByTestId('thread-greeting')).toHaveText(copy.greeting)
      await expect(starters).toHaveText([...copy.starters])

      // The second starter: its sentence is in the box, the keyboard is there, nothing went out.
      await starters.nth(1).click()
      await expect(input).toHaveValue(copy.starters[1])
      await expect(input).toBeFocused()
      await page.waitForTimeout(300)
      expect(await routeCalls(app, 'chat.send')).toBe(0)
      await expect(page.getByTestId('user-message')).toHaveCount(0)
      await expect(page.getByTestId('thread-empty')).toBeVisible()

      // It can be edited first; sending is the user's own Enter, and the greeting gives way to the message.
      await page.keyboard.type('。')
      await expect(input).toHaveValue(`${copy.starters[1]}。`)
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('user-text')).toHaveText(`${copy.starters[1]}。`)
      await expect(page.getByTestId('thread-empty')).toHaveCount(0)
      await expect(starters).toHaveCount(0)
      expect(await routeCalls(app, 'chat.send')).toBe(1)

      // A new conversation brings them back.
      await newChatFromSidebar(page)
      await expect(page.getByTestId('thread-greeting')).toHaveText(copy.greeting)
      await expect(starters).toHaveCount(3)
    } finally {
      await app.close()
    }
  })
}
