export {
  defineEvent,
  defineRoute,
  invokeRoute,
  ipcErrorSchema,
  ipcResultSchema,
  registerRoute,
} from './route.js'
export type {
  EventDef,
  EventPayload,
  IpcError,
  IpcInvokerLike,
  IpcMainLike,
  IpcResult,
  RouteDef,
  RouteHandler,
  RouteRequest,
  RouteResponse,
} from './route.js'
export {
  chatContinue,
  chatEvent,
  chatEventSchema,
  chatNew,
  chatQueueAct,
  chatQueueEvent,
  chatSend,
  chatSendNow,
  chatStop,
  closureSourceSchema,
  executionStateSchema,
  providerErrorCodeSchema,
  runEndReasonSchema,
  sessionIdSchema,
  toolOutcomeViewSchema,
  toolOutcomeViewShape,
} from './ipc/chat.js'
export type { ChatEvent, RunEndReasonContract, ToolOutcomeViewContract } from './ipc/chat.js'
export {
  configGet,
  configLocale,
  configPatchSchema,
  configSchema,
  configSet,
  localeSchema,
  localeSettingSchema,
} from './ipc/config.js'
export type { Config, ConfigPatch, Locale, LocaleSetting } from './ipc/config.js'
export {
  confirmKindSchema,
  confirmReasonSchema,
  confirmRequestEvent,
  confirmRequestEventPayloadSchema,
  confirmRequestSchema,
  confirmTargetSchema,
  flaggedCategorySchema,
  requiredFactKeys,
  reversibilitySchema,
} from './ipc/confirm.js'
export type { ConfirmRequestInput } from './ipc/confirm.js'

// Tenant policy (spec 02 §`HostAdapter.policy`): what 6b's bridge frames and a managed policy file
// are checked with.
export { policyStateSchema } from './policy.js'
export type { PolicyStateContract } from './policy.js'
export {
  PROTOCOL_FRAME_TYPES,
  checkTenantAssertion,
  classifyFrameType,
  decodeFrame,
  derivedTenantIdFromCredential,
  frameEmptyBodySchema,
  frameEnvelopeSchema,
  frameErrorBodySchema,
  frameErrorCodeSchema,
  frameHelloBodySchema,
  frameWelcomeBodySchema,
  isProtocolFrameType,
  negotiateVersion,
} from './bridge/frame.js'
export type {
  DerivedTenantId,
  FrameCheck,
  FrameDecodeResult,
  FrameEnvelope,
  FrameErrorBody,
  FrameErrorCode,
  FrameHeader,
  FrameHelloBody,
  FrameNegotiationResult,
  FrameTypeKind,
  FrameWelcomeBody,
  ProtocolFrame,
  ProtocolFrameType,
  ProtocolSupport,
} from './bridge/frame.js'
export {
  EVENT_CHANNELS,
  ROUTE_CHANNELS,
  ipcEvents,
  ipcRoutes,
  isEventChannel,
  isRouteChannel,
} from './registry.js'

// Reading the stored conversation (spec 01 step 13): the two session routes and the message
// shapes they carry. Writing stays on `chat.send`.
export {
  SESSION_READ_LIMIT_MAX,
  canonicalSessionIdSchema,
  contentBlockSchema,
  messageRowSchema,
  sessionLatest,
  sessionMessages,
} from './ipc/session.js'
export type { ContentBlockContract, MessageRowContract } from './ipc/session.js'
// Spec 02 plan step 18: the profile, the workspace and the draft before a session exists.
export {
  sessionFacts,
  sessionFactsResponse,
  sessionSelectProfile,
  workspacePick,
  workspaceRemove,
  workspaceResultSchema,
  workspaceUsePrefill,
} from './ipc/session.js'
export type { SessionFactsResponse, WorkspaceResult } from './ipc/session.js'
// Spec 06: the approval mode and folder grants.
export {
  approvalModeSchema,
  pendingGrantSchema,
  sessionSetApprovalMode,
  workspaceAccess,
  workspaceGrant,
  workspaceRevokeAccess,
} from './ipc/session.js'
export type { ApprovalMode, PendingGrant, WorkspaceGrantResult } from './ipc/session.js'
// Spec 02 plan step 19: the session's own model choice.
export {
  sessionModelChoice,
  sessionModelChoiceResponse,
  sessionSelectModel,
} from './ipc/session.js'
export type { SessionModelChoice } from './ipc/session.js'
// session-basics: the list of conversations, and renaming, marking and deleting them.
export {
  SESSION_BATCH_MAX,
  SESSION_FIRST_TEXT_MAX,
  SESSION_TITLE_MAX,
  sessionDelete,
  sessionDeletePreview,
  sessionList,
  sessionListItemSchema,
  sessionMark,
  sessionRename,
} from './ipc/session.js'
export type { SessionListItem } from './ipc/session.js'

// Provider settings (spec 01 step 14): what the settings card reads and writes. A secret value
// has no field to travel in — see ipc/provider.ts.
export {
  PROVIDER_VALUE_MAX_LENGTH,
  providerConfigKeySchema,
  providerConfigure,
  providerEntrySchema,
  providerList,
  providerModelSchema,
  providerRefusalSchema,
  providerSelect,
  providerWriteErrorCodeSchema,
  providerWriteResultSchema,
} from './ipc/provider.js'
export type {
  ProviderConfigKeyContract,
  ProviderEndpoint,
  ProviderEntryContract,
  ProviderRefusal,
  ProviderWriteErrorCode,
  ProviderWriteResult,
} from './ipc/provider.js'
export { configSetRequestSchema, providerSelectionSchema } from './ipc/config.js'
export type { ConfigSetRequest, ProviderSelection } from './ipc/config.js'

// M6 §IPC: custom vendors — the instances in config.json, the presets and their routes.
export {
  CUSTOM_ID_REGEX,
  customModelSchema,
  customProviderIdSchema,
  customVendorCancelProbe,
  customVendorCreate,
  customVendorDelete,
  customVendorErrorCodeSchema,
  customVendorFetchModels,
  customVendorList,
  customVendorProbe,
  customVendorSchema,
  customVendorUpdate,
  customVendorWriteResultSchema,
  probeReasonSchema,
  probeSnapshotSchema,
  vendorPresetSchema,
  wireSchema,
} from './ipc/custom-vendor.js'
export type { CustomVendorContract, CustomVendorErrorCode } from './ipc/custom-vendor.js'

// Spec 02 plan step 12: the decision summary, the only half of a decision that crosses IPC.
export {
  approvalCurrent,
  approvalList,
  approvalRespond,
  approvalResume,
  pendingRootSchema,
  decisionSummaryCodeSchema,
  decisionSummaryReadCodeSchema,
  decisionSummarySchema,
} from './ipc/approval.js'
export type { DecisionSummaryContract } from './ipc/approval.js'

// Spec 02 plan step 20: whether a root session has a Run in progress, as main sees it.
export { runStateEvent } from './ipc/run.js'
export type { RunState } from './ipc/run.js'

export * from './ipc/mcp.js'

export * from './ipc/sandbox.js'

export { snapshotRounds, snapshotPreview, snapshotRestore } from './ipc/snapshot.js'

export * from './ipc/inspector.js'
