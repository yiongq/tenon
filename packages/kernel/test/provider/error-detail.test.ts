/** What an error says in the log (provider/errors.ts): never the image a vendor quoted back. */
import { describe, expect, it } from 'vitest'
import { errorDetail } from '../../src/provider/errors.js'
import { image } from './wire/image-data.js'

const detailOf = (message: string): string => errorDetail([new Error(message)], (text) => text)

describe('errorDetail', () => {
  it('fix-image-results 验收 13: takes out image data, however short, and keeps the words around it', () => {
    const small = image('image/png', 10, 10)
    const large = image('image/png', 10, 10, 4000)
    expect(detailOf(`bad part data:image/png;base64,${small} at 3`)).toBe(
      'Error: bad part [image data] at 3',
    )
    expect(detailOf(`{"media_type":"image/png","data":"${large}"} is not valid`)).toBe(
      'Error: {"media_type":"image/png","data":"[image data]"} is not valid',
    )
  })

  it('leaves an id, a hash and a path as they are', () => {
    const plain = `req_${'0123456789abcdef'.repeat(8)} https://example.test/${'a/b.c'.repeat(60)}`
    expect(detailOf(plain)).toBe(`Error: ${plain}`)
  })

  it('takes it out before the cap, so what comes after it is still said', () => {
    const large = image('image/png', 10, 10, 4000)
    expect(detailOf(`${large} is what was wrong`)).toBe('Error: [image data] is what was wrong')
  })
})
