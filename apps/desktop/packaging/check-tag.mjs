// The tag check of the release workflow (docs/features/packaging/spec.md 验收 1): the `version` job
// runs this file with the tag name in the environment variable TAG. A package is built only from a
// tag that is exactly `v` plus the version of apps/desktop/package.json, and that version is three
// numeric parts `X.Y.Z`: no pre-release suffix, no part more or less, no space, no `refs/tags/`.
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** True only when `version` is `X.Y.Z` (ASCII digits) and `tag` is `v` followed by exactly it. */
export function tagMatchesVersion(tag, version) {
  return /^\d+\.\d+\.\d+$/u.test(version) && tag === `v${version}`
}

/** The command line: compare TAG with the desktop package's version; a mismatch is exit code 1. */
function main() {
  const tag = process.env['TAG'] ?? ''
  const manifest = fileURLToPath(new URL('../package.json', import.meta.url))
  const version = String(JSON.parse(readFileSync(manifest, 'utf8')).version)
  if (tagMatchesVersion(tag, version)) return 0
  process.stderr.write(
    `the tag does not match the version: tag ${JSON.stringify(tag)}, ` +
      `version ${JSON.stringify(version)} in apps/desktop/package.json ` +
      `(the tag has to be v${version})\n`,
  )
  return 1
}

// Run only as the entry file, not when a test imports it.
if (
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = main()
}
