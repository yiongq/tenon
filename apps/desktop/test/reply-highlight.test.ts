/// <reference lib="webworker" />
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { Streamdown } from 'streamdown'
import type { CodeHighlighterPlugin } from 'streamdown'
import { afterEach, expect, it, vi } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import en from '../src/i18n/locales/en/common.json'
import zh from '../src/i18n/locales/zh-CN/common.json'
// @ts-expect-error TS6142: the node test project does not compile JSX
import { ReplyCode } from '../src/renderer/src/components/thread/ReplyCode.tsx'
import { replyHighlight, withinHighlightLimits } from '../src/renderer/src/lib/reply-highlight.js'
import { markCode } from '../src/renderer/src/lib/reply-highlight.worker.js'
import type { HighlightRequest, Mark } from '../src/renderer/src/lib/reply-highlight.worker.js'

type Result = NonNullable<ReturnType<CodeHighlighterPlugin['highlight']>>

// Drive the actual plugin and Shiki implementation, substituting only the worker transport.
class LocalWorker {
  request!: HighlightRequest
  terminate = vi.fn<() => void>()
  respond!: (event: { data: Mark[] }) => void
  fail!: () => void

  addEventListener(type: string, callback: () => void): void {
    if (type === 'message') this.respond = callback
    if (type === 'error') this.fail = callback
  }

  postMessage(request: HighlightRequest): void {
    this.request = structuredClone(request)
    workers.push(this)
  }

  reply(): void {
    this.respond({ data: markCode(this.request) })
  }
}
const workers: LocalWorker[] = []
const controllers: AbortController[] = []

afterEach(() => {
  // A failed assertion can leave a worker awaiting a reply, or a job waiting in the queue.
  for (const controller of controllers) controller.abort()
  controllers.length = 0
  vi.useRealTimers()
  vi.unstubAllGlobals()
  workers.length = 0
})

function start(language: string, code: string, isIncomplete = false) {
  const controller = new AbortController()
  controllers.push(controller)
  const publish = vi.fn<(result: Result) => void>()
  const initial = replyHighlight.highlight(
    { code, language, signal: controller.signal, isIncomplete, themes: replyHighlight.getThemes() },
    publish,
  )
  expect(initial).toBeNull()
  return {
    controller,
    publish,
    text() {
      const result = publish.mock.calls.at(-1)?.[0]
      return result?.tokens.map((line) => line.map((t) => t.content).join('')).join('\n') ?? code
    },
  }
}

async function render(text: string, isAnimating = false): Promise<string> {
  const i18n = await createI18n('en', () => {})
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(
        Streamdown,
        {
          components: { pre: ReplyCode },
          plugins: { code: replyHighlight },
          mode: 'streaming',
          isAnimating,
        },
        text,
      ),
    ),
  )
}

it.each([
  ['ts', 'typescript'],
  ['TYPESCRIPT', 'typescript'],
  ['JS', 'javascript'],
  ['javascript', 'javascript'],
  ['py', 'python'],
  ['Python', 'python'],
  ['sh', 'shellscript'],
  ['bash', 'shellscript'],
  ['SHELL', 'shellscript'],
  ['json', 'json'],
])('reply-parts 验收 5: %s loads only %s and preserves source offsets', async (alias, name) => {
  vi.stubGlobal('Worker', LocalWorker)
  const code = '  123\r\n\n  "😃 你好"  \n'
  const job = start(alias, code)
  await vi.waitFor(() => expect(workers).toHaveLength(1))
  const worker = workers[0]!
  expect(worker.request.grammar.map((lang) => lang.name)).toEqual([name])
  worker.reply()
  expect(job.publish).toHaveBeenCalledOnce()
  expect(job.text()).toBe(code)
  const tokens = job.publish.mock.calls[0]![0].tokens.flat()
  expect(tokens.some((token) => token.color)).toBe(true)
  for (const { offset, content } of tokens) {
    expect(code.slice(offset, offset! + content.length)).toBe(content)
  }
})

it('reply-parts 验收 5: types, keywords, strings and numbers use theme roles, operators stay plain', async () => {
  vi.stubGlobal('Worker', LocalWorker)
  const code = "export function pick(size: number): string {\n  if (size < 10) return 'first'\n}\n"
  const job = start('ts', code)
  await vi.waitFor(() => expect(workers).toHaveLength(1))
  workers[0]!.reply()
  const tokens = job.publish.mock.calls[0]![0].tokens.flat()
  expect(tokens.filter((t) => t.color).map((t) => [t.content, t.color])).toEqual([
    ['export', 'var(--t-text-success)'],
    ['function', 'var(--t-text-success)'],
    ['number', 'var(--t-text-success)'],
    ['string', 'var(--t-text-success)'],
    ['if', 'var(--t-text-success)'],
    ['10', 'var(--t-text-accent)'],
    ['return', 'var(--t-text-success)'],
    ["'first'", 'var(--t-text-warning)'],
  ])
  expect(job.text()).toBe(code)
})

it('reply-parts 验收 6: blank, unknown, hostile and still-open fences stay literal', async () => {
  vi.stubGlobal('Worker', LocalWorker)
  const blank = await render('```\n  blank\n```')
  expect(blank).toContain('data-language=""')
  expect(blank).toContain('<code>  blank\n</code>')
  const half = await render('```TS\n  open', true)
  expect(half).toContain('data-incomplete="true"')
  expect(half).toContain('>TS</span>')
  expect(half).toContain('  open')
  const hostile = await render('```<img/src=x>\n<script>\n```')
  expect(hostile).not.toMatch(/<(img|script)\b/)
  expect(hostile).toContain('&lt;script&gt;')
  const code = '<script>  \n'
  for (const language of ['', 'rust', 'toString', '__proto__', '../ts', '<img/src=x>', 'ts']) {
    expect(start(language, code, language === 'ts').text()).toBe(code)
  }
  await vi.dynamicImportSettled()
  expect(workers).toHaveLength(0)
})

it('reply-parts 验收 6: UTF-16 limits include their endpoints and never trim oversized blocks', async () => {
  vi.stubGlobal('Worker', LocalWorker)
  for (const delta of [-1, 0, 1]) {
    const line = '😃' + 'x'.repeat(4094 + delta)
    const block = ('a'.repeat(4095) + '\n').repeat(15) + line
    const tag = '😃' + 'x'.repeat(30 + delta)
    expect(withinHighlightLimits(tag, 'one')).toBe(delta <= 0)
    expect(withinHighlightLimits('js', line)).toBe(delta <= 0)
    const independent = block.slice(0, -2) + '\nx'
    expect(withinHighlightLimits('js', independent)).toBe(delta <= 0)
  }
  const line = 'x'.repeat(4097)
  const block = ('a'.repeat(4095) + '\n').repeat(16) + 'x'
  const oversized = await render('```js\n' + block + '\n```')
  expect(oversized).toContain(block + '\n</code>')
  expect(start('js', block).text()).toBe(block)
  expect(start('js', line).text()).toBe(line)
  await vi.dynamicImportSettled()
  expect(workers).toHaveLength(0)
})

it('reply-parts 验收 6: a rejected grammar import leaves the original text and starts no worker', async () => {
  vi.stubGlobal('Worker', LocalWorker)
  // Reproduce a warm grammar even when this test runs first. Vitest queues doMock/doUnmock
  // until the next import. Resolve each change before the plugin starts its parallel imports.
  await import('@shikijs/langs/python')
  const unavailable = vi.fn<() => never>(() => {
    throw new Error('unavailable')
  })
  vi.doMock('@shikijs/langs/python', unavailable)
  try {
    await expect(import('@shikijs/langs/python')).rejects.toBeInstanceOf(Error)
    expect(unavailable).toHaveBeenCalledOnce()
    unavailable.mockClear()
    const job = start('py', '  return 2\n')
    await vi.dynamicImportSettled()
    expect(unavailable).toHaveBeenCalledOnce()
    expect(workers).toHaveLength(0)
    expect(job.publish).not.toHaveBeenCalled()
    expect(job.text()).toBe('  return 2\n')
  } finally {
    vi.doUnmock('@shikijs/langs/python')
    await import('@shikijs/langs/python')
  }
  const next = start('py', '  return 3\n')
  await vi.waitFor(() => expect(workers).toHaveLength(1))
  workers[0]!.reply()
  expect(next.publish).toHaveBeenCalledOnce()
  expect(next.text()).toBe('  return 3\n')
})

it('reply-parts 验收 6: worker failure and cancellation release the queue and stale results are dropped', async () => {
  vi.stubGlobal('Worker', LocalWorker)
  const failed = start('js', 'const x = 1')
  const old = start('js', 'const x = 2')
  const current = start('js', 'const x = 3')
  await vi.waitFor(() => expect(workers).toHaveLength(1))
  workers[0]!.fail()
  expect(failed.text()).toBe('const x = 1')
  await vi.waitFor(() => expect(workers).toHaveLength(2))
  old.controller.abort()
  expect(workers[1]!.terminate).toHaveBeenCalledOnce()
  await vi.waitFor(() => expect(workers).toHaveLength(3))
  workers[2]!.reply()
  workers[1]!.reply()
  workers[0]!.reply()
  expect(failed.publish).not.toHaveBeenCalled()
  expect(old.publish).not.toHaveBeenCalled()
  expect(current.publish).toHaveBeenCalledOnce()
  expect(current.text()).toBe('const x = 3')
})

it('reply-parts 验收 6: the two-second deadline terminates the worker and ignores late colour', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('Worker', LocalWorker)
  const job = start('json', '  42\n')
  await vi.dynamicImportSettled()
  const worker = workers[0]!
  vi.advanceTimersByTime(1999)
  expect(worker.terminate).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(worker.terminate).toHaveBeenCalledOnce()
  worker.reply()
  expect(job.publish).not.toHaveBeenCalled()
  expect(job.text()).toBe('  42\n')
})

it('reply-parts 验收 14: both catalogues name the buttons and announce results', () => {
  expect(en.code).toMatchObject({
    view: 'View code',
    copy: 'Copy code',
    copied: 'Copied',
    notAvailable: 'Not available yet',
  })
  expect(zh.code).toMatchObject({
    view: '查看代码',
    copy: '复制代码',
    copied: '已复制',
    notAvailable: '暂未开放',
  })
  expect(en.message.copyFailed).toBe('Couldn’t copy. Try again.')
  expect(zh.message.copyFailed).toBe('没能复制，请再试。')
})
