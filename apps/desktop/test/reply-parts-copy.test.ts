import { expect, it } from 'vitest'
import en from '../src/i18n/locales/en/common.json' with { type: 'json' }
import zh from '../src/i18n/locales/zh-CN/common.json' with { type: 'json' }

// Read both bundles directly so a fallback cannot mask a missing translation.
it('reply-parts 验收 7、14: code, link, file and action labels in both catalogues', () => {
  expect(zh).toMatchObject({
    code: { view: '查看代码', copy: '复制代码', copied: '已复制', notAvailable: '暂未开放' },
    markdown: {
      openExternalLink: '打开这个链接？',
      externalLinkWarning: '它会在浏览器里打开，离开 Tenon。',
      copyLink: '复制链接',
      openLink: '打开链接',
      close: '关闭',
    },
    file: { copyPath: '复制路径' },
    message: { copy: '复制', copied: '已复制', readAloud: '朗读', stopReading: '停止朗读' },
  })
  expect(en).toMatchObject({
    code: {
      view: 'View code',
      copy: 'Copy code',
      copied: 'Copied',
      notAvailable: 'Not available yet',
    },
    markdown: {
      openExternalLink: 'Open this link?',
      externalLinkWarning: 'It opens in your browser, outside Tenon.',
      copyLink: 'Copy link',
      openLink: 'Open link',
      close: 'Close',
    },
    file: { copyPath: 'Copy path' },
    message: {
      copy: 'Copy',
      copied: 'Copied',
      readAloud: 'Read aloud',
      stopReading: 'Stop reading',
    },
  })
})

it('reply-parts 验收 12、14: distinct copy, timeout, voice and length errors in both catalogues', () => {
  expect(zh.message).toMatchObject({
    copyFailed: '没能复制，请再试。',
    copyTooLong: '回复太长，无法整条复制。请选中需要的文字复制。',
    extractTimeout: '处理回复超时，请重试。',
    noLocalVoice: '本机没有可用的语音。',
    speechTooLong: '回复太长，无法朗读。',
    speechFailed: '朗读失败，请再试。',
  })
  expect(en.message).toMatchObject({
    copyFailed: 'Couldn’t copy. Try again.',
    copyTooLong: 'Reply too long to copy in full. Select the text you need and copy it.',
    extractTimeout: 'Processing the reply timed out. Try again.',
    noLocalVoice: 'No local voice available.',
    speechTooLong: 'Reply too long to read aloud.',
    speechFailed: 'Couldn’t read aloud. Try again.',
  })
})
