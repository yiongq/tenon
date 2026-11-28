import { join } from 'node:path'

/**
 * `<userData>/profiles/<userId>/<tenantId>/logs` - the folder of `main.jsonl` and `running.json`,
 * the app log of docs/features/error-logs (§日志行); the profileDirFor layout, like `configPathIn`.
 * `launch.ts` re-exports it.
 */
export function logsDirIn(userData: string): string {
  return join(userData, 'profiles', 'local', 'personal', 'logs')
}
