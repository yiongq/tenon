import type { JSX } from 'react'
import { composerSlot } from '@/lib/composer-slots'
import { useSessionSnapshot, useSessionStore } from '@/runtime/ChatProvider'
import { useMcp } from '@/runtime/mcp-store'
import { composerInput } from '@/runtime/session-ui'
import { ApprovalCard } from '@/components/thread/ApprovalCard'
import { ConnectorStatusNotice } from './ConnectorStatusNotice'
import { ComposerBanner } from './ComposerBanner'

// Approvals keep their slot. A question in the thread still suppresses the connecting notice.
export function ComposerSlots(): JSX.Element {
  return (
    <>
      <SlotContent />
      <ComposerBanner />
    </>
  )
}

function SlotContent(): JSX.Element | null {
  const snapshot = useSessionSnapshot()
  const pending = snapshot.pending
  const { servers } = useMcp()
  const slot = composerSlot(pending?.waitKind ?? null, servers)
  if (slot?.kind === 'connecting') return <ConnectorStatusNotice name={slot.name} />
  return slot?.kind === 'approval' ? <CardSlot /> : null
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
