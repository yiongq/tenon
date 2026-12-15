import type { ElectronApplication, Page } from '@playwright/test'
import type { ChatEvent, MessageRowContract } from '@tenon-app/contracts'
import { FIXTURE } from '../test/support/session-list-fixture.js'
import { launchTenon, seedConfig } from './helpers/launch.js'
import { freshProfile, heldRouteArrived, holdRoute, rowOf, switchTo } from './helpers/sessions.js'
import { expect, test } from './helpers/test.js'

const sessionId = FIXTURE.UNR.id
const question = FIXTURE.UNR.firstText
const user = (value = question) => ({ role: 'user' as const, value })
const answer = (value: string) => ({ role: 'assistant' as const, value })
type Line = ReturnType<typeof user | typeof answer>

interface Devices {
  clipboard: string
  voices: { lang: string; localService: boolean }[]
  spoken: { text: string; lang: string }[]
  stops: number
  deny: boolean
}

declare global {
  interface Window {
    replyDevices: Devices
  }
}

// Replace both devices before any click. No system clipboard, live speech or provider.
async function launch(locale: 'en' | 'zh-CN' = 'zh-CN') {
  const profile = freshProfile('reply-actions')
  seedConfig(profile, { locale })
  const launched = await launchTenon({ userData: profile })
  const { page } = launched
  await expect(rowOf(page, 'CUR')).toHaveAttribute('aria-current', 'page')
  await page.evaluate(() => {
    const devices: Devices = {
      clipboard: 'unchanged',
      spoken: [],
      stops: 0,
      deny: false,
      voices: [
        { lang: 'zh-CN', localService: false },
        { lang: 'en-GB', localService: true },
        { lang: 'zh-TW', localService: true },
      ],
    }
    window.replyDevices = devices
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(value: string) {
          if (devices.deny) throw new Error('denied')
          devices.clipboard = value
        },
      },
    })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class extends EventTarget {
        text: string
        constructor(value: string) {
          super()
          this.text = value
        }
      },
    })
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => devices.voices,
        speak: (item: SpeechSynthesisUtterance) => {
          if (!item.voice?.localService || item.lang !== item.voice.lang)
            throw new Error('nonlocal voice')
          devices.spoken.push({ text: item.text, lang: item.lang })
        },
        cancel: () => {
          devices.stops++
        },
      },
    })
  })
  return launched
}

const read = (page: Page) => page.evaluate(() => window.replyDevices)

// Use the real switch and store, changing only the rows returned for the selected fixture.
async function history(app: ElectronApplication, lines: Line[] | null, missLast = false) {
  const rows: MessageRowContract[] | null =
    lines?.map(({ role, value }, index) => ({
      sessionId,
      role,
      messageId: 'r' + index,
      entryId: index + 1,
      orderSeq: index + 1,
      createdAt: 1000 + index,
      updatedAt: 1000 + index,
      content: [{ type: 'text', text: value }],
      status: 'complete' as const,
    })) ?? null
  await app.evaluate(
    ({ ipcMain }, data) => {
      const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<
        string,
        (event: unknown, req: { sessionId: string; limit: number }) => unknown
      >
      const original = handlers.get('session.messages')!
      let firstRead = true
      handlers.set('session.messages', (event, req) => {
        if (req.sessionId !== data.sessionId) return original(event, req)
        // The tail was read before another window persisted the last user message.
        // Its broadcast was never delivered to the store that is about to subscribe.
        if (firstRead && data.missLast && data.rows) {
          firstRead = false
          return { ok: true, data: data.rows.slice(0, -1) }
        }
        return data.rows === null
          ? { ok: false, error: { code: 'handler-failed', message: 'unavailable' } }
          : { ok: true, data: data.rows.slice(-req.limit) }
      })
    },
    { rows, sessionId, missLast },
  )
}

async function push(app: ElectronApplication, events: ChatEvent[]) {
  await app.evaluate(({ BrowserWindow }, items) => {
    for (const event of items)
      BrowserWindow.getAllWindows()[0]!.webContents.send('chat.event', event)
  }, events)
}

const first = '**First** [label](https://hidden.invalid)\n\n- one\n- two'
const second = '```ts\nconst x = 1\n```\n\n| A | B |\n|---|---|\n| x | y |'
const plain = 'First label\n\none\ntwo\n\nconst x = 1\n\nA\tB\nx\ty'

for (const locale of ['zh-CN', 'en'] as const) {
  const zh = locale === 'zh-CN'
  const labels = zh ? ['复制', '朗读'] : ['Copy', 'Read aloud']
  test(`reply-parts 验收 9、11、12、14: two actions at the tail, whole-round text and local voice (${locale})`, async () => {
    const { app, page } = await launch(locale)
    try {
      await history(app, [user(), answer(first), answer(second), user(), answer('last')])
      await switchTo(page, 'UNR')
      const bars = page.getByTestId('assistant-actions')
      await expect(bars).toHaveCount(2)
      const old = bars.first()
      const latest = bars.last()
      const messages = page.getByTestId('assistant-message')
      await expect(messages.nth(0).getByTestId('assistant-actions')).toHaveCount(0)
      await expect(messages.nth(1).getByTestId('assistant-actions')).toHaveCount(1)
      await expect(bars.getByTestId('message-time')).toHaveCount(0)
      await expect(
        page.getByTestId('user-actions').first().getByTestId('message-time'),
      ).toHaveAttribute('title', /\d/)
      expect(
        await latest
          .getByRole('button')
          .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label'))),
      ).toEqual(labels)
      await page.mouse.move(1, 1)
      await expect(latest).toHaveCSS('opacity', '1')
      const composer = (await page.getByTestId('composer').boundingBox())!
      const prose = (await messages.last().getByTestId('assistant-text').boundingBox())!
      const actions = (await latest.boundingBox())!
      expect(actions.x - composer.x).toBe(16)
      expect(actions.y - prose.y - prose.height).toBe(12)
      await expect(old).toHaveCSS('opacity', '0')
      await expect(old).toHaveCSS('height', '24px')
      await messages.nth(0).hover()
      await expect(old).toHaveCSS('opacity', '1')
      await messages.nth(1).hover()
      await expect(old).toHaveCSS('opacity', '1')
      await expect(old).toHaveCSS('height', '24px')
      await page.mouse.move(1, 1)
      const copy = old.getByTestId('copy-message')
      await copy.focus()
      await expect(old).toHaveCSS('opacity', '1')
      await page.keyboard.press('Enter')
      await expect.poll(async () => (await read(page)).clipboard).toBe(plain)
      await expect(old.getByTestId('copy-message-status')).toHaveText(zh ? '已复制' : 'Copied')
      await expect(old.getByTestId('copy-message-status')).toHaveText('')
      await page.keyboard.press('Tab')
      const speaker = old.getByTestId('read-message')
      await expect(speaker).toBeFocused()
      await page.keyboard.press('Space')
      await expect(speaker).toHaveAccessibleName(zh ? '停止朗读' : 'Stop reading')
      expect((await read(page)).spoken).toEqual([{ text: plain, lang: zh ? 'zh-TW' : 'en-GB' }])
      await latest.getByTestId('read-message').click()
      await expect(speaker).toHaveAttribute('aria-pressed', 'false')
      await expect(latest.getByTestId('read-message')).toHaveAttribute('aria-pressed', 'true')
      expect((await read(page)).stops).toBe(1)
      await switchTo(page, 'CUR')
      expect((await read(page)).stops).toBe(2)
    } finally {
      await app.close()
    }
  })

  test(`reply-parts 验收 12、14: full paths, keyboard and reduced motion at both window sizes (${locale})`, async () => {
    const { app, page } = await launch(locale)
    try {
      const path = 'src/' + (zh ? '文' : 'x').repeat(1014) + '.ts:42'
      const file = 'src/' + 'y'.repeat(200) + '.ts:3'
      await history(app, [user(), answer('`' + file + '`\n\n`' + path + '`')])
      await switchTo(page, 'UNR')
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const bar = page.getByTestId('assistant-actions')
      const verify = async () => {
        await expect(bar).toHaveCSS('transition-property', 'none')
        await expect(bar).toHaveCSS('column-gap', '2px')
        const buttons = bar.getByRole('button')
        await expect(buttons).toHaveCount(2)
        expect(
          await buttons.evaluateAll((nodes) =>
            nodes.map((el) => {
              const box = el.getBoundingClientRect()
              return [
                box.width,
                box.height,
                el.querySelector('svg')?.getBoundingClientRect().width,
                getComputedStyle(el).borderRadius,
                box.right <= innerWidth,
              ]
            }),
          ),
        ).toEqual([
          [24, 24, 14, '6px', true],
          [24, 24, 14, '6px', true],
        ])
        await bar.getByTestId('copy-message').press('Enter')
        await expect.poll(async () => (await read(page)).clipboard).toBe(file + '\n\n' + path)
        await bar.getByTestId('read-message').press('Enter')
        await expect(bar.getByTestId('read-message')).toHaveAttribute('aria-pressed', 'true')
        expect((await read(page)).spoken.at(-1)?.text).toBe(file + '\n\n' + path)
        await bar.getByTestId('read-message').press('Enter')
        await expect(bar.getByTestId('read-message')).toHaveAttribute('aria-pressed', 'false')
        await page.evaluate(() => {
          window.replyDevices.clipboard = 'unchanged'
        })
      }
      await verify()
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]!.setContentSize(800, 520),
      )
      await page.waitForFunction(() => innerWidth === 800 && innerHeight === 520)
      await verify()
    } finally {
      await app.close()
    }
  })
}

type Query = 'approval.current' | 'approval.list'

async function queries(app: ElectronApplication, others: number | 'self', failure?: Query) {
  await app.evaluate(
    ({ ipcMain }, options) => {
      const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<string, () => unknown>
      const list =
        options.others === 'self'
          ? [{ sessionId: options.sessionId, waitKind: 'resume' }]
          : Array.from({ length: options.others }, (_, i) => ({
              sessionId: '00000000-0000-4000-8000-' + String(i + 100).padStart(12, '0'),
              waitKind: 'resume',
            }))
      for (const route of ['approval.list', 'approval.current']) {
        handlers.set(route, () =>
          route === options.failure
            ? { ok: false, error: { code: 'handler-failed', message: 'read failed' } }
            : { ok: true, data: route === 'approval.list' ? list : null },
        )
      }
    },
    { others, sessionId, failure },
  )
}

test('reply-parts 验收 10: current empty and list 0, 19, 20, 19 or own resume on reopen', async () => {
  const { app, page } = await launch()
  try {
    await history(app, [user(), answer('older'), user(), answer('newer')])
    const restore = async (count: number | 'self', expected: number) => {
      await queries(app, count)
      await switchTo(page, 'UNR')
      await expect(page.getByTestId('pending-banner-row')).toHaveCount(count === 'self' ? 0 : count)
      await expect(page.getByTestId('resume-row')).toHaveCount(count === 'self' ? 1 : 0)
      await expect(page.getByTestId('assistant-actions')).toHaveCount(expected)
      await expect(
        page.getByTestId('assistant-message').first().getByTestId('assistant-actions'),
      ).toHaveCount(1)
      await switchTo(page, 'CUR')
    }
    await restore(0, 2)
    await restore(19, 2)
    await restore(20, 1)
    await restore(19, 2)
    await restore('self', 1)
  } finally {
    await app.close()
  }
})

for (const route of ['approval.current', 'approval.list'] as const) {
  test(`reply-parts 验收 10: ${route} delayed, failed and successful on remount`, async () => {
    const { app, page } = await launch()
    try {
      await queries(app, 0)
      const release = await holdRoute(app, route)
      await switchTo(page, 'UNR')
      await expect.poll(() => heldRouteArrived(app)).toBe(true)
      const bars = page.getByTestId('assistant-actions')
      await expect(bars).toHaveCount(0)
      await release()
      await expect(bars).toHaveCount(1)
      await switchTo(page, 'CUR')
      await queries(app, 0, route)
      await switchTo(page, 'UNR')
      await expect(page.getByTestId('assistant-text')).toHaveText(FIXTURE.UNR.reply)
      await page.evaluate(() => window.dispatchEvent(new Event('focus')))
      await expect(bars).toHaveCount(0)
      await switchTo(page, 'CUR')
      await queries(app, 0)
      await switchTo(page, 'UNR')
      await expect(bars).toHaveCount(1)
    } finally {
      await app.close()
    }
  })
}

test('reply-parts 验收 10: streaming and truncated have no actions, continue restores one row, errors keep retry', async () => {
  const { app, page } = await launch()
  try {
    await switchTo(page, 'UNR')
    const bars = page.getByTestId('assistant-actions')
    await expect(bars).toHaveCount(1)
    await push(app, [{ type: 'text-delta', sessionId, delta: 'half' }])
    await expect(page.getByTestId('assistant-text').last()).toHaveText('half')
    await expect(bars).toHaveCount(0)
    await push(app, [
      {
        type: 'done',
        sessionId,
        stopReason: 'end-turn',
        endReason: { code: 'output-truncated', maxTokens: 8192 },
      },
    ])
    await expect(page.getByTestId('failure-card')).toHaveAttribute('data-code', 'output-truncated')
    await expect(bars).toHaveCount(0)
    await app.evaluate(({ ipcMain, BrowserWindow }, id) => {
      const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<string, () => unknown>
      handlers.set('chat.continue', () => {
        const target = BrowserWindow.getAllWindows()[0]!.webContents
        target.send('chat.event', { type: 'text-delta', sessionId: id, delta: 'rest' })
        target.send('chat.event', {
          type: 'done',
          sessionId: id,
          stopReason: 'end-turn',
          endReason: { code: 'completed' },
        })
        return { ok: true, data: { status: 'started' } }
      })
    }, sessionId)
    await page.getByTestId('failure-action').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('rest')
    await expect(bars).toHaveCount(1)
    await push(app, [{ type: 'error', sessionId, code: 'network' }])
    await expect(page.getByTestId('message-retry')).toBeVisible()
    await expect(bars).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('reply-parts 验收 11: an unmatched live user event stops active speech', async () => {
  const { app, page } = await launch()
  try {
    await history(app, [user(), answer('one')])
    await switchTo(page, 'UNR')
    const bars = page.getByTestId('assistant-actions')
    await expect(bars).toHaveCount(1)
    await bars.getByTestId('read-message').click()
    await expect(bars.getByTestId('read-message')).toHaveAttribute('aria-pressed', 'true')
    await push(app, [
      { type: 'user-message', sessionId, messageId: 'r2', queuedId: null },
      { type: 'text-delta', sessionId, delta: 'two' },
      { type: 'done', sessionId, stopReason: 'end-turn' },
    ])
    await expect(page.getByTestId('assistant-text').last()).toHaveText('two')
    await expect(bars).toHaveCount(0)
    expect((await read(page)).stops).toBe(1)
  } finally {
    await app.close()
  }
})

test('reply-parts 验收 11 复现：missed user broadcast, failed history, split page, then two complete rounds', async () => {
  const { app, page } = await launch()
  try {
    await history(app, [user(), answer('one'), user()], true)
    await switchTo(page, 'UNR')
    const bars = page.getByTestId('assistant-actions')
    await expect(page.getByTestId('assistant-text')).toHaveText('one')
    await push(app, [
      { type: 'text-delta', sessionId, delta: 'two' },
      { type: 'done', sessionId, stopReason: 'end-turn' },
    ])
    await expect(page.getByTestId('assistant-text').last()).toHaveText('two')
    await expect(page.getByTestId('assistant-text').last()).toHaveAttribute(
      'data-streaming',
      'false',
    )
    await expect(page.getByTestId('user-text')).toHaveCount(1)
    await expect(bars).toHaveCount(0)
    expect(await read(page)).toMatchObject({ clipboard: 'unchanged', spoken: [] })
    await switchTo(page, 'CUR')
    await history(app, null)
    await rowOf(page, 'UNR').click()
    await expect(rowOf(page, 'UNR')).toHaveAttribute('aria-current', 'page')
    await expect(bars).toHaveCount(0)
    await switchTo(page, 'CUR')
    await history(app, [answer('one')])
    await rowOf(page, 'UNR').click()
    await expect(page.getByTestId('assistant-text')).toHaveText('one')
    await expect(bars).toHaveCount(0)
    await switchTo(page, 'CUR')
    await history(app, [user(), answer('one'), user(), answer('two')])
    await switchTo(page, 'UNR')
    await expect(bars).toHaveCount(2)
    await bars.first().getByTestId('copy-message').press('Enter')
    await expect.poll(async () => (await read(page)).clipboard).toBe('one')
    await bars.last().getByTestId('copy-message').press('Enter')
    await expect.poll(async () => (await read(page)).clipboard).toBe('two')
  } finally {
    await app.close()
  }
})

test('reply-parts 验收 12: oversize, unavailable voice, denied clipboard and timeout leave no partial result', async () => {
  const { app, page } = await launch()
  try {
    const long = 'x'.repeat(4001)
    await history(app, [
      user(),
      answer(long),
      user(),
      answer('short'),
      user(),
      ...Array.from({ length: 129 }, () => answer('small')),
    ])
    await switchTo(page, 'UNR')
    const bars = page.getByTestId('assistant-actions')
    await expect(bars).toHaveCount(3)
    const error = page.getByTestId('reply-action-error')
    const fail = async (index: number, id: string, message: string) => {
      await bars.nth(index).getByTestId(id).press('Enter')
      await expect(error).toHaveText(message)
      await expect(bars.nth(index).getByTestId('copy-message-status')).toHaveText('')
      await error.getByRole('button').click()
    }
    await fail(2, 'copy-message', '回复太长，无法整条复制。请选中需要的文字复制。')
    await fail(2, 'read-message', '回复太长，无法朗读。')
    await fail(0, 'read-message', '回复太长，无法朗读。')
    await page.evaluate(() => {
      window.replyDevices.voices = []
      window.replyDevices.deny = true
    })
    await fail(1, 'read-message', '本机没有可用的语音。')
    await fail(1, 'copy-message', '没能复制，请再试。')
    expect((await read(page)).clipboard).toBe('unchanged')
    await page.evaluate(() => {
      window.replyDevices.deny = false
    })
    await bars.first().getByTestId('copy-message').press('Enter')
    await expect.poll(async () => (await read(page)).clipboard).toBe(long)
    await page.evaluate(() => {
      window.Worker = class extends Worker {
        override postMessage() {
          /* Leave the conversion waiting until its deadline. */
        }
      }
    })
    await fail(1, 'copy-message', '处理回复超时，请重试。')
    await fail(1, 'read-message', '处理回复超时，请重试。')
    expect((await read(page)).clipboard).toBe(long)
    expect((await read(page)).spoken).toEqual([])
    await expect(page.getByTestId('assistant-text').first()).toHaveText(long)
  } finally {
    await app.close()
  }
})
