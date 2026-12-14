import type { Step, StepGroup } from './step-groups'

/**
 * Which step groups are open, and which row in each (stream-progress §步骤组「展开」「一次只开一行」).
 * Kept above the thread and by the steps' own keys, not the group's: loading an earlier page can give
 * the first group an earlier first step, so a new `group.key`, and it must stay as it was.
 */
export interface StepOpenState {
  /** Keys of steps whose group is open: any one of them opens it. */
  readonly groups: ReadonlySet<string>
  /** Keys of open rows; at most one per group. */
  readonly rows: ReadonlySet<string>
}

export const CLOSED: StepOpenState = { groups: new Set(), rows: new Set() }

/** A row's key: a call's key, or a thinking step's place. */
export function stepKey(step: Step): string {
  return step.kind === 'tool' ? step.part.callKey : step.key
}

/** The rows a group draws: a queued call is no row (§排队的步骤). */
export function drawnSteps(group: StepGroup): readonly Step[] {
  return group.steps.filter((step) => step.kind !== 'tool' || step.status !== 'queued')
}

export function isGroupOpen(state: StepOpenState, group: StepGroup): boolean {
  return group.steps.some((step) => state.groups.has(stepKey(step)))
}

/** Opening a group shows every row closed, a failed one too. */
export function toggleGroup(state: StepOpenState, group: StepGroup): StepOpenState {
  const keys = new Set(group.steps.map(stepKey))
  const rows = new Set([...state.rows].filter((key) => !keys.has(key)))
  if (isGroupOpen(state, group)) {
    return { groups: new Set([...state.groups].filter((key) => !keys.has(key))), rows }
  }
  const first = group.steps[0]
  return {
    groups: first === undefined ? state.groups : new Set([...state.groups, stepKey(first)]),
    rows,
  }
}

export function openRowOf(state: StepOpenState, group: StepGroup): string | null {
  return (
    drawnSteps(group)
      .map(stepKey)
      .find((key) => state.rows.has(key)) ?? null
  )
}

/** Opening a row closes the one open before it in the same group; a second click closes it. */
export function toggleRow(state: StepOpenState, group: StepGroup, row: string): StepOpenState {
  const keys = new Set(group.steps.map(stepKey))
  const was = state.rows.has(row)
  const rows = new Set([...state.rows].filter((key) => !keys.has(key)))
  if (!was) rows.add(row)
  return { groups: state.groups, rows }
}
