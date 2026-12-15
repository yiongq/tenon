import type { CodeHighlighterPlugin, HighlightOptions } from 'streamdown'
import type { HighlightRequest, Mark } from './reply-highlight.worker'

const grammars = {
  typescript: () => import('@shikijs/langs/typescript'),
  javascript: () => import('@shikijs/langs/javascript'),
  python: () => import('@shikijs/langs/python'),
  shellscript: () => import('@shikijs/langs/shellscript'),
  json: () => import('@shikijs/langs/json'),
}
const languages = new Map<string, keyof typeof grammars>([
  ['ts', 'typescript'],
  ['typescript', 'typescript'],
  ['js', 'javascript'],
  ['javascript', 'javascript'],
  ['py', 'python'],
  ['python', 'python'],
  ['sh', 'shellscript'],
  ['bash', 'shellscript'],
  ['shell', 'shellscript'],
  ['json', 'json'],
])

const LANGUAGE_LIMIT = 32

function grammarFor(language: string) {
  return language.length <= LANGUAGE_LIMIT ? languages.get(language.toLowerCase()) : undefined
}

export function withinHighlightLimits(language: string, code: string): boolean {
  if (language.length > LANGUAGE_LIMIT || code.length > 65536) return false
  return code.split(/\r?\n/).every((line) => line.length <= 4096)
}

type Result = NonNullable<ReturnType<CodeHighlighterPlugin['highlight']>>
type Options = HighlightOptions & { signal?: AbortSignal; isIncomplete?: boolean }

// Never use worker-supplied text, styles or markup. Unmarked gaps, including indentation,
// trailing whitespace and empty lines, come from the same string as the copy action.
function fromMarks(code: string, marks: Mark[]): Result {
  let start = 0
  let index = 0
  const tokens = code.split('\n').map((line) => {
    const row: Result['tokens'][number] = []
    const end = start + line.length
    let at = start
    while (index < marks.length && marks[index]![0] < end) {
      const [left, right, role] = marks[index++]!
      if (left > at) row.push({ offset: at, content: code.slice(at, left) })
      row.push({ offset: left, content: code.slice(left, right), color: `var(--t-text-${role})` })
      at = right
    }
    if (at < end) row.push({ offset: at, content: code.slice(at, end) })
    start = end + 1
    return row
  })
  return { tokens }
}

const LIMIT_MS = 2000
let queue = Promise.resolve()

function run(
  { code, signal }: Options,
  language: keyof typeof grammars,
  publish: (result: Result) => void,
): Promise<void> {
  if (signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const deadline = performance.now() + LIMIT_MS
    let worker: Worker | undefined
    let done = false
    const finish = (marks?: Mark[]) => {
      if (done) return
      done = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      worker?.terminate()
      resolve()
      if (!marks || signal?.aborted || performance.now() >= deadline) return
      const result = fromMarks(code, marks)
      if (performance.now() < deadline) publish(result)
    }
    const cancel = () => finish()
    const timer = setTimeout(cancel, LIMIT_MS)
    signal?.addEventListener('abort', cancel, { once: true })
    Promise.all([import('./reply-highlight.worker'), grammars[language]()])
      .then(([{ workerUrl }, { default: grammar }]) => {
        if (done || performance.now() >= deadline) return cancel()
        worker = new Worker(workerUrl, { type: 'module' })
        worker.addEventListener('message', ({ data }: MessageEvent<Mark[]>) => finish(data))
        worker.addEventListener('error', cancel)
        worker.addEventListener('messageerror', cancel)
        worker.postMessage({ code, grammar } satisfies HighlightRequest, [])
      })
      .catch(cancel)
  })
}

export const replyHighlight = {
  name: 'shiki',
  type: 'code-highlighter',
  getSupportedLanguages: () => [...languages.keys()],
  getThemes: () => ['reply', 'reply'],
  supportsLanguage: (language) => grammarFor(language) !== undefined,
  highlight(options: Options, callback?: (result: Result) => void) {
    const { code, language, isIncomplete } = options
    const grammar = grammarFor(language)
    if (callback && grammar && !isIncomplete && code && withinHighlightLimits(language, code)) {
      queue = queue.then(() => run(options, grammar, callback))
    }
    return null
  },
} satisfies CodeHighlighterPlugin
