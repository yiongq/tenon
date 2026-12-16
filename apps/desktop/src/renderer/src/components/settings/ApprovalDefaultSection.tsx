import { configGet, configSet, invokeRoute } from '@tenon-app/contracts'
import type { ApprovalMode } from '@tenon-app/contracts'
import { Menu } from '@base-ui/react/menu'
import { ChevronDownIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DropdownMenu,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { groupTitle, settingRow } from './fields'

const MODES: readonly ApprovalMode[] = ['manual', 'auto']

/**
 * The first block of 「权限与网络」 (spec 06 §界面「设置」, D8): which mode a new task starts in,
 * kept in config.json's `approvalMode`. Changing it touches no open task — each has its own mode.
 */
export function ApprovalDefaultSection(): JSX.Element {
  const { t } = useTranslation()
  const dialog = useRef<HTMLElement | null>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const [mode, setMode] = useState<ApprovalMode | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    void invokeRoute(window.tenon, configGet, {}).then((result) => {
      if (live && result.ok) setMode(result.data.approvalMode)
    })
    return () => {
      live = false
    }
  }, [])
  const choose = async (next: ApprovalMode) => {
    if (busy || mode === null || next === mode) return
    setBusy(true)
    const result = await invokeRoute(window.tenon, configSet, { approvalMode: next }).catch(
      () => null,
    )
    if (result?.ok) setMode(result.data.approvalMode)
    setBusy(false)
  }
  return (
    <section
      data-testid="approval-default"
      aria-labelledby="approval-default-title"
      className="font-sans"
    >
      <h3 id="approval-default-title" className={groupTitle}>
        {t('approvalMode.settings.title')}
      </h3>
      <div className={settingRow}>
        <p id="approval-default-hint" className="min-w-0 text-ui-sm text-text-muted">
          {t('approvalMode.settings.hint')}
        </p>
        <DropdownMenu
          onOpenChange={(open, details) => {
            if (open || details.reason !== 'escape-key') return
            // Move focus before the item disappears and the dialog's focus trap takes over.
            trigger.current?.focus({ preventScroll: true, focusVisible: true })
          }}
        >
          <DropdownMenuTrigger
            ref={(button) => {
              trigger.current = button
              dialog.current = button?.closest<HTMLElement>('[role="dialog"]') ?? null
            }}
            data-testid="approval-default-trigger"
            aria-labelledby="approval-default-title approval-default-value"
            aria-describedby="approval-default-hint"
            disabled={busy || mode === null}
            className="flex h-8 min-w-[150px] shrink-0 items-center justify-between gap-2 rounded-[8px] border border-[color:var(--t-border-control,var(--t-border-strong))] bg-surface-1 px-3 text-ui hover:border-[color:var(--t-border-control-hover,var(--t-border-strong))] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-surface-2 disabled:opacity-45"
          >
            <span id="approval-default-value">
              {mode === null ? t('sandbox.loading') : t(`approvalMode.${mode}.name`)}
            </span>
            <ChevronDownIcon aria-hidden className="size-4 text-text-muted" />
          </DropdownMenuTrigger>
          {/* Stay inside the dialog's focus boundary but outside its masked scrolling pane. */}
          <Menu.Portal container={dialog}>
            <Menu.Positioner
              align="end"
              sideOffset={4}
              collisionBoundary="clipping-ancestors"
              className="z-[var(--t-z-popover)]"
            >
              <Menu.Popup
                data-testid="approval-default-menu"
                className="max-h-(--available-height) w-[180px] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[14px] border border-border-subtle bg-popover p-1 font-sans shadow-md outline-none duration-[var(--t-dur-snap)] ease-snap data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 data-closed:duration-[var(--t-dur-fast)]"
              >
                <DropdownMenuRadioGroup
                  value={mode}
                  onValueChange={(next: ApprovalMode) => void choose(next)}
                >
                  {MODES.map((item) => (
                    <DropdownMenuRadioItem
                      key={item}
                      value={item}
                      closeOnClick
                      data-testid={`approval-default-${item}`}
                      className="min-h-11 items-start rounded-[8px] py-1.5 pl-2 text-ui data-checked:bg-muted data-highlighted:bg-accent"
                    >
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span>{t(`approvalMode.${item}.name`)}</span>
                        <span className="text-micro whitespace-normal text-text-muted">
                          {t(
                            item === 'manual'
                              ? 'approvalMode.settings.defaultManual'
                              : 'approvalMode.settings.defaultAuto',
                          )}
                        </span>
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </DropdownMenu>
      </div>
    </section>
  )
}
