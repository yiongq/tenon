import { cjk } from '@streamdown/cjk'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { defaultRehypePlugins, Streamdown } from 'streamdown'
import type { AllowElement, ExtraProps, StreamdownProps } from 'streamdown'
import type { ReplyText } from './message-text'

// Clipboard and speech share this disposable worker. Its input is just the preflighted
// text parts. Never create DOM, resolve URLs, or read the contents of a file or image.
const OVERFLOW = Symbol('overflow')

class Output {
  readonly limit: number
  readonly chunks: string[] = []
  length = 0
  separator = ''

  constructor(limit: number) {
    this.limit = limit
  }

  append(text: string): void {
    if (!text) return
    const next = this.length + this.separator.length + text.length
    if (next > this.limit) throw OVERFLOW
    this.chunks.push(this.separator, text)
    this.length = next
    this.separator = ''
  }

  // Wait for the next visible word. Empty parts or a removed image add no separator.
  separate(separator: string): void {
    if (this.length) this.separator = separator
  }
}

type Parent = NonNullable<Parameters<AllowElement>[2]>
type Element = NonNullable<ExtraProps['node']>

// Streamdown caches processors. Keep the plugin independent of the current request,
// and hand each sanitized block to a per-render component instead of rendering its HTML.
function wrapBlock() {
  return (tree: Parent) => {
    const block: Element = {
      type: 'element',
      tagName: 'reply-block',
      properties: {},
      children: tree.children.splice(0).filter((child) => child.type !== 'doctype'),
    }
    tree.children.push(block)
  }
}

const rehypePlugins: NonNullable<StreamdownProps['rehypePlugins']> = [
  defaultRehypePlugins.raw!,
  defaultRehypePlugins.sanitize!,
  wrapBlock,
]

const block = /^(?:p|h[1-6]|blockquote|ul|ol|pre|table)$/u

function blockBoundary(node: Element['children'][number] | undefined): boolean {
  return (
    !node ||
    (node.type === 'element' &&
      (block.test(node.tagName) || /^(?:li|thead|tbody|tr|th|td|hr)$/u.test(node.tagName)))
  )
}

function visible(parent: Element, output: Output): void {
  const tag = parent.tagName
  let previous = ''
  for (const [index, node] of parent.children.entries()) {
    if (node.type === 'text') {
      // Remark pads blocks and <br> with newlines. Inside a paragraph or tight list
      // item, Streamdown's whitespace-normal folds the remaining soft breaks to spaces.
      let text = node.value
      if (tag !== 'pre' && tag !== 'code' && /[\r\n]/u.test(text)) {
        if (previous === 'br' || blockBoundary(parent.children[index - 1]))
          text = text.replace(/^[\r\n]+/u, '')
        if (blockBoundary(parent.children[index + 1])) text = text.replace(/[\r\n]+$/u, '')
        text = text.replace(/[ \t]*[\r\n]+[ \t]*/gu, ' ')
      }
      if (!text) continue
      output.append(text)
      previous = 'text'
      continue
    }
    if (node.type !== 'element') continue
    const name = node.tagName
    if (name === 'img' || name === 'input') continue
    if (previous) {
      if (tag === 'tr') output.append('\t')
      else if (name === 'li' || name === 'tr' || name === 'tbody') output.separate('\n')
      else if (block.test(name)) output.separate('\n\n')
    }
    if (name === 'br') output.append('\n')
    else if (name === 'pre') {
      // A Markdown code block has one synthetic final newline. Preserve all source spaces.
      const code = node.children[0]
      if (code?.type === 'element' && code.tagName === 'code') {
        for (const part of code.children) {
          if (part.type === 'text') output.append(part.value.replace(/\n$/u, ''))
        }
      } else visible(node, output)
    } else visible(node, output)
    previous = name
  }
}

export function convertReply(parts: readonly string[], limit: number): ReplyText {
  const output = new Output(limit)
  const components = {
    'reply-block': ({ node }: ExtraProps) => {
      if (node) {
        output.separate('\n\n')
        visible(node, output)
      }
      return null
    },
  }
  try {
    for (const text of parts) {
      renderToStaticMarkup(
        createElement(
          Streamdown,
          {
            mode: 'streaming',
            parseIncompleteMarkdown: true,
            plugins: { cjk },
            rehypePlugins,
            components,
          },
          text,
        ),
      )
    }
    return { ok: true, text: output.chunks.join('') }
  } catch (error) {
    if (error === OVERFLOW) return { ok: false, reason: 'limit' }
    throw error
  }
}

if (typeof self !== 'undefined' && typeof window === 'undefined') {
  self.addEventListener('message', ({ data }: MessageEvent<{ parts: string[]; limit: number }>) => {
    self.postMessage(convertReply(data.parts, data.limit), {})
  })
}
