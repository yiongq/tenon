import type { TFunction } from 'i18next'
import type { McpServerView } from '@tenon-app/contracts'
import type { ToolPart } from '../runtime/thread-model'
import type { StepKind, SummaryItem } from './step-groups'
import { toolSentence } from './tool-sentence'

/**
 * A step group's words, in pieces (stream-progress §步骤组「做完」, 验收 22): what Tenon writes, and
 * the parts that come from a tool's arguments, a connector's display name or a tool's own name, each
 * its own piece so a view can set it apart and cut only it. Never found again in a joined sentence:
 * the sentence is built with a stand-in for each such value and split at the stand-ins. `visible()`
 * escapes every control character in a value, so no value can hold one.
 */
export interface Piece {
  readonly text: string
  /** From the tool's input or a connector: untrusted, shown in the object's colour. */
  readonly param: boolean
}

type Servers = readonly Pick<McpServerView, 'displayName' | 'toolViews'>[]

const MARK = '\u0000'

/** A call's sentence (the row's own, `toolSentence`), with each value it names as its own piece. */
export function sentencePieces(
  t: TFunction,
  name: string,
  input: Readonly<Record<string, unknown>>,
  servers: Servers = [],
  done = false,
): Piece[] {
  const values: string[] = []
  const standIn = (value: string): string => {
    values.push(value)
    return `${MARK}${String(values.length - 1)}${MARK}`
  }
  // The same function the row uses, its values swapped for stand-ins: the words cannot drift.
  const marked = toolSentence(
    ((key: string, options?: Record<string, unknown>) =>
      t(
        key as never,
        (options === undefined
          ? undefined
          : Object.fromEntries(
              Object.entries(options).map(([slot, value]) => [
                slot,
                typeof value === 'string' && slot !== 'count' ? standIn(value) : value,
              ]),
            )) as never,
      )) as unknown as TFunction,
    name,
    input,
    servers,
    done,
  )
  const pieces: Piece[] = []
  let rest = marked
  for (let start = rest.indexOf(MARK); start >= 0; start = rest.indexOf(MARK)) {
    const end = rest.indexOf(MARK, start + 1)
    if (start > 0) pieces.push({ text: rest.slice(0, start), param: false })
    pieces.push({ text: values[Number(rest.slice(start + 1, end))] ?? '', param: true })
    rest = rest.slice(end + 1)
  }
  if (rest !== '') pieces.push({ text: rest, param: false })
  return pieces
}

export const DONE_KEY: Readonly<Record<StepKind, string>> = {
  read: 'summary.read',
  search: 'summary.search',
  edit: 'step.done.edit',
  delete: 'step.done.delete',
  command: 'summary.command',
  network: 'summary.online',
  connector: 'summary.connector',
  agent: 'step.done.agent',
}

/**
 * A finished group's one line from its items (`groupSummary`): items apart with 「，」, the kinds
 * that open a line with nothing done apart with 「、」; the step a line opens with in its plain
 * sentence, its values as pieces of their own.
 */
export function summaryPieces(
  t: TFunction,
  items: readonly SummaryItem[],
  servers: Servers = [],
): Piece[] {
  const pieces: Piece[] = []
  for (const [at, item] of items.entries()) {
    if (at > 0) {
      const kinds = item.kind === 'category' && items[at - 1]?.kind === 'category'
      pieces.push({ text: t(kinds ? 'step.kindSeparator' : 'step.separator'), param: false })
    }
    pieces.push(...itemPieces(t, item, servers))
  }
  return merged(pieces)
}

function itemPieces(t: TFunction, item: SummaryItem, servers: Servers): Piece[] {
  switch (item.kind) {
    case 'done':
      return [
        {
          text: String(t(DONE_KEY[item.key] as never, { count: item.count } as never)),
          param: false,
        },
      ]
    case 'lead':
      return [
        { text: t(`step.lead.${item.key}` as never), param: false },
        ...leadSentence(t, item.step, servers),
      ]
    case 'more':
      return [
        {
          text: String(t(`step.more.${item.key}` as never, { count: item.count } as never)),
          param: false,
        },
      ]
    case 'category':
      return [{ text: t(`step.kind.${item.key}` as never), param: false }]
    case 'outcome':
      return [
        {
          text: String(t(`step.outcome.${item.key}` as never, { count: item.count } as never)),
          param: false,
        },
      ]
  }
}

/** The step a line opens with, as its row says it when it did not go through: the plain sentence. */
function leadSentence(t: TFunction, step: ToolPart, servers: Servers): Piece[] {
  return sentencePieces(t, step.name, step.input, servers, false)
}

/** Neighbouring pieces of Tenon's own words as one, so a view draws one span for them. */
function merged(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = []
  for (const piece of pieces) {
    const last = out.at(-1)
    if (last !== undefined && !last.param && !piece.param) {
      out[out.length - 1] = { text: last.text + piece.text, param: false }
    } else out.push(piece)
  }
  return out
}
