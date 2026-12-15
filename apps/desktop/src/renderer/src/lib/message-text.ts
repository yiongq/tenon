import type { SessionSnapshot, SessionStore } from '../runtime/session-store'
import type { Part, Turn } from '../runtime/thread-model'
import { cardOf } from './end-card'

/** What a thread message is, as far as copying it is concerned. */
interface PartLike {
  readonly type: string
  readonly text?: string
}
export interface MessageLike {
  readonly role: string
  readonly content: readonly PartLike[]
}

/**
 * The words of one message: its text parts in order, a blank line between two. Thinking, tool calls
 * and every other part are not words the user would paste anywhere.
 */
export function textOfMessage(message: MessageLike): string {
  return message.content
    .flatMap((part) =>
      part.type === 'text' && part.text !== undefined && part.text.trim() !== '' ? [part.text] : [],
    )
    .join('\n\n')
}

/**
 * Whether the assistant message at `index` is the last of its round. One round can hold several
 * assistant messages (a Run's reply, the tool results, the reply after them), and the action bar
 * closes the round once (components.md `AssistantMessage`: 「动作条仍只出现一次」).
 */
export function endsRound(messages: readonly { readonly role: string }[], index: number): boolean {
  return messages[index]?.role === 'assistant' && messages[index + 1]?.role !== 'assistant'
}

// Source-only callers also respect the extraction bounds. Actions use plainReply instead.
export function replyTextAt(messages: readonly MessageLike[], index: number): string {
  if (!endsRound(messages, index)) return ''
  const parts = preflight(messages, index, performance.now() + 500)
  return Array.isArray(parts) ? parts.filter((part) => /\S/u.test(part)).join('\n\n') : ''
}

export function showsAssistantBar(input: {
  readonly running: boolean
  readonly hasText: boolean
  readonly boundaryKnown: boolean
  readonly endCode: string | undefined
  readonly pendingRound: boolean
  readonly hasEndCard: boolean
}): boolean {
  return (
    !input.running &&
    input.hasText &&
    input.boundaryKnown &&
    input.endCode !== 'paused' &&
    !input.pendingRound &&
    !input.hasEndCard
  )
}

// Turns and parts are immutable. Index once per new array, not once per mounted message.
// Keep just presence flags for the prose, never a copy of it or a join on a streaming update.
const words = new WeakMap<Part, boolean>()
function hasWords(part: Part): boolean {
  if (part.kind !== 'text') return false
  const known = words.get(part)
  if (known !== undefined) return known
  const present = /\S/u.test(part.text)
  words.set(part, present)
  return present
}

export interface ReplyRound {
  readonly last: Turn
  readonly start: number
  readonly index: number
  readonly newest: boolean
  readonly hasText: boolean
}

const rounds = new WeakMap<readonly Turn[], Map<string, ReplyRound>>()
function indexRounds(turns: readonly Turn[]): Map<string, ReplyRound> {
  const known = rounds.get(turns)
  if (known) return known
  const result = new Map<string, ReplyRound>()
  // An optimistic echo, including one settled as not-sent, cannot end a waiting round.
  const lastUser = turns.findLastIndex((turn) => turn.persistedUser === true)
  let start = -1
  let hasText = false
  for (const [index, turn] of turns.entries()) {
    if (turn.role === 'user') {
      start = turn.persistedUser ? index : -1
      hasText = false
    } else {
      hasText ||= turn.parts.some(hasWords)
      if (endsRound(turns, index)) {
        const newest = index > lastUser
        result.set(turn.id, { last: turn, start, index, newest, hasText })
      }
    }
  }
  rounds.set(turns, result)
  return result
}

type ReplySnapshot = Pick<
  SessionSnapshot,
  | 'model'
  | 'running'
  | 'pendingRead'
  | 'resumeRead'
  | 'pending'
  | 'resumable'
  | 'listRulesOutWait'
  | 'uncertainFrom'
>

export function availableReply(snapshot: ReplySnapshot, id: string): ReplyRound | null {
  const round = indexRounds(snapshot.model.turns).get(id)
  if (!round) return null
  const { last, index, newest, start, hasText } = round
  const end = last.end
  const hasEndCard =
    end !== undefined &&
    (end.endReason === null
      ? end.errorCode !== null
      : cardOf(end.endReason, end.retryOf !== null) !== null)
  const pendingRound =
    newest &&
    (snapshot.pendingRead !== 'ready' ||
      snapshot.resumeRead !== 'ready' ||
      snapshot.pending !== null ||
      snapshot.resumable ||
      !snapshot.listRulesOutWait)
  return showsAssistantBar({
    running: last.status === 'running' || (newest && snapshot.running),
    boundaryKnown:
      start >= 0 && (snapshot.uncertainFrom === null || index < snapshot.uncertainFrom),
    hasText,
    pendingRound,
    hasEndCard,
    endCode: end?.endReason?.code,
  })
    ? round
    : null
}

export type ReplyText =
  | { ok: true; text: string }
  | { ok: false; reason: 'boundary' | 'limit' | 'timeout' }

const LIMIT = 262144
const TIMEOUT = { ok: false, reason: 'timeout' } as const
const TOO_LONG = { ok: false, reason: 'limit' } as const
const UNAVAILABLE = { ok: false, reason: 'boundary' } as const

// Read original parts, including those assistant-ui filters out. Only the checked strings
// cross the worker boundary, never calls, reasoning, or the rest of the conversation.
function preflight(messages: readonly (MessageLike | Turn)[], index: number, deadline: number) {
  const segments: string[] = []
  let count = 0
  let length = 0
  for (let i = index; i >= 0; i--) {
    if (performance.now() >= deadline) return TIMEOUT
    const message = messages[i]
    if (message?.role !== 'assistant') {
      return message?.role === 'user' ? segments.toReversed() : UNAVAILABLE
    }
    if (index - i >= 128) return TOO_LONG
    const parts = 'parts' in message ? message.parts : message.content
    count += 'parts' in message ? (message.originalPartCount ?? parts.length) : parts.length
    if (count > 1024) return TOO_LONG
    for (let j = parts.length - 1; j >= 0; j--) {
      if (performance.now() >= deadline) return TIMEOUT
      const part = parts[j]!
      const text =
        'kind' in part
          ? part.kind === 'text'
            ? part.text
            : undefined
          : part.type === 'text'
            ? part.text
            : undefined
      if (!text) continue
      length += text.length + (segments.length ? 2 : 0)
      if (length > LIMIT) return TOO_LONG
      segments.push(text)
    }
  }
  return UNAVAILABLE
}

export async function plainReply(
  messages: readonly (MessageLike | Turn)[],
  index: number,
  boundaryKnown: boolean,
  deadline = performance.now() + 500,
  signal?: AbortSignal,
): Promise<ReplyText> {
  if (!boundaryKnown || !endsRound(messages, index) || signal?.aborted) return UNAVAILABLE
  const parts = preflight(messages, index, deadline)
  if (!Array.isArray(parts)) return parts
  if (performance.now() >= deadline) return TIMEOUT
  if (!parts.length) return UNAVAILABLE
  const worker = new Worker(new URL('./reply-speech.ts', import.meta.url), { type: 'module' })
  const task = Promise.withResolvers<ReplyText>()
  const abort = () => task.resolve(UNAVAILABLE)
  const timer = setTimeout(() => task.resolve(TIMEOUT), Math.ceil(deadline - performance.now()))
  try {
    signal?.addEventListener('abort', abort)
    const reject = () => task.reject(new Error('Reply conversion failed'))
    worker.addEventListener('error', reject)
    worker.addEventListener('messageerror', reject)
    worker.addEventListener('message', ({ data }: MessageEvent<ReplyText>) => task.resolve(data))
    if (performance.now() >= deadline) return TIMEOUT
    worker.postMessage({ parts, limit: LIMIT }, [])
    const result = await task.promise
    if (performance.now() >= deadline) return TIMEOUT
    if (result.ok && result.text.length > LIMIT) return TOO_LONG
    return result
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
    worker.terminate()
  }
}

// Use only a voice explicitly reported as local. No default-voice fallback.
function localUtterance(text: string, locale: string): SpeechSynthesisUtterance | null {
  const language = locale.toLowerCase().split('-')[0]
  const voice = window.speechSynthesis
    ?.getVoices()
    .find(
      (candidate) =>
        candidate.localService === true && candidate.lang.toLowerCase().split('-')[0] === language,
    )
  if (!voice || !window.SpeechSynthesisUtterance) return null
  const utterance = new window.SpeechSynthesisUtterance(text)
  utterance.voice = voice
  utterance.lang = voice.lang
  return utterance
}

export type ReplyIssue =
  | 'copyFailed'
  | 'speechFailed'
  | 'copyTooLong'
  | 'speechTooLong'
  | 'noLocalVoice'
  | 'extractTimeout'

interface Action {
  readonly turn: Turn
  readonly cancel: () => void
}

// The window has one speech queue. A pending conversion counts too: a second click
// cancels it before it can start speaking. Clipboard writes have their own ordering.
let reading: Action | undefined
let copying: Action | undefined

export function cancelReply(turn: Turn): void {
  if (reading?.turn === turn) reading.cancel()
  if (copying?.turn === turn) copying.cancel()
}

interface ActionEvents {
  readonly playing: (value: boolean) => void
  readonly copied: () => void
  readonly failed: (issue: ReplyIssue) => void
}

export async function actOnReply(
  store: SessionStore,
  turn: Turn,
  action: 'copy' | 'read',
  locale: string,
  events: ActionEvents,
): Promise<void> {
  const deadline = performance.now() + 500
  const speak = action === 'read'
  const previous = speak ? reading : copying
  previous?.cancel()
  if (speak && previous?.turn === turn) return
  const snapshot = store.getSnapshot()
  const round = availableReply(snapshot, turn.id)
  if (round?.last !== turn) return

  const controller = new AbortController()
  const { signal } = controller
  let player: SpeechSynthesis | undefined
  const finish = () => {
    if (signal.aborted) return
    controller.abort()
    unsubscribe()
    if (speak) {
      reading = undefined
      events.playing(false)
    } else copying = undefined
  }
  const cancel = () => {
    if (signal.aborted) return
    finish()
    player?.cancel()
  }
  const valid = () => {
    if (signal.aborted) return false
    const current = store.getSnapshot()
    const latest = availableReply(current, turn.id)
    if (latest?.last !== turn || latest.index - latest.start !== round.index - round.start)
      return false
    if (current.model.turns === snapshot.model.turns) return true
    // Paging may shift every index. Compare the actual immutable messages, including
    // the initiating user, rather than matching strings or assuming the old offsets.
    if (round.index - round.start > 128) return false
    for (let offset = 0; offset <= round.index - round.start; offset++) {
      if (current.model.turns[latest.start + offset] !== snapshot.model.turns[round.start + offset])
        return false
    }
    return true
  }
  const unsubscribe = store.subscribe(() => {
    if (!valid()) cancel()
  })
  if (speak) reading = { turn, cancel }
  else copying = { turn, cancel }
  const fail = (issue: ReplyIssue) => {
    if (valid()) events.failed(issue)
    finish()
  }
  try {
    const result = await plainReply(snapshot.model.turns, round.index, true, deadline, signal)
    if (!valid()) return finish()
    if (performance.now() >= deadline || (!result.ok && result.reason === 'timeout')) {
      return fail('extractTimeout')
    }
    if (!result.ok) {
      if (result.reason === 'boundary') return finish()
      return fail(speak ? 'speechTooLong' : 'copyTooLong')
    }
    if (!result.text) return fail(speak ? 'speechFailed' : 'copyFailed')
    if (!speak) {
      await navigator.clipboard.writeText(result.text)
      if (valid()) events.copied()
      return finish()
    }
    if (result.text.length > 4000) return fail('speechTooLong')
    const utterance = localUtterance(result.text, locale)
    if (!utterance) return fail('noLocalVoice')
    utterance.addEventListener('end', finish)
    utterance.addEventListener('error', () => fail('speechFailed'))
    if (!valid()) return finish()
    player = window.speechSynthesis
    events.playing(true)
    player.speak(utterance)
  } catch {
    fail(speak ? 'speechFailed' : 'copyFailed')
  }
}
