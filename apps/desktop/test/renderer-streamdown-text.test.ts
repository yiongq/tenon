import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { createI18n } from '../src/i18n/create-instance.js'
import { convertReply } from '../src/renderer/src/lib/reply-speech.js'
// A literal specifier, so that `vitest related` reaches this file; the test project sets no `--jsx`,
// so the type check does not resolve a .tsx module (as in session-basics-error-views.test.ts).
// @ts-expect-error TS6142: the module is only rendered, never type-checked from here
import { Markdown, StreamdownText } from '../src/renderer/src/components/thread/StreamdownText.tsx'

let i18n: Awaited<ReturnType<typeof createI18n>>

beforeAll(async () => {
  i18n = await createI18n('zh-CN', () => {})
})

async function render(text: string, running = false): Promise<string> {
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(StreamdownText, {
        type: 'text',
        text,
        status: running ? { type: 'running' } : { type: 'complete' },
      }),
    ),
  )
}

describe('assistant Markdown', () => {
  it.each([
    '![x](https://evil.example/p.png?d=secret)',
    '![x](data:image/png;base64,iVBORw0KGgo=)',
    '![x](blob:https://evil.example/id)',
    '<img src="https://evil.example/p.png?d=secret" alt="x">',
  ])('复现：图片不产生图片元素或预加载，也不显示库的英文拦截提示：%s', async (text) => {
    const markup = await render(text)
    expect(markup).not.toMatch(/<img\b/)
    expect(markup).not.toContain('as="image"')
    expect(markup).not.toContain('Image blocked')
    expect(markup).not.toContain('Image not available')
  })

  it.each([
    'javascript:alert%281%29',
    'data:text/html,hello',
    'file:///tmp/secret',
    'tel:1234',
    'irc://evil.example',
    'ircs://evil.example',
    'xmpp:user@evil.example',
    'blob:https://evil.example/id',
    'streamdown:custom',
  ])('复现：不允许的链接协议不产生可点击的 href：%s', async (url) => {
    const markup = await render(`[link](${url})`)
    expect(markup).not.toMatch(/<a\b[^>]*\bhref=/)
    expect(markup).not.toMatch(/<button\b[^>]*data-streamdown="link"/)
    expect(markup).not.toContain('[blocked]')
    expect(markup).toContain('link')
  })

  it.each(['https://example.com/path', 'http://example.com/path', 'mailto:a@example.com'])(
    '复现：允许的三种协议保留可点击链接：%s',
    async (url) => {
      // Link safety renders a button that opens its confirmation dialog, not a naked href.
      expect(await render(`[link](${url})`)).toMatch(
        /<button\b[^>]*data-streamdown="link"[^>]*>link<\/button>/,
      )
    },
  )

  it.each([
    ['**注意：**这一步', '注意：'],
    ['结果为**42%**左右', '42%'],
    ['**“引号里的加粗”**', '“引号里的加粗”'],
    ['**结果：**42%', '结果：'],
  ])('复现：中文标点与数字旁的加粗生成加粗元素，不露星号：%s', async (text, strong) => {
    const markup = await render(text)
    expect(markup).toMatch(
      new RegExp(`<span\\b[^>]*data-streamdown="strong"[^>]*>${strong}</span>`),
    )
    expect(markup.replace(/<[^>]*>/g, '')).not.toContain('**')
  })

  it('复现：流式半截中文加粗不露星号', async () => {
    const markup = await render('**注意：', true)
    expect(markup).toContain('data-streaming="true"')
    // While it streams each character is a span of its own (it fades in), so read the bold text
    // through the tags.
    const strong = /<span\b[^>]*data-streamdown="strong"[^>]*>(.*)<\/span><\/p>/.exec(markup)
    expect(strong?.[1]?.replace(/<[^>]*>/g, '')).toBe('注意：')
    expect(markup.replace(/<[^>]*>/g, '')).not.toContain('**')
  })
})

describe('new text fades in only while the reply is being written', () => {
  const FADE = /\bdata-sd-animate=/

  it('流式中到的字逐个带淡入标记，字符不丢、不重', async () => {
    const markup = await render('Hello 你好 **bold**', true)
    expect(markup).toMatch(FADE)
    expect(markup.replace(/<[^>]*>/g, '')).toBe('Hello 你好 bold')
  })

  it('写完或还原回来的消息整段直接画出，不带淡入标记', async () => {
    const markup = await render('Hello 你好 **bold**\n\n- a\n- b')
    expect(markup).not.toMatch(FADE)
    expect(markup).not.toContain('data-sd-animated')
  })

  it('fade 关掉时，写着的文字也不带淡入标记（思考块打开时里面已经有字）', async () => {
    const draw = (fade: boolean): string =>
      renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n },
          createElement(Markdown, { text: 'Hello 你好', running: true, fade, className: '' }),
        ),
      )
    expect(draw(true)).toMatch(FADE)
    const still = draw(false)
    expect(still).not.toMatch(FADE)
    expect(still.replace(/<[^>]*>/g, '')).toBe('Hello 你好')
  })

  it('代码块不拆成逐字的 span（它整块进来）', async () => {
    const markup = await render('```ts\nconst a = 1\n```', true)
    expect(markup).toContain('data-streamdown="code-block"')
    expect(markup).toContain('const a = 1')
  })
})

describe('code blocks and tables have no height of their own', () => {
  it('长代码块与长表格都不带 max-height，也不在框内竖向滚动', async () => {
    const code = `\`\`\`ts\n${Array.from({ length: 80 }, (_, i) => `const a${String(i)} = ${String(i)}`).join('\n')}\n\`\`\``
    const table = `| A | B |\n| - | - |\n${Array.from({ length: 40 }, (_, i) => `| ${String(i)} | x |`).join('\n')}`
    for (const markup of [await render(code), await render(`${code}\n\n${table}`, true)]) {
      expect(markup).not.toMatch(/max-height/i)
      // The code body's own vertical scroll is what a height would have switched on.
      const body = /<div\b[^>]*data-streamdown="code-block-body"/.exec(markup)?.[0] ?? ''
      expect(body).not.toBe('')
      expect(body).not.toContain('overflow-y-auto')
    }
  })
})

it('reply-parts 验收 7: only the reply opts in, both Markdown contexts keep link confirmation and reject relative links and images', async () => {
  const text =
    '[safe](https://example.com) [relative](./file.txt) ![image](https://example.com/a.png)'
  const reply = await render(text)
  const thinking = renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(Markdown, { text, className: '', running: false, fade: false }),
    ),
  )
  expect(reply).toContain('reply-prose')
  expect(thinking).not.toContain('reply-prose')
  for (const markup of [reply, thinking]) {
    expect(markup).toMatch(/<button\b[^>]*data-streamdown="link"[^>]*>safe<\/button>/)
    expect(markup).toContain('relative')
    expect(markup.match(/<button\b[^>]*data-streamdown="link"/g)).toHaveLength(1)
    expect(markup).not.toMatch(/<a\b[^>]*\bhref=|<img\b|as="image"/)
  }
})

it.each([false, true])(
  'reply-parts 验收 7: mixed links keep only the three confirmation buttons and never request images (streaming=%s)',
  async (running) => {
    const markup = await render(
      [
        '[web](https://example.invalid/guide) [plain](http://example.invalid/) [mail](mailto:a@example.invalid)',
        '[local](/docs) [parent](../guide) [anchor](#title) [relative](//example.invalid)',
        '[other](tel:1234) ![image](https://example.invalid/image.png)',
      ].join('\n\n'),
      running,
    )
    const links = [
      ...markup.matchAll(/<button\b[^>]*data-streamdown="link"[^>]*>(.*?)<\/button>/gs),
    ]
    expect(links.map((match) => match[1]!.replace(/<[^>]*>/g, ''))).toEqual([
      'web',
      'plain',
      'mail',
    ])
    expect(markup).not.toMatch(/<a\b[^>]*\bhref=|<img\b|as="image"/)
  },
)

it.each([
  [
    'en',
    'Open this link?',
    'It opens in your browser, outside Tenon.',
    'Copy link',
    'Open link',
    'Close',
  ],
  ['zh-CN', '打开这个链接？', '它会在浏览器里打开，离开 Tenon。', '复制链接', '打开链接', '关闭'],
])(
  'reply-parts 验收 7、14: the confirmation has its own complete copy in %s',
  (locale, title, warning, copy, open, close) => {
    // Read each catalogue directly: a missing key must not pass via the English fallback.
    expect(i18n.getResource(locale!, 'common', 'markdown')).toMatchObject({
      openExternalLink: title,
      externalLinkWarning: warning,
      copyLink: copy,
      openLink: open,
      close,
    })
  },
)

it('reply-parts 验收 3、7、8、11: only replies enhance fenced code and standalone paths, preserving link labels and source text', async () => {
  const path = './src/' + '文'.repeat(200) + '.ts:42'
  const code = '  const file = "src/example.ts"  '
  const text = [
    '**See** `' + path + '` and [**`docs/read.md`**](https://example.invalid/hidden).',
    '- `a + b`\n- [`src/blocked.ts`](./relative)',
    '```ts\n' + code + '\n```',
    '| A | B |\n| - | - |\n| 1 | 2 |',
  ].join('\n\n')
  const reply = await render(text)
  expect(reply.match(/data-reply-file=/g)).toHaveLength(1)
  expect(reply).toContain(`aria-label="${path}"`)
  expect(reply).toMatch(/data-streamdown="link"[^>]*>.*?docs\/read\.md.*?<\/button>/)
  expect(reply).toContain('data-streamdown="inline-code">a + b</code>')
  expect(reply.match(/data-streamdown="code-block"/g)).toHaveLength(1)
  expect(reply).toContain('aria-label="查看代码"')
  expect(reply).toContain('<code>  const file = &quot;src/example.ts&quot;  \n</code>')
  const thinking = renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(Markdown, { text, className: '', running: false, fade: false }),
    ),
  )
  expect(thinking).not.toMatch(/data-reply-file=|aria-label="查看代码"/)
  expect(thinking).toContain(path)
  expect(thinking).toContain('data-streamdown="code-block"')
  expect(convertReply([text], 262144)).toEqual({
    ok: true,
    text: `See ${path} and docs/read.md.\n\na + b\nsrc/blocked.ts\n\n${code}\n\nA\tB\n1\t2`,
  })
})

it.each([
  ['quote', '> ```ts\n> const n = 1', '\n> ```'],
  ['list', '- ~~~ts\n  const n = 1', '\n  ~~~'],
  ['nested', '> - ````ts\n>   const n = 1\n>   ```', '\n>   ````'],
])('reply-parts 验收 5、6 复现：%s 内的围栏闭合前只画原文', async (_, partial, close) => {
  const open = await render(partial!, true)
  expect(open).toContain('data-language="ts"')
  expect(open).toContain('data-incomplete="true"')
  expect(open).toContain('const n = 1')
  const closed = await render(partial! + close!, true)
  expect(closed).toContain('data-language="ts"')
  expect(closed).not.toContain('data-incomplete="true"')
})

it('reply-parts 验收 11 复现：标题含未配对括号的链接、列表围栏和正文共用解析规则', async () => {
  const text = [
    '[manual](https://example.invalid/help "What (now")',
    '- ```ts\n  const x = 1\n    return x\n  ```\n- **next**',
  ].join('\n\n')
  const reply = await render(text)
  expect(reply).toContain('>manual</button>')
  expect(reply).toContain('<code>const x = 1\n  return x\n</code>')
  expect(convertReply([text], 262144)).toEqual({
    ok: true,
    text: 'manual\n\nconst x = 1\n  return x\nnext',
  })
})
