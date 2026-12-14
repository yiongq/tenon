import type { Turn } from '../runtime/thread-model'

/**
 * Whether the wait line shows (stream-progress §状态行「等待行」): a Run is going and this round has
 * drawn nothing yet. Everything else says its own progress — a group in progress or waiting on you
 * (the component checks the groups), a thinking block (a group too), text being written — so there
 * is no line for it. Nothing here is a new kernel event: it reads `run.state` (running) and the thread.
 *
 * - not running → no line. That includes a Run that was stopped and is still closing: 02 §模型菜单与
 *   输入框「停止与发送」 puts what a stop did on the failure card and adds no copy of its own;
 * - the user's message is last, or the latest reply is an earlier Run's (a resume, 「继续」, has not
 *   drawn its own yet), or the reply has nothing in it yet → the line.
 */
export interface WaitingLineInput {
  /** `run.state.running`: a live lease that is not aborted. */
  readonly running: boolean
  readonly turns: readonly Turn[]
}

export function waitingLineOf(input: WaitingLineInput): boolean {
  if (!input.running) return false
  const last = input.turns.at(-1)
  if (last?.role !== 'assistant' || last.status !== 'running') return true
  return last.parts.length === 0
}

/** The line writes how long the wait has been from this many seconds on. */
export const SECONDS_FROM_S = 8

/** Whole seconds from `since` to `now`, never negative; 0 while the window has not heard of the Run. */
export function elapsedSeconds(since: number | null, now: number): number {
  return since === null ? 0 : Math.max(0, Math.floor((now - since) / 1000))
}

/** The seconds the line shows after `elapsed` seconds of waiting, or null for none yet. */
export function shownSeconds(elapsed: number): number | null {
  return elapsed >= SECONDS_FROM_S ? elapsed : null
}
