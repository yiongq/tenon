import { join } from 'node:path'
import type { Locator } from '@playwright/test'
import { deferred, startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { allowCard } from './helpers/navigation.js'
import { attachShot, openStepGroups, thinkingWordPattern } from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
import {
  bashCall,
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
 * The conversation face, second half of the first polish pass (docs/ux/components.md `Thread`,
 * `StatusLine`, `ToolRow`, `ThinkingBlock`, `UserMessage`, 正文排版): new text fading in while a reply
 * is written, the wait before the first word, a tool row that glints and then says what it did, long
 * messages that fold, a thinking block that reads as Markdown, code and tables with no height of their
 * own, a 「回到最新」 button that floats, and a wider column. Measured in the real window; the pure
 * rules (the phrase for a second, the duration words, when a body is long) are in test/renderer-*.test.ts.
 */
let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined

test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

/** Serialised into the page: the keyframes an element runs, `none` for none. */
function animationOf(el: Element): string {
  return getComputedStyle(el).animationName
}

function opacityOf(locator: Locator): Promise<string> {
  return locator.evaluate((el) => getComputedStyle(el).opacity)
}

function colourOf(locator: Locator): Promise<string> {
  return locator.evaluate((el) => getComputedStyle(el).color)
}

/** Serialised into the page: focused from the keyboard, with a ring drawn. */
function ringed(el: Element): boolean {
  return el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'
}

async function heightOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('the element has no box')
  return box.height
}

test('new text fades in while a reply is being written; a finished reply and a restored one do not', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'text', text: ['The first words of the reply. '] },
          { type: 'wait', until: hold.promise },
          { type: 'text', text: ['And the rest.'] },
        ],
        delayMs: 5,
      },
    ],
  })
  const userData = makeUserDataDir('chat-polish-fade')
  seedConfig(userData, { locale: 'en' })
  const first = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    const { page } = first
    await send(page, 'write something')
    const text = page.getByTestId('assistant-text')
    await expect(text).toContainText('The first words')
    await expect(text).toHaveAttribute('data-streaming', 'true')
    // Held mid-reply: the words that came are wrapped, and the wrapper runs an animation.
    const fresh = text.locator('[data-sd-animate]')
    await expect(fresh.first()).toBeAttached()
    expect(await fresh.first().evaluate(animationOf)).not.toBe('none')
    hold.resolve()
    await expect(text).toHaveAttribute('data-streaming', 'false')
    await expect(text).toHaveText('The first words of the reply. And the rest.')
    // Written, it is plain text again: nothing left to animate when it is rendered anew.
    await expect(fresh).toHaveCount(0)
  } finally {
    await first.app.close()
  }

  const second = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    // Replayed from the Tape: it comes in whole, with nothing fading.
    // (A restored reply may be drawn as more than one text part: the whole message is what is read.)
    const reply = second.page.locator('[data-role="assistant"]').last()
    await expect(reply).toContainText('The first words of the reply.')
    await expect(reply).toContainText('And the rest.')
    await expect(second.page.locator('[data-sd-animate]')).toHaveCount(0)
  } finally {
    await second.app.close()
  }
})

test('stream-progress 验收 3: waiting for the first word the line writes a rotating word, a new one every 8 s, counts from 8 s, and a screen reader hears 「思考中」 once', async () => {
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'wait', until: hold.promise },
          { type: 'text', text: ['Done.'] },
        ],
        delayMs: 5,
      },
    ],
  })
  const userData = makeUserDataDir('chat-polish-wait')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await send(page, '你好')
    const line = page.getByTestId('status-line')
    const phrase = line.getByTestId('status-phrase')
    const elapsed = line.getByTestId('status-elapsed')
    const words = thinkingWordPattern('zh-CN')
    await expect(phrase).toHaveText(words)
    const first = await phrase.textContent()
    // The first seconds say nothing of time.
    await expect(elapsed).toHaveCount(0)
    // From 8 s it counts, after the word, and the count is not for a screen reader.
    await expect(elapsed).toHaveText(/^\d+ 秒$/, { timeout: 12_000 })
    await expect(elapsed).toHaveAttribute('aria-hidden', 'true')
    // Every 8 s another of the 16 words, never the one before; a screen reader keeps its one word.
    await expect(phrase).not.toHaveText(first ?? '', { timeout: 12_000 })
    await expect(phrase).toHaveText(words)
    await expect(phrase).toHaveAttribute('aria-hidden', 'true')
    await expect(line.locator('.sr-only')).toHaveText('思考中…')
    hold.resolve()
    await expect(page.getByTestId('assistant-text')).toHaveText('Done.')
    await expect(line).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 13 · stream-progress 验收 20: with reduced motion both dots hold still and a group opens without animating', async () => {
  const beforeAnything = deferred()
  const afterThinking = deferred()
  fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'wait', until: beforeAnything.promise },
          { type: 'thinking', thinking: ['Weighing it up.'], signature: 'sig' },
          { type: 'wait', until: afterThinking.promise },
          { type: 'text', text: ['Done.'] },
        ],
        delayMs: 5,
      },
    ],
  })
  const userData = makeUserDataDir('chat-polish-reduced-motion')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await send(page, 'hello')
    // The wait line's dot is there, still.
    const dot = page.getByTestId('status-dot')
    await expect(dot).toBeVisible()
    expect(await dot.evaluate(animationOf)).toBe('none')
    // So is the dot of a group in progress.
    beforeAnything.resolve()
    const group = page.getByTestId('step-group')
    await expect(group).toHaveAttribute('data-state', 'running')
    const groupDot = group.getByTestId('step-group-dot')
    await expect(groupDot).toBeVisible()
    expect(await groupDot.evaluate(animationOf)).toBe('none')
    // Opened, nothing in the group animates its height or anything else.
    const progress = group.getByTestId('step-group-line')
    const rect = (await progress.boundingBox())!
    expect(rect.x - (await page.getByTestId('composer').boundingBox())!.x).toBe(20)
    expect(rect.width).toBeLessThanOrEqual(680)
    await progress.click()
    const box = group.getByTestId('step-group-box')
    await expect(box).toBeVisible()
    for (const el of [group, box]) {
      // oxlint-disable-next-line no-await-in-loop -- two elements, read one after the other
      const durations = await el.evaluate((node) =>
        getComputedStyle(node)
          .transitionDuration.split(',')
          .map((part) => part.trim()),
      )
      expect(new Set(durations)).toEqual(new Set(['0s']))
    }
    afterThinking.resolve()
    await expect(page.getByTestId('assistant-text')).toHaveText('Done.')
  } finally {
    await app.close()
  }
})

test('shell-chrome 验收 13 · a running tool row glints and has no 「进行中…」 on screen; a stopped one stops glinting', async () => {
  tree = makeFolderTree('chat-polish-running', { 'ws/keep.txt': 'keep\n' })
  fake = await startFakeAnthropic({
    replies: [callsReply(bashCall('toolu_1', 'sleep 30')), textReply('never')],
  })
  const userData = makeUserDataDir('chat-polish-running')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, join(tree.real, 'ws'))
    await send(page, 'run it')
    await allowCard(page)
    const line = page.getByTestId('tool-row-line')
    // The sentence's own span: the in-progress dot comes before it in the line.
    const label = line.locator(':scope > span').filter({ hasText: 'sleep 30' })
    await expect(label).toContainText('sleep 30')
    const rect = (await line.boundingBox())!
    expect(rect.x - (await page.getByTestId('composer').boundingBox())!.x).toBe(20)
    expect(rect.width).toBeLessThanOrEqual(680)
    // One call and nothing else, so the call's own row is the group, running: the status line
    // steps aside while a group works (§状态行).
    await expect(page.getByTestId('step-group')).toHaveAttribute('data-state', 'running')
    await expect(page.getByTestId('status-line')).toHaveCount(0)
    // The sentence itself sweeps with light; the words 「Running…」 are there for a screen reader only.
    expect(await label.evaluate(animationOf)).toBe('glint')
    const said = line.locator('.sr-only').filter({ hasText: 'Running…' })
    await expect(said).toHaveCount(1)
    expect((await said.boundingBox())?.width).toBeLessThanOrEqual(1)

    await page.getByTestId('composer-stop').click()
    await expect(page.getByTestId('status-line')).toHaveCount(0)
    await expect(page.getByText('Running…')).toHaveCount(0)
    expect(await label.evaluate(animationOf)).toBe('none')
  } finally {
    await app.close()
  }
})

test('a finished tool row says what it did, a failed one keeps its words, the chevron comes with the pointer and the details unfold', async () => {
  tree = makeFolderTree('chat-polish-done', { 'ws/a.txt': 'alpha\n' })
  const ws = join(tree.real, 'ws')
  const hold = deferred()
  fake = await startFakeAnthropic({
    replies: [
      callsReply(
        readCall('toolu_ok', join(ws, 'a.txt')),
        readCall('toolu_missing', join(ws, 'missing.txt')),
      ),
      {
        steps: [
          { type: 'wait', until: hold.promise },
          { type: 'text', text: ['Done.'] },
        ],
      },
    ],
  })
  const userData = makeUserDataDir('chat-polish-done')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, '读两个文件')
    // Both calls are one group (one line once the batch is in); its rows are there once it is opened.
    await expect(page.getByTestId('step-group-line')).toHaveCount(1)
    await attachShot(page, 'step-group-running')
    await openStepGroups(page)
    const rows = page.getByTestId('tool-row')
    await expect(rows).toHaveCount(2)
    const ok = rows.first()
    const missing = rows.nth(1)
    // Still running the Run, the first call has gone through: the sentence is in the past.
    await expect(ok.getByTestId('tool-row-line')).toHaveText(/^读取了 .*a\.txt$/)
    expect(
      await ok.getByTestId('tool-row-line').locator(':scope > span').first().evaluate(animationOf),
    ).toBe('none')
    // The one that did not go through is not 「读取了」, and says no more than before.
    await expect(missing.getByTestId('tool-row-line')).toHaveText(/^读取 .*missing\.txt/)
    // A call that did not go through ends its line in red words, not an icon (§步骤组「展开」).
    await expect(missing.getByTestId('tool-effect-marker')).toHaveText('没做成')
    await expect(ok.getByTestId('tool-effect-marker')).toHaveCount(0)

    // The chevron: always there, with the pointer away and with it (or the keyboard) on the row.
    const line = ok.getByTestId('tool-row-line')
    const chevron = ok.getByTestId('tool-row-chevron')
    await page.mouse.move(2, 2)
    expect(await opacityOf(chevron)).toBe('1')
    await line.hover()
    expect(await opacityOf(chevron)).toBe('1')
    await page.mouse.move(2, 2)
    await page.keyboard.press('Shift')
    await line.focus()
    expect(await opacityOf(chevron)).toBe('1')

    // Opening it: the chevron turns, and the details come in over a short unfold, not at once.
    await line.click()
    const details = ok.getByTestId('tool-row-details')
    await expect(details).toBeVisible()
    expect(await details.locator('xpath=..').evaluate(animationOf)).toBe('unfold')
    await expect.poll(() => chevron.evaluate((el) => getComputedStyle(el).rotate)).toBe('90deg')
    await attachShot(page, 'step-group-open-row')
    hold.resolve()
    await expect(page.getByTestId('assistant-text')).toHaveText('Done.')
    // Done, closed again: the summary line.
    await page.getByTestId('step-group-line').click()
    await expect(page.getByTestId('step-group-box')).toHaveCount(0)
    await attachShot(page, 'step-group-done')
  } finally {
    await app.close()
  }
})

test('stream-progress 验收 19: 键盘开合组与行，焦点看得见', async () => {
  tree = makeFolderTree('chat-polish-keys', { 'ws/a.txt': 'alpha\n', 'ws/b.txt': 'beta\n' })
  const ws = join(tree.real, 'ws')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(readCall('toolu_a', join(ws, 'a.txt')), readCall('toolu_b', join(ws, 'b.txt'))),
      textReply('Done.'),
    ],
  })
  const userData = makeUserDataDir('chat-polish-keys')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await startTask(app, page, ws)
    await send(page, '读两个文件')
    await expect(page.getByTestId('assistant-text')).toHaveText('Done.')
    const line = page.getByTestId('step-group-line')
    // In the Tab order, not only focusable from code.
    expect(await line.evaluate((el) => (el as HTMLElement).tabIndex)).toBe(0)
    await line.focus()
    // Enter and Space open and close the group, as a button does.
    await page.keyboard.press('Enter')
    await expect(line).toHaveAttribute('aria-expanded', 'true')
    expect(await line.evaluate(ringed)).toBe(true)
    await page.keyboard.press('Space')
    await expect(line).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    // Tab reaches the first row; the same keys open and close it.
    await page.keyboard.press('Tab')
    const row = page.getByTestId('tool-row-line').first()
    await expect(row).toBeFocused()
    expect(await row.evaluate(ringed)).toBe(true)
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('tool-row-details')).toHaveCount(1)
    await page.keyboard.press('Space')
    await expect(page.getByTestId('tool-row-details')).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('a message longer than a screen folds to 200px with 「Show more」; a short one has nothing to open', async () => {
  fake = await startFakeAnthropic({ chunks: ['ok'], delayMs: 5 })
  const userData = makeUserDataDir('chat-polish-long')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    const long = Array.from(
      { length: 60 },
      (_, i) => `Line ${String(i + 1)} of a long message, with enough words in it to wrap.`,
    ).join(' ')
    await send(page, long)
    await expect(page.getByTestId('assistant-text')).toHaveText('ok')
    const body = page.getByTestId('user-message-body')
    const toggle = page.getByTestId('more-toggle')
    await expect(body).toHaveAttribute('data-clipped', 'true')
    expect(await heightOf(body)).toBeLessThanOrEqual(200.5)
    // It fades out at its foot, and the way to the rest is a button that says whether it is open.
    expect(await body.evaluate((el) => getComputedStyle(el).maskImage)).not.toBe('none')
    await expect(toggle).toHaveText('Show more')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await toggle.click()
    await expect(body).toHaveAttribute('data-clipped', 'false')
    await expect(toggle).toHaveText('Show less')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(await heightOf(body)).toBeGreaterThan(300)
    expect(await body.evaluate((el) => getComputedStyle(el).maskImage)).toBe('none')

    await toggle.click()
    await expect(body).toHaveAttribute('data-clipped', 'true')
    // A click on a control in the part that is shown does not open it.
    await body.evaluate((el) => {
      const near = document.createElement('button')
      near.textContent = 'near'
      near.dataset.testid = 'probe-near'
      el.firstElementChild?.prepend(near)
    })
    await page.getByTestId('probe-near').click()
    await expect(body).toHaveAttribute('data-clipped', 'true')
    // Keyboard focus landing in the folded part opens it: a focused control must not be out of sight.
    // Shift+Tab from the toggle goes back to the last control in the body, which is the far one.
    await body.evaluate((el) => {
      const far = document.createElement('button')
      far.textContent = 'far'
      el.firstElementChild?.append(far)
    })
    await toggle.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(body).toHaveAttribute('data-clipped', 'false')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')

    // A second, short message: no fold, no button of its own.
    await send(page, 'and a short one')
    await expect(page.getByTestId('user-message')).toHaveCount(2)
    await expect(page.getByTestId('assistant-text')).toHaveCount(2)
    await expect(page.getByTestId('more-toggle')).toHaveCount(1)
    await expect(page.getByTestId('user-message-body').last()).toHaveAttribute(
      'data-clipped',
      'false',
    )
  } finally {
    await app.close()
  }
})

test('the open text of a thinking block is Markdown, muted, without images, and a long one folds', async () => {
  const thought = [
    '**Plan** first.\n\n',
    ...Array.from({ length: 30 }, (_, i) => `- step ${String(i + 1)} of the plan\n`),
    '\n![blocked](https://example.com/x.png)\n',
  ]
  fake = await startFakeAnthropic({
    replies: [
      {
        steps: [
          { type: 'thinking', thinking: thought, signature: 'sig-chat-polish' },
          { type: 'text', text: ['Answer.'] },
        ],
        delayMs: 2,
      },
    ],
  })
  const userData = makeUserDataDir('chat-polish-thinking')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await send(page, 'think about it')
    await expect(page.getByTestId('assistant-text')).toHaveText('Answer.')
    // The thinking is a group of its own: opened, one row whose text opens on a click.
    await openStepGroups(page)
    await page.getByTestId('thinking-toggle').click()
    const text = page.getByTestId('thinking-text')
    await expect(text.locator('[data-streamdown="strong"]')).toHaveText('Plan')
    await expect(text.locator('li')).toHaveCount(30)
    await expect(text).not.toContainText('**')
    // Images are still not drawn, here as in a reply.
    await expect(text.locator('img')).toHaveCount(0)
    // Quieter than the reply it belongs to.
    const colours = {
      thought: await colourOf(text.locator('p').first()),
      reply: await colourOf(page.getByTestId('assistant-text').locator('p').first()),
    }
    expect(colours.thought).not.toBe(colours.reply)

    // Longer than 200px: folded, with the same button as a long message.
    await expect(text).toHaveAttribute('data-clipped', 'true')
    expect(await heightOf(text)).toBeLessThanOrEqual(200.5)
    const more = page.getByTestId('more-toggle')
    await expect(more).toHaveText('Show more')
    await more.click()
    await expect(text).toHaveAttribute('data-clipped', 'false')
    await expect(more).toHaveText('Show less')
    expect(await heightOf(text)).toBeGreaterThan(300)
  } finally {
    await app.close()
  }
})

test('a code block and a table take the height they need and scroll only sideways', async () => {
  const code = Array.from({ length: 60 }, (_, i) => `const line${String(i)} = ${String(i)}`).join(
    '\n',
  )
  const rows = Array.from({ length: 30 }, (_, i) => `| row ${String(i)} | ${String(i)} |\n`)
  fake = await startFakeAnthropic({
    replies: [
      textReply('```ts\n', `${code}\n`, '```\n\n| Name | Value |\n| --- | --- |\n', ...rows),
    ],
  })
  const userData = makeUserDataDir('chat-polish-height')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(fake.baseURL) })
  try {
    await send(page, 'show the code and a table')
    const text = page.getByTestId('assistant-text')
    await expect(text).toHaveAttribute('data-streaming', 'false')
    // The highlighter swaps the block's element in once it has loaded; read the one that stays.
    const body = text.locator('[data-streamdown="code-block-body"]')
    await expect(body).toHaveCSS('max-height', 'none')
    const block = await body.evaluate((el) => ({
      maxHeight: getComputedStyle(el).maxHeight,
      height: el.getBoundingClientRect().height,
      hidden: el.scrollHeight - el.clientHeight,
    }))
    // Sixty lines are all there: past the old 400px, with nothing left to scroll to inside.
    expect(block.maxHeight).toBe('none')
    expect(block.height).toBeGreaterThan(400)
    expect(block.hidden).toBeLessThanOrEqual(1)

    const table = await text.locator('[data-streamdown="table-wrapper"]').evaluate((el) => {
      const scrollers = [el, ...el.querySelectorAll('*')].filter((node) => {
        const style = getComputedStyle(node)
        return style.overflowY === 'auto' || style.overflowY === 'scroll'
      })
      return {
        height: el.getBoundingClientRect().height,
        verticallyScrolled: scrollers.filter((node) => node.scrollHeight - node.clientHeight > 1)
          .length,
        capped: [el, ...el.querySelectorAll('*')].filter(
          (node) => getComputedStyle(node).maxHeight === '300px',
        ).length,
      }
    })
    expect(table.height).toBeGreaterThan(300)
    expect(table.verticallyScrolled).toBe(0)
    expect(table.capped).toBe(0)
  } finally {
    await app.close()
  }
})

test('「回到最新」 floats over the thread as a round button past 200px from the end, and takes no room', async () => {
  const reply = Array.from({ length: 40 }, (_, i) => `Paragraph ${String(i + 1)}.`).join('\n\n')
  fake = await startFakeAnthropic({ replies: [textReply(reply)] })
  const userData = makeUserDataDir('chat-polish-pill')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({
    userData,
    env: providerEnv(fake.baseURL),
    contentSize: { width: 1280, height: 700 },
  })
  try {
    await send(page, 'a long answer')
    await expect(page.getByTestId('assistant-text')).toContainText('Paragraph 40.')
    const viewport = page.getByTestId('thread-viewport')
    const pill = page.getByTestId('scroll-to-bottom')
    const toEnd = (): Promise<number> =>
      viewport.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)
    const scrollUp = (by: number): Promise<void> =>
      viewport.evaluate((el, away) => {
        el.scrollTo({ top: el.scrollHeight - el.clientHeight - away })
      }, by)
    const boxes = async () => ({
      thread: await viewport.boundingBox(),
      composer: await page.getByTestId('composer').boundingBox(),
    })

    // At the end it is not there: neither seen nor reachable.
    await expect.poll(toEnd).toBeLessThanOrEqual(2)
    await expect(pill).toBeDisabled()
    await expect(pill).toBeHidden()
    const atEnd = await boxes()

    // Well up is somewhere else; coming back to a little way up is still reading the end.
    await scrollUp(250)
    await expect(pill).toBeVisible()
    await expect(pill).toBeEnabled()
    await scrollUp(150)
    await expect(pill).toBeHidden()
    await scrollUp(250)
    await expect(pill).toBeVisible()
    await expect(pill).toBeEnabled()
    const away = await boxes()
    // It took no room: the thread above and the box below are where they were without it.
    expect(away).toEqual(atEnd)

    // Round, centred on the message box, above its top edge, and named for a screen reader.
    const round = (await pill.boundingBox())!
    const composer = away.composer!
    expect(Math.abs(round.width - round.height)).toBeLessThan(1)
    expect(Math.abs(round.x + round.width / 2 - (composer.x + composer.width / 2))).toBeLessThan(1)
    expect(round.y + round.height).toBeLessThanOrEqual(composer.y)
    await expect(page.getByRole('button', { name: 'Jump to latest' })).toBeVisible()
    await pill.hover()
    await expect(page.getByRole('tooltip')).toHaveText('Jump to latest')

    // Pressed, it goes to the end and goes away.
    await pill.click()
    await expect.poll(toEnd).toBeLessThanOrEqual(2)
    await expect(pill).toBeHidden()
  } finally {
    await app.close()
  }
})

test('the thread and the message box share one column, 768px wide', async () => {
  fake = await startFakeAnthropic({ chunks: ['A reply.'], delayMs: 5 })
  const userData = makeUserDataDir('chat-polish-column')
  seedConfig(userData, { locale: 'en' })
  const { app, page } = await launchTenon({
    userData,
    env: providerEnv(fake.baseURL),
    contentSize: { width: 1400, height: 800 },
  })
  try {
    await send(page, 'a question')
    await expect(page.getByTestId('assistant-text')).toHaveText('A reply.')
    const reply = (await page.getByTestId('assistant-message').boundingBox())!
    const composer = (await page.getByTestId('composer').boundingBox())!
    expect(Math.abs(reply.width - 768)).toBeLessThan(1)
    expect(Math.abs(composer.width - 768)).toBeLessThan(1)
    expect(Math.abs(reply.x - composer.x)).toBeLessThan(1)
  } finally {
    await app.close()
  }
})
