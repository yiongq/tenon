import { SnapshotProvider } from './runtime/SnapshotProvider'
import {
  chatEvent,
  chatEventSchema,
  chatNew,
  chatStop,
  configGet,
  configSet,
  invokeRoute,
  sessionLatest,
  sessionMessages,
} from '@tenon-app/contracts'
import type { Config, LocaleSetting, MessageRowContract } from '@tenon-app/contracts'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { AppShell } from './components/shell/AppShell'
import { DeleteSessionsDialog } from './components/shell/DeleteSessionsDialog'
import { ErrorBoundary, MessageAreaError } from './components/shell/ErrorBoundary'
import { LeaveRunDialog } from './components/shell/LeaveRunDialog'
import { RenameDialog } from './components/shell/RenameDialog'
import { SessionsPage } from './components/shell/SessionsPage'
import { Thread } from './components/thread/Thread'
import type { OpenedBy } from './lib/composer-focus'
import { boxOpen as layerOpen, afterDelete, boxStillOpen } from './lib/session-boxes'
import type { DeleteFlow, RowScope } from './lib/session-boxes'
import { neighborOf, visibleOrder } from './lib/session-focus'
import { rowTitle, sidebarGroups, titleEdit } from './lib/session-list'
import type { MarkPatch } from './lib/session-list'
import type { MenuAction } from './lib/session-menu'
import { pageCloseFocus, rowPress } from './lib/session-page'
import { unreadAction } from './lib/unread'
import type { UnreadEvent } from './lib/unread'
import {
  EMPTY_HISTORY,
  arrive,
  conversationPage,
  establish,
  historyTarget,
  samePage,
  visit,
} from './lib/window-history'
import type { ConversationPage, HistoryDirection } from './lib/window-history'
import { ChatProvider } from './runtime/ChatProvider'
import { NavigationContext } from './runtime/conversation'
import { RESTORE_LIMIT } from './runtime/restore'
import { RenderThrow, renderThrowCaught } from './runtime/render-throw'
import { runStateOf } from './runtime/run-state'
import { createSessionList } from './runtime/session-list'
import type { DeletePreview } from './runtime/session-list'
import {
  INITIAL_FOLDED,
  SessionUiContext,
  composerInput,
  currentRowElement,
  firstGroupToggle,
  newChatButton,
  rowElementOf,
  viewAllButton,
} from './runtime/session-ui'
import type { GroupName, SessionUi } from './runtime/session-ui'

/** The conversation on screen: its tape session, the rows it opened with, and how it was opened. */
interface Conversation {
  readonly sessionId: string
  readonly rows: readonly MessageRowContract[]
  /** Switched to by the user: what startup recovery listed for it resumes (§离开会话 第 4 条). */
  readonly resumeOnOpen: boolean
}

/**
 * The renderer mints the session id and main creates that session on the first send. It is a
 * canonical UUID because every id on the tape is one.
 */
function freshConversation(sessionId: string = crypto.randomUUID()): Conversation {
  return { sessionId, rows: [], resumeOnOpen: false }
}

export function App(): JSX.Element {
  const { t, i18n } = useTranslation()
  const [conversation, setConversation] = useState<Conversation>(() => freshConversation())
  const [config, setConfig] = useState<Config>({
    sandbox: { profile: 'workspace-write', allowedDomains: [], packageManagers: false },
    locale: 'auto',
    sidebarCollapsed: false,
    provider: null,
    providerConfig: {},
    defaultModelByProfile: {},
    lastWorkspaceFolders: [],
    customVendors: [],
    mcpServers: [],
    approvalMode: 'manual',
    autoModeNoticeSeen: false,
    folderAccess: [],
  })
  /** Until `session.latest` answers, nothing can be sent (spec 02 §启动恢复与发送防护, B15). */
  const [restoring, setRestoring] = useState(() => !window.tenon.startsNewChat)
  /** A move that waits on the leave dialog: taken on 「停止任务」, dropped on 「留在这里」. */
  const [leaving, setLeaving] = useState<(() => void) | null>(null)
  /** The all-sessions page covers the message area (§全部会话页); the session under it carries on. */
  const [pageOpen, setPageOpen] = useState(false)
  const [history, setHistory] = useState(() =>
    window.tenon.startsNewChat ? visit(EMPTY_HISTORY, 'new') : EMPTY_HISTORY,
  )
  const historyNow = useRef(history)
  useLayoutEffect(() => {
    historyNow.current = history
  }, [history])
  /** The page as the listeners below see it (they are set up once). */
  const pageUp = useRef(false)
  useLayoutEffect(() => {
    pageUp.current = pageOpen
  }, [pageOpen])
  /**
   * The session on screen names itself (lib/session-title.ts); another session's title is not shown.
   * The top bar uses it until the session list has a row for the session.
   */
  const [named, setNamed] = useState({ sessionId: '', title: '' })
  const noteTitle = useCallback(
    (sessionId: string, title: string) => setNamed({ sessionId, title }),
    [],
  )

  /**
   * A conversation the user chose supersedes the one being restored. The window is on screen
   * before the restore round trip resolves, so without this a New Chat taken in that gap would be
   * silently undone by the answer to a question nobody is asking any more.
   */
  const superseded = useRef(false)
  const current = useRef(conversation.sessionId)
  useLayoutEffect(() => {
    current.current = conversation.sessionId
  }, [conversation.sessionId])
  /**
   * The session a press on a row is moving to, and how the press was made (row-click-focus). The sidebar
   * and the message box are drawn anew for it (the shell remounts with every session) and ask for it
   * (`arrival`): a key leaves the keyboard on the new row, a pointer's press puts it in the box. It
   * lives from the press, through the leave question and the read of the session, until the commit
   * that drew them; a press on the row of the session on screen, with the page over it, has no such
   * commit and is read, and dropped, when the page goes (`pageWasOpen` below).
   */
  const arriving = useRef<{ readonly sessionId: string; readonly by: OpenedBy } | null>(null)

  /** Bumped by every move: an answer that arrives after a later move is not applied. */
  const moves = useRef(0)
  /** A modal box is up (kept for the listener below, which is set up once). */
  const boxUp = useRef(false)

  const show = useCallback((next: Conversation, destination: ConversationPage | number) => {
    // Another way in than the row that was pressed (a New Chat, the banner's 「回去」): no press to tell.
    if (arriving.current?.sessionId !== next.sessionId) arriving.current = null
    superseded.current = true
    moves.current += 1
    setRestoring(false)
    // Whatever moved the window (a row of the page, 「新对话」, a delete of the session on screen)
    // leaves the page behind: the message area shows the session it moved to.
    setPageOpen(false)
    setConversation(next)
    setHistory((before) =>
      typeof destination === 'number' ? arrive(before, destination) : visit(before, destination),
    )
  }, [])

  /**
   * Every way out of the session on screen: through the leave dialog when its Run is in progress
   * (as main says — `run.state`, never assistant-ui's `running`), at once when it is paused or idle.
   */
  const leave = useCallback((move: (id: number) => void) => {
    // A later choice wins even while chat.stop is pending, before the first tail read.
    const id = (moves.current += 1)
    if (runStateOf(current.current).running) {
      setLeaving(() => () => {
        if (id === moves.current) move(id)
      })
    } else move(id)
  }, [])

  const startFresh = useCallback(() => leave(() => show(freshConversation(), 'new')), [leave, show])
  /** 「用新模型开新会话」: a session whose draft already holds the choice. */
  const startSession = useCallback(
    (sessionId: string) => leave(() => show(freshConversation(sessionId), 'new')),
    [leave, show],
  )
  /**
   * Bumped when the message area is drawn afresh for the session it already shows (its error view's
   * 「重新载入」): the boundary is keyed with it, so the one that failed is thrown away.
   */
  const [reloads, setReloads] = useState(0)
  /**
   * Open by id: read the tail, then remount the provider. A history move can already have passed
   * the leave question, including when it skips a session deleted while its tail was being read.
   */
  const openById = useCallback(
    (sessionId: string, apply: (next: Conversation) => void, move?: number) => {
      const read = (id: number): void => {
        void invokeRoute(window.tenon, sessionMessages, { sessionId, limit: RESTORE_LIMIT }).then(
          (result) => {
            if (id === moves.current)
              apply({ sessionId, rows: result.ok ? result.data : [], resumeOnOpen: true })
          },
        )
      }
      if (move === undefined) leave(read)
      else read(move)
    },
    [leave],
  )
  const switchTo = useCallback(
    (sessionId: string) => openById(sessionId, (next) => show(next, { sessionId })),
    [openById, show],
  )

  const navigation = useMemo(() => ({ switchTo }), [switchTo])
  /**
   * 「重新载入」 of the message area's error view: the session that failed is opened again by its id
   * after the leave question (a task that is running is stopped by it), as a switch to it is
   * (§对 02 的增补, 02 §离开会话 第 4 条). The window is not loaded again: that would open on the
   * newest session, which is not always this one.
   */
  const reloadMessageArea = useCallback(
    () =>
      openById(current.current, (next) => {
        setReloads((count) => count + 1)
        show(next, historyNow.current.position)
      }),
    [openById, show],
  )

  useEffect(() => {
    void invokeRoute(window.tenon, configGet, {}).then((result) => {
      if (result.ok) setConfig(result.data)
    })
    // The flag belongs to this run of the effect (StrictMode mounts it twice).
    superseded.current = window.tenon.startsNewChat
    // The window opens where the user left it: the newest stored conversation, tail first. A
    // profile with nothing in it keeps the empty session this component started with — and so
    // does a window main opened FOR a new chat.
    if (!superseded.current) {
      void invokeRoute(window.tenon, sessionLatest, { limit: RESTORE_LIMIT }).then((result) => {
        // Answered — whatever the answer: sending is possible from here (B15).
        setRestoring(false)
        if (superseded.current) return
        const restored = result.ok ? result.data : null
        if (restored === null) {
          if (!pageUp.current) setHistory((before) => visit(before, 'new'))
          return
        }
        setConversation({
          sessionId: restored.sessionId,
          rows: restored.messages,
          resumeOnOpen: false,
        })
        const covered = pageUp.current
        const page = { sessionId: restored.sessionId }
        // A startup restore fills the space under an already visible list without a visit.
        setHistory((before) => (covered ? { ...before, covered: page } : visit(before, page)))
      })
    }
    // From the menu bar (Cmd+N): taken once, never over a box that is already up (it would stack a
    // second leave question on it).
    const unsubscribe = window.tenon.on(chatNew.channel, () => {
      if (!boxUp.current) startFresh()
    })
    return () => {
      superseded.current = true
      unsubscribe()
    }
  }, [startFresh])

  // The fields this side owns: the provider settings travel through their own routes, which are
  // the only ones that check a value against a definition.
  const patch = useCallback((changes: Partial<Pick<Config, 'locale' | 'sidebarCollapsed'>>) => {
    setConfig((before) => ({ ...before, ...changes }))
    void invokeRoute(window.tenon, configSet, changes).then((result) => {
      if (result.ok) setConfig(result.data)
    })
  }, [])

  // ---- The session list (spec session-basics §渲染端) -------------------------------------------
  // Owned here, above the keyed provider: the shell below remounts with every session, and the list,
  // the folded groups and the boxes opened from a row must not go with it.
  const list = useMemo(() => createSessionList(window.tenon), [])
  const listState = useSyncExternalStore(list.subscribe, list.getSnapshot)
  useEffect(() => {
    void list.start()
  }, [list])
  const [folded, setFolded] = useState<Readonly<Record<GroupName, boolean>>>(INITIAL_FOLDED)
  const toggleGroup = useCallback(
    (group: GroupName) => setFolded((before) => ({ ...before, [group]: !before[group] })),
    [],
  )
  const [renaming, setRenaming] = useState<{ id: string; from: RowScope } | null>(null)
  const [deleteFlow, setDeleteFlow] = useState<DeleteFlow | null>(null)
  /** How many a delete whose box was closed did not delete: a line in the sidebar, no box, no focus. */
  const [notice, setNotice] = useState<number | null>(null)
  const boxUpNow = layerOpen({
    renaming: renaming?.id ?? null,
    deleteFlow,
    leaving: leaving !== null,
  })
  useLayoutEffect(() => {
    boxUp.current = boxUpNow
  }, [boxUpNow])
  /** The delete box as it is on screen now: a delete's answer comes later and is taken against it. */
  const deleteFlowNow = useRef(deleteFlow)
  useLayoutEffect(() => {
    deleteFlowNow.current = deleteFlow
  }, [deleteFlow])

  /** The one mark an event calls for (lib/unread.ts), taken against what the window looks like now. */
  const applyUnread = useCallback(
    (event: UnreadEvent) => {
      const unread = new Set<string>()
      for (const row of list.getSnapshot().rows) if (row.unread) unread.add(row.sessionId)
      const action = unreadAction(event, {
        focused: document.hasFocus(),
        shown: current.current,
        listOpen: pageUp.current,
        unread,
      })
      if (action !== null) void list.mark([action.sessionId], { unread: action.unread })
    },
    [list],
  )
  useEffect(() => {
    const off = window.tenon.on(chatEvent.channel, (payload) => {
      const parsed = chatEventSchema.safeParse(payload)
      if (!parsed.success) return
      const event = parsed.data
      if (event.type === 'user-message' && event.sessionId === current.current) {
        setHistory((before) => establish(before, event.sessionId))
      }
      if (event.type === 'user-message' || event.type === 'done' || event.type === 'error') {
        void list.refresh()
      }
      if (event.type === 'done' || event.type === 'error') {
        // The user's own 「停止任务」 is not news: they were there when it ended.
        applyUnread({
          type: 'run-ended',
          sessionId: event.sessionId,
          userStopped: event.endReason?.code === 'user-stopped',
        })
      }
    })
    const returned = (): void => {
      void list.refresh()
      applyUnread({ type: 'returned' })
    }
    window.addEventListener('focus', returned)
    return () => {
      off()
      window.removeEventListener('focus', returned)
    }
  }, [list, applyUnread])
  const listReady = listState.status === 'ready'
  useEffect(() => {
    if (listReady) applyUnread({ type: 'opened', sessionId: conversation.sessionId })
  }, [listReady, conversation.sessionId, applyUnread])

  /**
   * Back from the page to the session on screen (its row, 「返回」, Esc): nothing asked, the task goes
   * on. The user is looking at it again, so an unread mark on it (a Run ended behind the page) is read.
   */
  const changePage = useCallback(
    (open: boolean, position?: number) => {
      if (pageUp.current === open) return
      // Putting the list over the thread, or going back to it, supersedes a pending switch.
      moves.current += 1
      setPageOpen(open)
      setHistory((before) => {
        if (position !== undefined) return arrive(before, position)
        if (open) return visit(before, 'all')
        const uncovered = conversationPage(before)
        return restoring && uncovered === 'new' ? before : visit(before, uncovered)
      })
      if (!open) applyUnread({ type: 'opened', sessionId: current.current })
    },
    [applyUnread, restoring],
  )
  const openPage = useCallback(() => changePage(true), [changePage])
  const closePage = useCallback(() => changePage(false), [changePage])

  const moveInHistory = useCallback(
    (direction: HistoryDirection) => {
      if (boxUp.current) return
      const started = historyNow.current
      const advance = (from: number, move?: number): void => {
        const live = historyNow.current
        if (live.entries !== started.entries || live.position !== started.position) return
        const target = historyTarget(started, direction, list.wasDeleted, from)
        if (target === null) return
        const { page, position } = target
        arriving.current = null
        if (page === 'all') {
          if (!pageUp.current) changePage(true, position)
          else {
            moves.current += 1
            setHistory((before) => arrive(before, position))
          }
        } else if (samePage(conversationPage(live), page)) {
          if (pageUp.current) changePage(false, position)
          else {
            moves.current += 1
            setHistory((before) => arrive(before, position))
          }
        } else if (move === undefined) {
          leave((id) => advance(from, id))
        } else if (page === 'new') {
          show(freshConversation(), position)
        } else {
          openById(
            page.sessionId,
            (next) => {
              if (list.wasDeleted(next.sessionId)) advance(position, move)
              else if (historyNow.current.entries === started.entries) show(next, position)
            },
            move,
          )
        }
      }
      advance(started.position)
    },
    [changePage, leave, list, openById, show],
  )
  const canBack = historyTarget(history, -1, list.wasDeleted) !== null
  const canForward = historyTarget(history, 1, list.wasDeleted) !== null
  const openSession = useCallback(
    (sessionId: string, by: OpenedBy) => {
      const step = rowPress(sessionId, current.current, pageUp.current)
      if (step === 'return') {
        arriving.current = { sessionId, by }
        closePage()
      } else if (step === 'switch') {
        arriving.current = { sessionId, by }
        switchTo(sessionId)
      } else {
        // Reselecting the current sidebar row cancels an earlier choice without reopening it.
        moves.current += 1
        arriving.current = null
      }
    },
    [switchTo, closePage],
  )
  const arrival = useCallback(
    (sessionId: string): OpenedBy | null =>
      arriving.current?.sessionId === sessionId ? arriving.current.by : null,
    [],
  )
  /**
   * Once the sidebar is drawn again: the focus on a row, else on the first group's name, else (no
   * group is left either) on 「新对话」, so it never drops to the page body.
   */
  const landFocus = useCallback((sessionId: string | null) => {
    requestAnimationFrame(() => {
      const row = sessionId === null ? null : rowElementOf(sessionId, 'sidebar')
      ;(row ?? firstGroupToggle() ?? newChatButton())?.focus()
    })
  }, [])
  /**
   * The page was put away (Back, Esc, a row, 「新对话」): the element the focus was on is gone, so it goes
   * to the sidebar's row of the session now on screen, else 「查看全部」, else the message box
   * (`pageCloseFocus`); a pointer's press on a row goes to the message box (row-click-focus). Taken
   * once the shell is drawn again, which a move to another session remounts.
   */
  const pageWasOpen = useRef(false)
  useEffect(() => {
    const closed = pageWasOpen.current && !pageOpen
    pageWasOpen.current = pageOpen
    if (!closed) return
    // Only a press that moved the window to the session now on screen, or returned to it, is this
    // page's press: Esc or 「返回」 while a move is still being read is not.
    const pressed = arriving.current?.sessionId === current.current ? arriving.current.by : null
    if (pressed !== null) arriving.current = null
    requestAnimationFrame(() => {
      const row = currentRowElement()
      const viewAll = viewAllButton()
      const box = composerInput()
      const target = pageCloseFocus({
        row: row !== null,
        viewAll: viewAll !== null,
        // No box to give it to (the message area's error view): the page's usual place.
        pointer: pressed === 'pointer' && box !== null,
      })
      ;(target === 'row' ? row : target === 'view-all' ? viewAll : box)?.focus()
    })
  }, [pageOpen])
  // Whatever draws for the session moved to has asked `arrival` by the time this runs (a parent's
  // effect runs after its children's): the press is spent. Declared after the page's effect, which
  // reads it first.
  useEffect(() => {
    arriving.current = null
  }, [conversation.sessionId])
  const act = useCallback(
    (action: MenuAction, sessionId: string, held = false, from: RowScope = 'sidebar') => {
      switch (action) {
        case 'mark-unread':
        case 'mark-read':
          void list.mark([sessionId], { unread: action === 'mark-unread' })
          return
        case 'pin':
        case 'unpin':
          // The row is drawn again in the other group: the focus it had goes with it.
          if (held) landFocus(sessionId)
          void list.mark([sessionId], { pinned: action === 'pin' })
          return
        case 'archive':
        case 'unarchive':
          // The row leaves the sidebar: the focus it had stays at its place (验收 14).
          if (held) {
            const order = visibleOrder(sidebarGroups(list.getSnapshot().rows), folded)
            landFocus(neighborOf(order, sessionId))
          }
          void list.mark([sessionId], { archived: action === 'archive' })
          return
        case 'rename':
          setRenaming({ id: sessionId, from })
          return
        case 'delete':
          setDeleteFlow({ ids: [sessionId], open: true, working: false, left: 0, from })
          return
        case 'select':
          return
      }
    },
    [list, folded, landFocus],
  )
  const markMany = useCallback(
    (sessionIds: readonly string[], marks: MarkPatch): Promise<boolean> =>
      list.mark(sessionIds, marks),
    [list],
  )
  const askDelete = useCallback(
    (
      sessionIds: readonly string[],
      onAnswer?: (failed: readonly string[], boxOpen: boolean) => void,
      from: RowScope = 'sidebar',
    ) =>
      setDeleteFlow({
        ids: sessionIds,
        open: true,
        working: false,
        left: 0,
        from,
        ...(onAnswer === undefined ? {} : { onAnswer }),
      }),
    [],
  )
  const sessionUi = useMemo<SessionUi>(
    () => ({
      list: listState,
      currentId: conversation.sessionId,
      boxOpen: boxUpNow,
      notice,
      dismissNotice: () => setNotice(null),
      folded,
      toggleGroup,
      rowOf: (sessionId) => listState.rows.find((row) => row.sessionId === sessionId),
      open: openSession,
      arrival,
      act,
      rename: (sessionId, title) => {
        void list.rename(sessionId, title)
      },
      retry: () => {
        void list.retry()
      },
      pageOpen,
      canBack,
      canForward,
      moveInHistory,
      openPage,
      closePage,
      newChat: startFresh,
      mark: markMany,
      askDelete,
    }),
    [
      listState,
      conversation.sessionId,
      boxUpNow,
      notice,
      folded,
      toggleGroup,
      openSession,
      arrival,
      act,
      list,
      pageOpen,
      canBack,
      canForward,
      moveInHistory,
      openPage,
      closePage,
      startFresh,
      markMany,
      askDelete,
    ],
  )

  const previewDelete = useCallback(
    (sessionIds: readonly string[]): Promise<DeletePreview | null> => list.preview(sessionIds),
    [list],
  )
  /**
   * 「删除」: the rows go at once, main answers later. The box stays up while it works and can be
   * closed, which leaves the delete to finish. What main did not delete is put back; a box still open
   * asks again about those, a box the user closed stays closed and the sidebar says how many are left
   * (`afterDelete`). The session on screen being gone, the window shows a blank new one (the Run it
   * had was stopped by main, so there is nothing to ask about leaving).
   */
  const confirmDelete = (flow: DeleteFlow): void => {
    setNotice(null)
    setDeleteFlow({ ...flow, working: true })
    void list.remove(flow.ids).then(({ deleted, failed }) => {
      if (deleted.includes(current.current)) show(freshConversation(), 'new')
      // The answer is taken against the box as it is now: a reducer cannot also set the notice.
      const open = boxStillOpen(deleteFlowNow.current, flow)
      const next = afterDelete(deleteFlowNow.current, flow, failed)
      setDeleteFlow(next.flow)
      if (next.notice !== null) setNotice(next.notice)
      // Whoever asked (the page's batch) hears it, the box open or not, and is told which.
      flow.onAnswer?.(failed, open)
    })
  }
  const closeDelete = (): void =>
    setDeleteFlow((now) => (now === null ? null : now.working ? { ...now, open: false } : null))
  const renamingRow = renaming === null ? undefined : list.rowOf(renaming.id)

  return (
    <SessionUiContext.Provider value={sessionUi}>
      <SnapshotProvider key={conversation.sessionId} sessionId={conversation.sessionId}>
        <AppShell
          collapsed={config.sidebarCollapsed}
          onCollapsedChange={(sidebarCollapsed) => patch({ sidebarCollapsed })}
          onNewChat={startFresh}
          locale={config.locale}
          onLocaleChange={(locale: LocaleSetting) => patch({ locale })}
          title={named.sessionId === conversation.sessionId ? named.title : ''}
          overlay={pageOpen ? <SessionsPage /> : undefined}
        >
          {/* The message area's own error view (§错误边界): keyed by the session and `reloads`, so another
              session or the error view's 「重新载入」 draws it afresh; the sidebar, the top bar and the
              boxes around it are not inside it. */}
          <ErrorBoundary
            key={`${conversation.sessionId}:${String(reloads)}`}
            fallback={<MessageAreaError onReload={reloadMessageArea} onList={openPage} />}
            onCatch={() => renderThrowCaught('message')}
          >
            <RenderThrow at="message" />
            <NavigationContext.Provider value={navigation}>
              <ChatProvider
                key={conversation.sessionId}
                sessionId={conversation.sessionId}
                initialRows={conversation.rows}
                resumeOnOpen={conversation.resumeOnOpen}
                onStartSession={startSession}
                onTitle={noteTitle}
                canSend={!restoring}
              >
                <Thread />
              </ChatProvider>
            </NavigationContext.Provider>
          </ErrorBoundary>
          <LeaveRunDialog
            open={leaving !== null}
            onStay={() => {
              arriving.current = null
              setLeaving(null)
            }}
            onStop={() => {
              const move = leaving
              setLeaving(null)
              void invokeRoute(window.tenon, chatStop, { sessionId: current.current }).then(() =>
                move?.(),
              )
            }}
          />
        </AppShell>
      </SnapshotProvider>
      {renaming !== null && renamingRow !== undefined ? (
        <RenameDialog
          sessionId={renaming.id}
          from={renaming.from}
          title={rowTitle(renamingRow, i18n.language, t('session.untitled'))}
          onSave={(typed) => {
            setRenaming(null)
            const edit = titleEdit(renamingRow, typed, i18n.language, t('session.untitled'))
            if (edit.send) void list.rename(renaming.id, edit.title)
          }}
          onClose={() => setRenaming(null)}
        />
      ) : null}
      {deleteFlow?.open === true ? (
        <DeleteSessionsDialog
          sessionIds={deleteFlow.ids}
          {...(deleteFlow.from === undefined ? {} : { from: deleteFlow.from })}
          left={deleteFlow.left}
          working={deleteFlow.working}
          preview={previewDelete}
          onConfirm={() => confirmDelete(deleteFlow)}
          onClose={closeDelete}
        />
      ) : null}
    </SessionUiContext.Provider>
  )
}
