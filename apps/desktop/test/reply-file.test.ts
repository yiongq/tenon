import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../src/i18n/create-instance.js'
import { expect, it } from 'vitest'
import { resources } from '../src/i18n/resources.js'
import { fileMarginDistance, fitReplyFile, replyFile } from '../src/renderer/src/lib/reply-file.js'

// @ts-expect-error TS6142: the node test project leaves JSX to the renderer project
import { ReplyFile } from '../src/renderer/src/components/thread/ReplyFile.tsx'

it('reply-parts 验收 8、14 · 相邻路径间的两个点击点各归较近一侧，外扩止于 4px', () => {
  // Fractional edges from the two CI window sizes. MouseEvent client coordinates are integers.
  for (const [left, top] of [
    [408, 297.25],
    [408, 303.25],
    [308, 210.25],
    [308, 207.25],
  ] as const) {
    const a = { left, right: left + 74.8125, top, bottom: top + 24 }
    const b = { ...a, left: left + 78.375, right: left + 153.1875 }
    const y = Math.floor(top + 12)
    const nearA = Math.floor(a.right + 1)
    const nearB = Math.floor(b.left - 1)
    expect(fileMarginDistance(a, nearA, y)).toBeLessThan(fileMarginDistance(b, nearA, y))
    expect(fileMarginDistance(b, nearB, y)).toBeLessThan(fileMarginDistance(a, nearB, y))
    expect(fileMarginDistance(a, left - 4, y)).toBe(4)
    expect(fileMarginDistance(a, left - 5, y)).toBe(Infinity)
    expect(fileMarginDistance(a, left, Math.floor(top) - 2)).toBe(4)
    expect(fileMarginDistance(a, left, Math.floor(top) - 3)).toBe(Infinity)
  }
})

it('reply-parts 验收 8、14 · 没有宿主桥也能渲染，路径只作为菜单按钮的完整名称', async () => {
  const label = './目录/' + '字'.repeat(200) + '.ts:14'
  const i18n = await createI18n('zh-CN', () => {})
  const markup = renderToStaticMarkup(
    createElement(I18nextProvider, { i18n }, createElement(ReplyFile, { label })),
  )
  expect(markup).toContain('aria-haspopup="menu"')
  expect(markup).toContain(`aria-label="${label}"`)
  expect(markup).not.toMatch(/\b(?:href|src)=/)
})

it('reply-parts 验收 8 · 保留目录、后缀、可选前缀与正行号原文', () => {
  for (const label of [
    'src/store/index.ts:14',
    'src/store/cart.ts',
    './测试-1/a_b/.config/文档.d.ts:0001',
    'α/é.文:99999999999999999999999999999999',
    'a/0.1',
  ]) {
    expect(replyFile(label)).toEqual({ label })
  }
})

it('reply-parts 验收 8 · 排除非法段、协议、非正行号和不占满节点的代码', () => {
  for (const code of [
    '',
    'index.ts',
    './index.ts',
    'src/file',
    'src/.env',
    'src/a.',
    'a/b.c/',
    '/src/a.ts',
    'src//a.ts',
    'src/./a.ts',
    '././src/a.ts',
    '../a.ts',
    'src/../a.ts',
    'src/a.ts:0',
    'src/a.ts:000',
    'src/a.ts:',
    'src/a.ts:+1',
    'src/a.ts:-1',
    'src/a.ts:1.2',
    'src/a.ts:1:2',
    'src:1/a.ts',
    'C:/src/a.ts',
    'src\\a.ts',
    'file:///a.ts',
    'https://example.com/a.ts',
    'a/b.ts?q',
    'a/b.ts#L2',
    'src/a b.ts',
    'src/a.ts ',
    ' src/a.ts',
    'src/a.ts\n',
    'src/\ta.ts',
    'src/\0a.ts',
    'src/\u202ea.ts',
    'see src/a.ts',
    'read(src/a.ts)',
    '`src/a.ts`',
    '[src/a.ts](url)',
    '```\nsrc/a.ts\n```',
  ]) {
    expect(replyFile(code)).toBeNull()
  }
})

it('reply-parts 验收 8、14 · 以 UTF-16 码元计算 1023、1024、1025 边界', () => {
  for (const length of [1023, 1024, 1025]) {
    const suffix = '/𠀀.ts:7'
    const label = '甲'.repeat(length - suffix.length) + suffix
    expect(replyFile(label)).toEqual(length > 1024 ? null : { label })
  }
})

it('reply-parts 验收 14 · 中间省略保留完整字符及文件尾，刚好放得下时不省略', () => {
  for (const name of ['a', '文', '𠀀']) {
    const label = './src/' + name.repeat(200) + '.ts:14'
    expect(fitReplyFile(label, (s) => s.length <= label.length)).toBe(label)
    const shown = fitReplyFile(label, (s) => Array.from(s).length <= 19)
    expect(shown).toBe('./src/…' + name.repeat(6) + '.ts:14')
  }
})

it('reply-parts 验收 14 · 两份目录提供复制路径、成功及失败提示', () => {
  for (const [locale, copy, done, failed] of [
    ['en', 'Copy path', 'Copied', 'Couldn’t copy. Try again.'],
    ['zh-CN', '复制路径', '已复制', '没能复制，请再试。'],
  ] as const) {
    expect(resources[locale].common).toMatchObject({
      file: { copyPath: copy },
      message: { copied: done, copyFailed: failed },
    })
  }
})
