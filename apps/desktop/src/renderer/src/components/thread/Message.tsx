import { MessagePrimitive } from '@assistant-ui/react'
import type { JSX } from 'react'
import { useTranslation } from 'react-i18next'
import { ClampBox } from '@/components/ui/clamp-box'
import { USER_MESSAGE_CLAMP } from '@/lib/clamp'
import { blockRegistry, userBlockRegistry } from './block-registry'
import { AssistantActionBar, UserActionBar } from './MessageActions'
import { RunEndCard } from './RunEndCard'

/**
 * Right-aligned bubble, width-capped, at the shared interface body size. A message
 * longer than a screen's worth stops at a fixed height with 「显示更多」 (lib/clamp.ts).
 */
export function UserMessage(): JSX.Element {
  const { t } = useTranslation()
  return (
    <MessagePrimitive.Root
      data-testid="user-message"
      data-role="user"
      className="group/msg flex w-full flex-col items-end"
    >
      <h3 className="sr-only">{t('thread.you')}</h3>
      <div className="max-w-[80%] rounded-md bg-role-user-bubble px-4 py-2 font-sans text-body text-text-primary">
        <ClampBox rule={USER_MESSAGE_CLAMP} testId="user-message-body">
          <MessagePrimitive.Parts components={userBlockRegistry} />
        </ClampBox>
      </div>
      <output className="sr-only" />
      <UserActionBar />
    </MessagePrimitive.Root>
  )
}

/** Full-width prose; serif body font per AGENTS.md「界面无衬线 / 助手正文衬线」. */
export function AssistantMessage(): JSX.Element {
  const { t } = useTranslation()
  return (
    <MessagePrimitive.Root
      data-testid="assistant-message"
      data-role="assistant"
      className="group/msg flex w-full flex-col items-start gap-2"
    >
      <h3 className="sr-only">{t('thread.assistant')}</h3>
      {/* reply-parts 第 4 步：分组可能把整条消息的步骤画在前一条，空容器不占间距。 */}
      <div className="reply-parts flex w-full flex-col gap-2 text-text-primary empty:hidden">
        <MessagePrimitive.Parts components={blockRegistry} />
      </div>
      <RunEndCard />
      <AssistantActionBar />
    </MessagePrimitive.Root>
  )
}
