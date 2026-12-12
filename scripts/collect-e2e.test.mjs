import { expect, test } from 'vitest'
import { collectReport } from './collect-e2e.mjs'

function report(current, id) {
  const tests = [{ projectId: '', status: 'expected', results: [{ status: 'passed' }] }]
  return {
    config: { shard: { current, total: 3 } },
    errors: [],
    suites: [{ suites: [{ specs: [{ id, tests }] }] }],
  }
}
const all = {
  config: { shard: null },
  errors: [],
  suites: [{ specs: ['a', 'b', 'c'].map((id) => ({ id, tests: [{ projectId: '' }] })) }],
}
const parts = [report(1, 'a'), report(2, 'b'), report(3, 'c')]

test('combines the real suites from each shard for spec-check', () => {
  expect(collectReport(all, parts)).toEqual({
    config: all.config,
    suites: parts.flatMap((part) => part.suites),
  })
})

test('rejects absent, duplicated, incomplete or unexecuted shards', () => {
  expect(() => collectReport(all, parts.slice(0, 2))).toThrow()
  const unfinished = report(3, 'c')
  unfinished.suites[0].suites[0].specs[0].tests[0].results = []
  for (const bad of [report(2, 'c'), report(3, 'b'), report(3, 'd'), unfinished]) {
    expect(() => collectReport(all, [parts[0], parts[1], bad])).toThrow()
  }
  expect(() => collectReport(all, [parts[0], parts[1], { ...parts[2], suites: [] }])).toThrow()
  expect(() => collectReport(all, [parts[0], parts[1], { ...parts[2], errors: [{}] }])).toThrow()
})
