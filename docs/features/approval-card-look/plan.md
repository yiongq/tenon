# approval-card-look · plan

## 当前 / 需要你

当前：第 2 步进行中。第一轮评审未通过，草稿已按评审修订，待协调者提交并复审。仍为 draft。走查并入最后的统一走查。
需要你：核对折叠、风险颜色、窄卡键帽和原型缺态。设计与评审问题处置后，转 ready 需另行点名 approval-card-look。

## 步骤

- [x] 1. 全文核对调研、原型、设计系统、实现与旧条款，按 C1–C4 起草 spec、决策卡、依据和计划，补旧规格页头回链。只改文档。
- [ ] 2. 依赖 1。协调者核对折叠与窄版设计、令牌例外、权限边界和各路回链，合并时同步总参考、索引并核对总览。新上下文做挑刺评审，至少含安全和测试视角，核对换卡、焦点、降档时序。处置后另派未参与起草者做可测性试译。按审过的提交将两轮结论和处置追加到 log.md。
  - [x] 2.1 第一轮草稿修订。保留原审批标题和完整参数，补齐两类命令的期限对照及单测矩阵。评审原文和处置见 log.md。
- [ ] 3. 依赖 2。核对设计批准、owner 点名 ready 和执行授权。先补测试，改旧断言逐条记「测试改动」。下列组件路径相对 `apps/desktop/src/renderer/src/components/`。`composer/ComposerSlots.tsx` → `CardSlot`、`thread/ApprovalCard.tsx` → `ApprovalCard` 和 `ObjectLine` 做外壳、标题旁开合和事实分块，保留标题原文，对照重跑与沙箱不可用的真实授权，覆盖验收 1–6。
- [ ] 4. 依赖 3。在 `thread/ApprovalCard.tsx` → `ApprovalCard` 核对连接器参数默认完整可读，其他 `ui/clamped-pre.tsx` → `ClampedPre` 用途保持不变，`ui/button.tsx` → `buttonVariants` 核对现有按钮，保留 `apps/desktop/src/renderer/src/lib/approval-card.ts` → `keyAnswer`、`keyHints`、`defaultButton` 和 `lib/approval-keys.ts` → `scopeKey` 的行为，覆盖 7–11。
- [ ] 5. 依赖 3。`thread/StepGroup.tsx` → `GroupLine`、`thread/StepRow.tsx` → `ToolStepRow` 调等待签和前缀，`composer/ComposerBanner.tsx` → `DowngradeLine` 调降档条。更新 `apps/desktop/src/i18n/locales/{zh-CN,en}/common.json`，覆盖 12–14。
- [ ] 6. 依赖 4、5。按仓库入口跑格式、lint、类型、相关单测、spec-check。桌面测试在 CI 跑，核对准确提交。只对改过的文件跑 StrykerJS 出报告。新上下文分别按规格、安全、突变评审，独立汇总，矩阵回填突变编号。历史重放交 CI，桌面和 macOS 专属突变只记手跑数。伪对象文件头写明复现的真实行为。
- [ ] 7. 对照验收逐条核对 1–15。走查并入最后的统一走查，先核对启动授权，用隔离假数据现场录制，逐项记录 owner 结论，不读取真实凭据。核对 README 和预算。
- [ ] 8. 清理临时材料，保留走查记录，核对测试改动、未决事项去处、索引和检查结果。
- [ ] 9. owner 验收 → 改 Status

## 交接

2026-12-15 · `docs/ui-cards`，HEAD `00ce59e9`，远端 dev 为 `8cc87577`。本分支未见开放 PR，当前提交 CI 未核实。第一轮审的是该提交，本次仅修订文档，未提交、未实施、未改状态。下一步由协调者提交后对照 log.md 复核两项 blocker 与两项 major，随后完成挑刺评审和可测性试译。矩阵是拟测清单，尚未跑突变。

## Open

- 第 2 步按 spec「开放问题」核定待批组件、权限提示、旧规格局部例外和窄卡键帽，凭 owner 确认及双语窄窗样例定稿。统一走查前按 evidence.md 准备同状态样例。

## 验收矩阵

同一行有两层时，按从上到下的顺序对应各自用例、门禁与平台。只为 `test` 登记 CI 可重放的 Vitest 突变，桌面 `test:e2e` 和仅 macOS 能检出的突变由评审手跑，在 log.md 只记个数。突变编号待独立汇总后回填。

| 验收号 | 层          | 测试用例名                                                                                                                     | 门禁命令         | 突变 | 平台                 |
| ------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------- | ---- | -------------------- |
| 1      | e2e         | approval-card-look 验收 1: 卡宽、间距、半窗滚动与按钮常在                                                                      | test:e2e         | —    | Linux、macOS         |
| 2      | e2e         | approval-card-look 验收 2: 标题不变，箭头只折辅助详情                                                                          | test:e2e         | —    | Linux、macOS         |
| 3      | e2e         | approval-card-look 验收 3: 两类删除与自动档免问                                                                                | test:e2e         | —    | Linux、macOS         |
| 4      | 单元<br>e2e | approval-card-look 验收 4: 重跑与不可用的风险句、期限和快照后果<br>approval-card-look 验收 4: 两类命令的双语按钮与实际授权对照 | test<br>test:e2e | —    | 任意<br>Linux、macOS |
| 5      | e2e         | approval-card-look 验收 5: 凭据与普通同名路径                                                                                  | test:e2e         | —    | Linux、macOS         |
| 6      | 单元<br>e2e | approval-card-look 验收 6: 网络原因、主机与后果互斥<br>approval-card-look 验收 6: 搜索后端与规范化主机                         | test<br>test:e2e | —    | 任意<br>Linux、macOS |
| 7      | e2e         | approval-card-look 验收 7: 连接器身份与默认展开全部参数                                                                        | test:e2e         | —    | Linux、macOS         |
| 8      | 单元<br>e2e | approval-card-look 验收 8: 检查失败与不可逆分别判定<br>approval-card-look 验收 8: 检查失败与不可逆四种组合                     | test<br>test:e2e | —    | 任意<br>Linux、macOS |
| 9      | 单元<br>e2e | approval-card-look 验收 9: 五种授权期限的双语映射<br>approval-card-look 验收 9: 双语五种期限与键帽                             | test<br>test:e2e | —    | 任意<br>Linux、macOS |
| 10     | 单元<br>e2e | approval-card-look 验收 10: 不可逆连接器焦点与回车拒绝<br>approval-card-look 验收 10: 默认焦点与各控件按键                     | test<br>test:e2e | —    | 任意<br>Linux、macOS |
| 11     | 单元<br>e2e | approval-card-look 验收 11: 防误点时长为 400ms<br>approval-card-look 验收 11: 换卡 400ms 边界和输入框发送                      | test<br>test:e2e | —    | 任意<br>Linux、macOS |
| 12     | e2e         | approval-card-look 验收 12: 等待小签与拒绝间距                                                                                 | test:e2e         | —    | Linux、macOS         |
| 13     | 单元<br>e2e | approval-card-look 验收 13: 连续、累计、子任务降档与执行失败<br>approval-card-look 验收 13: 降档提示与知道了                   | test<br>test:e2e | —    | 任意<br>Linux、macOS |
| 14     | e2e         | approval-card-look 验收 14: 双语窄窗长对象与焦点                                                                               | test:e2e         | —    | Linux、macOS         |
| 15     | 你用        | approval-card-look 验收 15（人工）                                                                                             | —                | —    | macOS                |
