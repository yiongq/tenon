import { serverIdOfMappedName } from '@tenon-app/contracts'
import type { ToolOutcomeViewContract } from '@tenon-app/contracts'

/** One classification shared by the expanded sentence and the settlement counts. */
const TOOL_CATEGORY = {
  Read: 'read',
  Glob: 'search',
  Grep: 'search',
  Write: 'write',
  Edit: 'write',
  Delete: 'delete',
  Bash: 'command',
  WebSearch: 'online',
  WebFetch: 'online',
  Agent: null,
  AskUserQuestion: null,
} as const

export function toolCategory(name: string) {
  return Object.hasOwn(TOOL_CATEGORY, name)
    ? TOOL_CATEGORY[name as keyof typeof TOOL_CATEGORY]
    : 'connector'
}

/**
 * `restorable`: this call has a snapshot number in the root session's rounds and its round can
 * still be restored (the settlement line's 「可还原」). A Bash call that is says its files in the
 * task folder come back with the round (command-undo-copy); nothing else reads it.
 */
export function toolRowEffect(
  outcome: ToolOutcomeViewContract | null,
  toolName: string,
  restorable?: boolean,
) {
  if (!outcome) return null
  const category = toolCategory(toolName)
  const reversibility = outcome.reversibility ?? 'unknown'
  const did =
    outcome.state !== 'completed' ||
    category === null ||
    category === 'read' ||
    category === 'search' ||
    ((category === 'write' || category === 'delete') && outcome.isError !== false)
      ? null
      : category
  return {
    didKey: did === null ? null : (`tool.did.${did}` as const),
    undoKey:
      did === null || did === 'online' || reversibility === 'revertible'
        ? null
        : reversibility === 'irreversible'
          ? ('confirm.irreversible' as const)
          : reversibility === 'unknown' && (category === 'write' || category === 'delete')
            ? ('confirm.undo.unknownFile' as const)
            : reversibility === 'unknown' && category === 'command' && restorable === true
              ? ('confirm.undo.commandRestored' as const)
              : (`confirm.undo.${reversibility}` as const),
    marker: toolMarker(outcome) !== null,
    loginServerId:
      outcome.source === 'connector-unauthorized' ? serverIdOfMappedName(toolName) : null,
  }
}

/**
 * A sandbox receipt already explains failure; never stack an extra marker on it. A step row's red
 * 「没做成」 follows the step's ending instead (stream-progress §步骤组「一步的结局」); there this only
 * keeps the irreversible mark off a failed call.
 */
export function toolMarker(outcome: ToolOutcomeViewContract | null) {
  if (outcome === null || outcome.sandbox !== undefined) return null
  if (outcome.state === 'completed' && outcome.isError === true) return 'failed' as const
  return outcome.reversibility === 'irreversible' && outcome.isError !== true
    ? ('irreversible' as const)
    : null
}

/**
 * A call that ran to its end and went through. Only such a row says what it did in the past tense;
 * one that reported an error, was refused, stopped or never ran keeps the sentence it had, and its
 * marker or closure line says the rest.
 */
export function toolDone(outcome: ToolOutcomeViewContract | null): boolean {
  return outcome !== null && outcome.state === 'completed' && outcome.isError !== true
}
