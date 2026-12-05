import type { MarkPatch, PageTab } from './session-list'

/**
 * Select mode of the all-sessions page as a value (spec session-basics §全部会话页 「多选」): whether it
 * is on, and the ids ticked, in the order they were ticked (the order a batch is cut in).
 */
export interface Selection {
  readonly on: boolean
  readonly ids: readonly string[]
}

/** The three faces of the header box: none of the rows drawn ticked, some of them, all of them. */
export type HeaderCheck = 'none' | 'some' | 'all'

/** What a batch button does: four set a mark, 「删除」 opens the confirmation. */
export type BatchAction = 'pin' | 'mark-unread' | 'archive' | 'unarchive' | 'delete'

export interface BatchButton {
  readonly action: BatchAction
  /** Nothing ticked: the button cannot be pressed. */
  readonly enabled: boolean
}

/** 「选择」 turns select mode on; from a row's menu it ticks that row. */
export function startSelect(firstId?: string): Selection {
  return { on: true, ids: firstId === undefined ? [] : [firstId] }
}

/**
 * 「选择」 of a row's menu on the page: select mode on with that row ticked. In select mode already, the
 * row is added to the ticks made (a row ticked stays ticked); nothing ticked before is dropped.
 */
export function tickRow(selection: Selection, id: string): Selection {
  if (!selection.on) return startSelect(id)
  return selection.ids.includes(id) ? selection : { on: true, ids: [...selection.ids, id] }
}

/** ×, Esc, or a batch that went through: off, nothing ticked. */
export function stopSelect(): Selection {
  return { on: false, ids: [] }
}

/** A press on a row while select mode is on ticks it or unticks it; off, it ticks nothing. */
export function toggleRow(selection: Selection, id: string): Selection {
  if (!selection.on) return selection
  return {
    on: true,
    ids: selection.ids.includes(id)
      ? selection.ids.filter((one) => one !== id)
      : [...selection.ids, id],
  }
}

/**
 * How the header box looks over the rows that are drawn (`visibleIds`): only they count, a row ticked
 * and hidden by the search is neither here nor there.
 */
export function headerCheck(selection: Selection, visibleIds: readonly string[]): HeaderCheck {
  const picked = new Set(selection.ids)
  const ticked = visibleIds.filter((id) => picked.has(id)).length
  if (ticked === 0) return 'none'
  return ticked === visibleIds.length ? 'all' : 'some'
}

/**
 * A press on the header box: with none or some of the rows drawn ticked, all of them (each once, the
 * ones ticked already first); with all of them, none of them. A row ticked and not drawn keeps its tick.
 */
export function toggleHeader(selection: Selection, visibleIds: readonly string[]): Selection {
  if (!selection.on) return selection
  if (headerCheck(selection, visibleIds) === 'all') {
    const drawn = new Set(visibleIds)
    return { on: true, ids: selection.ids.filter((id) => !drawn.has(id)) }
  }
  const ticked = new Set(selection.ids)
  return { on: true, ids: [...selection.ids, ...visibleIds.filter((id) => !ticked.has(id))] }
}

/** The tab or the search word changed: nothing ticked, select mode as it was. */
export function clearPicks(selection: Selection): Selection {
  return { on: selection.on, ids: [] }
}

/** The row of icon buttons of a tab, left to right. */
export function batchButtons(tab: PageTab, selection: Selection): BatchButton[] {
  const actions: BatchAction[] =
    tab === 'active'
      ? ['pin', 'mark-unread', 'archive', 'delete']
      : ['mark-unread', 'unarchive', 'delete']
  return actions.map((action) => ({ action, enabled: selection.ids.length > 0 }))
}

/** What a batch button sets: a value, never a flip. 「删除」 sets no mark. */
export function batchPatch(action: BatchAction): MarkPatch | null {
  switch (action) {
    case 'pin':
      return { pinned: true }
    case 'mark-unread':
      return { unread: true }
    case 'archive':
      return { archived: true }
    case 'unarchive':
      return { archived: false }
    case 'delete':
      return null
  }
}

/**
 * Select mode once a batch delete has been answered: off when all of it went; on, with only the
 * sessions that were not deleted ticked (in the order they were), when some did not.
 */
export function afterBatchDelete(selection: Selection, failed: readonly string[]): Selection {
  if (failed.length === 0) return stopSelect()
  const left = new Set(failed)
  return { on: true, ids: selection.ids.filter((id) => left.has(id)) }
}
