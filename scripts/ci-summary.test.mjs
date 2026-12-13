import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
const summary = workflow.split('\n  ci-ok:\n')[1]
const script = summary.split('run: |\n')[1].split(/\n(?=\S| {1,9}\S)/)[0]

function passes(scope, e2e, overrides = {}) {
  const result = spawnSync('bash', ['-e', '-c', script], {
    env: {
      DRAFT: 'false',
      BASE: 'dev',
      SCOPE: scope,
      E2E_RESULT: e2e,
      PLAN_RESULT: 'success',
      CI_RESULT: 'success',
      SANDBOX_MACOS_RESULT: 'success',
      SPEC_CHECK_RESULT: 'success',
      MUTANTS_RESULT: 'success',
      ...overrides,
    },
  })
  if (result.error) throw result.error
  return result.status === 0
}

test('a draft cannot publish the required check, even on the same commit as a ready PR', () => {
  expect(workflow).toMatch(/types: .*ready_for_review/)
  expect(summary).toContain(
    "name: ${{ github.event_name == 'pull_request' && github.event.pull_request.draft && 'draft-ok' || 'ci-ok' }}",
  )
  expect(summary).toContain('if: ${{ always() }}')
  expect(workflow).toContain(
    "if: ${{ github.event_name == 'pull_request' && !github.event.pull_request.draft }}",
  )
})

test('only a real draft with deferred E2E passes the draft summary', () => {
  const draft = { DRAFT: 'true' }
  expect(passes('draft', 'skipped', draft)).toBe(true)
  expect(passes('draft', 'success', draft)).toBe(false)
  expect(passes('draft', 'failure', draft)).toBe(false)
  expect(passes('full', 'success', draft)).toBe(false)
  expect(passes('docs', 'skipped', draft)).toBe(false)
  expect(passes('draft', 'skipped')).toBe(false)
})

test('all other required results must actually succeed on both draft and ready runs', () => {
  for (const key of [
    'PLAN_RESULT',
    'CI_RESULT',
    'SANDBOX_MACOS_RESULT',
    'SPEC_CHECK_RESULT',
    'MUTANTS_RESULT',
  ]) {
    for (const status of ['failure', 'cancelled', 'skipped']) {
      expect(passes('draft', 'skipped', { DRAFT: 'true', [key]: status })).toBe(false)
      expect(passes('full', 'success', { [key]: status })).toBe(false)
    }
  }
})

test('ready scopes keep their E2E and base branch requirements', () => {
  for (const scope of ['full', 'thread', 'sessions']) {
    expect(passes(scope, 'success')).toBe(true)
    expect(passes(scope, 'skipped')).toBe(false)
    expect(passes(scope, 'success', { BASE: 'main' })).toBe(scope === 'full')
  }
  expect(passes('docs', 'skipped')).toBe(true)
  expect(passes('docs', 'skipped', { BASE: 'main' })).toBe(false)
  expect(passes('', 'skipped')).toBe(false)
})
