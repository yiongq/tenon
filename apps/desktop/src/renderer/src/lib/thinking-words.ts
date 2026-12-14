/**
 * The rotating word (stream-progress §状态行「轮换词」): the window has one current word, which the wait
 * line and a group in progress both write, so whatever shows at one moment says the same word. While
 * some place shows it, it changes every 8 s, counted from when it began to show (a second place
 * beginning does not start the count again); while nothing shows it, it holds still, the next word
 * already picked. A word is an index into the locale's list (`thinkingWord.<n>`).
 */
/** The locale's words, in the order a picked index names them. */
export const THINKING_WORD_KEYS = [
  'thinkingWord.0',
  'thinkingWord.1',
  'thinkingWord.2',
  'thinkingWord.3',
  'thinkingWord.4',
  'thinkingWord.5',
  'thinkingWord.6',
  'thinkingWord.7',
  'thinkingWord.8',
  'thinkingWord.9',
  'thinkingWord.10',
  'thinkingWord.11',
  'thinkingWord.12',
  'thinkingWord.13',
  'thinkingWord.14',
  'thinkingWord.15',
] as const
export const THINKING_WORD_COUNT = THINKING_WORD_KEYS.length
export const WORD_EVERY_MS = 8000

/** A word: `floor(random() × 16)`, `random` in [0, 1), drawn again while it is `prev`. */
export function pickWord(prev: number | null, random: () => number): number {
  for (;;) {
    const word = Math.floor(random() * THINKING_WORD_COUNT)
    if (word !== prev) return word
  }
}

export class ThinkingWords {
  readonly #random: () => number
  readonly #listeners = new Set<() => void>()
  #word: number
  #shown = 0
  /** The next change while shown. */
  #turn: ReturnType<typeof setTimeout> | null = null
  /** Nothing shows it any more: it stops after this commit, unless a place takes over in it. */
  #stop: ReturnType<typeof setTimeout> | null = null

  constructor(random: () => number = Math.random) {
    this.#random = random
    this.#word = pickWord(null, random)
  }

  readonly word = (): number => this.#word

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }

  /**
   * A place that shows the word and hears it change, for `useSyncExternalStore`: subscribed, it counts
   * as shown; the function returned undoes both. React calls it on mount and the undo on unmount, so
   * a place cannot stay counted after it has gone.
   */
  readonly watch = (listener: () => void): (() => void) => {
    const leave = this.subscribe(listener)
    const release = this.show()
    return () => {
      leave()
      release()
    }
  }

  /**
   * One more place shows the word; the function returned says it no longer does. A place that goes as
   * another comes, in one commit (the wait line giving way to a group), leaves the word and its count
   * as they were: the stop waits a tick and the newcomer calls it off.
   */
  readonly show = (): (() => void) => {
    this.#shown += 1
    if (this.#stop !== null) {
      clearTimeout(this.#stop)
      this.#stop = null
    } else if (this.#shown === 1) {
      this.#schedule()
    }
    let gone = false
    return () => {
      if (gone) return
      gone = true
      this.#shown -= 1
      if (this.#shown === 0) this.#stop = setTimeout(this.#halt, 0)
    }
  }

  #schedule(): void {
    this.#turn = setTimeout(() => {
      this.#next()
      this.#schedule()
    }, WORD_EVERY_MS)
  }

  /** Nothing shows it: the count stops, and the word it shows next is picked now. */
  readonly #halt = (): void => {
    this.#stop = null
    if (this.#turn !== null) clearTimeout(this.#turn)
    this.#turn = null
    this.#next()
  }

  #next(): void {
    this.#word = pickWord(this.#word, this.#random)
    for (const listener of this.#listeners) listener()
  }
}
