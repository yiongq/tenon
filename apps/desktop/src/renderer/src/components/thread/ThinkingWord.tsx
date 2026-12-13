import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { JSX, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { THINKING_WORD_KEYS, ThinkingWords } from '@/lib/thinking-words'

/** The window's rotating word (lib/thinking-words.ts); one per thread, so outside one a stray one. */
export const ThinkingWordsContext = createContext<ThinkingWords>(new ThinkingWords())

export function ThinkingWordsProvider(props: { readonly children: ReactNode }): JSX.Element {
  const [words] = useState(() => new ThinkingWords())
  return <ThinkingWordsContext value={words}>{props.children}</ThinkingWordsContext>
}

/** The current word, counted as shown for as long as the caller is mounted. */
export function useThinkingWord(): string {
  const { t } = useTranslation()
  const words = useContext(ThinkingWordsContext)
  useEffect(() => words.show(), [words])
  const word = useSyncExternalStore(words.subscribe, words.word, words.word)
  return t(THINKING_WORD_KEYS[word] ?? THINKING_WORD_KEYS[0])
}
