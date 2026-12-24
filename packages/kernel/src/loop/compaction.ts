/** Context compaction policy, computed from persisted turns (spec 02 H10). */
import type { ContentBlock, ModelInfo, ProviderRequest } from '../provider/types.js'
import { readImage } from '../provider/wire/image.js'
import type { CompactionAnchorPayload, RunStartedPayload, TapeEntry } from '../tape/entry.js'
import type { TapeAttemptCompletedPayload } from '../tape/projection.js'
import { effectiveMessages } from '../tape/replay.js'

export const COMPACT_RATIO = 0.8
export const COMPACT_ABS_CAP = 150_000
export const COMPACT_KEEP_TURNS = 2
export const COMPACT_RETRY_CAP = 2
/** Rough estimate, in characters of JSON per token (暂定，没校准). */
export const COMPACT_CHARS_PER_TOKEN = 4
export function compactionThreshold(model: ModelInfo): number {
  return Math.min(Math.floor(model.contextLimit * COMPACT_RATIO), COMPACT_ABS_CAP)
}
/**
 * Whether the model checks its echoed thinking blocks as a prefix (02 §压缩时机与估算). M6 §运行时
 * 「前缀检查」: the row says so (`ModelInfo.checksThinkingPrefix`); a row without the key — every row
 * frozen on a Tape before M6 — falls back to 02's rule by id alone, whatever its `providerId`.
 */
export function checksThinkingPrefix(model: ModelInfo): boolean {
  return (
    model.checksThinkingPrefix ??
    (model.id === 'claude-opus-5-5' || model.id === 'claude-fable-5-1')
  )
}
export function summaryThinking(model: ModelInfo): Pick<ProviderRequest, 'thinking' | 'effort'> {
  switch (model.thinkingSpec?.mode) {
    case 'budget':
    case 'adaptive':
      return { thinking: { enabled: false } }
    case 'adaptive-gated':
      return {
        thinking: { enabled: false },
        ...(model.thinkingSpec.disableMaxEffort === undefined
          ? {}
          : { effort: model.thinkingSpec.disableMaxEffort }),
      }
    default:
      return {}
  }
}
export function latestAnchor(entries: readonly TapeEntry[]): TapeEntry | undefined {
  return entries.findLast((entry) => entry.name === 'compaction/anchor')
}
export function isBoundaryRun(entries: readonly TapeEntry[], runId: string): boolean {
  const started = entries.find((e) => e.name === 'execution/run_started' && e.sourceId === runId)
  const cause = (started?.payload as RunStartedPayload | undefined)?.cause
  return cause?.kind === 'user-message' || cause?.kind === 'continue'
}
/** Trigger messages define turns; inserted user messages and resumed Runs do not. */
export function turnStarts(entries: readonly TapeEntry[]): number[] {
  const messages = effectiveMessages(entries)
  const starts: number[] = []
  for (const entry of entries) {
    if (entry.name !== 'execution/run_started') continue
    const cause = (entry.payload as RunStartedPayload).cause
    if (cause.kind !== 'user-message' && cause.kind !== 'continue') continue
    const message = messages.find((m) => m.messageId === cause.messageId)
    // A continue with no new message replays the latest turn, rather than inventing an empty one.
    if (message !== undefined && !starts.includes(message.orderSeq)) starts.push(message.orderSeq)
  }
  return starts.toSorted((a, b) => a - b)
}
export function compactionCut(
  entries: readonly TapeEntry[],
  boundary: boolean,
  keepTurns = COMPACT_KEEP_TURNS,
): { keepFromEntryId: number; coversThroughEntryId: number } | null {
  const starts = turnStarts(entries)
  const keep = starts[Math.max(0, starts.length - 1 - (boundary ? keepTurns : 0))]
  if (keep === undefined) return null
  const previous = latestAnchor(entries)?.payload as CompactionAnchorPayload | undefined
  const lower = previous?.keepFromEntryId ?? 0
  if (!effectiveMessages(entries).some((m) => m.orderSeq >= lower && m.orderSeq < keep)) return null
  return {
    keepFromEntryId: keep,
    coversThroughEntryId: entries.findLast((e) => e.entryId < keep)?.entryId ?? 0,
  }
}
/** 暂定. The most one image costs on Anthropic's high-resolution rows; Zhipu publishes no formula. */
export const IMAGE_TOKENS_MAX = 4_784
/** Both ways of the square of pixels Anthropic counts as one token. */
const IMAGE_PATCH = 28

export function roughTokens(value: unknown): number {
  return Math.ceil(JSON.stringify(value).length / COMPACT_CHARS_PER_TOKEN)
}

/**
 * Message contents by their characters, except the data of an image, there or in a tool result: that
 * is counted by its size in pixels for a model that reads images, and is nothing for one that does
 * not or when no size can be read, as a note goes in its place (fix-image-results §规则 8). What only
 * looks like an image, in a call's arguments say, is sent as it is and counted as it is.
 */
function weighed(
  contents: readonly unknown[],
  model: ModelInfo,
): { readonly contents: readonly unknown[]; readonly images: number } {
  let images = 0
  const without = (content: unknown): unknown => {
    if (!Array.isArray(content)) return content
    return content.map((item: unknown) => {
      const block = item as Partial<Extract<ContentBlock, { type: 'image' | 'tool-response' }>>
      if (block?.type === 'tool-response') return { ...block, content: without(block.content) }
      if (block?.type !== 'image' || typeof block.data !== 'string') return item
      if (model.supportsVision) images += imageTokens(block.data)
      return { ...block, data: '' }
    })
  }
  return { contents: contents.map(without), images }
}

function imageTokens(data: string): number {
  const read = readImage(data)
  if (read === null) return 0
  const patches = Math.ceil(read.width / IMAGE_PATCH) * Math.ceil(read.height / IMAGE_PATCH)
  return Math.min(IMAGE_TOKENS_MAX, patches)
}
export function estimateInput(
  entries: readonly TapeEntry[],
  request: ProviderRequest,
  pendingContent: readonly unknown[] = [],
): number {
  const anchorId = latestAnchor(entries)?.entryId ?? -1
  const latest = entries.findLast(
    (e) =>
      e.name === 'provider/attempt_completed' &&
      e.entryId > anchorId &&
      e.payload['compaction'] === undefined &&
      e.payload['usage'] != null,
  )
  if (latest === undefined) {
    const { contents, images } = weighed(
      request.messages.map((message) => message.content),
      request.model,
    )
    const messages = request.messages.map((message, i) => ({ ...message, content: contents[i] }))
    return roughTokens({ system: request.system, tools: request.tools, messages }) + images
  }
  const fact = latest.payload as unknown as TapeAttemptCompletedPayload
  const usage = fact.usage!
  const input =
    usage.inputTokens +
    (fact.encoder?.wire === 'anthropic-messages'
      ? usage.cacheReadTokens + usage.cacheWriteTokens
      : 0)
  // Its own output is already counted; count only later content facts, never bookkeeping.
  const added = entries
    .filter(
      (e) =>
        e.entryId > latest.entryId &&
        (e.name === 'message/user' ||
          e.name === 'message/continuation' ||
          e.name === 'message/sandbox_release' ||
          e.name === 'message/environment' ||
          e.name === 'message/server_instructions' ||
          e.name === 'tool/result'),
    )
    .map((e) => e.payload['content'])
  added.push(...pendingContent)
  if (added.length === 0) return input + usage.outputTokens
  const { contents, images } = weighed(added, request.model)
  return input + usage.outputTokens + roughTokens(contents) + images
}
