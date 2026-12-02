/**
 * What the packaging tests (docs/features/packaging/spec.md) read the repository with: the repo root,
 * a file as text, JSON or YAML, and a few narrowing helpers for what `yaml` and `JSON.parse` hand
 * back as `unknown`. A file that is not there yet is a plain error that says so: the packaging
 * files are written after these tests, so "does not exist yet" is the red they start with.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

/** The repository's root folder (this file is `apps/desktop/test/support/packaging.ts`). */
export const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url))

/** An absolute path from a path relative to the repository's root. */
export function repoPath(relative: string): string {
  return join(REPO_ROOT, relative)
}

/** The file as text; throws a plain message when it is not there. */
export function readRepoText(relative: string): string {
  const file = repoPath(relative)
  if (!existsSync(file)) throw new Error(`${relative} does not exist yet`)
  return readFileSync(file, 'utf8')
}

/** The file parsed as YAML 1.2 (so that the key `on` of a workflow stays a string). */
export function readRepoYaml(relative: string): unknown {
  return parse(readRepoText(relative)) as unknown
}

/** The file parsed as JSON. */
export function readRepoJson(relative: string): unknown {
  return JSON.parse(readRepoText(relative)) as unknown
}

export type Rec = Record<string, unknown>

export function isRec(value: unknown): value is Rec {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** `value` as a mapping, or a thrown message that names what was expected there. */
export function rec(value: unknown, what: string): Rec {
  if (!isRec(value)) throw new Error(`${what} should be a mapping, got ${JSON.stringify(value)}`)
  return value
}

/** `value` as a list; a missing value is an empty list. */
export function list(value: unknown, what: string): unknown[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value))
    throw new Error(`${what} should be a list, got ${JSON.stringify(value)}`)
  return value
}

/** A string or a list of strings, as a list of strings. */
export function strings(value: unknown, what: string): string[] {
  const items = typeof value === 'string' ? [value] : list(value, what)
  return items.map((item) => {
    if (typeof item !== 'string')
      throw new Error(`${what} should hold strings, got ${JSON.stringify(item)}`)
    return item
  })
}

/** The desktop app's `package.json` as a mapping. */
export function desktopPackageJson(): Rec {
  return rec(readRepoJson('apps/desktop/package.json'), 'apps/desktop/package.json')
}
