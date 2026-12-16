import {
  approvalCurrent,
  approvalList,
  approvalRespond,
  approvalResume,
  chatContinue,
  chatEvent,
  chatEventSchema,
  chatQueueAct,
  chatQueueEvent,
  chatSend,
  chatSendNow,
  chatStop,
  configGet,
  configSet,
  confirmRequestEvent,
  invokeRoute,
  sessionFacts,
  sessionSetApprovalMode,
  providerList,
  sessionModelChoice,
  sessionMessages,
} from '@tenon-app/contracts'
import type {
  ApprovalMode,
  ChatEvent,
  MessageRowContract,
  RouteResponse,
  SessionFactsResponse,
  ProviderEntryContract,
  SessionModelChoice,
} from '@tenon-app/contracts'
import type { TenonBridge } from '../../../preload/index'
import { downgradeOf } from '../lib/approval-mode'
import type { Downgrade } from '../lib/approval-mode'
import { customVendorGone, holdsTools } from '../lib/custom-vendor'
import type { EarlierState } from '../lib/earlier'
import { modelBlock } from '../lib/send-block'
import type { SendBlock } from '../lib/send-block'
import type { AskAnswers } from '../lib/ask'
import { markHeldForSend, queueOf, queuedTextOf } from './queue-state'
import type { QueuedItem } from './queue-state'
import { RESTORE_LIMIT } from './restore'
import { runSinceOf, runStateOf, subscribeRunState } from './run-state'
import {
  EMPTY_THREAD,
  applyEvent,
  prependRows,
  threadFromRows,
  withSentText,
  withSettled,
  withoutTurn,
} from './thread-model'
import type { ThreadModel } from './thread-model'

export type { QueuedItem }

type Pending = NonNullable<RouteResponse<typeof approvalCurrent>>

/** What `approval.current` answers for an approval, as the card reads it. */
export type PendingCard = Extract<Pending, { waitKind: 'approval' }>
/** What `approval.current` answers for a question (plan step 26): the call; its input holds the rest. */
export type PendingQuestion = Extract<Pending, { waitKind: 'question' }>

/** The decision a card or a question stands for: what an answer names, and what dedupes a read. */
function requestIdOf(pending: Pending): string {
  return pending.waitKind === 'approval' ? pending.card.requestId : pending.requestId
}

/** An answer this window gave, kept until the row's own outcome says so (a live collapse). */
export interface Answered {
  readonly outcome: 'allowed' | 'denied'
  readonly scope: 'once' | 'session' | null
  readonly target: PendingCard['card']['target']
  readonly subtask: boolean
}

export interface SessionSnapshot {
  readonly providers: readonly ProviderEntryContract[] | null
  readonly modelChoice: SessionModelChoice | null
  readonly model: ThreadModel
  /** First round that may include a reply from another round, indexed in model.turns. */
  readonly uncertainFrom: number | null
  readonly queue: readonly QueuedItem[]
  readonly held: { readonly host: string } | null
  /** Bumped by each round held for a public host (a queue push or 「继续」): the menu's confirmation. */
  readonly heldSeq: number
  /** A root message can be held while a forwarded child approval is still on screen. */
  readonly heldForSend: boolean
  readonly pendingCall: {
    readonly name: string
    readonly input: Readonly<Record<string, unknown>>
  } | null
  readonly pending: Pending | null
  readonly pendingRead: 'loading' | 'failed' | 'ready'
  readonly resumeRead: 'loading' | 'failed' | 'ready'
  /** A successful list short enough to rule out an unseen wait for this root. */
  readonly listRulesOutWait: boolean
  /** When the current card arrived: clicks within `APPROVAL_CLICK_GUARD_MS` do nothing. */
  readonly pendingSince: number
  /** Keyed by the row the card hung under (`anchorCallKey`), where the collapsed line shows. */
  readonly answered: ReadonlyMap<string, Answered>
  /**
   * The host a URL card showed when this window answered it, by the same key; kept once the call's
   * own outcome has made the collapse above unneeded, as the outcome carries the URL, not the card's
   * host (stream-progress §答完以后).
   */
  readonly answeredHosts: ReadonlyMap<string, string>
  /**
   * A question this window answered, by its call's key: the summary card's data until the call's
   * own outcome brings it (`tool-outcome`'s `question`; open question 18).
   */
  readonly asked: ReadonlyMap<string, AskAnswers>
  /** The kernel's resumable set holds this root (`approval.list`'s `resume` row). */
  readonly resumable: boolean
  readonly facts: SessionFactsResponse | null
  /** The latest facts read succeeded. Only the top bar requires this confirmation. */
  readonly factsConfirmed: boolean
  readonly running: boolean
  readonly runId: string | null
  /** When this window first heard of the Run now going (or closing), else null: the status line's clock. */
  readonly runSince: number | null
  /** False while startup recovery's restore is in flight (B15): nothing can be sent. */
  readonly canSend: boolean
  /** A task whose model holds text conversations only: sending is disabled, with the reason (A15). */
  readonly textOnlyTask: boolean
  /** Spec 06 §界面「说明条」: shown once, on the first switch to auto, until 「知道了」. */
  readonly autoNotice: boolean
  /** Spec 06 §界面「降档提示」: this window saw the task leave auto on blocks; closable. */
  readonly downgrade: Downgrade | null
  /**
   * The page before the first stored message shown (session-basics §上翻): `idle` while a full page is
   * shown and there may be more before it, `loading` and `failed` for the read of it, `start` once the
   * first message of the conversation is shown (also for a conversation that opened on a short page).
   */
  readonly earlier: EarlierState
}

type HoldState = Pick<SessionSnapshot, 'held' | 'heldSeq'>

function holdReplaced(before: HoldState, current: HoldState): boolean {
  // A send can establish the first hold. If one already existed, even a single
  // clear and re-hold for the same host belongs to a different confirmation.
  return (
    current.heldSeq > before.heldSeq + 1 || (before.held !== null && current.held !== before.held)
  )
}

function readCurrent(bridge: TenonBridge, sessionId: string) {
  // Keep an explicit failure response distinct from both a rejected call and a successful null.
  return invokeRoute(bridge, approvalCurrent, { sessionId }).catch(() => undefined)
}

/** Whether the call has its outcome in the thread already (live or redrawn). */
function hasOutcome(model: ThreadModel, callKey: string): boolean {
  return model.turns.some((turn) =>
    turn.parts.some(
      (part) => part.kind === 'tool' && part.callKey === callKey && part.outcome !== null,
    ),
  )
}

/**
 * Whether the call's outcome in the thread already names the answer that closed it (`approval`):
 * the row then reads the answer from its own outcome, a local collapsed line is not needed.
 */
function hasNamedAnswer(model: ThreadModel, callKey: string): boolean {
  return model.turns.some((turn) =>
    turn.parts.some(
      (part) =>
        part.kind === 'tool' && part.callKey === callKey && part.outcome?.approval !== undefined,
    ),
  )
}

/** A send whose message the events will show: a `user-message`, or a queue push (§插话与输入框状态表). */
const EVENTS_FOLLOW: ReadonlySet<string> = new Set(['started', 'queued', 'held'])

const attachedStores = new Set<SessionStore>()

/** Every settings entry point refreshes the visible session from the same two routes. */
export function settingsClosed(): void {
  for (const store of attachedStores) void store.refreshModel()
}

let localIds = 0
const nextLocalId = (): string => `local-${String((localIds += 1))}`

/** `approval.list`'s `limit` where this session's `resume` row is looked for (暂定，没校准). */
export const APPROVAL_LIST_LIMIT = 20

/**
 * One session's state on screen (spec 02 plan step 20), behind assistant-ui's external-store runtime:
 * the thread from the stored rows and the live `chat.event`s, the queue from `chat.queue` (seeded
 * from the window's queue table, so a session shown again still has it), the card from
 * `approval.current` (every other source — `confirm.request`, a `paused` end, a `stale` answer, a
 * superseded call — is only a signal to read it again), the running flag from `run.state`.
 */
export class SessionStore {
  readonly sessionId: string
  readonly #bridge: TenonBridge
  readonly #listeners = new Set<() => void>()
  #snapshot: SessionSnapshot
  /** The text of each queued item seen, for the `user-message` that inserts it. */
  readonly #queuedTexts = new Map<string, string>()
  #answering: PendingQuestion | null = null
  /** Each read is numbered; an answer older than the newest one asked for is dropped. */
  readonly #asked = { pending: 0, facts: 0, resumable: 0, model: 0 }
  #modelRefresh: Promise<void> = Promise.resolve()
  #opened = false
  #attachment?: AbortSignal
  /** Counts the user's mode choices, so a choice made while a Run closed is never read as a downgrade. */
  #modeChoices = 0
  /** Final child rows are immutable for this handoff; overlapping reads share a promise. */
  readonly #childReads = new Map<string, Promise<void>>()
  readonly #settledChildren = new Set<string>()
  /**
   * The `orderSeq` of the oldest stored row shown: the cursor of the page before it. It is the
   * `orderSeq`, not the `entryId` — a revision moves the entry and never the order — and only a row
   * read from the store counts, never a turn this window made live.
   */
  #oldest: number | null
  readonly #openingTail: Pick<MessageRowContract, 'messageId' | 'orderSeq' | 'entryId'> | null
  #checkingTail = false

  constructor(
    sessionId: string,
    bridge: TenonBridge,
    rows: readonly MessageRowContract[],
    canSend = true,
  ) {
    this.sessionId = sessionId
    this.#bridge = bridge
    this.#oldest = rows[0]?.orderSeq ?? null
    const tail = rows.at(-1)
    this.#openingTail = tail
      ? { messageId: tail.messageId, orderSeq: tail.orderSeq, entryId: tail.entryId }
      : null
    const run = runStateOf(sessionId)
    const queued = queueOf(sessionId)
    for (const item of queued.items) this.#queuedTexts.set(item.queuedId, item.text)
    this.#snapshot = {
      providers: null,
      modelChoice: null,
      model: rows.length === 0 ? EMPTY_THREAD : threadFromRows(rows),
      queue: queued.items,
      held: queued.held,
      heldSeq: queued.heldSeq,
      heldForSend: queued.heldForSend === true,
      uncertainFrom: null,
      pendingCall: null,
      pending: null,
      pendingRead: 'loading',
      resumeRead: 'loading',
      listRulesOutWait: false,
      pendingSince: 0,
      answered: new Map(),
      answeredHosts: new Map(),
      asked: new Map(),
      resumable: false,
      facts: null,
      factsConfirmed: false,
      running: run.running,
      runId: run.runId,
      runSince: runSinceOf(sessionId),
      canSend,
      textOnlyTask: false,
      autoNotice: false,
      downgrade: null,
      // A window opens on the last `RESTORE_LIMIT` rows: a shorter page is the whole conversation.
      earlier: rows.length < RESTORE_LIMIT ? 'start' : 'idle',
    }
  }

  getSnapshot = (): SessionSnapshot => this.#snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  #set(next: Partial<SessionSnapshot>): void {
    const model = next.model ?? this.#snapshot.model
    const uncertainFrom = this.#checkingTail ? this.#openingGap(model) : model.uncertainFrom
    this.#snapshot = { ...this.#snapshot, ...next, uncertainFrom: uncertainFrom ?? null }
    if ('providers' in next || 'modelChoice' in next || 'facts' in next) {
      const { providers, modelChoice, facts } = this.#snapshot
      if (providers !== null && modelChoice !== null) {
        const entry = providers.find((item) => item.id === modelChoice.providerId)
        const gone = customVendorGone(modelChoice.providerId, modelChoice, providers)
        const row = entry?.models.find((item) => item.id === modelChoice.modelId)
        const textOnlyTask =
          facts?.profile === 'cowork' &&
          entry !== undefined &&
          !gone &&
          !holdsTools(row?.mark ?? 'unverified-text-only')
        this.#snapshot = { ...this.#snapshot, textOnlyTask }
      }
    }
    if (this.#snapshot.pending === null) this.#snapshot = { ...this.#snapshot, pendingCall: null }
    for (const listener of this.#listeners) listener()
  }

  /** Both send paths and the composer use this one decision. */
  sendBlock(): SendBlock | null {
    if (!this.#snapshot.canSend) return 'restoring'
    const unavailable = modelBlock(this.#snapshot.providers, this.#snapshot.modelChoice)
    if (unavailable !== null) return unavailable
    return this.#snapshot.textOnlyTask ? 'textOnlyTask' : null
  }

  refreshModel(): Promise<void> {
    const asked = (this.#asked.model += 1)
    const refreshing = Promise.all([
      invokeRoute(this.#bridge, providerList, {}).catch(() => ({ ok: false as const })),
      invokeRoute(this.#bridge, sessionModelChoice, { sessionId: this.sessionId }).catch(() => ({
        ok: false as const,
      })),
    ]).then(async ([list, choice]) => {
      // A caller restoring a held confirmation reads the snapshot after awaiting this refresh.
      // If another read superseded it, wait for that one to populate the shared state first.
      if (asked !== this.#asked.model) {
        await this.#modelRefresh
        return
      }
      this.#set({
        providers: list.ok ? list.data : null,
        modelChoice: choice.ok ? choice.data : null,
        ...(!list.ok || !choice.ok ? { textOnlyTask: false } : {}),
      })
    })
    this.#modelRefresh = refreshing
    return refreshing
  }

  setCanSend(canSend: boolean): void {
    if (canSend !== this.#snapshot.canSend) this.#set({ canSend })
  }

  setTextOnlyTask(textOnlyTask: boolean): void {
    if (textOnlyTask !== this.#snapshot.textOnlyTask) this.#set({ textOnlyTask })
  }

  // Anchor the check to the original tail even if earlier pages or new turns arrive meanwhile.
  #openingGap(model: ThreadModel): number {
    const end = model.turns.findIndex((turn) => turn.id === this.#openingTail?.messageId)
    const start = model.turns.findLastIndex((turn, i) => i <= end && turn.persistedUser === true)
    return Math.min(model.uncertainFrom ?? Infinity, Math.max(0, start))
  }

  /** Subscribe first, then compare the stable order and revision of the newest persisted row.
   * Never replace live deltas with a second history read. A run already underway may have lost
   * its first deltas even if the last persisted row still matches. Only reopening can repair it. */
  async #checkOpeningTail(signal: AbortSignal): Promise<void> {
    const tail = this.#openingTail
    if (!tail) return
    const joiningRun = this.#snapshot.running || runStateOf(this.sessionId).running
    this.#checkingTail = true
    this.#set({})
    const page = await invokeRoute(this.#bridge, sessionMessages, {
      sessionId: this.sessionId,
      limit: 1,
    }).catch(() => null)
    if (signal.aborted) return
    this.#checkingTail = false
    const last = page?.ok ? page.data.at(-1) : undefined
    const model = this.#snapshot.model
    const verified =
      !joiningRun &&
      last?.sessionId === this.sessionId &&
      last.messageId === tail.messageId &&
      last.orderSeq === tail.orderSeq &&
      last.entryId === tail.entryId
    this.#set(verified ? {} : { model: { ...model, uncertainFrom: this.#openingGap(model) } })
  }

  /** Subscribes to the pushes of this session; returns the undo. */
  attach(): () => void {
    attachedStores.add(this)
    const offs = [
      this.#bridge.on(chatEvent.channel, (payload) => {
        const parsed = chatEventSchema.safeParse(payload)
        if (parsed.success && parsed.data.sessionId === this.sessionId) this.#onEvent(parsed.data)
      }),
      this.#bridge.on(chatQueueEvent.channel, (payload) => {
        const parsed = chatQueueEvent.payload.safeParse(payload)
        if (!parsed.success || parsed.data.sessionId !== this.sessionId) return
        this.#onQueue(parsed.data.items, parsed.data.held ?? null)
      }),
      // Only a signal: the card itself is read from `approval.current` (§最小审批卡「数据」).
      this.#bridge.on(confirmRequestEvent.channel, () => void this.refreshPending()),
      subscribeRunState(() => this.#readRunState()),
    ]
    const check = new AbortController()
    this.#attachment = check.signal
    void this.#checkOpeningTail(check.signal)
    // What the tables heard between this store's construction (during render) and now (an effect):
    // a push in that gap reached only them.
    this.#readRunState()
    const queued = queueOf(this.sessionId)
    if (queued.items !== this.#snapshot.queue || queued.held !== this.#snapshot.held) {
      this.#onQueue(queued.items, queued.held)
    }
    if (queued.heldForSend && !this.#snapshot.heldForSend) this.#showHeldSend()
    return () => {
      check.abort()
      attachedStores.delete(this)
      for (const off of offs) off()
    }
  }

  #readRunState(): void {
    const run = runStateOf(this.sessionId)
    if (run.running !== this.#snapshot.running || run.runId !== this.#snapshot.runId) {
      this.#set({
        running: run.running,
        runId: run.runId,
        runSince: runSinceOf(this.sessionId),
      })
    }
  }

  #onQueue(items: readonly QueuedItem[], held: { readonly host: string } | null): void {
    const fresh = items.filter((item) => !this.#queuedTexts.has(item.queuedId))
    for (const item of items) this.#queuedTexts.set(item.queuedId, item.text)
    // A message this window just sent that queued instead of opening a Run: its bubble is in the
    // queue now, so the turn shown for it goes — the oldest one with its words, as sends queue in
    // the order they were made.
    let model = this.#snapshot.model
    for (const item of fresh) {
      const shown = model.turns.find(
        (turn) =>
          turn.optimistic === true &&
          turn.parts.some((part) => part.kind === 'text' && part.text === item.text),
      )
      if (shown !== undefined) model = withoutTurn(model, shown.id)
    }
    // A new hold, not every push while one lasts: an edit or a withdraw re-sends `held` too.
    const before = this.#snapshot.held
    const newHold = held !== null && (before === null || before.host !== held.host)
    const heldSeq = newHold ? this.#snapshot.heldSeq + 1 : this.#snapshot.heldSeq
    const heldForSend = !newHold && held !== null && this.#snapshot.heldForSend
    this.#set({
      model,
      queue: items,
      held: held !== null && !newHold ? before : held,
      heldSeq,
      heldForSend,
    })
  }

  #onEvent(event: ChatEvent): void {
    const model = applyEvent(this.#snapshot.model, event, {
      now: Date.now(),
      nextId: nextLocalId,
      queuedText: (queuedId) =>
        this.#queuedTexts.get(queuedId) ?? queuedTextOf(this.sessionId, queuedId),
    })
    const terminal = event.type === 'done' || event.type === 'error'
    if (terminal) {
      // Subscribers must never see a finished reply with the preceding round's successful reads.
      this.#set({ model, pendingRead: 'loading', resumeRead: 'loading', listRulesOutWait: false })
    } else if (model !== this.#snapshot.model) {
      this.#set({ model })
    }
    const pending = this.#snapshot.pending
    if (event.type === 'tool-outcome') {
      void this.#refreshChildren()
      const answered = this.#snapshot.answered
      // The row's own outcome is on it now — the kernel names the answer on every closure an answer
      // wrote, a stricter re-judgement's included — so the collapse this window made is not needed.
      if (answered.has(event.callKey) && event.approval !== undefined) {
        const kept = new Map(answered)
        kept.delete(event.callKey)
        this.#set({ answered: kept })
      }
      // The call the card waited on closed without an answer from here — superseded by a new
      // message, cancelled by a stop: the card goes at once, with no collapsed line (§最小审批卡「答完」).
      if (
        pending?.waitKind === 'approval' &&
        (event.callKey === pending.callKey || event.callKey === pending.anchorCallKey)
      ) {
        this.#set({ pending: null, pendingRead: 'loading', pendingSince: 0 })
        void this.refreshPending()
      }
      // The question has its result — answered, typed, or 「未作答」 after a stop: the widget goes,
      // and the summary card under its row reads the result (§阶段 2 做的组件 `AskSummaryCard`).
      if (pending?.waitKind === 'question' && event.callKey === pending.callKey) {
        this.#set({ pending: null, pendingRead: 'loading', pendingSince: 0 })
        void this.refreshPending()
      }
      const asked = this.#snapshot.asked
      if (asked.has(event.callKey) && event.question !== undefined) {
        const kept = new Map(asked)
        kept.delete(event.callKey)
        this.#set({ asked: kept })
      }
    }
    if (event.type === 'user-message') {
      // A message that went in while something waited supersedes it (§多卡、拒绝与取代).
      if (pending !== null) void this.refreshPending()
      // The first message establishes the session: the mode is fixed from here (§界面范围 ModeSwitch).
      if (this.#snapshot.facts?.established === false) void this.refreshFacts()
    }
    if (terminal) {
      void this.#refreshChildren()
      // A Run that paused left a card to fetch (§答复与投递); any end may have cleared one.
      void this.refreshPending()
      void this.refreshResumable()
      // A Run in auto may have ended on blocks and left the task in manual (06 §熔断).
      if (this.#snapshot.facts?.approvalMode === 'auto') {
        void this.#readDowngrade(event.type === 'done' ? event.endReason : undefined)
      } else if (this.#snapshot.facts?.established === false) void this.refreshFacts()
    }
  }

  /**
   * What an opened session needs besides its rows: its card, its facts, whether it can resume.
   * Once per store: a remount of the same session (React's StrictMode runs effects twice) must not
   * resume twice (§离开会话 第 4 条: exactly one `approval.resume`).
   */
  async open(o: { readonly resume: boolean }): Promise<void> {
    if (this.#opened) return
    this.#opened = true
    await Promise.all([
      this.refreshPending(),
      this.refreshFacts(),
      this.refreshModel(),
      this.refreshResumable(),
      this.#refreshChildren(),
    ])
    // Switched to by id: the kernel resumes what startup recovery listed (§离开会话 第 4 条). The
    // session a window restored on its own is not "opened": it offers 「继续」 instead.
    // Check the current attachment: StrictMode may have detached and reattached this same store
    // during the reads. A store left behind by a switch stays detached.
    if (o.resume && !this.#attachment?.aborted) await this.resume()
  }

  /**
   * Reads the `RESTORE_LIMIT` rows before the oldest stored row shown and puts them in front of the
   * thread (§上翻); a page of fewer rows is the start. Called with a read on its way it starts no second
   * one, at the start it reads nothing, after a failure it reads the same page again (「重试」). It
   * always resolves: a read that failed is the `failed` state, not an error for the caller.
   */
  async loadEarlier(): Promise<void> {
    const { earlier } = this.#snapshot
    if (earlier === 'loading' || earlier === 'start') return
    const before = this.#oldest
    if (before === null) {
      this.#set({ earlier: 'start' })
      return
    }
    this.#set({ earlier: 'loading' })
    let page: readonly MessageRowContract[] | null
    try {
      const response = await invokeRoute(this.#bridge, sessionMessages, {
        sessionId: this.sessionId,
        limit: RESTORE_LIMIT,
        beforeOrderSeq: before,
      })
      page = response.ok ? response.data : null
    } catch {
      page = null
    }
    if (page === null) {
      this.#set({ earlier: 'failed' })
      return
    }
    const first = page[0]
    if (first === undefined) {
      this.#set({ earlier: 'start' })
      return
    }
    this.#oldest = first.orderSeq
    // Each row is its own turn, so the page joins on without touching what is there: the turns of
    // this window's live Runs stay after it.
    const model = this.#snapshot.model
    this.#set({
      model: prependRows(model, page),
      earlier: page.length < RESTORE_LIMIT ? 'start' : 'idle',
    })
    // An Agent call on the page has child rows to read, as one of the tail does.
    void this.#refreshChildren()
  }

  async #refreshChildren(): Promise<void> {
    const models = [
      this.#snapshot.model.turns,
      ...(this.#snapshot.model.childSessions?.values() ?? []),
    ]
    const children = new Map<string, boolean>()
    for (const turns of models) {
      for (const turn of turns) {
        for (const part of turn.parts) {
          if (part.kind !== 'tool' || part.name !== 'Agent') continue
          const handoff = part.outcome?.handoff
          if (handoff === undefined || handoff.childSessionId === this.sessionId) continue
          children.set(
            handoff.childSessionId,
            handoff.childEndReason !== null && handoff.childEndReason !== 'paused',
          )
        }
      }
    }
    await Promise.all(
      [...children].map(([sessionId, settled]) => {
        if (this.#settledChildren.has(sessionId)) return Promise.resolve()
        const pending = this.#childReads.get(sessionId)
        if (pending !== undefined) return pending
        const reading = invokeRoute(this.#bridge, sessionMessages, { sessionId, limit: 1000 })
          .then((response) => {
            if (!response.ok) return
            const childSessions = new Map(this.#snapshot.model.childSessions)
            childSessions.set(sessionId, threadFromRows(response.data).turns)
            if (settled) this.#settledChildren.add(sessionId)
            this.#set({ model: { ...this.#snapshot.model, childSessions } })
          })
          .finally(() => this.#childReads.delete(sessionId))
        this.#childReads.set(sessionId, reading)
        return reading
      }),
    )
  }

  async refreshPending(): Promise<void> {
    const asked = (this.#asked.pending += 1)
    // A failed question stays unavailable during further reads, including confirm broadcasts.
    const recovering =
      this.#snapshot.pending?.waitKind === 'question' && this.#snapshot.pendingRead === 'failed'
    if (!recovering && this.#snapshot.pendingRead !== 'loading')
      this.#set({ pendingRead: 'loading' })
    const result = await readCurrent(this.#bridge, this.sessionId)
    if (asked !== this.#asked.pending) return
    if (!result?.ok) {
      // Keep the question mounted (and thus its drafts), but show only retry until confirmed.
      // An approval still goes away on a failure response.
      this.#set(
        result === undefined || this.#snapshot.pending?.waitKind === 'question'
          ? { pendingRead: 'failed' }
          : { pendingRead: 'failed', pending: null, pendingSince: 0 },
      )
      return
    }
    const pending = result.data
    const before = this.#snapshot.pending
    const same =
      before !== null &&
      pending !== null &&
      before.waitKind === pending.waitKind &&
      requestIdOf(before) === requestIdOf(pending) &&
      (before.waitKind !== 'question' ||
        pending.waitKind !== 'question' ||
        (before.sessionId === pending.sessionId && before.callKey === pending.callKey)) &&
      (before.waitKind !== 'approval' ||
        pending.waitKind !== 'approval' ||
        before.card.sessionId === pending.card.sessionId)
    // By `requestId`: the same card delivered twice is one card (§HostConfirm 可重复投递), and a
    // question read again is the same question — its widget keeps what was chosen so far.
    if (same || (before === null && pending === null)) {
      this.#set({ pendingRead: 'ready' })
      if (this.#snapshot.pendingCall !== null) return
    } else {
      this.#set({
        pendingRead: 'ready',
        pending,
        pendingCall: null,
        pendingSince: pending === null ? 0 : Date.now(),
      })
    }
    if (pending?.waitKind !== 'approval' || pending.card.sessionId === this.sessionId) return
    // A forwarded card belongs to the child: read its actual arguments, never the parent Agent's.
    const response = await invokeRoute(this.#bridge, sessionMessages, {
      sessionId: pending.card.sessionId,
      limit: 1000,
    })
    const current = this.#snapshot.pending
    if (
      asked !== this.#asked.pending ||
      current?.waitKind !== 'approval' ||
      current.card.requestId !== pending.card.requestId ||
      current.card.sessionId !== pending.card.sessionId ||
      current.callKey !== pending.callKey ||
      !response.ok
    )
      return
    const part = threadFromRows(response.data)
      .turns.flatMap((turn) => turn.parts)
      .find((item) => item.kind === 'tool' && item.callKey === pending.callKey)
    if (part?.kind === 'tool' && this.#snapshot.pendingCall === null) {
      // The forwarded card becomes visible now; its click guard starts at this point.
      this.#set({ pendingCall: { name: part.name, input: part.input }, pendingSince: Date.now() })
    }
  }

  async refreshFacts(): Promise<void> {
    const asked = (this.#asked.facts += 1)
    if (this.#snapshot.factsConfirmed) this.#set({ factsConfirmed: false })
    const facts = await invokeRoute(this.#bridge, sessionFacts, { sessionId: this.sessionId })
    if (asked === this.#asked.facts && facts.ok) {
      this.#set({ facts: facts.data, factsConfirmed: true })
    }
  }

  async #readDowngrade(endReason: (ChatEvent & { type: 'done' })['endReason']): Promise<void> {
    const before = this.#snapshot.facts
    const choices = this.#modeChoices
    await this.refreshFacts()
    const after = this.#snapshot.facts
    if (after === null || choices !== this.#modeChoices) return
    const downgrade = downgradeOf({ before, after, endReason })
    if (downgrade !== null) this.#set({ downgrade, autoNotice: false })
  }

  /**
   * Spec 06 §档位怎么存、怎么切: the draft's choice before the first message, a fact after; the
   * first switch to auto brings the notice until it was once dismissed (`autoModeNoticeSeen`).
   */
  async setApprovalMode(mode: ApprovalMode): Promise<boolean> {
    this.#modeChoices += 1
    const result = await invokeRoute(this.#bridge, sessionSetApprovalMode, {
      sessionId: this.sessionId,
      mode,
    })
    await this.refreshFacts()
    if (!result.ok || !result.data.ok) return false
    if (mode === 'manual') {
      this.#set({ autoNotice: false })
      return true
    }
    this.#set({ downgrade: null })
    const config = await invokeRoute(this.#bridge, configGet, {})
    if (
      config.ok &&
      !config.data.autoModeNoticeSeen &&
      this.#snapshot.facts?.approvalMode === 'auto'
    )
      this.#set({ autoNotice: true })
    return true
  }

  /** 「知道了」: the notice never shows again, in any task (`autoModeNoticeSeen`). */
  async dismissAutoNotice(): Promise<void> {
    this.#set({ autoNotice: false })
    await invokeRoute(this.#bridge, configSet, { autoModeNoticeSeen: true })
  }

  dismissDowngrade(): void {
    this.#set({ downgrade: null })
  }

  async refreshResumable(): Promise<void> {
    const asked = (this.#asked.resumable += 1)
    if (this.#snapshot.resumeRead !== 'loading') {
      this.#set({ resumeRead: 'loading', listRulesOutWait: false })
    }
    const list = await invokeRoute(this.#bridge, approvalList, {
      limit: APPROVAL_LIST_LIMIT,
    }).catch(() => null)
    if (asked !== this.#asked.resumable) return
    if (!list?.ok) {
      this.#set({ resumeRead: 'failed', listRulesOutWait: false })
      return
    }
    const own = list.data.filter((row) => row.sessionId === this.sessionId)
    this.#set({
      resumeRead: 'ready',
      resumable: own.some((row) => row.waitKind === 'resume'),
      listRulesOutWait: list.data.length < APPROVAL_LIST_LIMIT && own.length === 0,
    })
  }

  async resume(): Promise<void> {
    await invokeRoute(this.#bridge, approvalResume, { sessionId: this.sessionId })
    await this.refreshResumable()
  }

  /**
   * Shows the message at once; the `user-message` gives it its id, a queue push moves it to a bubble.
   * While a question waits the kernel takes it as the typed answer (§插话与输入框状态表「等提问」): it
   * is not drawn meanwhile, and on `answered` it goes — it is no message, and the question's summary
   * card shows it as the reply.
   */
  async #sendShown(
    text: string,
    route: () => Promise<
      | { readonly ok: false }
      | { readonly ok: true; readonly data: { readonly status?: string | undefined } }
    >,
  ): Promise<void> {
    if (this.sendBlock() !== null) return
    const id = nextLocalId()
    const question = this.#snapshot.pending?.waitKind === 'question' ? this.#snapshot.pending : null
    this.#set({
      model: withSentText(this.#snapshot.model, text, id, Date.now(), question !== null),
    })
    const beforeHold = this.#snapshot
    const beforeQueue = queueOf(this.sessionId)
    const sent = await route()
    // Refused outright (recovery gate, shutting down): nothing was sent, so nothing is shown.
    if (!sent.ok) {
      this.#set({ model: withoutTurn(this.#snapshot.model, id) })
      return
    }
    const status = sent.data.status
    if (status === 'answered') {
      const model = withoutTurn(this.#snapshot.model, id)
      const asked = new Map(this.#snapshot.asked)
      // The call's outcome may be here already, with the record; until it is, this window's own.
      if (question !== null && !hasOutcome(model, question.callKey)) {
        asked.set(question.callKey, { answers: {}, response: text })
      }
      const answeredHere = question !== null && this.#snapshot.pending === question
      this.#set({
        model,
        asked,
        ...(answeredHere ? { pending: null, pendingRead: 'loading', pendingSince: 0 } : {}),
      })
      await this.refreshPending()
      return
    }
    // Taken, but nothing was written and no event will name it (a missing key, a stop in the
    // prebuild): it stays shown as sent, and a later message's id is never given to it.
    if (status !== undefined && !EVENTS_FOLLOW.has(status)) {
      this.#set({ model: withSettled(this.#snapshot.model, id) })
    }
    // Held for a public host: the menu opens its confirmation, for this send too when an earlier
    // one was held for the same host (the queue push then carries no new hold).
    if (status === 'held') this.#heldSend(beforeHold, beforeQueue)
  }

  #heldSend(before: HoldState, beforeQueue: HoldState): void {
    // The originating store may have detached. The window's queue still saw later holds.
    const queued = queueOf(this.sessionId)
    if (holdReplaced(before, this.#snapshot) || holdReplaced(beforeQueue, queued)) return
    if (queued.held !== null) {
      markHeldForSend(this.sessionId)
      for (const store of attachedStores) {
        if (store !== this && store.sessionId === this.sessionId) store.#showHeldSend()
      }
    }
    this.#showHeldSend()
  }

  #showHeldSend(): void {
    this.#set({ heldSeq: this.#snapshot.heldSeq + 1, heldForSend: true })
  }

  /** 「发送」. */
  send(text: string): Promise<void> {
    return this.#sendShown(text, () =>
      invokeRoute(this.#bridge, chatSend, { sessionId: this.sessionId, text }),
    )
  }

  /**
   * Cmd/Ctrl+Enter: stops the Run the user sees, then this goes next (H13). Shown like any send:
   * when that Run has already ended, the kernel sends it directly.
   */
  sendNow(text: string): Promise<void> {
    return this.#sendShown(text, () =>
      invokeRoute(this.#bridge, chatSendNow, {
        sessionId: this.sessionId,
        text,
        runId: this.#snapshot.runId,
      }),
    )
  }

  async stop(): Promise<void> {
    await invokeRoute(this.#bridge, chatStop, { sessionId: this.sessionId })
    await this.refreshPending()
    await this.refreshResumable()
  }

  /** 「继续」; a round held for a public host opens the model menu's confirmation (§重试与「继续」). */
  async continueRun(): Promise<void> {
    const continued = await invokeRoute(this.#bridge, chatContinue, { sessionId: this.sessionId })
    if (continued.ok && continued.data.status === 'held' && continued.data.host !== undefined) {
      this.#set({
        held: { host: continued.data.host },
        heldSeq: this.#snapshot.heldSeq + 1,
        heldForSend: true,
      })
    }
  }

  /**
   * 「重试」: the same user message again, which the kernel reads as a resend of it when it is the
   * last message (01 spec.md:395); shown like a send, and taken back when the kernel wrote no new one.
   */
  async retry(messageId: string): Promise<void> {
    const message = this.#snapshot.model.turns.find(
      (turn) => turn.role === 'user' && turn.id === messageId,
    )
    const text = message?.parts.map((part) => (part.kind === 'text' ? part.text : '')).join('')
    if (text === undefined || text === '') return
    await this.send(text)
  }

  async respond(decision: 'allow' | 'deny'): Promise<void> {
    const pending = this.#snapshot.pending
    if (pending?.waitKind !== 'approval') return
    const answered = await invokeRoute(this.#bridge, approvalRespond, {
      kind: 'approval',
      sessionId: pending.card.sessionId,
      requestId: pending.card.requestId,
      decision,
    })
    if (answered.ok && answered.data.status === 'applied') {
      const collapsed = new Map(this.#snapshot.answered)
      // The response and the call's `tool-outcome` are two IPC messages with no order between
      // them. An outcome that came first has named the answer already — a stricter re-judgement's
      // included — and the `tool-outcome` handler had no line to drop, so one made now would stay
      // for good (§最小审批卡「答完」).
      if (!hasNamedAnswer(this.#snapshot.model, pending.anchorCallKey)) {
        // Under the row the card hung under: a sub-agent's card collapses there, not under a call
        // of the child session that this thread has no row for (§最小审批卡「位置」).
        collapsed.set(pending.anchorCallKey, {
          outcome: decision === 'allow' ? 'allowed' : 'denied',
          scope: decision === 'allow' ? pending.allowScope : null,
          target: pending.card.target,
          subtask: pending.callKey !== pending.anchorCallKey,
        })
      }
      const host = pending.card.facts['host']
      const hosts =
        typeof host === 'string' && pending.card.target.type === 'url'
          ? new Map(this.#snapshot.answeredHosts).set(pending.anchorCallKey, host)
          : this.#snapshot.answeredHosts
      this.#set({
        answered: collapsed,
        answeredHosts: hosts,
        pending: null,
        pendingRead: 'loading',
        pendingSince: 0,
      })
    }
    // `stale` shows the new card; anything else re-reads what waits.
    await this.refreshPending()
  }

  /**
   * The widget's answers (§答复与投递 `approval.respond` question): every question by its own text,
   * null where skipped. `stale` or anything else reads what waits again.
   */
  async answerQuestion(answers: Readonly<Record<string, readonly string[] | null>>): Promise<void> {
    const pending = this.#snapshot.pending
    if (
      pending?.waitKind !== 'question' ||
      pending.sessionId !== this.sessionId ||
      // A newer broadcast read may still be pending when the submission's own recheck ends.
      this.#snapshot.pendingRead !== 'ready' ||
      this.#answering === pending
    )
      return
    this.#answering = pending
    try {
      const answered = await invokeRoute(this.#bridge, approvalRespond, {
        kind: 'question',
        sessionId: pending.sessionId,
        requestId: pending.requestId,
        answers,
      }).catch(() => undefined)
      if (this.#snapshot.pending !== pending) return
      if (answered?.ok && answered.data.status === 'applied') {
        const asked = new Map(this.#snapshot.asked)
        if (!hasOutcome(this.#snapshot.model, pending.callKey)) {
          asked.set(pending.callKey, { answers })
        }
        this.#set({ asked, pending: null, pendingRead: 'loading', pendingSince: 0 })
      }
      await this.refreshPending()
    } finally {
      if (this.#answering === pending) this.#answering = null
    }
  }

  async queueAct(
    act:
      | { readonly action: 'withdraw'; readonly queuedId: string }
      | { readonly action: 'edit'; readonly queuedId: string; readonly text: string }
      | { readonly action: 'send-now'; readonly queuedId: string },
  ): Promise<void> {
    const beforeHold = this.#snapshot
    const beforeQueue = queueOf(this.sessionId)
    const acted = await invokeRoute(this.#bridge, chatQueueAct, {
      ...act,
      sessionId: this.sessionId,
      ...(act.action === 'send-now' ? { runId: this.#snapshot.runId } : {}),
    } as never)
    // Held again for a public host (the same one, so the queue push is no new hold): the menu
    // opens its confirmation on it, as for a held send.
    if (acted.ok && acted.data.sendStatus === 'held') {
      this.#heldSend(beforeHold, beforeQueue)
    }
  }
}
