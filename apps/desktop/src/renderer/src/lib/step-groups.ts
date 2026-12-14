import type { ToolOutcomeViewContract } from '@tenon-app/contracts'
import type { SessionSnapshot } from '../runtime/session-store'
import type { ThinkingPart, ToolPart, Turn } from '../runtime/thread-model'
import { toolCategory } from './tool-row-effect'

/**
 * A reply's thinking and tool calls, gathered into step groups (stream-progress §步骤组): where a
 * group begins and ends, how each step closed, and what a finished group's one line counts. Data
 * only, and one function for a live thread and a redrawn one: the words are the component's.
 */

/**
 * How a step closed; one with no outcome yet is `running`, `waiting` (on its card) or `queued`, and
 * `uncertain` once its Run has ended without writing one.
 */
export type StepStatus =
  | 'done'
  | 'failed'
  | 'blocked'
  | 'stopped'
  | 'not-run'
  | 'uncertain'
  | 'running'
  | 'waiting'
  | 'queued'

export type ToolStep = {
  readonly kind: 'tool'
  readonly part: ToolPart
  readonly status: StepStatus
}

/** A thinking step's `key` is its message id and place in it, as a group that opens with it is keyed. */
export type Step =
  | { readonly kind: 'thinking'; readonly part: ThinkingPart; readonly key: string }
  | ToolStep

export interface StepGroup {
  /** Its first call's key, or its first thinking's message id and place in it. */
  readonly key: string
  /** The message the whole group is drawn in. */
  readonly firstTurnId: string
  /** `queued` steps included: they are known, and not drawn (§排队的步骤). */
  readonly steps: readonly Step[]
  readonly state: 'running' | 'waiting' | 'done'
  /** When its first step appeared in the Run now going; null when that was an earlier Run, or redrawn. */
  readonly startedAt: number | null
}

type Pending = SessionSnapshot['pending']

const QUESTION = 'AskUserQuestion'

export function stepGroupsOf(
  turns: readonly Turn[],
  pending: Pending,
  running: boolean,
): StepGroup[] {
  const endedRuns = new Set(turns.flatMap((turn) => (turn.end === undefined ? [] : [turn.run])))
  const drafts: Array<Pick<StepGroup, 'key' | 'firstTurnId' | 'startedAt'> & { steps: Step[] }> = []
  // The group the next step joins; null once something cut it. Still open at the end: the round's
  // latest thing.
  let open: (typeof drafts)[number] | null = null
  // The last place a live Run ended for good. A call still open up to there has no Run left to close it.
  const lastEnd = turns.findLastIndex(endedForGood)
  for (const [at, turn] of turns.entries()) {
    // A reply typed at a question is not drawn until it turns out to be a message.
    if (turn.answering === true) continue
    if (turn.role === 'user') {
      open = null
      continue
    }
    const statuses = statusesOf(turn, pending, at <= lastEnd)
    for (const [index, part] of turn.parts.entries()) {
      if (part.kind === 'text') {
        if (part.text.trim() !== '') open = null
        continue
      }
      if (part.kind === 'thinking' && part.text.trim() === '') continue
      if (part.kind === 'tool' && part.name === QUESTION) {
        open = null
        continue
      }
      if (open === null) {
        const seenAt = part.kind === 'tool' ? part.seenAt : part.startedAt
        open = {
          key: part.kind === 'tool' ? part.callKey : `${turn.id}:${String(index)}`,
          firstTurnId: turn.id,
          startedAt: endedRuns.has(turn.run) ? null : seenAt,
          steps: [],
        }
        drafts.push(open)
      }
      open.steps.push(
        part.kind === 'tool'
          ? { kind: 'tool', part, status: statuses.get(part) as StepStatus }
          : { kind: 'thinking', part, key: `${turn.id}:${String(index)}` },
      )
    }
    // Only a live thread knows where a Run ended; its failure card hangs there.
    if (endedForGood(turn)) open = null
  }
  return drafts
    .filter(({ steps }) =>
      steps.some((step) => step.kind === 'thinking' || step.status !== 'queued'),
    )
    .map((draft) => ({
      key: draft.key,
      firstTurnId: draft.firstTurnId,
      steps: draft.steps,
      state: stateOf(draft.steps, running && draft === open),
      startedAt: draft.startedAt,
    }))
}

function endedForGood(turn: Turn): boolean {
  return turn.end !== undefined && turn.end.endReason?.code !== 'paused'
}

function stateOf(steps: readonly Step[], latest: boolean): StepGroup['state'] {
  const calls = steps.filter((step) => step.kind === 'tool')
  if (calls.some((step) => step.status === 'waiting')) return 'waiting'
  // An open call keeps the group going with no Run: it paused, and its card is not read back yet.
  // A queued call is open too, even when a redraw puts it in a group of its own.
  const open = calls.some((step) => step.status === 'running' || step.status === 'queued')
  return latest || open ? 'running' : 'done'
}

/**
 * One reply's calls are one batch. The first still open is the one waited on or running — the one a
 * card or a question hangs on, when one does — and the open ones behind it have not had their turn.
 * `leftOpen`: the Run ended without closing them, so they may have run; a later closure replaces that.
 */
function statusesOf(
  turn: Turn,
  pending: Pending,
  leftOpen: boolean,
): ReadonlyMap<ToolPart, StepStatus> {
  const calls = turn.parts.filter((part) => part.kind === 'tool')
  const openCalls = calls.filter((part) => part.outcome === null)
  const waitsOn = pending?.waitKind === 'approval' ? pending.anchorCallKey : pending?.callKey
  const anchor = openCalls.find((part) => part.callKey === waitsOn)
  const first = anchor ?? openCalls[0]
  let behind = false
  return new Map(
    calls.map((part) => {
      if (part.outcome !== null) return [part, closedStatus(part.outcome)]
      if (leftOpen && anchor === undefined) return [part, 'uncertain']
      if (behind) return [part, 'queued']
      behind = part === first
      return [part, part.callKey === waitsOn ? 'waiting' : 'running']
    }),
  )
}

type Source = NonNullable<ToolOutcomeViewContract['source']>

const BLOCKED: ReadonlySet<Source> = new Set([
  'policy',
  'user-disabled',
  'protected',
  'inspector',
  'sandbox',
])
/** Never ran, whatever state was written with it. */
const NEVER_RAN: ReadonlySet<Source> = new Set([
  'user-rejected',
  'superseded',
  'step-limit',
  'blocked-repeatedly',
])
/** The Run stopped or ended: never ran only where the call had not gone out yet. */
const RUN_ENDED: ReadonlySet<Source> = new Set([
  'stopped',
  'app-exit',
  'output-truncated',
  'no-progress',
  'usage-limit',
  'content-filter',
  'provider-error',
])

/** §一步的结局, first match from the top. */
function closedStatus(outcome: ToolOutcomeViewContract): StepStatus {
  const { state, source } = outcome
  const answer = outcome.approval?.outcome
  if (state === 'uncertain') return 'uncertain'
  // A sub-agent stopped half way by a new message: it did run.
  if (state === 'aborted' && source === 'superseded') return 'stopped'
  if ((source !== null && BLOCKED.has(source)) || answer === 'denied-on-rejudge') return 'blocked'
  if (answer === 'denied' || answer === 'cancelled-by-stop' || answer === 'superseded') {
    return 'not-run'
  }
  if (source !== null && NEVER_RAN.has(source)) return 'not-run'
  if (state === 'not-run' && (source === null || RUN_ENDED.has(source))) return 'not-run'
  if (source === 'stopped' || source === 'app-exit') return 'stopped'
  if (source !== null || (state === 'completed' && outcome.isError === true)) return 'failed'
  return 'done'
}

/** The kinds in the order a summary lists them; by the tool's name alone, never its annotations. */
export const KINDS = [
  'read',
  'search',
  'edit',
  'delete',
  'command',
  'network',
  'connector',
  'agent',
] as const
export type StepKind = (typeof KINDS)[number]

function kindOf(part: ToolPart): StepKind {
  const category = toolCategory(part.name)
  if (category === null) return 'agent'
  return category === 'write' ? 'edit' : category === 'online' ? 'network' : category
}

/** The steps that did not go through, in the order a summary lists them. */
export const NOT_DONE = ['failed', 'blocked', 'stopped', 'not-run', 'uncertain'] as const

/**
 * A finished group's line, item by item: what was done by kind; the step it opens with (`lead`:
 * 「失败：…」「没执行：…」) when nothing was, with how many `more` closed the same way; the kinds
 * alone when there is neither; then how many steps closed each other way.
 */
export type SummaryItem =
  | { readonly kind: 'done'; readonly key: StepKind; readonly count: number }
  | { readonly kind: 'lead'; readonly key: 'failed' | 'not-run'; readonly step: ToolPart }
  | { readonly kind: 'more'; readonly key: 'failed' | 'not-run'; readonly count: number }
  | { readonly kind: 'category'; readonly key: StepKind }
  | { readonly kind: 'outcome'; readonly key: (typeof NOT_DONE)[number]; readonly count: number }

/** Empty until the group is done, and for a group of thinking alone (`thoughtSeconds`). */
export function groupSummary(group: StepGroup): readonly SummaryItem[] {
  if (group.state !== 'done') return []
  const calls = group.steps.filter((step) => step.kind === 'tool')
  const closedAs = (status: StepStatus): ToolPart[] =>
    calls.filter((step) => step.status === status).map((step) => step.part)
  const outcomes = (except?: StepStatus): SummaryItem[] =>
    NOT_DONE.filter((key) => key !== except).flatMap((key) => {
      const count = closedAs(key).length
      return count === 0 ? [] : [{ kind: 'outcome', key, count }]
    })

  const went = closedAs('done')
  // Reading back output this session spilled is not work to report.
  const counted = went.filter((part) => part.outcome?.permission?.code !== 'own-output-read')
  if (counted.length > 0) {
    const done = KINDS.flatMap((key): SummaryItem[] => {
      const count = countOf(
        key,
        counted.filter((part) => kindOf(part) === key),
      )
      return count === 0 ? [] : [{ kind: 'done', key, count }]
    })
    return [...done, ...outcomes()]
  }

  const rest = calls.filter((step) => step.status !== 'done')
  if (rest.length === 0) return went.length === 0 ? [] : [{ kind: 'category', key: 'read' }]
  const leads = rest.some((step) => step.status === 'failed')
    ? 'failed'
    : rest.every((step) => step.status === 'not-run')
      ? 'not-run'
      : null
  if (leads === null) {
    const kinds = new Set(rest.map((step) => kindOf(step.part)))
    return [
      ...KINDS.filter((key) => kinds.has(key)).map((key) => ({ kind: 'category', key }) as const),
      ...outcomes(),
    ]
  }
  const named = closedAs(leads)
  return [
    { kind: 'lead', key: leads, step: named[0] as ToolPart },
    ...(named.length > 1 ? [{ kind: 'more', key: leads, count: named.length - 1 } as const] : []),
    ...outcomes(leads),
  ]
}

/** Files are counted by path, everything else by call. */
function countOf(kind: StepKind, parts: readonly ToolPart[]): number {
  if (kind !== 'read' && kind !== 'edit' && kind !== 'delete') return parts.length
  // A call with no path still counts as one: a step that went through is never left out.
  return new Set(
    parts.map(({ input, callKey }) =>
      typeof input.file_path === 'string' ? `path:${input.file_path}` : `call:${callKey}`,
    ),
  ).size
}

/** The group's one call, whose own sentence stands in for a summary; null for none or several. */
export function soleCall(group: StepGroup): ToolStep | null {
  const calls = group.steps.filter((step) => step.kind === 'tool')
  return calls.length === 1 ? (calls[0] as ToolStep) : null
}

/**
 * How long the group thought, in whole seconds, at least 1; null when it did not think, or a redraw
 * has no timing.
 */
export function thoughtSeconds(group: StepGroup): number | null {
  const thoughts = group.steps.flatMap((step) => (step.kind === 'thinking' ? [step.part] : []))
  if (thoughts.length === 0) return null
  let total = 0
  for (const { startedAt, endedAt } of thoughts) {
    if (startedAt === null || endedAt === null) return null
    total += endedAt - startedAt
  }
  return Math.max(1, Math.floor(total / 1000))
}
