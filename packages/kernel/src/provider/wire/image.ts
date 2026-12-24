/**
 * Images in tool results (fix-image-results). A connector hands back whatever it likes, the result
 * stays in the history, and a vendor that refuses one image refuses the whole request: so what no
 * request can carry is left out while encoding, with a note in its place, and never thrown on.
 *
 * Decided here and not when the result is stored, because the model can change between requests.
 */
import { MODEL_NOTES, fill } from '../../prompts/index.js'
import type { ModelInfo } from '../types.js'
import type { ImageContentBlock } from './shared.js'

type ImageMediaType = ImageContentBlock['mediaType']

export interface ImageLimits {
  readonly mediaTypes: readonly ImageMediaType[]
  /** One image. */
  readonly maxBase64Chars: number
  /** Pixels; neither the width nor the height may be over it. */
  readonly maxEdge: number
  /** One request. */
  readonly maxCount: (model: ModelInfo) => number
  /** The base64 of every image of one request together. */
  readonly maxTotalChars: number
  /** With more than `after` images in a request, no edge of any of them may be over `maxEdge`. */
  readonly crowded?: { readonly after: number; readonly maxEdge: number }
}

/**
 * Zhipu's published limits (evidence.md E2): its two rows are the only ones on this wire that see
 * images. 「5M」 does not say of what, so it is read as the stricter one, the base64.
 */
export const OPENAI_IMAGE_LIMITS: ImageLimits = {
  mediaTypes: ['image/png', 'image/jpeg'],
  maxBase64Chars: 5_000_000,
  maxEdge: 6000,
  maxCount: () => 50,
  maxTotalChars: 100_000_000,
}

/** The Messages API's published limits (evidence.md E3); the total leaves room below its 128 MB. */
export const ANTHROPIC_IMAGE_LIMITS: ImageLimits = {
  mediaTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
  maxBase64Chars: 10_000_000,
  maxEdge: 8000,
  maxCount: (model) => (model.contextLimit <= 200_000 ? 100 : 600),
  maxTotalChars: 100_000_000,
  crowded: { after: 20, maxEdge: 3000 },
}

export type ImageRefusal =
  | 'no-vision'
  | 'unreadable'
  | 'format'
  | 'too-large'
  | 'failed-result'
  | 'too-many'

export type ImageVerdict =
  | { readonly send: true; readonly mediaType: ImageMediaType }
  | { readonly send: false; readonly reason: ImageRefusal; readonly note: string }

export interface ImageGate {
  judge(block: ImageContentBlock, q: { readonly failedResult: boolean }): ImageVerdict
}

/**
 * One per request, asked about its images in the order they appear. An answer depends on the image,
 * the model and the images before it, never on a later one: what a request already carried is
 * carried the same way by the next (02 §前缀纪律 4, 不变量 8).
 *
 * `failedResult` is for a wire that takes only text in a result marked as failed (evidence.md E5).
 */
export function createImageGate(model: ModelInfo, limits: ImageLimits): ImageGate {
  let count = 0
  let totalChars = 0
  let longestEdge = 0
  return {
    judge(block, { failedResult }) {
      if (!model.supportsVision) return refuse('no-vision')
      const read = readImage(block.data)
      if (read === null) return refuse('unreadable')
      if (!limits.mediaTypes.includes(read.mediaType)) {
        return refuse('format', { format: read.mediaType })
      }
      const chars = block.data.length
      const edge = Math.max(read.width, read.height)
      if (chars > limits.maxBase64Chars || edge > limits.maxEdge) {
        return refuse('too-large', {
          width: String(read.width),
          height: String(read.height),
          chars: String(chars),
        })
      }
      if (failedResult) return refuse('failed-result')
      const { crowded } = limits
      if (
        count >= limits.maxCount(model) ||
        totalChars + chars > limits.maxTotalChars ||
        (crowded !== undefined &&
          count >= crowded.after &&
          Math.max(edge, longestEdge) > crowded.maxEdge)
      ) {
        return refuse('too-many')
      }
      count += 1
      totalChars += chars
      longestEdge = Math.max(longestEdge, edge)
      return { send: true, mediaType: read.mediaType }
    },
  }
}

function refuse(
  reason: ImageRefusal,
  slots: Readonly<Record<string, string>> = {},
): Extract<ImageVerdict, { send: false }> {
  return { send: false, reason, note: fill(MODEL_NOTES.image.notSent[reason], slots) }
}

export interface ReadImage {
  readonly mediaType: ImageMediaType
  readonly width: number
  readonly height: number
}

/**
 * The type and size an image's own first bytes give, or null: not one of the four formats, cut off
 * before its size, a size of nothing, or not standard base64. What the connector said it was is not
 * asked. Only the bytes on the way to the size are decoded.
 */
export function readImage(data: string): ReadImage | null {
  if (data.length === 0 || data.length % 4 !== 0 || !BASE64.test(data)) return null
  const at = byteReader(data)
  const read = readPng(at) ?? readJpeg(at) ?? readGif(at) ?? readWebp(at)
  return read === null || read.width < 1 || read.height < 1 ? null : read
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const SEXTETS: ReadonlyMap<string, number> = new Map([...ALPHABET].map((char, i) => [char, i]))

/** The byte at an offset, NaN past the end: a comparison with NaN fails, and so does a size of it. */
type ByteAt = (offset: number) => number

function byteReader(data: string): ByteAt {
  const sextet = (index: number): number => SEXTETS.get(data[index] ?? '') ?? Number.NaN
  return (offset) => {
    const group = Math.floor(offset / 3) * 4
    const place = offset % 3
    const high = sextet(group + place)
    const low = sextet(group + place + 1)
    if (Number.isNaN(high) || Number.isNaN(low)) return Number.NaN
    return ((high << (2 + place * 2)) | (low >> (4 - place * 2))) & 0xff
  }
}

function isAt(at: ByteAt, offset: number, bytes: readonly number[]): boolean {
  return bytes.every((byte, i) => at(offset + i) === byte)
}

const ascii = (value: string): readonly number[] => [...value].map((char) => char.charCodeAt(0))

/** Arithmetic and not shifts, which would turn NaN into 0 and a missing byte into a real size. */
function bigEndian(at: ByteAt, offset: number, bytes: number): number {
  let value = 0
  for (let i = 0; i < bytes; i += 1) value = value * 256 + at(offset + i)
  return value
}

function littleEndian(at: ByteAt, offset: number, bytes: number): number {
  let value = 0
  for (let i = bytes - 1; i >= 0; i -= 1) value = value * 256 + at(offset + i)
  return value
}

function sized(mediaType: ImageMediaType, width: number, height: number): ReadImage | null {
  return Number.isNaN(width) || Number.isNaN(height) ? null : { mediaType, width, height }
}

const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function readPng(at: ByteAt): ReadImage | null {
  if (!isAt(at, 0, PNG_START) || !isAt(at, 12, ascii('IHDR'))) return null
  return sized('image/png', bigEndian(at, 16, 4), bigEndian(at, 20, 4))
}

function readGif(at: ByteAt): ReadImage | null {
  if (!isAt(at, 0, ascii('GIF87a')) && !isAt(at, 0, ascii('GIF89a'))) return null
  return sized('image/gif', littleEndian(at, 6, 2), littleEndian(at, 8, 2))
}

/**
 * How many markers and bytes of padding a JPEG may have before its size: far past any real one (a
 * colour profile is at most 255 segments), and what keeps a made-up one from being read to its end
 * for every request.
 */
const JPEG_STEPS = 10_000

/** The size is in the frame header, after segments whose number and length only they themselves say. */
function readJpeg(at: ByteAt): ReadImage | null {
  if (!isAt(at, 0, [0xff, 0xd8])) return null
  let offset = 2
  for (let step = 0; step < JPEG_STEPS; step += 1) {
    if (at(offset) !== 0xff) return null
    const marker = at(offset + 1)
    if (marker === 0xff) {
      offset += 1
      continue
    }
    if (isBareMarker(marker)) {
      offset += 2
      continue
    }
    // The picture data or the end, and no frame header before it.
    if (Number.isNaN(marker) || marker === 0xda || marker === 0xd9) return null
    if (isFrameHeader(marker)) {
      return sized('image/jpeg', bigEndian(at, offset + 7, 2), bigEndian(at, offset + 5, 2))
    }
    const length = bigEndian(at, offset + 2, 2)
    if (Number.isNaN(length) || length < 2) return null
    offset += 2 + length
  }
  return null
}

/** TEM and the restart markers: nothing follows them, not even a length. */
function isBareMarker(marker: number): boolean {
  return marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)
}

/** SOF0–SOF15, without the three markers in that range that are something else. */
function isFrameHeader(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
}

function readWebp(at: ByteAt): ReadImage | null {
  if (!isAt(at, 0, ascii('RIFF')) || !isAt(at, 8, ascii('WEBP'))) return null
  if (isAt(at, 12, ascii('VP8X'))) {
    return sized('image/webp', littleEndian(at, 24, 3) + 1, littleEndian(at, 27, 3) + 1)
  }
  if (isAt(at, 12, ascii('VP8L')) && at(20) === 0x2f) {
    const bits = littleEndian(at, 21, 4)
    return sized('image/webp', (bits % 2 ** 14) + 1, (Math.floor(bits / 2 ** 14) % 2 ** 14) + 1)
  }
  if (isAt(at, 12, ascii('VP8 ')) && isAt(at, 23, [0x9d, 0x01, 0x2a])) {
    return sized('image/webp', littleEndian(at, 26, 2) % 2 ** 14, littleEndian(at, 28, 2) % 2 ** 14)
  }
  return null
}
