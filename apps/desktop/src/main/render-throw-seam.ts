/**
 * The e2e switch that makes the interface throw while it draws (session-basics 验收 29 and 30,
 * §渲染端 「测试接缝」). `TENON_E2E_RENDER_THROW` is `message` (the message area, once a run's first
 * words have come in) or `window` (the whole window, as soon as it draws); main hands the window
 * `--tenon-render-throw=<value>` through `additionalArguments`, as it does `--tenon-locale`, and the
 * preload shows it as `window.tenon.e2eRenderThrow`.
 */
export const RENDER_THROW_ENV = 'TENON_E2E_RENDER_THROW'

/** Read by the preload (the literal is repeated there, as `--tenon-locale=` already is). */
const RENDER_THROW_ARG = '--tenon-render-throw='

export function renderThrowArguments(
  isPackaged: boolean,
  env: Readonly<Record<string, string | undefined>>,
): string[] {
  // An installed build does not even read the ambient value.
  if (isPackaged) return []
  const value = env[RENDER_THROW_ENV]
  return value === 'message' || value === 'window' ? [`${RENDER_THROW_ARG}${value}`] : []
}
