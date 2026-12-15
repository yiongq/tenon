# approval-card-look · plan

## 当前 / 需要你

当前：第 1 步已起草，Status 为 draft。下一步协调者核对旧条款、设计缺口，再作挑刺评审与可测性试译。走查并入最后的统一走查。
需要你：核对折叠、风险颜色、窄卡键帽和原型缺态。设计与评审问题处置后，转 ready 需另行点名 approval-card-look。

## 步骤

- [x] 1. 全文核对调研、原型、设计系统、实现与旧条款，按 C1–C4 起草 spec、决策卡、依据和计划，补旧规格页头回链。只改文档。
- [ ] 2. 依赖 1。协调者核对折叠与窄版设计、令牌例外、权限边界和各路回链，合并时同步总参考、索引并核对总览。新上下文做挑刺评审，至少含安全和测试视角，核对换卡、焦点、降档时序。处置后另派未参与起草者做可测性试译。按审过的提交将两轮结论和处置追加到 log.md。
- [ ] 3. 依赖 2。核对设计批准、owner 点名 ready 和执行授权。先补测试，改旧断言逐条记「测试改动」。下列组件路径相对 `apps/desktop/src/renderer/src/components/`。`composer/ComposerSlots.tsx` → `CardSlot`、`thread/ApprovalCard.tsx` → `ApprovalCard` 和 `ObjectLine` 做外壳、标题、改动开合和事实分块，覆盖验收 1–6。
- [ ] 4. 依赖 3。`ui/clamped-pre.tsx` → `ClampedPre` 核对审批参数局部高度，`ui/button.tsx` → `buttonVariants` 核对现有按钮，保留 `apps/desktop/src/renderer/src/lib/approval-card.ts` → `keyAnswer`、`keyHints`、`defaultButton` 和 `lib/approval-keys.ts` → `scopeKey` 的行为，覆盖 7–11。
- [ ] 5. 依赖 3。`thread/StepGroup.tsx` → `GroupLine`、`thread/StepRow.tsx` → `ToolStepRow` 调等待签和前缀，`composer/ComposerBanner.tsx` → `DowngradeLine` 调降档条。更新 `apps/desktop/src/i18n/locales/{zh-CN,en}/common.json`，覆盖 12–14。
- [ ] 6. 依赖 4、5。按仓库入口跑格式、lint、类型、相关单测、spec-check。桌面测试在 CI 跑，核对准确提交。只对改过的文件跑 StrykerJS 出报告。新上下文分别按规格、安全、突变评审，独立汇总，矩阵回填突变编号。历史重放交 CI，桌面和 macOS 专属突变只记手跑数。伪对象文件头写明复现的真实行为。
- [ ] 7. 对照验收逐条核对 1–15。走查并入最后的统一走查，先核对启动授权，用隔离假数据现场录制，逐项记录 owner 结论，不读取真实凭据。核对 README 和预算。
- [ ] 8. 清理临时材料，保留走查记录，核对测试改动、未决事项去处、索引和检查结果。
- [ ] 9. owner 验收 → 改 Status

## 交接

2026-12-15 · `docs/ui-cards` 基于 `8cc87577`。PR #156 已合入 dev，PR 头 `abd5d3df` 的 ci-ok 通过，合入提交的 spec-check、e2e 第 3/5 片及 ci-ok 失败。本分支未见开放 PR。文档自检无拦截，旧文档告警、索引与报告缺口由协调者复核。仓库格式配置排除 Markdown，新稿另用临时配置检查。现有单测因共享队列锁不可写未启动。仅未提交文档草稿，无实施、验收或状态批准。从第 2 步核对设计和挑刺评审，矩阵为计划，未登记突变。

## Open

- 第 2 步按 spec「开放问题」核定待批组件、权限提示、旧规格局部例外和窄卡键帽，凭 owner 确认及双语窄窗样例定稿。统一走查前按 evidence.md 准备同状态样例。

## 验收矩阵

| 验收号 | 层   | 测试用例名                                                  | 门禁命令 | 突变 | 平台         |
| ------ | ---- | ----------------------------------------------------------- | -------- | ---- | ------------ |
| 1      | e2e  | approval-card-look 验收 1: 卡宽、间距、半窗滚动与按钮常在   | test:e2e | —    | Linux、macOS |
| 2      | e2e  | approval-card-look 验收 2: 标题只折辅助详情                 | test:e2e | —    | Linux、macOS |
| 3      | e2e  | approval-card-look 验收 3: 两类删除与自动档免问             | test:e2e | —    | Linux、macOS |
| 4      | e2e  | approval-card-look 验收 4: 沙箱外命令、不可用提示与快照例外 | test:e2e | —    | Linux、macOS |
| 5      | e2e  | approval-card-look 验收 5: 凭据与普通同名路径               | test:e2e | —    | Linux、macOS |
| 6      | e2e  | approval-card-look 验收 6: 搜索后端与规范化主机             | test:e2e | —    | Linux、macOS |
| 7      | e2e  | approval-card-look 验收 7: 连接器身份与参数渐隐             | test:e2e | —    | Linux、macOS |
| 8      | e2e  | approval-card-look 验收 8: 检查失败与不可逆四种组合         | test:e2e | —    | Linux、macOS |
| 9      | e2e  | approval-card-look 验收 9: 双语五种期限与键帽               | test:e2e | —    | Linux、macOS |
| 10     | e2e  | approval-card-look 验收 10: 默认焦点与各控件按键            | test:e2e | —    | Linux、macOS |
| 11     | e2e  | approval-card-look 验收 11: 换卡防误点和输入框发送          | test:e2e | —    | Linux、macOS |
| 12     | e2e  | approval-card-look 验收 12: 等待小签与拒绝间距              | test:e2e | —    | Linux、macOS |
| 13     | e2e  | approval-card-look 验收 13: 降档提示与知道了                | test:e2e | —    | Linux、macOS |
| 14     | e2e  | approval-card-look 验收 14: 双语窄窗长对象与焦点            | test:e2e | —    | Linux、macOS |
| 15     | 你用 | approval-card-look 验收 15（人工）                          | —        | —    | macOS        |
