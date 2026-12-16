# question-cards · plan

## 当前 / 需要你

当前：第 3–5 步已实现。第 6 步的格式、lint、类型、相关单测和未提交差异的独立预审、复核已做。规格检查仍有评审记录阻断，待协调者提交后核对该提交的正式评审和 CI。第 2 步剩总参考、索引与总览，由协调者合并时同步。

需要你：无。owner 已点名 ready、批准设计系统清单 1–20 并授权开工。第 7 步仍并入统一现场走查。

## 步骤

- [x] 1. 读任务、原型、设计系统、旧规格和实现，按 C5–C7 起草 spec、决策卡及计划，补旧规格页头回链。只改文档。
- [ ] 2. 依赖 1。协调者与输入框、外壳、审批卡核对位置和令牌，合并时同步总参考、索引并核对总览。独立评审草稿，记录处置，核对设计批准与 owner 点名 ready，另核实施授权。
  - [x] 2.1 第一轮草稿修订。保留提问详情入口，补齐提交和重查连续失败后同一请求恢复的验收。评审原文和处置见 log.md。
  - [x] 2.2 第二轮草稿修订。核实没有保留草稿的手动重查入口，列入开放问题，验收 10 按已有广播触发的查询验证。
  - [x] 2.3 已记录第三轮结论，落实 owner 对六条开放问题的决定。去处见 log.md「owner 决定 · 2026-12-16」。
- [x] 3. 依赖 2。先为 dev 已有的丢草稿缺陷写失败回归测试，再改提问卡。按验收 10 在 `apps/desktop/test/session-store.test.ts` 和 `apps/desktop/e2e/ask.spec.ts` 覆盖提交失败、重查也失败、原请求恢复，先复现各页草稿丢失。核对 `apps/desktop/e2e/ask.spec.ts` 原来末题跳过即提交、逐题下一步及「无偏好」的断言，改期望逐项在 log.md 记「测试改动」。`apps/desktop/src/renderer/src/components/thread/ToolRow.tsx` → `ToolRow` 接提问，保留卡下 `ToolDetails` 开合入口，`components/composer/ComposerSlots.tsx` → `SlotContent`、`lib/composer-slots.ts` → `composerSlot` 撤去重复入口，`components/thread/ScrollToLatest.tsx` → `ScrollToLatest` 协调返回，覆盖验收 1–3、15。
- [x] 4. 依赖 3。其余路径相对 `apps/desktop/src/renderer/src/`。`components/composer/AskWidget.tsx` → `AskWidget`、`lib/ask.ts` → `withPick`、`withOther`、`answerOf`、`answersOf` 核对翻页和草稿，`runtime/session-store.ts` → `SessionStore.answerQuestion`、`SessionStore.refreshPending` 核对提交和重查。修复连续失败后丢草稿的问题，补「重试」只查一次、零次提交的单测和桌面用例，验证同一请求恢复及已结束两条路径，覆盖 4–11。
- [x] 5. 依赖 4。`components/thread/AskSummaryCard.tsx` → `AskSummaryCard`、`lib/ask.ts` → `summaryOf` 核对重画与长文本，更新 `apps/desktop/src/i18n/locales/{zh-CN,en}/common.json`，覆盖 11–13、15。
- [ ] 6. 依赖 5。按仓库入口跑格式、lint、类型、相关单测和 spec-check。桌面用例交 CI，核对准确提交结果。新上下文独立评审，结论和复核进 log.md。
- [ ] 7. 对照验收逐条核对 1–15。走查并入最后的统一走查，先核对执行授权，再用假数据现场录制、逐项确认，确认 README 命令与预算。
- [ ] 8. 清理临时材料，核对旧测试改动、待办去处、索引和检查结果，保留走查记录。
- [ ] 9. owner 验收 → 改 Status

## 交接

2026-12-16 · `docs/ui-cards`，基于 `2dc8c396` 的未提交改动。提交失败后重查也失败导致丢草稿已先复现，修复后手动与广播两条单测均通过。审批与会话打开逻辑不动。第 6 步接正式评审和 CI。9 个文件 247 项单测通过，两项预审问题已处理，见 log.md 实施记录。PR #159 当前提交和 CI 未核实。协调者核对跨规格评审记录及轮次提示，提交后由独立评审绑定实际提交，核对桌面测试和规格检查，再并入统一走查。

## Open

（无）
