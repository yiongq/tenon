import { chatEventSchema } from '@tenon-app/contracts'
import type { ChatEvent } from '@tenon-app/contracts'
import { checkEndCard, tokenColor } from './helpers/dialogs-turn-end.js'
import { join } from 'node:path'
import { deferred, messageBodies, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic, ScriptedReply } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { openStepGroups } from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
import {
  callsReply,
  makeFolderTree,
  providerEnv,
  pushesOf,
  readCall,
  recordPushes,
  send,
  startTask,
  textReply,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * How a Run's end shows (spec 02 §失败卡与结束原因, §重试与「继续」; plan step 20: 旧 221, 旧 27 界面).
 * The provider-error 「重试」 and 「去设置」 cases are in chat.spec.ts; this file adds 「继续」 for both
 * codes that share it and the provider error of a Run that already ran a call.
 */
let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

/** packages/kernel/src/loop/limits.ts STEP_LIMIT: batches per user message. */
const STEP_LIMIT = 100

/** The model-only note a 「继续」 Run opens with (packages/kernel/src/prompts/index.ts `continuation`). */
const CONTINUATION = {
  'step-limit':
    'The task reached its step limit and the user asked you to continue. Carry on with the task from where you stopped.',
  'output-truncated':
    'Your previous reply was cut off at the output limit. Continue from exactly where it stopped, without repeating what you already wrote.',
} as const

/** A Run's terminal `chat.event` as main pushed it (`done` or `error`). */
interface EndPush {
  readonly type: string
  readonly endReason?: { readonly code: string }
  readonly runId?: string | null
}

async function endsOf(app: Parameters<typeof pushesOf>[0]): Promise<EndPush[]> {
  const events = await pushesOf<EndPush>(app, 'chat.event')
  return events.filter((event) => event.type === 'done' || event.type === 'error')
}

/** The text of a wire message's last text block. */
function lastText(message: { content: unknown } | undefined): string {
  const content = message?.content
  if (!Array.isArray(content)) return ''
  const texts = content.filter(
    (block): block is { type: 'text'; text: string } =>
      typeof block === 'object' && block !== null && (block as { type?: unknown }).type === 'text',
  )
  return texts.at(-1)?.text ?? ''
}

test('dialogs-turn-end 验收 10、13: the step limit ends the Run on 「继续」, which opens a new Run counting from 0; once that Run ends the button is gone (旧 221, 旧 27)', async () => {
  test.setTimeout(180_000)
  const folders = makeFolderTree('step-limit', { 'ws/a.txt': 'alpha\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  const file = join(ws, 'a.txt')
  /** Each reply a different call that needs no approval, so no two batches repeat (no-progress). */
  const call = (i: number): ScriptedReply =>
    callsReply(readCall(`toolu_${String(i)}`, file, { limit: i + 1 }))
  fake = await startFakeAnthropic({
    delayMs: 0,
    replies: (index) => {
      // 0–99 run; the 101st reply's call is closed not-run by the limit.
      if (index <= STEP_LIMIT) return { ...call(index), delayMs: 0 }
      // 「继续」: the counter starts again, so this call runs, then the reply.
      if (index === STEP_LIMIT + 1) return { ...call(index), delayMs: 0 }
      if (index === STEP_LIMIT + 2) return textReply('Carried ', 'on.')
      return undefined
    },
  })
  const server = fake
  const userData = makeUserDataDir('step-limit')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, ws)
    await recordPushes(app)
    await send(page, 'keep reading')
    const card = page.getByTestId('failure-card')
    await expect(card).toHaveAttribute('data-code', 'step-limit', { timeout: 120_000 })
    await expect(card).toHaveAttribute('data-visual', 'neutral')
    // Neutral: it reports, politely, and does not interrupt as an alert (components.md LiveRegion).
    await expect(card).not.toHaveAttribute('role', 'alert')
    await expect(card).toHaveAttribute('aria-live', 'polite')
    await expect(card.getByTestId('failure-what')).toHaveText('任务达到了 100 步的上限。')
    // ② by state: the completed calls listed by what they did, then the one that did not happen.
    const effects = card.getByTestId('failure-effects')
    await expect(effects.locator('p').first()).toHaveText('100 个调用已完成：')
    const done = card.getByTestId('failure-effects-done').locator('li')
    await expect(done).toHaveCount(1)
    await expect(done.first()).toHaveText(`读取 a.txt ×100`)
    await expect(done.first().locator('[aria-label]')).toHaveAttribute(
      'aria-label',
      `读取 ${file} ×100`,
    )
    await expect(effects.locator('p').last()).toHaveText('1 个调用确定没发生。')
    // Nothing changed: no settlement line; the read is in the group's line below.
    await expect(page.getByTestId('turn-summary')).toHaveCount(0)
    const action = card.getByTestId('failure-action')
    await expect(action).toHaveAttribute('data-action', 'continue')
    await expect(action).toHaveText('继续')
    await checkEndCard(card, 'border-default', false)
    expect(server.requests).toHaveLength(STEP_LIMIT + 1)
    // The 101st call never ran: the round's calls are one group (no text between them) whose line
    // counts the files read (by path: one) and the step that did not run, and whose last row says why.
    await expect(page.getByTestId('step-group')).toHaveCount(1)
    await expect(page.getByTestId('step-group-summary')).toHaveText('读了 1 个文件，1 步没执行')
    await openStepGroups(page)
    const rows = page.getByTestId('tool-row')
    await expect(rows).toHaveCount(STEP_LIMIT + 1)
    await expect(rows.last().getByTestId('tool-row-closure')).toHaveText(
      '没有执行：任务到了步数上限。',
    )

    await action.click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Carried on.')
    // A new Run (chat.continue opened it: its own runId), whose first request ends with the
    // continuation note; no message of the user's.
    await expect.poll(async () => (await endsOf(app)).length).toBe(2)
    const [limited, continued] = await endsOf(app)
    expect(limited?.endReason?.code).toBe('step-limit')
    expect(continued?.endReason?.code).toBe('completed')
    expect(typeof continued?.runId).toBe('string')
    expect(continued?.runId).not.toBe(limited?.runId)
    const bodies = messageBodies(server)
    expect(bodies).toHaveLength(STEP_LIMIT + 3)
    const tail = bodies[STEP_LIMIT + 1]?.messages.at(-1)
    expect(tail?.role).toBe('user')
    expect(lastText(tail)).toBe(CONTINUATION['step-limit'])
    await expect(page.getByTestId('user-message')).toHaveCount(1)
    // Counted from 0 again: the continued Run's call ran instead of closing on the limit. The Run
    // that ended on the limit ended its group, so this call is a group of its own: one lone row.
    await expect(page.getByTestId('step-group')).toHaveCount(2)
    await expect(rows).toHaveCount(STEP_LIMIT + 2)
    await expect(rows.last().getByTestId('tool-row-closure')).toHaveCount(0)
    // The continued Run's call went through, so the sentence is the past one.
    await expect(rows.last().getByTestId('tool-row-line')).toHaveText(`读取了 ${file}`)
    // The continued Run has ended: the step-limit card stays, its 「继续」 goes; the round read and
    // changed nothing, so it has no settlement line (stream-progress 验收 18).
    await expect(card).toHaveAttribute('data-code', 'step-limit')
    await expect(card.getByTestId('failure-action')).toHaveCount(0)
    await expect(page.getByTestId('turn-summary')).toHaveCount(0)
    expect(server.unscripted).toBe(0)
  } finally {
    await app.close()
  }
})

for (const locale of ['en', 'zh-CN'] as const) {
  for (const limit of [8192, 64000]) {
    test(`dialogs-turn-end 验收 10、12: ${locale} ${limit} a truncated reply ends on 「继续」 too, which continues without a message of the user’s (旧 221, A2)`, async () => {
      fake = await startFakeAnthropic({
        replies: [
          { steps: [{ type: 'text', text: ['The first ', 'half'] }], stopReason: 'max_tokens' },
          textReply(' and the rest.'),
        ],
        delayMs: 5,
      })
      const server = fake
      const userData = makeUserDataDir('truncated')
      seedConfig(userData, { locale })
      const { app, page } = await launchTenon({
        userData,
        env: { ...providerEnv(server.baseURL), TENON_MAX_TOKENS: String(limit) },
      })
      try {
        await send(page, 'write it all')
        const card = page.getByTestId('failure-card')
        await expect(card).toHaveAttribute('data-code', 'output-truncated')
        await expect(card).toHaveAttribute('data-visual', 'neutral')
        const sent = server.requests[0]?.body as { max_tokens?: number } | undefined
        if (typeof sent?.max_tokens !== 'number') throw new Error('missing numeric max_tokens')
        expect(sent.max_tokens).toBe(limit)
        const formatted = sent.max_tokens.toLocaleString(locale)
        await expect(card.getByTestId('failure-what')).toHaveText(
          locale === 'zh-CN'
            ? `回复在 ${formatted} tokens 的输出上限处被截断。`
            : `The reply was cut off at the output limit of ${formatted} tokens.`,
        )
        await expect(card.getByTestId('failure-effects')).toHaveText(
          locale === 'zh-CN' ? '没有执行任何操作。' : 'No actions were taken.',
        )
        // The half that arrived is kept.
        await expect(page.getByTestId('assistant-text').first()).toHaveText('The first half')
        const action = card.getByTestId('failure-action')
        await expect(action).toHaveAttribute('data-action', 'continue')
        await expect(action).toHaveText(locale === 'zh-CN' ? '继续' : 'Continue')
        await checkEndCard(card, 'border-default', false)
        await expect(page.getByTestId('assistant-actions')).toHaveCount(0)

        await action.click()
        await expect(page.getByTestId('assistant-text').last()).toHaveText('and the rest.')
        const bodies = messageBodies(server)
        expect(bodies).toHaveLength(2)
        expect(lastText(bodies[1]?.messages.at(-1))).toBe(CONTINUATION['output-truncated'])
        await expect(page.getByTestId('user-message')).toHaveCount(1)
        await expect(card.getByTestId('failure-action')).toHaveCount(0)
        expect(server.requests).toHaveLength(2)
      } finally {
        await app.close()
      }
    })
  }
}

/**
 * §重试与「继续」 makes 「继续」 clickable only while the session's latest Run ended as step-limit or
 * output-truncated (§失败卡与结束原因 ③ refers to that condition).
 */
test('once the Run 「继续」 opened has ended, the old card offers 「继续」 no more (§重试与「继续」)', async () => {
  fake = await startFakeAnthropic({
    replies: [
      { steps: [{ type: 'text', text: 'The first half' }], stopReason: 'max_tokens' },
      textReply(' and the rest.'),
    ],
    delayMs: 5,
  })
  const server = fake
  const userData = makeUserDataDir('continued')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await send(page, 'write it all')
    const card = page.getByTestId('failure-card')
    await card.getByTestId('failure-action').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('and the rest.')
    // The session's latest Run is the continued one, which completed: nothing to continue.
    await expect(
      page.locator('[data-testid="failure-action"][data-action="continue"]:enabled'),
    ).toHaveCount(0)
    expect(server.requests).toHaveLength(2)
  } finally {
    await app.close()
  }
})

test('a new message takes 「继续」 away at once, while its own Run is still going (§失败卡与结束原因 ③)', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      { steps: [{ type: 'text', text: 'The first half' }], stopReason: 'max_tokens' },
      {
        steps: [
          { type: 'text', text: 'Something ' },
          { type: 'wait', until: hold.promise },
          { type: 'text', text: 'else.' },
        ],
      },
    ],
    delayMs: 5,
  })
  const server = fake
  const userData = makeUserDataDir('continue-new-message')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await send(page, 'write it all')
    const card = page.getByTestId('failure-card')
    await expect(card.getByTestId('failure-action')).toHaveText('继续')
    await send(page, 'something else instead')
    // The new message's Run has not ended (its reply is held): only the message itself came after.
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Something')
    await expect(card).toHaveAttribute('data-code', 'output-truncated')
    await expect(card.getByTestId('failure-action')).toHaveCount(0)
    hold.resolve()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Something else.')
    await expect(card.getByTestId('failure-action')).toHaveCount(0)
    // It was a message, not a continuation: no continuation note went out.
    const bodies = messageBodies(server)
    expect(bodies).toHaveLength(2)
    expect(lastText(bodies[1]?.messages.at(-1))).toBe('something else instead')
  } finally {
    await app.close()
  }
})

const dropped: ScriptedReply = {
  steps: [{ type: 'text', text: 'interrupted' }, { type: 'cut' }],
  delayMs: 20,
}

/** The Read dispatches before the next request fails, permanently or on all three attempts. */
async function ranThenFailed(tag: string, network = false) {
  const folders = makeFolderTree(tag, { 'ws/a.txt': 'alpha-content\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  const file = join(ws, 'a.txt')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(readCall('toolu_a', file)),
      ...(network
        ? [dropped, dropped, dropped]
        : [{ failWith: { status: 400, type: 'invalid_request_error', message: 'boom' } }]),
    ],
  })
  const server = fake
  const userData = makeUserDataDir(tag)
  seedConfig(userData, { locale: 'en' })
  const launched = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  await recordPushes(launched.app)
  const drive = async () => {
    await startTask(launched.app, launched.page, ws)
    await send(launched.page, 'read a secret-question')
    const card = launched.page.getByTestId('failure-card')
    await expect(card).toHaveAttribute('data-code', 'provider-error', { timeout: 30000 })
    return card
  }
  return { ...launched, server, file, drive }
}

test('a provider error after a call already ran offers diagnostics to copy, not 「重试」 (旧 221)', async () => {
  const { app, server, drive } = await ranThenFailed('ran-then-failed')
  try {
    const card = await drive()
    await expect(card).toHaveAttribute('data-visual', 'danger')
    await expect(card.getByTestId('failure-what')).toHaveText('Anthropic turned down this request.')
    // A failure interrupts: announced as an alert the moment it appears (components.md LiveRegion).
    await expect(card).toHaveAttribute('role', 'alert')
    // ② lists the call that completed, by what it did.
    await expect(card.getByTestId('failure-effects').locator('p')).toHaveText('One call completed:')
    await expect(card.getByTestId('failure-effects-done').locator('li')).toHaveText(['Read a.txt'])
    // The Run dispatched a call: sending the message again would repeat it (B17).
    const action = card.getByTestId('failure-action')
    await expect(action).toHaveAttribute('data-action', 'copy')
    await expect(action).toHaveText('Copy diagnostics')
    expect(server.requests).toHaveLength(2)
  } finally {
    await app.close()
  }
})

/**
 * §失败卡与结束原因: the copy holds codes, slots, runId and providerId, never a secret or the text —
 * through the system clipboard, which main lets only the app's own document write.
 */
for (const network of [false, true]) {
  test(`dialogs-turn-end 验收 11: ${network ? 'network' : 'HTTP 400'} 「复制诊断信息」 copies the end reason, the runId and the providerId, and nothing else (§失败卡与结束原因)`, async () => {
    const { app, page, drive, server } = await ranThenFailed('copy-diagnostics', network)
    // The copy goes to the system clipboard: keep the developer's and put it back.
    const kept = await app.evaluate(({ clipboard }) => clipboard.readText())
    try {
      const card = await drive()
      await expect(card.getByRole('button')).toHaveCount(1)
      await expect(card.getByTestId('failure-effects-done')).toHaveText('Read a.txt')
      expect(server.requests).toHaveLength(network ? 4 : 2)
      const action = card.getByTestId('failure-action')
      await expect(action).toHaveAttribute('data-action', 'copy')
      await app.evaluate(({ clipboard }) => clipboard.writeText(''))
      await action.click()
      await expect(action).toHaveText('Copied')
      const copied = await app.evaluate(({ clipboard }) => clipboard.readText())
      const diagnostics = JSON.parse(copied) as Record<string, unknown>
      // Exactly these three: the Run's end reason as main sent it (its code and slots), its runId —
      // the one run.state reported while it ran — and the provider.
      const ends = await endsOf(app)
      expect(ends).toHaveLength(1)
      const [ended] = ends
      expect(ended?.type).toBe('error')
      expect(diagnostics).toEqual({
        endReason: ended?.endReason,
        runId: ended?.runId,
        providerId: 'anthropic',
      })
      expect(diagnostics['endReason']).toMatchObject({
        code: 'provider-error',
        providerId: 'anthropic',
        attempts: network ? 3 : 1,
        errorCode: network ? 'network' : 'invalid-request',
      })
      const states = await pushesOf<{ running: boolean; runId: string | null }>(app, 'run.state')
      const ran = new Set(
        states.flatMap((state) => (state.running && state.runId !== null ? [state.runId] : [])),
      )
      expect([...ran]).toEqual([diagnostics['runId']])
      expect(copied).not.toContain('secret-question')
      expect(copied).not.toContain('alpha-content')
      expect(copied).not.toContain('e2e-test-key')
      // Writing is the one permission the document has: reading the clipboard back stays denied.
      const read = await page.evaluate(() =>
        navigator.clipboard.readText().then(
          () => 'read',
          (error: unknown) => (error instanceof Error ? error.name : 'denied'),
        ),
      )
      expect(read).toBe('NotAllowedError')
    } finally {
      await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), kept)
      await app.close()
    }
  })
}

/** The sentence a spent quota ends on, by interface language, around its reset time. */
const QUOTA = {
  en: (at: string) => `The quota or spending limit on Anthropic is used up. It resets at ${at}.`,
  'zh-CN': (at: string) => `Anthropic 的额度或花费上限已用尽。将于 ${at} 重置。`,
} as const

test('a spent quota says when it resets, in the interface’s language, not the system’s (§失败卡与结束原因 quota-exhausted)', async () => {
  // A 429 naming the spend limit: not retried, and it resets at the start of next month (UTC).
  fake = await startFakeAnthropic({
    replies: [
      {
        failWith: {
          status: 429,
          type: 'rate_limit_error',
          message: 'spend limit reached',
          details: { error_code: 'enforced_spend_limit_reached' },
        },
      },
    ],
  })
  const server = fake
  const userData = makeUserDataDir('quota-reset')
  // The interface in the language the renderer's own default is not, so the two formats differ.
  seedConfig(userData, { locale: 'en' })
  const probe = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  const system = await probe.page.evaluate(() => new Intl.DateTimeFormat().resolvedOptions().locale)
  await probe.app.close()
  const locale = system.startsWith('zh') ? 'en' : 'zh-CN'
  seedConfig(userData, { locale })

  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await recordPushes(app)
    await send(page, 'hi')
    const card = page.getByTestId('failure-card')
    await expect(card).toHaveAttribute('data-code', 'quota-exhausted')
    await expect(card).toHaveAttribute('data-visual', 'danger')
    const [ended] = await endsOf(app)
    const resetAt = (ended?.endReason as { resetAt?: number | null } | undefined)?.resetAt
    expect(typeof resetAt).toBe('number')
    const [inUi, inSystem] = await page.evaluate(
      ([at, ui]) => [new Date(at).toLocaleString(ui), new Date(at).toLocaleString()],
      [resetAt as number, locale] as const,
    )
    expect(inUi).not.toBe(inSystem)
    await expect(card.getByTestId('failure-what')).toHaveText(QUOTA[locale](inUi))
    expect(server.requests).toHaveLength(1)
  } finally {
    await app.close()
  }
})

test('dialogs-turn-end 验收 10、11、presentation-r1 验收 8: the cards span the content column; the provider is named, not its id', async () => {
  const { app, page, drive } = await ranThenFailed('presentation-r1-card-width')
  try {
    const card = await drive()
    await expect(card.getByTestId('failure-what')).toHaveText('Anthropic turned down this request.')
    await checkEndCard(card, 'text-danger', false)
    const effects = card.getByTestId('failure-effects')
    await expect(effects).toHaveCSS('font-size', '13px')
    await expect(effects).toHaveCSS('line-height', '20px')
    await expect(effects).toHaveCSS('color', await tokenColor(card, 'text-secondary'))
    const column = page.getByTestId('assistant-message').last()
    const bounds = await column.boundingBox()
    const cardBounds = await card.boundingBox()
    expect(bounds).not.toBeNull()
    expect(cardBounds).not.toBeNull()
    expect(Math.abs(cardBounds!.width - bounds!.width)).toBeLessThan(1)
    expect(Math.abs(cardBounds!.x - bounds!.x)).toBeLessThan(1)
  } finally {
    await app.close()
  }
})

test('presentation-r1 验收 8: same-name files keep full paths and groups after five expand on demand', async () => {
  tree = makeFolderTree('presentation-r1-fold', {
    'ws/one/a.txt': 'one',
    'ws/two/a.txt': 'two',
    'ws/b.txt': 'b',
    'ws/c.txt': 'c',
    'ws/d.txt': 'd',
    'ws/e.txt': 'e',
    'ws/f.txt': 'f',
  })
  const ws = join(tree.real, 'ws')
  const files = ['one/a.txt', 'two/a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt', 'f.txt']
  fake = await startFakeAnthropic({
    replies: [
      callsReply(...files.map((file, n) => readCall(`toolu_fold_${n}`, join(ws, file)))),
      { failWith: { status: 400, type: 'invalid_request_error', message: 'boom' } },
    ],
  })
  const userData = makeUserDataDir('presentation-r1-fold')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'read these files')
    const card = page.getByTestId('failure-card')
    await expect(card).toHaveAttribute('data-code', 'provider-error')
    await expect(card.getByTestId('failure-what')).toHaveText('Anthropic 拒绝了这次请求。')
    const first = card.getByTestId('failure-effects-done').locator('li')
    await expect(first).toHaveText([
      `读取 ${join(ws, 'one/a.txt')}`,
      `读取 ${join(ws, 'two/a.txt')}`,
      '读取 b.txt',
      '读取 c.txt',
      '读取 d.txt',
    ])
    const more = card.getByTestId('failure-effects-more')
    await expect(more).not.toHaveAttribute('open', '')
    await expect(more.locator('li').first()).not.toBeVisible()
    await more.locator('summary').click()
    await expect(more.locator('summary')).toHaveText('展开全部（7 项）')
    await expect(more.locator('li')).toHaveText(['读取 e.txt', '读取 f.txt'])
    await expect(more.locator('li').first()).toBeVisible()
    await more.locator('summary').click()
    await expect(more.locator('li').first()).not.toBeVisible()
  } finally {
    await app.close()
  }
})

test('dialogs-turn-end 验收 8、10、11: three dropped streams leave one retry, then bad auth opens only provider settings', async () => {
  fake = await startFakeAnthropic({
    replies: [
      dropped,
      dropped,
      dropped,
      { failWith: { status: 401, type: 'authentication_error', message: 'invalid key' } },
    ],
  })
  const userData = makeUserDataDir('end-retry')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await send(page, 'retry this')
    const cards = page.getByTestId('failure-card')
    const first = cards.first()
    await expect(first.getByTestId('failure-what')).toContainText('已试 3 次。', { timeout: 30000 })
    await checkEndCard(first, 'text-danger', true)
    expect(fake.requests).toHaveLength(3)
    await expect(first.getByTestId('failure-action')).toHaveAttribute('data-action', 'retry')
    await first.getByTestId('failure-action').click()
    await expect(cards).toHaveCount(2)
    await expect(first.getByRole('button')).toHaveCount(0)
    await expect(page.getByTestId('user-message')).toHaveCount(1)
    expect(fake.requests).toHaveLength(4)
    await checkEndCard(cards.last(), 'text-danger', true)
    await cards.last().getByRole('button', { name: '去设置' }).click()
    await expect(page.getByTestId('provider-config-apiKey')).toBeVisible()
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#settings/providers')
  } finally {
    await app.close()
  }
})

test('dialogs-turn-end 验收 10、14: blocking, stopping and unsent auth have distinct borders and a single action', async () => {
  fake = await startFakeAnthropic({ chunks: ['ready'] })
  const userData = makeUserDataDir('end-styles')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await recordPushes(app)
    await send(page, 'layout')
    await expect(page.getByTestId('assistant-text')).toHaveText('ready')
    await expect.poll(() => endsOf(app)).toHaveLength(1)
    const sessionId = (await pushesOf<ChatEvent>(app, 'chat.event')).find(
      (event) => event.type === 'done',
    )!.sessionId
    const events = [
      {
        type: 'error',
        sessionId,
        code: 'provider',
        endReason: { code: 'blocked-repeatedly', count: 3 },
      },
      { type: 'done', sessionId, stopReason: 'aborted', endReason: { code: 'user-stopped' } },
      { type: 'error', sessionId, code: 'auth' },
    ].map((event) => chatEventSchema.parse(event))
    await app.evaluate(({ BrowserWindow }, payloads) => {
      for (const event of payloads)
        BrowserWindow.getAllWindows()[0]!.webContents.send('chat.event', event)
    }, events)
    const blocked = page.locator('[data-testid="failure-card"][data-code="blocked-repeatedly"]')
    const stopped = page.locator('[data-testid="failure-card"][data-code="user-stopped"]')
    await checkEndCard(blocked, 'text-warning', false)
    await checkEndCard(stopped, 'border-default', false)
    await expect(blocked.getByRole('button')).toHaveText('Copy diagnostics')
    await expect(stopped.getByRole('button')).toHaveText('Copy diagnostics')
    const auth = page.getByTestId('message-error')
    await checkEndCard(auth, 'text-danger', true)
    await expect(auth.getByTestId('message-settings')).toBeVisible()
    await expect(auth.getByTestId('failure-effects')).toHaveCount(0)
  } finally {
    await app.close()
  }
})
