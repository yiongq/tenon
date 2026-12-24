/**
 * Glob (spec 02 §内置工具与参数「Glob、Grep」). It runs in process, over
 * `HostFs`, sorted by path in code units, following no link that leads outside the workspace (暂定).
 */
import { fill } from '../../prompts/index.js'
import type { ToolExecutor } from '../executor.js'
import {
  FILE_TEXTS,
  SEARCH_TEXTS,
  SEARCH_TIME_BUDGET_MS,
  TimeUp,
  UNWALKED_NOTE,
  cutShort,
  failed,
  globMatcher,
  nothingFound,
  stoppable,
  succeeded,
  walkFiles,
  whenThrown,
} from './files.js'
import type { GlobMatcher } from './files.js'
import type { BuiltinTool } from './tool.js'
import { COWORK_ONLY, NOT_ABSOLUTE, absolutePathCheck } from './tool.js'

const DESCRIPTION = [
  'Finds files whose paths match a glob pattern, such as `**/*.ts` or `src/**/test_*.py`.',
  'It searches under path, or under the first workspace folder when path is omitted.',
  'Matching paths are returned sorted by path.',
  UNWALKED_NOTE,
].join(' ')

/** At most this many paths come back; the note says when there were more. */
export const GLOB_RESULT_LIMIT = 1000

/** Glob's result texts and its own errors (§提示层). */
export const GLOB_TEXTS = {
  notAbsolute: NOT_ABSOLUTE,
  ...FILE_TEXTS,
  ...SEARCH_TEXTS,
  none: 'No files matched.',
  over: 'More than {limit} files matched; only the first {limit} by path are shown. Narrow the pattern or the path to see the rest.',
  invalidPattern: '{pattern} is not a glob pattern Glob can read: {message}',
  // How long the walk takes has nothing to do with the pattern, so only the path is named.
  timeUp: 'The search took longer than {seconds} seconds and was stopped. Narrow the path.',
} as const

export const GLOB_TOOL: BuiltinTool = {
  name: 'Glob',
  spec: () => ({
    name: 'Glob',
    description: DESCRIPTION,
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', minLength: 1, description: 'The glob pattern to match.' },
        path: {
          type: 'string',
          description:
            'The absolute path of the folder to search. Omit it to search the workspace.',
        },
      },
      required: ['pattern'],
      additionalProperties: false,
    },
  }),
  effect: 'read',
  profiles: COWORK_ONLY,
  check: (args) => absolutePathCheck(args, 'path'),
  texts: GLOB_TEXTS,
}

/**
 * Walks the decision's real path: `path`, or the first workspace folder. It stops at the first match
 * past the limit, when the answer is settled, and past its time with what it had found.
 */
export const globExecutor: ToolExecutor = async (q) => {
  if (q.target === null) throw new Error('Glob: a call reached its executor with no target path')
  const started = q.clock.now()
  const pattern = String(q.input['pattern'] ?? '')
  let matcher: GlobMatcher
  try {
    matcher = globMatcher(pattern)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return failed(fill(GLOB_TEXTS.invalidPattern, { pattern, message }))
  }
  const matched: string[] = []
  const passedOver = new Set<string>()
  const tick = (): void => {
    if (q.clock.now() - started <= SEARCH_TIME_BUDGET_MS) return
    throw new TimeUp(fill(GLOB_TEXTS.timeUp, { seconds: String(SEARCH_TIME_BUDGET_MS / 1000) }))
  }
  try {
    const stat = await stoppable(q.fs.stat(q.target), q.signal)
    if (stat === null) return failed(fill(GLOB_TEXTS.notFound, { path: q.target }))
    if (!stat.isDir) return failed(fill(GLOB_TEXTS.notDirectory, { path: q.target }))
    for await (const file of walkFiles(q.fs, q.target, q.scope, {
      signal: q.signal,
      tick,
      passedOver,
    })) {
      if (!matcher.test(file.relative)) continue
      if (matched.length === GLOB_RESULT_LIMIT) {
        const note = fill(GLOB_TEXTS.over, { limit: String(GLOB_RESULT_LIMIT) })
        return succeeded(`${matched.join('\n')}\n\n${note}`)
      }
      matched.push(file.path)
    }
    return succeeded(
      matched.length === 0 ? nothingFound(GLOB_TEXTS.none, passedOver) : matched.join('\n'),
    )
  } catch (error) {
    if (error instanceof TimeUp) return failed(cutShort(error.message, matched))
    return whenThrown(error, q.target)
  }
}
