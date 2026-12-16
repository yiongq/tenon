import { expectChangeArrow } from './helpers/approval-look.js'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import type { Locale } from './helpers/launch.js'
import { PAST_CLICK_GUARD_MS, newChatFromSidebar } from './helpers/navigation.js'
import { answeredLine, attachShot, openStepGroups } from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
import { expectSingleLineUnclipped, expectWrappedUnclipped } from './helpers/text-fit.js'
import {
  bashCall,
  callsReply,
  editCall,
  makeFolderTree,
  providerEnv,
  readCall,
  send,
  startTask,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

/**
 * 00 acceptance 12's bilingual 「不换行不截断」 regression, over what step 20 added (spec 02 §界面范围:
 * 新组件的界面文字纳入回归; plan step 20: 旧 223): the approval card, the model menu, the failure card,
 * the blocked notice and the pending banner — and, on the same launch, the composer's hint and stop,
 * the queued bubble and the leave dialog. Object lines (paths, commands, URLs) are content and may
 * wrap (E4), so every element measured here is one that holds interface words only.
 */
let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

/** A model row's two lines: the name, then its purpose or mark (with a host where required). */
const ROW_NAME = '[data-testid^="model-row-"] > span:last-child > span:first-child'
const ROW_LINE = '[data-testid^="model-row-"] > span:last-child > span:last-child'

for (const locale of ['zh-CN', 'en'] as const satisfies readonly Locale[]) {
  // The longest en lines — 「Balanced speed and capability · This computer」 (claude-sonnet-5-5) and
  // 「Needs 30-day data retention turned on for your organization or workspace · This computer」
  // (claude-fable-5-1) — are the ones that wrapped while the popup kept its trigger's width; it
  // grows to its rows now.
  test(`presentation-r1 验收 9、claude-5-5-models 验收 9: every model row’s second line and destination tooltip fit in the model menu in ${locale} (旧 223)`, async () => {
    const userData = makeUserDataDir(`fit-02-menu-${locale}`)
    seedConfig(userData, { locale })
    fake = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await page.getByTestId('model-menu-trigger').click()
      const menu = page.getByTestId('model-menu')
      await expect(menu).toBeVisible()
      // Anthropic's four main rows and Ollama's one.
      await expectSingleLineUnclipped(menu.locator(ROW_NAME), 5)
      await expectSingleLineUnclipped(menu.locator(ROW_LINE), 5)
      const rows = menu.locator('[data-testid^="model-row-"]')
      for (const row of await rows.all()) {
        // oxlint-disable-next-line no-await-in-loop -- measure each highlighted row's own tooltip
        await row.hover()
        const tooltip = page.getByTestId('model-row-host-tooltip').and(page.locator('[data-open]'))
        // oxlint-disable-next-line no-await-in-loop -- each row names its own destination
        const rowId = await row.getAttribute('data-testid')
        // oxlint-disable-next-line no-await-in-loop -- wait for this row's description before measuring
        await expect(tooltip).toHaveText(
          rowId?.includes('ollama')
            ? locale === 'en'
              ? 'Stays on this computer'
              : '留在这台电脑上'
            : locale === 'en'
              ? 'Sends to api.anthropic.com'
              : '发往 api.anthropic.com',
        )
        // oxlint-disable-next-line no-await-in-loop -- one visible tooltip at a time
        await expectSingleLineUnclipped(tooltip)
      }
    } finally {
      await app.close()
    }
  })

  test(`list-and-model-menu 验收 14: model lines, destination and both effort tags fit in ${locale}`, async () => {
    const userData = makeUserDataDir(`fit-02-effort-${locale}`)
    seedConfig(userData, { locale, provider: { id: 'zhipu', modelId: 'glm-5.3' } })
    const { app, page } = await launchTenon({
      userData,
      env: { ANTHROPIC_API_KEY: 'e2e-anthropic-key', ZHIPU_API_KEY: 'e2e-zhipu-key' },
    })
    try {
      const menu = page.getByTestId('model-menu')
      const levels = page.getByTestId('model-effort-levels')
      const verify = async (width: number, height: number, colorScheme: 'light' | 'dark') => {
        await page.setViewportSize({ width, height })
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await page.getByTestId('model-menu-trigger').click()
        await expect(menu).toBeVisible()
        if (locale === 'en') expect((await menu.boundingBox())!.width).toBeGreaterThan(311)
        await expectSingleLineUnclipped(menu.locator(ROW_NAME), 8)
        await expectSingleLineUnclipped(menu.locator(ROW_LINE), 8)
        await page.getByTestId('model-row-zhipu-glm-5.3').hover()
        const tooltip = page.getByTestId('model-row-host-tooltip').and(page.locator('[data-open]'))
        await expect(tooltip).toHaveText(
          locale === 'en' ? 'Sends to open.bigmodel.cn' : '发往 open.bigmodel.cn',
        )
        await expectSingleLineUnclipped(tooltip)
        await page.getByTestId('model-effort').hover()
        await expect(levels).toBeVisible()
        await expectWrappedUnclipped(levels.getByTestId('model-effort-note'))
        const max = levels.getByTestId('model-effort-max')
        await expect(max).toBeChecked()
        await expectSingleLineUnclipped(max.getByTestId('model-effort-name'))
        await expectSingleLineUnclipped(max.getByTestId('model-effort-default'))
        await expectSingleLineUnclipped(max.getByTestId('model-effort-highest'))
        await page.keyboard.press('Escape')
        await expect(levels).toBeHidden()
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
      }
      await verify(1280, 800, 'light')
      await verify(1280, 800, 'dark')
      await verify(800, 520, 'light')
      await verify(800, 520, 'dark')
    } finally {
      await app.close()
    }
  })

  test(`presentation-r1 验收 5: step 20’s components and one-line receipts fit at 1280x800 in ${locale} (旧 223)`, async () => {
    const folders = makeFolderTree(`fit-02-${locale}`, {
      'ws/a.txt': 'alpha\n',
      'outside/one.txt': 'one\n',
      'outside/two.txt': 'two\n',
    })
    tree = folders
    const ws = join(folders.real, 'ws')
    const userData = makeUserDataDir(`fit-02-${locale}`)
    seedConfig(userData, { locale })
    // A file in the profile directory, which no Read may reach (D2): a BlockedNotice.
    const guarded = join(dirname(configPathIn(userData)), 'guarded.txt')
    writeFileSync(guarded, 'guarded\n')
    const hold = deferred()
    fake = await startFakeAnthropic({
      replies: [
        callsReply(readCall('toolu_one', join(folders.real, 'outside', 'one.txt'))),
        callsReply(
          readCall('toolu_guarded', guarded),
          readCall('toolu_two', join(folders.real, 'outside', 'two.txt')),
        ),
        {
          steps: [
            { type: 'text', text: 'Working' },
            { type: 'wait', until: hold.promise },
          ],
          delayMs: 5,
        },
      ],
    })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await expect(page.locator('html')).toHaveAttribute('lang', locale)

      // Session A waits on a card; from session B the banner lists it.
      await startTask(app, page, ws)
      await send(page, 'read one')
      await expect(page.getByTestId('approval-card')).toHaveCount(1)
      await newChatFromSidebar(page)
      const banner = page.getByTestId('pending-banner-row')
      await expect(banner).toHaveCount(1)
      await expectSingleLineUnclipped(banner)
      await expectSingleLineUnclipped(page.getByTestId('pending-banner-go'))

      // Session B: a blocked call, then a card of its own; the receipt hangs under the group's line.
      await startTask(app, page, ws)
      await send(page, 'read guarded and two')
      const card = page.getByTestId('approval-card')
      await expect(card).toHaveCount(1)
      await attachShot(page, `step-group-waiting-${locale}`)
      const notice = page.getByTestId('blocked-notice')
      await expect(notice).toHaveAttribute('data-source', 'protected')
      // The single receipt line contains only interface words.
      await expect(notice.locator('p')).toHaveCount(1)
      await expectSingleLineUnclipped(notice.locator('p'))
      for (const part of ['approval-title', 'approval-undo', 'approval-deny', 'approval-allow']) {
        // oxlint-disable-next-line no-await-in-loop -- one element at a time, so a failure names it
        await expectSingleLineUnclipped(card.getByTestId(part))
      }
      await expectSingleLineUnclipped(page.getByTestId('composer-pending-hint'))
      // An icon, not a word: nothing to wrap, but it has its name and no text of its own.
      await expect(page.getByTestId('composer-stop')).toHaveAccessibleName(
        locale === 'zh-CN' ? '停止' : 'Stop',
      )

      // The model menu while a card waits: the next-message label, each group's label, each row's
      // model name (the other layout case measures the purpose lines) and remaining controls.
      // Measure text spans independently of the icons in the same rows.
      await page.getByTestId('model-menu-trigger').click()
      const menu = page.getByTestId('model-menu')
      await expect(menu).toBeVisible()
      await expectSingleLineUnclipped(menu.getByTestId('model-next-message'))
      await expectSingleLineUnclipped(
        menu.locator('[data-testid^="model-group-"] > :first-child'),
        2,
      )
      await expectSingleLineUnclipped(menu.locator(ROW_NAME), 3)
      await expectSingleLineUnclipped(menu.getByTestId('model-unconfigured-zhipu'))
      await expectSingleLineUnclipped(menu.getByTestId('model-effort'))
      await expectSingleLineUnclipped(menu.getByTestId('model-more'))
      await expectSingleLineUnclipped(menu.getByTestId('model-manage'))
      const effort = page.getByTestId('model-effort')
      await expect(effort.getByTestId('model-effort-current')).toHaveText(
        locale === 'en' ? 'Medium' : '中',
      )
      await effort.hover()
      const levels = page.getByTestId('model-effort-levels')
      const note = levels.getByTestId('model-effort-note')
      await expect(note).toHaveText(
        locale === 'en'
          ? 'Higher effort means more thorough thinking, slower responses, and faster quota use.'
          : '强度越高想得越细，但回得更慢，额度也用得更快。',
      )
      await expect(levels.getByTestId('model-next-message-cache')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(levels).toBeHidden()
      // Esc in the menu closes the menu; it is not the thread's stop, which would cancel the card.
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
      await page.waitForTimeout(300)
      await expect(card).toHaveCount(1)

      // Declined: the single collapsed feedback line.
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-deny').click()
      // The answer is in the denied call's details: the group is done, so open it, then the row.
      // The denied call is this session's last row (session A's card still waits elsewhere).
      await openStepGroups(page)
      const answered = await answeredLine(page.getByTestId('tool-row').last())
      await expect(answered).toHaveAttribute('data-outcome', 'denied')
      await expectSingleLineUnclipped(answered.locator('span').first())
      await expect(answered).toHaveText(
        locale === 'en' ? 'Denied · this round stops here' : '已拒绝 · 这一轮到此为止',
      )
      await expect(page.getByTestId('failure-card')).toHaveCount(0)

      // A Run in progress: a queued bubble's row of actions, and the leave dialog.
      await send(page, 'long one')
      await expect(page.getByTestId('assistant-text').last()).toHaveText('Working')
      await send(page, 'queued one')
      const bubble = page.getByTestId('queued-bubble')
      await expect(bubble).toHaveCount(1)
      for (const part of ['queued-label', 'queued-withdraw', 'queued-edit', 'queued-send-now']) {
        // oxlint-disable-next-line no-await-in-loop -- one element at a time, so a failure names it
        await expectSingleLineUnclipped(bubble.getByTestId(part))
      }
      await newChatFromSidebar(page)
      const dialog = page.getByTestId('leave-run')
      await expect(dialog).toBeVisible()
      await expectSingleLineUnclipped(dialog.getByRole('heading'))
      await expectSingleLineUnclipped(dialog.getByTestId('leave-stay'))
      await expectSingleLineUnclipped(dialog.getByTestId('leave-stop'))
      await dialog.getByTestId('leave-stop').click()
      await expect(page.getByTestId('thread-empty')).toBeVisible()
    } finally {
      hold.resolve()
      await app.close()
    }
  })

  test(`presentation-r1 验收 1: step 22’s write and irreversible cards fit at 1280x800 in ${locale} (旧 223)`, async () => {
    const folders = makeFolderTree(`fit-22-${locale}`, { 'ws/a.txt': 'alpha\n' })
    tree = folders
    const ws = join(folders.real, 'ws')
    const userData = makeUserDataDir(`fit-22-${locale}`)
    seedConfig(userData, { locale })
    fake = await startFakeAnthropic({
      replies: [
        callsReply(
          editCall('toolu_edit', join(ws, 'a.txt'), 'alpha', 'beta', { replace_all: true }),
        ),
        callsReply(bashCall('toolu_rm', 'rm a.txt')),
      ],
    })
    const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
    try {
      await startTask(app, page, ws)
      const card = page.getByTestId('approval-card')

      // A write card, its change open: the toggle, the two labels and the replace_all note.
      await send(page, 'edit a')
      await expect(card).toHaveCount(1)
      await expectChangeArrow(card, locale, false)
      await card.getByTestId('approval-change-toggle').click()
      await expectChangeArrow(card, locale, true)
      await expect(card.getByTestId('approval-change-label')).toHaveCount(2)
      await expectSingleLineUnclipped(card.getByTestId('approval-change-label'), 2)
      for (const part of [
        'approval-title',
        'approval-change-note',
        'approval-undo',
        'approval-deny',
        'approval-allow',
      ]) {
        // oxlint-disable-next-line no-await-in-loop -- one element at a time, so a failure names it
        await expectSingleLineUnclipped(card.getByTestId(part))
      }
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-deny').click()
      await expect(page.getByTestId('failure-card')).toHaveCount(0)
      await expectSingleLineUnclipped(await answeredLine(page.getByTestId('tool-row').last()))

      // An irreversible card: its own sentence, 「拒绝 ⏎ Esc」 and 「允许（只这一次）」. Denied, nothing runs.
      await send(page, 'delete a')
      await expect(card).toHaveCount(1)
      await expect(card.getByTestId('approval-irreversible')).toHaveCount(1)
      for (const part of [
        'approval-title',
        'approval-irreversible',
        'approval-deny',
        'approval-allow',
      ]) {
        // oxlint-disable-next-line no-await-in-loop -- one element at a time, so a failure names it
        await expectSingleLineUnclipped(card.getByTestId(part))
      }
      await page.waitForTimeout(PAST_CLICK_GUARD_MS)
      await card.getByTestId('approval-deny').click()
      await expect(page.getByTestId('failure-card')).toHaveCount(0)
      await expectSingleLineUnclipped(await answeredLine(page.getByTestId('tool-row').last()))
    } finally {
      await app.close()
    }
  })
}
