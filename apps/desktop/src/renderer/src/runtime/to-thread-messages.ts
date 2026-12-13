import type { Round } from '../lib/snapshots'
import type { ThreadMessageLike } from '@assistant-ui/react'
import { retryable, summaryBefore, summarizeCalls } from './thread-model'
import type { RunEnd, ThreadModel, Turn, TurnSummary } from './thread-model'

/**
 * The model as assistant-ui draws it. What assistant-ui has no part for — the failure card, the
 * summary line, thinking timings — travels in `metadata.custom`, read back by the message's own
 * components; a tool call's `toolCallId` is its `callKey`, the one key the whole interface shares.
 */
export interface TurnCustom {
  readonly turnId: string
  readonly historicalSummary?: { readonly runId: string; readonly summary: TurnSummary | null }
  readonly end?: RunEnd
  readonly summary?: TurnSummary
  readonly retryable?: boolean
  readonly thinking?: ReadonlyArray<{
    readonly startedAt: number | null
    readonly endedAt: number | null
  }>
  /**
   * Each kept thinking part's place in the turn, in the form a step group's key takes
   * (`<turn id>:<index in turn.parts>`), one per reasoning part assistant-ui keeps, in order.
   */
  readonly thinkingKeys?: readonly string[]
}

/**
 * The key a reasoning part goes by in the step groups (stream-progress §接口), from its index in the
 * content assistant-ui kept: by how many reasoning parts come before it, never by its words, as two
 * blocks may say the same.
 */
export function thinkingKeyAt(
  custom: TurnCustom | undefined,
  content: ReadonlyArray<{ readonly type: string }>,
  index: number,
): string | null {
  const place = content.slice(0, index).filter((part) => part.type === 'reasoning').length
  return custom?.thinkingKeys?.[place] ?? null
}

export function toThreadMessages(
  model: ThreadModel,
  rounds: readonly Round[] = [],
  historicalModel: ThreadModel = model,
): ThreadMessageLike[] {
  // A reply typed while a question waits is drawn only once it turns out to be a message.
  const turns = model.turns.filter((turn) => turn.answering !== true)
  return turns.map((turn, index) => {
    const round =
      turn.end === undefined && turn.role === 'assistant'
        ? rounds.find((candidate) => candidate.endMessageId === turn.id)
        : undefined
    // Live ends own their line. A refresh must never add a second, historical settlement.
    const history =
      round === undefined ||
      turns.some(
        (candidate) =>
          candidate.end !== undefined && round.runIds.includes(candidate.end.runId ?? ''),
      )
        ? undefined
        : {
            runId: round.runIds.at(-1) ?? round.roundRunId,
            summary: summarizeCalls(
              historicalModel.turns.map((candidate) => ({
                ...candidate,
                parts: candidate.parts.filter(
                  (part) =>
                    part.kind === 'tool' && round.runIds.includes(part.callKey.split(':')[0]!),
                ),
              })),
              historicalModel.childSessions,
            ),
          }
    return toMessage(turns, turn, index, model.childSessions, history)
  })
}

function toMessage(
  turns: readonly Turn[],
  turn: Turn,
  index: number,
  childSessions: ThreadModel['childSessions'],
  historicalSummary: TurnCustom['historicalSummary'],
): ThreadMessageLike {
  // One timing per reasoning part assistant-ui keeps: it drops a blank one (fromThreadMessageLike),
  // and ThinkingBlock finds its timing by its place among the kept ones.
  const kept = turn.parts.flatMap((part, at) =>
    part.kind === 'thinking' && part.text.trim() !== '' ? [{ part, at }] : [],
  )
  const thinking = kept.map(({ part }) => ({ startedAt: part.startedAt, endedAt: part.endedAt }))
  const thinkingKeys = kept.map(({ at }) => `${turn.id}:${String(at)}`)
  const custom: TurnCustom = {
    turnId: turn.id,
    ...(historicalSummary === undefined ? {} : { historicalSummary }),
    ...(turn.end === undefined ? {} : { end: turn.end }),
    ...(turn.end === undefined || turn.end.endReason?.code === 'paused'
      ? {}
      : (() => {
          const summary = summaryBefore(turns, index, childSessions)
          return summary === null ? {} : { summary }
        })()),
    ...(turn.end === undefined ? {} : { retryable: retryable(turns, index) }),
    ...(thinking.length === 0 ? {} : { thinking, thinkingKeys }),
  }
  const content = turn.parts.map((part) => {
    switch (part.kind) {
      case 'text':
        return { type: 'text' as const, text: part.text }
      case 'thinking':
        return { type: 'reasoning' as const, text: part.text }
      case 'tool':
        return {
          type: 'tool-call' as const,
          toolCallId: part.callKey,
          toolName: part.name,
          args: part.input as never,
          ...(part.outcome === null ? {} : { result: part.outcome }),
        }
    }
  })
  return {
    id: turn.id,
    role: turn.role,
    createdAt: new Date(turn.createdAt),
    content,
    metadata: { custom: custom as unknown as Record<string, unknown> },
    ...(turn.role === 'assistant' ? { status: statusOf(turn) } : {}),
  }
}

function statusOf(turn: Turn): NonNullable<ThreadMessageLike['status']> {
  switch (turn.status) {
    case 'running':
      return { type: 'running' }
    case 'aborted':
      return { type: 'incomplete', reason: 'cancelled' }
    case 'error':
      return {
        type: 'incomplete',
        reason: 'error',
        error: { code: turn.end?.errorCode ?? 'unknown' },
      }
    case 'complete':
      return { type: 'complete', reason: 'stop' }
  }
}
