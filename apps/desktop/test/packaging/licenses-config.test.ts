/**
 * docs/features/third-party-licenses/spec.md 验收 9 (the packaging config and the build script) and 11
 * (the version, the release notes, NOTICE): the files of the repository, read as text and as data.
 *
 * Every expected string is a literal of the spec: the two paths of the extraResources entry, the glob
 * that keeps the manifests out of the asar, the build script word for word, the pinned plugin version,
 * the version of the release, the two places the summary has in a package.
 */
import { expect, it } from 'vitest'
import { readRepoJson, readRepoText, readRepoYaml, rec, strings } from '../support/packaging.js'

function desktopPackageJson(): Record<string, unknown> {
  return rec(readRepoJson('apps/desktop/package.json'), 'apps/desktop/package.json')
}

function builderConfig(): Record<string, unknown> {
  return rec(readRepoYaml('apps/desktop/electron-builder.yml'), 'electron-builder.yml')
}

it('third-party-licenses 验收 9: the top-level extraResources of electron-builder.yml copy out/licenses/THIRD-PARTY-LICENSES.txt to licenses/THIRD-PARTY-LICENSES.txt', () => {
  const entries = builderConfig()['extraResources']
  expect(Array.isArray(entries), 'extraResources is a list').toBe(true)
  const pairs = (entries as unknown[]).map((entry, index) => {
    const one = rec(entry, `extraResources[${index}]`)
    return { from: one['from'], to: one['to'] }
  })
  expect(pairs).toContainEqual({
    from: 'out/licenses/THIRD-PARTY-LICENSES.txt',
    to: 'licenses/THIRD-PARTY-LICENSES.txt',
  })
  // What the packages carried before still rides with it (packaging 验收 6).
  expect(pairs).toContainEqual({ from: '../../LICENSE', to: 'LICENSE' })
  expect(pairs).toContainEqual({ from: '../../NOTICE', to: 'NOTICE' })
  expect(pairs).toContainEqual({
    from: 'resources/licenses/OFL-1.1.txt',
    to: 'licenses/OFL-1.1.txt',
  })
})

it('third-party-licenses 验收 9: files of electron-builder.yml keeps out/licenses/** out of the asar, and still has what it had', () => {
  const files = strings(builderConfig()['files'], 'files')
  expect(files).toContain('!out/licenses/**')
  expect(files).toContain('out/**/*')
  expect(files).toContain('package.json')
})

it('third-party-licenses 验收 9: the build script of the desktop package.json is electron-vite build and then the summary generator, word for word', () => {
  const scripts = rec(desktopPackageJson()['scripts'], 'scripts')
  expect(scripts['build']).toBe('electron-vite build && node packaging/third-party-licenses.mjs')
})

it('third-party-licenses 验收 9: rollup-plugin-license 3.7.2 is pinned exactly in the desktop devDependencies', () => {
  const dev = rec(desktopPackageJson()['devDependencies'], 'devDependencies')
  expect(dev['rollup-plugin-license']).toBe('3.7.2')
})

it('third-party-licenses 验收 11: the desktop package.json version is 0.1.1', () => {
  expect(desktopPackageJson()['version']).toBe('0.1.1')
})

it('third-party-licenses 验收 11: the release notes no longer say the package has no summary, and name the place it has one on each platform', () => {
  const notes = readRepoText('apps/desktop/packaging/release-notes.md')
  expect(notes).not.toContain('does not yet carry a summary')
  expect(notes).toContain('Contents/Resources/licenses/THIRD-PARTY-LICENSES.txt')
  expect(notes).toContain('/opt/Tenon/resources/licenses/THIRD-PARTY-LICENSES.txt')
})

it('third-party-licenses 验收 11: NOTICE points to licenses/THIRD-PARTY-LICENSES.txt, and its second line is still the copyright line', () => {
  const notice = readRepoText('NOTICE')
  expect(notice).toContain('licenses/THIRD-PARTY-LICENSES.txt')
  expect(notice.split('\n')[1]).toMatch(/^Copyright/u)
})
