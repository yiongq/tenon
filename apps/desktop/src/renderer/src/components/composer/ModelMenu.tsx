import { invokeRoute, sessionFacts, sessionSelectModel } from '@tenon-app/contracts'
import type {
  ProviderEndpoint,
  ProviderEntryContract,
  RouteRequest,
  SessionModelChoice,
} from '@tenon-app/contracts'
import { useAuiState } from '@assistant-ui/react'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { ComponentProps, JSX, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { SettingsModal } from '@/components/settings/SettingsModal'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { customVendorGone, holdsTools, markLineKey } from '@/lib/custom-vendor'
import { confirmHostFor, heldConfirmHost, rowHostInLine } from '@/lib/data-flow'
import type { SwitchTarget } from '@/lib/send-block'
import { useSessionSnapshot, useSessionStore } from '@/runtime/ChatProvider'
import { useConversation } from '@/runtime/conversation'
import { MaxEffortNotice } from './MaxEffortNotice'
import { TypeModelDialog } from './TypeModelDialog'

/**
 * The model menu (spec 02 §模型菜单与输入框; M5, M6, A11, A14, A15, A16, B14, A9): which model — and
 * thinking level — this session's next message goes to.
 *
 * Grouped by provider, listing only configured ones; an unconfigured provider keeps one greyed row
 * that opens the settings card. A row's first line is the model's display name (its id when it has
 * none: a hand-typed, local or custom row), its second the purpose, with the host kept inline for
 * instances and nondefault addresses (「本机」 for loopback only). Every row describes its destination
 * on highlight and to assistive tech; the chip in the composer shows the same name. A row
 * that holds text conversations only is greyed in a task. A choice — a row, a hand-typed id, a
 * thinking level — that would send history which went to this machine or a private network to a
 * public host turns the menu into a confirmation first: compared with where the history last went
 * (`session.facts`), not with the choice in effect, which a default moved elsewhere can already have
 * made public — unless the session's own choice already confirmed that host (lib/data-flow.ts). A
 * round the kernel held for that reason opens the same confirmation.
 *
 * A custom vendor instance (M6 §运行时「行标记、菜单与任务形态」) is one group of its own after the
 * builtins, named by its `displayName`. A row that passed its probe is `probed` and can be sent in a
 * task; one without a passing probe reads 「尚未通过探测」 and is greyed there like every row that holds
 * text conversations only. An instance offers no hand-typed id (§列表与上限: its rows are added on the
 * settings card, with their limits), and a session whose instance or row was removed shows its model
 * id marked 「（已删除）」 (§实例被删或改坏).
 */

type Row = ProviderEntryContract['models'][number]

interface Choice {
  readonly providerId: string
  readonly modelId: string
  readonly effort: string | null
}

type SelectionIntent = NonNullable<RouteRequest<typeof sessionSelectModel>['intent']>

interface ChildTarget {
  readonly sessionId: string
  readonly task: string
}

type View =
  | { readonly kind: 'list' }
  | {
      readonly kind: 'effort-notice'
      readonly choice: Choice
      readonly offerMedium: boolean
      readonly heldSeq: number
    }
  | {
      readonly kind: 'confirm'
      readonly host: string
      readonly choice: Choice
      readonly intent: SelectionIntent
      readonly child?: ChildTarget
    }

const LIST: View = { kind: 'list' }

/** The session's hand-typed choice, shown as a row of its own provider (A15). */
const HAND_TYPED = (id: string): Row => ({ id, mark: 'unverified-text-only', listing: 'main' })

/** Keep the description mounted even while the highlight tooltip is closed. */
function ModelRowItem({
  description,
  checked,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuItem> & {
  readonly description: string
  readonly checked: boolean
}): JSX.Element {
  const descriptionId = useId()
  return (
    <>
      <DropdownMenuItem
        {...props}
        className="model-menu-row model-menu-model"
        role="menuitemradio"
        aria-checked={checked}
        aria-describedby={descriptionId}
        render={(itemProps, state) => (
          <Tooltip
            open={state.highlighted}
            onOpenChange={(_, details) => {
              // The hint follows the highlight. Let the menu handle Esc even while a pick is pending.
              if (details.reason === 'escape-key') details.allowPropagation()
            }}
          >
            <TooltipTrigger render={<div {...itemProps} aria-describedby={descriptionId} />} />
            {/* The highlighted row already anchors this hint. Its decorative arrow otherwise
                extends 5px below the popup's scroll box, despite the text fitting on one line. */}
            <TooltipContent
              data-testid="model-row-host-tooltip"
              className="w-max max-w-none [&>[data-slot=tooltip-arrow]]:hidden"
            >
              <span className="whitespace-nowrap">{description}</span>
            </TooltipContent>
          </Tooltip>
        )}
      >
        {checked ? (
          <CheckIcon
            data-testid="model-selection-check"
            className="model-menu-check order-last size-3.5"
          />
        ) : null}
        {children}
      </DropdownMenuItem>
      <span id={descriptionId} className="sr-only">
        {description}
      </span>
    </>
  )
}

export interface ModelMenuHandle {
  switchTo(target: SwitchTarget): Promise<void>
}

export function ModelMenu({ ref }: { ref?: Ref<ModelMenuHandle> }): JSX.Element {
  const { t } = useTranslation()
  const effortNoteId = useId()
  /** A catalogue key that arrives as DATA (a `nameKey`, a `purposeKey`), as the settings card does. */
  const fromData = (key: string): string => t(key as never)
  const { sessionId, startSession } = useConversation()
  // An old menu keeps its own view and queue after unmount. Invalidate its navigation
  // synchronously on removal, even if the same conversation is opened again.
  const mountedSession = useRef<{
    id: string
    holdRefresh?: { heldSeq: number; pending: boolean }
  } | null>(null)
  useLayoutEffect(() => {
    mountedSession.current = { id: sessionId }
    return () => {
      mountedSession.current = null
    }
  }, [sessionId])
  const store = useSessionStore()
  const snapshot = useSessionSnapshot()
  // 「下一条消息起生效」 while a Run is live or something waits (§模型菜单与输入框) — main's state, not
  // assistant-ui's, which this runtime never sets.
  const running = snapshot.running || snapshot.pending !== null
  const hasHistory = useAuiState((s) => s.thread.messages.length > 0)
  const [open, setOpen] = useState(false)
  const [view, renderView] = useState<View>(LIST)
  // A refresh and an IPC reply can settle in the same render batch. Publish the new view
  // synchronously so an older click can't submit or close it before React paints.
  const displayed = useRef<View>(LIST)
  const setView = (next: View): void => {
    // Closing the list alone still allows a pending refusal to reopen it. Returning
    // from a confirmation starts a fresh list, so an earlier click stays stale.
    if (next.kind === 'list' && displayed.current.kind === 'list') return
    displayed.current = next.kind === 'list' ? { kind: 'list' } : next
    renderView(displayed.current)
  }
  const entries = snapshot.providers ?? []
  const listed = snapshot.providers !== null
  const current = snapshot.modelChoice
  const factsProfile = snapshot.facts?.profile ?? null
  const profile = factsProfile ?? 'chat'
  const trigger = useRef<HTMLButtonElement>(null)
  const highlight = useRef<HTMLDivElement | null>(null)
  const [highlightChoice, setHighlightChoice] = useState<Choice | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [typing, setTyping] = useState<ProviderEntryContract | null>(null)

  const reload = useCallback(() => store.refreshModel(), [store])

  // Again when the profile changes: the model in effect is that profile's default until one is chosen.
  useEffect(() => {
    void reload()
  }, [reload, factsProfile])

  // A round the kernel held for a public host — a queued send, or 「继续」 — opens the menu on the
  // same confirmation, also when the hold was pushed before this session was on screen.
  // Keyed on the hold's sequence alone: a queue push while a hold lasts (an edit, a withdraw) carries
  // `held` again as a new object, and must not reopen a confirmation the user closed.
  const { heldSeq } = snapshot
  useEffect(() => {
    const session = mountedSession.current
    const live = store.getSnapshot()
    const { held } = live
    if (session?.id !== sessionId || held === null || heldSeq === 0 || live.heldSeq !== heldSeq)
      return
    const refresh = { heldSeq, pending: true }
    session.holdRefresh = refresh
    const isCurrentRefresh = (seq: number): boolean =>
      seq === heldSeq && mountedSession.current === session && session.holdRefresh === refresh
    if (displayed.current.kind === 'effort-notice' && displayed.current.heldSeq !== heldSeq)
      setView(LIST)
    setTyping(null)
    void store
      .refreshModel()
      .then(async () => {
        // After a child finishes, the next hold can already belong to the parent.
        // Refresh the forwarded card before naming the task on a restored page.
        const before = store.getSnapshot()
        if (!isCurrentRefresh(before.heldSeq)) return
        if (before.pendingRead === 'loading' || before.pending?.waitKind === 'approval')
          await store.refreshPending()
        const loaded = store.getSnapshot()
        if (!isCurrentRefresh(loaded.heldSeq)) return
        refresh.pending = false
        const choice = loaded.modelChoice
        if (loaded.held === null || choice === null) {
          setView(LIST)
          return
        }
        const pending = loaded.pending
        let child: ChildTarget | undefined
        if (
          !loaded.heldForSend &&
          pending?.waitKind === 'approval' &&
          pending.card.sessionId !== sessionId
        ) {
          const agent = loaded.model.turns
            .flatMap((turn) => turn.parts)
            .find(
              (part) =>
                part.kind === 'tool' &&
                part.name === 'Agent' &&
                part.callKey === pending.anchorCallKey,
            )
          const description = agent?.kind === 'tool' ? agent.input['description'] : undefined
          child = {
            sessionId: pending.card.sessionId,
            task:
              typeof description === 'string' && description.trim() !== ''
                ? description
                : pending.card.sessionId,
          }
        }
        const target = loaded.providers?.find((entry) => entry.id === choice.providerId)?.endpoint
        setView({
          kind: 'confirm',
          host: heldConfirmHost(held.host, target),
          choice,
          intent: 'confirm',
          ...(child === undefined ? {} : { child }),
        })
        setOpen(true)
      })
      .catch(() => {
        if (!isCurrentRefresh(store.getSnapshot().heldSeq)) return
        setView(LIST)
        refresh.pending = false
      })
  }, [heldSeq, sessionId, store])

  const stillCurrent = (source: View = view): boolean => {
    const session = mountedSession.current
    const live = store.getSnapshot()
    if (session?.id !== sessionId || live.heldSeq !== heldSeq || displayed.current !== source)
      return false
    // The store can expose a hold before the effect starts refreshing the old menu.
    const refresh = session.holdRefresh
    return refresh?.heldSeq === heldSeq ? !refresh.pending : live.held === null
  }

  const choose = async (
    source: View,
    choice: Choice,
    intent: SelectionIntent,
    confirmedHost?: string,
    child?: ChildTarget,
  ): Promise<boolean> => {
    const session = mountedSession.current
    if (!stillCurrent(source)) return false
    const written = await invokeRoute(window.tenon, sessionSelectModel, {
      sessionId: child?.sessionId ?? sessionId,
      ...choice,
      intent,
      confirmedHost,
    })
    if (mountedSession.current !== session) return false
    // A newer hold owns the menu, including one raised while releasing a queued message.
    if (!stillCurrent(source)) return false
    if (written.ok && !written.data.ok && written.data.code === 'needs-confirm') {
      setView({
        kind: 'confirm',
        host: written.data.host,
        choice,
        intent,
        ...(child === undefined ? {} : { child }),
      })
      setOpen(true)
      return true
    }
    setOpen(false)
    setView(LIST)
    setHighlightChoice(null)
    if (written.ok) await reload()
    return false
  }

  /** 「用新模型开新会话」: a new session whose draft already holds the choice; none of the old content. */
  const newSessionWith = async (choice: Choice): Promise<void> => {
    const source = mountedSession.current
    if (source?.id !== sessionId || !stillCurrent()) return
    const next = crypto.randomUUID()
    const written = await invokeRoute(window.tenon, sessionSelectModel, {
      sessionId: next,
      ...choice,
      intent: 'row',
    })
    if (mountedSession.current !== source || !stillCurrent()) return
    setOpen(false)
    setView(LIST)
    setHighlightChoice(null)
    if (written.ok && written.data.ok) startSession(next)
  }

  const entryOf = (providerId: string): ProviderEntryContract | undefined =>
    entries.find((entry) => entry.id === providerId)
  const rowOf = (choice: SessionModelChoice | null): Row | undefined =>
    choice === null
      ? undefined
      : entryOf(choice.providerId)?.models.find((row) => row.id === choice.modelId)

  /**
   * Read at the moment of choosing: where this session's history last went (undefined: unread), and
   * the host its own choice ① sends to now. This is only a hint for the menu. The kernel checks
   * the actual confirmation even when the menu skips its prompt.
   */
  const sentAndConfirmed = async (): Promise<{
    last: ProviderEndpoint | null | undefined
    confirmed: string | null
  }> => {
    const facts = await invokeRoute(window.tenon, sessionFacts, { sessionId })
    if (!facts.ok) return { last: undefined, confirmed: null }
    const chosen = facts.data.chosen
    return {
      last: facts.data.lastEndpoint ?? null,
      confirmed: chosen === undefined ? null : (entryOf(chosen.providerId)?.endpoint.host ?? null),
    }
  }

  /**
   * A choice made — a row, a hand-typed id or a level: the confirmation first when it would send
   * history that went to this machine or a private network to a public host (A9, 验收 34) the
   * session's own choice has not already confirmed (rrE-1); true when that is what it did.
   */
  const commit = async (
    choice: Choice,
    intent: Exclude<SelectionIntent, 'confirm'> = 'row',
    source: View = view,
  ): Promise<boolean> => {
    const session = mountedSession.current
    if (!stillCurrent(source)) return false
    const target = entryOf(choice.providerId)?.endpoint
    const { last, confirmed } = await sentAndConfirmed()
    // A late preflight must neither replace a held confirmation nor submit the old choice.
    if (mountedSession.current !== session || !stillCurrent(source)) return false
    const host = confirmHostFor(last, target, hasHistory, confirmed)
    if (host !== null) {
      setView({ kind: 'confirm', host, choice, intent })
      setOpen(true)
      return true
    }
    return choose(source, choice, intent)
  }

  const pick = (entry: ProviderEntryContract, row: { id: string }): Promise<boolean> =>
    commit({ providerId: entry.id, modelId: row.id, effort: null })

  /** An instance by the name the user gave it (M6 01 修补 4); a builtin by its catalogue name. */
  const nameOf = (entry: ProviderEntryContract): string =>
    entry.displayName ?? fromData(entry.nameKey)

  /** A builtin row by its display name (「Opus 5.5」); a hand-typed, local or custom row by its id. */
  const modelNameOf = (candidate: Row): string =>
    candidate.nameKey === undefined ? candidate.id : fromData(candidate.nameKey)

  const hostLabel = (entry: ProviderEntryContract): string =>
    entry.endpoint.reach === 'loopback' ? t('model.host.local') : entry.endpoint.host

  const secondLine = (entry: ProviderEntryContract, row: Row): string => {
    const key = markLineKey(row.mark, entry.displayName !== undefined, rowHostInLine(entry))
    if (key !== 'model.row.line' && key !== 'model.row.purpose')
      return t(key, { host: hostLabel(entry) })
    const purpose = row.purposeKey === undefined ? row.id : fromData(row.purposeKey)
    return t(key, { purpose, host: hostLabel(entry) })
  }

  const rowDescription = (entry: ProviderEntryContract): string =>
    entry.endpoint.reach === 'loopback'
      ? t('model.row.staysLocal')
      : t('model.row.sendsTo', { host: entry.endpoint.host })

  /** A level's name from the catalogue; a vendor level it has no entry for shows as the vendor's. */
  const levelName = (level: string): string => {
    const key = `model.effort.level.${level}`
    const name = t(key as never)
    return name === key ? level : name
  }

  const row = rowOf(current)
  const effortShown = current?.effort ?? row?.defaultEffort
  const notice = view.kind === 'effort-notice' && view.heldSeq === heldSeq ? view : null

  const pickEffort = (choice: Choice): void => {
    if (!stillCurrent()) return
    const levels = row?.effortLevels
    const highest = levels?.at(-1)
    if (
      highest !== undefined &&
      choice.effort === highest &&
      effortShown !== undefined &&
      effortShown !== highest
    ) {
      setView({
        kind: 'effort-notice',
        choice,
        offerMedium: row?.defaultEffort !== highest && levels?.includes('medium') === true,
        heldSeq,
      })
      setOpen(false)
      setHighlightChoice(null)
      return
    }
    void commit(choice, 'effort')
  }

  const answerNotice = (answer: 'max' | 'medium' | 'dismiss'): void => {
    if (notice === null || !stillCurrent()) return
    setView(LIST)
    if (answer === 'dismiss') return
    void commit(
      answer === 'max' ? notice.choice : { ...notice.choice, effort: 'medium' },
      'effort',
      displayed.current,
    )
  }
  // §实例被删或改坏: the session's instance, or its row, is no longer listed.
  const gone = current !== null && listed && customVendorGone(current.providerId, current, entries)
  const triggerText =
    current === null
      ? t('model.trigger.label')
      : gone
        ? t('model.trigger.removed', { model: current.modelId })
        : row?.effortLevels !== undefined && effortShown !== undefined
          ? t('model.trigger.withEffort', {
              model: modelNameOf(row),
              effort: levelName(effortShown),
            })
          : row === undefined
            ? current.modelId
            : modelNameOf(row)
  const configured = entries.filter((entry) => entry.configured)
  // 「手填模型 ID」 is a builtin's only: an instance's rows come from the settings card (§列表与上限).
  const typable = configured.filter((entry) => entry.displayName === undefined)
  const moreRows = configured.flatMap((entry) =>
    entry.models
      .filter((candidate) => candidate.listing === 'more')
      .map((candidate) => ({ entry, candidate })),
  )
  const currentEntry = current === null ? undefined : entryOf(current.providerId)
  // An instance has no hand-typed row: a choice its list lacks is a removed row (§实例被删或改坏).
  const handTyped =
    current !== null &&
    row === undefined &&
    currentEntry !== undefined &&
    currentEntry.displayName === undefined
      ? current
      : null

  // The box's shortcut follows the menu's exact confirmation and commit path.
  useImperativeHandle(ref, () => ({
    async switchTo({ entry, row: candidate }) {
      if (!stillCurrent()) return
      const choice = { providerId: entry.id, modelId: candidate.id, effort: null }
      if (rowHostInLine(entry)) {
        setHighlightChoice(choice)
        setView(LIST)
        setOpen(true)
      } else {
        await commit(choice)
      }
    },
  }))

  return (
    <>
      <DropdownMenu
        open={open}
        onOpenChangeComplete={(shown) => {
          if (shown && highlightChoice !== null) highlight.current?.focus()
        }}
        onOpenChange={(next) => {
          if (displayed.current.kind === 'effort-notice') return
          setOpen(next)
          if (next) void reload()
          else {
            setView(LIST)
            setHighlightChoice(null)
          }
        }}
      >
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              ref={trigger}
              data-testid="model-menu-trigger"
              aria-label={t('model.trigger.label')}
              className="h-auto min-h-(--t-h-control-compact) shrink-0 gap-1 px-2 py-0.5 font-sans text-ui-sm text-text-secondary"
            />
          }
        >
          <span
            className="min-w-0 max-w-48 wrap-anywhere whitespace-normal"
            data-testid="model-menu-current"
          >
            {triggerText}
          </span>
          <ChevronDownIcon className="size-4 text-text-muted" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="top"
          finalFocus={view.kind === 'effort-notice' ? false : undefined}
          className={
            view.kind === 'confirm'
              ? 'w-max min-w-72 max-w-(--available-width)'
              : // Fit the longest purpose as one line (00 验收 12).
                'model-menu-popup w-max min-w-[min(311px,var(--available-width))] max-w-(--available-width) overflow-x-auto'
          }
          data-testid="model-menu"
        >
          {view.kind === 'confirm' ? (
            <DropdownMenuGroup data-testid="model-confirm">
              <DropdownMenuLabel className="max-w-72 whitespace-normal">
                {view.child === undefined
                  ? t('model.confirm.title', { host: view.host })
                  : t('model.confirm.childTitle', { task: view.child.task, host: view.host })}
              </DropdownMenuLabel>
              <DropdownMenuItem
                data-testid="model-confirm-switch"
                closeOnClick={false}
                onClick={() => void choose(view, view.choice, view.intent, view.host, view.child)}
              >
                {t('model.confirm.switch')}
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="model-confirm-new-chat"
                closeOnClick={false}
                onClick={() => void newSessionWith(view.choice)}
              >
                {t('model.confirm.newChat')}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          ) : view.kind === 'list' ? (
            <>
              {running ? (
                // A group label must sit in a group (Base UI throws otherwise).
                <DropdownMenuGroup>
                  {/* Base UI hides a group label from assistive tech (it only names its group);
                      this one is a note the menu is read with. */}
                  <DropdownMenuLabel aria-hidden={false} data-testid="model-next-message">
                    {t('model.nextMessage')}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
              ) : null}
              {entries.map((entry) =>
                entry.configured ? (
                  <DropdownMenuGroup key={entry.id} data-testid={`model-group-${entry.id}`}>
                    <DropdownMenuLabel>{nameOf(entry)}</DropdownMenuLabel>
                    {[
                      ...entry.models.filter((candidate) => candidate.listing === 'main'),
                      ...(handTyped?.providerId === entry.id
                        ? [HAND_TYPED(handTyped.modelId)]
                        : []),
                    ].map((candidate) => {
                      const blocked = profile === 'cowork' && !holdsTools(candidate.mark)
                      const checked =
                        current?.providerId === entry.id && current.modelId === candidate.id
                      return (
                        <ModelRowItem
                          ref={
                            highlightChoice?.providerId === entry.id &&
                            highlightChoice.modelId === candidate.id
                              ? highlight
                              : undefined
                          }
                          description={rowDescription(entry)}
                          checked={checked}
                          key={candidate.id}
                          data-testid={`model-row-${entry.id}-${candidate.id}`}
                          disabled={blocked}
                          closeOnClick={false}
                          onClick={() => void pick(entry, candidate)}
                        >
                          <span className="flex min-w-0 flex-col">
                            <span className="text-ui text-text-primary">
                              {modelNameOf(candidate)}
                            </span>
                            <span className="text-micro text-text-muted">
                              {blocked
                                ? t('model.row.textOnlyInTask')
                                : secondLine(entry, candidate)}
                            </span>
                          </span>
                        </ModelRowItem>
                      )
                    })}
                  </DropdownMenuGroup>
                ) : (
                  <DropdownMenuItem
                    key={entry.id}
                    data-testid={`model-unconfigured-${entry.id}`}
                    className="text-text-muted"
                    onClick={() => setSettingsOpen(true)}
                  >
                    {t(entry.refused === undefined ? 'model.notConfigured' : 'model.refused', {
                      provider: nameOf(entry),
                    })}
                  </DropdownMenuItem>
                ),
              )}
              {row?.effortLevels !== undefined && current !== null ? (
                <>
                  <DropdownMenuSeparator />
                  {/* A quick reopen can interrupt the exit animation. Start the effort
                      submenu fresh so hover works after selecting a level. */}
                  <DropdownMenuSub key={open ? 'open' : 'closed'}>
                    <DropdownMenuSubTrigger className="model-menu-row" data-testid="model-effort">
                      {t('model.effort.menu')}
                      <span className="model-effort-current" data-testid="model-effort-current">
                        {effortShown === undefined ? null : levelName(effortShown)}
                      </span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent
                      side="left"
                      // The trigger is inset 4px from the popup edge.
                      sideOffset={10}
                      className="model-menu-popup w-max min-w-[min(260px,var(--available-width))] max-w-(--available-width) overflow-x-auto"
                      data-testid="model-effort-levels"
                      aria-describedby={effortNoteId}
                    >
                      <p
                        id={effortNoteId}
                        className="model-effort-note"
                        data-testid="model-effort-note"
                      >
                        {t('model.effort.note')}
                      </p>
                      {running ? (
                        <DropdownMenuGroup>
                          <DropdownMenuLabel
                            aria-hidden={false}
                            data-testid="model-next-message-cache"
                            className="max-w-64 whitespace-normal"
                          >
                            {t('model.nextMessageCache')}
                          </DropdownMenuLabel>
                        </DropdownMenuGroup>
                      ) : null}
                      {row.effortLevels.map((level, i, all) => (
                        <DropdownMenuItem
                          key={level}
                          data-testid={`model-effort-${level}`}
                          className="model-menu-row justify-between"
                          role="menuitemradio"
                          aria-checked={effortShown === level}
                          // Open until `commit` decides: it may turn the menu into the confirmation.
                          closeOnClick={false}
                          onClick={() =>
                            pickEffort({
                              providerId: current.providerId,
                              modelId: current.modelId,
                              effort: level,
                            })
                          }
                        >
                          <span data-testid="model-effort-name">{levelName(level)}</span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {effortShown === level ? (
                              <CheckIcon
                                data-testid="model-effort-check"
                                className="model-menu-check size-3.5"
                              />
                            ) : null}
                            {row.defaultEffort === level ? (
                              <span className="model-effort-tag" data-testid="model-effort-default">
                                {t('model.effort.default')}
                              </span>
                            ) : null}
                            {i === all.length - 1 ? (
                              <span
                                className="model-effort-tag model-effort-tag-warning"
                                data-testid="model-effort-highest"
                              >
                                {t('model.effort.highest')}
                              </span>
                            ) : null}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                </>
              ) : null}
              <DropdownMenuSeparator />
              {moreRows.length === 0 && typable.length === 0 ? null : (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger data-testid="model-more">
                    {t('model.more')}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent data-testid="model-more-menu">
                    {moreRows.map(({ entry, candidate }) => (
                      <ModelRowItem
                        description={rowDescription(entry)}
                        checked={
                          current?.providerId === entry.id && current.modelId === candidate.id
                        }
                        key={`${entry.id}-${candidate.id}`}
                        data-testid={`model-row-${entry.id}-${candidate.id}`}
                        closeOnClick={false}
                        onClick={() => void pick(entry, candidate)}
                      >
                        <span className="flex min-w-0 flex-col">
                          <span className="text-ui text-text-primary">
                            {modelNameOf(candidate)}
                          </span>
                          <span className="text-micro text-text-muted">
                            {secondLine(entry, candidate)}
                          </span>
                        </span>
                      </ModelRowItem>
                    ))}
                    {typable.map((entry) => (
                      <DropdownMenuItem
                        key={`${entry.id}-type`}
                        data-testid={`model-type-${entry.id}`}
                        onClick={() => {
                          if (stillCurrent()) setTyping(entry)
                        }}
                      >
                        {t('model.typeModelFor', { provider: nameOf(entry) })}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              <DropdownMenuItem data-testid="model-manage" onClick={() => setSettingsOpen(true)}>
                {t('model.manage')}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <MaxEffortNotice
        open={notice !== null}
        offerMedium={notice?.offerMedium === true}
        finalFocus={() => displayed.current.kind !== 'confirm' && trigger.current}
        onAnswer={answerNotice}
      />
      <SettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
      <TypeModelDialog
        key={typing?.id ?? 'closed'}
        entry={typing}
        providerName={typing === null ? '' : nameOf(typing)}
        onClose={() => setTyping(null)}
        onUse={(modelId) => {
          if (typing === null) return
          const entry = typing
          setTyping(null)
          void pick(entry, { id: modelId })
        }}
      />
    </>
  )
}
