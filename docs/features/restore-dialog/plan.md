# restore-dialog · plan

## 当前 / 需要你

当前：ready。第 4–6 步已写实现和测试。第 7 步本地格式、lint、类型与 106 项单测通过，spec-check 的 review 检查仍拦截。窗口用例只核对收集，待 CI 执行。
需要你：无新增设计或接口决定。协调者先核对评审记录和轮次，再安排第 7 步。设计与执行授权见 log.md「owner 决定 · 2026-12-16 · 改 ready」。

## 步骤

- [x] 1. 核对调研、设计、旧条款、实现和测试，起草 spec、决策、依据及矩阵，给已实施规格补页头回链。
- [x] 2. 协调者核对还原框及遮罩与 dialogs-turn-end 普通框的边界、回链和用值，按 spec「对 presentation-r1 §00 的两条的局部替换」落实已批准的修订，统一同步阶段表和入口页。
- [x] 3. 协调者对照 log 复核评审结论和本次决定的落点，由新上下文做可测性试译并逐项处理，再请 owner 点名批准 restore-dialog 改为 ready。实施前核实设计系统逐项批准、重新导出及执行授权。
- [x] 4. 依赖 3。按本次任务并行实施，普通框对照依赖 dialogs-turn-end（#166）。先写 1–3 的双语与预览断言，再改局部外形及清单行。加载取消和迟到回复另由 `test/renderer-snapshots.test.ts` 验证。
- [x] 5. 依赖 4。先写 4、5、7、8 的冲突、过期、执行锁和错误展示断言，核对这些状态都留在同一还原框，再接现有状态。用 `test/renderer-restore-components.test.ts` 复核条件动作、选择禁用与提示，流程测试复核请求。另在 `e2e/restore.spec.ts` 用显示同名的两条冲突路径，真实点击单选和确认，在请求边界核对唯一的原路径，不能用预置选择或直调流程替代。不动还原算法。
- [x] 6. 依赖 5。用 6 联查普通、重启后历史及 `e2e/approval-mode.spec.ts` 自动档还原，用 `test/renderer-restore-components.test.ts` 分开核对 6、7 的还原流程主动刷新和独立后台刷新，覆盖入口消失后仍能查看结果。核对中英文、真实按钮及其他弹框不受影响。
- [ ] 7. 过格式、lint、类型、相关单测、spec-check 和 CI。改写旧期望时按用例登记「测试改动」，不减弱原行为断言。按 heavy 做独立多视角评审和新突变核验，变更文件跑 StrykerJS 报告，评审登记后回填矩阵。历史重放交 CI。
- [ ] 8. 对照验收逐条核对 1–8，核实测试、版本与执行授权，走查并入最后的统一走查。全部现场，用临时目录中的假文件，不碰真实项目，全程本机录制，按本份编号单记结果。真实窗口另核授权，不自行启动本机 Electron。
- [ ] 9. 清理临时材料，核对预算、回链、待办去向、索引和检查结果，保留规定的走查证据。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-16 · `feat/ui-restore-dialog` 基于 `d945cfcf`，未提交、未推送，本路尚无 PR。第 7 步由协调者接手，核对试译记录和 reply-parts 审后差异，安排独立评审、突变与 CI。合入 #166 后核对两项 440 对照，未合入时仍保留断言。现场验收未做。

关联 PR 均为草稿。#161（`5b709d0e` → dev）spec-check、draft-ok 失败，#163（`f8862de2` → dev）draft-ok 通过。#166（`da598665` → docs/ui-dialogs）ci 失败，#168（`d945cfcf` → docs/ui-settings）ci 通过。均非本路工作树结果。

## Open

（无）

## 验收矩阵

路径相对 `apps/desktop/`。每行给出主验证用例名片段，其他层补充断言见步骤和实施记录。突变列待汇总评审登记。

| 验收号 | 层 | 测试用例名片段 | 门禁命令 | 突变 | 平台 |
| --- | --- | --- | --- | --- | --- |
| 1 | e2e | `e2e/restore.spec.ts` · 纯压暗、双语长清单、焦点与取消、点击显示同名的冲突控件、手动档获焦刷新；`e2e/restore-controls.spec.ts` · 普通框宽 440（依赖 #166） | test:e2e | — | macOS、Linux |
| 2 | e2e | `e2e/restore.spec.ts` · 纯压暗、双语长清单、焦点与取消 | test:e2e | — | macOS、Linux |
| 3 | 集成 | `test/renderer-restore-components.test.ts` · 三组含零、动作与跳过原因 | test | — | 任意 |
| 4 | 集成 | `test/renderer-snapshots.test.ts` · 冲突默认保留且只送明确覆盖项 | test | — | 任意 |
| 5 | 集成 | `test/renderer-snapshots.test.ts` · 执行锁与清单过期后重新确认、过期后在 %s 取消只刷新一次 | test | — | 任意 |
| 6 | e2e | `e2e/restore.spec.ts` · 手动档获焦刷新、自动档还原后 30 秒刷新移除入口、重启后从历史还原 | test:e2e | — | macOS、Linux |
| 7 | 集成 | `test/renderer-restore-components.test.ts` · 部分完成或全失败、执行被拒或过期后重读失败、stays visible until closing | test | — | 任意 |
| 8 | e2e | `e2e/restore.spec.ts` · 点击显示同名的冲突控件后仅提交选中的原路径 | test:e2e | — | macOS、Linux |
