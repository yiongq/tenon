/**
 * A page of the walkthrough report, run the way a browser runs it, as far as its one script
 * depends on (docs/features/error-logs plan 「Open」: the answer area of the report). The tests do
 * not have a browser, a DOM library or a way to start one, so this is a small stand-in for the
 * parts of the real ones that the script leans on, and nothing more:
 *
 *  1. The page's markup is parsed into elements. Only what the report writes is understood: tags
 *     with double-quoted or bare attributes, text, and the escapes `&amp; &lt; &gt; &quot;`. The
 *     `<script>` and `<style>` blocks are cut out first (a browser reads their text as it is), and
 *     the script is run, not parsed.
 *  2. An element has `dataset` (its `data-` attributes, camel-cased: `data-generated-at` is
 *     `generatedAt`), `getElementsByTagName` (every descendant of that tag, in document order, as
 *     an array), `value` (a textarea starts with its text, an input with its `value` attribute),
 *     `checked` (an input starts as its `checked` attribute says), `textContent` (writing it
 *     replaces what is inside), `addEventListener`, `focus` and `select` (they record that they
 *     were called).
 *  3. Choosing a radio (`choose`) does what a user's click does: it checks that one, unchecks the
 *     others of the same `name`, and fires `change`. Typing into a box (`type`) sets its value and
 *     fires `input`. Setting `checked` from the script fires nothing, as in a browser.
 *  4. The script runs in a fresh `vm` context with `document`, `window.localStorage` and
 *     `window.navigator.clipboard` as the test gives them; whatever else it reaches for is not
 *     there and throws, as it would in a page that does not have it.
 *
 * What it does not do: layout, focus rules, the browser's restoring of form values (the page turns
 * that off with `autocomplete="off"`), selectors, or any markup the report does not write.
 */
import { runInNewContext } from 'node:vm'

type Listener = () => void

const UNESCAPE: ReadonlyArray<readonly [string, string]> = [
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&quot;', '"'],
  ['&amp;', '&'],
]

function unescapeText(text: string): string {
  let out = text
  for (const [from, to] of UNESCAPE) out = out.replaceAll(from, to)
  return out
}

const VOID = new Set(['meta', 'input', 'br', 'img', 'link', 'hr'])

export class FakeElement {
  readonly tag: string
  readonly attrs: Record<string, string>
  readonly parent: FakeElement | null
  readonly children: Array<FakeElement | string> = []
  readonly listeners = new Map<string, Listener[]>()
  /** The calls of `focus` and `select` that were made, in order. */
  readonly calls: string[] = []
  private current: string | null = null
  private isChecked: boolean | null = null

  constructor(tag: string, attrs: Record<string, string>, parent: FakeElement | null) {
    this.tag = tag
    this.attrs = attrs
    this.parent = parent
  }

  get dataset(): Record<string, string> {
    const out: Record<string, string> = {}
    for (const [name, value] of Object.entries(this.attrs)) {
      if (!name.startsWith('data-')) continue
      out[name.slice(5).replace(/-([a-z])/gu, (_all, letter: string) => letter.toUpperCase())] =
        value
    }
    return out
  }

  get textContent(): string {
    return this.children
      .map((child) => (typeof child === 'string' ? child : child.textContent))
      .join('')
  }

  set textContent(text: string) {
    this.children.length = 0
    this.children.push(String(text))
  }

  get value(): string {
    this.current ??= this.tag === 'textarea' ? this.textContent : (this.attrs['value'] ?? '')
    return this.current
  }

  set value(text: string) {
    this.current = String(text)
  }

  get checked(): boolean {
    this.isChecked ??= 'checked' in this.attrs
    return this.isChecked
  }

  set checked(on: boolean) {
    this.isChecked = Boolean(on)
  }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  fire(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener()
  }

  focus(): void {
    this.calls.push('focus')
  }

  select(): void {
    this.calls.push('select')
  }

  getElementsByTagName(tag: string): FakeElement[] {
    const found: FakeElement[] = []
    for (const child of this.children) {
      if (typeof child === 'string') continue
      if (child.tag === tag) found.push(child)
      found.push(...child.getElementsByTagName(tag))
    }
    return found
  }

  find(match: (element: FakeElement) => boolean): FakeElement | null {
    for (const child of this.children) {
      if (typeof child === 'string') continue
      if (match(child)) return child
      const deeper = child.find(match)
      if (deeper !== null) return deeper
    }
    return null
  }
}

/** The page's markup as elements (point 1 of the header). */
function parse(markup: string): FakeElement {
  const root = new FakeElement('#root', {}, null)
  let open = root
  const pattern =
    /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'>/=]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/giu
  for (const match of markup.matchAll(pattern)) {
    const [, closing, name, rest, text] = match
    if (text !== undefined) {
      open.children.push(unescapeText(text))
    } else if (name !== undefined && closing === '/') {
      let up: FakeElement | null = open
      while (up !== null && up.tag !== name.toLowerCase()) up = up.parent
      if (up?.parent) open = up.parent
    } else if (name !== undefined) {
      const attrs: Record<string, string> = {}
      for (const attr of (rest ?? '').matchAll(/([^\s"'>/=]+)(?:="([^"]*)")?/gu)) {
        attrs[(attr[1] ?? '').toLowerCase()] = unescapeText(attr[2] ?? '')
      }
      const element = new FakeElement(name.toLowerCase(), attrs, open)
      open.children.push(element)
      if (!VOID.has(element.tag)) open = element
    }
  }
  return root
}

export interface FakeStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** A `localStorage` that keeps strings, as the real one does; `entries` is what it holds. */
export function memoryStorage(): FakeStorage & { readonly entries: Map<string, string> } {
  const entries = new Map<string, string>()
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem(key, value) {
      entries.set(key, String(value))
    },
  }
}

export interface LoadedPage {
  readonly document: {
    getElementById(id: string): FakeElement | null
    getElementsByTagName(tag: string): FakeElement[]
  }
  /** The text of every script the page has, as it was written. */
  readonly scripts: readonly string[]
  /** The element with this id; fails the test that asks for one that is not there. */
  byId(id: string): FakeElement
  /** The fieldset of one section, by the scenario's id. */
  area(id: string): FakeElement
  /** Picks one option of a section, as a click does. */
  choose(id: string, value: 'right' | 'wrong' | 'doubt'): void
  /** Writes into the note box of a section, as typing does. */
  type(id: string, text: string): void
}

/**
 * Loads `markup` the way a browser would, running its scripts with what `env` gives them. A script
 * that throws makes `load` throw, as it would stop in the console.
 */
export function loadPage(
  markup: string,
  env: { readonly localStorage?: unknown; readonly navigator?: unknown },
): LoadedPage {
  const scripts: string[] = []
  const withoutBlocks = markup
    .replace(/<script>([\s\S]*?)<\/script>/giu, (_all, body: string) => {
      scripts.push(body)
      return ''
    })
    .replace(/<style>[\s\S]*?<\/style>/giu, '')
  const root = parse(withoutBlocks)
  const document = {
    getElementById: (id: string) => root.find((one) => one.attrs['id'] === id),
    getElementsByTagName: (tag: string) => root.getElementsByTagName(tag),
  }
  const page: LoadedPage = {
    document,
    scripts,
    byId(id) {
      const found = document.getElementById(id)
      if (found === null) throw new Error(`no element with id ${id}`)
      return found
    },
    area(id) {
      const found = root.find((one) => one.tag === 'fieldset' && one.attrs['data-answer'] === id)
      if (found === null) throw new Error(`no answer area for ${id}`)
      return found
    },
    choose(id, value) {
      const radios = page.area(id).getElementsByTagName('input')
      const picked = radios.find((radio) => radio.attrs['value'] === value)
      if (picked === undefined) throw new Error(`no option ${value} in ${id}`)
      for (const radio of radios) radio.checked = radio === picked
      picked.fire('change')
    },
    type(id, text) {
      const box = page.area(id).getElementsByTagName('textarea')[0]
      if (box === undefined) throw new Error(`no box in ${id}`)
      box.value = text
      box.fire('input')
    },
  }
  const window = {
    get localStorage(): unknown {
      return env.localStorage
    },
    navigator: env.navigator,
  }
  for (const script of scripts) runInNewContext(script, { document, window })
  return page
}
