import { ChevronDownIcon } from 'lucide-react'
import type { JSX, ReactNode, RefObject } from 'react'
import { cn } from '@/lib/utils'

/** A labelled field of the settings card: the label above, the control and its notes below. */
export function Field(props: { label: string; htmlFor: string; children: ReactNode }): JSX.Element {
  return (
    // `text-balance` is inherited by the field's label and its hint lines: a two-line hint splits
    // evenly instead of leaving one or two characters on the second line.
    <div className="flex flex-col gap-1.5 text-balance">
      <label
        htmlFor={props.htmlFor}
        className="font-sans text-ui-sm font-medium text-text-secondary"
      >
        {props.label}
      </label>
      {props.children}
    </div>
  )
}

/** Native select for model IDs and custom vendor fields. */
export function Chooser(props: {
  id: string
  testId: string
  value: string
  /** `title`: a second name the option carries, shown as the tooltip (a model's raw id). */
  options: ReadonlyArray<{ value: string; label: string; title?: string }>
  onChange: (value: string) => void
  row?: boolean
  inputRef?: RefObject<HTMLSelectElement | null>
  ariaLabel?: string
  disabled?: boolean
}): JSX.Element {
  return (
    <div className="relative">
      <select
        aria-label={props.ariaLabel}
        id={props.id}
        data-testid={props.testId}
        {...(props.inputRef === undefined ? {} : { ref: props.inputRef })}
        value={props.value}
        title={props.options.find((option) => option.value === props.value)?.title}
        disabled={props.disabled === true}
        onChange={(event) => props.onChange(event.target.value)}
        className={
          props.row
            ? cn(settingInput, 'w-full appearance-none border pr-8 font-sans outline-none')
            : 'ctl-h w-full appearance-none rounded-lg border border-input bg-transparent pr-8 pl-2.5 font-sans text-ui text-text-primary transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30'
        }
      >
        {props.options.map((option) => (
          <option key={option.value} value={option.value} title={option.title}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-text-muted" />
    </div>
  )
}

export const settingButton =
  'rounded-[8px] focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45'
export const groupTitle = 'mb-0.5 font-sans text-[15px] leading-5 font-medium text-text-primary'
export const settingRow =
  'flex min-h-14 min-w-0 items-center justify-between gap-3 py-3 font-sans text-ui'
export const settingInput =
  'h-8! rounded-[8px] border-[color:var(--t-border-control,var(--t-border-strong))] bg-surface-1 px-3 font-mono text-ui-sm hover:border-[color:var(--t-border-control-hover,var(--t-border-strong))] focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring dark:bg-surface-1'

/** Keep labels readable when the available width drops below the full field width. */
export function SettingField(props: {
  label: string
  htmlFor: string
  hint?: ReactNode
  children: ReactNode
}): JSX.Element {
  return (
    <div className={settingRow}>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <label className="block" htmlFor={props.htmlFor}>
          {props.label}
        </label>
        {props.hint && (
          <div id={props.htmlFor + '-hint'} className="mt-0.5 text-ui-sm text-text-muted">
            {props.hint}
          </div>
        )}
      </div>
      <div className="w-[340px] max-w-[60%] min-[1024px]:max-w-none min-w-0">{props.children}</div>
    </div>
  )
}
