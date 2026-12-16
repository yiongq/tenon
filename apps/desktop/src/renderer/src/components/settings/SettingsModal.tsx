import { Fragment, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { JSX } from 'react'
import { Tabs } from '@base-ui/react/tabs'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogClose } from '@/components/ui/dialog'
import {
  SETTINGS_NAVIGATION,
  isSettingsPane,
  paneOfHash,
  settingsHash,
} from '@/lib/settings-sections'
import type { SettingsPane } from '@/lib/settings-sections'
import type { ProviderSettingsProps } from './ProviderSettings'
import { settingsClosed } from '@/runtime/session-store'
import { SettingsIcon } from './SettingsIcon'
import { SECTIONS } from './sections'

export type { SettingsPane }

/**
 * The settings dialog: a fixed-size frame (up to 980 × 760, whatever its panel holds),
 * a left rail with the sections and, to its right, the panel of the section in view — which brings
 * its own header, its one scroll area and its footer (PaneFrame). Opening it puts no field in focus:
 * focus rests on the dialog itself, so no control wears a focus ring before the user has touched
 * anything.
 */
export function SettingsModal(props: ProviderSettingsProps & { pane?: SettingsPane }): JSX.Element {
  const { t } = useTranslation()
  const wasOpen = useRef(props.open)
  useEffect(() => {
    if (wasOpen.current && !props.open) settingsClosed()
    wasOpen.current = props.open
  }, [props.open])
  const [busy, setBusy] = useState(false),
    busyRef = useRef(false)
  const reportBusy = useCallback((value: boolean) => {
    busyRef.current = value
    setBusy(value)
  }, [])
  const popup = useRef<HTMLDivElement | null>(null)
  const [hashContext, setHashContext] = useState('')
  const hashOwner = props.pane !== undefined
  const hashOpen = useEffectEvent((event?: Event) => {
    if (
      !props.open &&
      !document.querySelector('[data-testid="provider-settings"]') &&
      paneOfHash(window.location.hash) !== null
    ) {
      setHashContext(event instanceof HashChangeEvent ? new URL(event.oldURL).hash : '')
      props.onOpenChange(true)
    }
  })
  useEffect(() => {
    if (!hashOwner) return
    window.addEventListener('hashchange', hashOpen)
    queueMicrotask(() => hashOpen())
    return () => window.removeEventListener('hashchange', hashOpen)
  }, [hashOwner])
  const changeOpen = (open: boolean) => {
    if (open || !busyRef.current) props.onOpenChange(open)
  }
  return (
    <Dialog open={props.open} onOpenChange={changeOpen}>
      <DialogContent
        ref={popup}
        data-testid="provider-settings"
        appearance="settings"
        showCloseButton={false}
        finalFocus={props.finalFocus}
        initialFocus={popup}
        className="h-[min(760px,100vh-48px)] max-w-[min(980px,100vw-48px)] grid-rows-[44px_minmax(0,1fr)] gap-0 overflow-hidden p-0 [@media(max-width:760px)]:max-w-[calc(100vw-24px)]"
      >
        <header
          data-testid="settings-header"
          className="flex items-center justify-between border-b border-border-subtle pr-2 pl-4"
        >
          <span className="text-[15px] font-medium">{t('mcp.settings')}</span>
          <DialogClose
            render={<Button variant="ghost" size="icon-sm" />}
            aria-label={t('settings.providers.close')}
          >
            <SettingsIcon name="close" />
          </DialogClose>
        </header>
        {props.open ? (
          <SettingsBody
            key={props.pane ?? 'providers'}
            {...props}
            onOpenChange={changeOpen}
            hashContext={hashContext}
            busy={busy}
            onBusyChange={reportBusy}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
function SettingsBody(
  props: ProviderSettingsProps & { pane?: SettingsPane; busy: boolean; hashContext: string },
) {
  const [pane, setPane] = useState<SettingsPane>(
    paneOfHash(window.location.hash) ?? props.pane ?? 'providers',
  )
  const onHash = useEffectEvent(() => {
    const next = paneOfHash(window.location.hash)
    if (props.busy) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search + settingsHash(pane),
      )
      return
    }
    if (next !== null) setPane(next)
    else props.onOpenChange(false)
  })
  const { hashContext } = props
  useEffect(() => {
    const previous = paneOfHash(window.location.hash) !== null ? hashContext : window.location.hash
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search + previous,
      )
    }
  }, [hashContext])
  useEffect(() => {
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search + settingsHash(pane),
    )
  }, [pane])
  return (
    <Tabs.Root
      orientation="vertical"
      value={pane}
      onValueChange={(value) => {
        if (!props.busy && isSettingsPane(value)) setPane(value)
      }}
      className="grid h-full min-h-0 min-w-0 grid-cols-[218px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)]"
    >
      <SettingsNavigation busy={props.busy} />
      {SECTIONS.map((section) => (
        <Tabs.Panel key={section.id} value={section.id} className="flex min-h-0 min-w-0 flex-col">
          {section.render(props)}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}

// Search state belongs to the rail. Filtering never unmounts a panel or changes the controlled value.
function SettingsNavigation({ busy }: { readonly busy: boolean }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const matches = SETTINGS_NAVIGATION.filter(({ labelKey }) => t(labelKey).includes(query))
  return (
    <nav
      aria-label={t('mcp.settings')}
      className="flex min-w-0 flex-col gap-3 border-r border-border-subtle p-4"
    >
      <label className="relative flex items-center">
        <SettingsIcon
          name="search"
          className="pointer-events-none absolute left-2 text-text-muted"
        />
        <input
          type="search"
          aria-label={t('settings.search')}
          placeholder={t('settings.search')}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          className="h-7 w-full min-w-0 rounded-[8px] bg-alpha-1 pr-2 pl-8 text-ui-sm placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-ring"
        />
      </label>
      {matches.length === 0 ? (
        <output className="px-2 text-ui-sm text-text-secondary">{t('settings.noMatch')}</output>
      ) : (
        <Tabs.List
          key={matches.map(({ id }) => id).join()}
          aria-label={t('mcp.settings')}
          className="flex flex-col gap-1"
        >
          {matches.map(({ id, labelKey }, index) => (
            <Fragment key={id}>
              {index === 1 && matches[0]?.id === 'providers' ? (
                <hr className="my-1 border-border-subtle" />
              ) : null}
              <Tabs.Tab
                value={id}
                data-testid={'settings-' + id}
                disabled={busy}
                className="flex h-8 items-center gap-2 rounded-[8px] px-2 text-left text-ui-sm text-text-secondary hover:bg-alpha-2 focus-visible:outline focus-visible:outline-ring data-active:bg-alpha-3 data-active:text-text-primary"
              >
                <SettingsIcon name={id} />
                <span className="truncate">{t(labelKey)}</span>
              </Tabs.Tab>
            </Fragment>
          ))}
        </Tabs.List>
      )}
    </nav>
  )
}
