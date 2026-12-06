import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@/lib/duration'
import { elapsedSeconds, shownSeconds, statusLineOf, thinkingPhrase } from '@/lib/status-line'
import { useSessionSnapshot } from '@/runtime/ChatProvider'
import { useSecondNow } from '@/runtime/clock'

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
 * The clock ticks once a second, and only while a Run is going (the inner component is what reads it).
 */
export function StatusLine(): JSX.Element | null {
  const { running } = useSessionSnapshot()
  return running ? <RunningStatusLine /> : null
}

function RunningStatusLine(): JSX.Element | null {
  const { t } = useTranslation()
  const { model, running, runSince, pending } = useSessionSnapshot()
  const now = useSecondNow()
  // A card hangs under its anchor row (a sub-agent's call under the Agent row): neither is at work.
  const waitingOn =
    pending === null
      ? []
      : pending.waitKind === 'approval'
        ? [pending.callKey, pending.anchorCallKey]
        : [pending.callKey]
  const state = statusLineOf({
    running,
    turns: model.turns,
    since: runSince,
    now,
    waitingOn,
  })
  if (state === null) return null
  const elapsed = elapsedSeconds(runSince, now)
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
