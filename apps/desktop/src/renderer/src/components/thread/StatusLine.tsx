import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@/lib/duration'
import { elapsedSeconds, shownSeconds, waitingLineOf } from '@/lib/status-line'
import { useSessionSnapshot } from '@/runtime/ChatProvider'
import { useSecondNow } from '@/runtime/clock'
import { useStepGroups } from './StepGroup'
import { useThinkingWord } from './ThinkingWord'

/**
 * The wait line under the latest turn (stream-progress §状态行「等待行」): while a Run has drawn
 * nothing of this round yet, a dot and the window's rotating word, and from 8 s on the seconds since
 * the Run began. It is removed whole once anything comes, never rewritten into something else.
 *
 * A screen reader hears 「思考中」 once: that copy is an `sr-only` span that holds still; the word and
 * the seconds are `aria-hidden`, so the status region never changes for it.
 *
 * The clock ticks once a second, and only while the line is shown: whether there is one never depends
 * on the time, so it is decided first and the inner component, the one that reads the clock and
 * counts as showing the word, is not mounted when there is none.
 */
export function StatusLine(): JSX.Element | null {
  const { model, running } = useSessionSnapshot()
  // A group in progress or waiting on you says so on its own line (§状态行).
  const groups = useStepGroups()
  if (groups.some((group) => group.state !== 'done')) return null
  if (!waitingLineOf({ running, turns: model.turns })) return null
  return <WaitingLine />
}

function WaitingLine(): JSX.Element {
  const { t } = useTranslation()
  const { runSince } = useSessionSnapshot()
  const now = useSecondNow()
  const word = useThinkingWord()
  const seconds = shownSeconds(elapsedSeconds(runSince, now))
  return (
    <output
      data-testid="status-line"
      className="ml-5 mr-4 flex max-w-[680px] items-center gap-2 font-sans text-ui-sm text-text-muted"
    >
      <span
        aria-hidden
        data-testid="status-dot"
        className="size-1.5 shrink-0 rounded-pill bg-text-muted animate-ebb"
      />
      <span className="flex items-center gap-1">
        <span className="sr-only">{t('status.thinking')}</span>
        <span aria-hidden data-testid="status-phrase">
          {word}
        </span>
        {seconds === null ? null : (
          <span aria-hidden data-testid="status-elapsed">
            {formatDuration(t, seconds)}
          </span>
        )}
      </span>
    </output>
  )
}
