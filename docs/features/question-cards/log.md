# question-cards · 记录

## 评审 · 2026-12-15 · 审过 00ce59e9

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

发现：

- [major] 提问卡移除工具标题后，原有详情入口去向不明 · 证据：`docs/features/question-cards/spec.md` §对旧规格的替换与增补、验收 1、12；`docs/features/stream-progress/spec.md` §对 02 §阶段 2 做的组件 的改动仍要求 `ToolRow` 可展开查看输入和输出，新稿只替换了提问槽位 · 明确保留详情入口的位置并补验收，若要撤去则点名替换对应条款。 · 已修 8363f709
- [major] 提交失败后重查也失败，草稿可能丢失 · 证据：`docs/features/question-cards/spec.md` §逐题操作、验收 10；`runtime/session-store.ts` 的 `refreshPending` 只读推演得到同一请求 `Q → null → Q`，而 `AskWidget.tsx` 的草稿存在组件内，卸载即丢失 · 补测投递失败、重查失败、同一请求恢复的连续过程，明确恢复后保留草稿且不自动重投。 · 已修 8363f709

## 评审 · 2026-12-15 · 审过 adf34bcb

结论：不通过。评审者为另一个只读的 Codex 会话，第二轮。

突变：0 个。spec 阶段不跑突变

发现：

- [major] 提问连续失败后缺少用户可触发的恢复路径 · 证据：`docs/features/question-cards/spec.md` §发送失败和恢复、验收 10；`runtime/session-store.ts` 的 `refreshPending` 在明确失败后清空待答，提问不经 `HostConfirm`，`ChatProvider.tsx` 的窗口聚焦也只刷新模型，单会话静置时没有下一次查询，重开又可能丢失草稿 · 明确同一会话内手动重查的入口，并从该入口验证草稿恢复和不自动重投。 · 不修：现有入口无法同时做到手动重查和保留草稿。新增「重试」需另批，已列入 spec「开放问题」。验收 10 仅核对已有查询恢复同一请求时草稿不丢、不自动重投。

只读核对 dev `8cc87577`，以下路径相对 `apps/desktop/src/renderer/src/`。点当前会话时，`lib/session-page.ts` → `rowPress` 只返回列表前的画面或不动作。`runtime/ChatProvider.tsx` → `ChatProvider` 聚焦时不查待答，`runtime/session-list.ts` → `SessionListStore.refresh` 只刷新列表。切换后重开会重建 `ChatProvider`，`components/composer/AskWidget.tsx` → `AskWidget` 的本地草稿不会随会话重建。`runtime/session-store.ts` → `SessionStore.attach` 收到审批广播会调用 `refreshPending`，但提问本身不发这种广播。停止或发送会结束或回答原题，不能用作重查。

## 评审 · 2026-12-15 · 审过 cfb27958

结论：通过。评审者为另一个只读 Codex 会话，第三轮，也是本 spec 的最后一轮。剩一条 major 按最后一轮规则交 owner。

突变：0 个。spec 阶段不跑突变。

- [major] 提问连续失败后仍缺少主动恢复入口 · 证据：`docs/features/question-cards/spec.md` §发送失败和恢复、§验收标准第 10 条、§开放问题。现有广播可触发重查，但单会话静置可能一直无法恢复，切走重开可能丢失草稿 · 交 owner，建议：转 ready 前批准增加仅重查待答、不自动提交的「重试」入口，并补齐失败样式和验收。
