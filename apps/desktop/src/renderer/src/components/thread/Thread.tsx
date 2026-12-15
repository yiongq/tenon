import { cn } from '@/lib/utils'
import { unfinishedRestore } from '@/lib/snapshots'
import { useSnapshotRounds } from '@/runtime/SnapshotProvider'
import { ThreadPrimitive, useThreadViewportStore } from '@assistant-ui/react'
import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { ComposerSlots } from '@/components/composer/ComposerSlots'
import { useSessionSnapshot, useSessionStore } from '@/runtime/ChatProvider'
import { Composer } from './Composer'
import { EarlierTop } from './EarlierTop'
import { EmptyThread } from './EmptyThread'
import { AssistantMessage, UserMessage } from './Message'
import { ScrollToLatest } from './ScrollToLatest'
import { StatusLine } from './StatusLine'
import { StepGroupsProvider } from './StepGroup'
import { PendingApprovalBanner, QueuedBubbles, ResumeRow } from './ThreadExtras'

/**
 * A message the user just sent comes into view, as phase 1's runtime did on each Run's start: this
 * runtime never reports running (sending during a Run queues), so assistant-ui's own follow never
 * fires. Keyed on the newest turn this window sent.
 */
function FollowOnSend(): null {
  const viewport = useThreadViewportStore()
  const { model } = useSessionSnapshot()
  const sent = model.turns.findLast((turn) => turn.optimistic === true)?.id ?? null
  useEffect(() => {
    if (sent !== null) viewport.getState().scrollToBottom({ behavior: 'auto' })
  }, [sent, viewport])
  return null
}

/** Places whose own Esc comes first: a card (Esc = 拒绝), a dialog, a menu. */
const OWN_ESCAPE =
  '[data-testid="approval-card"], [role="dialog"], [role="alertdialog"], [role="menu"]'

/**
 * An open dialog or menu owns Esc wherever focus is: Base UI moves focus into a popup a moment
 * after it opens, and an Esc in that moment closes the popup, never stops the Run. Closed popups
 * are unmounted (nothing here keeps them mounted), so presence means open.
 */
const OPEN_POPUP = '[role="dialog"], [role="alertdialog"], [role="menu"]'

/**
 * Esc stops (spec 02 §模型菜单与输入框「按键」: 焦点在卡内 = 拒绝，其余 = 停止; components.md
 * StopButton「Esc 等效」) whenever the stop button shows — never while an input method is composing.
 */
function StopOnEscape(): null {
  const store = useSessionStore()
  const { running, pending, resumable } = useSessionSnapshot()
  const stoppable = running || pending !== null || resumable
  useEffect(() => {
    if (!stoppable) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      if (event.target instanceof Element && event.target.closest(OWN_ESCAPE) !== null) return
      if (document.querySelector(OPEN_POPUP) !== null) return
      event.preventDefault()
      void store.stop()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [store, stoppable])
  return null
}

/**
 * Measure both columns against the thread, with six space units on each side. Symmetric
 * gutters keep the centre fixed when a classic scrollbar takes space in the viewport.
 */
const COLUMN = 'mx-auto w-[calc(100cqw-12*var(--t-space-unit))] max-w-[min(100%,768px)]'

/**
 * No assistant-ui stylesheet is imported anywhere: every visual is a Tailwind utility whose
 * name is the mechanical result of a `--t-*` key, resolved through `@theme inline`.
 */
export function Thread(): JSX.Element {
  const { t } = useTranslation()
  const { data } = useSnapshotRounds()
  const viewport = useRef<HTMLDivElement | null>(null)
  return (
    <ThreadPrimitive.Root
      data-testid="thread"
      className="@container flex h-full flex-col bg-surface-0 text-text-primary"
    >
      <FollowOnSend />
      <StopOnEscape />
      {/* `relative`: each message's `sr-only` label is position:absolute and a STATIC scroller is
          not its containing block, so it escaped this overflow, stretched the document and let a
          wheel scroll the whole shell — the same trap any future absolute content would hit. */}
      <ThreadPrimitive.Viewport
        ref={viewport}
        data-testid="thread-viewport"
        className="edge-mask-y relative flex-1 overflow-y-auto overflow-x-hidden pt-8 pb-6 [scrollbar-gutter:stable_both-edges]"
      >
        {/* 24px between items, 8px within a round. Skip shells whose parts the first step
            already drew, keeping any end card or actions. A summary immediately before prose
            adds one space unit to the same 8px gap here and inside a message (theme.css). */}
        <div
          className={cn(
            COLUMN,
            '[&>[data-role=assistant]:has(>.reply-parts:empty:last-child)]:hidden',
            '[&>*+*]:mt-6 [&>[data-role=assistant]+[data-role=assistant]]:mt-2 [&>[data-role]+[data-testid=status-line]]:mt-2',
          )}
        >
          <EarlierTop />
          <PendingApprovalBanner />
          {unfinishedRestore(data) ? (
            <output
              data-testid="restore-unfinished"
              className="font-sans text-ui-sm text-text-warning"
            >
              {t('snapshot.unfinished')}
            </output>
          ) : null}
          <ThreadPrimitive.Empty>
            <EmptyThread />
          </ThreadPrimitive.Empty>
          <StepGroupsProvider>
            <ThreadPrimitive.Messages
              components={{ UserMessage, AssistantMessage, EditComposer: UserMessage }}
            />
            <StatusLine />
          </StepGroupsProvider>
          <QueuedBubbles />
          <ResumeRow />
        </div>
      </ThreadPrimitive.Viewport>

      {/* `relative`: the 「回到最新」 button is positioned against this block's top edge, over the
          transcript, and takes no room. */}
      <div className="relative pb-6">
        <ScrollToLatest viewport={viewport} />
        <div className={COLUMN}>
          <ComposerSlots />
          <Composer />
        </div>
      </div>
    </ThreadPrimitive.Root>
  )
}
