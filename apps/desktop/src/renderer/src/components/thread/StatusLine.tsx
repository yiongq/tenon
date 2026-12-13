import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@/lib/duration'
import { elapsedSeconds, shownSeconds, statusLineOf, thinkingPhrase } from '@/lib/status-line'
import type { StatusLineInput } from '@/lib/status-line'
import { useSessionSnapshot } from '@/runtime/ChatProvider'
import { useSecondNow } from '@/runtime/clock'
import { useStepGroups } from './StepGroup'

/**
 * The line under the latest turn while a Run is going (components.md `StatusLine`): 思考中… / 撰写中… /
 * 正在干活 · N 秒. It is removed whole when the Run ends or is stopped, never rewritten into something
 * else, and steps aside while a thinking block at the reply's tail says 「思考中」 itself; it reads only
 * what the window already knows (`run.state` and the thread; lib/status-line.ts).
 *
 * Waiting for the first word it goes through a few phrases and, from a few seconds on, counts. A
 * screen reader hears the state once and never the phrase changing or the counter ticking: the state
 * word is an `sr-only` copy that holds still, the phrase and the seconds are `aria-hidden`.
 *
 * The clock ticks once a second, and only while a line is shown: whether there is one never depends on
 * the time (only the seconds do), so it is decided first and the inner component, the one that reads
 * the clock, is not mounted when there is none.
 */
export function StatusLine(): JSX.Element | null {
  const { model, running, runSince, pending } = useSessionSnapshot()
  // A group in progress or waiting on you says so on its own line (stream-progress §状态行).
  const groups = useStepGroups()
  if (groups.some((group) => group.state !== 'done')) return null
  // A card hangs under its anchor row (a sub-agent's call under the Agent row): neither is at work.
  const waitingOn =
    pending === null
      ? []
      : pending.waitKind === 'approval'
        ? [pending.callKey, pending.anchorCallKey]
        : [pending.callKey]
  const input = { running, turns: model.turns, since: runSince, waitingOn }
  if (statusLineOf({ ...input, now: runSince ?? 0 }) === null) return null
  return <TickingStatusLine input={input} />
}

function TickingStatusLine(props: {
  readonly input: Omit<StatusLineInput, 'now'>
}): JSX.Element | null {
  const { t } = useTranslation()
  const now = useSecondNow()
  const state = statusLineOf({ ...props.input, now })
  if (state === null) return null
  const elapsed = elapsedSeconds(props.input.since, now)
  const seconds = shownSeconds(state, elapsed)
  return (
    <output
      data-testid="status-line"
      data-state={state.kind}
      className="flex items-center gap-2 font-sans text-ui-sm text-text-muted"
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-pill bg-text-muted animate-ebb" />
      <span>
        {state.kind === 'thinking' ? (
          <>
            <span className="sr-only">{t('status.thinking')}</span>
            <span aria-hidden data-testid="status-phrase">
              {t(thinkingPhrase(elapsed))}
            </span>
          </>
        ) : (
          t(`status.${state.kind}`)
        )}
        {seconds === null ? null : (
          <span aria-hidden data-testid="status-elapsed">
            {t('status.elapsed', { duration: formatDuration(t, seconds) })}
          </span>
        )}
      </span>
    </output>
  )
}
