import { expect, test } from 'vitest'
import {
  collectReport,
  scopeFor,
  selectedFiles,
  expectedReport,
  fileFilter,
} from './collect-e2e.mjs'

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

const repo = { id: 123 }
const pr = {
  draft: false,
  base: { ref: 'dev', repo, sha: 'a'.repeat(40) },
  head: { ref: 'topic', repo },
}
const thread = 'apps/desktop/src/renderer/src/components/thread/StatusLine.tsx'
const session = 'apps/desktop/src/renderer/src/lib/session-title.ts'
const diff =
  (...files) =>
  () =>
    files.map((file) => 'M\0' + file + '\0').join('')

test('limits selection to named parts of one UI area on a dev PR', () => {
  const check = (...files) => scopeFor('pull_request', pr, diff(...files))
  expect(check('README.md', 'docs/ux/text.md')).toBe('docs')
  expect(check(thread, 'apps/desktop/test/renderer-greeting.test.ts', 'README.md')).toBe('thread')
  expect(check(session)).toBe('sessions')
  for (const extra of [
    session,
    'apps/desktop/src/renderer/src/components/thread/ApprovalCard.tsx',
    'packages/kernel/src/tape/names.ts',
    'apps/desktop/src/main/index.ts',
    'apps/desktop/e2e/smoke.spec.ts',
    'docs/features/stream-progress/plan.md',
    'docs/features/a/spec.md',
    'AGENTS.md',
    '.github/workflows/ci.yml',
    'scripts/collect-e2e.mjs',
    'pnpm-lock.yaml',
    'unmapped.ts',
    'weird\nREADME.md.txt',
  ]) {
    expect(check(thread, extra)).toBe('full')
  }
  expect(check('docs/features/a/spec.md')).toBe('full')
})

test('drafts defer desktop runs, releases, scheduled runs and ambiguous changes get all tests', () => {
  expect(scopeFor('pull_request', { ...pr, draft: true }, diff(thread))).toBe('draft')
  for (const event of ['push', 'schedule', 'workflow_dispatch'])
    expect(scopeFor(event, pr, diff(thread))).toBe('full')
  for (const other of [
    { head: { ...pr.head, repo: { id: 456 } } },
    { base: { ...pr.base, ref: 'main' } },
    { head: { ...pr.head, ref: 'release/v2' } },
    { base: {} },
    { draft: undefined },
    { title: 'check broadly [full e2e]' },
  ]) {
    expect(scopeFor('pull_request', { ...pr, ...other }, diff(thread))).toBe('full')
  }
  for (const raw of [
    '',
    'M\0',
    'M\0README.md',
    'A\0' + thread + '\0',
    'D\0' + session + '\0',
    'R100\0a\0README.md\0',
  ]) {
    expect(scopeFor('pull_request', pr, () => raw)).toBe('full')
  }
  expect(
    scopeFor('pull_request', pr, () => {
      throw Error('no base')
    }),
  ).toBe('full')
})

test('selected tests match exact paths and must appear in the unfiltered inventory', () => {
  expect(fileFilter('full')).toBe('')
  expect(expectedReport(all, 'full')).toBe(all)
  expect(() => expectedReport(all, 'docs')).toThrow()
  for (const scope of ['thread', 'sessions']) {
    const files = selectedFiles(scope)
    const filter = new RegExp(fileFilter(scope))
    for (const file of [
      'smoke.spec.ts',
      'chat.spec.ts',
      'approval.spec.ts',
      'layout.spec.ts',
      scope === 'thread' ? 'empty-thread.spec.ts' : 'session-basics-page.spec.ts',
    ]) {
      expect(files).toContain(file)
      expect(filter.test('/root/e2e/' + file)).toBe(true)
      expect(filter.test('/root/e2e/live-' + file)).toBe(false)
      expect(filter.test('/root/e2e/' + file + '.bak')).toBe(false)
    }
    const suites = files.map((file) => ({ ...all.suites[0], file }))
    expect(
      expectedReport({ ...all, suites: [...suites, { file: 'unrelated.spec.ts' }] }, scope).suites,
    ).toEqual(suites)
    expect(() => expectedReport({ ...all, suites: suites.slice(1) }, scope)).toThrow(/Missing/)
    expect(() =>
      expectedReport({ ...all, suites: [{ file: files[0] }, ...suites.slice(1)] }, scope),
    ).toThrow(/Missing/)
  }
})

test('cross-area dependencies run in full and focused groups keep direct UI regressions', () => {
  for (const file of [
    'lib/first-sentence.ts',
    'lib/relative-time.ts',
    'components/thread/EmptyThread.tsx',
  ]) {
    expect(scopeFor('pull_request', pr, diff('apps/desktop/src/renderer/src/' + file))).toBe('full')
  }
  expect(selectedFiles('thread')).toEqual(
    expect.arrayContaining([
      'text-fit-02-rest.spec.ts',
      'text-fit-03.spec.ts',
      'connectors.spec.ts',
      'message-craft.spec.ts',
    ]),
  )
  expect(selectedFiles('sessions')).toEqual(
    expect.arrayContaining([
      'ux-foundation.spec.ts',
      'shell-i18n.spec.ts',
      'session-basics-errors.spec.ts',
      'tools.spec.ts',
      'ux-craft.spec.ts',
      'composer-frame.spec.ts',
    ]),
  )
})
