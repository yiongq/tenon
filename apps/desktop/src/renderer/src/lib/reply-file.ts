/** The caller supplies one complete inline code node from reply prose, outside links. */
export function replyFile(inlineCode: string): { label: string } | null {
  if (inlineCode.length > 1024) return null
  const path = inlineCode.replace(/^\.\//, '').replace(/:0*[1-9][0-9]*$/, '')
  const parts = path.split('/')
  if (parts.length < 2) return null
  for (const part of parts) {
    if (part === '.' || part === '..' || !/^[\p{L}\p{Nd}._-]+$/u.test(part)) return null
  }
  const file = parts.at(-1)!
  const dot = file.lastIndexOf('.')
  if (dot <= 0 || dot === file.length - 1) return null
  return { label: inlineCode }
}

/** Fit the display only. Keep about a third for the start and the rest for the file and line. */
export function fitReplyFile(label: string, fits: (text: string) => boolean): string {
  if (fits(label)) return label
  const chars = Array.from(new Intl.Segmenter().segment(label), (part) => part.segment)
  let low = 2
  let high = chars.length - 1
  let result = chars[0] + '…' + chars.at(-1)
  while (low <= high) {
    const count = Math.floor((low + high) / 2)
    const start = Math.ceil(count / 3)
    const candidate = chars.slice(0, start).join('') + '…' + chars.slice(start - count).join('')
    if (fits(candidate)) {
      result = candidate
      low = count + 1
    } else {
      high = count - 1
    }
  }
  return result
}
