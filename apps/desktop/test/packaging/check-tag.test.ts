/**
 * docs/features/packaging/spec.md 验收 1 and §接口 `tagMatchesVersion`: when a tag and the version
 * agree. Only a version of three numeric parts `X.Y.Z` and a tag that is exactly `v` plus that
 * version count; a pre-release suffix, a part more or less, a space before or after, a missing `v`
 * or a `refs/tags/` prefix are all a mismatch. Every literal below is written out by hand.
 *
 * The module is `apps/desktop/packaging/check-tag.mjs`, plain JavaScript with no declaration file, and
 * it does not exist before the work on it starts: it is imported by a path held in a variable, so that
 * this file compiles either way and a missing module fails the cases (not the type check).
 */
import { pathToFileURL } from 'node:url'
import { expect, it } from 'vitest'
import { repoPath } from '../support/packaging.js'

const CHECK_TAG = repoPath('apps/desktop/packaging/check-tag.mjs')

type TagMatchesVersion = (tag: string, version: string) => boolean

async function tagMatchesVersion(): Promise<TagMatchesVersion> {
  const module = (await import(/* @vite-ignore */ pathToFileURL(CHECK_TAG).href)) as {
    tagMatchesVersion?: unknown
  }
  if (typeof module.tagMatchesVersion !== 'function') {
    throw new Error('apps/desktop/packaging/check-tag.mjs does not export tagMatchesVersion')
  }
  return module.tagMatchesVersion as TagMatchesVersion
}

/** Pairs of (tag, version) that agree: the tag is `v` and the version, which is `X.Y.Z`. */
const AGREE: readonly (readonly [string, string])[] = [
  ['v0.1.0', '0.1.0'],
  ['v0.0.0', '0.0.0'],
  ['v1.2.3', '1.2.3'],
  ['v10.20.30', '10.20.30'],
  ['v123.456.789', '123.456.789'],
]

/** A good version, and a tag that is not exactly `v` plus it. */
const WRONG_TAG: readonly (readonly [string, string])[] = [
  ['0.1.0', '0.1.0'], // no v
  ['V0.1.0', '0.1.0'], // capital V
  ['vv0.1.0', '0.1.0'],
  ['v0.1.1', '0.1.0'], // another patch
  ['v0.2.0', '0.1.0'],
  ['v1.1.0', '0.1.0'],
  ['v0.1', '0.1.0'], // a part less
  ['v0.1.0.0', '0.1.0'], // a part more
  ['v0.1.0-rc.1', '0.1.0'], // a pre-release suffix on the tag only
  ['v0.1.0+build.5', '0.1.0'],
  ['v0.1.0 ', '0.1.0'], // a space after
  [' v0.1.0', '0.1.0'], // a space before
  ['v 0.1.0', '0.1.0'], // a space between
  ['v0.1.0\n', '0.1.0'], // a newline after
  ['\nv0.1.0', '0.1.0'],
  ['refs/tags/v0.1.0', '0.1.0'], // the full ref
  ['v', '0.1.0'],
  ['', '0.1.0'],
  ['v0.1.0', ''],
  ['v10.20.30', '1.20.30'], // a prefix of the number is not the number
  ['v1.20.30', '10.20.30'],
  ['v0.1.00', '0.1.0'], // the same number spelled with an extra digit is another string
  ['v00.1.0', '0.1.0'],
]

/** A tag that is `v` plus the version word for word, but a version that is not three numeric parts. */
const BAD_VERSION: readonly (readonly [string, string])[] = [
  ['v0.1.0-rc.1', '0.1.0-rc.1'], // a pre-release suffix
  ['v0.1.0-beta', '0.1.0-beta'],
  ['v0.1.0+build.5', '0.1.0+build.5'], // build metadata
  ['v0.1', '0.1'], // a part less
  ['v1', '1'],
  ['v0.1.0.0', '0.1.0.0'], // a part more
  ['v0.1.0.', '0.1.0.'], // a trailing dot
  ['v.0.1.0', '.0.1.0'], // a leading dot
  ['v0..1', '0..1'], // an empty part
  ['v0.1.', '0.1.'],
  ['v 0.1.0', ' 0.1.0'], // a space before the version
  ['v0.1.0 ', '0.1.0 '], // a space after it
  ['v0.1.0\n', '0.1.0\n'], // a newline after it
  ['v\t0.1.0', '\t0.1.0'],
  ['v1.2.x', '1.2.x'], // not numbers
  ['vx.y.z', 'x.y.z'],
  ['v1.2.3a', '1.2.3a'],
  ['va1.2.3', 'a1.2.3'],
  ['v-1.2.3', '-1.2.3'], // a sign
  ['v+1.2.3', '+1.2.3'],
  ['v1.-2.3', '1.-2.3'],
  ['v1,2,3', '1,2,3'], // other separators
  ['v1_2_3', '1_2_3'],
  ['v１.２.３', '１.２.３'], // full-width digits are not digits here
  ['v٠.١.٠', '٠.١.٠'], // nor are Arabic-Indic ones
  ['vv0.1.0', 'v0.1.0'], // the version itself carries a v
  ['v', ''], // nothing at all
  ['', ''],
]

it('packaging 验收 1: only a tag equal to v plus a three-part version passes, and every other literal fails', async () => {
  const matches = await tagMatchesVersion()
  for (const [tag, version] of AGREE) {
    expect(
      matches(tag, version),
      `tag ${JSON.stringify(tag)} and version ${JSON.stringify(version)}`,
    ).toBe(true)
  }
  for (const [tag, version] of [...WRONG_TAG, ...BAD_VERSION]) {
    expect(
      matches(tag, version),
      `tag ${JSON.stringify(tag)} and version ${JSON.stringify(version)}`,
    ).toBe(false)
  }
})
