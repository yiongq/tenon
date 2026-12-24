/**
 * The walk as it was before fix-search-walk: the whole tree first, then sorted. Kept only to compare
 * against, for the calls it made and the order it gave (search-walk.test.ts 验收 9).
 */
import type { AbsolutePath, HostFs } from '../../src/index.js'
import { isWithin, joinPath } from '../../src/host/path.js'
import { placeOf, sensitiveName } from '../../src/permission/workspace.js'
import type { PathScope } from '../../src/permission/workspace.js'
import { checkSignal } from '../../src/tools/builtin/files.js'
import type { WalkedFile } from '../../src/tools/builtin/files.js'

export async function walkFilesBefore(
  fs: HostFs,
  root: AbsolutePath,
  scope: PathScope,
  signal: AbortSignal,
): Promise<WalkedFile[]> {
  const { roots } = scope
  const approvedRoot = (await fs.realpath(root)) ?? root
  checkSignal(signal)
  const credentialRoot = sensitiveName(root, approvedRoot, scope, false) === 'credential'
  const files: WalkedFile[] = []
  const walk = async (
    dir: AbsolutePath,
    real: AbsolutePath,
    prefix: string,
    above: ReadonlySet<string>,
  ): Promise<void> => {
    if (above.has(real)) return
    const inside = new Set([...above, real])
    let names: string[]
    try {
      names = (await fs.readdir(dir)).toSorted()
    } catch (error) {
      // A folder under the root that cannot be listed is skipped, as ripgrep skips it.
      if (prefix === '') throw error
      return
    }
    checkSignal(signal)
    for (const name of names) {
      const path = joinPath(dir, name)
      const relative = prefix === '' ? name : `${prefix}/${name}`
      let resolved: AbsolutePath | null
      try {
        // oxlint-disable-next-line no-await-in-loop -- one entry at a time, the stop checked between
        resolved = await fs.realpath(path)
      } catch {
        continue // a dangling link or a loop
      }
      checkSignal(signal)
      if (resolved === null) continue
      if (
        sensitiveName(path, resolved, scope, false) === 'credential' &&
        !(credentialRoot && isWithin(resolved, approvedRoot))
      )
        continue
      const linked = resolved !== joinPath(real, name)
      if (
        linked &&
        !roots.some((folder) => isWithin(resolved, folder)) &&
        !(credentialRoot && isWithin(resolved, approvedRoot))
      )
        continue
      // oxlint-disable-next-line no-await-in-loop -- one entry at a time, the stop checked between
      const stat = await fs.stat(path)
      checkSignal(signal)
      if (stat === null) continue
      // The protected list, skipped quietly (§内置工具的默认档位): the profile directory is walked
      // only on the way to this session's own spill directory.
      if (
        placeOf(resolved, scope) === 'protected' &&
        !(stat.isDir && isWithin(scope.ownSpillDir, resolved))
      )
        continue
      if (stat.isDir) {
        // oxlint-disable-next-line no-await-in-loop -- depth first, in sorted order
        await walk(path, resolved, relative, inside)
      } else files.push({ path, relative })
    }
  }
  await walk(root, approvedRoot, '', new Set())
  return files.toSorted((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
}
