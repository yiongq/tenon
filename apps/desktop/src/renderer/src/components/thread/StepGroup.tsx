import type { ReasoningMessagePartProps, ToolCallMessagePartProps } from '@assistant-ui/react'
import { useAui, useAuiState } from '@assistant-ui/react'
import type { TFunction } from 'i18next'
import { ChevronRight } from 'lucide-react'
import { createContext, useContext, useMemo, useState } from 'react'
import type { Dispatch, JSX, ReactNode, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@/lib/duration'
import { groupSummary, soleCall, stepGroupsOf, thoughtSeconds } from '@/lib/step-groups'
import type { StepGroup as Group, ToolStep } from '@/lib/step-groups'
import {
  CLOSED,
  drawnSteps,
  isGroupOpen,
  openRowOf,
  stepKey,
  toggleGroup,
  toggleRow,
} from '@/lib/step-open'
import type { StepOpenState } from '@/lib/step-open'
import { sentencePieces, summaryPieces } from '@/lib/step-words'
import type { Piece } from '@/lib/step-words'
import { cn } from '@/lib/utils'
import { useSessionSnapshot } from '@/runtime/ChatProvider'
import { useSecondNow } from '@/runtime/clock'
import { useMcp } from '@/runtime/mcp-store'
import { thinkingKeyAt } from '@/runtime/to-thread-messages'
import type { TurnCustom } from '@/runtime/to-thread-messages'
import { ReceiptStatesProvider } from './receipt-states'
import {
  Pieces,
  StepClosure,
  StepMarks,
  StepReceipts,
  ThinkingStepRow,
  ToolStepRow,
  useStepEnd,
} from './StepRow'
import { ThinkingWordsProvider, useThinkingWord } from './ThinkingWord'
import { ToolRow } from './ToolRow'

/**
 * The step groups of a thread (stream-progress §步骤组), worked out once per snapshot, and which are
 * open, kept above the messages: a group is drawn by its first step's slot, so it may move to another
 * message when a page loads above, and must not lose its state when it does.
 */
export interface StepGroupsValue {
  readonly groups: readonly Group[]
  readonly open: StepOpenState
  readonly setOpen: Dispatch<SetStateAction<StepOpenState>>
}

/** Exported for tests, which set which groups and rows are open. */
export const StepGroupsContext = createContext<StepGroupsValue>({
  groups: [],
  open: CLOSED,
  setOpen: () => undefined,
})

export function StepGroupsProvider(props: { readonly children: ReactNode }): JSX.Element {
  const { model, pending, running } = useSessionSnapshot()
  const groups = useMemo(
    () => stepGroupsOf(model.turns, pending, running),
    [model.turns, pending, running],
  )
  const [open, setOpen] = useState(CLOSED)
  const value = useMemo(() => ({ groups, open, setOpen }), [groups, open])
  return (
    <StepGroupsContext value={value}>
      <ThinkingWordsProvider>
        <ReceiptStatesProvider>{props.children}</ReceiptStatesProvider>
      </ThinkingWordsProvider>
    </StepGroupsContext>
  )
}

/** The thread's groups; none outside a provider. */
export function useStepGroups(): readonly Group[] {
  return useContext(StepGroupsContext).groups
}

/**
 * The tool-call slot (§接口「渲染在哪一层」): the whole group when this call opens one, an
 * AskUserQuestion as spec 02 draws it, and nothing for a call some earlier step's group draws.
 */
export function StepToolSlot(props: ToolCallMessagePartProps): JSX.Element | null {
  const { groups } = useContext(StepGroupsContext)
  if (props.toolName === 'AskUserQuestion') return <ToolRow {...props} />
  const group = groups.find((candidate) => candidate.key === props.toolCallId)
  return group === undefined ? null : <StepGroup group={group} />
}

/** The thinking slot: found by its place among the kept thinking parts, never by its words. */
export function StepThinkingSlot(_props: ReasoningMessagePartProps): JSX.Element | null {
  const { groups } = useContext(StepGroupsContext)
  const aui = useAui()
  const custom = useAuiState((s) => s.message.metadata.custom) as unknown as TurnCustom | undefined
  const content = useAuiState((s) => s.message.content)
  const query = aui.part.query as { readonly index?: unknown }
  const key = typeof query.index === 'number' ? thinkingKeyAt(custom, content, query.index) : null
  const group = key === null ? undefined : groups.find((candidate) => candidate.key === key)
  return group === undefined ? null : <StepGroup group={group} />
}

/** Seconds show from 8 on (§步骤组「进行中」). */
const SHOW_SECONDS_FROM_MS = 8000

export function StepGroup(props: { readonly group: Group }): JSX.Element | null {
  const { group } = props
  const { open: state, setOpen } = useContext(StepGroupsContext)
  const steps = drawnSteps(group)
  if (steps.length === 0) return null
  const calls = steps.filter((step): step is ToolStep => step.kind === 'tool')
  const open = isGroupOpen(state, group)
  const onToggle = () => setOpen((was) => toggleGroup(was, group))
  // One call and no thinking: the call's own row is the group, opened straight into its details.
  // Counted with the queued calls (as `soleCall`): a batch whose next call waits its turn stays a
  // group, so it keeps one shape, and its open row, while its calls go one by one.
  if (group.steps.length === 1 && calls.length === 1 && group.state !== 'waiting') {
    const step = calls[0] as ToolStep
    return (
      <div data-testid="step-group" data-state={group.state} className="flex min-w-0 flex-col">
        <ToolStepRow
          step={step}
          open={open}
          onToggle={onToggle}
          alone
          lead={group.state === 'running' ? <Dot /> : null}
          trail={group.state === 'running' ? <Seconds group={group} dot /> : null}
          receipts={<StepReceipts steps={calls} />}
        />
      </div>
    )
  }
  const row = openRowOf(state, group)
  return (
    <div data-testid="step-group" data-state={group.state} className="flex min-w-0 flex-col gap-2">
      <button
        type="button"
        data-testid="step-group-line"
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          'flex min-h-(--t-h-control-compact) min-w-0 items-center gap-1.5 self-start text-left font-sans text-text-muted',
          group.state === 'done' && !open
            ? 'reply-summary ml-5 mr-4 max-w-[min(680px,100%-9*var(--t-space-unit))] py-1 text-ui'
            : 'max-w-full text-body',
        )}
      >
        <GroupLine group={group} open={open} />
        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 transition-[rotate] duration-[var(--t-dur-fast)] ease-snap',
            open && 'rotate-90',
          )}
        />
      </button>
      {group.state === 'done' && !open && soleCall(group) !== null ? (
        <SoleClosure step={soleCall(group) as ToolStep} />
      ) : null}
      <StepReceipts steps={calls} />
      {open ? (
        <div
          data-testid="step-group-box"
          className="flex min-w-0 flex-col rounded-md border border-border-subtle"
        >
          {steps.map((step, index) => {
            const key = stepKey(step)
            const toggle = () => setOpen((was) => toggleRow(was, group, key))
            return (
              <div
                key={key}
                className={cn(
                  'flex min-h-(--t-h-control) min-w-0 flex-col justify-center px-3',
                  index > 0 && 'border-t border-border-subtle',
                )}
              >
                {step.kind === 'tool' ? (
                  <ToolStepRow step={step} open={row === key} onToggle={toggle} />
                ) : (
                  <ThinkingStepRow
                    step={step}
                    open={row === key}
                    onToggle={toggle}
                    live={
                      group.state === 'running' &&
                      index === steps.length - 1 &&
                      step.part.endedAt === null
                    }
                  />
                )}
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

/** The group's one line, by its state (§步骤组「进行中」「等你处理」「做完」). */
function GroupLine(props: { readonly group: Group; readonly open: boolean }): JSX.Element {
  const { t } = useTranslation()
  const { servers } = useMcp()
  const { group } = props
  if (group.state === 'waiting') {
    // As the prototype draws it: a still dot in a ring, then the words on an amber tint.
    return (
      <>
        <span
          aria-hidden
          data-testid="step-group-dot"
          className="mx-1 size-1.5 shrink-0 rounded-pill bg-fill-warning shadow-[0_0_0_2px_var(--t-surface-0),0_0_0_3.5px_var(--t-fill-warning)]"
        />
        <span
          data-testid="step-group-needs-you"
          className="shrink-0 rounded-pill bg-fill-warning/16 px-2 py-0.5 text-text-warning"
        >
          {t('step.needsYou')}
        </span>
      </>
    )
  }
  if (group.state === 'running') {
    const pieces = actionPieces(t, group, servers)
    return (
      <>
        <Dot />
        <span className="flex min-w-0 items-center">
          {pieces === null ? <Word /> : <Pieces pieces={pieces} />}
        </span>
        <Seconds group={group} dot={pieces !== null} />
      </>
    )
  }
  const sole = soleCall(group)
  const pieces = donePieces(t, group, servers)
  return (
    <>
      {pieces.some((piece) => piece.param) ? (
        <span data-testid="step-group-summary" className="flex min-w-0 flex-wrap items-center">
          <Pieces pieces={pieces} wrapTail />
        </span>
      ) : (
        // Counts alone: no object to cut first (§步骤组「做完」), so a summary too long for one line
        // wraps rather than lose its last counts.
        <span data-testid="step-group-summary" className="min-w-0">
          {pieces.map((piece) => piece.text).join('')}
        </span>
      )}
      {/* Closed only: open, the call's own row in the box says it. */}
      {sole === null || props.open ? null : <SoleMarks step={sole} />}
    </>
  )
}

/** A group of one call and its thinking ends its line as that call's row does (05). */
function SoleMarks(props: { readonly step: ToolStep }): JSX.Element {
  const { irreversible } = useStepEnd(props.step, true)
  return <StepMarks step={props.step} irreversible={irreversible} />
}

/** …and says under it what that row says: blocked and stopped keep their closure line. */
function SoleClosure(props: { readonly step: ToolStep }): JSX.Element {
  const { closure } = useStepEnd(props.step, true)
  return <StepClosure closure={closure} />
}

type T = TFunction
type Servers = ReturnType<typeof useMcp>['servers']

/**
 * What the group does now: the first call still going in its latest batch; else, after a call that
 * failed, 「失败：」 with its sentence; else null, for the window's rotating word.
 */
function actionPieces(t: T, group: Group, servers: Servers): Piece[] | null {
  const calls = group.steps.filter((step): step is ToolStep => step.kind === 'tool')
  const trailing: ToolStep[] = []
  for (const step of calls.toReversed()) {
    if (step.status !== 'running' && step.status !== 'queued') break
    trailing.unshift(step)
  }
  const going = trailing.find((step) => step.status === 'running')
  if (going !== undefined) return sentencePieces(t, going.part.name, going.part.input, servers)
  const last = calls.at(-1)
  if (last?.status === 'failed') {
    return [
      { text: t('step.lead.failed'), param: false },
      ...sentencePieces(t, last.part.name, last.part.input, servers),
    ]
  }
  return null
}

/** The rotating word, the same one the wait line writes (§状态行「轮换词」). */
function Word(): JSX.Element {
  const { t } = useTranslation()
  const word = useThinkingWord()
  // The reader gets one fixed word, as the wait line does; the rotating one is only drawn.
  return (
    <>
      <span className="sr-only">{t('status.thinking')}</span>
      <span aria-hidden data-testid="step-group-word">
        {word}
      </span>
    </>
  )
}

/** A finished group's line: a lone call's sentence, the thinking's time, or the summary. */
function donePieces(t: T, group: Group, servers: Servers): Piece[] {
  const calls = group.steps.filter((step): step is ToolStep => step.kind === 'tool')
  if (calls.length === 0) {
    const seconds = thoughtSeconds(group)
    return [
      {
        text:
          seconds === null
            ? t('thinking.label')
            : t('thinking.took', { duration: formatDuration(t, seconds) }),
        param: false,
      },
    ]
  }
  const sole = soleCall(group)
  if (sole !== null) {
    const { name, input } = sole.part
    const sentence = sentencePieces(t, name, input, servers, sole.status === 'done')
    if (sole.status === 'not-run')
      return [{ text: t('step.lead.not-run'), param: false }, ...sentence]
    if (sole.status === 'uncertain')
      return [...sentence, { text: ` ${t('step.uncertain')}`, param: false }]
    return sentence
  }
  return summaryPieces(t, groupSummary(group), servers)
}

function Dot(): JSX.Element {
  return (
    <span
      aria-hidden
      data-testid="step-group-dot"
      className="size-1.5 shrink-0 rounded-pill bg-text-muted animate-ebb"
    />
  )
}

/**
 * Seconds since the group's first step showed in this Run, from 8 on; not read out. After an
 * action 「运行 X · 12 秒」 (stream-progress §给你看的一页); after the rotating word as the wait line
 * writes it, 「琢磨中 12 秒」, so the word hands over unchanged (§状态行「等待行」).
 */
function Seconds(props: { readonly group: Group; readonly dot: boolean }): JSX.Element | null {
  const { t } = useTranslation()
  const { runSince } = useSessionSnapshot()
  const now = useSecondNow()
  const since = props.group.startedAt ?? runSince
  if (since === null || now - since < SHOW_SECONDS_FROM_MS) return null
  return (
    <span aria-hidden data-testid="step-group-seconds" className="shrink-0 text-text-muted">
      {props.dot
        ? t('step.elapsed', { duration: formatDuration(t, Math.floor((now - since) / 1000)) })
        : formatDuration(t, Math.floor((now - since) / 1000))}
    </span>
  )
}
