import { createI18n } from '../src/i18n/create-instance.js'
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

  it.each(['en', 'zh-CN'] as const)(
    '验收 3、9 · %s shortcuts and folder summaries use the active locale',
    async (locale) => {
      const i18n = await createI18n(locale, (error) => {
        throw new Error(error)
      })
      const t = i18n.t.bind(i18n)
      expect(t('sidebar.newChatShortcut', { platform: 'darwin' })).toBe('⌘N')
      for (const platform of ['win32', 'linux'])
        expect(t('sidebar.newChatShortcut', { platform })).toBe('Ctrl+N')
      expect(folderLabel(null, t)).toBeNull()
      expect(folderLabel({ origin: 'picked', folders: [] }, t)).toBeNull()
      expect(folderLabel({ origin: 'picked', folders: ['/private/notes-app/'] }, t)).toBe(
        'notes-app',
      )
      expect(folderLabel({ origin: 'picked', folders: ['C:\\a\\notes', '/b', '/c'] }, t)).toBe(
        'notes +2',
      )
      const extra = Array<string>(1000).fill('/b')
      expect(folderLabel({ origin: 'picked', folders: ['/a/notes', ...extra] }, t)).toBe(
        'notes +1,000',
      )
      expect(folderLabel({ origin: 'dedicated', folders: ['/private/abc'] }, t)).toBe(
        t('folder.dedicated'),
      )
    },
  )
})
