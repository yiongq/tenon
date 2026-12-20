import { dirname, join } from 'node:path'
import { writeFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { configPathIn, launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { PAST_CLICK_GUARD_MS } from './helpers/navigation.js'
import { answeredLine, openStepGroups } from './helpers/steps.js'
import { expect, test } from './helpers/test.js'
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
 * stream-progress 验收 11: a conversation drawn live and redrawn from `session.messages` after a
 * restart has the same groups, summaries, row sentences, receipts and answered lines. It holds a
 * group across three replies (a read, a read allowed on its card, a read blocked), then a second
 * round's group. Nothing of the spec's listed exceptions is in it: no thinking, no 「继续」, no
 * 「call, text, call」 reply, no Run cut short, no subtask, a task session.
 */

let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined
test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

interface Drawn {
  readonly groups: readonly {
    readonly state: string | null
    readonly line: string
    readonly receipts: readonly string[]
    readonly rows: readonly string[]
  }[]
  readonly answered: readonly (readonly string[])[]
  readonly summaries: readonly string[]
}

/** What the thread shows of its groups, every group opened and each row opened in turn. */
async function drawn(page: Page): Promise<Drawn> {
  await openStepGroups(page)
  const groups = await page.getByTestId('step-group').evaluateAll((elements) =>
    elements.map((group) => ({
      state: group.getAttribute('data-state'),
      line: group.querySelector('[data-testid="step-group-line"]')?.textContent ?? '',
      receipts: [...group.querySelectorAll('[data-testid="blocked-notice"]')].map(
        (receipt) => receipt.textContent ?? '',
      ),
      rows: [...group.querySelectorAll('[data-testid="tool-row-line"]')].map(
        (row) => row.textContent ?? '',
      ),
    })),
  )
  const answered: string[][] = []
  for (const row of await page.getByTestId('tool-row').all()) {
    const button = row.getByTestId('tool-row-line')
    // Settle scrolling and focus before pressing the button: focusing a row near the viewport edge
    // can move it between pointerdown and pointerup.
    // oxlint-disable-next-line no-await-in-loop -- prepare each row before clicking it
    await button.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    // oxlint-disable-next-line no-await-in-loop -- the row can move when it first takes focus
    await button.focus()
    // oxlint-disable-next-line no-await-in-loop -- one row open at a time (§步骤组「一次只开一行」)
    const line = await answeredLine(row)
    // An open row shifts the rows below it until its details finish unfolding.
    // oxlint-disable-next-line no-await-in-loop -- settle this row before clicking the next one
    await row.evaluate(async (element) => {
      const unfolding = element
        .getAnimations({ subtree: true })
        .filter(
          (animation) => animation instanceof CSSAnimation && animation.animationName === 'unfold',
        )
      await Promise.allSettled(unfolding.map((animation) => animation.finished))
    })
    // oxlint-disable-next-line no-await-in-loop -- read the answer while this row is open
    answered.push(await line.allTextContents())
  }
  const summaries = await page.getByTestId('turn-summary').allTextContents()
  return { groups, answered, summaries }
}

test('stream-progress 验收 11: a group across three replies, an allow and a block, redrawn after a restart, is drawn as it was live', async () => {
  tree = makeFolderTree('redraw-groups', {
    'ws/a.txt': 'alpha\n',
    'ws/b.txt': 'bravo\n',
    'outside/x.txt': 'x-ray\n',
  })
  const ws = join(tree.real, 'ws')
  const outside = join(tree.real, 'outside', 'x.txt')
  const userData = makeUserDataDir('redraw-groups')
  seedConfig(userData, { locale: 'en' })
  // A file beside the profile's own files: protected, so its Read is blocked with a receipt.
  const note = join(dirname(configPathIn(userData)), 'note.txt')
  writeFileSync(note, 'PROFILE-NOTE\n')
  fake = await startFakeAnthropic({
    replies: [
      callsReply(readCall('toolu_a', join(ws, 'a.txt'))),
      callsReply(readCall('toolu_x', outside)),
      callsReply(readCall('toolu_note', note)),
      textReply('Half ', 'done.'),
      callsReply(readCall('toolu_a2', join(ws, 'a.txt'))),
      callsReply(readCall('toolu_b', join(ws, 'b.txt'))),
      textReply('All ', 'done.'),
    ],
  })
  const server = fake

  const first = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  let live: Drawn
  try {
    const { app, page } = first
    await startTask(app, page, ws)
    await send(page, 'read around')
    const card = page.getByTestId('approval-card')
    await expect(card).toHaveCount(1)
    await page.waitForTimeout(PAST_CLICK_GUARD_MS)
    await card.getByTestId('approval-allow').click()
    await expect(page.getByTestId('assistant-text').last()).toHaveText('Half done.')
    await send(page, 'and search')
    await expect(page.getByTestId('assistant-text').last()).toHaveText('All done.')
    live = await drawn(page)
    // What is being compared is there: two groups, the first over three replies with its receipt
    // and its answered line.
    expect(live.groups).toHaveLength(2)
    expect(live.groups[0]?.rows).toHaveLength(3)
    expect(live.groups[0]?.receipts).toHaveLength(1)
    expect(live.groups.map((group) => group.state)).toEqual(['done', 'done'])
    expect(live.answered.flat()).toHaveLength(1)
    expect(server.unscripted).toBe(0)
  } finally {
    await first.app.close()
  }

  const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { page } = second
    await expect(page.getByTestId('assistant-text').last()).toHaveText('All done.')
    expect(await drawn(page)).toEqual(live)
  } finally {
    await second.app.close()
  }
})
