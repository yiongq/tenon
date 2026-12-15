# question-cards · 记录

## 评审 · 2026-12-15 · 审过 00ce59e9

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

发现：

- [major] 提问卡移除工具标题后，原有详情入口去向不明 · 证据：`docs/features/question-cards/spec.md` §对旧规格的替换与增补、验收 1、12；`docs/features/stream-progress/spec.md` §对 02 §阶段 2 做的组件 的改动仍要求 `ToolRow` 可展开查看输入和输出，新稿只替换了提问槽位 · 明确保留详情入口的位置并补验收，若要撤去则点名替换对应条款。 · 已修 8363f709
- [major] 提交失败后重查也失败，草稿可能丢失 · 证据：`docs/features/question-cards/spec.md` §逐题操作、验收 10；`runtime/session-store.ts` 的 `refreshPending` 只读推演得到同一请求 `Q → null → Q`，而 `AskWidget.tsx` 的草稿存在组件内，卸载即丢失 · 补测投递失败、重查失败、同一请求恢复的连续过程，明确恢复后保留草稿且不自动重投。 · 已修 8363f709
