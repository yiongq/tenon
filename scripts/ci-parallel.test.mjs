import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { collectReport, executionPlan } from './collect-e2e.mjs'

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')

test('only a full run gets the extra Linux shards and an isolated macOS desktop', () => {
  expect(executionPlan('full')).toEqual({ shards: [1, 2, 3, 4, 5], mac: ['unit', 'desktop'] })
  for (const scope of ['thread', 'sessions']) {
    expect(executionPlan(scope)).toEqual({ shards: [1, 2, 3], mac: ['unit'] })
  }
  for (const scope of ['draft', 'docs']) {
    expect(executionPlan(scope)).toEqual({ shards: [], mac: ['unit'] })
  }
  expect(() => executionPlan('unknown')).toThrow()
})

test('a full report needs five separate shards, including the last test', () => {
  const { shards } = executionPlan('full')
  const suites = shards.map((i) => ({
    specs: [
      {
        id: 'case-' + i,
        tests: [{ projectId: '', results: [{ status: 'passed' }], status: 'expected' }],
      },
    ],
  }))
  const inventory = { config: { shard: null }, suites, errors: [] }
  const parts = suites.map((suite, index) => ({
    config: { shard: { current: index + 1, total: shards.length } },
    suites: [suite],
    errors: [],
  }))
  expect(collectReport(inventory, parts).suites).toEqual(suites)
  const cwd = mkdtempSync(join(tmpdir(), 'ci-shards-'))
  const script = fileURLToPath(new URL('./collect-e2e.mjs', import.meta.url))
  const root = join(cwd, 'apps/desktop/reports')
  try {
    writeFileSync(join(cwd, 'event.json'), '{}')
    const output = execFileSync(process.execPath, [script, '--plan'], {
      cwd,
      encoding: 'utf8',
      env: { GITHUB_EVENT_NAME: 'push', GITHUB_EVENT_PATH: 'event.json' },
    })
    expect(output).toContain('shards=[1,2,3,4,5]')
    expect(output).toContain('mac=["unit","desktop"]')
    const run = () =>
      execFileSync(process.execPath, [script], {
        cwd,
        env: { E2E_SCOPE: 'full' },
        stdio: 'pipe',
      })
    for (const [i, part] of parts.entries()) {
      const dir = join(root, 'e2e-report-' + (i + 1))
      mkdirSync(dir, { recursive: true })
      if (i === 0) writeFileSync(join(dir, 'inventory.json'), JSON.stringify(inventory))
      if (i === 4) expect(run).toThrow(/e2e-report-5/)
      writeFileSync(join(dir, 'e2e.json'), JSON.stringify(part))
    }
    run()
    expect(JSON.parse(readFileSync(join(root, 'e2e.json'), 'utf8')).suites).toEqual(suites)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
  expect(() => collectReport(inventory, parts.slice(0, -1))).toThrow()
  expect(() => collectReport(inventory, [...parts.slice(0, -1), parts[0]])).toThrow()
})

test('independent dev commits do not share the PR cancellation group', () => {
  const concurrency = workflow.split('concurrency:\n')[1].split('\n\n')[0]
  expect(concurrency).toContain(
    "github.event_name == 'push' && github.ref == 'refs/heads/dev' && github.sha || github.ref",
  )
  expect(concurrency).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}")
})

test('the workflow partitions both cached reports and jobs and still requires macOS', () => {
  const linux = workflow.split('\n  e2e:\n')[1].split('\n  sandbox-macos:\n')[0]
  const mac = workflow.split('\n  sandbox-macos:\n')[1].split('\n  spec-check:\n')[0]
  expect(linux).toContain('fromJSON(needs.e2e-plan.outputs.shards)')
  expect(linux).toContain('--shard=${{ matrix.shard }}/${{ strategy.job-total }}')
  expect(linux.split('e2e-pass-${{ matrix.shard }}-of-${{ strategy.job-total }}-')).toHaveLength(3)
  expect(mac).toContain('fromJSON(needs.e2e-plan.outputs.mac)')
  expect(mac.split('sandbox-macos-pass-${{ matrix.suite }}-')).toHaveLength(3)
  for (const [suite, command] of [
    ['unit', 'pnpm vitest run'],
    ['desktop', 'exec playwright test'],
  ]) {
    const step = mac.split('\n      - ').find((s) => s.includes(command))
    expect(step).toContain("matrix.suite == '" + suite + "'")
  }
  expect(workflow.split('\n  ci-ok:\n')[1]).toContain('needs.sandbox-macos.result')
})
