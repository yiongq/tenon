# question-cards · plan

## 当前 / 需要你

当前：第 1 步已起草，Status 为 draft。下一步协调者核对局部令牌、设计缺口和跨份回链。走查并入最后的统一走查。
需要你：核对 spec「开放问题」的建议和设计系统缺态。确认设计并完成草稿评审后，转 ready 需另行点名 question-cards。

## 步骤

- [x] 1. 读任务、原型、设计系统、旧规格和实现，按 C5–C7 起草 spec、决策卡及计划，补旧规格页头回链。只改文档。
- [ ] 2. 依赖 1。协调者与输入框、外壳、审批卡核对位置和令牌，合并时同步总参考、索引并核对总览。独立评审草稿，记录处置，核对设计批准与 owner 点名 ready，另核实施授权。
- [ ] 3. 依赖 2。先写回归，核对 `apps/desktop/e2e/ask.spec.ts` 原来末题跳过即提交、逐题下一步及「无偏好」的断言，改期望逐项在 log.md 记「测试改动」。`apps/desktop/src/renderer/src/components/thread/ToolRow.tsx` → `ToolRow` 接提问，`components/composer/ComposerSlots.tsx` → `SlotContent`、`lib/composer-slots.ts` → `composerSlot` 撤去重复入口，`components/thread/ScrollToLatest.tsx` → `ScrollToLatest` 协调返回，覆盖验收 1–3。
- [ ] 4. 依赖 3。其余路径相对 `apps/desktop/src/renderer/src/`。`components/composer/AskWidget.tsx` → `AskWidget`、`lib/ask.ts` → `withPick`、`withOther`、`answerOf`、`answersOf` 核对翻页和草稿，`runtime/session-store.ts` → `SessionStore.answerQuestion` 核对一次发送和失败重试，覆盖 4–11。
- [ ] 5. 依赖 4。`components/thread/AskSummaryCard.tsx` → `AskSummaryCard`、`lib/ask.ts` → `summaryOf` 核对重画与长文本，更新 `apps/desktop/src/i18n/locales/{zh-CN,en}/common.json`，覆盖 11–13。
- [ ] 6. 依赖 5。按仓库入口跑格式、lint、类型、相关单测和 spec-check。桌面用例交 CI，核对准确提交结果。新上下文独立评审，结论和复核进 log.md。
- [ ] 7. 对照验收逐条核对 1–14。走查并入最后的统一走查，先核对执行授权，再用假数据现场录制、逐项确认，确认 README 命令与预算。
- [ ] 8. 清理临时材料，核对旧测试改动、待办去处、索引和检查结果，保留走查记录。
- [ ] 9. owner 验收 → 改 Status

## 交接

2026-12-15 · `docs/ui-cards` 基于 `8cc87577`。PR #156 已合入 dev，PR 头 `abd5d3df` 的 ci-ok 通过，合入提交的 spec-check、e2e 第 3/5 片及 ci-ok 失败。本分支未见开放 PR。文档自检无拦截，旧文档告警、索引与报告缺口由协调者复核。仓库格式配置排除 Markdown，新稿另用临时配置检查。现有单测因共享队列锁不可写未启动。当前仅未提交文档草稿，无实施、验收或状态批准。第 2 步从设计缺态和公共索引协调接手。

## Open

- 第 2 步按 spec「开放问题」逐项核对末题、回看、其他和失败图，凭 owner 批准的组件状态定稿。同步确认外壳对返回浮钮的归属与 reply-parts 局部例外。
