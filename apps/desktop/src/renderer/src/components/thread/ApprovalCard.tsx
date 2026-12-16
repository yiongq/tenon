import { ChevronDown } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ClampedPre } from '@/components/ui/clamped-pre'
import { PathText } from '@/components/ui/path-text'
import {
  connectorCardName,
  definitionNotice,
  changeView,
  defaultButton,
  keyAnswer,
  keyHints,
  objectParts,
  titleKey,
  whyKey,
  undoKey,
  unavailableKey,
} from '@/lib/approval-card'
import { APPROVAL_CLICK_GUARD_MS, allowLabelKey, scopeKey } from '@/lib/approval-keys'
import { hostOfUrl } from '@/lib/url-host'
import { useMcp } from '@/runtime/mcp-store'
import { useSnapshotRounds } from '@/runtime/SnapshotProvider'
import { tx } from '@/lib/tx'
import { cn } from '@/lib/utils'
import { visible } from '@/lib/visible'
import type { PendingCard } from '@/runtime/session-store'

// The guard and the two key tables live in lib/approval-keys.ts, where a node test can reach them.
export { APPROVAL_CLICK_GUARD_MS, reasonKey, scopeKey } from '@/lib/approval-keys'

type Card = PendingCard['card']

/** The object line: the one thing the card is about, in full, escaped (②, ②′; E4). */
export function ObjectLine(props: { readonly target: Card['target'] }): JSX.Element {
  const { t } = useTranslation()
  const parts = objectParts(t, props.target)
  const [only] = parts
  if (parts.length === 1 && only !== undefined)
    return (
      <code className={PART_CLASS.value}>
        <PathText text={only.text} />
      </code>
    )
  return (
    <span className="flex flex-col gap-0.5">
      {parts.map((part, index) =>
        part.role === 'note' ? (
          // oxlint-disable-next-line react/no-array-index-key -- the parts are fixed per target type
          <span key={index} className={PART_CLASS.note}>
            {part.text}
          </span>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key -- the parts are fixed per target type
          <code key={index} className={PART_CLASS[part.role]}>
            <PathText text={part.text} />
          </code>
        ),
      )}
    </span>
  )
}

const PART_CLASS = {
  value: 'block whitespace-pre-wrap font-mono text-ui-sm text-text-primary',
  note: 'font-sans text-micro text-text-muted',
  host: 'font-mono text-micro text-text-muted',
} as const

const FIELD_CLASS = 'min-w-0 rounded-[8px] bg-alpha-2 px-3 py-2'
const FIELD_VALUE_CLASS = 'whitespace-pre-wrap break-words font-mono text-ui-sm text-text-primary'
const LABEL_CLASS = 'text-ui-sm text-text-muted'
const FOCUS_CLASS =
  'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-border-focus'
const BUTTON_CLASS = cn(
  'h-7 gap-1.5 rounded-[8px] font-normal transition-colors focus-visible:border-transparent focus-visible:ring-0 active:not-aria-[haspopup]:translate-y-0',
  FOCUS_CLASS,
)
const OBJECT_LABELS = {
  path: ['confirm.object.path'],
  command: [null, 'confirm.object.cwd'],
  search: ['confirm.object.query', 'confirm.object.backend'],
  url: ['confirm.object.url'],
  tool: ['confirm.object.connector', 'confirm.object.tool'],
} as const

/** Pending-card fields. The compact ObjectLine above also serves the answered subtask receipt. */
function ApprovalObject({ target }: { readonly target: Card['target'] }): JSX.Element {
  const { t } = useTranslation()
  const parts = objectParts(t, target)
  const labels = OBJECT_LABELS[target.type]
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {parts.map((part, index) => {
        const label = labels[index]
        const value =
          part.role === 'note' && target.type === 'command' ? visible(target.cwd) : part.text
        return (
          <div
            key={label ?? part.role}
            className={cn(
              FIELD_CLASS,
              label != null && 'grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-4',
            )}
          >
            {label == null ? null : <span className={LABEL_CLASS}>{t(label)} </span>}
            <code
              data-testid={index === 0 ? 'approval-object' : 'approval-object-secondary'}
              className={FIELD_VALUE_CLASS}
            >
              <PathText text={value} />
            </code>
          </div>
        )
      })}
    </div>
  )
}

function ApprovalKeys({
  keys,
  testId,
}: {
  readonly keys: readonly string[]
  readonly testId: string
}): JSX.Element | null {
  const { t } = useTranslation()
  if (keys.length === 0) return null
  return (
    <span className="flex items-center gap-1" data-testid={testId}>
      {keys.map((key, index) => (
        <Fragment key={key}>
          {index === 0 ? null : ' '}
          <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-current px-1 font-sans text-[11px]/[14px]">
            {t(key as never)}
          </kbd>
        </Fragment>
      ))}
    </span>
  )
}

/** A card's facts as its sentence shows them: the same escaping as the object line (②′). */
function visibleFacts(facts: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, visible(value)]))
}

/**
 * The minimal approval card (spec 02 §最小审批卡; H3, F6, D10, E4), one at a time above the composer
 * (stream-progress §审批卡的位置与排队, `ComposerSlots`). A new card takes no focus; focus that comes to it from outside
 * lands on its default button — 「允许」, or 「拒绝」 on an irreversible card. There ⏎ anywhere in the
 * card is 「拒绝」 and only a click (or Space on 「允许」) allows; on any other card ⏎ allows from the
 * card or 「允许」, and on another button does that button's own thing.
 */
export function ApprovalCard(props: {
  readonly pending: PendingCard
  readonly since: number
  /** The call's tool as its row names it: which of a write's arguments are its change (⑤). */
  readonly toolName: string
  readonly input: Readonly<Record<string, unknown>>
  readonly onRespond: (decision: 'allow' | 'deny') => void
}): JSX.Element {
  const { t } = useTranslation()
  const { card } = props.pending
  const { servers } = useMcp()
  const serverName = connectorCardName(card.target, servers)
  const notice = definitionNotice(props.pending.definitionChanged)
  const allowRef = useRef<HTMLButtonElement | null>(null)
  const denyRef = useRef<HTMLButtonElement | null>(null)
  const change = changeView(card, props.toolName, props.input)
  const [showChange, setShowChange] = useState(false)
  const hints = keyHints(card)
  const why = whyKey(card)
  const subtask = props.pending.callKey !== props.pending.anchorCallKey
  const undo = undoKey(card, useSnapshotRounds().data?.status, subtask)
  const irreversible = card.reversibility === 'irreversible'
  const elevated = card.target.type === 'command' && why === 'confirm.reason.elevated'
  const answer = (decision: 'allow' | 'deny'): void => {
    if (Date.now() - props.since >= APPROVAL_CLICK_GUARD_MS) props.onRespond(decision)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>): void => {
    // React types `target` as the card; it is whichever element inside had focus.
    const from: EventTarget = event.target
    const decision = keyAnswer(
      card,
      event.key,
      from === event.currentTarget ? 'card' : from === allowRef.current ? 'allow' : 'other',
    )
    if (decision === null) return
    // Taken from the button too: on an irreversible card ⏎ on 「允许」 denies.
    event.preventDefault()
    answer(decision)
  }
  return (
    // A card, not a control: ⏎ and Esc from its buttons bubble here, which is how ⏎ on 「允许」
    // still denies an irreversible card (§最小审批卡).
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- see above
    <fieldset
      tabIndex={-1}
      data-testid="approval-card"
      data-request-id={card.requestId}
      aria-label={t(titleKey(card) as never)}
      onKeyDown={onKeyDown}
      onFocus={(event) => {
        // Only focus that comes in from elsewhere by keyboard moves: focus moving inside the card,
        // coming back with the window (no related target), or put there by a click stays put.
        const from = event.relatedTarget
        if (!(from instanceof Node) || event.currentTarget.contains(from)) return
        const preferred = (defaultButton(card) === 'deny' ? denyRef : allowRef).current
        // React types `target` as the card; it is whichever element inside took focus.
        const into: Element = event.target
        if (preferred === null || into === preferred) return
        if (into.matches(':focus-visible')) preferred.focus()
      }}
      className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-border-subtle bg-surface-1 py-3 pr-3 pl-4 font-sans"
    >
      <div className="flex items-center gap-1 text-ui font-medium text-text-primary">
        <p data-testid="approval-title">{t(titleKey(card) as never)}</p>
        {change?.kind === 'change' ? (
          <button
            type="button"
            data-testid="approval-change-toggle"
            aria-expanded={showChange}
            aria-label={t(showChange ? 'confirm.hideChange' : 'confirm.showChange')}
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-alpha-2 active:bg-alpha-3',
              FOCUS_CLASS,
            )}
            onClick={() => setShowChange((open) => !open)}
          >
            <ChevronDown aria-hidden className={cn('size-3.5', !showChange && '-rotate-90')} />
          </button>
        ) : null}
      </div>
      {why === null ? null : (
        <p
          className={cn(
            'whitespace-pre-wrap text-ui-sm',
            why === 'confirm.reason.flagged.inspector-failed'
              ? 'text-text-danger'
              : 'text-text-secondary',
          )}
          data-testid="approval-reason"
          data-copy-key={why}
        >
          <PathText
            text={tx(t, why, elevated ? { command: '' } : visibleFacts(card.facts)).trimEnd()}
          />
        </p>
      )}
      {elevated ? <ApprovalObject target={card.target} /> : null}
      {unavailableKey(card) === null ? null : (
        <p data-testid="approval-unavailable" className="text-ui-sm text-text-warning">
          {t('confirm.sandboxUnavailable')}
        </p>
      )}
      {undo === null ? null : (
        <p
          className={
            irreversible
              ? 'text-ui-sm font-medium text-text-danger'
              : 'text-ui-sm text-text-secondary'
          }
          data-testid={irreversible ? 'approval-irreversible' : 'approval-undo'}
          data-copy-key={undo}
        >
          <PathText
            text={tx(
              t,
              undo,
              undo === 'confirm.undo.network.url' && card.target.type === 'url'
                ? { host: hostOfUrl(card.target.url) }
                : undefined,
            )}
          />
        </p>
      )}
      {elevated ? null : <ApprovalObject target={card.target} />}
      {serverName ? (
        <p data-testid="approval-server" className="wrap-anywhere text-ui-sm text-text-secondary">
          {visible(serverName)}
        </p>
      ) : null}
      {notice ? (
        <p data-testid="approval-definition-changed" className="text-ui-sm text-text-secondary">
          {t(notice)}
        </p>
      ) : null}
      {change !== null && (change.expanded || showChange) ? (
        <ApprovalDetails change={change} />
      ) : null}
      <div className="sticky bottom-0 z-10 -my-1 flex items-center justify-between gap-2 bg-surface-1 py-1">
        <Button
          ref={denyRef}
          variant="secondary"
          size="sm"
          className={cn(
            BUTTON_CLASS,
            'bg-alpha-2 text-text-primary hover:bg-alpha-3 active:bg-alpha-4',
          )}
          data-testid="approval-deny"
          onClick={() => answer('deny')}
        >
          {t('confirm.deny')}
          <ApprovalKeys keys={hints.deny} testId="approval-deny-keys" />
        </Button>
        <Button
          ref={allowRef}
          size="sm"
          className={cn(
            BUTTON_CLASS,
            irreversible
              ? 'border-text-danger bg-fill-danger/10 text-text-danger hover:bg-fill-danger/18 focus-visible:border-text-danger active:bg-fill-danger/28'
              : 'bg-fill-accent text-text-on-accent hover:bg-fill-accent-hover active:bg-(--t-fill-accent-pressed)',
          )}
          data-testid="approval-allow"
          onClick={() => answer('allow')}
        >
          {t(allowLabelKey, {
            scope: t(scopeKey(props.pending.allowScope, card.target.type, subtask) as never),
          })}
          <ApprovalKeys keys={hints.allow} testId="approval-allow-keys" />
        </Button>
      </div>
    </fieldset>
  )
}

function ApprovalDetails({
  change,
}: {
  readonly change: NonNullable<ReturnType<typeof changeView>>
}): JSX.Element {
  const { t } = useTranslation()
  if (change.kind === 'arguments') {
    return (
      <div data-testid="approval-input" className={FIELD_CLASS}>
        <p className={LABEL_CLASS}>{t('confirm.arguments')}</p>
        <pre data-testid="approval-change-text" className={cn(FIELD_VALUE_CLASS, 'wrap-anywhere')}>
          {change.sections[0]?.text}
        </pre>
      </div>
    )
  }
  return (
    <div data-testid="approval-input" className="flex min-w-0 flex-col gap-1">
      {change.sections.map((section) => (
        <div key={section.label ?? ''} data-testid="approval-change-section">
          {section.label === null ? null : (
            <p className="text-micro text-text-muted" data-testid="approval-change-label">
              {t(section.label as never)}
            </p>
          )}
          <ClampedPre
            testId="approval-change-text"
            className="rounded-sm bg-surface-0 p-2 font-mono text-micro text-text-primary"
            text={section.text}
          />
        </div>
      ))}
      {change.note === null ? null : (
        <p className="text-micro text-text-muted" data-testid="approval-change-note">
          {t(change.note as never)}
        </p>
      )}
    </div>
  )
}
