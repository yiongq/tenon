# max-effort-notice · plan

## 当前 / 需要你

当前：draft。只完成文档起草和静态核对。主进程补确认依赖未合入基线，未实施或验收。
需要你：定稿前单列确认难退项（建议 M3=A），核对无中档按钮和紧凑变体。待挑刺评审和可测性试译完成后，另行点名本规格才能改 ready。

## 步骤

- [x] 1. 对照 10.10、目录与菜单、PR #157 的依赖语义，写草稿、决策卡、依据和验收矩阵。
- [ ] 2. 协调者同步索引。对提交后的草稿做独立挑刺评审，覆盖安全、范围和测试，按挑刺规则在 research/ 验证两种确认的到达顺序。核实发现后再由新上下文做可测性试译，两项结果记入 log.md。
- [ ] 3. 核对单项决定、设计系统批准及 owner 点名 ready。实施前核实 model-switch-confirm 已合入 dev，检查 needs-confirm 行为和改档意图，与列表及菜单规格协调同一组件的改动。
- [ ] 4. 在 `apps/desktop/e2e/model-menu.spec.ts` 补验收 1–4，用假厂商覆盖真实目录组合、键盘和双语。每个伪对象文件头注明复现的依赖行为。在 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 接入提醒和已批准的紧凑变体。
- [ ] 5. 补验收 5–8，验证 commit 和 choose 接回原路径。分别观察选择提交、会话选择、默认设置、待发消息和假主机请求数。保留原去向确认、退出及失败恢复。
- [ ] 6. 对照验收逐条核对。评审覆盖用量、历史外发及测试有效性。e2e 突变由评审手跑并记数，不登记进单元重放门禁。
- [ ] 7. 清理，核对预算、门禁与评审记录，准备走查。走查并入最后的统一走查。验收 1–8 都用假数据现场逐项确认，先核对执行授权，无真实密钥及付费请求。
- [ ] 8. owner 验收 → 改 Status

## 验收矩阵

| 验收号 | 层  | 测试用例名                                               | 门禁命令 | 平台         | 突变 |
| ------ | --- | -------------------------------------------------------- | -------- | ------------ | ---- |
| 1      | e2e | max-effort-notice 验收 1：用中和用最高只提交实际选择     | test:e2e | macOS、Linux | —    |
| 2      | e2e | max-effort-notice 验收 2：无中档可保持原档               | test:e2e | macOS、Linux | —    |
| 3      | e2e | max-effort-notice 验收 3：重复、默认、恢复及缺行不提醒   | test:e2e | macOS、Linux | —    |
| 4      | e2e | max-effort-notice 验收 4：紧凑弹窗双语、键盘与取消       | test:e2e | macOS、Linux | —    |
| 5      | e2e | max-effort-notice 验收 5：只改档、下一条生效与失败保留   | test:e2e | macOS、Linux | —    |
| 6      | e2e | max-effort-notice 验收 6：菜单预判后切换、取消或另开会话 | test:e2e | macOS、Linux | —    |
| 7      | e2e | max-effort-notice 验收 7：主进程补确认及换主机重问       | test:e2e | macOS、Linux | —    |
| 8      | e2e | max-effort-notice 验收 8：待发消息确认优先且不续交       | test:e2e | macOS、Linux | —    |

## 交接

2026-12-15 · `docs/ui-menus` 基于 `8cc87577`，未提交。本分支未查到 PR。依赖 PR #157 目标 dev，核对到 `42fc53c5`，仍开放，未确认整套 CI 通过。从第 2 步接手，优先核对改档补问与待发确认交错时的验收 8。未执行桌面测试、现场走查或付费请求。

## Open

- 在准备 ready 前，按 spec「开放问题」核对按钮、确认先后与设计变体，由 owner 判定。
- 实施前由协调者对照 PR #157 最终合入的契约和菜单复核依赖，同一组件的外观与提醒分开验收。
