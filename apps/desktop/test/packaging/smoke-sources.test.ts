/**
 * docs/features/packaging/spec.md 规矩 3, the part that is about the smoke's own source: the smoke of
 * a package does not use Playwright (it would add `--no-sandbox` on Linux and hide the Chromium
 * sandbox from the package's check, E11), takes the log folder from `logsDirIn` of
 * `e2e/helpers/logs-dir.ts` (the other helpers of that folder import Playwright), and gives the app
 * none of our `TENON_` variables. What the started app really got is asserted by the smoke itself,
 * in CI after a build; here is only what can be read off the files.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { repoPath } from '../support/packaging.js'

const SMOKE_DIR = repoPath('apps/desktop/test/package-smoke')

/** Every module the file imports, from `import … from '…'`, `import '…'` and `import('…')`. */
function importsOf(text: string): string[] {
  return [...text.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/gu)].map(
    (match) => match[1] as string,
  )
}

it('packaging 规矩 3: the smoke sources do not import Playwright, read the log folder with logsDirIn and set no TENON_ variable', () => {
  const files = readdirSync(SMOKE_DIR).filter((name) => /\.(ts|mts|mjs|js)$/u.test(name))
  expect(files).toContain('package-smoke.test.ts')
  for (const name of files) {
    const text = readFileSync(join(SMOKE_DIR, name), 'utf8')
    const imports = importsOf(text)
    for (const source of imports)
      expect(source, `${name} imports`).not.toMatch(/playwright|_electron/iu)
    // e2e/helpers/ holds one file that is free of Playwright for this: logs-dir.
    const helpers = imports.filter((source) => source.includes('e2e/helpers/'))
    expect(
      helpers.filter((source) => !source.endsWith('/logs-dir.js')),
      `${name}: imports from e2e/helpers other than logs-dir`,
    ).toEqual([])
    // A TENON_ name followed by `:` or `=` is one being set (a check like startsWith('TENON_') is not).
    expect(text, `${name} sets a TENON_ variable`).not.toMatch(/TENON_[A-Z0-9_]+['"]?\s*[:=]/u)
  }
  const smoke = readFileSync(join(SMOKE_DIR, 'package-smoke.test.ts'), 'utf8')
  expect(smoke).toMatch(
    /import \{[^}]*\blogsDirIn\b[^}]*\} from '[^']*e2e\/helpers\/logs-dir\.js'/u,
  )
})
