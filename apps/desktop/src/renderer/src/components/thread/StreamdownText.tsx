import type { TextMessagePartComponent } from '@assistant-ui/react'
import { cjk } from '@streamdown/cjk'
import { useMemo } from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { defaultRehypePlugins, Streamdown } from 'streamdown'
import type {
  AllowElement,
  AnimateOptions,
  ControlsConfig,
  StreamdownProps,
  UrlTransform,
} from 'streamdown'
import { replyFile } from '@/lib/reply-file'
import { replyHighlight } from '@/lib/reply-highlight'
import { ReplyCode } from './ReplyCode'
import { ReplyFile } from './ReplyFile'

const DISALLOWED_ELEMENTS = ['img']
// Match main/navigation.ts EXTERNAL_SCHEMES without importing privileged main code.
const LINK_PROTOCOLS = ['https:', 'http:', 'mailto:']

type Parent = NonNullable<Parameters<AllowElement>[2]>

// Streamdown's block-level flag misses fences inside lists and quotes. The parser locates
// the opener after container markers. A closing line belongs to the source range but not
// the code body (which remark emits with one newline per line, including its last line).
function incompleteFence(node: Parent, source: string): boolean | undefined {
  const position = node.position
  const code = node.children[0]
  if (!position || code?.type !== 'element' || code.tagName !== 'code') return undefined
  const { start, end } = position
  const raw = source.slice(start.offset, end.offset)
  const opener = /^ {0,3}(`{3,}|~{3,})/u.exec(raw)?.[1]
  if (!opener) return undefined
  if (start.line === end.line || !raw.trimEnd().endsWith(opener)) return true
  const body = code.children[0]
  const lines = body?.type === 'text' ? (body.value.match(/\r\n?|\n/gu)?.length ?? 0) : 0
  return end.line - start.line <= lines
}

// Walk the sanitized tree while even blocked links still have their <a> ancestor.
// Leave all other code nodes to Streamdown, including paths nested in formatted links.
function markReplyParts(parent: Parent, source: string): void {
  for (const node of parent.children) {
    if (node.type !== 'element' || node.tagName === 'a') continue
    if (node.tagName === 'pre') {
      const incomplete = incompleteFence(node, source)
      if (incomplete !== undefined) node.properties.replyIncomplete = incomplete
      continue
    }
    if (node.tagName !== 'code') {
      markReplyParts(node, source)
      continue
    }
    const [text] = node.children
    if (node.children.length !== 1 || text?.type !== 'text') continue
    const file = replyFile(text.value)
    if (!file) continue
    node.tagName = 'reply-file'
    node.properties = file
    node.children = []
  }
}

function rehypePlugins(reply: boolean): NonNullable<StreamdownProps['rehypePlugins']> {
  const plugins: NonNullable<StreamdownProps['rehypePlugins']> = []
  for (const [name, plugin] of Object.entries(defaultRehypePlugins)) {
    if (name !== 'harden' || !Array.isArray(plugin)) {
      plugins.push(plugin)
      continue
    }
    if (reply)
      plugins.push(() => (tree: Parent, file: unknown) => markReplyParts(tree, String(file)))
    plugins.push([
      plugin[0],
      {
        allowedImagePrefixes: [],
        allowDataImages: false,
        allowedLinkPrefixes: ['*'],
        allowedProtocols: LINK_PROTOCOLS,
        imageBlockPolicy: 'remove',
        linkBlockPolicy: 'text-only',
      },
    ])
  }
  return plugins
}

const PLAIN = { plugins: { cjk }, rehypePlugins: rehypePlugins(false) }
const REPLY = {
  plugins: { cjk, code: replyHighlight },
  components: {
    pre: ReplyCode,
    'reply-file': ({ label }: Record<string, unknown>) =>
      typeof label === 'string' ? <ReplyFile label={label} /> : null,
  },
  rehypePlugins: rehypePlugins(true),
} satisfies StreamdownProps

// Harden adds protocols to a built-in list; this public transform enforces our exact list.
// Relative hrefs, including GFM footnote anchors, are intentionally dropped too.
const transformUrl: UrlTransform = (url, key) => {
  if (key !== 'href') return undefined
  try {
    return LINK_PROTOCOLS.includes(new URL(url).protocol) ? url : undefined
  } catch {
    return undefined
  }
}

/**
 * Only the code block's copy button; everything else Streamdown can put on a block (a table's
 * copy and download, a diagram's, an image's) stays off. The block's single frame and its header
 * row are styled in styles/theme.css.
 */
const CONTROLS: ControlsConfig = {
  code: { copy: true, download: false },
  table: false,
  mermaid: false,
  image: false,
}

/**
 * How text that has just arrived comes in while a reply is still being written: each character fades
 * in, a few milliseconds after the one before (Streamdown caps how far behind the stream that may
 * fall, so a fast stream never lags). Characters, not words: a Chinese sentence has no spaces to
 * split on, and Streamdown would fade it in as one piece. The keyframes, the speed and curve (design
 * tokens, not numbers here) and the off switch for reduced motion are in styles/theme.css
 * (`[data-sd-animate]`). It runs only while `isAnimating` is on, so a finished or restored message is
 * drawn whole and nothing fades on mount.
 *
 * `duration` is a ceiling, not the speed: Streamdown writes it on a new character and 0 on one already
 * on screen, and the stylesheet takes the shorter of it and the token's time. `easing` is left at
 * Streamdown's default for the same reason; the stylesheet does not read it.
 */
const ANIMATED: AnimateOptions = {
  animation: 'fadeIn',
  duration: 1000,
  sep: 'char',
  stagger: 16,
}

/**
 * Markdown as Tenon draws it, for anything that is the assistant's own writing: the reply, and the
 * open text of a thinking block. One place sets what is safe (images never render, three link
 * schemes only), so the second use cannot drift from the first.
 *
 * - `running`: the text is still arriving. New text fades in (`ANIMATED`), and Streamdown keeps the
 *   code block's copy button off.
 * - `fade` (default on): `false` turns the fade off and leaves `running` as it is. A body that mounts
 *   with text already in it (a thinking block opened while it is still being written) would
 *   otherwise fade all of that text in at once.
 * - `className`: the font, size, leading and colour of the text. Streamdown merges it with its own
 *   classes (gotcha 2 below), so a size is written as `text-[length:…]`.
 * - `mode="streaming"` splits the text into blocks, so settled blocks memoize and only the
 *   tail re-renders. MEASURED: the code-block DOM node kept one identity across 93 frames
 *   of a character-by-character stream — no unmount/remount flicker.
 * - `parseIncompleteMarkdown` repairs half-written syntax so an unclosed fence or emphasis
 *   does not flash raw punctuation.
 * - CJK parsing recognises emphasis next to Chinese punctuation and numbers. Images never render
 *   (including raw HTML and blob URLs); only three link schemes survive. CSP is a second defence.
 * - Replies use ReplyCode with on-demand highlighting and a single-block copy action.
 *   Thinking keeps Streamdown's own copy button. Both disable copying while streaming.
 * - Code blocks and tables have no height of their own (`codeBlockMaxHeight`, `tableMaxHeight` 0):
 *   they take the room their content needs and only scroll sideways, so there is never a scroll
 *   box inside the thread's own scrolling.
 *
 * TWO MEASURED GOTCHAS:
 * 1. Streamdown DROPS unknown props — a `data-testid` handed to <Streamdown> never reaches
 *    the DOM. Test hooks go on the wrapper of the caller, not on the component.
 * 2. Streamdown merges your className with tailwind-merge, which treats an arbitrary text
 *    utility carrying no type hint as a COLOUR and silently drops it when it collides with
 *    the text-colour class next to it. The `length:` hint is load-bearing; without it
 *    the font size vanishes from the rendered class list.
 */
export function Markdown(props: {
  /** Only blockRegistry.Text opts in. Thinking details keep the plain Markdown renderer. */
  readonly reply?: boolean
  readonly text: string
  readonly running: boolean
  readonly fade?: boolean
  readonly className: string
}): JSX.Element {
  const { t } = useTranslation()
  // Every string Streamdown can show with the controls left on: the code block's copy button, and
  // the dialog its link safety (on by default) puts before an external link. Blocked images are
  // removed and blocked links keep only their text, avoiding harden's untranslated indicators.
  const translations = useMemo(
    () => ({
      copyCode: t('code.copy'),
      copied: t('code.copied'),
      openExternalLink: t('markdown.openExternalLink'),
      externalLinkWarning: t('markdown.externalLinkWarning'),
      openLink: t('markdown.openLink'),
      copyLink: t('markdown.copyLink'),
      close: t('markdown.close'),
      imageNotAvailable: t('markdown.imageNotAvailable'),
    }),
    [t],
  )
  return (
    <Streamdown
      className={props.reply ? `reply-prose ${props.className}` : props.className}
      mode="streaming"
      parseIncompleteMarkdown
      animated={props.fade === false ? false : ANIMATED}
      isAnimating={props.running}
      codeBlockMaxHeight={0}
      tableMaxHeight={0}
      controls={CONTROLS}
      {...(props.reply ? REPLY : PLAIN)}
      disallowedElements={DISALLOWED_ELEMENTS}
      urlTransform={transformUrl}
      lineNumbers={false}
      translations={translations}
    >
      {props.text}
    </Streamdown>
  )
}

/**
 * The one real entry in the block registry. This is NOT a markdown special case: `text` is
 * one registered block type whose renderer happens to render markdown (`Markdown`, in the
 * assistant's serif).
 */
export const StreamdownText: TextMessagePartComponent = ({ text, status }): JSX.Element => (
  <div data-testid="assistant-text" data-streaming={status.type === 'running'}>
    <Markdown
      reply
      text={text}
      running={status.type === 'running'}
      className="font-serif text-[length:var(--t-size-body)] leading-[var(--t-leading-body)] text-text-primary"
    />
  </div>
)
