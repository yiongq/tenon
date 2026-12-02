/**
 * docs/features/packaging/spec.md read off `.github/workflows/release.yml` (parsed with `yaml`, never
 * matched as text): 验收 1 (the `version` job, who needs it, and a failing check that nothing swallows),
 * 验收 8 (the draft and its self-check), and the rules of 「一直要成立的规矩」 that the workflow itself
 * has to keep: the runner labels (4), the triggers and permissions and what is uploaded (5), no `${{`
 * in a script (6), and no sandbox tool or system setting touched before the deb is installed (7).
 * Also what §安装包怎么打「工作流」 says in words: `--publish never`, `CSC_FOR_PULL_REQUEST` on the
 * macOS packaging step, the time limits.
 *
 * The workflow is written after these tests, so every case starts red with "does not exist yet".
 * Every expected value is a literal from the spec; none is read from the file under test.
 *
 * Added after the first review of the segment: the scripts of the release job are RUN, the text
 * taken from the workflow itself, with a fake `gh` in front of PATH (the look for a release of the
 * same tag, the draft, the self-check of the draft, which also needs the real `jq`); and the file
 * names, globs and artifact names the jobs hand to each other are held against each other and
 * against the spec's literals, since they are only used on a tag, where nothing but a real tag
 * would show a slip.
 *
 * And D37: once the draft exists and has been checked, the release job deletes the two installer
 * artifacts of the run (it needs `actions: write` for that), so that they cannot be downloaded from the
 * Actions page before the owner publishes; the diagnostics are not touched.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import {
  desktopPackageJson,
  isRec,
  list,
  readRepoYaml,
  rec,
  REPO_ROOT,
  repoPath,
  strings,
} from '../support/packaging.js'
import type { Rec } from '../support/packaging.js'

const WORKFLOW = '.github/workflows/release.yml'

/** The step that compares the tag: what spec 验收 1 says its `if` and its `run` are, word for word. */
const CHECK_STEP_IF = "github.ref_type == 'tag'"
const CHECK_STEP_RUN = 'node apps/desktop/packaging/check-tag.mjs'
/** The condition of the release job (spec §安装包怎么打「工作流（建草稿）」), as its two halves. */
const RELEASE_CONDITIONS = ["github.event_name == 'push'", "github.ref_type == 'tag'"]

const PR_PATHS = [
  '.github/workflows/release.yml',
  'apps/desktop/electron-builder.yml',
  'apps/desktop/package.json',
  'apps/desktop/electron.vite.config.ts',
  'apps/desktop/packaging/**',
  'apps/desktop/resources/**',
  'apps/desktop/src/main/**',
  'apps/desktop/test/package-smoke/**',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'LICENSE',
  'NOTICE',
]

function workflow(): Rec {
  return rec(readRepoYaml(WORKFLOW), WORKFLOW)
}

function jobsOf(flow: Rec): Record<string, Rec> {
  const found = rec(flow['jobs'], 'jobs')
  return Object.fromEntries(Object.entries(found).map(([id, one]) => [id, rec(one, `job ${id}`)]))
}

function job(id: string): Rec {
  const found = jobsOf(workflow())[id]
  if (found === undefined) throw new Error(`the workflow has no job named ${id}`)
  return found
}

function stepsOf(owner: Rec, id: string): Rec[] {
  return list(owner['steps'], `${id}.steps`).map((step, index) =>
    rec(step, `${id}.steps[${index}]`),
  )
}

/** Every step of every job, with the job it belongs to. */
function everyStep(flow: Rec): { job: string; step: Rec; index: number }[] {
  return Object.entries(jobsOf(flow)).flatMap(([id, one]) =>
    stepsOf(one, id).map((step, index) => ({ job: id, step, index })),
  )
}

/** A `run` script, or an empty string for a step that has none. */
function runOf(step: Rec): string {
  return typeof step['run'] === 'string' ? step['run'] : ''
}

/** A condition without its `${{ }}` wrapper and with one space between words. */
function condition(value: unknown): string {
  if (typeof value !== 'string') return ''
  const wrapped = /^\s*\$\{\{([\s\S]*)\}\}\s*$/.exec(value)
  return (wrapped?.[1] ?? value).trim().replace(/\s+/g, ' ')
}

/** The halves of a condition that is only `a && b && ...`; null when it has an `||` in it. */
function conjuncts(value: unknown): string[] | null {
  const text = condition(value)
  return text.includes('||') ? null : text.split('&&').map((part) => part.trim())
}

/** The variables a step sees: the workflow's, its job's and its own, the nearest last. */
function envOf(flow: Rec, owner: Rec, step: Rec): Rec {
  return {
    ...(isRec(flow['env']) ? flow['env'] : {}),
    ...(isRec(owner['env']) ? owner['env'] : {}),
    ...(isRec(step['env']) ? step['env'] : {}),
  }
}

/** The words of one shell command, quotes taken off; a `\` + newline joins the lines. */
function words(command: string): string[] {
  const text = command.replace(/\\\r?\n/g, ' ')
  const out: string[] = []
  let current = ''
  let quote: string | null = null
  let started = false
  for (const char of text) {
    if (quote !== null) {
      if (char === quote) quote = null
      else current += char
    } else if (char === '"' || char === "'") {
      quote = char
      started = true
    } else if (/\s/.test(char)) {
      if (started) out.push(current)
      current = ''
      started = false
    } else {
      current += char
      started = true
    }
  }
  if (started) out.push(current)
  return out
}

/** `gh release create`'s own words: the tag, the flags (with their values) and the files. */
function parseCreate(script: string): {
  tag: string
  flags: Map<string, string | true>
  files: string[]
} {
  const line = script
    .replace(/\\\r?\n/g, ' ')
    .split('\n')
    .find((one) => /\bgh\s+release\s+create\b/.test(one))
  if (line === undefined) throw new Error('no line runs gh release create')
  const all = words(line)
  const at = all.findIndex(
    (word, i) => word === 'gh' && all[i + 1] === 'release' && all[i + 2] === 'create',
  )
  const rest = all.slice(at + 3)
  const withValue = new Set([
    '--title',
    '-t',
    '--notes',
    '-n',
    '--notes-file',
    '-F',
    '--target',
    '--repo',
    '-R',
  ])
  const flags = new Map<string, string | true>()
  const positional: string[] = []
  for (let i = 0; i < rest.length; i += 1) {
    const word = rest[i] ?? ''
    if (!word.startsWith('-')) positional.push(word)
    else if (word.includes('='))
      flags.set(word.slice(0, word.indexOf('=')), word.slice(word.indexOf('=') + 1))
    else if (withValue.has(word)) {
      flags.set(word, rest[i + 1] ?? '')
      i += 1
    } else flags.set(word, true)
  }
  return { tag: positional[0] ?? '', flags, files: positional.slice(1) }
}

it('packaging 验收 1: the version job always runs, both builds need it and the release job needs all three', () => {
  const flow = workflow()
  const jobs = jobsOf(flow)
  expect(Object.keys(jobs)).toEqual(
    expect.arrayContaining(['version', 'build-mac', 'build-linux', 'release']),
  )
  const needs = (id: string): string[] => strings(jobs[id]?.['needs'], `${id}.needs`).toSorted()
  // `version` has no condition of its own: a skipped job reports success and would let the builds
  // through (E18); and nothing makes its failure not count.
  expect(jobs['version'], 'version job').not.toHaveProperty('if')
  expect(jobs['version'], 'version job').not.toHaveProperty('continue-on-error')
  expect(needs('build-mac'), 'build-mac needs').toContain('version')
  expect(needs('build-linux'), 'build-linux needs').toContain('version')
  expect(jobs['build-mac'], 'build-mac').not.toHaveProperty('if')
  expect(jobs['build-linux'], 'build-linux').not.toHaveProperty('if')
  expect(needs('release'), 'release needs').toEqual(['build-linux', 'build-mac', 'version'])
})

/** The command line entry of the tag check, run for real: TAG from the environment. */
function runCheckTag(tag: string) {
  return spawnSync(process.execPath, [repoPath('apps/desktop/packaging/check-tag.mjs')], {
    cwd: REPO_ROOT,
    env: { ...process.env, TAG: tag },
    encoding: 'utf8',
    timeout: 30_000,
  })
}

it('packaging 验收 1: the tag check exits non-zero on a mismatch and nothing in the workflow swallows it', () => {
  // TAG against the version of apps/desktop/package.json.
  const version = String(desktopPackageJson()['version'])
  expect(runCheckTag(`v${version}`).status, 'exit code for the tag of the version').toBe(0)
  for (const wrong of ['v9.9.9', version, `v${version}-rc.1`, `refs/tags/v${version}`]) {
    const result = runCheckTag(wrong)
    expect(result.status, `exit code for TAG=${JSON.stringify(wrong)}`).toBe(1)
    // Both values go to stderr, so that the log of a red job says what was compared.
    expect(result.stderr, `stderr for TAG=${JSON.stringify(wrong)}`).toContain(version)
    expect(result.stderr, `stderr for TAG=${JSON.stringify(wrong)}`).toContain(wrong)
  }
  // The step in the version job: its `if` and `run` word for word, no `shell:`, nothing that lets a
  // failure pass (`continue-on-error` on the step or the job, `|| true`), a checkout before it, and
  // the tag name coming through the environment variable TAG.
  const flow = workflow()
  const versionJob = job('version')
  const steps = stepsOf(versionJob, 'version')
  const checks = steps.filter((step) => runOf(step).includes('check-tag.mjs'))
  expect(checks, 'steps of the version job that run check-tag.mjs').toHaveLength(1)
  const check = checks[0] as Rec
  expect(condition(check['if']), 'its if').toBe(CHECK_STEP_IF)
  expect(runOf(check).trim(), 'its run').toBe(CHECK_STEP_RUN)
  expect(check, 'the check step').not.toHaveProperty('shell')
  expect(check, 'the check step').not.toHaveProperty('continue-on-error')
  expect(versionJob, 'version job').not.toHaveProperty('continue-on-error')
  expect(versionJob, 'version job').not.toHaveProperty('defaults')
  expect(condition(envOf(flow, versionJob, check)['TAG']), 'its TAG').toBe('github.ref_name')
  const checkout = steps.findIndex((step) =>
    String(step['uses'] ?? '').startsWith('actions/checkout@'),
  )
  expect(checkout, 'a checkout step before the check').toBeGreaterThanOrEqual(0)
  expect(checkout).toBeLessThan(steps.indexOf(check))
  // No step after it turns a failure around, and no `|| true` anywhere in the job's scripts.
  for (const [index, step] of steps.entries()) {
    expect(runOf(step), `version.steps[${index}] run`).not.toMatch(/\|\|\s*(true|:|exit\s+0)\b/)
    expect(condition(step['if']), `version.steps[${index}] if`).not.toMatch(/\balways\(\)/)
  }
})

it('packaging 验收 1: on a run that is not a tag the version job says so and succeeds, so the builds are not skipped', () => {
  const steps = stepsOf(job('version'), 'version')
  const notTag = steps.filter((step) => condition(step['if']) === "github.ref_type != 'tag'")
  expect(notTag, 'steps that run only when the ref is not a tag').toHaveLength(1)
  expect(runOf(notTag[0] as Rec)).toContain('不是 tag，不比对')
  expect(runOf(notTag[0] as Rec)).not.toMatch(/\bexit\s+[1-9]/)
})

it('packaging 规矩 4: every job runs on the literal macos-15 or ubuntu-24.04, never a latest label or an expression', () => {
  const jobs = jobsOf(workflow())
  expect(
    Object.fromEntries(
      ['version', 'build-mac', 'build-linux', 'release'].map((id) => [id, jobs[id]?.['runs-on']]),
    ),
  ).toEqual({
    version: 'ubuntu-24.04',
    'build-mac': 'macos-15',
    'build-linux': 'ubuntu-24.04',
    release: 'ubuntu-24.04',
  })
  for (const [id, one] of Object.entries(jobs)) {
    expect(['macos-15', 'ubuntu-24.04'], `runs-on of ${id}`).toContain(one['runs-on'])
  }
  // Nothing anywhere in the file (comments aside) names a latest label.
  expect(JSON.stringify(workflow())).not.toMatch(/-latest\b/)
})

it('packaging 规矩 5: the triggers are tag pushes, manual runs and pull requests on the listed paths, and never pull_request_target', () => {
  const flow = workflow()
  const triggers = rec(flow['on'], 'on')
  expect(Object.keys(triggers).toSorted()).toEqual(['pull_request', 'push', 'workflow_dispatch'])
  expect(rec(triggers['push'], 'on.push')).toEqual({ tags: ['v*'] })
  const pullRequest = rec(triggers['pull_request'], 'on.pull_request')
  expect(strings(pullRequest['paths'], 'on.pull_request.paths').toSorted()).toEqual(
    [...PR_PATHS].toSorted(),
  )
  expect(pullRequest).not.toHaveProperty('paths-ignore')
  expect(JSON.stringify(flow)).not.toContain('pull_request_target')
})

it('packaging 规矩 5: the workflow reads and every job states its own permissions, and only release writes, only on a tag push', () => {
  const flow = workflow()
  expect(flow['permissions'], 'the workflow-level permissions').toEqual({ contents: 'read' })
  const jobs = jobsOf(flow)
  expect(jobs['version']?.['permissions'], 'version').toEqual({ contents: 'read' })
  expect(jobs['build-mac']?.['permissions'], 'build-mac').toEqual({ contents: 'read' })
  expect(jobs['build-linux']?.['permissions'], 'build-linux').toEqual({ contents: 'read' })
  // `actions: write` is for deleting the installers' artifacts once the draft exists (D37); nothing else.
  expect(jobs['release']?.['permissions'], 'release').toEqual({
    contents: 'write',
    actions: 'write',
  })
  for (const [id, one] of Object.entries(jobs)) {
    expect(one, `job ${id} states permissions`).toHaveProperty('permissions')
  }
  // The release job only runs on a push of a tag: both halves, and nothing joined by `||`.
  const halves = conjuncts(jobs['release']?.['if'])
  expect(halves, 'the release job has an if made of && only').not.toBeNull()
  expect([...(halves ?? [])].toSorted()).toEqual([...RELEASE_CONDITIONS].toSorted())
  // Only `release` is given a write of any kind.
  for (const [id, one] of Object.entries(jobs)) {
    if (id === 'release') continue
    expect(
      Object.values(rec(one['permissions'], `${id}.permissions`)),
      `${id}: permission values`,
    ).not.toContain('write')
  }
})

it('packaging 规矩 5: an installer is uploaded as an artifact only on a tag push, and only the diagnostics on a failure', () => {
  const flow = workflow()
  const uploads = everyStep(flow)
    .filter(({ step }) => String(step['uses'] ?? '').startsWith('actions/upload-artifact@'))
    .map(({ job: id, step }) => ({
      id,
      step,
      path: String(rec(step['with'], `${id} upload with`)['path']),
    }))
  expect(uploads.length, 'upload steps in the workflow').toBeGreaterThan(0)
  const diagnostics = uploads.filter((one) => one.path.includes('diagnostics'))
  const installers = uploads.filter((one) => !one.path.includes('diagnostics'))
  // The diagnostics go up when something failed.
  for (const { id, step } of diagnostics) {
    expect(condition(step['if']), `${id}: the diagnostics upload runs on failure`).toContain(
      'failure()',
    )
  }
  // Anything else that is uploaded is the installer: only a push of a tag, and kept one day (it
  // only goes from the build job to the release job; once the draft exists, the draft is the copy,
  // and anyone who can read a public repository can download an artifact).
  for (const { id, step } of installers) {
    expect(
      [...(conjuncts(step['if']) ?? [])].toSorted(),
      `${id}: the installer upload's if`,
    ).toEqual([...RELEASE_CONDITIONS].toSorted())
    expect(rec(step['with'], 'with')['retention-days'], `${id}: retention`).toBe(1)
  }
  // Each build job has both kinds, and nothing else uploads.
  for (const id of ['build-mac', 'build-linux']) {
    expect(
      diagnostics.filter((one) => one.id === id),
      `${id} uploads diagnostics`,
    ).toHaveLength(1)
    expect(
      installers.filter((one) => one.id === id),
      `${id} uploads the installer`,
    ).toHaveLength(1)
  }
  expect(
    uploads
      .filter((one) => one.id !== 'build-mac' && one.id !== 'build-linux')
      .map((one) => one.id),
  ).toEqual([])
})

it('packaging 规矩 6: no run script holds a GitHub expression, and the tag name reaches a script only through the environment', () => {
  const flow = workflow()
  const steps = everyStep(flow)
  expect(steps.length).toBeGreaterThan(0)
  for (const { job: id, step, index } of steps) {
    expect(runOf(step), `${id}.steps[${index}].run`).not.toContain('${{')
  }
  // Wherever a script names the tag it was handed, TAG is an env of that step, the job or the file,
  // and it is the ref name.
  for (const { job: id, step, index } of steps) {
    if (!/\$\{?TAG\b/.test(runOf(step))) continue
    const own = envOf(flow, job(id), step)
    expect(condition(own['TAG']), `${id}.steps[${index}] env TAG`).toBe('github.ref_name')
  }
})

it('packaging 规矩 7: the workflow installs no sandbox tool and changes no sysctl or AppArmor setting before the deb is installed', () => {
  const flow = workflow()
  for (const { job: id, step, index } of everyStep(flow)) {
    // A comment may name the tools (to say the deb brings them); a command may not.
    const script = runOf(step)
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('#'))
      .join('\n')
    expect(script, `${id}.steps[${index}].run`).not.toMatch(/\b(bubblewrap|bwrap|socat|ripgrep)\b/)
    expect(script, `${id}.steps[${index}].run`).not.toMatch(/\bsysctl\b[^\n]*(-w\b|--write\b|=)/)
    expect(script, `${id}.steps[${index}].run`).not.toMatch(
      /apparmor_parser|\/etc\/apparmor\.d|\baa-(enforce|complain|disable)\b/,
    )
  }
  expect(JSON.stringify(flow)).not.toContain('--no-sandbox')
})

it('packaging 验收 8: the release job creates a draft with --draft and --verify-tag and two files, then checks it with gh release view', () => {
  const release = job('release')
  const steps = stepsOf(release, 'release')
  const creating = steps.filter((step) => /\bgh\s+release\s+create\b/.test(runOf(step)))
  expect(creating, 'steps that run gh release create').toHaveLength(1)
  const create = parseCreate(runOf(creating[0] as Rec))
  expect(create.tag, 'the tag').toMatch(/^\$(TAG|\{TAG\})$/)
  expect(create.flags.get('--draft'), '--draft').toBe(true)
  expect(create.flags.get('--verify-tag'), '--verify-tag').toBe(true)
  expect(create.flags.get('--title'), '--title').toMatch(/^\$(TAG|\{TAG\})$/)
  expect(create.flags.get('--notes-file'), '--notes-file').toBe(
    'apps/desktop/packaging/release-notes.md',
  )
  expect(create.flags.has('--generate-notes'), 'no generated notes').toBe(false)
  expect(create.flags.has('--prerelease'), 'no --prerelease').toBe(false)
  // Exactly the two installers, nothing else (GitHub adds the two source archives by itself).
  expect(create.files, 'files attached').toHaveLength(2)
  expect(new Set(create.files).size).toBe(2)
  // The release is looked for first, and looked at again after it is made: the second look asks
  // for isDraft, name and assets, and a failing look fails the job.
  const views = steps
    .map((step, index) => ({ index, script: runOf(step), step }))
    .filter(({ script }) => /\bgh\s+release\s+view\b/.test(script))
  const at = steps.indexOf(creating[0] as Rec)
  expect(views.length, 'steps that run gh release view').toBeGreaterThanOrEqual(2)
  expect(views[0]?.index, 'a look before the release is created').toBeLessThan(at)
  const last = views.at(-1)
  expect(last?.index, 'a look after the release is created').toBeGreaterThan(at)
  const json = /--json\s+(\S+)/.exec(last?.script ?? '')?.[1] ?? ''
  expect(json.replace(/["']/g, '').split(',').toSorted(), 'the fields it asks for').toEqual([
    'assets',
    'isDraft',
    'name',
  ])
  for (const { step, script } of views) {
    expect(step, 'a gh release view step').not.toHaveProperty('continue-on-error')
    expect(script).not.toMatch(/\|\|\s*(true|:|exit\s+0)\b/)
  }
  expect(steps[at], 'the create step').not.toHaveProperty('continue-on-error')
  // Nothing in the job deletes or publishes a release: the owner does that.
  for (const step of steps) {
    expect(runOf(step)).not.toMatch(/\bgh\s+release\s+(delete|edit|upload)\b/)
    expect(runOf(step)).not.toMatch(/--draft(=|\s+)false/)
  }
})

it('packaging 工作流: the macOS packaging step sets CSC_FOR_PULL_REQUEST and both builds package with --publish never', () => {
  const flow = workflow()
  for (const id of ['build-mac', 'build-linux']) {
    const packaging = stepsOf(job(id), id).filter((step) =>
      /\belectron-builder\b/.test(runOf(step)),
    )
    expect(packaging, `${id}: steps that run electron-builder`).toHaveLength(1)
    expect(runOf(packaging[0] as Rec), `${id}: its command`).toContain('--publish never')
  }
  const mac = stepsOf(job('build-mac'), 'build-mac').find((step) =>
    /\belectron-builder\b/.test(runOf(step)),
  ) as Rec
  expect(String(envOf(flow, job('build-mac'), mac)['CSC_FOR_PULL_REQUEST'])).toBe('true')
})

it('packaging 工作流: both builds run the smoke on PACKAGE_SMOKE_DIR with two vitest workers', () => {
  const flow = workflow()
  for (const id of ['build-mac', 'build-linux']) {
    const smoke = stepsOf(job(id), id).filter((step) => runOf(step).includes('package-smoke'))
    expect(smoke, `${id}: steps that run the smoke`).toHaveLength(1)
    const step = smoke[0] as Rec
    expect(runOf(step)).toContain('vitest')
    expect(runOf(step)).toContain('--maxWorkers=2')
    expect(
      String(envOf(flow, job(id), step)['PACKAGE_SMOKE_DIR'] ?? ''),
      `${id}: PACKAGE_SMOKE_DIR`,
    ).not.toBe('')
  }
})

it('packaging 工作流: the time limits are 45 minutes for a build and 10 for version and release', () => {
  const jobs = jobsOf(workflow())
  expect({
    version: jobs['version']?.['timeout-minutes'],
    'build-mac': jobs['build-mac']?.['timeout-minutes'],
    'build-linux': jobs['build-linux']?.['timeout-minutes'],
    release: jobs['release']?.['timeout-minutes'],
  }).toEqual({ version: 10, 'build-mac': 45, 'build-linux': 45, release: 10 })
})

// ---------------------------------------------------------------------------------------------
// Added after the first review of segment 1

/** What each build job packages, as the spec writes the file names (`tenon_<版本>_arm64.zip`, `…_amd64.deb`). */
const BUILDS = [
  {
    id: 'build-mac',
    glob: 'tenon_*_arm64.zip',
    file: (version: string) => `tenon_${version}_arm64.zip`,
  },
  {
    id: 'build-linux',
    glob: 'tenon_*_amd64.deb',
    file: (version: string) => `tenon_${version}_amd64.deb`,
  },
] as const

/** A `*` glob (nothing else of a glob is used in the workflow) as a regular expression. */
function globMatches(glob: string, name: string): boolean {
  const source = glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')
  return new RegExp(`^${source}$`, 'u').test(name)
}

/** `job.steps[index]`, for a message and for comparing two lists of steps. */
function label({ job: id, index }: { job: string; index: number }): string {
  return `${id}.steps[${index}]`
}

function usesOf(flow: Rec, prefix: string): { job: string; step: Rec; index: number }[] {
  return everyStep(flow).filter(({ step }) => String(step['uses'] ?? '').startsWith(prefix))
}

it('packaging 规矩 5: no checkout leaves the token in .git/config, in any of the four jobs', () => {
  const flow = workflow()
  const checkouts = usesOf(flow, 'actions/checkout@')
  for (const id of ['version', 'build-mac', 'build-linux', 'release']) {
    expect(
      checkouts.filter((one) => one.job === id).length,
      `${id}: steps that check out`,
    ).toBeGreaterThanOrEqual(1)
  }
  for (const { job: id, step, index } of checkouts) {
    expect(
      rec(step['with'], `${id}.steps[${index}].with`)['persist-credentials'],
      `${id}.steps[${index}]: persist-credentials`,
    ).toBe(false)
  }
})

it('packaging 规矩 5: GH_TOKEN, the write token, is in the env of the steps that run gh and of no other step or job', () => {
  const flow = workflow()
  // Not the file's, not any job's: the checkout and the two downloads do not get it.
  expect(isRec(flow['env']) ? flow['env'] : {}, 'workflow env').not.toHaveProperty('GH_TOKEN')
  for (const [id, one] of Object.entries(jobsOf(flow))) {
    expect(isRec(one['env']) ? one['env'] : {}, `${id}: job env`).not.toHaveProperty('GH_TOKEN')
  }
  const all = everyStep(flow)
  const withToken = all.filter(({ step }) => isRec(step['env']) && 'GH_TOKEN' in step['env'])
  const runningGh = all.filter(({ step }) => /\bgh\s+(release|api)\b/.test(runOf(step)))
  expect(runningGh.length, 'steps that run gh release or gh api').toBeGreaterThanOrEqual(4)
  expect(withToken.map(label).toSorted(), 'steps with GH_TOKEN').toEqual(
    runningGh.map(label).toSorted(),
  )
  for (const one of withToken) {
    expect(one.job, `${label(one)} is in the release job`).toBe('release')
    expect(condition(rec(one.step['env'], 'env')['GH_TOKEN']), `${label(one)}: GH_TOKEN`).toBe(
      'github.token',
    )
  }
})

it('packaging 验收 2: nothing in the two build jobs lets a red step pass, and the packaging and the smoke are one plain command each', () => {
  for (const { id } of BUILDS) {
    const one = job(id)
    expect(one, `${id}`).not.toHaveProperty('continue-on-error')
    const steps = stepsOf(one, id)
    for (const [index, step] of steps.entries()) {
      expect(step, `${id}.steps[${index}]`).not.toHaveProperty('continue-on-error')
    }
    // The packaging and the smoke: always run (no `if`), and the script is one command with no
    // `||`, no pipe and no `;` that could turn its failure into a success.
    for (const word of ['electron-builder', 'package-smoke']) {
      const found = steps.filter(
        (step) => runOf(step).includes(word) && !/\bcp\b/.test(runOf(step)),
      )
      expect(found, `${id}: steps that run ${word}`).toHaveLength(1)
      const step = found[0] as Rec
      expect(step, `${id}: the ${word} step`).not.toHaveProperty('if')
      expect(runOf(step).trim(), `${id}: the ${word} script`).not.toMatch(/[|;&]/)
      expect(runOf(step).trim().split('\n'), `${id}: the ${word} script is one line`).toHaveLength(
        1,
      )
    }
  }
})

it('packaging 验收 8: a tag build keeps the same file it smoked, and the file names, globs and artifact names agree from the build to the draft', () => {
  const flow = workflow()
  const uploads = usesOf(flow, 'actions/upload-artifact@').map(({ job: id, step }) => ({
    id,
    name: String(rec(step['with'], 'with')['name']),
    path: String(rec(step['with'], 'with')['path']),
  }))
  const installers = uploads.filter((one) => !one.path.includes('diagnostics'))
  const downloads = usesOf(flow, 'actions/download-artifact@').map(({ job: id, step }) => ({
    id,
    name: String(rec(step['with'], 'with')['name']),
    path: String(rec(step['with'], 'with')['path']),
  }))
  // Each build keeps one installer; the release job downloads exactly those, into the folder its
  // `gh release create` names the files in.
  expect(installers.map((one) => one.id).toSorted()).toEqual(['build-linux', 'build-mac'])
  expect(new Set(installers.map((one) => one.name)).size).toBe(2)
  expect(downloads.map((one) => one.id)).toEqual(['release', 'release'])
  expect(downloads.map((one) => one.name).toSorted(), 'downloaded artifacts').toEqual(
    installers.map((one) => one.name).toSorted(),
  )
  for (const one of downloads) expect(one.path, `download of ${one.name}`).toBe('installers')
  // Per build: the package is copied into the smoke folder by the glob the spec names, the smoke
  // looks in that same folder, and the upload takes that glob from that folder, not from dist/.
  for (const { id, glob, file } of BUILDS) {
    const steps = stepsOf(job(id), id)
    const copy = steps.filter((step) => /\bcp\b/.test(runOf(step)))
    expect(copy, `${id}: steps that copy`).toHaveLength(1)
    const line = runOf(copy[0] as Rec)
      .split('\n')
      .map((one) => one.trim())
      .find((one) => one.startsWith('cp '))
    const [, source, destination] = words(line ?? '')
    expect(source, `${id}: what is copied`).toBe(`apps/desktop/dist/${glob}`)
    expect(destination, `${id}: where it is copied to`).toBe('$PACKAGE_SMOKE_DIR/')
    expect(globMatches(glob, file('0.1.0')), `${id}: the glob matches the file name`).toBe(true)
    const folder = String(envOf(flow, job(id), copy[0] as Rec)['PACKAGE_SMOKE_DIR'] ?? '')
    expect(folder, `${id}: PACKAGE_SMOKE_DIR of the copy`).not.toBe('')
    const smoke = steps.find((step) => runOf(step).includes('package-smoke')) as Rec
    expect(String(envOf(flow, job(id), smoke)['PACKAGE_SMOKE_DIR']), `${id}: of the smoke`).toBe(
      folder,
    )
    const kept = installers.filter((one) => one.id === id)
    expect(
      kept.map((one) => one.path),
      `${id}: what is uploaded`,
    ).toEqual([`${folder}/${glob}`])
  }
})

// ---------------------------------------------------------------------------------------------
// The scripts of the release job, run for real

/** A `gh` that records its arguments and says what the test tells it to; it is put first on PATH. */
const FAKE_GH = `#!/bin/sh
for argument in "$@"; do printf '%s\\n' "$argument" >> "$GH_CALLS"; done
printf '%s\\n' '--' >> "$GH_CALLS"
case "$*" in
  *DELETE*)
    for id in $GH_FAKE_DELETE_FAILS; do
      case "$* " in *"/artifacts/$id "*) printf '%s' 'HTTP 403: Resource not accessible' >&2; exit 1 ;; esac
    done
    exit 0
    ;;
esac
printf '%s' "$GH_FAKE_STDOUT"
printf '%s' "$GH_FAKE_STDERR" >&2
exit "\${GH_FAKE_STATUS:-0}"
`

interface FakeGh {
  readonly stdout?: string
  readonly stderr?: string
  readonly status?: number
  /** The artifact ids whose DELETE fails; every other DELETE succeeds. */
  readonly deleteFails?: readonly string[]
}
interface Ran {
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
  /** The arguments of each `gh` call, in order. */
  readonly calls: string[][]
}

/**
 * Runs the `run` script of `step` the way the runner does (`bash -e`), with TAG, GITHUB_RUN_ID and
 * GITHUB_REPOSITORY in the environment, in an empty folder that is also RUNNER_TEMP, and `gh` replaced
 * by the fake above. The real `jq` and the rest of PATH stay.
 */
function runStep(step: Rec, tag: string, fake: FakeGh): Ran {
  const dir = mkdtempSync(join(tmpdir(), 'release-step-'))
  try {
    const gh = join(dir, 'bin', 'gh')
    mkdirSync(join(dir, 'bin'))
    writeFileSync(gh, FAKE_GH)
    chmodSync(gh, 0o755)
    writeFileSync(join(dir, 'step.sh'), runOf(step))
    const calls = join(dir, 'calls.txt')
    const result = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        PATH: `${join(dir, 'bin')}:${process.env['PATH'] ?? ''}`,
        HOME: dir,
        TAG: tag,
        RUNNER_TEMP: dir,
        GH_CALLS: calls,
        GH_FAKE_STDOUT: fake.stdout ?? '',
        GH_FAKE_STDERR: fake.stderr ?? '',
        GH_FAKE_STATUS: String(fake.status ?? 0),
        GH_FAKE_DELETE_FAILS: (fake.deleteFails ?? []).join(' '),
        GITHUB_RUN_ID: '9001',
        GITHUB_REPOSITORY: 'acme/tenon',
      },
    })
    let recorded = ''
    try {
      recorded = readFileSync(calls, 'utf8')
    } catch {
      // gh was never called
    }
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      calls: recorded
        .split('--\n')
        .filter((one) => one !== '')
        .map((one) => one.split('\n').filter((line) => line !== '')),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The three steps of the release job that run `gh release`: the look before, the creation, the look after. */
function releaseSteps(): { lookup: Rec; create: Rec; check: Rec } {
  const steps = stepsOf(job('release'), 'release')
  const creating = steps.filter((step) => /\bgh\s+release\s+create\b/.test(runOf(step)))
  expect(creating, 'steps that run gh release create').toHaveLength(1)
  const at = steps.indexOf(creating[0] as Rec)
  const views = steps.filter((step) => /\bgh\s+release\s+view\b/.test(runOf(step)))
  const before = views.filter((step) => steps.indexOf(step) < at)
  const after = views.filter((step) => steps.indexOf(step) > at)
  expect(before, 'steps that look for the release before it is made').toHaveLength(1)
  expect(after, 'steps that look at the release after it is made').toHaveLength(1)
  return { lookup: before[0] as Rec, create: creating[0] as Rec, check: after[0] as Rec }
}

it('packaging 验收 8: a tag that has a release already, a draft included, stops the run; only "release not found" lets it go on', () => {
  const { lookup } = releaseSteps()
  // Found (gh view succeeds): the run stops, and says why rather than "could not ask".
  const found = runStep(lookup, 'v0.1.0', { stdout: '{"tagName":"v0.1.0"}\n', status: 0 })
  expect(found.status, 'a release of this tag exists').toBe(1)
  expect(found.stderr).toContain('A release named v0.1.0 exists already')
  expect(found.stderr).not.toContain('Could not ask')
  expect(found.calls[0]?.slice(0, 3), 'what was asked').toEqual(['release', 'view', 'v0.1.0'])
  // Not found: the run goes on.
  const none = runStep(lookup, 'v0.1.0', { stderr: 'release not found\n', status: 1 })
  expect(none.status, 'no release of this tag').toBe(0)
  expect(none.stderr).toBe('')
  // Any other failure of the look is not an answer: the run stops.
  for (const stderr of [
    'HTTP 502: Bad Gateway\n',
    'gh: To use GitHub CLI, run: gh auth login\n',
    '',
  ]) {
    const other = runStep(lookup, 'v0.1.0', { stderr, status: 1 })
    expect(other.status, `the look failed with ${JSON.stringify(stderr)}`).toBe(1)
    expect(other.stderr).toContain('Could not ask GitHub')
  }
})

it('packaging 验收 8: the draft is made from the tag, with the installers named from the tag, whatever the version', () => {
  const { create } = releaseSteps()
  for (const version of ['0.1.0', '12.3.45']) {
    const made = runStep(create, `v${version}`, {})
    expect(made.status, `v${version}: gh release create is run`).toBe(0)
    expect(made.calls, `v${version}: one call of gh`).toHaveLength(1)
    const args = made.calls[0] as string[]
    expect(args.slice(0, 3)).toEqual(['release', 'create', `v${version}`])
    expect(args).toEqual(expect.arrayContaining(['--draft', '--verify-tag']))
    // The two files, in this order, and nothing else under installers/.
    expect(args.filter((one) => one.startsWith('installers/'))).toEqual([
      `installers/tenon_${version}_arm64.zip`,
      `installers/tenon_${version}_amd64.deb`,
    ])
    expect(args.slice(-2)).toEqual([
      `installers/tenon_${version}_arm64.zip`,
      `installers/tenon_${version}_amd64.deb`,
    ])
    // They are the files the builds made: each matches its build's glob.
    for (const { glob } of BUILDS) {
      expect(
        args.some((one) => globMatches(glob, one.replace(/^installers\//, ''))),
        `${glob} matches one of the files`,
      ).toBe(true)
    }
  }
})

const HAS_JQ = spawnSync('jq', ['--version']).status === 0
/** Without jq a machine cannot run this one; the runner always has it, and there a missing jq is a failure, not a skip. */
const SKIP_WITHOUT_JQ = !HAS_JQ && process.env['CI'] === undefined

const DRAFT = {
  isDraft: true,
  name: 'v0.1.0',
  assets: [{ name: 'tenon_0.1.0_arm64.zip' }, { name: 'tenon_0.1.0_amd64.deb' }],
}
const NOT_THE_DRAFT: readonly (readonly [string, unknown])[] = [
  ['already published', { ...DRAFT, isDraft: false }],
  ['no isDraft field', { name: DRAFT.name, assets: DRAFT.assets }],
  ['titled with another tag', { ...DRAFT, name: 'v0.1.1' }],
  ['titled with something else', { ...DRAFT, name: 'Tenon 0.1.0' }],
  ['no title', { isDraft: true, assets: DRAFT.assets }],
  ['no files', { ...DRAFT, assets: [] }],
  ['one file', { ...DRAFT, assets: [{ name: 'tenon_0.1.0_arm64.zip' }] }],
  [
    'three files, two of them right',
    { ...DRAFT, assets: [...DRAFT.assets, { name: 'release-notes.txt' }] },
  ],
  [
    'three files, all of them right',
    { ...DRAFT, assets: [...DRAFT.assets, { name: 'tenon_0.1.0_arm64.dmg' }] },
  ],
  [
    'two files, neither with the version',
    { ...DRAFT, assets: [{ name: 'Tenon-arm64.zip' }, { name: 'Tenon-amd64.deb' }] },
  ],
  [
    'two files, one with another version',
    { ...DRAFT, assets: [{ name: 'tenon_0.1.0_arm64.zip' }, { name: 'tenon_0.2.0_amd64.deb' }] },
  ],
  [
    'two files, the version without its underscore',
    { ...DRAFT, assets: [{ name: 'tenon_0.1.0.zip' }, { name: 'tenon_0.1.0.deb' }] },
  ],
]

it.skipIf(SKIP_WITHOUT_JQ)(
  `${HAS_JQ ? 'packaging 验收 8: the self-check passes the draft that was asked for and fails each release that is not it' : 'packaging 验收 8: the self-check of the draft [SKIPPED: jq is not installed on this machine; CI always runs it]'}`,
  () => {
    const { check } = releaseSteps()
    const good = runStep(check, 'v0.1.0', { stdout: JSON.stringify(DRAFT) })
    expect(good.status, `the right draft: ${good.stderr}`).toBe(0)
    expect(good.calls[0]?.slice(0, 3), 'what was asked').toEqual(['release', 'view', 'v0.1.0'])
    expect(good.calls[0]?.join(' ')).toMatch(/--json (isDraft,name,assets|assets,isDraft,name)\b/)
    for (const [what, release] of NOT_THE_DRAFT) {
      const bad = runStep(check, 'v0.1.0', { stdout: JSON.stringify(release) })
      expect(bad.status, `${what}: the check fails`).toBe(1)
    }
    // And a failing look is a failing check.
    expect(runStep(check, 'v0.1.0', { status: 1, stderr: 'release not found\n' }).status).not.toBe(
      0,
    )
  },
)

it('packaging 验收 1: the tag check exits non-zero when TAG is not set or is empty, and does not fall back to the current version', () => {
  const entry = repoPath('apps/desktop/packaging/check-tag.mjs')
  const unset = { ...process.env }
  Reflect.deleteProperty(unset, 'TAG')
  for (const [what, env] of [
    ['not set', unset],
    ['empty', { ...process.env, TAG: '' }],
    ['blank', { ...process.env, TAG: ' ' }],
  ] as const) {
    const result = spawnSync(process.execPath, [entry], {
      cwd: REPO_ROOT,
      env,
      encoding: 'utf8',
      timeout: 30_000,
    })
    expect(result.status, `exit code when TAG is ${what}`).toBe(1)
    expect(result.stdout, `stdout when TAG is ${what}`).toBe('')
    expect(result.stderr, `stderr when TAG is ${what}`).toContain(
      String(desktopPackageJson()['version']),
    )
  }
})

// ---------------------------------------------------------------------------------------------
// D37: the installers' artifacts are deleted after the draft was made and checked

/** The names the two build jobs upload their installer under (the diagnostics are not among them). */
function installerArtifactNames(): string[] {
  return usesOf(workflow(), 'actions/upload-artifact@')
    .map(({ step }) => rec(step['with'], 'with'))
    .filter((one) => !String(one['path']).includes('diagnostics'))
    .map((one) => String(one['name']))
    .toSorted()
}

/** The step of the release job that calls `gh api`: the one that deletes the artifacts. */
function deleteStep(): { step: Rec; index: number; steps: Rec[] } {
  const steps = stepsOf(job('release'), 'release')
  const found = steps.filter((step) => /\bgh\s+api\b/.test(runOf(step)))
  expect(found, 'steps of the release job that run gh api').toHaveLength(1)
  return { step: found[0] as Rec, index: steps.indexOf(found[0] as Rec), steps }
}

it('packaging D37: the release job deletes the installer artifacts in a step after the self-check, with nothing that lets it run when the check failed', () => {
  const { step, index, steps } = deleteStep()
  // After the self-check of the draft: the last step that looks at the release (`releaseSteps` parses
  // the file on its own, so its steps are not these objects: the index is found in this list).
  const lastLook = steps.findLastIndex((one) => /\bgh\s+release\s+view\b/.test(runOf(one)))
  expect(lastLook, 'a step that looks at the release').toBeGreaterThanOrEqual(0)
  expect(index, 'after the self-check').toBeGreaterThan(lastLook)
  // A failed self-check leaves the artifacts for looking into it: the step runs only when every step
  // before it succeeded (no `if`, no `always()`), and its own failure counts.
  expect(step, 'the delete step').not.toHaveProperty('if')
  expect(step, 'the delete step').not.toHaveProperty('continue-on-error')
  expect(step, 'the delete step').not.toHaveProperty('shell')
  for (const [at, one] of steps.entries()) {
    expect(condition(one['if']), `release.steps[${at}] if`).not.toMatch(/\balways\(\)/)
  }
  const script = runOf(step)
  expect(script).toMatch(/\bDELETE\b/)
  expect(script, 'the run id comes from the environment').toContain('$GITHUB_RUN_ID')
  expect(script, 'the repository comes from the environment').toContain('$GITHUB_REPOSITORY')
  expect(script, 'no expression in the script').not.toContain('${{')
  // It names the installer artifacts and only them: the names the two builds upload under.
  const code = script
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n')
  const named = [...new Set(code.match(/\b(?:installer|diagnostics)-[a-z0-9-]+/g) ?? [])].toSorted()
  expect(named, 'the artifact names in the script').toEqual(installerArtifactNames())
  expect(installerArtifactNames()).toHaveLength(2)
  expect(code).not.toContain('diagnostics')
})

const ARTIFACTS = {
  total_count: 4,
  artifacts: [
    { id: 101, name: 'installer-mac', expired: false },
    { id: 102, name: 'diagnostics-mac', expired: false },
    { id: 103, name: 'installer-linux', expired: false },
    { id: 104, name: 'diagnostics-linux', expired: false },
  ],
}

/** The paths of the calls that delete: the argument of each `gh` call that is not the method. */
function deletedPaths(ran: Ran): string[] {
  return ran.calls
    .filter((args) => args.includes('DELETE'))
    .map((args) => args.find((one) => one.startsWith('repos/')) ?? '')
}

it.skipIf(SKIP_WITHOUT_JQ)(
  `${HAS_JQ ? 'packaging D37: the delete step lists the artifacts of this run and deletes exactly the two installers, nothing else' : 'packaging D37: the delete step [SKIPPED: jq is not installed on this machine; CI always runs it]'}`,
  () => {
    const { step } = deleteStep()
    const ran = runStep(step, 'v0.1.0', { stdout: JSON.stringify(ARTIFACTS) })
    expect(ran.status, `the right list: ${ran.stderr}`).toBe(0)
    // The list is asked for with the repository and the run id from the environment, with a GET.
    const first = ran.calls[0] ?? []
    expect(first.slice(0, 1)).toEqual(['api'])
    expect(
      first.some((one) => one.startsWith('repos/acme/tenon/actions/runs/9001/artifacts')),
    ).toBe(true)
    expect(first).not.toContain('DELETE')
    // Then one DELETE for each installer's id: not the diagnostics', not any other.
    expect(deletedPaths(ran).toSorted()).toEqual([
      'repos/acme/tenon/actions/artifacts/101',
      'repos/acme/tenon/actions/artifacts/103',
    ])
    expect(ran.calls).toHaveLength(3)
  },
)

it.skipIf(SKIP_WITHOUT_JQ)(
  `${HAS_JQ ? 'packaging D37: the delete step fails, and says what to do by hand, when a DELETE fails, when the list has no installer or one, or when the list cannot be read' : 'packaging D37: the delete step failing [SKIPPED: jq is not installed on this machine; CI always runs it]'}`,
  () => {
    const { step } = deleteStep()
    // One DELETE fails: the step fails, the other one was still tried, and the owner is told.
    const refused = runStep(step, 'v0.1.0', {
      stdout: JSON.stringify(ARTIFACTS),
      deleteFails: ['101'],
    })
    expect(refused.status, 'a DELETE fails').not.toBe(0)
    expect(deletedPaths(refused).toSorted()).toEqual([
      'repos/acme/tenon/actions/artifacts/101',
      'repos/acme/tenon/actions/artifacts/103',
    ])
    expect(refused.stderr).toMatch(/by hand/)
    const both = runStep(step, 'v0.1.0', {
      stdout: JSON.stringify(ARTIFACTS),
      deleteFails: ['101', '103'],
    })
    expect(both.status, 'both DELETEs fail').not.toBe(0)
    // Nothing to delete: the list is empty, or has only diagnostics, or only one installer.
    const none = runStep(step, 'v0.1.0', {
      stdout: JSON.stringify({ total_count: 0, artifacts: [] }),
    })
    expect(none.status, 'an empty list').not.toBe(0)
    expect(deletedPaths(none)).toEqual([])
    expect(none.stderr).toMatch(/by hand/)
    const onlyDiagnostics = runStep(step, 'v0.1.0', {
      stdout: JSON.stringify({ artifacts: [ARTIFACTS.artifacts[1], ARTIFACTS.artifacts[3]] }),
    })
    expect(onlyDiagnostics.status, 'only diagnostics').not.toBe(0)
    expect(deletedPaths(onlyDiagnostics)).toEqual([])
    const one = runStep(step, 'v0.1.0', {
      stdout: JSON.stringify({ artifacts: [ARTIFACTS.artifacts[0], ARTIFACTS.artifacts[1]] }),
    })
    expect(one.status, 'only one installer').not.toBe(0)
    // The list itself cannot be read.
    const unreadable = runStep(step, 'v0.1.0', { stderr: 'HTTP 502: Bad Gateway', status: 1 })
    expect(unreadable.status, 'gh api fails').not.toBe(0)
    expect(deletedPaths(unreadable)).toEqual([])
    const garbage = runStep(step, 'v0.1.0', { stdout: 'not json' })
    expect(garbage.status, 'a list that is not JSON').not.toBe(0)
    expect(deletedPaths(garbage)).toEqual([])
  },
)
