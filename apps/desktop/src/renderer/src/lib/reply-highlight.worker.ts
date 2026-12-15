import { codeToTokensBase, createShikiInternalSync } from '@shikijs/core'
import type { LanguageRegistration, ThemeRegistration } from '@shikijs/core'
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript'

// An ES chunk in the renderer build so the existing license plugin sees the engine too.
// The renderer reads only this URL. Only the worker creates the engine or parses code.
export const workerUrl = import.meta.url

export interface HighlightRequest {
  code: string
  grammar: LanguageRegistration[]
}
export type Mark = [start: number, end: number, role: 'success' | 'warning' | 'accent']

// Shiki supports symbolic foregrounds. Operators and generic identifiers keep the base colour.
const theme: ThemeRegistration = {
  name: 'reply',
  type: 'light',
  colors: { 'editor.foreground': 'primary' },
  tokenColors: [
    { scope: ['keyword', 'storage', 'support.type'], settings: { foreground: 'success' } },
    { scope: 'keyword.operator', settings: { foreground: 'primary' } },
    { scope: ['string', 'support.type.property-name.json'], settings: { foreground: 'warning' } },
    { scope: 'constant.numeric', settings: { foreground: 'accent' } },
  ],
}

export function markCode({ code, grammar }: HighlightRequest): Mark[] {
  const highlighter = createShikiInternalSync({
    engine: createJavaScriptRegexEngine(),
    langs: grammar,
    themes: [theme],
  })
  try {
    const marks: Mark[] = []
    const lines = codeToTokensBase(highlighter, code, {
      lang: grammar[0]!.name,
      theme: 'reply',
      tokenizeTimeLimit: 0, // The caller enforces one deadline for the whole block.
    })
    for (const line of lines) {
      for (const { color, offset, content } of line) {
        if (color === 'success' || color === 'warning' || color === 'accent') {
          marks.push([offset, offset + content.length, color])
        }
      }
    }
    return marks
  } finally {
    highlighter.dispose()
  }
}

if ('importScripts' in globalThis) {
  self.addEventListener('message', ({ data }: MessageEvent<HighlightRequest>) => {
    self.postMessage(markCode(data), {})
  })
}
