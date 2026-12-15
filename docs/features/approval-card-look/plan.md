# approval-card-look · plan

## 当前 / 需要你

当前：第 2 步进行中。owner 决定已随 `129246ec` 提交。复核未通过，已补窄卡验收和样例核准时点 `87b5d3e5`，第 2 轮复核通过（log.md「评审 · 2026-12-16 · 审过 7289ca40」）。仍为 draft。走查并入最后的统一走查。
需要你：转 ready 前请分别核准真实命令、有快照的删除、不可逆的删除、写入与编辑默认收起和隔离凭据对照样例，再点名将 approval-card-look 改为 ready。窄卡须显示真实键位和完整期限，确实放不下时交 owner 核定窄版。实施前须 owner 在设计系统逐项批准并重新导出，实施授权另核。

## 步骤

- [x] 1. 全文核对调研、原型、设计系统、实现与旧条款，按 C1–C4 起草 spec、决策卡、依据和计划，补旧规格页头回链。只改文档。
- [ ] 2. 依赖 1。协调者核对折叠与窄版设计、令牌例外、权限边界和各路回链，合并时同步总参考、索引并核对总览。新上下文做挑刺评审，至少含安全和测试视角，核对换卡、焦点、降档时序。处置后另派未参与起草者做可测性试译。按审过的提交将各轮结论和处置追加到 log.md。
  - [x] 2.1 第一轮草稿修订。保留原审批标题和完整参数，补齐两类命令的期限对照及单测矩阵。评审原文和处置见 log.md。
  - [x] 2.2 第二轮草稿修订。收紧新请求归顶和防误点起点，验收 11 单列重判换卡用例，见 log.md。
  - [x] 2.3 已记录第三轮结论，落实 owner 对六条开放问题的决定。去处见 log.md「owner 决定 · 2026-12-16」。
- [ ] 3. 依赖 2。核对设计批准、owner 点名 ready 和执行授权。先在 `apps/desktop/e2e/composer-card.spec.ts` 复现长命令重判后警告留在视口外，再按验收 11 修正换卡滚动位置并核对防误点。改旧断言逐条记「测试改动」。下列组件路径相对 `apps/desktop/src/renderer/src/components/`。`composer/ComposerSlots.tsx` → `CardSlot`、`thread/ApprovalCard.tsx` → `ApprovalCard` 和 `ObjectLine` 做外壳、标题旁开合和事实分块，保留标题原文，对照重跑与沙箱不可用的真实授权，覆盖验收 1–6。
- [ ] 4. 依赖 3。在 `thread/ApprovalCard.tsx` → `ApprovalCard` 核对连接器参数默认完整可读，其他 `ui/clamped-pre.tsx` → `ClampedPre` 用途保持不变，`ui/button.tsx` → `buttonVariants` 核对现有按钮，保留 `apps/desktop/src/renderer/src/lib/approval-card.ts` → `keyAnswer`、`keyHints`、`defaultButton` 和 `lib/approval-keys.ts` → `scopeKey` 的行为，覆盖 7–11。
- [ ] 5. 依赖 3。`thread/StepGroup.tsx` → `GroupLine`、`thread/StepRow.tsx` → `ToolStepRow` 调等待签和前缀，`composer/ComposerBanner.tsx` → `DowngradeLine` 调降档条。更新 `apps/desktop/src/i18n/locales/{zh-CN,en}/common.json`，覆盖 12–14。
- [ ] 6. 依赖 4、5。按仓库入口跑格式、lint、类型、相关单测、spec-check。桌面测试在 CI 跑，核对准确提交。只对改过的文件跑 StrykerJS 出报告。新上下文分别按规格、安全、突变评审，独立汇总，矩阵回填突变编号。历史重放交 CI，桌面和 macOS 专属突变只记手跑数。伪对象文件头写明复现的真实行为。
- [ ] 7. 对照验收逐条核对 1–15。走查并入最后的统一走查，先核对启动授权，用隔离假数据现场录制，逐项记录 owner 结论，不读取真实凭据。核对 README 和预算。
- [ ] 8. 清理临时材料，保留走查记录，核对测试改动、未决事项去处、索引和检查结果。
- [ ] 9. owner 验收 → 改 Status

## 交接

2026-12-16 · `docs/ui-cards`，本轮 owner 决定的修订已提交 `129246ec`，草稿 PR #159 仍在 `70d323ad`，新提交 CI 未核实。复核意见已修 `87b5d3e5`，第 2 轮复核通过（log.md「评审 · 2026-12-16 · 审过 7289ca40」）。请复核验收 14 的实测宽度、键帽及期限断言，并在转 ready 前核对验收 15 各指定样例的 owner 核准记录。未实施，尚未跑桌面用例或突变。

## Open

（无）

## 验收矩阵

同一行有多个用例时，按从上到下的顺序对应各自用例、门禁与平台。只为 `test` 登记 CI 可重放的 Vitest 突变，桌面 `test:e2e` 和仅 macOS 能检出的突变由评审手跑，在 log.md 只记个数。突变编号待独立汇总后回填。

| 验收号 | 层                 | 测试用例名                                                                                                                                                              | 门禁命令                     | 突变 | 平台                                 |
| ------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ---- | ------------------------------------ |
| 1      | e2e                | approval-card-look 验收 1: 卡宽、间距、半窗滚动与按钮常在                                                                                                               | test:e2e                     | —    | Linux、macOS                         |
| 2      | e2e                | approval-card-look 验收 2: 标题不变，箭头只折辅助详情                                                                                                                   | test:e2e                     | —    | Linux、macOS                         |
| 3      | e2e                | approval-card-look 验收 3: 两类删除与自动档免问                                                                                                                         | test:e2e                     | —    | Linux、macOS                         |
| 4      | 单元<br>e2e        | approval-card-look 验收 4: 重跑与不可用的风险句、期限和快照后果<br>approval-card-look 验收 4: 两类命令的双语按钮与实际授权对照                                          | test<br>test:e2e             | —    | 任意<br>Linux、macOS                 |
| 5      | e2e                | approval-card-look 验收 5: 凭据与普通同名路径                                                                                                                           | test:e2e                     | —    | Linux、macOS                         |
| 6      | 单元<br>e2e        | approval-card-look 验收 6: 网络原因、主机与后果互斥<br>approval-card-look 验收 6: 搜索后端与规范化主机                                                                  | test<br>test:e2e             | —    | 任意<br>Linux、macOS                 |
| 7      | e2e                | approval-card-look 验收 7: 连接器身份与默认展开全部参数                                                                                                                 | test:e2e                     | —    | Linux、macOS                         |
| 8      | 单元<br>e2e        | approval-card-look 验收 8: 检查失败与不可逆分别判定<br>approval-card-look 验收 8: 四种组合的检查失败句与后果颜色                                                        | test<br>test:e2e             | —    | 任意<br>Linux、macOS                 |
| 9      | 单元<br>e2e        | approval-card-look 验收 9: 五种授权期限的双语映射<br>approval-card-look 验收 9: 双语五种期限与键帽                                                                      | test<br>test:e2e             | —    | 任意<br>Linux、macOS                 |
| 10     | 单元<br>e2e        | approval-card-look 验收 10: 不可逆连接器焦点与回车拒绝<br>approval-card-look 验收 10: 默认焦点与各控件按键                                                              | test<br>test:e2e             | —    | 任意<br>Linux、macOS                 |
| 11     | 单元<br>e2e<br>e2e | approval-card-look 验收 11: 防误点时长为 400ms<br>approval-card-look 验收 11: 换卡 400ms 边界和输入框发送<br>approval-card-look 验收 11: 重判归顶、警告可见与重新防误点 | test<br>test:e2e<br>test:e2e | —    | 任意<br>Linux、macOS<br>Linux、macOS |
| 12     | e2e                | approval-card-look 验收 12: 等待小签与拒绝间距                                                                                                                          | test:e2e                     | —    | Linux、macOS                         |
| 13     | 单元<br>e2e        | approval-card-look 验收 13: 连续、累计、子任务降档与执行失败<br>approval-card-look 验收 13: 横幅、降档提示、知道了和重开                                                | test<br>test:e2e             | —    | 任意<br>Linux、macOS                 |
| 14     | e2e<br>e2e         | approval-card-look 验收 14: 双语窄窗长对象、键位、期限与焦点<br>approval-card-look 验收 14: 卡内可用宽度低于 448px 时键帽可见、期限完整                                 | test:e2e<br>test:e2e         | —    | Linux、macOS<br>Linux、macOS         |
| 15     | 你用               | approval-card-look 验收 15（人工）                                                                                                                                      | —                            | —    | macOS                                |
