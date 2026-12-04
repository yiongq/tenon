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
import { LeaveRunDialog } from './components/shell/LeaveRunDialog'
import { RenameDialog } from './components/shell/RenameDialog'
import { Thread } from './components/thread/Thread'
import { neighborOf, visibleOrder } from './lib/session-focus'
import { rowTitle, sidebarGroups, titleEdit } from './lib/session-list'
import type { MenuAction } from './lib/session-menu'
import { unreadAction } from './lib/unread'
import type { UnreadEvent } from './lib/unread'
import { ChatProvider } from './runtime/ChatProvider'
import { NavigationContext } from './runtime/conversation'
import { RESTORE_LIMIT } from './runtime/restore'
import { runStateOf } from './runtime/run-state'
import { createSessionList } from './runtime/session-list'
import type { DeletePreview } from './runtime/session-list'
import {
  INITIAL_FOLDED,
  SessionUiContext,
  firstGroupToggle,
  rowElementOf,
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

/** The delete confirmation (and the delete under way behind it, which closing the box leaves running). */
interface DeleteFlow {
  /** The ids this box asks about; the same array stands for the box until it is done. */
  readonly ids: readonly string[]
  readonly open: boolean
  /** 「删除」 was pressed and main has not answered. */
  readonly working: boolean
  /** How many of the last try main did not delete; the box writes it while it is open. */
  readonly left: number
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
   * The session a press on its row is moving to: the sidebar is drawn anew for it (the shell remounts
   * with every session), and its row takes the keyboard focus the press had.
   */
  const arriving = useRef<string | null>(null)

  /** Bumped by every move: an answer that arrives after a later move is not applied. */
  const moves = useRef(0)

  const show = useCallback((next: Conversation) => {
    // Another way in than the row that was pressed (a New Chat, the banner's 「回去」): no row to refocus.
    if (arriving.current !== next.sessionId) arriving.current = null
    superseded.current = true
    moves.current += 1
    setRestoring(false)
    setConversation(next)
  }, [])

  /**
   * Every way out of the session on screen: through the leave dialog when its Run is in progress
   * (as main says — `run.state`, never assistant-ui's `running`), at once when it is paused or idle.
   */
  const leave = useCallback((move: () => void) => {
    if (runStateOf(current.current).running) setLeaving(() => move)
    else move()
  }, [])

  const startFresh = useCallback(() => leave(() => show(freshConversation())), [leave, show])
  /** 「用新模型开新会话」: a session whose draft already holds the choice. */
  const startSession = useCallback(
    (sessionId: string) => leave(() => show(freshConversation(sessionId))),
    [leave, show],
  )
  /** By id (the banner's 「回去」): its tail first, then the provider remounts on it. */
  const switchTo = useCallback(
    (sessionId: string) =>
      leave(() => {
        // Taken now, while its tail is read: a New Chat or another 「回去」 in the meantime wins,
        // and this one neither shows nor resumes (§离开会话 第 1、4 条).
        const move = (moves.current += 1)
        void invokeRoute(window.tenon, sessionMessages, { sessionId, limit: RESTORE_LIMIT }).then(
          (result) => {
            if (move !== moves.current) return
            show({ sessionId, rows: result.ok ? result.data : [], resumeOnOpen: true })
          },
        )
      }),
    [leave, show],
  )

  const navigation = useMemo(() => ({ switchTo }), [switchTo])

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
        if (!result.ok || result.data === null) return
        if (superseded.current) return
        setConversation({
          sessionId: result.data.sessionId,
          rows: result.data.messages,
          resumeOnOpen: false,
        })
      })
    }
    const unsubscribe = window.tenon.on(chatNew.channel, startFresh)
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
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleteFlow, setDeleteFlow] = useState<DeleteFlow | null>(null)

  /** The one mark an event calls for (lib/unread.ts), taken against what the window looks like now. */
  const applyUnread = useCallback(
    (event: UnreadEvent) => {
      const unread = new Set<string>()
      for (const row of list.getSnapshot().rows) if (row.unread) unread.add(row.sessionId)
      const action = unreadAction(event, {
        focused: document.hasFocus(),
        shown: current.current,
        // The all-sessions page (segment 3) is not there yet to cover the message area.
        listOpen: false,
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

  const openSession = useCallback(
    (sessionId: string) => {
      if (sessionId === current.current) return
      arriving.current = sessionId
      switchTo(sessionId)
    },
    [switchTo],
  )
  const arrived = useCallback((sessionId: string): boolean => {
    if (arriving.current !== sessionId) return false
    arriving.current = null
    return true
  }, [])
  /** Once the sidebar is drawn again: the focus on a row, else on the first group's name. */
  const landFocus = useCallback((sessionId: string | null) => {
    requestAnimationFrame(() => {
      const row = sessionId === null ? null : rowElementOf(sessionId)
      ;(row ?? firstGroupToggle())?.focus()
    })
  }, [])
  const act = useCallback(
    (action: MenuAction, sessionId: string, held = false) => {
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
          setRenaming(sessionId)
          return
        case 'delete':
          setDeleteFlow({ ids: [sessionId], open: true, working: false, left: 0 })
          return
        case 'select':
          return
      }
    },
    [list, folded, landFocus],
  )
  const sessionUi = useMemo<SessionUi>(
    () => ({
      list: listState,
      currentId: conversation.sessionId,
      boxOpen: renaming !== null || deleteFlow?.open === true,
      folded,
      toggleGroup,
      rowOf: (sessionId) => listState.rows.find((row) => row.sessionId === sessionId),
      open: openSession,
      arrived,
      act,
      rename: (sessionId, title) => {
        void list.rename(sessionId, title)
      },
      retry: () => {
        void list.retry()
      },
    }),
    [
      listState,
      conversation.sessionId,
      renaming,
      deleteFlow,
      folded,
      toggleGroup,
      openSession,
      arrived,
      act,
      list,
    ],
  )

  const previewDelete = useCallback(
    (sessionIds: readonly string[]): Promise<DeletePreview | null> => list.preview(sessionIds),
    [list],
  )
  /**
   * 「删除」: the rows go at once, main answers later. The box stays up while it works and can be
   * closed, which leaves the delete to finish. What main did not delete is put back and the box is
   * asked again about those; a box the user closed meanwhile comes back for them. The session on
   * screen being gone, the window shows a blank new one (the Run it had was stopped by main, so
   * there is nothing to ask about leaving).
   */
  const confirmDelete = (flow: DeleteFlow): void => {
    setDeleteFlow({ ...flow, working: true })
    void list.remove(flow.ids).then(({ deleted, failed }) => {
      if (deleted.includes(current.current)) show(freshConversation())
      const again: DeleteFlow = { ids: failed, open: true, working: false, left: failed.length }
      setDeleteFlow((now) => {
        if (now?.ids === flow.ids) return failed.length === 0 ? null : again
        // Another box was opened meanwhile: it is not taken over; none, or a closed one, makes room.
        return failed.length > 0 && (now === null || !now.open) ? again : now
      })
    })
  }
  const closeDelete = (): void =>
    setDeleteFlow((now) => (now === null ? null : now.working ? { ...now, open: false } : null))
  const renamingRow = renaming === null ? undefined : list.rowOf(renaming)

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
        >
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
          sessionId={renaming}
          title={rowTitle(renamingRow, i18n.language, t('session.untitled'))}
          onSave={(typed) => {
            setRenaming(null)
            const edit = titleEdit(renamingRow, typed, i18n.language, t('session.untitled'))
            if (edit.send) void list.rename(renaming, edit.title)
          }}
          onClose={() => setRenaming(null)}
        />
      ) : null}
      {deleteFlow?.open === true ? (
        <DeleteSessionsDialog
          sessionIds={deleteFlow.ids}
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
