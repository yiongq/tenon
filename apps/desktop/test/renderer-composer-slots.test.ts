import { expect, it } from 'vitest'
import { composerSlot } from '../src/renderer/src/lib/composer-slots.js'
import { serverView } from './support/mcp-view.js'
it('question-cards 验收 1、2 · 正在连接 appears only during first connect, at the lowest slot priority', () => {
  const s = serverView()
  s.status = { ...s.status, phase: 'connecting', firstConnect: true }
  expect(composerSlot(null, [s])).toEqual({ kind: 'connecting', name: 'Notes' })
  expect(composerSlot('question', [s])).toBeNull()
  expect(composerSlot(null, [{ ...s, enabled: false }])).toBeNull()
  expect(composerSlot(null, [{ ...s, status: { ...s.status, firstConnect: false } }])).toBeNull()
  expect(composerSlot(null, [{ ...s, status: { ...s.status, phase: 'connected' } }])).toBeNull()
})
