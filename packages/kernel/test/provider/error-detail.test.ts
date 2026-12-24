/** What an error says in the log (provider/errors.ts): never the image a vendor quoted back. */
import { describe, expect, it } from 'vitest'
import { errorDetail } from '../../src/provider/errors.js'
import { base64Of, header, image } from './wire/image-data.js'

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

  it.each(['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const)(
    'fix-image-results 验收 13: knows a %s by how it starts, with nothing before it to say so',
    (format) => {
      expect(detailOf(`"${image(format, 10, 10)}" is not valid`)).toBe(
        'Error: "[image data]" is not valid',
      )
    },
  )

  it('knows the older of the two GIF signatures as well', () => {
    const old = header('image/gif', 10, 10)
    old.write('GIF87a', 0, 'latin1')
    expect(detailOf(`${base64Of(old)} is not valid`)).toBe('Error: [image data] is not valid')
  })

  it('leaves everything else as it is, however long: an id, a hash, a path, a run of letters', () => {
    for (const plain of [
      `req_${'0123456789abcdef'.repeat(16)}`,
      `https://example.test/${'a/b.c'.repeat(60)}`,
      'm'.repeat(400),
      `sha512-${'Ab3/'.repeat(60)}==`,
    ]) {
      expect(detailOf(plain)).toBe(`Error: ${plain}`)
    }
  })

  it('takes it out before the cap, so what comes after it is still said', () => {
    const large = image('image/png', 10, 10, 4000)
    expect(detailOf(`${large} is what was wrong`)).toBe('Error: [image data] is what was wrong')
  })
})
