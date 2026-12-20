import { Check, ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { EMPTY_DRAFT, answerOf, answersOf, withOther, withPick } from '@/lib/ask'
import type { AskDraft, AskQuestion } from '@/lib/ask'
import { cn } from '@/lib/utils'
import { visible } from '@/lib/visible'
import type { SessionSnapshot } from '@/runtime/session-store'

const SKIPPED: AskDraft = { ...EMPTY_DRAFT, skipped: true }
const ROW =
  'flex min-h-11 w-full items-center gap-3 rounded-sm px-2 py-1 text-left text-ui focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45'

// Until the shell exposes the control tokens, use their matching values in each theme.
const CONTROL_EDGES =
  '[--ask-edge:var(--t-border-control,var(--t-border-strong))] dark:[--ask-edge:var(--t-border-control,var(--t-border-default))] [--ask-edge-hover:var(--t-border-control-hover,var(--t-text-muted))]'

function preventHeldEnter(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.key === 'Enter' && event.repeat) event.preventDefault()
}

function Choices(props: {
  readonly question: AskQuestion
  readonly draft: AskDraft
  readonly last: boolean
  readonly busy: boolean
  readonly change: (draft: AskDraft) => void
  readonly advance: () => void
}): JSX.Element {
  const { t } = useTranslation()
  const { question, draft, last, busy, change, advance } = props
  const multi = question.multiSelect
  const [expanded, setExpanded] = useState(draft.other !== '')
  const other = useRef<HTMLInputElement>(null)
  const focusOther = useRef(false)
  useLayoutEffect(() => {
    if (expanded && focusOther.current) other.current?.focus()
    focusOther.current = false
  }, [expanded])
  const options = useRef<Array<HTMLButtonElement | null>>([])
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const count = question.options.length + 1
    options.current[(index + step + count) % count]?.focus()
  }
  return (
    <div className={CONTROL_EDGES}>
      {question.options.map((option, index) => {
        const picked = draft.picked.includes(option.label)
        return (
          <button
            key={option.label}
            type="button"
            ref={(element) => {
              options.current[index] = element
            }}
            data-testid="ask-option"
            data-label={option.label}
            disabled={busy}
            role={multi ? 'checkbox' : undefined}
            aria-checked={multi ? picked : undefined}
            aria-pressed={multi ? undefined : picked}
            onClick={() => {
              change(withPick(question, draft, option.label))
              if (!multi) {
                setExpanded(false)
                advance()
              }
            }}
            onKeyDown={(event) => move(event, index)}
            className={cn(ROW, 'group/choice', picked ? 'bg-alpha-3' : 'hover:bg-alpha-2')}
          >
            {multi ? (
              <span
                aria-hidden
                data-testid="ask-check"
                className={cn(
                  'grid size-4 shrink-0 place-items-center rounded-[4px]',
                  picked
                    ? 'bg-fill-accent text-text-on-accent'
                    : 'border-[1.5px] border-(color:--ask-edge) group-hover/choice:border-(color:--ask-edge-hover)',
                )}
              >
                {picked ? <Check className="size-3" strokeWidth={3} /> : null}
              </span>
            ) : (
              <span
                aria-hidden
                data-testid="ask-letter"
                className="grid size-6 shrink-0 place-items-center rounded-[4px] bg-alpha-2 text-micro text-text-secondary"
              >
                {String.fromCharCode(65 + index)}
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col whitespace-pre-wrap [overflow-wrap:anywhere]">
              <span>{visible(option.label)}</span>
              {option.description ? (
                <span className="text-micro text-text-muted">{visible(option.description)}</span>
              ) : null}
            </span>
            {!multi && !last ? (
              <ChevronRight
                aria-hidden
                data-testid="ask-arrow"
                className="size-4 shrink-0 text-text-muted"
              />
            ) : null}
          </button>
        )
      })}
      <button
        type="button"
        data-testid="ask-other-toggle"
        aria-expanded={expanded}
        disabled={busy}
        ref={(element) => {
          options.current[question.options.length] = element
        }}
        onKeyDown={(event) => move(event, question.options.length)}
        onClick={() => {
          if (expanded) other.current?.focus()
          else {
            focusOther.current = true
            setExpanded(true)
          }
        }}
        className={cn(ROW, 'text-text-secondary hover:bg-alpha-2')}
      >
        <Pencil aria-hidden className="size-4" />
        {t('ask.otherLabel')}
      </button>
      {expanded ? (
        <input
          ref={other}
          data-testid="ask-other"
          disabled={busy}
          value={draft.other}
          aria-label={t('ask.otherLabel')}
          placeholder={t('ask.other')}
          onChange={(event) => change(withOther(question, draft, event.target.value))}
          onKeyDown={(event) => {
            if (
              event.key !== 'Enter' ||
              event.nativeEvent.isComposing ||
              event.nativeEvent.keyCode === 229
            )
              return
            event.preventDefault()
            if (draft.other.trim()) advance()
          }}
          className="w-full rounded-sm border border-(color:--ask-edge) bg-surface-0 px-2 py-1 text-ui outline-none placeholder:text-text-muted hover:border-(color:--ask-edge-hover) focus-visible:ring-2 focus-visible:ring-ring"
        />
      ) : null}
    </div>
  )
}

// Keyed by request in ToolRow. Keep these hooks mounted through a failed read so retry can
// restore the page, every choice, the untrimmed text and each explicit skip together.
export function AskWidget(props: {
  readonly questions: readonly AskQuestion[]
  readonly pendingRead: SessionSnapshot['pendingRead']
  readonly onRetry: () => Promise<void>
  readonly onAnswer: (answers: Record<string, readonly string[] | null>) => Promise<void>
}): JSX.Element | null {
  const { t } = useTranslation()
  const { questions } = props
  const failed = props.pendingRead === 'failed'
  const [page, setPage] = useState(0)
  const [drafts, setDrafts] = useState<readonly AskDraft[]>(() => questions.map(() => EMPTY_DRAFT))
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const focusPage = useRef(false)
  const retry = useRef<HTMLButtonElement>(null)
  // A replaced subtree hands off keyboard focus only if the user is still in it. A
  // background recheck must leave the composer (or another active control) alone.
  const rememberFocus = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    return () => {
      focusPage.current = element.contains(document.activeElement)
    }
  }, [])
  useLayoutEffect(() => {
    if (focusPage.current) (failed ? retry : heading).current?.focus()
    focusPage.current = false
  }, [page, failed])
  const go = (index: number): void => {
    if (index === page || index < 0 || index >= questions.length) return
    focusPage.current = true
    setPage(index)
  }
  const run = (action: () => Promise<void>): void => {
    if (busy) return
    setBusy(true)
    void action().finally(() => setBusy(false))
  }
  if (failed)
    return (
      <div
        key="failed"
        ref={rememberFocus}
        role="alert"
        className="flex max-w-[508px] items-center gap-2 text-ui-sm text-text-danger"
      >
        {t('ask.failed')}
        <Button
          variant="link"
          size="sm"
          data-testid="ask-retry"
          ref={retry}
          focusableWhenDisabled
          disabled={busy}
          onKeyDown={preventHeldEnter}
          onClick={() => run(props.onRetry)}
        >
          {t('ask.retry')}
        </Button>
      </div>
    )
  const question = questions[page]
  if (question === undefined) return null
  const draft = drafts[page] ?? EMPTY_DRAFT
  const last = page === questions.length - 1
  const change = (next: AskDraft): void =>
    setDrafts((was) => was.map((one, index) => (index === page ? next : one)))
  const count = answerOf(question, draft)?.length ?? 0
  const answers = last ? answersOf(questions, drafts) : null
  const waiting = busy || props.pendingRead === 'loading'
  return (
    <div key="questions" ref={rememberFocus} className="flex w-full max-w-[508px] flex-col gap-2">
      <span
        data-testid="ask-status"
        className="flex items-center gap-2 text-ui-sm text-text-secondary"
      >
        <span aria-hidden className="size-1.5 rounded-pill bg-fill-warning" />
        {t('ask.asking')}
      </span>
      <section
        data-testid="ask-widget"
        aria-label={t('ask.label')}
        className="flex min-w-0 flex-col gap-2 rounded-md border border-border-subtle bg-surface-1 p-3 font-sans [overflow-wrap:anywhere]"
      >
        <div className="flex flex-col gap-1">
          {question.header ? (
            <span data-testid="ask-header" className="text-micro text-text-muted">
              {visible(question.header)}
            </span>
          ) : null}
          <h3
            ref={heading}
            tabIndex={-1}
            data-testid="ask-question"
            className="whitespace-pre-wrap rounded-sm text-ui font-medium focus-visible:ring-2 focus-visible:ring-ring"
          >
            {visible(question.question)}
            {question.multiSelect ? <span data-testid="ask-multi">{t('ask.multiple')}</span> : null}
          </h3>
        </div>
        <Choices
          key={page}
          question={question}
          draft={draft}
          last={last}
          busy={busy}
          change={change}
          advance={() => go(page + 1)}
        />
        <div className="flex flex-wrap items-center gap-2 text-ui-sm text-text-secondary">
          {questions.length > 1 ? (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-xs"
                data-testid="ask-previous"
                aria-label={t('ask.previous')}
                disabled={busy || page === 0}
                onClick={() => go(page - 1)}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <span data-testid="ask-pager" className="tabular-nums">
                {t('ask.pager', { index: page + 1, count: questions.length })}
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                data-testid="ask-forward"
                aria-label={t('ask.forward')}
                disabled={busy || last}
                onClick={() => go(page + 1)}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
          ) : null}
          <output>
            {draft.skipped ? (
              <span data-testid="ask-skipped">{t('ask.skipped')}</span>
            ) : question.multiSelect ? (
              <span data-testid="ask-count">{t('ask.selected', { count })}</span>
            ) : null}
          </output>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              data-testid="ask-skip"
              disabled={busy}
              onClick={() => {
                change(SKIPPED)
                go(page + 1)
              }}
            >
              {t('ask.skip')}
            </Button>
            {last ? (
              <Button
                size="sm"
                data-testid="ask-submit"
                focusableWhenDisabled={waiting}
                disabled={waiting || answers === null}
                onKeyDown={preventHeldEnter}
                onClick={() => {
                  if (answers !== null) run(() => props.onAnswer(answers))
                }}
              >
                {t('ask.sendAll')}
              </Button>
            ) : question.multiSelect ? (
              <Button
                size="sm"
                data-testid="ask-next"
                disabled={busy || !count}
                onClick={() => go(page + 1)}
              >
                {t('ask.next')}
              </Button>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  )
}
