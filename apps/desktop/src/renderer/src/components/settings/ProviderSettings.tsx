import {
  configGet,
  invokeRoute,
  providerConfigure,
  providerList,
  providerSelect,
} from '@tenon-app/contracts'
import type {
  ProviderConfigKeyContract,
  ProviderEntryContract,
  ProviderSelection,
  ProviderWriteErrorCode,
} from '@tenon-app/contracts'
import { ChevronRightIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, JSX, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  modelDraftOf,
  modelSelectionRequest,
  pointerRows,
  pointerValue,
} from '@/lib/provider-model-selection'
import type { ProviderModelDraft } from '@/lib/provider-model-selection'
import { PROVIDER_WRITE_ERROR_KEY, REFUSAL_KEY } from '@/lib/provider-copy'
import { CustomVendorSection } from './CustomVendorSection'
import { Chooser, SettingField, groupTitle, settingButton, settingInput } from './fields'
import { PaneFrame } from './PaneFrame'

/**
 * Models and keys (spec 01 §desktop 接线, 验收 6): the provider to use, one field per declared
 * `ConfigKey`, and which model.
 *
 * The whole card is rendered from `provider.list`'s DATA — the loop below never names a provider,
 * a key or a model. Adding a provider is adding a definition in the kernel and its entries in the
 * two locale catalogues; this file does not change, and a unit test walking the registry keeps
 * those catalogue entries honest.
 *
 * What a secret field shows is whether one is CONFIGURED, never the value: `provider.list` has no
 * field a value could arrive in. A secret input therefore starts empty even when configured, and
 * only a field the user actually edited is sent — so saving the form does not silently rewrite a
 * key that was left alone. Clearing one deliberately is what deletes it, and the field says so
 * before the save rather than after.
 *
 * Custom vendor instances (M6) are not rendered by that loop: the generic form skips every entry
 * that carries a `displayName` — only an instance's does (§IPC) — and the instance section below it
 * shows an instance's key, its read-only address and its model rows (CustomVendorSection.tsx). A
 * builtin whose stored address is refused reads as not configured and says why (§点名 (b)); an
 * address off the official origin also offers 「新建自定义厂商」, a subscription path does not.
 */
export interface ProviderSettingsProps {
  open: boolean
  embedded?: boolean
  onBusyChange?: (busy: boolean) => void
  onOpenChange: (open: boolean) => void
  /** Where focus goes when the card closes — the row the account menu opened it from. */
  finalFocus?: RefObject<HTMLElement | null>
}

/** The write codes plus the two this side can produce. */
type CardErrorCode = ProviderWriteErrorCode | 'unavailable' | 'no-model'

interface CardError {
  readonly code: CardErrorCode
  readonly configKey: string | null
}

interface Draft extends ProviderModelDraft {
  readonly providerId: string
  /**
   * Whether the user touched the model: only then does a save write the default model (spec 02
   * §模型选择「设置卡」) — a save that only changed a key must not move the default of new chats.
   */
  readonly modelEdited: boolean
  /** Current field contents, keyed by `ConfigKey.name`. Secrets start empty. */
  readonly values: Readonly<Record<string, string>>
  /** The fields the user typed in: the only ones a save sends. */
  readonly edited: readonly string[]
  /** Which of them are credentials — what a closed card must not still be holding. */
  readonly secretKeys: readonly string[]
}

/** Everything the card draws from, in one round trip. */
interface Loaded {
  readonly entries: readonly ProviderEntryContract[]
  readonly settings: Readonly<Record<string, Record<string, string>>>
  readonly saved: ProviderSelection | null
}

/** Module scope on purpose: an effect that depends on it must not re-run every render. */
async function read(): Promise<Loaded | null> {
  const [list, config] = await Promise.all([
    invokeRoute(window.tenon, providerList, {}),
    invokeRoute(window.tenon, configGet, {}),
  ])
  if (!list.ok || !config.ok) return null
  return {
    // M6 §IPC: the instance section shows the instances; this form, the builtins.
    entries: list.data.filter((entry) => entry.displayName === undefined),
    settings: config.data.providerConfig,
    saved: config.data.provider,
  }
}

export function ProviderSettings(props: ProviderSettingsProps): JSX.Element {
  const { open, onOpenChange, finalFocus } = props
  const { t } = useTranslation()
  /**
   * A catalogue key that arrives as DATA — a definition's `nameKey` / `labelKey` — rather than as
   * a literal `t` can be type-checked against. The unit test that walks the registry against both
   * catalogues stands in for the compiler here.
   */
  const fromData = (key: string): string => t(key as never)
  const fieldId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const [entries, setEntries] = useState<readonly ProviderEntryContract[] | null>(null)
  const [settings, setSettings] = useState<Readonly<Record<string, Record<string, string>>>>({})
  const [saved, setSaved] = useState<ProviderSelection | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<CardError | null>(null)
  const [saving, setSaving] = useState(false)
  /** The instance section's create form is open (M6; §点名 (b)'s button opens it too). */
  const [creating, setCreating] = useState(false)
  /** One of the instance section's writes is in flight: the card stays open, as for `saving`. */
  const [sectionBusy, setSectionBusy] = useState(false)
  const { onBusyChange } = props
  useEffect(() => {
    onBusyChange?.(saving || sectionBusy)
  }, [saving, sectionBusy, onBusyChange])
  /**
   * Every opening starts from what is stored: a card left half-filled and closed must not come
   * back with the text still in it. The whole reset happens in one update AFTER the reads resolve
   * — clearing up front would also blank the card during its own closing animation.
   */
  useEffect(() => {
    if (!open) return
    void read().then((loaded) => {
      if (loaded === null) {
        setError({ code: 'unavailable', configKey: null })
        return
      }
      const chosen = loaded.entries.find((item) => item.id === loaded.saved?.id)
      const selected = chosen ?? loaded.entries[0] ?? null
      setEntries(loaded.entries)
      setSettings(loaded.settings)
      setSaved(loaded.saved)
      setError(null)
      setSaving(false)
      setCreating(false)
      setDraft(selected === null ? null : newDraft(selected, loaded.settings, loaded.saved))
    })
  }, [open])

  /**
   * A typed credential lives no longer than the card. The component never unmounts (the account
   * menu renders it next to itself), so without this the plaintext would sit in renderer state
   * until the next opening. Only the secret fields are blanked: the rest are re-read from
   * `config.json` anyway, and clearing them too would empty the card mid closing-animation.
   *
   * Every way out goes through here — Escape, the backdrop, the close button, Cancel and a
   * finished save.
   */
  const close = (): void => {
    setDraft((current) => (current === null ? current : withoutSecrets(current)))
    onOpenChange(false)
  }

  const entry = entries?.find((candidate) => candidate.id === draft?.providerId) ?? null

  const chooseProvider = (next: ProviderEntryContract): void => {
    setError(null)
    setDraft(newDraft(next, settings, saved))
    // The switch row disappears. Return keyboard users to the beginning of the new form.
    heading.current?.focus()
  }

  const edit = (name: string, value: string): void => {
    setError(null)
    setDraft((current) =>
      current === null
        ? current
        : {
            ...current,
            values: { ...current.values, [name]: value },
            edited: current.edited.includes(name) ? current.edited : [...current.edited, name],
          },
    )
  }

  const save = async (): Promise<void> => {
    if (draft === null || entry === null || saving || sectionBusy) return
    const selection = modelSelectionRequest(entry, draft)
    // A definition that ships no model cannot be selected without a typed id (`provider.select`
    // requires one), so a save that would write nothing says why instead of closing as if it took.
    if (draft.modelEdited && selection.modelId === '') {
      setError({ code: 'no-model', configKey: null })
      return
    }
    setSaving(true)
    setError(null)
    /** A card that stays open must describe the keychain as it is NOW, not as it opened. */
    const fail = async (problem: CardError, wrote: boolean): Promise<void> => {
      if (wrote) {
        const loaded = await read()
        if (loaded !== null) {
          setEntries(loaded.entries)
          setSettings(loaded.settings)
          setSaved(loaded.saved)
        }
      }
      setError(problem)
    }
    try {
      const values = Object.fromEntries(
        draft.edited.map((name) => [name, draft.values[name] ?? '']),
      )
      const wrote = Object.keys(values).length > 0
      if (wrote) {
        const written = await invokeRoute(window.tenon, providerConfigure, {
          id: draft.providerId,
          values,
        })
        // Nothing was written when configure itself refused, so the statuses still hold.
        if (!written.ok) return await fail({ code: 'unavailable', configKey: null }, false)
        if (!written.data.ok) return await fail(written.data, false)
      }
      if (draft.modelEdited) {
        const chosen = await invokeRoute(window.tenon, providerSelect, selection)
        if (!chosen.ok) return await fail({ code: 'unavailable', configKey: null }, wrote)
        if (!chosen.data.ok) return await fail(chosen.data, wrote)
      }
      props.onBusyChange?.(false)
      close()
    } finally {
      setSaving(false)
    }
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void save()
  }

  const header = (
    <DialogHeader>
      <DialogTitle>{t('settings.providers.title')}</DialogTitle>
      <DialogDescription>{t('settings.providers.intro')}</DialogDescription>
    </DialogHeader>
  )
  const footer = (
    <>
      {error === null ? null : (
        <p
          role="alert"
          data-testid="provider-error"
          data-error-code={error.code}
          className="mx-4 mb-3 rounded-sm border border-text-danger px-3 py-2 font-sans text-ui-sm text-text-danger"
        >
          {t(ERROR_KEY[error.code])}
        </p>
      )}

      <div data-testid="provider-actions" className="flex shrink-0 justify-end gap-2 px-5 py-4">
        <DialogClose
          render={
            <Button
              variant="outline"
              data-testid="provider-cancel"
              className={settingButton + ' text-ui'}
              disabled={saving || sectionBusy}
            />
          }
        >
          {t('settings.providers.cancel')}
        </DialogClose>
        <Button
          type="submit"
          form={`${fieldId}-form`}
          data-testid="provider-save"
          className={settingButton + ' text-ui'}
          disabled={saving || sectionBusy || draft === null}
        >
          {t(saving ? 'settings.providers.saving' : 'settings.providers.save')}
        </Button>
      </div>
    </>
  )
  const body = (
    <div className="min-w-0 shrink-0 pt-4 font-sans">
      {entries === null || entry === null || draft === null ? (
        <p className="font-sans text-ui-sm text-text-muted" data-testid="provider-loading">
          {t('settings.providers.loading')}
        </p>
      ) : (
        <form id={`${fieldId}-form`} className="min-w-0" aria-busy={saving} onSubmit={onSubmit}>
          <h3
            ref={heading}
            tabIndex={-1}
            aria-live="polite"
            className={groupTitle}
            data-testid="provider-current"
            data-provider={entry.id}
          >
            {fromData(entry.nameKey)}
          </h3>
          {entry.refused === undefined ? null : (
            <div
              data-testid="provider-refused"
              data-refusal-code={entry.refused.code}
              className="flex flex-col items-start gap-2 rounded-sm border border-text-danger px-3 py-2 font-sans text-ui-sm text-text-danger"
            >
              <p>{t(REFUSAL_KEY[entry.refused.code])}</p>
              {entry.refused.code === 'official-host-only' ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  data-testid="provider-refused-new-custom"
                  onClick={() => setCreating(true)}
                >
                  {t('customVendor.create.open')}
                </Button>
              ) : null}
            </div>
          )}

          <fieldset disabled={saving} className="min-w-0 divide-y divide-border-subtle">
            {orderedKeys(entry.configKeys).map((key) => {
              const id = `${fieldId}-${key.name}`
              return (
                <SettingField
                  key={key.name}
                  label={fromData(key.labelKey)}
                  htmlFor={id}
                  hint={
                    key.secret && (
                      <>
                        <span className="block">{t('settings.providers.secretHint')}</span>
                        <span
                          aria-live="polite"
                          data-testid={`provider-status-${key.name}`}
                          className={clearing(key, draft) ? 'text-text-danger' : undefined}
                        >
                          {t(secretStatusKey(key, draft))}
                        </span>
                      </>
                    )
                  }
                >
                  <Input
                    id={id}
                    className={settingInput}
                    data-testid={`provider-config-${key.name}`}
                    type={key.secret ? 'password' : 'text'}
                    placeholder={
                      key.secret && key.configured && !draft.edited.includes(key.name)
                        ? '•'.repeat(16)
                        : undefined
                    }
                    autoComplete="off"
                    spellCheck={false}
                    required={key.required && !key.secret}
                    aria-invalid={error?.configKey === key.name}
                    aria-describedby={key.secret ? id + '-hint' : undefined}
                    value={draft.values[key.name] ?? ''}
                    onChange={(event) => edit(key.name, event.target.value)}
                  />
                </SettingField>
              )
            })}
            {entry.models.length === 0 ? null : (
              <SettingField label={t('settings.providers.model')} htmlFor={`${fieldId}-model`}>
                <Chooser
                  id={`${fieldId}-model`}
                  row
                  testId="model-select"
                  value={draft.modelId}
                  // The names the model menu and its chip use (「Opus 5.5」); the raw id, which the
                  // field below takes by hand, is the tooltip. A model without a name shows its id.
                  options={[
                    ...pointerRows(entry).map((model) => ({
                      value: pointerValue(entry, model.family),
                      label: t('settings.providers.latest', {
                        family: fromData(model.familyNameKey),
                        model: model.nameKey === undefined ? model.id : fromData(model.nameKey),
                      }),
                      title: model.id,
                    })),
                    ...entry.models.map((model) =>
                      model.nameKey === undefined
                        ? { value: model.id, label: model.id }
                        : { value: model.id, label: fromData(model.nameKey), title: model.id },
                    ),
                  ]}
                  onChange={(modelId) =>
                    setDraft((current) =>
                      current === null
                        ? current
                        : { ...current, modelId, customModel: '', modelEdited: true },
                    )
                  }
                />
              </SettingField>
            )}
            <SettingField
              label={t('settings.providers.customModel')}
              htmlFor={`${fieldId}-custom-model`}
              hint={t('settings.providers.customModelHint')}
            >
              <Input
                id={`${fieldId}-custom-model`}
                className={settingInput}
                data-testid="model-custom"
                autoComplete="off"
                spellCheck={false}
                aria-describedby={`${fieldId}-custom-model-hint`}
                value={draft.customModel}
                onChange={(event) => {
                  const customModel = event.target.value
                  setError(null)
                  setDraft((current) =>
                    current === null ? current : { ...current, customModel, modelEdited: true },
                  )
                }}
              />
            </SettingField>
          </fieldset>
          <section
            className="mt-6"
            aria-labelledby={fieldId + '-others'}
            data-testid="provider-others"
          >
            <h3 id={fieldId + '-others'} className={groupTitle}>
              {t('settings.providers.others')}
            </h3>
            {entries
              .filter((candidate) => candidate.id !== entry.id)
              .map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  disabled={saving}
                  data-testid={`provider-switch-${candidate.id}`}
                  className="flex min-h-11 w-full items-center justify-between rounded-[8px] text-left text-ui hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-surface-2 disabled:opacity-45"
                  onClick={() => chooseProvider(candidate)}
                >
                  {fromData(candidate.nameKey)}
                  <ChevronRightIcon aria-hidden className="size-3.5 text-text-muted" />
                </button>
              ))}
          </section>
        </form>
      )}
      {entries === null ? null : (
        <CustomVendorSection
          open={open}
          creating={creating}
          onCreatingChange={setCreating}
          onBusyChange={setSectionBusy}
        />
      )}
    </div>
  )
  const content = (
    <PaneFrame header={header} footer={footer}>
      {body}
    </PaneFrame>
  )
  if (props.embedded) return content
  return (
    <Dialog
      open={open}
      // Not while a write is in flight: on an unsigned dev build the keychain raises an OS prompt,
      // and an Escape taken during it would discard the typed key with the save half done.
      onOpenChange={(next) => {
        if (saving || sectionBusy) return
        if (next) onOpenChange(true)
        else close()
      }}
    >
      <DialogContent
        data-testid="provider-settings"
        closeLabel={t('settings.providers.close')}
        className="gap-0 overflow-hidden p-0"
        {...(finalFocus === undefined ? {} : { finalFocus })}
      >
        <div className="flex max-h-[85vh] min-h-0 min-w-0 flex-col">{content}</div>
      </DialogContent>
    </Dialog>
  )
}

/** Spec「国际化」: every code maps to a catalogue key, never to a sentence built here. */
const ERROR_KEY = {
  ...PROVIDER_WRITE_ERROR_KEY,
  'no-model': 'settings.providers.error.noModel',
  unavailable: 'settings.providers.error.unavailable',
} as const satisfies Record<CardErrorCode, string>

/** The credential to ask for first where a definition marks one; declaration order otherwise. */
function orderedKeys(
  keys: readonly ProviderConfigKeyContract[],
): readonly ProviderConfigKeyContract[] {
  return keys.toSorted((a, b) => Number(b.primary) - Number(a.primary))
}

/** A host mismatch can hide a saved key. Only the edit and its trimmed value decide deletion. */
function clearing(key: ProviderConfigKeyContract, draft: Draft): boolean {
  return draft.edited.includes(key.name) && (draft.values[key.name] ?? '').trim() === ''
}

const SECRET_STATUS = {
  clearing: 'settings.providers.removeLocal',
  stored: 'settings.providers.configured',
  none: 'settings.providers.notConfigured',
} as const

function secretStatusKey(
  key: ProviderConfigKeyContract,
  draft: Draft,
): (typeof SECRET_STATUS)[keyof typeof SECRET_STATUS] {
  if (clearing(key, draft)) return SECRET_STATUS.clearing
  return key.configured ? SECRET_STATUS.stored : SECRET_STATUS.none
}

/**
 * A card opened on a provider: the stored non-secret values or their declared defaults, secrets
 * empty, and the model `config.json` names for THIS provider — so looking at another provider and
 * coming back does not quietly rewrite the saved choice to whatever the table lists first. A saved
 * model the definition no longer offers falls back to the first row rather than showing one model
 * and saving another.
 */
function newDraft(
  entry: ProviderEntryContract,
  settings: Readonly<Record<string, Record<string, string>>>,
  saved: ProviderSelection | null,
): Draft {
  const stored = settings[entry.id] ?? {}
  const values: Record<string, string> = {}
  for (const key of entry.configKeys) {
    values[key.name] = key.secret ? '' : (stored[key.name] ?? key.default ?? '')
  }
  return {
    providerId: entry.id,
    ...modelDraftOf(entry, saved),
    modelEdited: false,
    values,
    edited: [],
    secretKeys: entry.configKeys.filter((key) => key.secret).map((key) => key.name),
  }
}

function withoutSecrets(draft: Draft): Draft {
  return {
    ...draft,
    values: Object.fromEntries(
      Object.entries(draft.values).map(([name, value]) => [
        name,
        draft.secretKeys.includes(name) ? '' : value,
      ]),
    ),
    edited: draft.edited.filter((name) => !draft.secretKeys.includes(name)),
  }
}
