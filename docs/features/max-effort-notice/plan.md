# max-effort-notice · plan

## 当前 / 需要你

当前：draft，第 2 步。第一轮评审未通过。已修订验收 7、8，补齐实施评审安排。待协调者提交后复审，接入前仍依赖 #157 修复菜单预判交错。
需要你：定稿前单列确认难退项（建议 M3=A），核对无中档按钮和紧凑变体。待挑刺评审和可测性试译完成后，另行点名本规格才能改 ready。

## 步骤

- [x] 1. 对照 10.10、目录与菜单、PR #157 的依赖语义，写草稿、决策卡、依据和验收矩阵。
- [ ] 2. 协调者同步索引。对提交后的草稿做独立挑刺评审，覆盖安全、范围和测试，按挑刺规则在 research/ 验证两种确认的到达顺序。核实发现后再由新上下文做可测性试译，两项结果记入 log.md。
- [ ] 3. 核对单项决定、设计系统批准及 owner 点名 ready。实施前核实 model-switch-confirm 已合入 dev，检查 needs-confirm 行为、改档意图及迟到预判不再覆盖待发确认，与列表及菜单规格协调同一组件的改动。
- [ ] 4. 在 `apps/desktop/e2e/model-menu.spec.ts` 补验收 1–4，用假厂商覆盖真实目录组合、键盘和双语。每个伪对象文件头注明复现的依赖行为。在 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 接入提醒和已批准的紧凑变体。
- [ ] 5. 补验收 5–8，验证 commit 和 choose 接回原路径。验收 7 另在 `apps/desktop/test/model-selection.test.ts` 加同号集成用例，用 test 门禁验证真实主机复核，与界面模拟分开。分别观察选择提交、会话选择、默认设置、待发消息和假主机请求数。保留原去向确认、退出及失败恢复。
- [ ] 6. 对照验收逐条核对。实施阶段只对本次改动的代码文件跑 StrykerJS，只出报告。对照规格、安全、突变三个视角分别独立评审用量、历史外发及测试有效性，再由另一新上下文独立汇总并记录。CI 仅登记 test 门禁突变，e2e 及仅 macOS 可复现的突变由评审手跑并记数。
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
| 7      | e2e | max-effort-notice 验收 7：模拟主机变化后菜单重问         | test:e2e | macOS、Linux | —    |
| 8      | e2e | max-effort-notice 验收 8：待发确认优先于预判及补问       | test:e2e | macOS、Linux | —    |

验收 7 还须通过集成用例「max-effort-notice 验收 7：真实主机复核拒绝缺失与错误主机」，门禁 `test`，平台 macOS、Linux，突变待评审登记。

## 交接

2026-12-15 · `docs/ui-menus` 初稿 `fe62bf95`，第一轮意见及处置见 log.md，修订未提交。从第 2 步接手，复核验收 7 的两层测试及验收 8 的返回顺序。PR #157 仍开放，目标 dev，`42fc53c5` 的 ci-ok 未通过。已只读验证其迟到预判可以覆盖待发确认，见 evidence.md。未执行桌面测试、现场走查或付费请求。

## Open

- 在准备 ready 前，按 spec「开放问题」核对按钮、确认先后与设计变体，由 owner 判定。
- 需在 #157 修复迟到预判覆盖待发确认。实施前由协调者对照最终合入版本及验收 8 的交错用例复核，提醒规格不承担这项修复。
