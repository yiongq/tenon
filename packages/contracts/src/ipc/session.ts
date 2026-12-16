import { z } from 'zod'
import { defineRoute } from '../route.js'
import { toolOutcomeViewSchema } from './outcome.js'
import {
  effortSchema,
  modelIdSchema,
  providerEndpointSchema,
  providerIdSchema,
  providerWriteResultSchema,
} from './provider.js'

/**
 * Reading the stored conversation (spec 01 §desktop 接线): the renderer restores the latest
 * session at startup and pages a session's messages. Writing is `chat.send` — there is no
 * IPC that appends to the tape.
 *
 * The shapes are written from the kernel's `MessageRow` / `ContentBlock`, which are the
 * camelCase form of the `message_projection` columns. They are restated here rather than
 * imported because contracts is bundled into the sandboxed preload and an import of the
 * kernel would drag the whole kernel in with it; a type-level test asserts the two
 * definitions stay mutually assignable, so a drift is a compile error rather than a
 * runtime surprise.
 *
 * Message content is UNTRUSTED: it is model output, and from phase 2 on it carries tool
 * results too. It crosses this boundary as data — the renderer prints it, never evaluates
 * it — and no field here is ever an i18n sentence.
 */

/** Mirrors the kernel's `MAX_READ_LIMIT`; the store refuses more and so does this schema. */
export const SESSION_READ_LIMIT_MAX = 1000

/**
 * Lowercase 8-4-4-4-12 hex — the kernel's `isCanonicalUuid`, restated for the same reason the
 * row shapes are (contracts must not import the kernel). Every id on the tape has this shape, so
 * an id that does not is a typo or a probe, and it is refused HERE rather than turned into a
 * bounded but pointless store read. `chat.send` refuses the same input one layer up; the two
 * boundaries agreeing is the point. A type-level test keeps this regex and the kernel's together.
 */
const CANONICAL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** A session id as the Tape writes it: a canonical UUID (spec 02 exports it for approval.*). */
export const canonicalSessionIdSchema = z.string().regex(CANONICAL_UUID, 'not a canonical uuid')

const limitSchema = z.number().int().min(1).max(SESSION_READ_LIMIT_MAX)
const orderSeqSchema = z.number().int().min(0)

const textBlockSchema = z.object({ type: z.literal('text'), text: z.string() })

const imageBlockSchema = z.object({
  type: z.literal('image'),
  mediaType: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
  data: z.string(),
})

/** The kernel content model, block for block (`ContentBlock` in provider/types.ts). */
export const contentBlockSchema = z.discriminatedUnion('type', [
  textBlockSchema,
  z.object({
    type: z.literal('thinking'),
    text: z.string(),
    signature: z.string(),
    provider: z.string(),
    providerModel: z.string(),
  }),
  z.object({
    type: z.literal('redacted-thinking'),
    data: z.string(),
    provider: z.string(),
    providerModel: z.string(),
  }),
  z.object({
    type: z.literal('tool-request'),
    id: z.string(),
    name: z.string(),
    input: z.record(z.string(), z.unknown()),
  }),
  z.object({
    type: z.literal('tool-response'),
    id: z.string(),
    content: z.array(z.union([textBlockSchema, imageBlockSchema])),
    isError: z.boolean(),
  }),
  imageBlockSchema,
])
export type ContentBlockContract = z.infer<typeof contentBlockSchema>

/** `message_projection` as the port hands it over: ids and ordinals kept, tenant dropped. */
export const messageRowSchema = z.object({
  sessionId: canonicalSessionIdSchema,
  messageId: z.string().min(1),
  /** `entry_id` of the message's FIRST fact: the stable sort key a revision never moves. */
  orderSeq: orderSeqSchema,
  role: z.enum(['user', 'assistant']),
  status: z.enum(['complete', 'aborted', 'error']),
  content: z.array(contentBlockSchema),
  /** `entry_id` of the fact this content came from — a revision DOES move this one. */
  entryId: orderSeqSchema,
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  /**
   * Spec 02 (01 修补 6): on an assistant row with tool calls, `calls[i]` belongs to its i-th
   * `tool-request` block — its key, and its closed outcome or null while it has none. Assembled by
   * the kernel; a redraw after a restart reads it where the live view read `tool-outcome`.
   */
  calls: z
    .array(z.object({ callKey: z.string().min(1), outcome: toolOutcomeViewSchema.nullable() }))
    .readonly()
    .exactOptional(),
})
export type MessageRowContract = z.infer<typeof messageRowSchema>

/** The newest session that has messages, and the last `limit` of them. `null` = nothing stored. */
export const sessionLatest = defineRoute('session.latest', {
  request: z.object({ limit: limitSchema }),
  response: z
    .object({ sessionId: canonicalSessionIdSchema, messages: z.array(messageRowSchema) })
    .nullable(),
})

/** One page of a session's messages. No cursor = the tail, which is where a reader opens. */
export const sessionMessages = defineRoute('session.messages', {
  request: z.object({
    sessionId: canonicalSessionIdSchema,
    limit: limitSchema,
    afterOrderSeq: orderSeqSchema.optional(),
    beforeOrderSeq: orderSeqSchema.optional(),
  }),
  response: z.array(messageRowSchema),
})

// ----- spec 02: the profile, the workspace and the draft before a session exists ------------------

/** Spec 06: a task's approval mode. */
export const approvalModeSchema = z.enum(['manual', 'auto'])
export type ApprovalMode = z.infer<typeof approvalModeSchema>

/**
 * A workspace answer (spec 02 §工作区「路由」; D11, A9): the whole list after the change, with where it
 * came from — or why nothing changed. Written like `providerWriteResultSchema`; the folders restate
 * the kernel's `WorkspaceSetPayload` (real absolute paths, `folders[0]` is where commands run).
 */
export const workspaceResultSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    folders: z.array(z.string().min(1)),
    origin: z.enum(['picked', 'dedicated']),
  }),
  z.object({
    ok: z.literal(false),
    code: z.enum(['not-cowork', 'unknown-session', 'not-in-list']),
  }),
])

/**
 * Folders picked or prefilled that were never 「以后都允许」 (spec 06 §界面「文件夹授权」; D42): none of
 * them is in the session yet. `token` names main's own copy of the paths — the only thing the
 * renderer hands back — and lives in main's memory, bound to this session, for one use.
 */
export const pendingGrantSchema = z.object({
  token: z.string().min(1),
  folders: z.array(z.string().min(1)).min(1),
})
export type PendingGrant = z.infer<typeof pendingGrantSchema>

const workspaceSelectionOkSchema = z.object({
  ok: z.literal(true),
  folders: z.array(z.string().min(1)),
  origin: z.enum(['picked', 'dedicated']),
  warning: z.literal('home').optional(),
})
const workspaceSelectionCodes = [
  'not-cowork',
  'unknown-session',
  'not-in-list',
  'root-folder',
] as const

const workspaceSelectionResultSchema = z.discriminatedUnion('ok', [
  workspaceSelectionOkSchema.extend({ pendingGrant: pendingGrantSchema.optional() }),
  z.object({ ok: z.literal(false), code: z.enum(workspaceSelectionCodes) }),
])
export type WorkspaceResult = z.infer<typeof workspaceSelectionResultSchema>

/** A grant's answer: the list after it, or `stale` — another session's, used or voided (D42). */
const workspaceGrantResultSchema = z.discriminatedUnion('ok', [
  workspaceSelectionOkSchema,
  z.object({ ok: z.literal(false), code: z.enum([...workspaceSelectionCodes, 'stale']) }),
])
export type WorkspaceGrantResult = z.infer<typeof workspaceGrantResultSchema>

/** Only the session: a folder never comes from the renderer, only from main's dialog or prefill. */
const workspaceTarget = z.object({ sessionId: canonicalSessionIdSchema }).strict()

/** Opens main's directory dialog (multiple folders); a cancel answers the list as it was. */
export const workspacePick = defineRoute('workspace.pick', {
  request: workspaceTarget,
  response: workspaceSelectionResultSchema,
})
/** Takes the prefill `config.json` holds (`lastWorkspaceFolders`) into the session's list. */
export const workspaceUsePrefill = defineRoute('workspace.usePrefill', {
  request: workspaceTarget,
  response: workspaceSelectionResultSchema,
})
/**
 * Answers a pending grant (D42): `session` adds the picked folders to this session only, `always`
 * also keeps the ones never granted in `config.json`'s `folderAccess`. A cancel calls nothing.
 */
export const workspaceGrant = defineRoute('workspace.grant', {
  request: z
    .object({
      sessionId: canonicalSessionIdSchema,
      token: z.string().min(1),
      choice: z.enum(['session', 'always']),
    })
    .strict(),
  response: workspaceGrantResultSchema,
})
/** The folders 「以后都允许」 kept, as main resolved them (real absolute paths). */
export const workspaceAccess = defineRoute('workspace.access', {
  request: z.object({}).strict(),
  response: z.object({ folders: z.array(z.string().min(1)) }),
})
/** Drops one kept folder; sessions using it keep it. Answers the list after. */
export const workspaceRevokeAccess = defineRoute('workspace.revokeAccess', {
  request: z.object({ folder: z.string().min(1) }).strict(),
  response: z.object({ folders: z.array(z.string().min(1)) }),
})
/** Removes one folder already in the list; the list falls back to the dedicated folder when empty. */
export const workspaceRemove = defineRoute('workspace.remove', {
  request: z.object({ sessionId: canonicalSessionIdSchema, folder: z.string().min(1) }).strict(),
  response: workspaceResultSchema,
})

/**
 * A session's profile and workspace (spec 02 §工作区「路由」): the Tape's once it is established, the
 * draft's before. A session neither established nor drafted is a chat with no workspace; phase 1's
 * sessions are established chats with none.
 *
 * `lastEndpoint` (only added): where the session's history last went — the host the kernel's
 * data-flow check compares with — so the model menu asks before the same switches it holds
 * (§模型选择「数据去向」). Absent before the first Run.
 *
 * `chosen` (only added): the provider of the session's own choice (①, the draft's before the session
 * exists) — confirmed in the menu when it was made, and sent with no data-flow check — so the menu
 * does not ask again for the host it already confirmed (rrE-1). Absent while the choice in effect is
 * a profile's default (②–⑤), which nobody confirmed.
 */
export const sessionFactsResponse = z.object({
  established: z.boolean(),
  profile: z.enum(['chat', 'cowork']),
  workspace: z
    .object({ folders: z.array(z.string().min(1)), origin: z.enum(['picked', 'dedicated']) })
    .nullable(),
  lastEndpoint: providerEndpointSchema.optional(),
  chosen: z.object({ providerId: z.string().min(1) }).optional(),
  /**
   * Spec 06 §档位怎么存、怎么切: the Tape's mode once established, the draft's choice or the default
   * before; always manual for a chat, and manual while the policy turns auto off (D40).
   */
  approvalMode: approvalModeSchema,
  /** The policy turns auto off: the menu has no auto item and the banner does not show (D40). */
  autoModeDisabled: z.literal(true).optional(),
})
export type SessionFactsResponse = z.infer<typeof sessionFactsResponse>

/** The home page's profile, into the draft; `established` once the session exists (H1). */
export const sessionSelectProfile = defineRoute('session.selectProfile', {
  request: z
    .object({ sessionId: canonicalSessionIdSchema, profile: z.enum(['chat', 'cowork']) })
    .strict(),
  response: z.discriminatedUnion('ok', [
    sessionFactsResponse.extend({ ok: z.literal(true) }),
    z.object({ ok: z.literal(false), code: z.literal('established') }),
  ]),
})

export const sessionFacts = defineRoute('session.facts', {
  request: z.object({ sessionId: canonicalSessionIdSchema }).strict(),
  response: sessionFactsResponse,
})

/**
 * Spec 06 §档位怎么存、怎么切: the draft's choice before the session exists, a `by: 'user'` fact
 * after, through the root's mailbox. `refused` while shutting down; a chat's or a child's id is
 * `not-cowork` (D41).
 */
export const sessionSetApprovalMode = defineRoute('session.setApprovalMode', {
  request: z.object({ sessionId: canonicalSessionIdSchema, mode: approvalModeSchema }).strict(),
  response: z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), mode: approvalModeSchema }),
    z.object({
      ok: z.literal(false),
      code: z.enum(['not-cowork', 'unknown-session', 'policy', 'refused']),
    }),
  ]),
})

// ----- spec 02: the session's own model choice (01 修补 6「给会话选模型」; M5, A11, M6) ------------

/**
 * One choice in the model menu: the session's `session/model_choice_set` (the draft's before the
 * session exists), and the new-session default of the profile it was made in plus `provider`. A
 * hand-typed id is accepted; `effort` must be one of the row's levels, or null for the default.
 */
export const sessionSelectModel = defineRoute('session.selectModel', {
  request: z.object({
    sessionId: canonicalSessionIdSchema,
    providerId: providerIdSchema,
    modelId: modelIdSchema,
    effort: effortSchema.nullable(),
    /**
     * Absent means row. confirm is for a kernel-held round; a row's own external-send
     * confirmation keeps row intent. This affects defaults only, never the kernel choice.
     */
    intent: z.enum(['row', 'effort', 'confirm']).optional(),
    /** Only the switch button supplies the host shown in the confirmation. */
    confirmedHost: z.string().min(1).optional(),
  }),
  response: z.union([
    providerWriteResultSchema,
    z.object({ ok: z.literal(false), code: z.literal('needs-confirm'), host: z.string().min(1) }),
  ]),
})

/**
 * The choice in force for this session, by the five layers (01 修补 6「五层解析」). M6 02 修补 2 adds
 * `probed` to `capabilitySource`: a custom vendor's row that passed its probe.
 */
export const sessionModelChoiceResponse = z.object({
  providerId: providerIdSchema,
  modelId: modelIdSchema,
  effort: effortSchema.nullable(),
  capabilitySource: z.enum(['builtin', 'user', 'synthesized', 'probed']),
})
export type SessionModelChoice = z.infer<typeof sessionModelChoiceResponse>

export const sessionModelChoice = defineRoute('session.modelChoice', {
  request: z.object({ sessionId: canonicalSessionIdSchema }),
  response: sessionModelChoiceResponse,
})

// ----- session-basics: the list of conversations and what is done to it -------------------------

/** A title, and the first text of a list row, are at most this many UTF-16 units (see `utf16Max`). */
export const SESSION_TITLE_MAX = 200
/** Restates the kernel's `FIRST_TEXT_MAX`; a test keeps the two equal (contracts imports no kernel). */
export const SESSION_FIRST_TEXT_MAX = 200
/** One list page, and one batch of ids, is at most this many. */
export const SESSION_BATCH_MAX = 200

/**
 * At most `max` UTF-16 units, the length `String.length` reports and the kernel cuts a first text by.
 * zod 4's own `max` counts code points, which would let a string of astral characters through at twice
 * the length.
 */
function utf16Max(max: number): (text: string) => boolean {
  return (text) => text.length <= max
}

/** Where the next page starts: strictly after this row in list order (`activeAt` desc, id asc). */
const sessionListCursorSchema = z
  .object({ activeAt: z.number().int(), sessionId: canonicalSessionIdSchema })
  .strict()

/**
 * One row of the list: a root session that has messages. `title` is the name the user gave it (null =
 * show the default), `firstText` the start of its first user message, `activeAt` the projection's
 * `updatedAt`; `archived` and `unread` are `session_meta`'s, `pinnedAt` the moment it was pinned.
 */
export const sessionListItemSchema = z.object({
  sessionId: canonicalSessionIdSchema,
  title: z
    .string()
    .min(1)
    .refine(utf16Max(SESSION_TITLE_MAX), { message: 'title is too long' })
    .nullable(),
  firstText: z
    .string()
    .refine(utf16Max(SESSION_FIRST_TEXT_MAX), { message: 'first text is too long' })
    .nullable(),
  activeAt: z.number().int(),
  pinnedAt: z.number().int().nullable(),
  archived: z.boolean(),
  unread: z.boolean(),
})
export type SessionListItem = z.infer<typeof sessionListItemSchema>

const sessionIdsSchema = z.array(canonicalSessionIdSchema).min(1).max(SESSION_BATCH_MAX)
const sessionIdsRequest = z.object({ sessionIds: sessionIdsSchema }).strict()

/** The root sessions with messages, archived ones included, newest first; one page at a time. */
export const sessionList = defineRoute('session.list', {
  request: z
    .object({
      limit: z.number().int().min(1).max(SESSION_BATCH_MAX),
      after: sessionListCursorSchema.optional(),
    })
    .strict(),
  response: z.object({
    items: z.array(sessionListItemSchema),
    next: sessionListCursorSchema.nullable(),
  }),
})

/** The title is as typed (up to 200 units); main trims it and an empty result clears the name. */
export const sessionRename = defineRoute('session.rename', {
  request: z
    .object({
      sessionId: canonicalSessionIdSchema,
      title: z.string().refine(utf16Max(SESSION_TITLE_MAX), { message: 'title is too long' }),
    })
    .strict(),
  response: z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), item: sessionListItemSchema }),
    z.object({ ok: z.literal(false), code: z.literal('unknown-session') }),
  ]),
})

/** Pin, unread and archive for up to 200 sessions at once; answers the rows it changed. */
export const sessionMark = defineRoute('session.mark', {
  request: z
    .object({
      sessionIds: sessionIdsSchema,
      pinned: z.boolean().optional(),
      unread: z.boolean().optional(),
      archived: z.boolean().optional(),
    })
    .strict()
    .refine(
      (request) =>
        request.pinned !== undefined ||
        request.unread !== undefined ||
        request.archived !== undefined,
      { message: 'sets nothing' },
    )
    .refine((request) => !(request.pinned === true && request.archived === true), {
      message: 'an archived session is not pinned',
    }),
  response: z.object({ items: z.array(sessionListItemSchema) }),
})

/** What a delete of these sessions would take: dedicated folders already made, and whether one runs. */
export const sessionDeletePreview = defineRoute('session.deletePreview', {
  request: sessionIdsRequest,
  response: z.object({ withFolder: z.number().int().min(0), running: z.boolean() }),
})

/** Deletes root sessions with their sub-agent sessions and folders, one after another. */
export const sessionDelete = defineRoute('session.delete', {
  request: sessionIdsRequest,
  response: z.object({
    deleted: z.array(canonicalSessionIdSchema),
    failed: z.array(canonicalSessionIdSchema),
  }),
})
