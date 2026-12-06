import { useAui } from '@assistant-ui/react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { dayPartAt } from '@/lib/greeting'
import type { DayPart } from '@/lib/greeting'
import { useSessionSnapshot } from '@/runtime/ChatProvider'
import { useCoarseNow } from '@/runtime/clock'
import { composerInput } from '@/runtime/session-ui'

const GREETING = {
  morning: 'thread.greetingMorning',
  afternoon: 'thread.greetingAfternoon',
  evening: 'thread.greetingEvening',
} as const satisfies Record<DayPart, string>

/** Three things to start with; each only fills the message box (it is the user's to edit, then send). */
const STARTERS = [
  { id: 'folder', key: 'thread.starterFolder' },
  { id: 'rewrite', key: 'thread.starterRewrite' },
  { id: 'explain', key: 'thread.starterExplain' },
] as const

/**
 * What a conversation with no message shows (`ThreadPrimitive.Empty` in Thread.tsx): a greeting for the
 * part of the day, in the serif the assistant speaks in, and three starters under it. A starter puts
 * its sentence in the message box and moves the keyboard there; it sends nothing.
 *
 * While the last conversation is still being restored this may be about to give way to it, so it says
 * only the one muted line it always said, not a greeting that would be replaced a moment later.
 */
export function EmptyThread(): JSX.Element {
  const { t } = useTranslation()
  const aui = useAui()
  const { canSend } = useSessionSnapshot()
  const now = useCoarseNow()
  if (!canSend) {
    return (
      <p data-testid="thread-empty" className="py-16 text-center font-sans text-ui text-text-muted">
        {t('thread.empty')}
      </p>
    )
  }
  const pick = (text: string): void => {
    aui.composer().setText(text)
    composerInput()?.focus()
  }
  return (
    <div data-testid="thread-empty" className="flex flex-col items-center gap-6 py-16 text-center">
      <p
        data-testid="thread-greeting"
        className="font-serif text-h1 text-balance text-text-primary"
      >
        {t(GREETING[dayPartAt(now)])}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {STARTERS.map(({ id, key }) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            data-testid="thread-starter"
            data-starter={id}
            onClick={() => pick(t(key))}
            className="font-sans text-ui"
          >
            {t(key)}
          </Button>
        ))}
      </div>
    </div>
  )
}
