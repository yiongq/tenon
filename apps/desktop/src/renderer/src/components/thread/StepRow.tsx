import type { ToolOutcomeViewContract } from '@tenon-app/contracts'
import { AlertTriangle, ChevronRight } from 'lucide-react'
import type { JSX, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ClampBox } from '@/components/ui/clamp-box'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { THINKING_CLAMP } from '@/lib/clamp'
import { formatDuration } from '@/lib/duration'
import { callSnapshot } from '@/lib/snapshots'
import type { Step, ToolStep } from '@/lib/step-groups'
import { sentencePieces } from '@/lib/step-words'
import type { Piece } from '@/lib/step-words'
import { toolMarker, toolRowEffect } from '@/lib/tool-row-effect'
import { cn } from '@/lib/utils'
import { useSessionSnapshot } from '@/runtime/ChatProvider'
import { useMcp } from '@/runtime/mcp-store'
import { useSnapshotRounds } from '@/runtime/SnapshotProvider'
import type { Answered } from '@/runtime/session-store'
import { Markdown } from './StreamdownText'
import {
  AnsweredRow,
  BLOCK_CODES,
  BlockedNotice,
  ReloginButton,
  SandboxNotice,
  ToolDetails,
} from './ToolRow'

/**
 * A row of an open step group (stream-progress §步骤组「展开」): a call's sentence, verb muted and
 * object in the text colour, its end marker and closure by how the step closed (`step.status`, never
 * the outcome alone: a call its Run left behind may have no outcome and still have closed), and its
 * details when open, the answered card's facts below them. Receipts are the group's, not the row's.
 */

/**
 * Tenon's words muted and kept whole; a value from the call in the text colour, cut with an ellipsis
 * first and read in full on hover (design system ToolRow).
 */
export function Pieces(props: {
  readonly pieces: readonly Piece[]
  /**
   * In a wrapping line (a group's summary): the words after the last object go whole to a line of
   * their own when they do not fit beside it, and wrap there, so they are never cut; the object
   * takes the rest of the first line and is cut there alone.
   */
  readonly wrapTail?: boolean
}): JSX.Element {
  // Keyed by where each piece starts in the sentence: the same for the same sentence.
  const keyed = props.pieces.map((piece, index) => ({
    piece,
    key: props.pieces.slice(0, index).reduce((sum, before) => sum + before.text.length, 0),
  }))
  const lastParam = props.pieces.findLastIndex((piece) => piece.param)
  return (
    <>
      {keyed.map(({ piece, key }, index) => {
        if (piece.param) {
          return (
            <span
              key={key}
              data-param
              title={piece.text}
              className={cn(
                'min-w-0 truncate text-text-primary',
                props.wrapTail === true && 'max-w-max grow basis-0',
              )}
            >
              {piece.text}
            </span>
          )
        }
        const tail = props.wrapTail === true && index > lastParam
        return (
          <span
            key={key}
            className={
              tail
                ? 'max-w-full shrink-0 whitespace-pre-wrap text-text-muted'
                : 'shrink-0 whitespace-pre text-text-muted'
            }
          >
            {piece.text}
          </span>
        )
      })}
    </>
  )
}

/** The answered card's facts for a call: this window's answer, or the one its outcome recorded. */
export function answeredOf(
  answered: ReadonlyMap<string, Answered>,
  callKey: string,
  outcome: ToolOutcomeViewContract | null,
): Answered | null {
  const kept = answered.get(callKey)
  if (kept !== undefined) return kept
  const approval = outcome?.approval
  return approval !== undefined && (approval.outcome === 'allowed' || approval.outcome === 'denied')
    ? { outcome: approval.outcome, scope: approval.scope, target: approval.target, subtask: false }
    : null
}

/**
 * The closure line under an open row (§步骤组「展开」): by how the step closed first, then by the
 * outcome's source. A blocked call has its receipt instead; a call that went through, or failed with
 * no source, has none.
 */
export function closureKeyOf(step: ToolStep, answered: Answered | null): string | null {
  const outcome = step.part.outcome
  if (step.status === 'uncertain') return 'step.uncertain'
  if (outcome === null || outcome.state === 'completed' || outcome.source === null) return null
  if (step.status === 'blocked' || BLOCK_CODES.has(outcome.source)) return null
  if (outcome.sandbox !== undefined) return null
  if (step.status === 'not-run' && (outcome.source === 'stopped' || outcome.source === 'app-exit'))
    return 'confirm.notRun'
  // A subtask's Agent call a new message cut while its card waited: stopped, not superseded.
  if (step.status === 'stopped' && outcome.source === 'superseded') return 'closure.stopped'
  if (outcome.source === 'user-rejected') {
    // The call denied says so on its answered line; a later one the deny closed did not run.
    if (answered?.outcome === 'denied') return null
    if (outcome.approval === undefined) return 'confirm.notRun'
  }
  return `closure.${outcome.source}`
}

/**
 * How a call's line ends and what is said under it, the same for its row and for the line of a group
 * it is the one call of (§步骤组「做完」): its effect, the answered card, whether it is marked
 * irreversible, and its closure line. `alone`: the line says not-run and may-have-run itself, so
 * those have no closure line.
 */
export function useStepEnd(step: ToolStep, alone: boolean) {
  const snapshot = useSessionSnapshot()
  const rounds = useSnapshotRounds()
  const { callKey, name, outcome } = step.part
  const saved = callSnapshot(rounds.data?.rounds ?? [], callKey)
  const effect = toolRowEffect(outcome, name, saved?.canRestore === true)
  const answered = answeredOf(snapshot.answered, callKey, outcome)
  const said = alone && (step.status === 'not-run' || step.status === 'uncertain')
  return {
    effect,
    answered,
    irreversible: effect?.marker === true && toolMarker(outcome) !== 'failed',
    closure: said ? null : closureKeyOf(step, answered),
  }
}

/** The line's end: red 「没做成」 for a call that failed, the irreversible mark (05). */
export function StepMarks(props: {
  readonly step: ToolStep
  readonly irreversible: boolean
}): JSX.Element {
  const { t } = useTranslation()
  return (
    <>
      {props.step.status === 'failed' ? (
        <span data-testid="tool-effect-marker" className="shrink-0 text-text-danger">
          {t('tool.did.failed')}
        </span>
      ) : null}
      {props.irreversible ? (
        <Tooltip>
          <TooltipTrigger render={<span />} data-testid="tool-effect-marker" className="shrink-0">
            <AlertTriangle aria-hidden className="inline size-3 text-text-muted" />
            <span className="sr-only">{t('tool.did.irreversible')}</span>
          </TooltipTrigger>
          <TooltipContent className="w-max max-w-none whitespace-nowrap [&>[data-slot=tooltip-arrow]]:hidden">
            {t('tool.did.irreversible')}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </>
  )
}

/** The closure line under a call's line (未执行, 已停止。…). */
export function StepClosure(props: { readonly closure: string | null }): JSX.Element | null {
  const { t } = useTranslation()
  if (props.closure === null) return null
  return (
    <p data-testid="tool-row-closure" className="text-micro text-text-muted">
      {t(props.closure as never)}
    </p>
  )
}

export function ToolStepRow(props: {
  readonly step: ToolStep
  readonly open: boolean
  readonly onToggle: () => void
  /** Drawn alone, as the whole group: its collapsed line says not-run and may-have-run itself. */
  readonly alone?: boolean
  /** Before the sentence (the in-progress dot) and after it (the seconds). */
  readonly lead?: ReactNode
  readonly trail?: ReactNode
  /** Between the closure and the details: the group's receipts when the row is the group. */
  readonly receipts?: ReactNode
}): JSX.Element {
  const { t } = useTranslation()
  const snapshot = useSessionSnapshot()
  const { servers } = useMcp()
  const { step } = props
  const { callKey, name, input, outcome } = step.part
  const { effect, answered, irreversible, closure } = useStepEnd(step, props.alone === true)
  const status = step.status
  const pieces = sentencePieces(t, name, input, servers, status === 'done')
  const notRunLead = props.alone === true && status === 'not-run'
  return (
    <div
      data-testid="tool-row"
      data-call-key={callKey}
      data-status={status}
      className="flex min-w-0 flex-col gap-2 font-sans text-ui"
    >
      <button
        type="button"
        data-testid="tool-row-line"
        aria-expanded={props.open}
        onClick={props.onToggle}
        className={cn(
          'flex min-h-(--t-h-control-nested) min-w-0 items-center gap-1.5 text-left',
          props.alone ? 'ml-5 mr-4 max-w-[680px]' : 'w-full',
        )}
      >
        {props.lead}
        <span className={cn('flex min-w-0 items-center', status === 'running' && 'glint-text')}>
          {notRunLead ? (
            <span className="shrink-0 whitespace-pre text-text-muted">
              {t('step.lead.not-run')}
            </span>
          ) : null}
          <Pieces pieces={pieces} />
        </span>
        <StepMarks step={step} irreversible={irreversible} />
        {props.alone === true && status === 'uncertain' ? (
          <span className="shrink-0 text-text-muted">{t('step.uncertain')}</span>
        ) : null}
        {status === 'running' ? <span className="sr-only">{t('tool.running')}</span> : null}
        {props.trail}
        <ChevronRight
          aria-hidden
          data-testid="tool-row-chevron"
          className={cn(
            'size-3.5 shrink-0 text-text-muted transition-[rotate] duration-[var(--t-dur-fast)] ease-snap',
            props.open && 'rotate-90',
          )}
        />
      </button>
      <StepClosure closure={closure} />
      {props.receipts}
      {props.open ? (
        <div className={cn('unfold', props.alone && 'mx-4 max-w-[736px]')}>
          <ToolDetails
            callKey={callKey}
            toolName={name}
            input={input}
            outcome={outcome}
            effect={effect}
          >
            {answered === null ? null : (
              <AnsweredRow
                answered={answered}
                input={input}
                toolName={name}
                host={snapshot.answeredHosts.get(callKey)}
              />
            )}
          </ToolDetails>
        </div>
      ) : null}
    </div>
  )
}

/** A thinking step: 「思考了 N 秒」, 「思考」 when redrawn; open, its text as Markdown. */
export function ThinkingStepRow(props: {
  readonly step: Extract<Step, { kind: 'thinking' }>
  readonly open: boolean
  readonly onToggle: () => void
  /** Still being written: the reply runs and nothing has followed it. */
  readonly live: boolean
}): JSX.Element {
  const { t } = useTranslation()
  const { startedAt, endedAt, text } = props.step.part
  const seconds =
    startedAt === null || endedAt === null
      ? null
      : Math.max(1, Math.floor((endedAt - startedAt) / 1000))
  const label = props.live
    ? t('status.thinking')
    : seconds === null
      ? t('thinking.label')
      : t('thinking.took', { duration: formatDuration(t, seconds) })
  return (
    <div data-testid="thinking-row" className="flex min-w-0 flex-col gap-2 font-sans text-ui">
      <button
        type="button"
        aria-expanded={props.open}
        data-testid="thinking-toggle"
        onClick={props.onToggle}
        className="flex min-h-(--t-h-control-nested) w-full items-center gap-1.5 text-left text-text-muted"
      >
        <span data-testid="thinking-label">{label}</span>
        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 transition-[rotate] duration-[var(--t-dur-fast)] ease-snap',
            props.open && 'rotate-90',
          )}
        />
      </button>
      {props.open ? (
        <ClampBox rule={THINKING_CLAMP} testId="thinking-text" className="pb-2">
          <Markdown
            text={text}
            running={props.live}
            fade={false}
            className="font-sans text-[length:var(--t-size-ui-sm)] leading-[var(--t-leading-ui-sm)] text-text-muted"
          />
        </ClampBox>
      ) : null}
    </div>
  )
}

/**
 * The receipts a group's steps carry, in step order, under the group's line (§步骤组「回执挂在组行下」;
 * D4): each opens with its step's sentence. Never inside the part that collapses, so a release
 * clicked stays 「已放行」 however the group opens and closes.
 */
export function StepReceipts(props: { readonly steps: readonly ToolStep[] }): JSX.Element | null {
  const { t } = useTranslation()
  const snapshot = useSessionSnapshot()
  const { servers } = useMcp()
  const items = props.steps.flatMap((step) => {
    const { callKey, name, input, outcome } = step.part
    if (outcome === null) return []
    const effect = toolRowEffect(outcome, name, false)
    const blocked = outcome.source !== null && BLOCK_CODES.has(outcome.source)
    if (outcome.sandbox === undefined && !blocked && !effect?.loginServerId) return []
    return [{ step, callKey, name, input, outcome, effect, blocked }]
  })
  if (items.length === 0) return null
  return (
    <div data-testid="step-receipts" className="flex min-w-0 flex-col gap-2 font-sans text-ui-sm">
      {items.map(({ callKey, name, input, outcome, effect, blocked, step }) => (
        <div key={callKey} data-call-key={callKey} className="flex min-w-0 flex-col gap-1">
          <p data-testid="receipt-step" className="flex min-w-0 items-center">
            <Pieces pieces={sentencePieces(t, name, input, servers, step.status === 'done')} />
          </p>
          {effect?.loginServerId ? <ReloginButton serverId={effect.loginServerId} /> : null}
          {outcome.sandbox !== undefined ? (
            <SandboxNotice callKey={callKey} outcome={outcome} sandbox={outcome.sandbox} />
          ) : blocked ? (
            <BlockedNotice
              callKey={callKey}
              outcome={outcome}
              toolName={name}
              profile={snapshot.facts?.profile ?? 'chat'}
            />
          ) : null}
        </div>
      ))}
    </div>
  )
}
