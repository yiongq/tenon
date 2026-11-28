/**
 * 「打开日志文件夹」 after segment two's first review (docs/features/error-logs/spec.md §打开日志文件夹,
 * 验收 12; decisions.md D27; the security review's suggestion 1):
 *
 * - D27: when this start's log never opened there is no folder to hand over, and the click says so in
 *   a box instead of doing nothing.
 * - The folder is looked at once more before it goes to `shell.openPath`: a real folder of the
 *   user's own, not a link. Anything else is treated as a folder that could not be opened, and the
 *   box names the path. These cases use the real disk: a link made in a temporary folder, a file, a
 *   missing name, and a folder that is somebody else's (`/usr`, root's on macOS and Linux).
 *
 * `openPath` and `showErrorBox` stand in for Electron's `shell.openPath` and `dialog.showErrorBox`
 * as in `error-logs-menu.test.ts`; the catalogue is the real one, so the copy is what a user reads.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { absolutePath } from '@tenon-app/kernel'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { openLogsFolder } from './support/error-logs-startup.js'

/** What stands in for `shell.openPath` and `dialog.showErrorBox`: they record, and `openPath` answers. */
function hands(opened = '') {
  const openPath = vi.fn<(path: string) => Promise<string>>(() => Promise.resolve(opened))
  const boxes: Array<{ title: string; content: string }> = []
  const showErrorBox = (title: string, content: string): void => {
    boxes.push({ title, content })
  }
  return { openPath, boxes, showErrorBox }
}

describe('error-logs 验收 12: no log folder (D27)', () => {
  const EN = {
    title: 'No log for this run',
    content: 'Tenon could not open its log folder when it started, so this run has no log.',
  }
  const ZH = {
    title: '这次没有日志',
    content: 'Tenon 启动时没能打开日志文件夹，所以这一次运行没有日志。',
  }

  it('error-logs 验收 12: when the log never opened, the click shows a box that says this run has no log, in the system language', async () => {
    for (const [languages, box] of [
      [['en-US'], EN],
      [['zh-CN'], ZH],
      [[], EN],
    ] as const) {
      const h = hands()
      // oxlint-disable-next-line no-await-in-loop -- one call at a time
      await openLogsFolder({
        dir: null,
        openPath: h.openPath,
        showErrorBox: h.showErrorBox,
        languages,
      })
      expect(h.boxes, `${languages.join()}`).toEqual([box])
      // There is no folder to hand over, and none to name.
      expect(h.openPath, `${languages.join()}`).not.toHaveBeenCalled()
    }
  })
})

describe('error-logs 验收 12: the folder is looked at once more before it is opened', () => {
  let root = ''
  let own = ''
  let link = ''
  let file = ''
  let missing = ''

  beforeAll(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'tenon-open-folder-')))
    own = join(root, 'logs')
    mkdirSync(own, { mode: 0o700 })
    link = join(root, 'link-to-logs')
    symlinkSync(own, link)
    file = join(root, 'a-file')
    writeFileSync(file, 'not a folder\n')
    missing = join(root, 'not-there')
  })

  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('error-logs 验收 12: a real folder of the user’s own is handed to the system as it is, and no box comes', async () => {
    const h = hands('')
    await openLogsFolder({
      dir: absolutePath(own),
      openPath: h.openPath,
      showErrorBox: h.showErrorBox,
      languages: ['en-US'],
    })
    expect(h.openPath).toHaveBeenCalledTimes(1)
    expect(h.openPath).toHaveBeenCalledWith(own)
    expect(h.boxes).toEqual([])
  })

  it('error-logs 验收 12: a link, a file or a name that is not there is not handed to the system; the box names the path', async () => {
    for (const [what, path] of [
      ['a link to a real folder', link],
      ['a file', file],
      ['a name that is not there', missing],
    ] as const) {
      const h = hands('')
      // oxlint-disable-next-line no-await-in-loop -- one call at a time
      await openLogsFolder({
        dir: absolutePath(path),
        openPath: h.openPath,
        showErrorBox: h.showErrorBox,
        languages: ['en-US'],
      })
      expect(h.openPath, `${what}`).not.toHaveBeenCalled()
      expect(h.boxes, `${what}`).toHaveLength(1)
      expect(h.boxes[0]?.title, `${what}`).toBe('Could not open the logs folder')
      expect(h.boxes[0]?.content, `${what}`).toBe(
        `Tenon could not open the logs folder. It is here:\n\n${path}`,
      )
    }
  })

  it('error-logs 验收 12: somebody else’s folder is not handed to the system either', async () => {
    // `/usr` is root's on macOS and on Linux; run as root it would be the user's own.
    if ((process.getuid?.() ?? 0) === 0) return
    const h = hands('')
    await openLogsFolder({
      dir: absolutePath('/usr'),
      openPath: h.openPath,
      showErrorBox: h.showErrorBox,
      languages: ['zh-CN'],
    })
    expect(h.openPath).not.toHaveBeenCalled()
    expect(h.boxes).toEqual([
      { title: '打不开日志文件夹', content: 'Tenon 没能打开日志文件夹。它在这里：\n\n/usr' },
    ])
  })
})
