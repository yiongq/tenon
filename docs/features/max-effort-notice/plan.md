# max-effort-notice · plan

## 当前 / 需要你

当前：draft，第 2 步。复核两轮：`18a51178` 不通过，修订 `eb2ea6ee`，第 2 轮通过。M3 仍按 A 方案起草，待 owner 单列确认。
需要你：定稿前请核对两套按钮「用最高 / 用中」和「用最高 / 保持当前档」。ready 前请另写一行单独确认「M3=A」。复核评审和可测性试译后请另行点名 max-effort-notice 改 ready。实施前须在设计系统批准第 20 项并重新导出。

## 步骤

- [x] 1. 对照 10.10、目录与菜单、PR #157 的依赖语义，写草稿、决策卡、依据和验收矩阵。
- [ ] 2. 协调者同步索引，核对本次修订并安排独立挑刺复核评审，覆盖安全、范围和测试，按挑刺规则在 research/ 验证两种确认的到达顺序。核实发现后再由新上下文做可测性试译，两项结果记入 log.md。
  - [ ] 2.1 定稿前由 owner 核对两套按钮。有中档且默认不是最高时为「用最高 / 用中」，无中档或默认最高时为「用最高 / 保持当前档」。
  - [ ] 2.2 ready 前由 owner 单独确认「M3=A」，另写一行，将原话及出处补入 decisions.md。
- [ ] 3. 核对 owner 点名 ready、紧凑变体批准及重新导出，与通用弹窗和模型菜单规格核对范围。实施前核实 model-switch-confirm 已合入 dev。#157 合入后核对实际返回与验收 6–8，语义不符就停。核对 `needs-confirm`、改档意图、主机复核，以及迟到预判和主进程补问均不能覆盖待发确认。
- [ ] 4. 在 `apps/desktop/e2e/model-menu.spec.ts` 补验收 1–4，用假厂商覆盖真实目录组合、模拟目录的两种回退条件、键盘和双语。每个伪对象文件头注明复现的依赖行为。在 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 接入提醒和已批准的紧凑变体。
- [ ] 5. 补验收 5–8，验证 commit 和 choose 接回原路径。验收 7 另在 `apps/desktop/test/model-selection.test.ts` 加同号集成用例，用 test 门禁验证真实主机复核，与界面模拟分开。分别观察选择提交、会话选择、默认设置、待发消息和假主机请求数。保留原去向确认、退出及失败恢复。
- [ ] 6. 对照验收逐条核对。实施阶段只对本次改动的代码文件跑 StrykerJS，只出报告。对照规格、安全、突变三个视角分别独立评审用量、历史外发及测试有效性，再由另一新上下文独立汇总并记录。CI 仅登记 test 门禁突变，e2e 及仅 macOS 可复现的突变由评审手跑并记数。
- [ ] 7. 清理，核对预算、门禁与评审记录，准备走查。走查并入最后的统一走查。验收 1–8 都用假数据现场逐项确认，先核对执行授权，无真实密钥及付费请求。
- [ ] 8. owner 验收 → 改 Status

## 验收矩阵

| 验收号 | 层  | 测试用例名                                               | 门禁命令 | 平台         | 突变 |
| ------ | --- | -------------------------------------------------------- | -------- | ------------ | ---- |
| 1      | e2e | max-effort-notice 验收 1：用中和用最高只提交实际选择     | test:e2e | macOS、Linux | —    |
| 2      | e2e | max-effort-notice 验收 2：无中档或默认最高可保持原档     | test:e2e | macOS、Linux | —    |
| 3      | e2e | max-effort-notice 验收 3：重复、默认、恢复及缺行不提醒   | test:e2e | macOS、Linux | —    |
| 4      | e2e | max-effort-notice 验收 4：紧凑弹窗双语、键盘与取消       | test:e2e | macOS、Linux | —    |
| 5      | e2e | max-effort-notice 验收 5：只改档、下一条生效与失败保留   | test:e2e | macOS、Linux | —    |
| 6      | e2e | max-effort-notice 验收 6：菜单预判后切换、取消或另开会话 | test:e2e | macOS、Linux | —    |
| 7      | e2e | max-effort-notice 验收 7：模拟主机变化后菜单重问         | test:e2e | macOS、Linux | —    |
| 8      | e2e | max-effort-notice 验收 8：待发确认优先于预判及补问       | test:e2e | macOS、Linux | —    |

验收 7 还须通过集成用例「max-effort-notice 验收 7：真实主机复核拒绝缺失与错误主机」，门禁 `test`，平台 macOS、Linux，突变待评审登记。

## 交接

2026-12-16 · `docs/ui-menus`。本轮 owner 决定修订已提交 `18a51178`，PR #162 及该提交的 CI 未核实。复核意见已修 `eb2ea6ee`，第 2 轮复核通过（log.md「评审 · 2026-12-16 · 审过 4b88509c」）。从第 2 步接手，完成复核评审和可测性试译。定稿前由 owner 核对两套按钮，ready 前由 owner 另写一行确认「M3=A」，再点名改 ready。#157 合入后按第 3 步核对。

## Open

（无）
