import type { TFunction } from 'i18next'
import type { McpServerView } from '@tenon-app/contracts'
import { visible } from './visible'

/**
 * The one line a tool call shows (spec 02 §界面范围 `ToolRow`): a sentence by tool name, with the
 * argument that says what it touches; a tool the catalogue does not name — a connector's — gets the
 * generic sentence with its name. Arguments are content: shown as they are, never as JSON, with the
 * card's escaping (②′) — a row must not read differently from the card under it.
 */
const SLOT: Readonly<Record<string, { readonly key: string; readonly arg: string } | null>> = {
  Read: { key: 'path', arg: 'file_path' },
  Write: { key: 'path', arg: 'file_path' },
  Edit: { key: 'path', arg: 'file_path' },
  Delete: { key: 'path', arg: 'file_path' },
  Bash: { key: 'command', arg: 'command' },
  Glob: { key: 'pattern', arg: 'pattern' },
  Grep: { key: 'pattern', arg: 'pattern' },
  WebSearch: { key: 'query', arg: 'query' },
  WebFetch: { key: 'url', arg: 'url' },
  Agent: { key: 'description', arg: 'description' },
  AskUserQuestion: null,
}

/** The value actually displayed in a named tool's slot, shared with answered-card comparisons. */
export function toolSlotValue(name: string, input: Readonly<Record<string, unknown>>): string {
  const slot = SLOT[name]
  const value = slot === undefined || slot === null ? undefined : input[slot.arg]
  return typeof value === 'string' ? visible(value) : ''
}

/**
 * `done`: the call finished and went through, so the row says what it did (「读取了 …」, `Wrote …`)
 * instead of what it is doing. A call that failed, was refused or never ran keeps the plain sentence.
 */
export function toolSentence(
  t: TFunction,
  name: string,
  input: Readonly<Record<string, unknown>>,
  servers: readonly Pick<McpServerView, 'displayName' | 'toolViews'>[] = [],
  done = false,
): string {
  if (!Object.hasOwn(SLOT, name)) {
    for (const server of servers) {
      const tool = server.toolViews.find((entry) => entry.mappedName === name)
      if (tool) {
        const named = { server: visible(server.displayName), tool: visible(tool.originalName) }
        return done ? t('tool.past.generic', named) : t('tool.generic', named)
      }
    }
    const toolName = { toolName: visible(name) }
    return done ? t('tool.past.genericMapped', toolName) : t('tool.genericMapped', toolName)
  }
  const scope = done ? 'tool.past' : 'tool'
  const slot = SLOT[name]
  if (slot === null || slot === undefined) return t(`${scope}.${name}` as never)
  return String(t(`${scope}.${name}` as never, { [slot.key]: toolSlotValue(name, input) } as never))
}

/** The argument a queued row names (§最小审批卡「排队行」): the path or the command. */
export function toolObject(name: string, input: Readonly<Record<string, unknown>>): string {
  const slot = SLOT[name]
  const value = slot === undefined || slot === null ? undefined : input[slot.arg]
  return typeof value === 'string' ? value : name
}
