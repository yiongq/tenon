import { join } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { deferred, messageBodies, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic, ScriptedReply } from '../test/support/fake-anthropic.js'
import { contrastOf } from './helpers/contrast.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import type { Locale } from './helpers/launch.js'
import { allowCard, newChatFromSidebar } from './helpers/navigation.js'
import { heldRouteArrived, holdRoute } from './helpers/sessions.js'
import { named, runEnds, tapeFacts, userTexts } from './helpers/tape.js'
import { expect, test } from './helpers/test.js'
import { expectSingleLineUnclipped } from './helpers/text-fit.js'
import {
  callsReply,
  makeFolderTree,
  providerEnv,
  readCall,
  redeliver,
  send,
  startTask,
  textReply,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * AskUserQuestion in the real shell (spec 02 §提问工具 AskUserQuestion, §等待模型, §阶段 2 做的组件
 * `AskWidget`、`AskSummaryCard`, §插话与输入框状态表「等提问」; plan step 26, 验收 46: 旧 133, 旧 175,
 * 旧 176 and 旧 11 the interface halves, the skip, the summary card live and after a restart, and the
 * banner's 「在等你回答」 left from step 20, 旧 134). The widget replaces the call line; the batch's
 * later calls queue under the question's own row; the answer, the skip, a typed reply and a stop each
 * leave the summary card under that row, read again from the Tape after a restart.
 */
let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

interface Question {
  readonly question: string
  readonly header: string
  readonly options: ReadonlyArray<{ readonly label: string; readonly description: string }>
  readonly multiSelect: boolean
}

/** An `AskUserQuestion` call as the model asks for it. */
function askCall(id: string, questions: readonly Question[]) {
  return { type: 'tool_use', id, name: 'AskUserQuestion', input: { questions } } as const
}

/** A single choice whose first label holds 「, 」 itself — the join the model reads must not split it. */
const COLOUR: Question = {
  question: 'Which colour should the chart use?',
  header: 'Colour',
  options: [
    { label: 'red, dark', description: 'Warm and strong' },
    { label: 'blue', description: 'Calm' },
  ],
  multiSelect: false,
}

const SIZES: Question = {
  question: 'Which sizes should it come in?',
  header: 'Sizes',
  options: [
    { label: 'x', description: 'Small' },
    { label: 'y', description: 'Medium' },
    { label: 'z', description: 'Large' },
  ],
  multiSelect: true,
}

const COPY = {
  'zh-CN': {
    skipped: '已跳过',
    unanswered: '未作答',
    notAnswered: '没有作答。',
    stopped: '已停止。',
    queued: '排队中',
    pager: (index: number, count: number) => `${String(index)} / ${String(count)}`,
    banner: '另一个会话在等你回答',
    approvalBanner: '另一个会话在等你批准',
    placeholder: '或者直接在这里回复…',
    preview: '内容太长，这里只留了开头；全文在 Tenon 为这个会话保存的文件里，模型可以读取。',
  },
  en: {
    skipped: 'Skipped',
    unanswered: 'Not answered',
    notAnswered: 'Not answered.',
    stopped: 'Stopped.',
    queued: 'Queued',
    pager: (index: number, count: number) => `${String(index)} / ${String(count)}`,
    banner: 'Another session is waiting for your answer',
    approvalBanner: 'Another session is waiting for your approval',
    placeholder: 'Or reply here directly…',
    preview:
      'Too long to keep here in full, so this is only the start. The full text is in a file Tenon saved for this session, which the model can read.',
  },
} as const satisfies Record<Locale, unknown>

function questionRow(page: Page) {
  return page.getByTestId('tool-row').filter({ has: page.getByTestId('ask-details') })
}

async function checkSummary(page: Page) {
  const row = questionRow(page)
  await expect(row).toHaveCount(1)
  await expect(row.getByTestId('tool-row-line')).toHaveCount(0)
  const items = row.getByTestId('ask-summary-item')
  await expect(items).toHaveText(['red, dark', 'x', 'z', 'w'])
  await expect(items.first()).toHaveCSS('border-top-width', '0px')
  const button = row.getByTestId('ask-details')
  await expect(button).toHaveCount(1)
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await button.press('Enter')
  await expect(row.getByTestId('tool-row-details')).toContainText(COLOUR.question)
  await expect(row.getByTestId('tool-row-output')).toContainText('red, dark')
  await button.click()
  await expect(row.getByTestId('tool-row-details')).toHaveCount(0)
}

/** The result the model gets for `id` in a request body, and every text block after it. */
function resultAndAfter(
  body: { messages: Array<{ role: string; content: unknown }> },
  id: string,
): { result: { content?: unknown; is_error?: boolean } | undefined; after: string[] } {
  const blocks = body.messages.flatMap((message) =>
    Array.isArray(message.content)
      ? (message.content as Array<Record<string, unknown>>)
      : [{ type: 'text', text: String(message.content) }],
  )
  const at = blocks.findIndex(
    (block) => block['type'] === 'tool_result' && block['tool_use_id'] === id,
  )
  return {
    result: blocks[at] as { content?: unknown; is_error?: boolean } | undefined,
    after: blocks
      .slice(at + 1)
      .filter((block) => block['type'] === 'text')
      .map((block) => String(block['text'])),
  }
}

/** A tool_result's content as the text the model reads. */
function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return (content as Array<{ text?: unknown }>).map((block) => String(block.text ?? '')).join('\n')
}

test('question-cards 验收 1、2、4、5、9、12、13、15 · answers from the widget, with the later call queued under the question, and the summary is redrawn after a restart (旧 176)', async () => {
  const folders = makeFolderTree('ask-answer', { 'ws/a.txt': 'alpha-content\n' })
  tree = folders
  const ws = join(folders.real, 'ws')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(askCall('toolu_ask', [COLOUR, SIZES]), readCall('toolu_read', join(ws, 'a.txt'))),
      textReply('Red, dark it is.'),
    ],
  })
  const server = fake
  const userData = makeUserDataDir('ask-answer')
  seedConfig(userData, { locale: 'en' })

  const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { app, page } = first
    await startTask(app, page, ws)
    await send(page, 'make me a chart')

    const widget = questionRow(page).getByTestId('ask-widget')
    await expect(page.getByTestId('ask-widget')).toHaveCount(1)
    await expect(page.getByTestId('composer-slots')).toHaveCount(0)
    await expect(page.getByTestId('ask-status')).toHaveText('Asking you')
    await expect(page.getByTestId('composer-input')).toBeFocused()
    await expect(widget).toBeVisible()
    await expect(widget.getByTestId('ask-question')).toHaveText(COLOUR.question)
    await expect(widget.getByTestId('ask-header')).toHaveText('Colour')
    await expect(widget.getByTestId('ask-pager')).toHaveText(COPY.en.pager(1, 2))
    await expect(widget.getByTestId('ask-option')).toHaveCount(2)
    await expect(page.getByTestId('composer-input')).toHaveAttribute(
      'placeholder',
      COPY.en.placeholder,
    )
    // The composer keeps focus when the widget comes (it takes none).
    // The Read waits behind the question: a queued row under the question's row, no row of its own.
    const ask = questionRow(page)
    await expect(ask.getByTestId('tool-row-line')).toHaveCount(0)
    await expect(ask.getByTestId('approval-queued-row')).toHaveCount(1)
    await expect(ask.getByTestId('approval-queued-row').locator('button')).toHaveCount(0)
    await expect(
      ask.locator('[data-testid="ask-details"] + [data-testid="approval-queued"]'),
    ).toHaveCount(1)
    await expect(widget.getByTestId('ask-letter')).toHaveText(['A', 'B'])
    await expect(widget.getByTestId('ask-arrow')).toHaveCount(2)
    await expect(widget.getByTestId('ask-option').first()).toContainText('Warm and strong')
    await expect(widget).toHaveCSS('width', '508px')
    await expect(widget.getByTestId('ask-letter').first()).toHaveCSS('width', '24px')
    await expect(widget.getByTestId('ask-option').first()).toHaveCSS('height', '44px')
    const column = (await page.getByTestId('composer').boundingBox())!
    expect(column.width).toBe(768)
    expect((await widget.boundingBox())!.x - column.x).toBe(16)
    await expect(ask.getByTestId('approval-queued-row')).toContainText(join(ws, 'a.txt'))
    await expect(ask.getByTestId('approval-queued-row')).toContainText(COPY.en.queued)
    await expect(page.getByTestId('tool-row')).toHaveCount(1)
    await expect(page.getByTestId('approval-card')).toHaveCount(0)
    expect(server.requests).toHaveLength(1)

    await probe(app)
    await widget.getByTestId('ask-option').first().click()
    await expect(widget.getByTestId('ask-question')).toContainText(SIZES.question)
    await widget.getByTestId('ask-previous').click()
    await expect(
      widget.locator('[data-testid="ask-option"][data-label="red, dark"]'),
    ).toHaveAttribute('aria-pressed', 'true')
    const picked = widget.getByTestId('ask-option').first()
    await expect(picked).toHaveCSS(
      'background-color',
      await picked.evaluate((el) => {
        const style = document.createElement('span')
        style.style.backgroundColor = 'var(--t-alpha-3)'
        el.append(style)
        const value = getComputedStyle(style).backgroundColor
        style.remove()
        return value
      }),
    )
    const unpicked = widget.getByTestId('ask-option').last()
    await unpicked.hover()
    await expect(unpicked).not.toHaveCSS(
      'background-color',
      await picked.evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    await picked.press('Enter')
    await expect(widget.getByTestId('ask-question')).toContainText(SIZES.question)
    await expect(widget.getByTestId('ask-check').first()).toHaveCSS('width', '16px')
    await expect(widget.getByTestId('ask-multi')).toBeVisible()
    await widget.locator('[data-testid="ask-option"][data-label="z"]').click()
    await widget.locator('[data-testid="ask-option"][data-label="x"]').click()
    // 旧 176: 在「其他」里打的字放进 answers[题目原文].
    await widget.getByTestId('ask-other-toggle').click()
    await widget.getByTestId('ask-other').fill('w')
    await expect(widget.getByTestId('ask-count')).toHaveText('3 selected')
    await ask.getByTestId('ask-details').click()
    await expect(ask.getByTestId('tool-row-details')).toContainText(SIZES.question)
    await expect(ask.getByTestId('tool-row-output')).toHaveCount(0)
    await ask.getByTestId('ask-details').press('Space')
    await expect(widget.getByTestId('ask-other')).toHaveValue('w')
    await expect(widget.getByTestId('ask-pager')).toHaveText('2 / 2')
    expect((await probe(app)).answers).toHaveLength(0)
    await widget.getByTestId('ask-submit').evaluate((button: HTMLElement) => {
      button.click()
      button.click()
    })

    await expect(page.getByTestId('ask-widget')).toHaveCount(0)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Red, dark it is.')
    await checkSummary(page)
    const submissions = (await probe(app)).answers
    expect(submissions).toHaveLength(1)
    expect(submissions[0]).toMatchObject({
      kind: 'question',
      answers: { [COLOUR.question]: ['red, dark'], [SIZES.question]: ['x', 'z', 'w'] },
    })
    expect(submissions[0]).not.toHaveProperty('decision')
    const summary = ask.getByTestId('ask-summary')
    await expect(summary).toHaveCSS('width', '736px')
    await expect(summary.getByTestId('ask-summary-question').first()).toHaveCSS('font-size', '13px')
    await expect(summary.getByTestId('ask-summary-item').first()).toHaveCSS('font-size', '14px')
    await expect(page.getByTestId('step-group').getByTestId('tool-row-line')).toHaveCount(1)
    await expect(summary.getByTestId('ask-summary-row')).toHaveCount(2)
    // Each item on its own: the label that holds 「, 」 stays one.
    await expect(
      summary.getByTestId('ask-summary-row').nth(0).getByTestId('ask-summary-item'),
    ).toHaveText(['red, dark'])
    await expect(
      summary.getByTestId('ask-summary-row').nth(1).getByTestId('ask-summary-item'),
    ).toHaveText(['x', 'z', 'w'])
    // The Read ran once the answer went in, in the Run the answer opened.
    await expect(page.getByTestId('tool-row')).toHaveCount(2)
    await expect(page.getByTestId('approval-queued-row')).toHaveCount(0)
  } finally {
    await first.app.close()
  }

  const facts = tapeFacts(userData)
  const [asked] = named(facts, 'tool/result')
  expect(asked?.payload['question']).toEqual({
    answers: { [COLOUR.question]: ['red, dark'], [SIZES.question]: ['x', 'z', 'w'] },
  })
  expect(asked?.payload['isError']).toBe(false)
  expect(named(facts, 'execution/tool_outcome').map((fact) => fact.payload['source'])).toEqual([
    null,
    null,
  ])
  expect(runEnds(facts)).toEqual([
    { code: 'paused', waitingFor: 'question' },
    { code: 'completed' },
  ])
  // No message/user but the one the user sent: an answer is the call's result.
  expect(userTexts(facts)).toEqual(['make me a chart'])
  // The model read the answer, then the Read's result, in the next request.
  const [, second] = messageBodies(server)
  if (second === undefined) throw new Error('no second request')
  const { result } = resultAndAfter(second, 'toolu_ask')
  expect(result?.is_error ?? false).toBe(false)
  expect(textOf(result?.content)).toContain('red, dark')
  expect(JSON.stringify(second)).toContain('alpha-content')

  const again = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { page } = again
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Red, dark it is.')
    await checkSummary(page)
    const summary = questionRow(page).getByTestId('ask-summary')
    await expect(
      summary.getByTestId('ask-summary-row').nth(0).getByTestId('ask-summary-item'),
    ).toHaveText(['red, dark'])
    await expect(
      summary.getByTestId('ask-summary-row').nth(1).getByTestId('ask-summary-item'),
    ).toHaveText(['x', 'z', 'w'])
    await expect(page.getByTestId('ask-widget')).toHaveCount(0)
  } finally {
    await again.app.close()
  }
})

for (const locale of ['zh-CN', 'en'] as const) {
  test(`question-cards 验收 8、9、12 · a skipped question is 「已跳过」 in the summary, live and after a restart (旧 24, ${locale})`, async () => {
    const copy = COPY[locale]
    fake = await startFakeAnthropic({
      replies: [callsReply(askCall('toolu_ask', [COLOUR])), textReply('Any colour, then.')],
    })
    const server = fake
    const userData = makeUserDataDir(`ask-skip-${locale}`)
    seedConfig(userData, { locale })

    const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
    try {
      const { page } = first
      // A chat: AskUserQuestion is in both profiles' tables.
      await send(page, 'pick a colour for me')
      const widget = page.getByTestId('ask-widget')
      await expect(widget).toBeVisible()
      // One question: no pager, and its button is 「全部发送」.
      await expect(widget.getByTestId('ask-pager')).toHaveCount(0)
      await expect(widget.getByTestId('ask-submit')).toBeDisabled()
      await widget.getByTestId('ask-skip').click()
      await expect(widget.getByTestId('ask-skipped')).toHaveText(copy.skipped)
      await widget.getByTestId('ask-submit').click()
      await expect(page.getByTestId('ask-widget')).toHaveCount(0)
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Any colour, then.')
      const row = page.getByTestId('ask-summary-row')
      await expect(row).toHaveAttribute('data-answer', 'no-preference')
      await expect(row.getByTestId('ask-summary-mark')).toHaveText(copy.skipped)
      await expect(row.getByTestId('ask-summary-question')).toHaveText(COLOUR.question)
    } finally {
      await first.app.close()
    }

    const facts = tapeFacts(userData)
    const [asked] = named(facts, 'tool/result')
    expect(asked?.payload['question']).toEqual({ answers: { [COLOUR.question]: null } })
    expect(asked?.payload['isError']).toBe(false)
    const [outcome] = named(facts, 'execution/tool_outcome')
    expect(outcome?.payload).toMatchObject({ state: 'completed', source: 'no-preference' })

    const again = await launchTenon({ userData, env: providerEnv(server.baseURL) })
    try {
      const row = again.page.getByTestId('ask-summary-row')
      await expect(row).toHaveAttribute('data-answer', 'no-preference')
      await expect(row.getByTestId('ask-summary-mark')).toHaveText(copy.skipped)
    } finally {
      await again.app.close()
    }
  })
}

for (const locale of ['zh-CN', 'en'] as const) {
  test(`question-cards 验收 1、8、9 · the banner words a waiting question apart from a waiting card, and 「回去」 brings the widget back (验收 23, 旧 134, ${locale})`, async () => {
    const copy = COPY[locale]
    tree = makeFolderTree(`ask-banner-${locale}`, { 'ws/a.txt': 'alpha\n', 'outside.txt': 'out\n' })
    const ws = join(tree.real, 'ws')
    fake = await startFakeAnthropic({
      replies: [
        callsReply(readCall('toolu_read', join(tree.real, 'outside.txt'))),
        callsReply(askCall('toolu_ask', [COLOUR])),
        textReply('Any colour, then.'),
      ],
    })
    const userData = makeUserDataDir(`ask-banner-${locale}`)
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      // Session A waits on a card (a task reading outside its folder).
      await startTask(app, page, ws)
      await send(page, 'read outside')
      await expect(page.getByTestId('approval-card')).toHaveCount(1)
      // Session B waits on a question.
      await newChatFromSidebar(page)
      await expect(page.getByTestId('thread-empty')).toBeVisible()
      await send(page, 'pick a colour for me')
      await expect(page.getByTestId('ask-widget')).toBeVisible()

      // From a third session, both are listed, each in its own words (§离开会话 第 5 条).
      await newChatFromSidebar(page)
      await expect(page.getByTestId('thread-empty')).toBeVisible()
      const rows = page.getByTestId('pending-banner-row')
      await expect(rows).toHaveCount(2)
      const question = page.locator('[data-testid="pending-banner-row"][data-wait-kind="question"]')
      const approval = page.locator('[data-testid="pending-banner-row"][data-wait-kind="approval"]')
      await expect(question).toHaveCount(1)
      await expect(approval).toHaveCount(1)
      await expect(question.locator('span').first()).toHaveText(copy.banner)
      await expect(approval.locator('span').first()).toHaveText(copy.approvalBanner)
      // The question row's words fit on one line, unclipped, at 1280x800 (验收 37).
      await expectSingleLineUnclipped(question)

      // 「回去」 on the question's row: its widget is answerable right there, and it is no longer listed.
      await question.getByTestId('pending-banner-go').click()
      await expect(page.getByTestId('user-text')).toHaveText('pick a colour for me')
      const widget = page.getByTestId('ask-widget')
      await expect(widget).toBeVisible()
      await expect(widget.getByTestId('ask-question')).toHaveText(COLOUR.question)
      await expect(rows).toHaveCount(1)
      await expect(rows).toHaveAttribute('data-wait-kind', 'approval')
      await widget.getByTestId('ask-skip').click()
      await expect(widget.getByTestId('ask-skipped')).toHaveText(copy.skipped)
      await widget.getByTestId('ask-submit').click()
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Any colour, then.')
      expect(fake.requests).toHaveLength(3)
    } finally {
      await app.close()
    }
  })
}

test('question-cards 验收 11 · a send while the question waits is its answer: no message, a new Run, and the queued message goes in before the next request (旧 133)', async () => {
  const hold = deferred()
  const reply: ScriptedReply = {
    steps: [
      { type: 'text', text: 'Let me ask.' },
      { type: 'wait', until: hold.promise },
      askCall('toolu_ask', [COLOUR]),
    ],
    delayMs: 5,
  }
  fake = await startFakeAnthropic({ replies: [reply, textReply('Blue, and noted.')] })
  const server = fake
  const userData = makeUserDataDir('ask-typed')
  seedConfig(userData, { locale: 'en' })

  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await send(page, 'pick a colour for me')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Let me ask.')
    // Sent while the reply streams: it queues (H13).
    await send(page, 'also make it big')
    await expect(page.getByTestId('queued-bubble')).toHaveCount(1)
    hold.resolve()
    const widget = page.getByTestId('ask-widget')
    await expect(widget).toBeVisible()
    // Paused on the question: the queued message stays queued (§插话与输入框状态表「等提问」).
    await expect(page.getByTestId('queued-bubble')).toHaveCount(1)
    expect(server.requests).toHaveLength(1)

    await widget.getByTestId('ask-option').first().click()
    // 「发送」 while the question waits: the typed words are its answer.
    await send(page, '  the blue one  ')
    await expect(page.getByTestId('ask-widget')).toHaveCount(0)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Blue, and noted.')
    const summary = page.getByTestId('ask-summary')
    await expect(summary.getByTestId('ask-summary-response')).toHaveText('the blue one')
    expect(await summary.getByTestId('ask-summary-response').textContent()).toBe('  the blue one  ')
    await expect(summary.getByTestId('ask-summary-item')).toHaveCount(0)
    await expect(summary.getByTestId('ask-summary-row')).toHaveAttribute('data-answer', 'typed')
    // No bubble of the typed answer: it is no message. The queued one went in.
    await expect(page.getByTestId('user-message')).toHaveCount(2)
    await expect(page.getByTestId('user-text')).toHaveText([
      'pick a colour for me',
      'also make it big',
    ])
    await expect(page.getByTestId('queued-bubble')).toHaveCount(0)
    expect(named(tapeFacts(userData), 'tool/result')[0]?.payload['question']).toEqual({
      answers: {},
      response: '  the blue one  ',
    })
  } finally {
    await app.close()
  }
})

// H9 for everyone (Revisions 31, owner 2026-10-01): a long answer is the spill file's alone.
test('question-cards 验收 12 · a long typed reply keeps only its start on the summary card, which says the full text is saved, live and after a restart', async () => {
  fake = await startFakeAnthropic({
    replies: [callsReply(askCall('toolu_ask', [COLOUR])), textReply('Noted.')],
  })
  const server = fake
  const userData = makeUserDataDir('ask-long')
  seedConfig(userData, { locale: 'zh-CN' })
  const text = 'a long reply in my own words '.repeat(1400)
  expect(text.length).toBeGreaterThan(40_000)
  const start = text.slice(0, 2000)

  const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { page } = first
    await send(page, 'pick a colour for me')
    await expect(page.getByTestId('ask-widget')).toBeVisible()
    await send(page, text)
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Noted.')
    const summary = page.getByTestId('ask-summary')
    await expect(summary.getByTestId('ask-summary-preview')).toHaveText(COPY['zh-CN'].preview)
    expect(await summary.getByTestId('ask-summary-response').textContent()).toBe(start)
  } finally {
    await first.app.close()
  }

  const facts = tapeFacts(userData)
  expect(named(facts, 'tool/result')[0]?.payload['question']).toEqual({
    answers: {},
    response: start,
    preview: 'spilled',
  })
  expect(facts.filter((fact) => JSON.stringify(fact.payload).includes(text))).toEqual([])
  const [, second] = messageBodies(server)
  expect(JSON.stringify(second)).not.toContain(text)

  const again = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const summary = again.page.getByTestId('ask-summary')
    await expect(summary.getByTestId('ask-summary-preview')).toHaveText(COPY['zh-CN'].preview)
    expect(await summary.getByTestId('ask-summary-response').textContent()).toBe(start)
  } finally {
    await again.app.close()
  }
})

test('question-cards 验收 1、11 · a restored unanswered question stops with every question unanswered and later calls not run', async () => {
  tree = makeFolderTree('ask-stop', { 'ws/a.txt': 'not read' })
  const ws = join(tree.real, 'ws')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(askCall('toolu_ask', [COLOUR, SIZES]), readCall('toolu_read', join(ws, 'a.txt'))),
    ],
  })
  const userData = makeUserDataDir('ask-stop')
  seedConfig(userData, { locale: 'en' })
  const env = providerEnv(fake.baseURL)
  const first = await launchTenon({ userData, env })
  try {
    await startTask(first.app, first.page, ws)
    await send(first.page, 'ask before reading')
    await expect(first.page.getByTestId('ask-widget')).toBeVisible()
  } finally {
    await first.app.close()
  }
  const again = await launchTenon({ userData, env })
  try {
    await expect(again.page.getByTestId('ask-widget')).toBeVisible()
    await expect(again.page.getByTestId('ask-question')).toHaveText(COLOUR.question)
    await expect(questionRow(again.page).getByTestId('ask-widget')).toHaveCount(1)
    await expect(questionRow(again.page).getByTestId('tool-row-line')).toHaveCount(0)
    await again.page.getByTestId('ask-option').first().click()
    await again.page.getByTestId('composer-stop').click()
    await expect(again.page.getByTestId('ask-widget')).toHaveCount(0)
    await expect(again.page.getByTestId('ask-summary-mark')).toHaveText([
      COPY.en.unanswered,
      COPY.en.unanswered,
    ])
    await expect(again.page.getByTestId('approval-queued-row')).toHaveCount(0)
  } finally {
    await again.app.close()
  }
  expect(
    named(tapeFacts(userData), 'execution/tool_outcome').map((fact) => ({
      state: fact.payload['state'],
      source: fact.payload['source'],
    })),
  ).toEqual([
    { state: 'aborted', source: 'unanswered' },
    { state: 'not-run', source: 'stopped' },
  ])
  expect(fake.requests).toHaveLength(1)
})

test('question-cards 验收 2 · an earlier approval is answered before the question appears', async () => {
  tree = makeFolderTree('ask-approval', { 'ws/a.txt': 'inside', 'outside.txt': 'outside' })
  const ws = join(tree.real, 'ws')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(
        readCall('toolu_read', join(tree.real, 'outside.txt')),
        askCall('toolu_ask', [COLOUR]),
      ),
      textReply('Done.'),
    ],
  })
  const userData = makeUserDataDir('ask-approval')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, 'read, then ask')
    await expect(page.getByTestId('approval-card')).toBeVisible()
    await expect(page.getByTestId('ask-widget')).toHaveCount(0)
    await allowCard(page)
    await expect(page.getByTestId('approval-card')).toHaveCount(0)
    await expect(page.getByTestId('ask-widget')).toBeVisible()
    await page.getByTestId('ask-skip').click()
    await page.getByTestId('ask-submit').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Done.')
  } finally {
    await app.close()
  }
})

type ReadMode = 'fail' | 'real' | 'ended' | 'replace'
interface AskProbe {
  mode: ReadMode
  failSubmit: boolean
  reads: string[]
  answers: Array<{ sessionId: string; requestId: string; answers: Record<string, string[] | null> }>
  sends: number
}

// Wrap only the test window's existing handlers. Calls pass through unless a test injects a failure.
async function probe(
  app: ElectronApplication,
  change: Partial<Pick<AskProbe, 'mode' | 'failSubmit'>> = {},
) {
  return app.evaluate(({ ipcMain }, patch) => {
    const host = globalThis as { askProbe?: AskProbe }
    if (host.askProbe) return Object.assign(host.askProbe, patch)
    const state: AskProbe = {
      mode: 'real',
      failSubmit: false,
      reads: [],
      answers: [],
      sends: 0,
      ...patch,
    }
    host.askProbe = state
    type Handler = (
      event: unknown,
      input: AskProbe['answers'][number],
    ) => Promise<{ ok: boolean; data?: object | null }>
    const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<string, Handler>
    const failed = { ok: false, error: { code: 'handler-failed', message: 'failed' } }
    for (const route of ['approval.current', 'approval.respond', 'chat.send']) {
      const original = handlers.get(route)
      if (!original) throw new Error(route)
      handlers.set(route, async (event, input) => {
        if (route === 'approval.current') {
          state.reads.push(input.sessionId)
          if (state.mode === 'fail') return failed
          if (state.mode === 'ended') return { ok: true, data: null }
          if (state.mode === 'replace') {
            const current = await original(event, input)
            return { ok: true, data: { ...current.data, requestId: 'replacement' } }
          }
        } else if (route === 'approval.respond') {
          state.answers.push(input)
          if (state.failSubmit) return failed
        } else state.sends++
        return original(event, input)
      })
    }
    return state
  }, change)
}

const SHAPE = { ...COLOUR, question: 'Which shape?', header: 'Shape' }
async function launchAsk(questions: Question[], locale: Locale = 'en', narrow = false) {
  fake = await startFakeAnthropic({
    replies: [callsReply(askCall('toolu_ask', questions)), textReply('Done.')],
  })
  const userData = makeUserDataDir('ask-pages')
  seedConfig(userData, { locale })
  const launched = await launchTenon({
    userData,
    env: providerEnv(fake.baseURL),
    ...(narrow ? { contentSize: { width: 800, height: 520 } } : {}),
  })
  try {
    await send(launched.page, 'pick for me')
    await expect(launched.page.getByTestId('ask-widget')).toBeVisible()
    return launched
  } catch (error) {
    await launched.app.close()
    throw error
  }
}

for (const via of ['manual', 'broadcast'] as const) {
  test(`复现：question-cards 验收 10 · ${via} restores choices, verbatim other and skip without resending`, async () => {
    const locale = via === 'manual' ? 'en' : 'zh-CN'
    const { app, page } = await launchAsk([COLOUR, SIZES, SHAPE], locale)
    try {
      const widget = page.getByTestId('ask-widget')
      const options = widget.getByTestId('ask-option')
      const submit = widget.getByTestId('ask-submit')
      const back = widget.getByTestId('ask-previous')
      await probe(app, { mode: 'fail', failSubmit: true })
      await options.last().click()
      await options.first().press('Space')
      await widget.getByTestId('ask-other-toggle').click()
      await widget.getByTestId('ask-other').fill('  more  ')
      await expectSingleLineUnclipped(widget.getByTestId('ask-next'))
      await widget.getByTestId('ask-next').click()
      await widget.getByTestId('ask-skip').click()
      await expect(widget.getByTestId('ask-skipped')).toHaveText(COPY[locale].skipped)
      await submit.press('Enter')
      const retry = page.getByTestId('tool-row').getByTestId('ask-retry')
      await expect(retry).toBeFocused()
      await expect(widget).toHaveCount(0)
      const failed = await probe(app)
      expect(failed.answers).toHaveLength(1)
      const first = failed.answers[0]!
      expect(first.answers).toEqual({
        [COLOUR.question]: ['blue'],
        [SIZES.question]: ['x', '  more  '],
        [SHAPE.question]: null,
      })
      if (via === 'manual') {
        await retry.press('Space')
        await expect.poll(async () => (await probe(app)).reads.length).toBe(failed.reads.length + 1)
        await expect(retry).toBeEnabled()
        await expect(retry).toBeFocused()
        await expect(widget).toHaveCount(0)
      }
      const before = await probe(app, { mode: 'real', failSubmit: false })
      const release = await holdRoute(app, 'approval.current')
      if (via === 'broadcast') {
        await page.getByTestId('composer-input').focus()
        await redeliver(app, {
          sessionId: '9e8d7c6b-5a49-4382-9716-05f4e3d2c1b0',
          requestId: 'other',
          kind: 'file',
          reason: 'outside-workspace',
          facts: { path: '/other' },
          reversibility: 'read-only',
          target: { type: 'path', path: '/other' },
        })
      } else await retry.press('Enter')
      await expect.poll(() => heldRouteArrived(app)).toBe(true)
      await expect(widget).toHaveCount(0)
      await release()
      await expect(widget.getByTestId('ask-skipped')).toBeVisible()
      await expect(
        page.getByTestId(via === 'manual' ? 'ask-question' : 'composer-input'),
      ).toBeFocused()
      await back.click()
      await expect(options.first()).toBeChecked()
      await expect(widget.getByTestId('ask-other')).toHaveValue('  more  ')
      await back.click()
      await expect(options.last()).toHaveAttribute('aria-pressed', 'true')
      await options.first().click()
      await widget.getByTestId('ask-next').click()
      const restored = await probe(app)
      expect(restored.reads.slice(before.reads.length)).toEqual([first.sessionId])
      expect(restored.answers).toEqual(failed.answers)
      expect(restored.sends).toBe(0)
      await submit.click()
      await expect(page.getByTestId('ask-summary')).toBeVisible()
      expect((await probe(app)).answers).toEqual([
        first,
        { ...first, answers: { ...first.answers, [COLOUR.question]: ['red, dark'] } },
      ])
    } finally {
      await app.close()
    }
  })
}

test('question-cards 验收 4、5、6、7、8、9 · four pages, clear, revisit, amend and send', async () => {
  const last = {
    ...COLOUR,
    question: 'Last?',
    options: [...COLOUR.options, ...SIZES.options.slice(0, 2)],
  }
  const { app, page } = await launchAsk([COLOUR, SIZES, SHAPE, last])
  try {
    await probe(app)
    const widget = page.getByTestId('ask-widget')
    const heading = widget.getByTestId('ask-question')
    const options = widget.getByTestId('ask-option')
    const forward = widget.getByTestId('ask-forward')
    const previous = widget.getByTestId('ask-previous')
    const skip = widget.getByTestId('ask-skip')
    const sendAll = widget.getByTestId('ask-submit')
    const next = widget.getByTestId('ask-next')
    const other = widget.getByTestId('ask-other')
    await expect(previous).toBeDisabled()
    await forward.press('Enter')
    await expect(heading).toBeFocused()
    await expect(next).toBeDisabled()
    await expectSingleLineUnclipped(next)
    await options.first().press('ArrowDown')
    await expect(options.nth(1)).toBeFocused()
    await page.keyboard.press('Space')
    await expect(options.nth(1)).toBeChecked()
    await expect(widget.getByTestId('ask-count')).toHaveText('1 selected')
    await options.nth(1).click()
    await expect(options.nth(1)).not.toBeChecked()
    await expect(next).toBeDisabled()
    await forward.click()
    await skip.click()
    await expect(widget.getByTestId('ask-pager')).toHaveText('4 / 4')
    await expect(forward).toBeDisabled()
    await expect(widget.getByTestId('ask-letter')).toHaveText(['A', 'B', 'C', 'D'])
    await expect(widget.getByTestId('ask-arrow')).toHaveCount(0)
    await options.last().press('Enter')
    await expect(options.last()).toHaveAttribute('aria-pressed', 'true')
    await expect(sendAll).toBeDisabled()
    await previous.click()
    await expect(widget.getByTestId('ask-skipped')).toBeVisible()
    await previous.click()
    await expect(widget.getByTestId('ask-count')).toHaveText('0 selected')
    await expect(next).toBeDisabled()
    await previous.click()
    await options.first().press('Space')
    await expect(heading).toBeFocused()
    await previous.click()
    await widget.getByTestId('ask-other-toggle').click()
    await expect(other).toBeFocused()
    await other.fill('  text  ')
    await expect(options.first()).toHaveAttribute('aria-pressed', 'false')
    await other.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
    await expect(heading).toHaveText(COLOUR.question)
    await other.press('Enter')
    await expect(heading).toBeFocused()
    await forward.click()
    await forward.click()
    await expect(sendAll).toBeDisabled()
    await previous.click()
    await previous.click()
    await skip.click()
    await options.last().click()
    await previous.click()
    await expect(widget.getByTestId('ask-skipped')).toHaveCount(0)
    await forward.click()
    await skip.click()
    await expect(widget.getByTestId('ask-skipped')).toBeVisible()
    await expect(sendAll).toBeEnabled()
    await options.first().click()
    await expect(widget.getByTestId('ask-skipped')).toHaveCount(0)
    expect((await probe(app)).answers).toEqual([])
    await sendAll.click()
    await expect(page.getByTestId('ask-summary')).toBeVisible()
    expect((await probe(app)).answers.map((item) => item.answers)).toEqual([
      {
        [COLOUR.question]: ['  text  '],
        [SIZES.question]: null,
        [SHAPE.question]: ['blue'],
        [last.question]: ['red, dark'],
      },
    ])
  } finally {
    await app.close()
  }
})

test('复现：question-cards 验收 9、10 · held Enter cannot resubmit after a failed send recovers', async () => {
  const { app, page } = await launchAsk([COLOUR])
  try {
    await probe(app, { failSubmit: true })
    await page.getByTestId('ask-option').first().click()
    const submit = page.getByTestId('ask-submit')
    await submit.focus()
    await page.keyboard.down('Enter')
    await expect.poll(async () => (await probe(app)).reads.length).toBeGreaterThan(0)
    await expect(submit).toBeEnabled()
    await expect(submit).toBeFocused()
    await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    expect((await probe(app, { failSubmit: false })).answers).toHaveLength(1)
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('ask-summary-item')).toBeVisible()
    expect((await probe(app)).answers).toHaveLength(2)
  } finally {
    await app.close()
  }
})

test('复现：question-cards 验收 5、6、13 · empty check and other input have visible borders in both themes', async () => {
  const { app, page } = await launchAsk([SIZES])
  try {
    const card = page.getByTestId('ask-widget')
    await card.getByTestId('ask-other-toggle').click()
    const input = card.getByTestId('ask-other')
    const checkTheme = async (colorScheme: 'light' | 'dark') => {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      const surface = await card.evaluate((el) => getComputedStyle(el).backgroundColor)
      const checkBorder = async (control: typeof input) => {
        await card.getByTestId('ask-question').hover()
        const idle = await control.evaluate((el) => {
          const style = getComputedStyle(el)
          return {
            edge: style.borderTopColor,
            width: parseFloat(style.borderTopWidth),
            fill: style.backgroundColor,
          }
        })
        expect(idle.width).toBeGreaterThan(0)
        await control.hover()
        const hovered = await control.evaluate((el) => getComputedStyle(el).borderTopColor)
        expect(hovered).not.toBe(idle.edge)
        for (const color of [idle.edge, hovered]) {
          expect(contrastOf(color, surface)).toBeGreaterThanOrEqual(3)
          if (control === input) expect(contrastOf(color, idle.fill)).toBeGreaterThanOrEqual(3)
        }
      }
      await checkBorder(card.getByTestId('ask-check').first())
      await checkBorder(input)
    }
    await checkTheme('light')
    await checkTheme('dark')
  } finally {
    await app.close()
  }
})

test('question-cards 验收 6、9、10 · last other only, unsuccessful send, edit and submit again', async () => {
  const { app, page } = await launchAsk([SIZES])
  try {
    await probe(app, { failSubmit: true })
    await page.getByTestId('ask-other-toggle').click()
    const other = page.getByTestId('ask-other')
    const submit = page.getByTestId('ask-submit')
    await other.fill('   ')
    await expect(submit).toBeDisabled()
    await other.fill('  first  ')
    await other.press('Enter')
    await expect(submit).toBeEnabled()
    expect((await probe(app)).answers).toHaveLength(0)
    await submit.click()
    await expect.poll(async () => (await probe(app)).reads.length).toBeGreaterThan(0)
    await expect(other).toHaveValue('  first  ')
    await probe(app, { failSubmit: false })
    await other.fill('latest')
    await submit.click()
    await expect(page.getByTestId('ask-summary-item')).toHaveText('latest')
    expect((await probe(app)).answers.map((item) => item.answers)).toEqual([
      { [SIZES.question]: ['  first  '] },
      { [SIZES.question]: ['latest'] },
    ])
  } finally {
    await app.close()
  }
})

for (const mode of ['ended', 'replace'] as const) {
  test(`question-cards 验收 10 · retry finds request ${mode}, drops obsolete draft`, async () => {
    const { app, page } = await launchAsk([COLOUR])
    try {
      await probe(app, { mode: 'fail', failSubmit: true })
      await page.getByTestId('ask-option').first().click()
      await page.getByTestId('ask-submit').click()
      const retry = page.getByTestId('ask-retry')
      await expect(retry).toBeVisible()
      const before = await probe(app, { mode })
      await retry.click()
      await expect(retry).toHaveCount(0)
      await expect(page.getByTestId('ask-summary')).toHaveCount(0)
      if (mode === 'ended') await expect(page.getByTestId('ask-widget')).toHaveCount(0)
      else {
        await expect(page.getByTestId('ask-option').first()).toHaveAttribute(
          'aria-pressed',
          'false',
        )
        await expect(page.getByTestId('ask-submit')).toBeDisabled()
      }
      const after = await probe(app)
      expect(after.reads.slice(before.reads.length)).toEqual([before.answers[0]!.sessionId])
      expect(after.answers).toEqual(before.answers)
      expect(after.sends).toBe(0)
    } finally {
      await app.close()
    }
  })
}

test('question-cards 验收 10 · a late failure cannot overwrite another session with identical questions', async () => {
  fake = await startFakeAnthropic({
    replies: [
      callsReply(askCall('toolu_first', [COLOUR])),
      callsReply(askCall('toolu_second', [COLOUR])),
    ],
  })
  const userData = makeUserDataDir('ask-late')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await send(page, 'first')
    const options = page.getByTestId('ask-option')
    await options.first().click()
    await probe(app, { failSubmit: true })
    const release = await holdRoute(app, 'approval.respond')
    await page.getByTestId('ask-submit').click()
    await expect.poll(() => heldRouteArrived(app)).toBe(true)
    await newChatFromSidebar(page)
    await expect(page.getByTestId('thread-empty')).toBeVisible()
    await send(page, 'second')
    await expect(options.first()).toHaveAttribute('aria-pressed', 'false')
    await options.last().click()
    const before = await probe(app)
    await release()
    await expect.poll(async () => (await probe(app)).answers.length).toBe(1)
    const original = (await probe(app)).answers[0]!
    await expect
      .poll(async () => (await probe(app)).reads.slice(before.reads.length))
      .toContain(original.sessionId)
    await expect(options.last()).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('ask-retry')).toHaveCount(0)
    const after = await probe(app)
    expect(after.answers.map((a) => a.answers)).toEqual([{ [COLOUR.question]: ['red, dark'] }])
    expect(after.sends).toBe(1)
  } finally {
    await app.close()
  }
})

test('question-cards 验收 3 · only a fully offscreen question replaces latest, keyboard returns to this draft', async () => {
  fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'text', text: 'A long preceding paragraph. '.repeat(180) },
          askCall('toolu_ask', [COLOUR, SIZES]),
        ],
        delayMs: 5,
      },
      textReply('Done.'),
    ],
  })
  const userData = makeUserDataDir('ask-return')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await send(page, 'scroll')
    await page.getByTestId('ask-option').first().click()
    await page.getByTestId('ask-option').last().click()
    const view = page.getByTestId('thread-viewport')
    const card = page.getByTestId('ask-widget')
    const pill = page.getByTestId('ask-return')
    const latest = page.getByTestId('scroll-to-bottom')
    await view.evaluate((el) => {
      const top = el.querySelector('[data-testid="ask-widget"]')!.getBoundingClientRect().top
      el.scrollTop += top - el.getBoundingClientRect().bottom + 16
    })
    await expect(card).toBeInViewport()
    await expect(pill).toHaveCount(0)
    await view.evaluate((el) => {
      el.scrollTop = 0
    })
    await expect(pill).toHaveText('需要你处理')
    await expect(pill).toHaveCSS('height', '36px')
    await expect(pill.locator('span')).toHaveCSS('width', '6px')
    await expect(latest).toHaveCount(0)
    await pill.press('Enter')
    await expect(card).toBeInViewport()
    await expect(page.getByTestId('ask-question')).toBeFocused()
    await expect(pill).toHaveCount(0)
    await expect(page.getByTestId('ask-pager')).toHaveText('2 / 2')
    await expect(page.getByTestId('ask-option').last()).toBeChecked()
    await page.getByTestId('ask-submit').click()
    await expect(page.getByTestId('ask-summary')).toBeVisible()
    await view.evaluate((el) => {
      el.scrollTop = 0
    })
    await expect(latest).toBeVisible()
    await expect(pill).toHaveCount(0)
  } finally {
    await app.close()
  }
})

for (const locale of ['en', 'zh-CN'] as const) {
  test(`question-cards 验收 13、15 · narrow long plain text, light and dark ${locale}`, async () => {
    const markup = '<em>plain</em>'
    const question = {
      ...COLOUR,
      question: markup + '\u202E' + 'long'.repeat(80),
      options: [{ label: markup, description: 'description'.repeat(30) }, COLOUR.options[1]!],
    }
    const { app, page } = await launchAsk([question], locale, true)
    try {
      const card = page.getByTestId('ask-widget')
      const column = (await page.getByTestId('composer').boundingBox())!
      expect((await card.boundingBox())!.width).toBe(Math.min(508, column.width - 32))
      expect((await card.boundingBox())!.x - column.x).toBe(16)
      await expect(card.getByTestId('ask-option').last()).toHaveCSS('height', '44px')
      await expect(card.getByTestId('ask-letter').last()).toHaveCSS('width', '24px')
      await expect(card.getByTestId('ask-question')).toContainText(markup + '\\u{202E}')
      await expect(card.locator('em')).toHaveCount(0)
      await page.getByTestId('ask-details').click()
      const details = page.getByTestId('tool-row-details')
      await expect(details).toContainText(markup)
      await expect(details.locator('em')).toHaveCount(0)
      await page.getByTestId('ask-details').click()
      await page.emulateMedia({ colorScheme: 'dark' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
      await page.getByTestId('ask-option').first().click()
      await page.getByTestId('ask-submit').click()
      const summary = page.getByTestId('ask-summary')
      await expect(summary.getByTestId('ask-summary-item')).toHaveText(markup)
      await expect(summary.locator('em')).toHaveCount(0)
      await page.emulateMedia({ colorScheme: 'light' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      expect((await summary.boundingBox())!.width).toBe(column.width - 32)
      expect(await summary.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    } finally {
      await app.close()
    }
  })
}
