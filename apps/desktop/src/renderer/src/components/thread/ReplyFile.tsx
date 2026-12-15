import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { fileMarginDistance, fitReplyFile } from '@/lib/reply-file'

// Keep the intrinsic width of the original even while showing a shorter string. Otherwise
// changing the displayed text can move a wrapped file back up or prevent it growing on resize.
function FileLabel({ label }: { readonly label: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(label)
  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => {
      if (el.scrollWidth <= el.clientWidth) {
        setShown(label)
        return
      }
      const context = document.createElement('canvas').getContext('2d')
      if (!context) return
      const style = getComputedStyle(el)
      context.font = `${style.fontSize} ${style.fontFamily}`
      const width = el.getBoundingClientRect().width
      setShown(fitReplyFile(label, (text) => context.measureText(text).width <= width))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    document.fonts.addEventListener('loadingdone', measure)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', measure)
    }
  }, [label])
  return (
    <span
      ref={ref}
      data-full={label}
      className="min-w-0 overflow-hidden before:invisible before:block before:h-0 before:content-[attr(data-full)]"
    >
      {shown}
    </span>
  )
}

// A caret can be on either side of a glyph. Preserve its whole advance for text selection.
function onText(x: number, y: number): boolean {
  const caret = document.caretPositionFromPoint(x, y)
  if (!(caret?.offsetNode instanceof Text)) return false
  const { offsetNode: node, offset } = caret
  const range = document.createRange()
  for (const i of [offset - 1, offset]) {
    if (!node.data[i]?.trim()) continue
    range.setStart(node, i)
    range.setEnd(node, i + 1)
    for (const rect of range.getClientRects()) {
      if (x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) return true
    }
  }
  return false
}

// Leave native hit testing intact. Only a click in unused space can be delegated. Four probes
// just inside the possible neighbours find even diagonal overlaps without scanning the thread.
function inMargin(event: MouseEvent) {
  const { target, clientX: x, clientY: y } = event
  if (!(target instanceof Element)) return
  if (!target.closest('[data-testid="thread-viewport"]')) return
  if (
    event.detail === 0 ||
    target.closest('button, a, input, textarea, select, [role="button"], [contenteditable]') ||
    !window.getSelection()?.isCollapsed
  ) {
    return
  }
  let nearest: HTMLElement | undefined
  let distance = Infinity
  for (const dx of [-5, 5]) {
    for (const dy of [-3, 3]) {
      const button = document
        .elementFromPoint(x + dx, y + dy)
        ?.closest<HTMLButtonElement>('button[data-reply-file]')
      // The column itself receives clicks in the gap above the first line of a reply.
      if (!button || !triggers.has(button) || !target.contains(button)) continue
      const d = fileMarginDistance(button.getBoundingClientRect(), x, y)
      if (d < distance) {
        nearest = button
        distance = d
      }
    }
  }
  if (nearest && !onText(x, y)) nearest.click()
}

// Only delegate to mounted file controls, never to an attribute supplied by reply markup.
const triggers = new Set<HTMLButtonElement>()
function registerTrigger(button: HTMLButtonElement) {
  triggers.add(button)
  if (triggers.size === 1) document.addEventListener('click', inMargin)
  return () => {
    triggers.delete(button)
    if (triggers.size === 0) document.removeEventListener('click', inMargin)
  }
}

/*! File, @openai/apps-sdk-ui 0.2.2, MIT.
Copyright 2025 OpenAI

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the “Software”), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
function FileIcon() {
  return (
    <svg className="size-3 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7 2a3 3 0 0 0-3 3v14a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V8.828a3 3 0 0 0-.879-2.12l-3.828-3.83A3 3 0 0 0 13.172 2H7Zm5 2H7a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9h-3a3 3 0 0 1-3-3V4Zm5.586 4H15a1 1 0 0 1-1-1V4.414L17.586 8Z"
      />
    </svg>
  )
}

const REDUCED = 'motion-reduce:animate-none! [[data-reduce-motion]_&]:animate-none!'

/** Pass the unmodified result of replyFile. Only the menu item may write to the clipboard. */
export function ReplyFile({ label }: { readonly label: string }) {
  const { t } = useTranslation()
  const [menu, setMenu] = useState(false)
  const [tip, setTip] = useState(false)
  const [notice, setNotice] = useState<'copied' | 'copyFailed' | null>(null)
  const hoverPending = useRef(false)
  const start = useRef({ x: 0, y: 0 })
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => registerTrigger(trigger.current!), [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), notice === 'copied' ? 1400 : 6000)
    return () => clearTimeout(timer)
  }, [notice])

  async function copy() {
    try {
      await navigator.clipboard.writeText(label)
      setNotice('copied')
    } catch {
      setNotice('copyFailed')
    }
  }

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        setMenu(open)
        if (open) {
          hoverPending.current = false
          setTip(false)
          setNotice(null)
        }
      }}
    >
      <Tooltip
        disableHoverablePopup={notice !== null}
        open={!menu && (tip || notice !== null)}
        onOpenChange={(open, details) => {
          // Closing a menu exposes the next line under a stationary pointer. A mouseenter
          // alone must not open that file's full path over its neighbours. Focus is immediate.
          hoverPending.current = open && details.reason === 'trigger-hover' && !menu
          if (!hoverPending.current) setTip(open)
          if (!open) setNotice(null)
        }}
      >
        <DropdownMenuTrigger
          ref={trigger}
          render={<TooltipTrigger />}
          data-reply-file=""
          aria-label={label}
          className="group/file inline-flex h-(--t-h-control-nested) w-max max-w-full min-w-6 cursor-pointer items-center align-top focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus"
          // Blink's 1px hit rectangle can overlap the next line. A path tests the actual
          // point against this button's full box, including both 2px strips around the face.
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)' }}
          onMouseMove={() => {
            if (!hoverPending.current) return
            hoverPending.current = false
            setTip(true)
          }}
          onMouseLeave={() => {
            hoverPending.current = false
          }}
          onPointerDown={(event) => {
            start.current = { x: event.clientX, y: event.clientY }
            event.preventBaseUIHandler()
          }}
          onMouseDown={(event) => event.preventBaseUIHandler()}
          onClick={(event) => {
            // Base UI normally opens on mousedown. Wait for a click so drags never open it.
            if (
              event.detail &&
              Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 4
            ) {
              event.preventBaseUIHandler()
            }
          }}
        >
          <span
            data-slot="reply-file-face"
            className="flex h-(--t-h-control-inline) w-full min-w-0 items-center gap-1 rounded-[4px] bg-alpha-2 px-1.5 font-mono text-ui-sm font-normal whitespace-nowrap text-text-primary [text-autospace:no-autospace] group-active/file:bg-alpha-3"
          >
            <FileIcon />
            <FileLabel label={label} />
          </span>
        </DropdownMenuTrigger>
        <TooltipContent
          sideOffset={6}
          className={`w-max max-w-[calc(100vw-2rem)] font-sans ${REDUCED}`}
        >
          {notice ? (
            <span role={notice === 'copied' ? 'status' : 'alert'}>{t(`message.${notice}`)}</span>
          ) : (
            <span className="max-h-[calc(var(--available-height)-12px)] min-w-0 overflow-auto font-mono wrap-anywhere">
              {label}
            </span>
          )}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        sideOffset={2}
        className={`w-[200px] rounded-[14px] font-sans ${REDUCED}`}
      >
        <DropdownMenuItem
          className="h-(--t-h-control-compact) rounded-[8px] px-2.5 whitespace-nowrap focus:bg-alpha-2"
          onClick={() => void copy()}
        >
          {t('file.copyPath')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
