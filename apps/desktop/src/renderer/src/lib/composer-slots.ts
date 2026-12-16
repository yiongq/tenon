import type { McpServerView } from '@tenon-app/contracts'

/**
 * What the slot above the composer holds: a waiting approval first (stream-progress
 * §审批卡的位置与排队「先后」), and only with neither the first connection's 「正在连接」 line.
 */
export function composerSlot(
  waiting: 'approval' | 'question' | null,
  servers: readonly McpServerView[],
) {
  if (waiting === 'question') return null
  if (waiting !== null) return { kind: waiting } as const
  const server = servers.find(
    (s) => s.enabled && !s.needsConsent && s.status.phase === 'connecting' && s.status.firstConnect,
  )
  return server ? ({ kind: 'connecting', name: server.displayName } as const) : null
}
