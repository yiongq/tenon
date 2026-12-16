import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { sessionCancel, sessionFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { RowScope } from '@/lib/session-boxes'
import type { DeletePreview } from '@/runtime/session-list'
import { batchDeleteButton, pageFocusTarget, rowElementOf } from '@/runtime/session-ui'

/**
 * Where the focus goes once the box has closed (asked when it does, so that what the delete left is
 * what is looked at). From the sidebar: the row of the one session, else the button that opened it.
 * From the page: that row on the page, else its batch 「删除」 button; with the select bar gone (all
 * of them went) the page's 「选择」 button, else the page, never a button that is no longer there.
 */
function focusAfter(ids: readonly string[], from: RowScope): HTMLElement | boolean {
  const only = ids.length === 1 ? rowElementOf(ids[0] ?? '', from) : null
  if (only !== null) return only
  if (from === 'page')
    return (ids.length > 1 ? batchDeleteButton() : null) ?? pageFocusTarget() ?? true
  return true
}

/**
 * The delete confirmation (spec session-basics §改名、归档、删除): centred over a dimmed window, the
 * focus on 「取消」, Esc is 「取消」, no tick-box. `deletePreview` adds what is true of these sessions: a
 * dedicated folder is kept, a running task stops first. Pressing 「删除」 turns the button into
 * 「正在删除…」 and 「取消」 into 「关闭」: closing leaves the delete to finish in the background.
 * What was not deleted is written under the sentence when the box is still open, and 「删除」 then
 * asks again for those only (the caller hands in the ones left).
 */
export function DeleteSessionsDialog(props: {
  readonly sessionIds: readonly string[]
  /** Where the box was opened from: the focus goes back to that surface. */
  readonly from?: RowScope
  /** How many of the last try were not deleted; 0 on the first. */
  readonly left: number
  /** 「删除」 was pressed and main has not answered. */
  readonly working: boolean
  /** What main would delete with these ids; reads it when this opens. */
  readonly preview: (sessionIds: readonly string[]) => Promise<DeletePreview | null>
  readonly onConfirm: () => void
  readonly onClose: () => void
}): JSX.Element {
  const { t } = useTranslation()
  const { sessionIds, preview } = props
  const [answer, setAnswer] = useState<{
    readonly ids: readonly string[]
    readonly facts: DeletePreview | null
  } | null>(null)
  useEffect(() => {
    let current = true
    void preview(sessionIds).then((facts) => {
      if (current) setAnswer({ ids: sessionIds, facts })
    })
    return () => {
      current = false
    }
  }, [sessionIds, preview])
  // undefined: not answered yet; null: main did not say (then no extra sentence is true to write).
  const facts = answer !== null && answer.ids === sessionIds ? answer.facts : undefined
  const count = sessionIds.length
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <AlertDialogContent
        data-testid="delete-dialog"
        finalFocus={() => focusAfter(sessionIds, props.from ?? 'sidebar')}
        size="session"
      >
        <AlertDialogTitle className="font-sans text-[16px] leading-7">
          {count === 1 ? t('session.delete.titleOne') : t('session.delete.titleMany', { count })}
        </AlertDialogTitle>
        <div className="grid min-h-0 gap-1.5 overflow-y-auto text-micro text-text-secondary">
          <AlertDialogDescription className="text-micro text-text-secondary">
            {t('session.delete.body')}
          </AlertDialogDescription>
          {facts !== undefined && facts !== null && facts.withFolder > 0 ? (
            <p>{t('session.delete.folder')}</p>
          ) : null}
          {facts !== undefined && facts !== null && facts.running ? (
            <p>{t('session.delete.running')}</p>
          ) : null}
          {props.left > 0 ? (
            <p role="alert" className="text-micro text-text-danger">
              {t('session.delete.left', { count: props.left })}
            </p>
          ) : null}
        </div>
        <AlertDialogFooter className={sessionFooter}>
          <AlertDialogCancel
            variant="secondary"
            className={sessionCancel}
            data-testid="delete-cancel"
          >
            {props.working ? t('session.delete.close') : t('session.delete.cancel')}
          </AlertDialogCancel>
          <Button
            variant="destructive"
            className="rounded-[8px] border-text-danger bg-fill-danger/10 text-text-danger hover:bg-fill-danger/18 active:bg-fill-danger/28 dark:bg-fill-danger/10 dark:hover:bg-fill-danger/18"
            data-testid="delete-confirm"
            disabled={facts === undefined || props.working}
            onClick={props.onConfirm}
          >
            {props.working ? t('session.delete.working') : t('session.delete.confirm')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
