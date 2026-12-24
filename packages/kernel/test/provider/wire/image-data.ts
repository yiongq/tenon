/**
 * Image files for the encoder tests, as base64: just enough of each format for its size to be read.
 * Not a test file itself (see fixtures.ts).
 */
export type Format = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'

const text = (value: string): Buffer => Buffer.from(value, 'latin1')
const be = (value: number, bytes: number): Buffer => {
  const out = Buffer.alloc(bytes)
  out.writeUIntBE(value, 0, bytes)
  return out
}
const le = (value: number, bytes: number): Buffer => {
  const out = Buffer.alloc(bytes)
  out.writeUIntLE(value, 0, bytes)
  return out
}

/** The bytes up to and including the size, so one byte less no longer holds it. */
export function header(format: Format, width: number, height: number): Buffer {
  switch (format) {
    case 'image/png':
      return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        be(13, 4),
        text('IHDR'),
        be(width, 4),
        be(height, 4),
      ])
    case 'image/gif':
      return Buffer.concat([text('GIF89a'), le(width, 2), le(height, 2)])
    case 'image/jpeg':
      // An APP0 segment and a table first: the size is not at a fixed place in this format.
      return Buffer.concat([
        Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        be(16, 2),
        Buffer.alloc(14),
        Buffer.from([0xff, 0xff, 0xdb]),
        be(67, 2),
        Buffer.alloc(65),
        Buffer.from([0xff, 0xc2]),
        be(17, 2),
        Buffer.from([8]),
        be(height, 2),
        be(width, 2),
      ])
    case 'image/webp':
      return webp('VP8X', width, height)
  }
}

export function webp(chunk: 'VP8 ' | 'VP8L' | 'VP8X', width: number, height: number): Buffer {
  const start = Buffer.concat([text('RIFF'), le(100, 4), text('WEBP'), text(chunk), le(50, 4)])
  if (chunk === 'VP8X') {
    return Buffer.concat([start, Buffer.alloc(4), le(width - 1, 3), le(height - 1, 3)])
  }
  if (chunk === 'VP8L') {
    return Buffer.concat([start, Buffer.from([0x2f]), le((width - 1) | ((height - 1) << 14), 4)])
  }
  return Buffer.concat([
    start,
    Buffer.from([0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a]),
    // The two top bits of each are a scale, not part of the size.
    le(width | 0x4000, 2),
    le(height | 0x8000, 2),
  ])
}

/** Those bytes as base64, filled up so that none of it is padding. */
export function base64Of(bytes: Buffer): string {
  return Buffer.concat([bytes, Buffer.alloc((3 - (bytes.length % 3)) % 3)]).toString('base64')
}

/** An image of that size; `chars`, a multiple of 4, is how long its base64 is. */
export function image(format: Format, width: number, height: number, chars?: number): string {
  const whole = base64Of(header(format, width, height))
  return chars === undefined ? whole : whole + 'A'.repeat(chars - whole.length)
}
