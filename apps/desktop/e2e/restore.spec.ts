import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ipcResultSchema, sessionLatest, snapshotRounds } from '@tenon-app/contracts'
import type { ElectronApplication, Locator, Page } from '@playwright/test'
import { startFakeAnthropic } from '../test/support/fake-anthropic.js'
import type { FakeAnthropic } from '../test/support/fake-anthropic.js'
import { launchTenon, makeUserDataDir, seedConfig } from './helpers/launch.js'
import { allowCard, COUNT_ROUTES, routeCalls } from './helpers/navigation.js'
import { heldRouteArrived, holdRoute, quietRouteCalls } from './helpers/sessions.js'
import { named, tapeFacts } from './helpers/tape.js'
import { expect, test } from './helpers/test.js'
import {
  callsReply,
  deleteCall,
  makeFolderTree,
  providerEnv,
  send,
  startTask,
  textReply,
  waitingApproval,
  writeCall,
} from './helpers/tools.js'
import type { FolderTree } from './helpers/tools.js'

let fake: FakeAnthropic | undefined
let tree: FolderTree | undefined
test.afterEach(async () => {
  await fake?.close()
  fake = undefined
  tree?.dispose()
  tree = undefined
})

const ORIGINAL = 'original bytes\r\n原来的第二行\n'
const CHANGED = 'changed by Write\n改过的内容\n'
const WRITTEN = '文件修改完成。'
const DELETED = '文件删除完成。'

/** Disposable Git repository in a temporary folder; no global Git settings, hooks or signing affect this fixture. */
function repository(tag: string) {
  const folders = makeFolderTree(tag, { 'workspace/notes.txt': ORIGINAL })
  tree = folders
  const workspace = join(folders.real, 'workspace')
  const file = join(workspace, 'notes.txt')
  chmodSync(file, 0o600)
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'core.autocrlf=false',
        '-c',
        'core.filemode=true',
        '-c',
        'user.name=Tenon E2E',
        '-c',
        'user.email=e2e@example.invalid',
        ...args,
      ],
      {
        cwd: workspace,
        env: {
          PATH: process.env['PATH'],
          HOME: folders.real,
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_CONFIG_GLOBAL: '/dev/null',
          GIT_TERMINAL_PROMPT: '0',
        },
        encoding: 'utf8',
      },
    )
  git('init', '--quiet', '--initial-branch=main')
  git('add', '--', 'notes.txt')
  git('commit', '--quiet', '-m', 'Original file')
  expect(git('status', '--porcelain')).toBe('')
  expect(existsSync(file)).toBe(true)
  const before = readFileSync(file)
  const mode = statSync(file).mode & 0o777
  expect(mode).toBe(0o600)
  return { workspace, file, before, mode, git }
}

function expectFile(file: string, bytes: Buffer, mode?: number) {
  expect(existsSync(file)).toBe(true)
  expect(readFileSync(file)).toEqual(bytes)
  expect(statSync(file).isFile()).toBe(true)
  if (mode !== undefined) expect(statSync(file).mode & 0o777).toBe(mode)
}

/** The only approval: its snapshot promise is checked before the existing click guard is crossed. */
async function approveSnapshot(page: Page, file: string) {
  const card = page.getByTestId('approval-card')
  await expect(card).toHaveCount(1)
  await expect(card.getByTestId('approval-undo')).toHaveText('有快照，这一轮可以一键还原。')
  const pending = await waitingApproval(page)
  expect(pending.card.target).toEqual({ type: 'path', path: file })
  await allowCard(page)
  return pending.card.sessionId
}

/** Scope the summary to the ending assistant message, not merely somewhere in the transcript. */
async function settlement(page: Page, reply: string, count: string): Promise<Locator> {
  const message = page.getByTestId('assistant-message').filter({
    has: page.getByTestId('assistant-text').filter({ hasText: reply }),
  })
  await expect(message).toHaveCount(1)
  await expect(message.getByTestId('assistant-text')).toHaveText(reply)
  await expect(page.getByTestId('turn-summary')).toHaveCount(1)
  const summary = message.getByTestId('turn-summary')
  await expect(summary).toContainText(count)
  await expect(summary.getByRole('button', { name: '可还原', exact: true })).toBeVisible()
  expect(
    await message.evaluate((element) => {
      const text = element.querySelector('[data-testid="assistant-text"]')!
      const end = element.querySelector('[data-testid="turn-summary"]')!
      return Boolean(text.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING)
    }),
  ).toBe(true)
  await expect(page.getByTestId('approval-card')).toHaveCount(0)
  return summary
}

async function restoreFile(page: Page, summary: Locator, file: string) {
  await summary.getByRole('button', { name: '可还原', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '还原这一轮的文件改动' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: '将还原 1 个', exact: true })).toBeVisible()
  const item = dialog.getByRole('listitem')
  await expect(item).toHaveCount(1)
  await expect(item.locator('[data-slot="path-text"]')).toHaveText(file)
  await expect(item.getByText('还原', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: '将跳过 0 个', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '确认还原', exact: true }).click()
  await expectResult(dialog)
  await expect(page.getByTestId('approval-card')).toHaveCount(0)
}

/** Read-only verification of D63's anchor; it never creates a round or asks for a restore. */
async function ending(page: Page, sessionId: string) {
  const result = ipcResultSchema(snapshotRounds.response).parse(
    await page.evaluate(
      (id) => window.tenon.invoke('snapshot.rounds', { sessionId: id }),
      sessionId,
    ),
  )
  if (!result.ok || !result.data.ok) throw new Error('Cannot read snapshot rounds')
  expect(result.data.rounds).toHaveLength(1)
  const round = result.data.rounds[0]!
  expect(round.canRestore).toBe(true)
  expect(round.endMessageId).not.toBeNull()
  const latest = ipcResultSchema(sessionLatest.response).parse(
    await page.evaluate(() => window.tenon.invoke('session.latest', { limit: 50 })),
  )
  if (!latest.ok || latest.data === null) throw new Error('Missing stored conversation')
  expect(latest.data.sessionId).toBe(sessionId)
  const last = latest.data.messages.at(-1)!
  expect(last.messageId).toBe(round.endMessageId)
  expect(last.role).toBe('assistant')
  expect(last.content).toEqual([{ type: 'text', text: WRITTEN }])
  return { roundRunId: round.roundRunId, endMessageId: round.endMessageId }
}

async function writeAndRestore(restart: boolean) {
  const tag = restart ? 'restore-history' : 'restore-write'
  const repo = repository(tag)
  fake = await startFakeAnthropic({
    replies: [callsReply(writeCall('toolu_write', repo.file, CHANGED)), textReply(WRITTEN)],
  })
  const server = fake
  const userData = makeUserDataDir(tag)
  seedConfig(userData, { locale: 'zh-CN' })
  const first = await launchTenon({
    userData,
    env: { ...providerEnv(server.baseURL), ...COUNT_ROUTES },
  })
  let sessionId: string
  let anchor: Awaited<ReturnType<typeof ending>>
  try {
    const { app, page } = first
    await startTask(app, page, repo.workspace)
    // No preparatory round or tree-status wait: warming file copies must honour the card.
    await send(page, '修改 notes.txt')
    expectFile(repo.file, repo.before, repo.mode)
    sessionId = await approveSnapshot(page, repo.file)
    const summary = await settlement(page, WRITTEN, '改了 1 个文件')
    expectFile(repo.file, Buffer.from(CHANGED))
    expect(repo.git('status', '--porcelain')).toBe(' M notes.txt\n')
    expect(server.requests).toHaveLength(2)
    anchor = await ending(page, sessionId)
    expect(named(tapeFacts(userData), 'message/assistant').at(-1)?.payload['messageId']).toBe(
      anchor.endMessageId,
    )
    if (!restart) {
      const before = await quietRouteCalls(app, 'snapshot.rounds')
      await restoreFile(page, summary, repo.file)
      await checkRefresh(app, page, summary, before, 'focus')
      expectFile(repo.file, repo.before, repo.mode)
      expect(repo.git('status', '--porcelain')).toBe('')
    }
  } finally {
    await first.app.close()
  }
  if (!restart) return

  // A new Electron process, the same userData, and no new model request or preparation turn.
  const second = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    const { page } = second
    await expect(page.getByTestId('user-text')).toHaveText('修改 notes.txt')
    const summary = await settlement(page, WRITTEN, '改了 1 个文件')
    expect(await ending(page, sessionId)).toEqual(anchor)
    expect(server.requests).toHaveLength(2)
    expectFile(repo.file, Buffer.from(CHANGED))
    await restoreFile(page, summary, repo.file)
    expectFile(repo.file, repo.before, repo.mode)
    expect(repo.git('status', '--porcelain')).toBe('')
    expect(server.requests).toHaveLength(2)
  } finally {
    await second.app.close()
  }
}

test('05 验收 15: write task, approve, summary, restore, content back and git status clean · restore-dialog 验收 6: 手动档获焦刷新', async () => {
  await writeAndRestore(false)
})

test('05 验收 33: D63 restores from the same ending message after restarting with the same userData · restore-dialog 验收 6: 重启后从历史还原', async () => {
  test.setTimeout(120_000)
  await writeAndRestore(true)
})

test('05 验收 29: Delete promises a snapshot, counts the deletion, and restores bytes and permissions', async () => {
  const repo = repository('restore-delete')
  fake = await startFakeAnthropic({
    replies: [callsReply(deleteCall('toolu_delete', repo.file)), textReply(DELETED)],
  })
  const server = fake
  const userData = makeUserDataDir('restore-delete')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({ userData, env: providerEnv(server.baseURL) })
  try {
    await startTask(app, page, repo.workspace)
    await send(page, '删除 notes.txt')
    expectFile(repo.file, repo.before, repo.mode)
    await approveSnapshot(page, repo.file)
    const summary = await settlement(page, DELETED, '删了 1 个文件')
    expect(existsSync(repo.file)).toBe(false)
    expect(repo.git('status', '--porcelain')).toBe(' D notes.txt\n')
    await restoreFile(page, summary, repo.file)
    expectFile(repo.file, repo.before, repo.mode)
    expect(repo.git('status', '--porcelain')).toBe('')
    expect(server.requests).toHaveLength(2)
  } finally {
    await app.close()
  }
})

async function expectResult(dialog: Locator) {
  await expect(dialog).toContainText('已还原 1 个、删除 0 个、保留 0 个、跳过 0 个；0 个未完成。')
  await expectBox(dialog, ['关闭'])
  await expect(dialog.getByRole('button', { name: '关闭' })).toBeVisible()
}

async function checkRefresh(
  app: ElectronApplication,
  page: Page,
  summary: Locator,
  before: number,
  trigger: 'focus' | 'timer',
) {
  const dialog = page.getByRole('dialog', { name: '还原这一轮的文件改动' })
  // A modal makes the background inert. Inspect the DOM, not the accessibility tree.
  const link = summary.locator('button').filter({ hasText: '可还原' })
  await expect(link).toHaveCount(1)
  expect(await routeCalls(app, 'snapshot.rounds')).toBe(before)
  if (trigger === 'focus')
    await page.evaluate(() => {
      window.dispatchEvent(new FocusEvent('focus'))
    })
  else await page.clock.fastForward(30_000)
  await expect.poll(() => routeCalls(app, 'snapshot.rounds')).toBe(before + 1)
  await expect(link).toHaveCount(0)
  await expectResult(dialog)
  expect(await routeCalls(app, 'snapshot.rounds')).toBe(before + 1)
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(dialog).toHaveCount(0)
  expect(await quietRouteCalls(app, 'snapshot.rounds')).toBe(before + 2)
}

test('restore-dialog 验收 6: 自动档还原后 30 秒刷新移除入口，关框另刷新一次', async () => {
  const repo = repository('restore-auto')
  fake = await startFakeAnthropic({
    replies: [callsReply(writeCall('auto_write', repo.file, CHANGED)), textReply(WRITTEN)],
  })
  const userData = makeUserDataDir('restore-auto')
  seedConfig(userData, { locale: 'zh-CN' })
  const { app, page } = await launchTenon({
    userData,
    env: {
      ...providerEnv(fake.baseURL),
      ...COUNT_ROUTES,
      ...(process.platform === 'linux' ? { TENON_TEST_SANDBOX: 'fake' } : {}),
    },
  })
  try {
    // Mount the real SnapshotProvider after installing Playwright's clock.
    await page.clock.install()
    await page.reload()
    await startTask(app, page, repo.workspace)
    await page.getByTestId('approval-mode-trigger').click()
    await page.getByTestId('approval-mode-auto').click()
    await expect(page.getByTestId('approval-mode-trigger')).toHaveAttribute('data-mode', 'auto')
    await page.getByTestId('auto-notice-dismiss').click()
    await send(page, '修改 notes.txt')
    const summary = await settlement(page, WRITTEN, '改了 1 个文件')
    expectFile(repo.file, Buffer.from(CHANGED))
    const before = await quietRouteCalls(app, 'snapshot.rounds')
    await restoreFile(page, summary, repo.file)
    expectFile(repo.file, repo.before, repo.mode)
    await checkRefresh(app, page, summary, before, 'timer')
  } finally {
    await app.close()
  }
})

type RestoreTap = { restoreCalls?: unknown[] }

// The settlement is real. Only the preview and apply replies are scripted, so an
// ambiguous display name can never send a fabricated path to the file service.
async function withPreview(
  locale: 'zh-CN' | 'en',
  kind: 'long' | 'conflict',
  run: (context: {
    app: ElectronApplication
    page: Page
    link: Locator
    dialog: Locator
    restore: string[]
    remove: string[]
    requests: () => Promise<unknown[]>
  }) => Promise<void>,
) {
  const tag = 'restore-' + kind + '-' + locale
  const repo = repository(tag)
  fake = await startFakeAnthropic({
    replies: [callsReply(writeCall('write_file', repo.file, CHANGED)), textReply(WRITTEN)],
  })
  const userData = makeUserDataDir(tag)
  seedConfig(userData, { locale })
  const { app, page } = await launchTenon({
    userData,
    env: { ...providerEnv(fake.baseURL), ...COUNT_ROUTES },
  })
  try {
    await startTask(app, page, repo.workspace)
    await send(page, '修改 notes.txt')
    await allowCard(page)
    const link = page
      .getByTestId('turn-summary')
      .getByRole('button', { name: locale === 'zh-CN' ? '可还原' : 'Can be restored', exact: true })
    await expect(link).toBeVisible()
    const conflict = kind === 'conflict'
    const restore = conflict
      ? [join(repo.workspace, 'a\tb')]
      : Array.from({ length: 48 }, (_, i) =>
          join(repo.workspace, String(i), 'x'.repeat(120), 'notes.txt'),
        )
    const remove = [join(repo.workspace, conflict ? 'a\\u{0009}b' : 'new/notes.txt')]
    const preview = {
      restore,
      remove,
      previewKey: 'plan',
      conflicts: conflict ? [...restore, ...remove] : [],
      skipped: [],
    }
    await app.evaluate(({ ipcMain }, plan) => {
      const handlers = Reflect.get(ipcMain, '_invokeHandlers') as Map<
        string,
        (...args: unknown[]) => unknown
      >
      if (!handlers.has('snapshot.preview') || !handlers.has('snapshot.restore'))
        throw new Error('Missing snapshot routes')
      const calls: unknown[] = []
      ;(globalThis as RestoreTap).restoreCalls = calls
      handlers.set('snapshot.preview', () => ({ ok: true, data: { ok: true, preview: plan } }))
      handlers.set('snapshot.restore', (_event, request) => {
        calls.push(request)
        return { ok: true, data: { ok: false, code: 'busy' } }
      })
    }, preview)
    const requests = () => app.evaluate(() => (globalThis as RestoreTap).restoreCalls!)
    await run({ app, page, link, dialog: page.getByRole('dialog'), restore, remove, requests })
    expectFile(repo.file, Buffer.from(CHANGED))
  } finally {
    await app.close()
  }
}

async function expectBox(dialog: Locator, buttons: string[]) {
  await expect(dialog).toHaveCSS('width', '480px')
  await expect(dialog).toHaveCSS('padding', '24px')
  await expect(dialog).toHaveCSS('gap', '12px')
  await expect(dialog).toHaveCSS('border-radius', '18px')
  await expect(dialog.getByRole('button')).toHaveText(buttons)
  await expect(dialog.locator('[data-slot="dialog-close"]')).toHaveCount(0)
  const footer = dialog.locator('[data-slot="dialog-footer"]')
  await expect(footer).toHaveCSS('border-top-width', '0px')
  expect(
    await footer.evaluate((el) => {
      const probe = document.createElement('div')
      el.append(probe)
      const transparent = getComputedStyle(probe).backgroundColor
      probe.remove()
      return getComputedStyle(el).backgroundColor === transparent
    }),
  ).toBe(true)
  await expect(footer).toHaveCSS('justify-content', 'flex-end')
  await expect(footer).toHaveCSS('flex-direction', 'row')
  await expect(footer).toHaveCSS('gap', '8px')
  await expect(footer).toHaveCSS('margin-top', '8px')
  await expect(footer.getByRole('button')).toHaveCount(buttons.length)
  expect(
    await footer
      .getByRole('button')
      .evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).height)),
  ).toEqual(buttons.map(() => '36px'))
}

for (const locale of ['zh-CN', 'en'] as const) {
  test('restore-dialog 验收 1、2: 纯压暗、双语长清单、焦点与取消 ' + locale, async () => {
    await withPreview(
      locale,
      'long',
      async ({ app, page, link, dialog, restore, remove, requests }) => {
        const zh = locale === 'zh-CN'
        const cancel = zh ? '取消' : 'Cancel'
        const confirm = zh ? '确认还原' : 'Restore files'
        const before = await quietRouteCalls(app, 'snapshot.rounds')
        const release = await holdRoute(app, 'snapshot.preview')
        await link.click()
        await expect.poll(() => heldRouteArrived(app)).toBe(true)
        await expect(dialog).toContainText(zh ? '正在读取记录…' : 'Reading the records…')
        await expectBox(dialog, [cancel])
        if (zh) await page.keyboard.press('Escape')
        else await dialog.getByRole('button', { name: cancel }).click()
        await expect(dialog).toHaveCount(0)
        await release()
        expect(await quietRouteCalls(app, 'snapshot.rounds')).toBe(before)
        await expect(dialog).toHaveCount(0)
        await link.click()
        await expectBox(dialog, [cancel, confirm])
        const overlay = page.locator('[data-slot="dialog-overlay"]')
        await expect(overlay).toHaveCSS('backdrop-filter', 'none')
        expect(
          await overlay.evaluate((el) => {
            const style = getComputedStyle(el)
            const probe = document.createElement('div')
            probe.style.backgroundColor = style.getPropertyValue('--t-scrim')
            document.body.append(probe)
            const matches =
              probe.style.backgroundColor !== '' &&
              style.backgroundColor === getComputedStyle(probe).backgroundColor
            probe.remove()
            return matches
          }),
        ).toBe(true)
        const title = dialog.locator('[data-slot="dialog-title"]')
        const footer = dialog.locator('[data-slot="dialog-footer"]')
        await expect(title).toHaveCSS('font-size', '16px')
        await expect(title).toHaveCSS('line-height', '28px')
        await expect(dialog.locator('[data-slot="dialog-description"]')).toHaveCSS(
          'font-size',
          '12px',
        )
        await expect(dialog.locator('[data-slot="dialog-description"]')).toHaveText(
          zh
            ? '命令的副作用、联网请求和被排除的文件无法还原。'
            : 'Command side effects, network requests and excluded files cannot be undone.',
        )
        const rows = dialog.getByRole('listitem')
        const paths = rows.locator('[data-slot="path-text"]')
        await expect(paths).toHaveText([...restore, ...remove])
        await expect(rows.first()).toHaveCSS('padding-top', '6px')
        await expect(rows.first()).toHaveCSS('padding-bottom', '6px')
        await expect(rows.first()).toHaveCSS('border-bottom-width', '1px')
        await expect(paths.first()).toHaveCSS('font-size', '13px')
        await expect(paths.first()).toHaveCSS('line-height', '20px')
        const action = rows.first().getByText(zh ? '还原' : 'Restore', { exact: true })
        await expect(action).toBeInViewport()
        await expect(action).toHaveCSS('font-size', '13px')
        await expect(action).toHaveCSS('line-height', '20px')
        const path = (await paths.first().boundingBox())!
        expect(path.height).toBeGreaterThan(20)
        expect(path.x + path.width).toBeLessThanOrEqual((await action.boundingBox())!.x)
        const top = await title.boundingBox()
        const bottom = await footer.boundingBox()
        await rows.last().scrollIntoViewIfNeeded()
        await expect(
          rows.last().getByText(zh ? '删除' : 'Delete', { exact: true }),
        ).toBeInViewport()
        await expect(rows.first()).not.toBeInViewport()
        expect(await title.boundingBox()).toEqual(top)
        expect(await footer.boundingBox()).toEqual(bottom)
        expect(
          await rows.evaluateAll((items) => items.every((el) => el.scrollWidth <= el.clientWidth)),
        ).toBe(true)
        const confirmButton = dialog.getByRole('button', { name: confirm })
        const cancelButton = dialog.getByRole('button', { name: cancel })
        await confirmButton.focus()
        await expect(confirmButton).toBeFocused()
        // Base UI wraps Tab through a sibling focus guard and queues focus for the next frame.
        const focus = await dialog.evaluateHandle((el) => {
          const outside: string[] = []
          const listener = new AbortController()
          document.addEventListener(
            'focusin',
            ({ target }) => {
              if (!(target instanceof Element) || el.contains(target)) return
              const sibling =
                target === el.previousElementSibling || target === el.nextElementSibling
              if (sibling && target.hasAttribute('data-base-ui-focus-guard')) return
              outside.push(target.id || target.getAttribute('data-slot') || target.tagName)
            },
            { capture: true, signal: listener.signal },
          )
          return { outside, listener }
        })
        try {
          await page.keyboard.press('Tab')
          await expect(cancelButton).toBeFocused()
          expect(
            await focus.evaluate(({ outside }) => outside),
            'Tab focused an element outside the restore dialog',
          ).toEqual([])
        } finally {
          await focus.evaluate(({ listener }) => listener.abort())
          await focus.dispose()
        }
        if (zh) await cancelButton.click()
        else await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
        expect(await requests()).toEqual([])
        expect(await quietRouteCalls(app, 'snapshot.rounds')).toBe(before)
      },
    )
  })
}

test('restore-dialog 验收 1、4、5、7、8: 点击显示同名的冲突控件后仅提交选中的原路径', async () => {
  await withPreview(
    'zh-CN',
    'conflict',
    async ({ app, page, link, dialog, restore, remove, requests }) => {
      expect(restore[0]).not.toBe(remove[0])
      expect(restore[0]!.replace('\t', '\\u{0009}')).toBe(remove[0])
      const release = await holdRoute(app, 'snapshot.restore')
      await link.click()
      const row = (action: string) =>
        dialog.getByRole('listitem').filter({ has: page.getByText(action, { exact: true }) })
      const restored = row('覆盖时还原')
      const removed = row('覆盖时删除')
      await expect(restored.locator('[data-slot="path-text"]')).toHaveText(remove[0]!)
      await expect(removed.locator('[data-slot="path-text"]')).toHaveText(remove[0]!)
      await expect(restored.getByRole('radio', { name: '保留' })).toBeChecked()
      await expect(removed.getByRole('radio', { name: '保留' })).toBeChecked()
      await restored.getByRole('radio', { name: '覆盖' }).click()
      await expect(restored.getByRole('radio', { name: '覆盖' })).toBeChecked()
      await expect(removed.getByRole('radio', { name: '保留' })).toBeChecked()
      expect(await requests()).toEqual([])
      await dialog.getByRole('button', { name: '确认还原' }).dblclick()
      await expect.poll(() => heldRouteArrived(app)).toBe(true)
      await expect(dialog).toContainText('正在还原文件…')
      await expectBox(dialog, ['取消', '确认还原'])
      await expect(dialog.locator('input:disabled')).toHaveCount(4)
      await expect(dialog.locator('button:disabled')).toHaveCount(2)
      await page.keyboard.press('Escape')
      await page.mouse.click(5, 5)
      await expect(dialog).toBeVisible()
      await release()
      await expect(dialog.getByRole('alert')).toHaveText(
        '这些文件夹里还有任务在运行，请等它结束后再试。',
      )
      await expectBox(dialog, ['关闭'])
      await dialog.getByRole('button', { name: '关闭' }).click()
      await expect(dialog).toHaveCount(0)
      expect(await requests()).toEqual([
        expect.objectContaining({ previewKey: 'plan', overwrite: [restore[0]] }),
      ])
    },
  )
})
