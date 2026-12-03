/**
 * docs/features/third-party-licenses/spec.md, §接口 `run`: "命令行入口：desktopDir 是脚本的上一级，平台取
 * process，tree 来自本机 pnpm；抛错时删旧汇总、原因进 stderr、退出码 1".
 *
 * The command line is the script run as the entry file. Its `desktopDir` is the folder above the
 * script, so the two scripts are copied into the `packaging/` folder of a fixture desktop folder
 * (the one `run` is tested on), the real `rollup-plugin-license` is linked in beside the fixture's
 * installed packages, and a `pnpm` that prints a tree from a file stands in for the machine's pnpm
 * (the script finds it on the PATH). A passing run replaces the summary; a failing run (a check that
 * throws, or a pnpm that fails) deletes the summary that was there, says why on stderr and exits 1.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import {
  baselineSpec,
  GENERATOR_FILE,
  materialize,
  POLICY_FILE,
  removeFixtures,
  writeText,
} from '../support/licenses.js'
import type { Fixture } from '../support/licenses.js'
import { repoPath } from '../support/packaging.js'

afterEach(removeFixtures)

const STALE = 'A summary of an earlier build, which no run has replaced\n'

interface Ran {
  readonly status: number | null
  readonly stderr: string
  readonly summary: string | null
}

/**
 * Runs the command line in `fixture` with a pnpm that prints `pnpmOutput` and exits with
 * `pnpmStatus`, after a stale summary was put where the summary goes.
 */
function runCommandLine(fixture: Fixture, pnpmOutput: string, pnpmStatus = 0): Ran {
  const packaging = join(fixture.desktopDir, 'packaging')
  copyFileSync(GENERATOR_FILE, join(packaging, 'third-party-licenses.mjs'))
  copyFileSync(POLICY_FILE, join(packaging, 'license-policy.mjs'))
  symlinkSync(
    repoPath('apps/desktop/node_modules/rollup-plugin-license'),
    join(fixture.desktopDir, 'node_modules', 'rollup-plugin-license'),
  )
  const bin = join(fixture.root, 'bin')
  mkdirSync(bin, { recursive: true })
  writeText(join(fixture.root, 'pnpm-output.json'), pnpmOutput)
  writeText(
    join(bin, 'pnpm'),
    `#!/bin/sh\ncat "${join(fixture.root, 'pnpm-output.json')}"\nexit ${pnpmStatus}\n`,
  )
  chmodSync(join(bin, 'pnpm'), 0o755)
  writeText(fixture.summaryFile, STALE)
  const done = spawnSync(process.execPath, [join(packaging, 'third-party-licenses.mjs')], {
    cwd: fixture.root,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}${delimiter}${process.env['PATH'] ?? ''}` },
  })
  return {
    status: done.status,
    stderr: done.stderr,
    summary: existsSync(fixture.summaryFile) ? readFileSync(fixture.summaryFile, 'utf8') : null,
  }
}

it('third-party-licenses 接口: the command line replaces the summary of an earlier build with a new one and exits 0 when the checks pass', () => {
  const fixture = materialize(baselineSpec())
  const ran = runCommandLine(fixture, JSON.stringify(fixture.tree))
  expect(ran.stderr).toBe('')
  expect(ran.status).toBe(0)
  expect(ran.summary).not.toBe(STALE)
  expect(ran.summary?.split('\n')[0]).toMatch(/^Third-party software in Tenon 0\.1\.1 for /u)
})

it('third-party-licenses 接口: the command line deletes the summary of an earlier build, names what is wrong on stderr and exits 1 when a check fails', () => {
  const spec = baselineSpec()
  const host = spec.packages.find((pkg) => pkg.name === 'host-pkg')
  if (host === undefined) throw new Error('the baseline has no host-pkg')
  host.license = 'GPL-3.0-only'
  const fixture = materialize(spec)
  const ran = runCommandLine(fixture, JSON.stringify(fixture.tree))
  expect(ran.status).toBe(1)
  expect(ran.stderr).toContain('host-pkg')
  expect(ran.summary, 'the old summary is gone').toBeNull()
})

it('third-party-licenses 接口: the command line deletes the summary of an earlier build and exits 1 when pnpm fails', () => {
  const fixture = materialize(baselineSpec())
  const ran = runCommandLine(fixture, '', 1)
  expect(ran.status).toBe(1)
  expect(ran.stderr).not.toBe('')
  expect(ran.summary, 'the old summary is gone').toBeNull()
})
