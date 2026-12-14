/**
 * Opening and closing step groups and their rows (stream-progress 验收 7, 8, and §步骤组 on a page
 * loaded above): the state the thread keeps, as pure functions; clicks themselves are e2e's.
 */
import { describe, expect, it } from 'vitest'
import type { Step, StepGroup, StepStatus } from '../src/renderer/src/lib/step-groups.js'
import {
  CLOSED,
  drawnSteps,
  isGroupOpen,
  openRowOf,
  toggleGroup,
  toggleRow,
} from '../src/renderer/src/lib/step-open.js'
import type { ToolPart } from '../src/renderer/src/runtime/thread-model.js'

const call = (callKey: string, status: StepStatus = 'done'): Step => ({
  kind: 'tool',
  part: { kind: 'tool', callKey, name: 'Read', input: {}, outcome: null, seenAt: null } as ToolPart,
  status,
})
const thought = (key: string): Step => ({
  kind: 'thinking',
  part: { kind: 'thinking', text: 'x', startedAt: null, endedAt: null },
  key,
})
const group = (...steps: Step[]): StepGroup => ({
  key: steps[0]?.kind === 'tool' ? steps[0].part.callKey : 'g',
  firstTurnId: 'm1',
  steps,
  state: 'done',
  startedAt: null,
})

describe('stream-progress 验收 7: 组的开合', () => {
  it('opens on the first click and closes on the second', () => {
    const g = group(call('a'), call('b'))
    const opened = toggleGroup(CLOSED, g)
    expect(isGroupOpen(opened, g)).toBe(true)
    expect(isGroupOpen(toggleGroup(opened, g), g)).toBe(false)
  })

  it('stays open when a page loaded above gives the group an earlier first step', () => {
    const opened = toggleGroup(CLOSED, group(call('a'), call('b')))
    const grown = group(call('z'), call('a'), call('b'))
    expect(grown.key).toBe('z')
    expect(isGroupOpen(opened, grown)).toBe(true)
    expect(isGroupOpen(toggleGroup(opened, grown), grown)).toBe(false)
  })

  it('leaves another group as it was', () => {
    const one = group(call('a'))
    const two = group(call('b'))
    const both = toggleGroup(toggleGroup(CLOSED, one), two)
    expect(isGroupOpen(toggleGroup(both, one), two)).toBe(true)
  })
})

describe('stream-progress 验收 8: 一次只开一行', () => {
  const g = group(thought('m1:0'), call('a', 'failed'), call('b'))

  it('opens one row, and opening another closes it', () => {
    const one = toggleRow(toggleGroup(CLOSED, g), g, 'a')
    expect(openRowOf(one, g)).toBe('a')
    expect(openRowOf(toggleRow(one, g, 'm1:0'), g)).toBe('m1:0')
    expect(openRowOf(toggleRow(one, g, 'a'), g)).toBeNull()
  })

  it('keeps one row open when they are opened from the top down', () => {
    const down = toggleRow(toggleRow(toggleGroup(CLOSED, g), g, 'm1:0'), g, 'a')
    expect([...down.rows]).toEqual(['a'])
    expect([...toggleRow(down, g, 'b').rows]).toEqual(['b'])
  })

  it('shows every row closed, the failed one too, each time the group opens', () => {
    const opened = toggleGroup(CLOSED, g)
    expect(openRowOf(opened, g)).toBeNull()
    const reopened = toggleGroup(toggleGroup(toggleRow(opened, g, 'a'), g), g)
    expect(isGroupOpen(reopened, g)).toBe(true)
    expect(openRowOf(reopened, g)).toBeNull()
  })

  it('keeps a row open in one group while a row opens in another', () => {
    const other = group(call('c'), call('d'))
    const state = toggleRow(toggleRow(CLOSED, g, 'a'), other, 'd')
    expect(openRowOf(state, g)).toBe('a')
    expect(openRowOf(state, other)).toBe('d')
  })
})

describe('stream-progress §排队的步骤: 排队的不成行', () => {
  it('draws no row for a queued call', () => {
    const g = group(call('a', 'waiting'), call('b', 'queued'), call('c', 'queued'))
    expect(drawnSteps(g).map((step) => (step.kind === 'tool' ? step.part.callKey : ''))).toEqual([
      'a',
    ])
  })
})
