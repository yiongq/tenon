/**
 * session-basics (docs/features/session-basics) 验收 29 and 30: the switch the two error cases are
 * launched with (§渲染端 「测试接缝」). `TENON_E2E_RENDER_THROW` is `message` or `window`; in a build
 * that is not installed, main hands the window `--tenon-render-throw=<value>` through
 * `additionalArguments` (as it does `--tenon-locale`), and the preload reads it into
 * `window.tenon.e2eRenderThrow`. An installed build never reads the variable, and a value that is
 * neither word does nothing: a switch that makes the interface throw must not be one a stray
 * environment can pull.
 *
 * That the window then does throw, and what the two boundaries make of it, is e2e
 * (e2e/session-basics-errors.spec.ts); this is the gate in front of it, in the style of
 * compaction-test-seam.test.ts. The function is `renderThrowArguments(isPackaged, env)` of the new
 * main/render-throw-seam.ts (support/session-basics-earlier.ts says so, once).
 */
import { describe, expect, it } from 'vitest'
import { renderThrowArguments } from './support/session-basics-earlier.js'

const VARIABLE = 'TENON_E2E_RENDER_THROW'

describe('session-basics 验收 29: the render-throw switch of the e2e cases', () => {
  it.each(['message', 'window'])(
    'session-basics 验收 29: %s is handed to the window as the argument --tenon-render-throw',
    async (value) => {
      expect(await renderThrowArguments(false, { [VARIABLE]: value })).toEqual([
        `--tenon-render-throw=${value}`,
      ])
    },
  )

  it.each([
    undefined,
    '',
    ' ',
    'MESSAGE',
    'Window',
    ' window',
    'message ',
    'both',
    'message,window',
    '1',
    'true',
    'throw',
  ])('session-basics 验收 29: the value %j switches nothing on', async (value) => {
    expect(await renderThrowArguments(false, { [VARIABLE]: value })).toEqual([])
  })

  it('session-basics 验收 29: only its own variable counts', async () => {
    expect(await renderThrowArguments(false, {})).toEqual([])
    expect(await renderThrowArguments(false, { RENDER_THROW: 'window' })).toEqual([])
    expect(await renderThrowArguments(false, { TENON_E2E_RENDER_THROW_MODE: 'message' })).toEqual(
      [],
    )
    expect(await renderThrowArguments(false, { TENON_E2E_RECOVERY_DELAY_MS: 'window' })).toEqual([])
  })

  it('session-basics 验收 30: an installed build does not read the variable at all', async () => {
    expect(await renderThrowArguments(true, { [VARIABLE]: 'window' })).toEqual([])
    expect(await renderThrowArguments(true, { [VARIABLE]: 'message' })).toEqual([])
    const env = Object.defineProperty({}, VARIABLE, {
      get() {
        throw new Error('An installed app must not read this switch')
      },
    })
    expect(await renderThrowArguments(true, env)).toEqual([])
  })
})
