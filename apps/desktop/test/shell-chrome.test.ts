import { describe, expect, it } from 'vitest'
import {
  folderLabel,
  rowSignal,
  waitingRoots,
} from '../src/renderer/src/components/shell/shell-state.js'

describe('shell-chrome', () => {
  it('验收 7 · waiting wins over running, then unread, and an idle read row has no dot', () => {
    expect(rowSignal(true, true, true)).toBe('waiting')
    expect(rowSignal(false, true, true)).toBe('running')
    expect(rowSignal(false, false, true)).toBe('unread')
    expect(rowSignal(false, false, false)).toBeNull()
  })

  it('验收 7、8 · only the current read can confirm the current root, never a stale list or resume', () => {
    const rows = [
      { sessionId: 'current', waitKind: 'approval' },
      { sessionId: 'child-root', waitKind: 'approval' },
      { sessionId: 'other', waitKind: 'question' },
      { sessionId: 'idle', waitKind: 'resume' },
    ] as const
    for (const state of ['loading', 'failed'] as const) {
      expect([...waitingRoots('current', state, 'approval', rows)]).toEqual(['child-root', 'other'])
    }
    expect([...waitingRoots('current', 'ready', undefined, rows)]).toEqual(['child-root', 'other'])
    for (const kind of ['question', 'approval'] as const) {
      expect(waitingRoots('current', 'ready', kind, []).has('current')).toBe(true)
    }
    const full = Array.from({ length: 20 }, (_, i) => ({
      sessionId: String(i),
      waitKind: 'question' as const,
    }))
    const roots = waitingRoots('current', 'ready', undefined, full)
    expect(roots.size).toBe(20)
    expect(roots.has('current')).toBe(false)
    expect(roots.has('absent')).toBe(false)
  })

  it('验收 9 · location uses the first basename, count or localized dedicated label, never the path', () => {
    expect(folderLabel(null, 'Dedicated')).toBeNull()
    expect(folderLabel({ origin: 'picked', folders: [] }, 'Dedicated')).toBeNull()
    expect(folderLabel({ origin: 'picked', folders: ['/private/notes-app/'] }, 'Dedicated')).toBe(
      'notes-app',
    )
    expect(
      folderLabel({ origin: 'picked', folders: ['C:\\a\\notes', '/b', '/c'] }, 'Dedicated'),
    ).toBe('notes +2')
    expect(folderLabel({ origin: 'dedicated', folders: ['/private/abc'] }, 'Dedicated')).toBe(
      'Dedicated',
    )
  })
})
