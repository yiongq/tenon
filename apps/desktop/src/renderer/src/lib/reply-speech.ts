import type { ReplyText } from './message-text'

// Use only a voice explicitly reported as local. No default-voice fallback.
export function localUtterance(text: string, locale: string): SpeechSynthesisUtterance | null {
  const language = locale.toLowerCase().split('-')[0]
  const voice = window.speechSynthesis
    ?.getVoices()
    .find(
      (candidate) =>
        candidate.localService === true && candidate.lang.toLowerCase().split('-')[0] === language,
    )
  if (!voice || !window.SpeechSynthesisUtterance) return null
  const utterance = new window.SpeechSynthesisUtterance(text)
  utterance.voice = voice
  utterance.lang = voice.lang
  return utterance
}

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

// A bracket in a code span belongs to the label, even when it looks like its end.
function codeEnd(text: string, from: number, size: number): number {
  const ticks = /`+/gu
  ticks.lastIndex = from
  for (let run = ticks.exec(text); run; run = ticks.exec(text)) {
    if (run[0].length === size) return run.index
  }
  return -1
}

function closing(text: string, at: number, left: string, right: string): number {
  let depth = 1
  for (let i = at + 1; i < text.length; i++) {
    if (text[i] === '\\') i++
    else if (left === '[' && text[i] === '`') {
      const start = i
      while (text[i + 1] === '`') i++
      const size = i - start + 1
      const end = codeEnd(text, i + 1, size)
      if (end >= 0) i = end + size - 1
    } else if (text[i] === left) depth++
    else if (text[i] === right && --depth === 0) return i
  }
  return -1
}

function linkAt(text: string, start: number, references: Set<string>) {
  const end = closing(text, start, '[', ']')
  if (end < 0) return null
  const label = text.slice(start + 1, end)
  const next = text[end + 1]
  if (next === '(') {
    const last = closing(text, end + 1, '(', ')')
    if (last >= 0) return { label, last }
  }
  if (next === '[') {
    const last = closing(text, end + 1, '[', ']')
    if (last >= 0 && references.has((text.slice(end + 2, last) || label).toLowerCase()))
      return { label, last }
  }
  return references.has(label.toLowerCase()) ? { label, last: end } : null
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '©',
  reg: '®',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
}
function entity(value: string): string {
  if (!value.startsWith('#'))
    return Object.hasOwn(ENTITIES, value) ? ENTITIES[value]! : '&' + value + ';'
  const code =
    value[1]?.toLowerCase() === 'x' ? Number.parseInt(value.slice(2), 16) : Number(value.slice(1))
  return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
    ? String.fromCodePoint(code)
    : '\ufffd'
}

// Scan left to right. Code spans and escaped punctuation are literal, including paths.
// Link targets and image alt text are never copied; only recurse into a visible label.
function inline(value: string, output: Output, references: Set<string>): void {
  const markers =
    /\\[!-/:-@[-`{-~]|`+|!?\[|<[^>\n]+>|&(?:#\d+|#x[\da-f]+|[a-z]+);|\*{1,3}|_{1,3}|~~/giu
  let from = 0
  for (let match = markers.exec(value); match; match = markers.exec(value)) {
    const token = match[0]
    const at = match.index
    output.append(value.slice(from, at))
    from = markers.lastIndex
    if (token[0] === '\\') output.append(token.slice(1))
    else if (token[0] === '&') output.append(entity(token.slice(1, -1)))
    else if (token[0] === '<') {
      const body = token.slice(1, -1)
      if (/^(?:[a-z][\w+.-]*:|[^\s<>]+@[^\s<>]+$)/iu.test(body)) output.append(body)
      else if (/^br\s*\/?$/iu.test(body)) output.append('\n')
      else if (!/^\/?[a-z][\w-]*(?:\s[^>]*)?\/?$|^!--/iu.test(body)) output.append(token)
    } else if (token.endsWith('[')) {
      const link = linkAt(value, from - 1, references)
      if (!link) output.append(token)
      else {
        if (token === '[') inline(link.label, output, references)
        from = link.last + 1
      }
    } else {
      const code = token.startsWith('`')
      const end = code ? codeEnd(value, from, token.length) : value.indexOf(token, from)
      const innerWord =
        token[0] === '_' &&
        /[\p{L}\d]/u.test(value[at - 1] ?? '') &&
        /[\p{L}\d]/u.test(value[from] ?? '')
      if (end <= from || (!code && (innerWord || /\s/u.test(value[from]! + value[end - 1]!)))) {
        output.append(token)
      } else {
        const inside = value.slice(from, end)
        if (code) {
          const literal = inside.replaceAll('\n', ' ')
          output.append(
            /^ .* $/u.test(literal) && /\S/u.test(literal) ? literal.slice(1, -1) : literal,
          )
        } else inline(inside, output, references)
        from = end + token.length
      }
    }
    markers.lastIndex = from
  }
  output.append(value.slice(from))
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||(?<!\\)\|$/gu, '')
    .split(/(?<!\\)\|/u)
}

function tableRow(line: string, width: number, output: Output, references: Set<string>): void {
  const row = cells(line)
  for (let i = 0; i < width; i++) {
    if (i) output.append('\t')
    inline(row[i]?.trim().replaceAll('\\|', '|') ?? '', output, references)
  }
  output.separate('\n')
}

const DEFINITION = /^ {0,3}\[([^\]]+)\]:\s+\S+/u
const FENCE = /^ {0,3}(`{3,}|~{3,})/u
const LIST = /^\s*(?:[-+*]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?/u

// Remove only the enclosing quote markers and the opening fence's indentation.
// A greater-than sign within the code itself is literal.
function fencedText(lines: string[], start: number, fence: string, output: Output): number {
  const opening = lines[start]!
  const quotes = opening.match(/^(?: {0,3}> ?)+/u)?.[0] ?? ''
  const depth = quotes.split('>').length - 1
  const indent = opening.indexOf(fence) - quotes.length
  const close = new RegExp('^ {0,3}' + fence[0] + '{' + fence.length + ',}\\s*$', 'u')
  output.separate('\n\n')
  for (let i = start + 1; i < lines.length; i++) {
    let line = lines[i]!
    for (let level = 0; level < depth; level++) {
      const marker = /^ {0,3}> ?/u.exec(line)
      if (!marker) return i - 1
      line = line.slice(marker[0].length)
    }
    if (close.test(line)) return i
    if (i > start + 1) output.append('\n')
    let offset = 0
    while (offset < indent && line[offset] === ' ') offset++
    output.append(line.slice(offset))
  }
  return lines.length - 1
}

function blockText(source: string, output: Output): void {
  const lines = source.split(/\r\n?|\n/u)
  const references = new Set<string>()
  for (const line of lines) {
    const id = DEFINITION.exec(line)?.[1]
    if (id) references.add(id.toLowerCase())
  }
  let list = false
  let paragraph = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.replace(/^(?: {0,3}> ?)+/u, '')
    const fence = FENCE.exec(line)?.[1]
    if (fence) {
      i = fencedText(lines, i, fence, output)
      paragraph = false
      list = false
      continue
    }
    if (!paragraph && !list && /^(?: {4}|\t)/u.test(line)) {
      output.separate('\n\n')
      output.append(line.replace(/^(?: {4}|\t)/u, ''))
      while (/^(?: {4}|\t)/u.test(lines[i + 1] ?? '')) {
        output.append('\n')
        output.append(lines[++i]!.replace(/^(?: {4}|\t)/u, ''))
      }
      continue
    }
    const next = lines[i + 1]
    if (
      line.includes('|') &&
      next?.includes('|') &&
      cells(next).length === cells(line).length &&
      cells(next).every((cell) => /^:?-+:?$/u.test(cell.trim()))
    ) {
      const width = cells(line).length
      output.separate('\n\n')
      tableRow(line, width, output, references)
      i++
      while (lines[i + 1]?.includes('|')) tableRow(lines[++i]!, width, output, references)
      paragraph = false
      list = false
      continue
    }
    if (
      !line.trim() ||
      DEFINITION.test(line) ||
      /^ {0,3}(?:-{3,}|\*{3,}|_{3,}|=+)\s*$/u.test(line)
    ) {
      paragraph = false
      continue
    }
    const item = LIST.test(line)
    const heading = /^ {0,3}#{1,6}\s+/u.test(line)
    if (item && list) output.separate('\n')
    else if (!paragraph || heading || item) output.separate('\n\n')
    else output.separate('\n')
    list = item || (list && paragraph)
    paragraph = !heading
    const body = item
      ? line.replace(LIST, '')
      : heading
        ? line.replace(/^ {0,3}#{1,6}\s+/u, '').replace(/\s+#+\s*$/u, '')
        : line
    // A soft wrap can fall inside a link destination, emphasis or a code span. Parse
    // those lines together, so a wrapped destination never leaks into the visible text.
    let tail = body.trim()
    if (!heading) {
      const continuation = [tail]
      while (i + 1 < lines.length) {
        const following = lines[i + 1]!
        if (
          !following.trim() ||
          LIST.test(following) ||
          FENCE.test(following) ||
          /^ {0,3}(?:>|#{1,6}\s|[-=]{3,}\s*$)/u.test(following) ||
          DEFINITION.test(following)
        )
          break
        if (following.includes('|') && lines[i + 2]?.includes('|')) break
        continuation.push(following.trim())
        i++
      }
      tail = continuation.join('\n')
    }
    inline(tail, output, references)
  }
}

export function convertReply(parts: readonly string[], limit: number): ReplyText {
  const output = new Output(limit)
  try {
    for (const text of parts) {
      output.separate('\n\n')
      blockText(text, output)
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
