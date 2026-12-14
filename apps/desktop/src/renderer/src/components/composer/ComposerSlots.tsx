import type { JSX } from 'react'
import { questionsOf } from '@/lib/ask'
import { composerSlot } from '@/lib/composer-slots'
import { useSessionSnapshot, useSessionStore } from '@/runtime/ChatProvider'
import { useMcp } from '@/runtime/mcp-store'
import { composerInput } from '@/runtime/session-ui'
import { ApprovalCard } from '@/components/thread/ApprovalCard'
import { ConnectorStatusNotice } from './ConnectorStatusNotice'
import { AskWidget } from './AskWidget'
import { ComposerBanner } from './ComposerBanner'

/**
 * The one host above the composer (spec 02 §阶段 2 做的组件 `ComposerSlots`; components.md:84): the
 * approval card or the question widget, whichever waits, then the approval mode's strips (06), then
 * the composer (stream-progress §审批卡的位置与排队「先后」). The question is read from the waiting
 * call's own `tool-request` block, live or redrawn.
 */
export function ComposerSlots(): JSX.Element {
  return (
    <>
      <SlotContent />
      <ComposerBanner />
    </>
  )
}

function SlotContent(): JSX.Element | null {
  const store = useSessionStore()
  const snapshot = useSessionSnapshot()
  const pending = snapshot.pending
  const { servers } = useMcp()
  const slot = composerSlot(pending?.waitKind ?? null, servers)
  if (slot?.kind === 'connecting') return <ConnectorStatusNotice name={slot.name} />
  if (pending?.waitKind === 'approval') return <CardSlot />
  if (pending?.waitKind !== 'question') return null
  const call = snapshot.model.turns
    .flatMap((turn) => turn.parts)
    .find((part) => part.kind === 'tool' && part.callKey === pending.callKey)
  if (call?.kind !== 'tool') return null
  const questions = questionsOf(call.input)
  if (questions.length === 0) return null
  return (
    <div data-testid="composer-slots">
      {/* A new question is a new widget: nothing chosen for the last one carries over. */}
      <AskWidget
        key={pending.requestId}
        questions={questions}
        onAnswer={(answers) => store.answerQuestion(answers)}
      />
    </div>
  )
}

/**
 * The one card that waits (stream-progress §审批卡的位置与排队): here, not under its group, and nothing
 * for the calls of its batch still to come. It asks about its own call, or a subtask's (the one the
 * Agent call it hangs on is waiting for). At most half the window high: past that the card scrolls in
 * here with its button row kept at the bottom. The card is 02's, as it was; only this box is new.
 * Answered, the focus goes to the message box (a new card never takes it).
 */
function CardSlot(): JSX.Element | null {
  const store = useSessionStore()
  const snapshot = useSessionSnapshot()
  const pending = snapshot.pending
  if (pending?.waitKind !== 'approval') return null
  const own = pending.card.sessionId === store.sessionId
  const call = own
    ? snapshot.model.turns
        .flatMap((turn) => turn.parts)
        .find((part) => part.kind === 'tool' && part.callKey === pending.anchorCallKey)
    : undefined
  const asked = own
    ? call?.kind === 'tool'
      ? { name: call.name, input: call.input }
      : null
    : snapshot.pendingCall
  if (asked === null) return null
  return (
    <div
      data-testid="composer-card"
      className="flex max-h-[50vh] min-h-0 flex-col overflow-y-auto rounded-md [&>fieldset>*:last-child]:sticky [&>fieldset>*:last-child]:bottom-0 [&>fieldset>*:last-child]:bg-surface-1"
    >
      {/* A new requestId is a new card (02 §最小审批卡「数据」): it mounts afresh, with no focus or
          expanded change carried over from the card it replaced. */}
      <ApprovalCard
        key={pending.card.requestId}
        pending={pending}
        since={snapshot.pendingSince}
        toolName={asked.name}
        input={asked.input}
        onRespond={(decision) => {
          void store.respond(decision)
          composerInput()?.focus()
        }}
      />
    </div>
  )
}
