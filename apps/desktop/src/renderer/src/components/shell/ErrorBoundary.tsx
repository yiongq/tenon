import { Component, useEffect, useRef } from 'react'
import type { JSX, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

/**
 * The two layers of the error view (session-basics §渲染端 「错误边界」): the message area's, keyed by
 * the session on screen, and the window's. A boundary says nothing in the log: `createRoot`'s
 * `onCaughtError` (main.tsx) writes the one line for each error it takes. `onCatch` is for whoever
 * has to know it did (the e2e render-throw switch).
 */
export class ErrorBoundary extends Component<
  {
    readonly fallback: ReactNode
    readonly onCatch?: () => void
    readonly children: ReactNode
  },
  { readonly failed: boolean }
> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override componentDidCatch(): void {
    this.props.onCatch?.()
  }

  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * The heading of an error view. The view usually replaces what had the keyboard (the input the user
 * had just sent from), so the heading takes it when the view is drawn: the keyboard and a screen
 * reader are where the error is, and the buttons are one Tab away. The heading rather than a button,
 * because a stray key must not press the one that reloads.
 */
function Heading(props: { readonly testId: string; readonly children: ReactNode }): JSX.Element {
  const heading = useRef<HTMLParagraphElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <p
      ref={heading}
      tabIndex={-1}
      data-testid={props.testId}
      className="font-sans text-h2 font-semibold text-text-primary outline-none"
    >
      {props.children}
    </p>
  )
}

/**
 * The message area's view: the sidebar is still there. 「重新载入」 goes through the leave question
 * (a task may be running) and opens this session again by its id; 「回到列表」 opens the all-sessions
 * page and stops nothing.
 */
export function MessageAreaError(props: {
  readonly onReload: () => void
  readonly onList: () => void
}): JSX.Element {
  const { t } = useTranslation()
  return (
    <div
      data-testid="error-message"
      role="alert"
      className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center"
    >
      <Heading testId="error-message-title">{t('boundary.message.title')}</Heading>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          data-testid="error-message-reload"
          onClick={props.onReload}
          className="font-sans text-ui"
        >
          {t('boundary.message.reload')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          data-testid="error-message-list"
          onClick={props.onList}
          className="font-sans text-ui"
        >
          {t('boundary.message.list')}
        </Button>
      </div>
    </div>
  )
}

/**
 * The window's view, in place of everything. Reloading stops the running task (main aborts a Run whose
 * window loaded a new document), so the sentence says so; no box asks again. The title bar of the
 * window is hidden-inset on macOS, where only an `app-drag` element moves it (the sidebar and the top
 * bar carry it, and are not drawn now), so the view has a band of it above its content; the button is
 * not in the band.
 */
export function WindowError(): JSX.Element {
  const { t } = useTranslation()
  return (
    <div
      data-testid="error-window"
      role="alert"
      className="flex h-screen w-screen flex-col bg-surface-0 text-center"
    >
      <div className="app-drag ctl-h-lg shrink-0" />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6">
        <Heading testId="error-window-title">{t('boundary.window.title')}</Heading>
        <p className="font-sans text-ui text-text-muted">{t('boundary.window.note')}</p>
        <Button
          size="sm"
          data-testid="error-window-reload"
          onClick={() => window.location.reload()}
          className="font-sans text-ui"
        >
          {t('boundary.window.reload')}
        </Button>
      </div>
    </div>
  )
}
