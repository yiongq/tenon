import * as React from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { XIcon } from 'lucide-react'

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  dimOnly,
  ...props
}: DialogPrimitive.Backdrop.Props & { dimOnly?: boolean }) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        'fixed inset-0 isolate z-[var(--t-z-modal)] bg-scrim duration-[var(--t-dur-sheet)] ease-out data-closed:duration-[var(--t-dur-fast)] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
        !dimOnly && 'supports-backdrop-filter:backdrop-blur-xs',
        className,
      )}
      {...props}
    />
  )
}

// The approved modal surface matches overlay in light and surface-2 in dark.
// The dark shadow uses the scrim at 56% alpha (60% × 14/15).
export const modalSurface =
  'rounded-xl bg-surface-overlay font-sans shadow-lg ring-0 dark:bg-surface-2 dark:shadow-scrim/[calc(1400%/15)]'
export const sessionBox =
  'max-h-[calc(100vh-24px)] max-w-[min(440px,100vw-24px)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-6'
export const sessionFooter = 'mx-0 mt-2 mb-0 flex-row justify-end border-0 bg-transparent p-0'
export const sessionCancel = 'rounded-[8px] bg-alpha-2 hover:bg-alpha-3'

function DialogContent({
  appearance,
  className,
  children,
  showCloseButton = true,
  closeLabel,
  ...props
}: DialogPrimitive.Popup.Props & {
  appearance?: 'settings' | 'session'
  showCloseButton?: boolean
  // spec「国际化」: 用户可见文案由调用方用 t() 传进来，组件不内嵌字面量。
  closeLabel?: string
}) {
  return (
    <DialogPortal>
      <DialogOverlay dimOnly={appearance !== undefined} />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          'fixed top-1/2 left-1/2 z-[var(--t-z-modal)] grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-border-subtle duration-[var(--t-dur-sheet)] ease-out data-closed:duration-[var(--t-dur-fast)] outline-none data-nested-dialog-open:pointer-events-none data-nested-dialog-open:opacity-0 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
          appearance === undefined ? 'sm:max-w-sm' : modalSurface,
          appearance === 'session' && sessionBox,
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={<Button variant="ghost" className="absolute top-2 right-2" size="icon-sm" />}
          >
            <XIcon />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="dialog-header" className={cn('flex flex-col gap-2', className)} {...props} />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  closeLabel,
  children,
  ...props
}: React.ComponentProps<'div'> & {
  showCloseButton?: boolean
  // spec「国际化」: 见 DialogContent 的同名 prop
  closeLabel?: string
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        '-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          {closeLabel}
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('font-heading text-base leading-none font-medium', className)}
      {...props}
    />
  )
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        // Balanced: a short description never ends on a line of one or two characters (「…⏎文件。」).
        // In Chinese, balancing alone breaks inside a word (「离⏎开」): every pair of CJK characters is a
        // break opportunity. `keep-all` leaves only punctuation and spaces; `anywhere` is the last
        // resort for a run with neither that is wider than the line.
        'text-sm text-balance text-muted-foreground [&:lang(zh)]:break-keep [&:lang(zh)]:wrap-anywhere *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
        className,
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
