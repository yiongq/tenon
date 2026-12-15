# question-cards · plan

## 当前 / 需要你

当前：第 2 步进行中。第二轮评审未通过，已核对现有查询路径并收窄恢复承诺，待协调者提交后做第三轮（最后一轮）复审。仍为 draft。走查并入最后的统一走查。
需要你：验收 10 只保证已有查询恢复同一请求时保留草稿、不自动重投。连续失败后若要主动恢复，建议另批失败提示里的「重试」，只查待答，需补入口与失败样式。维持现状时静置可能一直无卡，切走重开可能丢草稿。另核对 spec「开放问题」和设计系统缺态。确认设计并完成草稿评审后，转 ready 需另行点名 question-cards。

## 步骤

- [x] 1. 读任务、原型、设计系统、旧规格和实现，按 C5–C7 起草 spec、决策卡及计划，补旧规格页头回链。只改文档。
- [ ] 2. 依赖 1。协调者与输入框、外壳、审批卡核对位置和令牌，合并时同步总参考、索引并核对总览。独立评审草稿，记录处置，核对设计批准与 owner 点名 ready，另核实施授权。
  - [x] 2.1 第一轮草稿修订。保留提问详情入口，补齐提交和重查连续失败后同一请求恢复的验收。评审原文和处置见 log.md。
  - [x] 2.2 第二轮草稿修订。核实没有保留草稿的手动重查入口，列入开放问题，验收 10 按已有广播触发的查询验证。
- [ ] 3. 依赖 2。先写回归，核对 `apps/desktop/e2e/ask.spec.ts` 原来末题跳过即提交、逐题下一步及「无偏好」的断言，改期望逐项在 log.md 记「测试改动」。`apps/desktop/src/renderer/src/components/thread/ToolRow.tsx` → `ToolRow` 接提问，保留卡下 `ToolDetails` 开合入口，`components/composer/ComposerSlots.tsx` → `SlotContent`、`lib/composer-slots.ts` → `composerSlot` 撤去重复入口，`components/thread/ScrollToLatest.tsx` → `ScrollToLatest` 协调返回，覆盖验收 1–3、15。
- [ ] 4. 依赖 3。其余路径相对 `apps/desktop/src/renderer/src/`。`components/composer/AskWidget.tsx` → `AskWidget`、`lib/ask.ts` → `withPick`、`withOther`、`answerOf`、`answersOf` 核对翻页和草稿，`runtime/session-store.ts` → `SessionStore.answerQuestion` 核对一次发送和失败重试，先复现提交失败、重查明确失败、同一请求恢复时丢草稿的问题，再验证恢复后未自动重投，覆盖 4–11。
- [ ] 5. 依赖 4。`components/thread/AskSummaryCard.tsx` → `AskSummaryCard`、`lib/ask.ts` → `summaryOf` 核对重画与长文本，更新 `apps/desktop/src/i18n/locales/{zh-CN,en}/common.json`，覆盖 11–13、15。
- [ ] 6. 依赖 5。按仓库入口跑格式、lint、类型、相关单测和 spec-check。桌面用例交 CI，核对准确提交结果。新上下文独立评审，结论和复核进 log.md。
- [ ] 7. 对照验收逐条核对 1–15。走查并入最后的统一走查，先核对执行授权，再用假数据现场录制、逐项确认，确认 README 命令与预算。
- [ ] 8. 清理临时材料，核对旧测试改动、待办去处、索引和检查结果，保留走查记录。
- [ ] 9. owner 验收 → 改 Status

## 交接

2026-12-15 · `docs/ui-cards`，第二轮审过 HEAD `adf34bcb`，远端 dev 为 `8cc87577`。本分支未见开放 PR，当前提交 CI 未核实。只改草稿，未提交、未实施、未改状态。协调者提交后请最后一轮复审核对验收 10 的条件与 log.md 所记限制。手动重查仍待 owner 决定，勿据此新增入口。

## Open

- 第 2 步先核对是否另批失败提示里的「重试」。按 spec「开放问题」逐项核对末题、回看、其他和失败图，凭 owner 批准的组件状态定稿。同步确认外壳对返回浮钮的归属与 reply-parts 局部例外。
