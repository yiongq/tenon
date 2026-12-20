import { XIcon } from 'lucide-react'
import { useRef } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  modalSurface,
} from '@/components/ui/dialog'

/** The compact usage notice approved for prototype 10.10. */
export function MaxEffortNotice(props: {
  readonly open: boolean
  readonly offerMedium: boolean
  readonly finalFocus: () => HTMLElement | false | null
  readonly onAnswer: (answer: 'max' | 'medium' | 'dismiss') => void
}): JSX.Element {
  const { t } = useTranslation()
  const conservative = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onAnswer('dismiss')
      }}
    >
      <DialogContent
        showCloseButton={false}
        initialFocus={conservative}
        finalFocus={props.finalFocus}
        className={`${modalSurface} max-h-[calc(100vh-24px)] w-[340px] max-w-[calc(100vw-24px)] grid-rows-[auto_minmax(0,1fr)_auto] gap-2 p-4 pl-5 text-text-primary data-closed:hidden`}
      >
        <div className="flex items-start justify-between gap-2">
          <DialogTitle className="font-sans text-[16px] leading-7">
            {t('model.maxEffortNotice.title')}
          </DialogTitle>
          <DialogClose
            render={<Button variant="ghost" size="icon-sm" />}
            aria-label={t('model.maxEffortNotice.close')}
          >
            <XIcon />
          </DialogClose>
        </div>
        <DialogDescription className="min-h-0 overflow-y-auto text-ui-sm text-text-secondary">
          {t('model.maxEffortNotice.description')}
        </DialogDescription>
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => props.onAnswer('max')}>
            {t('model.maxEffortNotice.useMax')}
          </Button>
          <Button
            ref={conservative}
            size="sm"
            onClick={() => props.onAnswer(props.offerMedium ? 'medium' : 'dismiss')}
          >
            {t(
              props.offerMedium ? 'model.maxEffortNotice.useMedium' : 'model.maxEffortNotice.keep',
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
