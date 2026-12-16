import { SESSION_TITLE_MAX } from '@tenon-app/contracts'
import { useRef } from 'react'
import type { FormEvent, JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
  sessionFooter,
  sessionCancel,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { RowScope } from '@/lib/session-boxes'
import { rowElementOf } from '@/runtime/session-ui'

/**
 * The rename box of the row menu and of the R key (spec session-basics §改名、归档、删除): the title as
 * shown, whole-selected, with the focus on it; 「保存」 or Enter saves, 「取消」 or Esc gives up. What
 * saving does with the text (nothing, when it changes nothing) is the caller's: it gets what was typed.
 */
export function RenameDialog(props: {
  readonly sessionId: string
  /** Where the box was opened from: the focus goes back to that surface's row of the session. */
  readonly from?: RowScope
  /** The title shown now (the default one included). */
  readonly title: string
  readonly onSave: (typed: string) => void
  readonly onClose: () => void
}): JSX.Element {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    props.onSave(input.current?.value ?? props.title)
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <DialogContent
        data-testid="rename-dialog"
        showCloseButton={false}
        initialFocus={input}
        finalFocus={() => rowElementOf(props.sessionId, props.from ?? 'sidebar') ?? true}
        appearance="session"
      >
        <form onSubmit={submit} className="contents">
          <DialogTitle className="font-sans text-[16px] leading-7">
            {t('session.rename.title')}
          </DialogTitle>
          <div className="min-h-0 overflow-y-auto">
            <Input
              ref={input}
              data-testid="rename-input"
              aria-label={t('session.rename.label')}
              defaultValue={props.title}
              maxLength={SESSION_TITLE_MAX}
              autoComplete="off"
              // The box gives the focus to this input when it opens, and the title is selected with it.
              onFocus={(event) => event.currentTarget.select()}
              className="rounded-[8px] border-border-strong bg-surface-1 px-3 font-sans focus-visible:inset-ring-1 focus-visible:inset-ring-ring focus-visible:ring-0 dark:border-border-default dark:bg-surface-1 dark:focus-visible:border-ring"
            />
          </div>
          <DialogFooter className={sessionFooter}>
            <Button
              type="button"
              variant="secondary"
              className={sessionCancel}
              data-testid="rename-cancel"
              onClick={props.onClose}
            >
              {t('session.rename.cancel')}
            </Button>
            <Button
              type="submit"
              className="rounded-[8px] hover:bg-primary-hover"
              data-testid="rename-save"
            >
              {t('session.rename.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
