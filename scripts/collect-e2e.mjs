// Combine only the Playwright suite trees consumed by spec-check. Keep the individual
// reports intact, including their traces, platform skips and per-shard timing.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

function* cases(suite) {
  for (const spec of suite.specs ?? []) {
    if (!spec.id || !spec.tests.length) throw new Error('Missing Playwright test identity')
    for (const test of spec.tests) yield [JSON.stringify([spec.id, test.projectId]), test]
  }
  for (const child of suite.suites ?? []) yield* cases(child)
}

export function collectReport(inventory, parts) {
  const pending = new Set()
  for (const [id] of cases(inventory)) {
    if (pending.has(id)) throw new Error('Duplicate test in Playwright inventory')
    pending.add(id)
  }
  if (!pending.size || inventory.config?.shard !== null || inventory.errors.length)
    throw new Error('Invalid Playwright inventory')
  const count = pending.size
  for (const [index, part] of parts.entries()) {
    const shard = part.config.shard
    if (shard.current !== index + 1 || shard.total !== parts.length || part.errors.length)
      throw new Error(`Invalid Playwright shard ${index + 1}`)
    const before = pending.size
    for (const [id, test] of cases(part)) {
      if (!pending.delete(id)) throw new Error(`Duplicate or unexpected Playwright test ${id}`)
      if (!test.results.length || !['expected', 'skipped'].includes(test.status))
        throw new Error(`Unfinished or unsuccessful Playwright test ${id}`)
    }
    if (before === pending.size) throw new Error('Empty Playwright shard')
  }
  if (pending.size) throw new Error(`Missing ${pending.size} of ${count} Playwright tests`)
  return { config: inventory.config, suites: parts.flatMap((part) => part.suites) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = 'apps/desktop/reports'
  const read = (file) => JSON.parse(readFileSync(`${root}/${file}`, 'utf8'))
  const parts = [1, 2, 3].map((i) => read(`e2e-report-${i}/e2e.json`))
  const inventory = read('e2e-report-1/inventory.json')
  const report = collectReport(inventory, parts)
  writeFileSync(`${root}/e2e.json`, JSON.stringify(report))
  console.log(`All ${Array.from(cases(inventory)).length} Playwright tests accounted for`)
}
