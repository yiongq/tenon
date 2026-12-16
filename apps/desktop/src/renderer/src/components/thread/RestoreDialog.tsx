import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { useId, useMemo, useRef, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogOverlay,
  DialogPortal,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { PathText } from '@/components/ui/path-text'
import type { Preview, RestoreState } from '@/lib/snapshots'
import { previewGroups, RestoreFlow } from '@/lib/snapshots'
import { tx } from '@/lib/tx'
import { visible } from '@/lib/visible'
import { useSnapshotRounds } from '@/runtime/SnapshotProvider'

export function RestoreLink({
  roundRunId,
  label,
  children,
}: {
  roundRunId: string
  label: string | null
  children?: (link: ReactNode) => ReactNode
}) {
  const { t } = useTranslation()
  const { sessionId, refresh } = useSnapshotRounds()
  const flow = useMemo(
    () =>
      new RestoreFlow(
        { invoke: (channel, request) => window.tenon.invoke(channel, request) },
        sessionId,
        () => {
          void refresh()
        },
      ),
    [sessionId, refresh],
  )
  const state = useSyncExternalStore(flow.subscribe, flow.getSnapshot, flow.getSnapshot)
  const cancel = useRef<HTMLButtonElement>(null)
  const applying = state.phase === 'applying'
  const link =
    label === null ? null : (
      <button
        type="button"
        className="underline underline-offset-2"
        onClick={() => void flow.open(roundRunId)}
      >
        {label}
      </button>
    )
  return (
    <>
      {children === undefined ? link : children(link)}
      <Dialog
        open={state.phase !== 'closed'}
        onOpenChange={(open, event) => {
          if (open) return
          if (applying) event.cancel()
          else flow.cancel()
        }}
      >
        <DialogPortal>
          <DialogOverlay style={{ backdropFilter: 'none' }} />
          {/* Keep this variant local. Modal uses overlay in light and surface-2 in dark.
              In dark the shadow is the scrim at 56% alpha (60% × 14/15). */}
          <DialogPrimitive.Popup
            data-slot="dialog-content"
            initialFocus={cancel}
            className="fixed top-1/2 left-1/2 z-[var(--t-z-modal)] grid max-h-[calc(100vh-24px)] w-[480px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 rounded-xl bg-surface-overlay p-6 font-sans text-ui text-text-primary shadow-lg duration-[var(--t-dur-sheet)] ease-out outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 dark:bg-surface-2 dark:shadow-scrim/[calc(1400%/15)]"
          >
            <DialogTitle className="font-sans text-[16px] leading-7">
              {t('snapshot.title')}
            </DialogTitle>
            <div key={state.phase} className="flex min-h-0 flex-col gap-3 overflow-y-auto">
              <DialogDescription className="text-micro">{t('snapshot.limits')}</DialogDescription>
              {state.phase === 'loading' || applying ? (
                <output>{t(applying ? 'snapshot.applying' : 'snapshot.loading')}</output>
              ) : null}
              {state.error === null ? null : (
                <p role="alert">{tx(t, `snapshot.error.${state.error}`)}</p>
              )}
              {state.preview !== null && (
                <RestoreList
                  preview={state.preview}
                  selected={state.selected}
                  applying={applying}
                  flow={flow}
                />
              )}
              {state.done === null ? null : (
                <div aria-live="polite">
                  <p>{t('snapshot.result', { ...state.done, failed: state.done.failed.length })}</p>
                  <ul>
                    {state.done.failed.map((path) => (
                      <li key={path}>
                        <PathText className="font-mono whitespace-pre-wrap" text={visible(path)} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <DialogFooter className="mx-0 mt-2 mb-0 flex-row justify-end border-0 bg-transparent p-0">
              <Button
                ref={cancel}
                variant="outline"
                className="bg-transparent dark:bg-transparent"
                disabled={applying}
                onClick={flow.cancel}
              >
                {t(
                  state.phase === 'done' || state.phase === 'error'
                    ? 'snapshot.close'
                    : 'snapshot.cancel',
                )}
              </Button>
              {state.preview === null ? null : (
                <Button disabled={applying} onClick={() => void flow.confirm()}>
                  {t('snapshot.confirm')}
                </Button>
              )}
            </DialogFooter>
          </DialogPrimitive.Popup>
        </DialogPortal>
      </Dialog>
    </>
  )
}

function RestoreList({
  preview,
  selected,
  applying,
  flow,
}: {
  preview: Preview
  selected: RestoreState['selected']
  applying: boolean
  flow: RestoreFlow
}) {
  const { t } = useTranslation()
  const conflicts = new Set(preview.conflicts)
  return previewGroups(preview).map((group) => (
    <section key={group.kind}>
      <h3>{tx(t, `snapshot.count.${group.kind}`, { count: group.paths.length })}</h3>
      <ul>
        {group.paths.map((item) => {
          const { path } = item
          const conflict = group.kind !== 'skipped' && conflicts.has(path)
          const action = conflict
            ? group.kind === 'restore'
              ? 'overwriteRestore'
              : 'overwriteRemove'
            : group.kind
          const label = t(`snapshot.action.${action}`)
          return (
            <li key={path} className="border-b border-alpha-2 py-1.5 text-ui-sm">
              <div className="flex items-start justify-between gap-3">
                <PathText
                  className="min-w-0 font-mono whitespace-pre-wrap text-text-primary"
                  text={visible(path)}
                />
                <span className="shrink-0 text-text-secondary">{label}</span>
              </div>
              {item.reason === null ? null : (
                <p>
                  <RestoreSkipReason item={item} />
                </p>
              )}
              {conflict && (
                <ConflictChoice
                  path={path}
                  action={label}
                  applying={applying}
                  overwrite={selected.has(path)}
                  flow={flow}
                />
              )}
            </li>
          )
        })}
      </ul>
    </section>
  ))
}

function ConflictChoice({
  path,
  action,
  applying,
  overwrite,
  flow,
}: {
  path: string
  action: string
  applying: boolean
  overwrite: boolean
  flow: RestoreFlow
}) {
  const { t } = useTranslation()
  const name = useId()
  return (
    <fieldset
      disabled={applying}
      aria-describedby={name}
      aria-label={visible(path) + t('summary.separator') + action}
      className="min-w-0 rounded-sm border border-border-default p-2 text-ui"
    >
      <p id={name}>{t('snapshot.conflict')}</p>
      {(['keep', 'overwrite'] as const).map((choice) => (
        <label key={choice} className="mr-4 inline-flex items-center gap-1">
          <input
            type="radio"
            name={name}
            checked={overwrite === (choice === 'overwrite')}
            onChange={() => flow.select(path, choice === 'overwrite')}
          />
          {t(`snapshot.${choice}`)}
        </label>
      ))}
    </fieldset>
  )
}

export function RestoreSkipReason({ item }: { item: Preview['skipped'][number] }) {
  const { t } = useTranslation()
  return <>{tx(t, `snapshot.${item.promised ? 'promisedSkip' : 'skip'}.${item.reason}`)}</>
}
