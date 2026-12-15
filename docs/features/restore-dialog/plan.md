# restore-dialog · plan

## 当前 / 需要你

当前：draft。第二轮审过 `244464b7`，结论通过。2026-12-16 已按 owner 决定落实四项开放问题。下一步由协调者核对第 2 步并复核评审记录及本次改动，再请 owner 点名批准 restore-dialog 改为 ready。
需要你：无。owner 2026-12-16 已点名改 ready（见 spec 页头），设计系统待批 1–20 已批；执行授权为同日原话「批准，开工」。下一步实施。 owner 已点名改 ready、设计待批已批；第 3 步的可测性试译 2026-12-16 补做中，处置后再开第 4 步。

## 步骤

- [x] 1. 核对调研、设计、旧条款、实现和测试，起草 spec、决策、依据及矩阵，给已实施规格补页头回链。
- [ ] 2. 协调者核对还原框及遮罩与 dialogs-turn-end 普通框的边界、回链和用值，按 spec「对 presentation-r1 §00 的两条的局部替换」落实已批准的修订，统一同步阶段表和入口页。
- [ ] 3. 协调者对照 log 复核评审结论和本次决定的落点，由新上下文做可测性试译并逐项处理，再请 owner 点名批准 restore-dialog 改为 ready。实施前核实设计系统逐项批准、重新导出及执行授权。
- [ ] 4. 依赖 3。先写 1–3 的双语与预览断言，再改局部外形及清单行。加载取消和迟到回复另由 `test/renderer-snapshots.test.ts` 验证。
- [ ] 5. 依赖 4。先写 4、5、7、8 的冲突、过期、执行锁和错误展示断言，核对这些状态都留在同一还原框，再接现有状态。用 `test/renderer-restore-components.test.ts` 复核条件动作、选择禁用与提示，流程测试复核请求。另在 `e2e/restore.spec.ts` 用显示同名的两条冲突路径，真实点击单选和确认，在请求边界核对唯一的原路径，不能用预置选择或直调流程替代。不动还原算法。
- [ ] 6. 依赖 5。用 6 联查普通、重启后历史及 `e2e/approval-mode.spec.ts` 自动档还原，用 `test/renderer-restore-components.test.ts` 分开核对 6、7 的还原流程主动刷新和独立后台刷新，覆盖入口消失后仍能查看结果。核对中英文、真实按钮及其他弹框不受影响。
- [ ] 7. 过格式、lint、类型、相关单测、spec-check 和 CI。改写旧期望时按用例登记「测试改动」，不减弱原行为断言。按 heavy 做独立多视角评审和新突变核验，变更文件跑 StrykerJS 报告，评审登记后回填矩阵。历史重放交 CI。
- [ ] 8. 对照验收逐条核对 1–8，核实测试、版本与执行授权，走查并入最后的统一走查。全部现场，用临时目录中的假文件，不碰真实项目，全程本机录制，按本份编号单记结果。真实窗口另核授权，不自行启动本机 Electron。
- [ ] 9. 清理临时材料，核对预算、回链、待办去向、索引和检查结果，保留规定的走查证据。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-16 · `docs/ui-settings`，HEAD `9a6e0ba7`，PR #161 的 `draft-ok` 通过，E2E 跳过。本轮修订已提交 `8f140a88`，第 2 轮复核通过（log.md「评审 · 2026-12-16 · 审过 d2e42c1b」）。普通框 440 的验收依赖 dialogs-turn-end 先实现共用弹框宽度（现为 384）。仅清单型还原框宽 480，普通框仍宽 440。结果留在框内直到用户关闭，改动条上线后另议自动关闭。协调者按第 2、3 步核对并复核评审后，再请 owner 点名改 ready。验收矩阵仍为拟补用例。

## Open

（无）

## 验收矩阵

路径相对 `apps/desktop/`。每行给出主验证用例，其他层补充断言见步骤。伪对象在文件头说明复现的行为。突变列待汇总评审登记。

| 验收号 | 层   | 测试用例名                                                                                     | 门禁命令 | 突变 | 平台         |
| ------ | ---- | ---------------------------------------------------------------------------------------------- | -------- | ---- | ------------ |
| 1      | e2e  | `e2e/restore.spec.ts` · restore-dialog 验收 1: 清单与普通框宽度、遮罩与按钮                    | test:e2e | —    | macOS、Linux |
| 2      | e2e  | `e2e/restore.spec.ts` · restore-dialog 验收 2: 双语长清单、焦点与取消                          | test:e2e | —    | macOS、Linux |
| 3      | 集成 | `test/renderer-restore-components.test.ts` · restore-dialog 验收 3: 三组含零、动作与跳过原因   | test     | —    | 任意         |
| 4      | 集成 | `test/renderer-snapshots.test.ts` · restore-dialog 验收 4: 冲突默认保留且只送明确覆盖项        | test     | —    | 任意         |
| 5      | 集成 | `test/renderer-snapshots.test.ts` · restore-dialog 验收 5: 执行锁与清单过期后重新确认          | test     | —    | 任意         |
| 6      | e2e  | `e2e/restore.spec.ts` · restore-dialog 验收 6: 后台移除入口仍留框、关闭触发流程刷新及历史还原  | test:e2e | —    | macOS、Linux |
| 7      | 集成 | `test/renderer-restore-components.test.ts` · restore-dialog 验收 7: 部分完成、失败路径与错误页 | test     | —    | 任意         |
| 8      | e2e  | `e2e/restore.spec.ts` · restore-dialog 验收 8: 点击显示同名的冲突控件后仅提交选中的原路径      | test:e2e | —    | macOS、Linux |
