// Types of license-policy.mjs, for electron.vite.config.ts (docs/features/third-party-licenses/spec.md §接口).
import type { PluginOption } from 'vite'

export type Target = 'main' | 'preload' | 'renderer'

/** The licenses the bundled dependencies may carry. */
export const ALLOWED_LICENSES: readonly string[]

/** The license in use for an SPDX expression, or null when it does not pass the allow list. */
export function chooseLicense(expr: string | null): string | null

/** The plugins of one build: the license gate and the manifest writer. `dir` defaults to out/licenses. */
export function licensePlugin(target: Target, dir?: string): PluginOption
