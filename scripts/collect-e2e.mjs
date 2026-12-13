// Combine only the Playwright suite trees consumed by spec-check. Keep the individual
// reports intact, including their traces, platform skips and per-shard timing.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Only existing presentation files can narrow a dev PR. Keep the list exact:
// neighbouring files include approval controls, persisted data and privileged IPC.
const renderer = 'apps/desktop/src/renderer/src/'
const groups = {
  thread: {
    components: ['thread/ScrollToLatest', 'thread/ThinkingBlock', 'thread/StatusLine'],
    helpers: ['greeting', 'scroll-latest', 'duration'],
    tests: ['empty-thread', 'greeting', 'scroll-latest', 'duration', 'status-line'],
    suites: [
      'empty-thread',
      'chat-polish-thread',
      'thinking',
      'composer',
      'message-craft',
      'run-end',
      'text-fit-02-rest',
      'text-fit-03',
      'connectors',
    ],
  },
  sessions: {
    components: ['shell/NavItem', 'shell/SessionRow', 'shell/SessionsPageRow'],
    helpers: ['session-title'],
    tests: ['session-title', 'row-click-focus'],
    suites: [
      'navigation',
      'session-basics-page',
      'session-basics-sidebar',
      'session-basics-actions',
      'session-basics-archive',
      'session-basics-delete',
      'row-click-focus',
      'session-restore',
      'shell-i18n',
      'ux-foundation',
      'session-basics-errors',
      'tools',
      'ux-craft',
      'composer-frame',
    ],
  },
}
const paths = new Map()
for (const [name, group] of Object.entries(groups)) {
  for (const file of group.components) paths.set(renderer + 'components/' + file + '.tsx', name)
  for (const file of group.helpers) paths.set(renderer + 'lib/' + file + '.ts', name)
  for (const file of group.tests) paths.set('apps/desktop/test/renderer-' + file + '.test.ts', name)
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })

function changedFiles(base) {
  // Checkout is the PR merge tree. Never compare to an advancing branch or just the last commit.
  if (git('rev-parse', 'HEAD^1').trim() !== base) return ''
  return git('diff', '--no-renames', '--name-status', '-z', base, 'HEAD', '--')
}

export function scopeFor(event, pr, diff = changedFiles) {
  if (event !== 'pull_request') return 'full'
  if (pr?.draft === true) return 'draft'
  if (
    pr?.draft !== false ||
    pr.title?.includes('[full e2e]') ||
    pr.base?.ref !== 'dev' ||
    !pr.head?.ref ||
    /^release/i.test(pr.head.ref) ||
    !pr.base.repo?.id ||
    pr.head.repo?.id !== pr.base.repo.id ||
    !/^[0-9a-f]{40}$/.test(pr.base.sha)
  )
    return 'full'
  let raw
  try {
    raw = diff(pr.base.sha)
  } catch {
    console.warn('Cannot determine PR changes, running all E2E tests')
    return 'full'
  }
  if (!raw.endsWith('\0')) return 'full'
  const entries = raw.slice(0, -1).split('\0')
  let scope = 'docs'
  let touchesSpecRecords = false
  for (let i = 0; i < entries.length; i += 2) {
    const status = entries[i]
    const file = entries[i + 1]
    if (!file || !['A', 'M', 'D'].includes(status)) return 'full'
    if (
      /(?:^|\/)spec\.md$/.test(file) ||
      ['AGENTS.md', 'CLAUDE.md', 'docs/spec-driven-dev.md'].includes(file)
    )
      return 'full'
    if (/^(?:[^/]+|docs\/.+)\.md$/.test(file)) {
      if (/^docs\/(features|architecture)\/[^/]+\//.test(file)) touchesSpecRecords = true
      continue
    }
    const group = paths.get(file)
    if (status !== 'M' || !group || (scope !== 'docs' && scope !== group)) return 'full'
    scope = group
  }
  // A plan/log alongside code may associate it with a heavy spec.
  return touchesSpecRecords && scope !== 'docs' ? 'full' : scope
}

// Keep the workflow matrix and the independent report collection in sync.
export function executionPlan(scope) {
  if (scope === 'full') return { shards: [1, 2, 3, 4, 5], mac: ['unit', 'desktop'] }
  if (scope === 'thread' || scope === 'sessions') return { shards: [1, 2, 3], mac: ['unit'] }
  if (scope === 'docs' || scope === 'draft') return { shards: [], mac: ['unit'] }
  throw new Error('Unexpected E2E scope')
}

export function selectedFiles(scope) {
  if (scope === 'full') return []
  if (!Object.hasOwn(groups, scope)) throw new Error('Unexpected E2E scope')
  return ['smoke', 'chat', 'approval', 'layout', 'text-fit-r1', ...groups[scope].suites].map(
    (name) => name + '.spec.ts',
  )
}

export function fileFilter(scope) {
  return scope === 'full' ? '' : '/(' + selectedFiles(scope).join('|').replaceAll('.', '[.]') + ')$'
}

// Independently derive the expected set from the full unfiltered --list output.
export function expectedReport(inventory, scope) {
  const files = selectedFiles(scope)
  if (!files.length) return inventory
  const suites = inventory.suites.filter((s) => files.includes(s.file))
  for (const file of files) {
    if (!suites.some((s) => s.file === file && !cases(s).next().done))
      throw new Error('Missing E2E suite: ' + file)
  }
  return { ...inventory, suites }
}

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
  if (process.argv[2] === '--plan') {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
    const scope = scopeFor(process.env.GITHUB_EVENT_NAME, event.pull_request)
    const plan = executionPlan(scope)
    console.log('scope=' + scope)
    console.log('shards=' + JSON.stringify(plan.shards))
    console.log('mac=' + JSON.stringify(plan.mac))
    if (scope !== 'docs' && scope !== 'draft') console.log('filter=' + fileFilter(scope))
  } else {
    const root = 'apps/desktop/reports'
    const read = (file) => JSON.parse(readFileSync(`${root}/${file}`, 'utf8'))
    const scope = process.env.E2E_SCOPE ?? 'full'
    const parts = executionPlan(scope).shards.map((i) => read(`e2e-report-${i}/e2e.json`))
    const inventory = expectedReport(read('e2e-report-1/inventory.json'), scope)
    const report = collectReport(inventory, parts)
    writeFileSync(`${root}/e2e.json`, JSON.stringify(report))
    console.log(
      `E2E ${scope}: ${Array.from(cases(inventory)).length} Playwright tests accounted for`,
    )
  }
}
