import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { JSX, ReactNode } from 'react'

/** Where a receipt's 「允许这一次」 got to (04 §回执上有什么, 06 §从回执允许一次). */
export type ReleaseState = 'busy' | 'released' | 'stale' | 'not-found' | 'refused' | 'failed'

interface Shared {
  readonly states: ReadonlyMap<string, ReleaseState>
  readonly set: (key: string, state: ReleaseState) => void
}

/** Exported for tests, which set what the releases came to. */
export const ReceiptStatesContext = createContext<Shared | null>(null)

/**
 * Keeps what the receipts' releases came to above the messages (stream-progress §步骤组): a group,
 * and its receipts with it, is drawn by its first step's slot and moves to another message when an
 * earlier page loads, which must not take a release back to its button.
 */
export function ReceiptStatesProvider(props: { readonly children: ReactNode }): JSX.Element {
  const [states, setStates] = useState<ReadonlyMap<string, ReleaseState>>(new Map())
  const set = useCallback((key: string, state: ReleaseState) => {
    setStates((was) => new Map(was).set(key, state))
  }, [])
  const value = useMemo(() => ({ states, set }), [states, set])
  return <ReceiptStatesContext value={value}>{props.children}</ReceiptStatesContext>
}

type GetState = (key: string) => ReleaseState | undefined
type SetState = (key: string, state: ReleaseState) => void

/**
 * The release states of one receipt (`scope`: its call and kind), by what is released. Outside a
 * provider they are the component's own.
 */
export function useReleaseStates(scope: string): readonly [GetState, SetState] {
  const shared = useContext(ReceiptStatesContext)
  const [own, setOwn] = useState(new Map<string, ReleaseState>())
  if (shared === null) {
    return [(key) => own.get(key), (key, state) => setOwn((was) => new Map(was).set(key, state))]
  }
  return [
    (key) => shared.states.get(`${scope}\n${key}`),
    (key, state) => shared.set(`${scope}\n${key}`, state),
  ]
}

/** The one release state of a receipt with a single release (the inspector's). */
export function useReleaseState(
  scope: string,
): readonly [ReleaseState | undefined, (state: ReleaseState) => void] {
  const shared = useContext(ReceiptStatesContext)
  const [own, setOwn] = useState<ReleaseState | undefined>(undefined)
  if (shared === null) return [own, setOwn]
  return [shared.states.get(scope), (state) => shared.set(scope, state)]
}
