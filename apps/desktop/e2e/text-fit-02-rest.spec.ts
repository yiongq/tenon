import { symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { startFakeOpenAI } from '../test/support/fake-openai.js'
import type { FakeOpenAI } from '../test/support/fake-openai.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import type { Locale } from './helpers/launch.js'
import { newChatFromSidebar, repoint } from './helpers/navigation.js'
import { openStepGroups, thinkingWordPattern } from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
import { expectSingleLineUnclipped, expectWrappedUnclipped } from './helpers/text-fit.js'
import {
  callsReply,
  makeFolderTree,
  providerEnv,
  readCall,
  send,
  startTask,
  textReply,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * 00 acceptance 12's bilingual 「不换行不截断」 regression over the rest of phase 2's new components
 * (spec 02 §界面范围: 新组件的界面文字纳入回归; acceptance 37), the ones text-fit-02.spec.ts does not
 * reach: ModeSwitch, FolderChip, AskWidget, AskSummaryCard, ThinkingBlock, the round's summary line,
 * a ToolRow's closure line, the model menu's confirmation, and the resume row with its banner row
 * (ask.spec.ts measures the question's banner row, where it already has one waiting); and the
 * interface words the 2026-10-15 craft pass added: StatusLine's states, the live thinking label,
 * ClampedPre's 「展开全部（N 行）」 / 「收起」, a message's age, and the dialog before an external link.
 * What the model wrote — a question, an option, a thinking sentence, a tool's object — is content and
 * is not measured; every element measured here holds interface words, or a short folder name beside
 * them.
 */
let fake: FakeAnthropic | undefined
let ollama: FakeOpenAI | undefined
let tree: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  await ollama?.close()
  fake = undefined
  ollama = undefined
  tree?.dispose()
  tree = undefined
})

/**
 * The session's default: anthropic, whose official host the origin map test seam sends to the fake
 * (M6 §点名「测试接缝」) — a public host, so the confirmation is measured from a chat on Ollama.
 */
const PROVIDER = { id: 'anthropic', modelId: 'claude-sonnet-5', modelName: 'Sonnet 5' } as const

/** An `AskUserQuestion` call: one single choice, then one multiple choice. */
function askCall(id: string, count: 1 | 2) {
  const questions = [
    {
      question: 'Which colour should the chart use?',
      header: 'Colour',
      options: [
        { label: 'red', description: 'Warm' },
        { label: 'blue', description: 'Calm' },
      ],
      multiSelect: false,
    },
    {
      question: 'Which sizes should it come in?',
      header: 'Sizes',
      options: [
        { label: 'small', description: '' },
        { label: 'large', description: '' },
      ],
      multiSelect: true,
    },
  ].slice(0, count)
  return { type: 'tool_use', id, name: 'AskUserQuestion', input: { questions } } as const
}

for (const locale of ['zh-CN', 'en'] as const satisfies readonly Locale[]) {
  test(`question-cards 验收 13 · presentation-r1 验收 10: the folder toggle, chip and its popover prefill, question widget, its summaries, thinking, the round’s line, a closure line and the confirmation fit at 1280x800 in ${locale} (验收 37)`, async () => {
    const folders = makeFolderTree(`fit-02-rest-${locale}`, { 'ws/a.txt': 'alpha\n' })
    tree = folders
    const ws = join(folders.real, 'ws')
    const file = join(ws, 'a.txt')
    const userData = makeUserDataDir(`fit-02-rest-${locale}`)
    // Ollama on a loopback fake: the history on this computer the confirmation is about.
    ollama = await startFakeOpenAI({ chunks: ['local ', 'answer'], delayMs: 5 })
    const local = ollama
    seedConfig(userData, {
      locale,
      provider: PROVIDER,
      providerConfig: { ollama: { baseURL: local.baseURL } },
    })
    fake = await startFakeAnthropic({
      replies: [
        // Round 1: thinking, two questions, and a Read queued behind them; both are skipped.
        {
          steps: [
            { type: 'thinking', thinking: ['Ask first. ', 'Then read.'], signature: 'sig-fit' },
            askCall('toolu_ask1', 2),
            readCall('toolu_read1', file),
          ],
          delayMs: 5,
        },
        textReply('Noted.'),
        // Round 2: a reply typed in the composer answers the question.
        callsReply(askCall('toolu_ask2', 1)),
        textReply('Blue.'),
        // Round 3: stopped while it waits — the question unanswered, the Read not run.
        callsReply(askCall('toolu_ask3', 1), readCall('toolu_read3', file)),
      ],
    })
    const server = fake
    // A key for zhipu, whose public host the confirmation names. Nothing is ever sent there: the
    // confirmation is backed out of, and the chat stays on Ollama.
    const { app, page } = await launchTenon({
      userData,
      env: { ...providerEnv(server.baseURL), ZHIPU_API_KEY: 'e2e-zhipu-key' },
    })
    try {
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.getByTestId('model-menu-current')).toContainText(PROVIDER.modelName)

      // The toggle and chip share the tool row; paths in the popover are content and may wrap.
      // Measure the visible label: Switch's ::after expands its hit area by 12px/8px and is
      // intentionally larger than the control, so its scroll bounds do not measure text clipping.
      await expectSingleLineUnclipped(
        page
          .getByTestId('folder-toggle')
          .locator('xpath=..')
          .getByText(locale === 'en' ? 'Work in a folder' : '在文件夹里工作', { exact: true }),
      )
      await page.getByTestId('folder-toggle').click()
      const chip = page.getByTestId('folder-chip')
      // Profile selection and the facts refresh are asynchronous; measurement does not auto-wait.
      await expect(chip).toBeVisible()
      await expectSingleLineUnclipped(chip)
      await chip.click()
      const popup = page.getByTestId('folder-popover')
      await expect(popup.getByTestId('folder-item')).toHaveCount(1)
      await expectWrappedUnclipped(popup.getByTestId('folder-path'))
      await expectSingleLineUnclipped(popup.getByTestId('folder-cwd'))
      await expectSingleLineUnclipped(popup.getByTestId('folder-dedicated-note'))
      await expectSingleLineUnclipped(popup.getByTestId('folder-add'))
      await page.keyboard.press('Escape')
      await startTask(app, page, ws)
      await expectSingleLineUnclipped(chip)
      await chip.click()
      await expectWrappedUnclipped(popup.getByTestId('folder-path'))
      await expectSingleLineUnclipped(popup.getByTestId('folder-cwd'))
      await page.keyboard.press('Escape')

      // Round 1: the widget on its first page, the thinking block's label, the composer's placeholder.
      await send(page, 'ask me first')
      const widget = page.getByTestId('ask-widget')
      await expect(widget).toBeVisible()
      for (const part of ['ask-pager', 'ask-skip', 'ask-other-toggle']) {
        // oxlint-disable-next-line no-await-in-loop -- one element at a time, so a failure names it
        await expectSingleLineUnclipped(widget.getByTestId(part))
      }
      await widget.getByTestId('ask-other-toggle').click()
      await expectSingleLineUnclipped(widget.getByTestId('ask-other'))
      await expectSingleLineUnclipped(page.getByTestId('composer-input'))
      // The thinking is a group of its own (the question ends it); opened, its row's label.
      await openStepGroups(page)
      await expectSingleLineUnclipped(
        page.getByTestId('thinking-toggle').locator(':scope > span').first(),
      )
      // Its second page: the multiple-choice note, the selection count and 「全部发送」.
      await widget.getByTestId('ask-skip').click()
      await expect(widget.getByTestId('ask-multi')).toBeVisible()
      for (const part of ['ask-multi', 'ask-count', 'ask-skip', 'ask-submit']) {
        // oxlint-disable-next-line no-await-in-loop -- one element at a time, so a failure names it
        await expectSingleLineUnclipped(widget.getByTestId(part))
      }
      await widget.getByTestId('ask-skip').click()
      await widget.getByTestId('ask-submit').click()
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Noted.')
      // The summary's 「已跳过」 twice; the round only read, so it has no settlement line
      // (stream-progress 验收 18).
      await expect(page.getByTestId('ask-summary-mark')).toHaveCount(2)
      await expectSingleLineUnclipped(page.getByTestId('ask-summary-mark'), 2)
      await expect(page.getByTestId('turn-summary')).toHaveCount(0)

      // Round 2: a typed reply, under 「你直接回复：」.
      await send(page, 'ask me again')
      await expect(widget).toBeVisible()
      await send(page, 'the blue one')
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Blue.')
      const typed = page.getByTestId('ask-summary-response')
      await expect(typed).toHaveText('the blue one')
      await expectSingleLineUnclipped(typed.locator('xpath=preceding-sibling::span'))

      // Round 3: stopped while it waits — 「未作答」, and the Read's 「没执行」 (its row, the one call
      // of its group, opens its line with those words; a lone not-run row has no closure line).
      await send(page, 'ask once more')
      await expect(widget).toBeVisible()
      await page.getByTestId('composer-stop').click()
      await expect(widget).toHaveCount(0)
      const marks = page.getByTestId('ask-summary-mark')
      await expect(marks).toHaveCount(3)
      await expectSingleLineUnclipped(marks.last())
      const stopped = page.getByTestId('tool-row').last().getByTestId('tool-row-line')
      await expect(stopped).toContainText(locale === 'zh-CN' ? '没执行：' : 'Not run:')
      await expectSingleLineUnclipped(stopped.locator(':scope > span').first())
      expect(server.requests).toHaveLength(5)

      // The model menu's confirmation before history leaves this computer: a chat on Ollama, then
      // zhipu's public host — its two choices.
      await newChatFromSidebar(page)
      const menu = page.getByTestId('model-menu')
      await page.getByTestId('model-menu-trigger').click()
      await page.getByTestId('model-row-ollama-qwen3:8b').click()
      // A pick closes the menu once main has recorded it, and a closing menu is on screen until its
      // exit is over: send, and open it again, only after it is gone.
      await expect(menu).toBeHidden()
      await send(page, 'keep this local')
      await expect(page.getByTestId('assistant-text').last()).toHaveText('local answer')
      await page.getByTestId('model-menu-trigger').click()
      await expect(menu).toBeVisible()
      await page.getByTestId('model-row-zhipu-glm-5.3-flash').click()
      const confirm = page.getByTestId('model-confirm')
      await expect(confirm).toBeVisible()
      await expectSingleLineUnclipped(page.getByTestId('model-confirm-switch'))
      await expectSingleLineUnclipped(page.getByTestId('model-confirm-new-chat'))
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
      await expect(page.getByTestId('model-menu-current')).toContainText('qwen3:8b')
      expect(local.requests).toHaveLength(1)

      // The next task automatically shows the unconfirmed full path and its confirmation.
      await newChatFromSidebar(page)
      await page.getByTestId('folder-toggle').click()
      await expect(popup).toBeVisible()
      await expect(popup.getByTestId('folder-item')).toHaveCount(1)
      await expect(popup.getByTestId('folder-prefill-path')).toHaveText(ws)
      await expectWrappedUnclipped(popup.getByTestId('folder-prefill-path'))
      await expectSingleLineUnclipped(
        popup.getByTestId('folder-prefill-offer').locator('p').first(),
      )
      await expectSingleLineUnclipped(popup.getByTestId('folder-prefill'))
      expect(server.requests).toHaveLength(5)
    } finally {
      await app.close()
    }
  })

  test(`the resume row and its banner row fit at 1280x800 in ${locale} (验收 37)`, async () => {
    // A task paused on a card for `hop/x.txt`; between the launches `hop` is pointed at the profile
    // directory, so the startup re-judgement closes the call and the session is resumable
    // (recovery.spec.ts's setup, §执行日志与恢复表「可续跑项」).
    const folders = makeFolderTree(`fit-02-resume-${locale}`, {
      'ws/a.txt': 'alpha\n',
      'outside/x.txt': 'x\n',
    })
    tree = folders
    const hop = join(dirname(folders.real), 'hop')
    symlinkSync(join(folders.real, 'outside'), hop, 'dir')
    fake = await startFakeAnthropic({
      replies: [callsReply(readCall('toolu_x', join(hop, 'x.txt')))],
    })
    const server = fake
    const userData = makeUserDataDir(`fit-02-resume-${locale}`)
    seedConfig(userData, { locale, provider: PROVIDER })
    const guarded = join(dirname(configPathIn(userData)), 'x.txt')
    writeFileSync(guarded, 'guarded\n')

    const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
    try {
      await startTask(first.app, first.page, join(folders.real, 'ws'))
      await send(first.page, 'read x')
      await expect(first.page.getByTestId('approval-card')).toHaveCount(1)
    } finally {
      await first.app.close()
    }
    repoint(hop, dirname(guarded))

    const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
    try {
      const { page } = second
      const row = page.getByTestId('resume-row')
      await expect(row).toBeVisible()
      await expectSingleLineUnclipped(row.locator(':scope > span'))
      await expectSingleLineUnclipped(row.getByTestId('resume-continue'))
      await newChatFromSidebar(page)
      const banner = page.getByTestId('pending-banner-row')
      await expect(banner).toHaveAttribute('data-wait-kind', 'resume')
      await expectSingleLineUnclipped(banner)
      await expectSingleLineUnclipped(banner.getByTestId('pending-banner-go'))
      // Listed only: nothing resumed, nothing sent.
      expect(server.requests).toHaveLength(1)
    } finally {
      await second.app.close()
    }
  })
}

/** The external-link dialog's words, from the catalogue (StreamdownText's `translations`). */
const LINK_DIALOG: Record<Locale, { title: string; copy: string; open: string }> = {
  'zh-CN': { title: '打开这个链接？', copy: '复制链接', open: '打开链接' },
  en: { title: 'Open this link?', copy: 'Copy link', open: 'Open link' },
}

for (const locale of ['zh-CN', 'en'] as const satisfies readonly Locale[]) {
  test(`the status line, live thinking, 「展开全部」 and 「收起」, the user timestamp, reply actions and the link dialog fit at 1280x800 in ${locale} (验收 37)`, async () => {
    const LINES = 150
    const folders = makeFolderTree(`fit-02-craft-${locale}`, {
      'ws/long.txt': Array.from({ length: LINES }, (_, i) => `line ${String(i + 1)}`).join('\n'),
    })
    tree = folders
    const ws = join(folders.real, 'ws')
    const beforeAnything = deferred(),
      afterThinking = deferred(),
      afterText = deferred(),
      afterTool = deferred()
    fake = await startFakeAnthropic({
      replies: [
        {
          steps: [
            { type: 'wait', until: beforeAnything.promise },
            {
              type: 'thinking',
              thinking: ['Weighing it up. ', 'Then deciding.'],
              signature: 'sig',
            },
            { type: 'wait', until: afterThinking.promise },
            { type: 'text', text: ['See [the docs](https://example.com/docs).'] },
            { type: 'wait', until: afterText.promise },
            readCall('toolu_long', join(ws, 'long.txt')),
          ],
          delayMs: 30,
        },
        {
          steps: [
            { type: 'wait', until: afterTool.promise },
            { type: 'text', text: ['Read it.'] },
          ],
        },
      ],
    })
    const userData = makeUserDataDir(`fit-02-craft-${locale}`)
    seedConfig(userData, { locale })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await startTask(app, page, ws)
      await send(page, 'read the long file')
      const line = page.getByTestId('status-line')
      // The wait line: sent, nothing back yet (a rotating word).
      await expect(line.getByTestId('status-phrase')).toHaveText(thinkingWordPattern(locale))
      await expectSingleLineUnclipped(line)
      // The thinking group, still the reply's tail, writes the word on its own line.
      beforeAnything.resolve()
      const group = page.getByTestId('step-group')
      await expect(group).toHaveAttribute('data-state', 'running')
      await expect(group.getByTestId('step-group-word')).toHaveText(thinkingWordPattern(locale))
      await expectSingleLineUnclipped(group.getByTestId('step-group-line'))
      // Text being written has no line of its own (stream-progress §状态行).
      afterThinking.resolve()
      await expect(page.getByTestId('assistant-text')).toContainText('See')
      await expect(line).toHaveCount(0)
      // The Read ran, the next step has not come back: its group is still going and says so itself
      // (the status line steps aside); Tenon's words on its row (the verb, the object may cut).
      afterText.resolve()
      const reading = page.getByTestId('step-group').last()
      await expect(reading).toHaveAttribute('data-state', 'running')
      await expect(line).toHaveCount(0)
      await expectSingleLineUnclipped(
        reading.locator('[data-testid="tool-row-line"] span.whitespace-pre'),
      )
      afterTool.resolve()
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Read it.')
      await expect(line).toHaveCount(0)

      // Only the user keeps the timestamp. The completed reply has two icon buttons.
      const time = page.getByTestId('user-actions').getByTestId('message-time')
      await expect(page.getByTestId('message-time')).toHaveCount(1)
      await time.scrollIntoViewIfNeeded()
      await expectSingleLineUnclipped(time)
      await expect(time).toHaveAttribute('title', /\d/)
      const actions = page.getByTestId('assistant-actions')
      await expect(actions.getByRole('button')).toHaveCount(2)
      await expect(actions.getByTestId('copy-message')).toHaveAccessibleName(
        locale === 'en' ? 'Copy' : '复制',
      )
      await expect(actions.getByTestId('read-message')).toHaveAccessibleName(
        locale === 'en' ? 'Read aloud' : '朗读',
      )
      await expect(actions.locator('time')).toHaveCount(0)

      // 「展开全部（N 行）」, then 「收起」.
      const row = page.getByTestId('tool-row').first()
      await row.getByTestId('tool-row-line').click()
      const toggle = row.getByTestId('clamp-toggle')
      await expect(toggle).toHaveCount(1)
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await expectSingleLineUnclipped(toggle)
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      await expectSingleLineUnclipped(toggle)

      // The dialog before an external link: its title, its sentence and its two worded buttons.
      // (Its close button is an icon; its name is a tooltip, not text on the dialog.)
      await page.getByTestId('assistant-text').first().locator('[data-streamdown="link"]').click()
      const dialog = page.locator('[data-streamdown="link-safety-modal"]')
      await expect(dialog).toBeVisible()
      const words = LINK_DIALOG[locale]
      await expectSingleLineUnclipped(dialog.getByText(words.title, { exact: true }))
      await expectSingleLineUnclipped(dialog.locator('p'))
      await expectSingleLineUnclipped(dialog.getByRole('button', { name: words.copy }))
      await expectSingleLineUnclipped(dialog.getByRole('button', { name: words.open }))
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    } finally {
      await app.close()
    }
  })
}
