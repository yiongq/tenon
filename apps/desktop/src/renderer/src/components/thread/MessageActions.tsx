import { useAuiState } from '@assistant-ui/react'
import { Check, Copy, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { actOnReply, availableReply, cancelReply, textOfMessage } from '@/lib/message-text'
import { relativeTime } from '@/lib/relative-time'
import { useCoarseNow } from '@/runtime/clock'
import type { ReplyIssue, ReplyRound } from '@/lib/message-text'
import { useSessionSnapshot, useSessionStore } from '@/runtime/ChatProvider'

/**
 * The user action bar: copy, then
 * how long ago it was sent. It keeps its height whether shown or not (no jump when it appears) and
 * shows on hover or keyboard focus. The bar's own parent carries
 * the `group/msg` that the hover reads.
 *
 * Retry, edit-and-resend and branches are not here: 02 allows a retry only on the failure card
 * (§失败卡与结束原因), and edit-and-resend and the retry of other Runs wait for stage 6 (§留到后续阶段).
 */
const BAR =
  'flex h-6 items-center gap-1 font-sans transition-opacity duration-[var(--t-dur-snap)] ease-snap focus-within:opacity-100 group-hover/msg:opacity-100'

/** Copies through the page's own clipboard, which main lets only the app's document write. */
function CopyAction(props: { readonly text: string }): JSX.Element {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const label = t('message.copy')
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        data-testid="copy-message"
        aria-label={label}
        title={label}
        className="text-text-muted hover:text-text-primary"
        onClick={() => {
          navigator.clipboard.writeText(props.text).then(
            () => {
              setCopied(true)
              clearTimeout(timer.current)
              timer.current = setTimeout(() => setCopied(false), 2000)
            },
            () => undefined,
          )
        }}
      >
        {copied ? (
          <Check aria-hidden className="size-3.5" />
        ) : (
          <Copy aria-hidden className="size-3.5" />
        )}
      </Button>
      <output data-testid="copy-message-status" className="sr-only">
        {copied ? t('message.copied') : ''}
      </output>
    </>
  )
}

/** 「5 分钟前」, the full date and time on hover; ages while the window stays open. */
function SentAt(): JSX.Element {
  const { t, i18n } = useTranslation()
  const createdAt = useAuiState((s) => s.message.createdAt.getTime())
  const now = useCoarseNow()
  return (
    <time
      data-testid="message-time"
      dateTime={new Date(createdAt).toISOString()}
      title={new Date(createdAt).toLocaleString(i18n.language)}
      className="px-1 text-micro text-text-muted"
    >
      {relativeTime(createdAt, now, i18n.language, t('message.justNow'))}
    </time>
  )
}

/** Under the user's bubble, right-aligned. Hidden until hover or focus. */
export function UserActionBar(): JSX.Element | null {
  const text = useAuiState((s) => textOfMessage(s.message))
  if (text === '') return null
  return (
    <div data-testid="user-actions" className={`${BAR} mt-1 opacity-0`}>
      <CopyAction text={text} />
      <SentAt />
    </div>
  )
}

// @openai/apps-sdk-ui 0.2.2 (MIT, docs/ux/design-system/ICONS-LICENSE).
const icons = {
  Copy: 'M12.7587 2H16.2413C17.0463 1.99999 17.7106 1.99998 18.2518 2.04419C18.8139 2.09012 19.3306 2.18868 19.816 2.43597C20.5686 2.81947 21.1805 3.43139 21.564 4.18404C21.8113 4.66937 21.9099 5.18608 21.9558 5.74817C22 6.28936 22 6.95372 22 7.75868V11.2413C22 12.0463 22 12.7106 21.9558 13.2518C21.9099 13.8139 21.8113 14.3306 21.564 14.816C21.1805 15.5686 20.5686 16.1805 19.816 16.564C19.3306 16.8113 18.8139 16.9099 18.2518 16.9558C17.8906 16.9853 17.4745 16.9951 16.9984 16.9984C16.9951 17.4745 16.9853 17.8906 16.9558 18.2518C16.9099 18.8139 16.8113 19.3306 16.564 19.816C16.1805 20.5686 15.5686 21.1805 14.816 21.564C14.3306 21.8113 13.8139 21.9099 13.2518 21.9558C12.7106 22 12.0463 22 11.2413 22H7.75868C6.95372 22 6.28936 22 5.74818 21.9558C5.18608 21.9099 4.66937 21.8113 4.18404 21.564C3.43139 21.1805 2.81947 20.5686 2.43597 19.816C2.18868 19.3306 2.09012 18.8139 2.04419 18.2518C1.99998 17.7106 1.99999 17.0463 2 16.2413V12.7587C1.99999 11.9537 1.99998 11.2894 2.04419 10.7482C2.09012 10.1861 2.18868 9.66937 2.43597 9.18404C2.81947 8.43139 3.43139 7.81947 4.18404 7.43598C4.66937 7.18868 5.18608 7.09012 5.74817 7.04419C6.10939 7.01468 6.52548 7.00487 7.00162 7.00162C7.00487 6.52548 7.01468 6.10939 7.04419 5.74817C7.09012 5.18608 7.18868 4.66937 7.43598 4.18404C7.81947 3.43139 8.43139 2.81947 9.18404 2.43597C9.66937 2.18868 10.1861 2.09012 10.7482 2.04419C11.2894 1.99998 11.9537 1.99999 12.7587 2ZM9.00176 7L11.2413 7C12.0463 6.99999 12.7106 6.99998 13.2518 7.04419C13.8139 7.09012 14.3306 7.18868 14.816 7.43598C15.5686 7.81947 16.1805 8.43139 16.564 9.18404C16.8113 9.66937 16.9099 10.1861 16.9558 10.7482C17 11.2894 17 11.9537 17 12.7587V14.9982C17.4455 14.9951 17.7954 14.9864 18.089 14.9624C18.5274 14.9266 18.7516 14.8617 18.908 14.782C19.2843 14.5903 19.5903 14.2843 19.782 13.908C19.8617 13.7516 19.9266 13.5274 19.9624 13.089C19.9992 12.6389 20 12.0566 20 11.2V7.8C20 6.94342 19.9992 6.36113 19.9624 5.91104C19.9266 5.47262 19.8617 5.24842 19.782 5.09202C19.5903 4.7157 19.2843 4.40973 18.908 4.21799C18.7516 4.1383 18.5274 4.07337 18.089 4.03755C17.6389 4.00078 17.0566 4 16.2 4H12.8C11.9434 4 11.3611 4.00078 10.911 4.03755C10.4726 4.07337 10.2484 4.1383 10.092 4.21799C9.7157 4.40973 9.40973 4.7157 9.21799 5.09202C9.1383 5.24842 9.07337 5.47262 9.03755 5.91104C9.01357 6.20463 9.00489 6.55447 9.00176 7ZM5.91104 9.03755C5.47262 9.07337 5.24842 9.1383 5.09202 9.21799C4.7157 9.40973 4.40973 9.7157 4.21799 10.092C4.1383 10.2484 4.07337 10.4726 4.03755 10.911C4.00078 11.3611 4 11.9434 4 12.8V16.2C4 17.0566 4.00078 17.6389 4.03755 18.089C4.07337 18.5274 4.1383 18.7516 4.21799 18.908C4.40973 19.2843 4.7157 19.5903 5.09202 19.782C5.24842 19.8617 5.47262 19.9266 5.91104 19.9624C6.36113 19.9992 6.94342 20 7.8 20H11.2C12.0566 20 12.6389 19.9992 13.089 19.9624C13.5274 19.9266 13.7516 19.8617 13.908 19.782C14.2843 19.5903 14.5903 19.2843 14.782 18.908C14.8617 18.7516 14.9266 18.5274 14.9624 18.089C14.9992 17.6389 15 17.0566 15 16.2V12.8C15 11.9434 14.9992 11.3611 14.9624 10.911C14.9266 10.4726 14.8617 10.2484 14.782 10.092C14.5903 9.7157 14.2843 9.40973 13.908 9.21799C13.7516 9.1383 13.5274 9.07337 13.089 9.03755C12.6389 9.00078 12.0566 9 11.2 9H7.8C6.94342 9 6.36113 9.00078 5.91104 9.03755Z',
  Check:
    'M18.063 5.674a1 1 0 0 1 .263 1.39l-7.5 11a1 1 0 0 1-1.533.143l-4.5-4.5a1 1 0 1 1 1.414-1.414l3.647 3.647 6.82-10.003a1 1 0 0 1 1.39-.263Z',
  SoundOnReadOutLoudSpeaker:
    'M11.5 4.9099C11.5 4.47485 10.9828 4.24734 10.6621 4.54132L8.00147 6.98026C7.28592 7.63618 6.35049 8.00005 5.3798 8.00005C4.34162 8.00005 3.5 8.84166 3.5 9.87985V14.1202C3.5 15.1584 4.34161 16 5.3798 16C6.35049 16 7.28592 16.3639 8.00148 17.0198L10.6621 19.4588C10.9828 19.7527 11.5 19.5252 11.5 19.0902V4.9099ZM9.31068 3.06701C10.9142 1.59714 13.5 2.73463 13.5 4.9099V19.0902C13.5 21.2655 10.9142 22.403 9.31068 20.9331L6.65003 18.4941C6.30333 18.1763 5.85011 18 5.3798 18C3.23705 18 1.5 16.263 1.5 14.1202V9.87985C1.5 7.73709 3.23705 6.00005 5.3798 6.00005C5.85011 6.00005 6.30333 5.82375 6.65002 5.50595L9.31068 3.06701ZM19.8129 6.35661C20.2982 6.09309 20.9053 6.27292 21.1688 6.75829C22.0154 8.31756 22.4959 10.1042 22.4959 12C22.4959 13.8507 22.038 15.5974 21.2286 17.1301C20.9707 17.6185 20.3657 17.8053 19.8774 17.5474C19.389 17.2895 19.2022 16.6845 19.4601 16.1962C20.1212 14.9443 20.4959 13.5174 20.4959 12C20.4959 10.4457 20.1027 8.98623 19.4112 7.71258C19.1477 7.22722 19.3275 6.62013 19.8129 6.35661ZM15.7998 7.90044C16.2414 7.56875 16.8683 7.65783 17.2 8.09942C18.016 9.18588 18.5 10.5379 18.5 12C18.5 13.3126 18.1099 14.5372 17.439 15.5603C17.1361 16.0222 16.5162 16.1511 16.0544 15.8482C15.5925 15.5454 15.4636 14.9255 15.7665 14.4636C16.2302 13.7564 16.5 12.9112 16.5 12C16.5 10.9858 16.1657 10.0526 15.6008 9.30058C15.2691 8.85899 15.3582 8.23213 15.7998 7.90044Z',
}

function ActionIcon({ name }: { name: keyof typeof icons }): JSX.Element {
  return (
    <svg aria-hidden className="size-3.5" viewBox="0 0 24 24" fill="currentColor">
      <path fillRule="evenodd" clipRule="evenodd" d={icons[name]} />
    </svg>
  )
}

const ACTION =
  'text-text-muted hover:bg-alpha-2 dark:hover:bg-alpha-2 hover:text-text-primary active:bg-alpha-3 dark:active:bg-alpha-3 active:not-aria-[haspopup]:translate-y-0 focus-visible:ring-2 focus-visible:ring-border-focus motion-reduce:transition-none in-[[data-reduce-motion]]:transition-none [&[aria-pressed=true]]:text-text-accent'

// A tool call can split one reply across sibling assistant messages. Keep hover and
// keyboard focus on the earlier pieces equivalent to entering the final message.
function useRoundHover(round: ReplyRound) {
  const bar = useRef<HTMLDivElement>(null)
  const count = round.index - round.start
  useLayoutEffect(() => {
    const node = bar.current
    if (!node || round.newest || count < 2) return
    const earlier: Element[] = []
    let item = node.closest('[data-role="assistant"]')?.previousElementSibling
    while (earlier.length < count - 1 && item?.matches('[data-role="assistant"]')) {
      earlier.push(item)
      item = item.previousElementSibling
    }
    const controller = new AbortController()
    const update = () => {
      node.toggleAttribute(
        'data-round-active',
        earlier.some((part) => part.matches(':hover, :focus-within')),
      )
    }
    for (const part of earlier) {
      for (const event of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) {
        part.addEventListener(event, update, { signal: controller.signal })
      }
    }
    update()
    return () => {
      controller.abort()
      node.removeAttribute('data-round-active')
    }
  }, [count, round.newest, round.last])
  return bar
}

function ReplyButtons({ round }: { round: ReplyRound }): JSX.Element {
  const { t, i18n } = useTranslation()
  const store = useSessionStore()
  const [playing, setPlaying] = useState(false)
  const [copied, setCopied] = useState(false)
  const [issue, setIssue] = useState<ReplyIssue | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const turn = round.last
  const bar = useRoundHover(round)
  useLayoutEffect(() => {
    const stop = () => cancelReply(turn)
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      clearTimeout(timer.current)
      stop()
    }
  }, [turn])
  const act = (action: 'copy' | 'read') => {
    setIssue(null)
    if (action === 'copy') {
      clearTimeout(timer.current)
      setCopied(false)
    }
    void actOnReply(store, turn, action, i18n.language, {
      playing: setPlaying,
      failed: setIssue,
      copied: () => {
        setCopied(true)
        timer.current = setTimeout(() => setCopied(false), 1400)
      },
    })
  }
  const copy = t('message.copy')
  const read = t(playing ? 'message.stopReading' : 'message.readAloud')
  return (
    <div
      ref={bar}
      data-testid="assistant-actions"
      className={`mt-1 ml-4 flex ctl-h-nested items-center gap-0.5 font-sans transition-opacity duration-[var(--t-dur-snap)] ease-snap motion-reduce:transition-none in-[[data-reduce-motion]]:transition-none data-round-active:opacity-100 group-focus-within/msg:opacity-100 group-hover/msg:opacity-100 ${round.newest ? 'opacity-100' : 'opacity-0'}`}
    >
      <Button
        variant="ghost"
        size="icon-xs"
        data-testid="copy-message"
        aria-label={copy}
        title={copy}
        className={ACTION}
        onClick={() => act('copy')}
      >
        <ActionIcon name={copied ? 'Check' : 'Copy'} />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        data-testid="read-message"
        aria-label={read}
        title={read}
        aria-pressed={playing}
        className={ACTION}
        onClick={() => act('read')}
      >
        <ActionIcon name="SoundOnReadOutLoudSpeaker" />
      </Button>
      <output data-testid="copy-message-status" className="sr-only">
        {copied ? t('message.copied') : ''}
      </output>
      {issue &&
        createPortal(
          <div
            role="alert"
            data-testid="reply-action-error"
            className="fixed right-4 bottom-4 z-[var(--t-z-toast)] flex max-w-md items-center gap-2 rounded-md border border-text-danger bg-surface-overlay px-3 py-2 font-sans text-ui-sm text-text-primary shadow-sm"
          >
            {t(`message.${issue}`)}
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('markdown.close')}
              onClick={() => setIssue(null)}
            >
              <X aria-hidden className="size-3.5" />
            </Button>
          </div>,
          document.body,
        )}
    </div>
  )
}

export function AssistantActionBar(): JSX.Element | null {
  const id = useAuiState((s) => s.message.id)
  const snapshot = useSessionSnapshot()
  const round = availableReply(snapshot, id)
  return round ? <ReplyButtons key={id} round={round} /> : null
}
