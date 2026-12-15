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

/** Only for clicks in blank space. The 20px face sits 2px inside the 24px button.
 * Compare on the integer grid used by click events, including both ends of the 4px margin. */
export function fileMarginDistance(
  rect: { left: number; right: number; top: number; bottom: number },
  x: number,
  y: number,
): number {
  const across = Math.max(0, Math.floor(rect.left) - x, x - Math.floor(rect.right))
  const down = Math.max(0, Math.floor(rect.top) + 2 - y, y - Math.floor(rect.bottom) + 2)
  return across <= 4 && down <= 4 ? Math.hypot(across, down) : Infinity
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
