# restore-dialog · 记录

## 评审 · 2026-12-15 · 审过 e7c55123

结论：不通过
评审：另一个只读 Codex 会话，第一轮。下列处置仅指草案修订，未修改产品代码。
突变：0 个。spec 阶段不跑突变
发现：

- [major] 冲突选择缺少从实际控件到提交路径的验证 · 证据：`docs/features/restore-dialog/plan.md`「验收矩阵」第 4 条及步骤 5。`renderer-snapshots.test.ts` 直接调用 `RestoreFlow.select`，组件测试通过预置状态检查显示。只读模拟两条经 `visible` 转换后同名的路径，若控件误传显示文本，会把还原选择变成另一条删除授权，两层分测均可能漏掉 · 增加实际点击冲突选项并核对 `snapshot.restore.overwrite` 原路径的集成或端到端用例。 · 已修 a5a03214
- [建议] 区分还原流程刷新与后台刷新 · 证据：`docs/features/restore-dialog/spec.md`「结果」、验收 6，`SnapshotProvider.tsx` 的 `SnapshotProvider` 仍会在窗口获焦及每 30 秒刷新 · 明确仅延后还原流程主动触发的刷新，并验证后台刷新移除入口时结果框仍可读。 · 已修 a5a03214

## 评审 · 2026-12-15 · 审过 244464b7

结论：通过。评审者为另一个只读 Codex 会话，第二轮；第一轮 major 复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → 「对 05 §一键还原的增补」的「框与按钮」、「需先进设计系统（待批）」及验收 1。仅清单型还原框宽 480，普通框仍宽 440，外观待批。
- 开放问题 2 → 「对 05 §一键还原的增补」的「读清单」「冲突与确认」「结果」及验收 3–5、7、8。同框补齐状态，保留三组计数、逐项选择和有条件的冲突动作。
- 开放问题 3 → 「不做」「结果」及验收 6、7。本轮保留结果页，不自动关闭，改动条上线后另定。
- 开放问题 4 → 「对 presentation-r1 §00 的两条的局部替换」。还原框和遮罩的令牌修订由协调者落实。

## 评审 · 2026-12-16 · 审过 d2e42c1b

结论：通过（复核第 2 轮，新上下文，只读，Codex；范围 8f140a88~1..d2e42c1b）。
突变：0 个。只改规格文字。

- [建议] plan.md 交接仍写待提交 · 证据：plan.md「当前」「交接」 · 已修：改为已提交并指向本节
- [建议] 普通框 440 的验收依赖共用弹框宽度先改（现为 384，本份「不做」不改共用弹框） · 证据：验收 1、「不做」 · 已修：plan「交接」写明依赖 dialogs-turn-end

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。

## 评审 · 2026-12-16 · 审过 5b709d0e

结论：不通过（可测性试译：先澄清再开工）。Codex 只读，新上下文，审过 `5b709d0e`。
突变：0 个（本轮未跑）

- [major] 验收 1 限定 440 对照为改名框和删除确认框，修正实施依赖 · 证据：dialogs-turn-end「改名和删除确认框」及验收 1，共用默认宽度不变 · 已修 81841d6b
- [建议] 验收 1、2 明确各阶段无 × 及关闭方式 · 证据：设计系统 Dialog「已批变体」的清单型 · 已修 81841d6b
- [建议] 验收 5、6 分开统计首次取消与过期取消刷新次数 · 证据：`apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` 与 `RestoreFlow.cancel` · 已修 81841d6b
- [建议] 验收 6 用获焦事件与 30 秒定时器观察后台请求 · 证据：`apps/desktop/src/renderer/src/runtime/SnapshotProvider.tsx` 的 `SnapshotProvider` 与组件测试的模拟差异 · 已修 81841d6b
- [建议] 验收 7 补执行阶段五种业务拒绝 · 证据：`packages/contracts/src/ipc/snapshot.ts` 的 `snapshotRestore` 和 `apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` · 已修 81841d6b

## 实施 · 2026-12-16 · 第 4–6 步

- 依本次任务与 #166 并行。按设计系统 Dialog「已批变体」在 `apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx` 的 `RestoreLink` 组合现有弹框原语，局部纯压暗、480 宽、内距 24、圆角 18、各阶段无 ×，仅中段滚动。清单逐行展示等宽路径和动作，冲突选择跟随对应行，按原路径提交。两份 common.json 仅新增本框动作。共用弹框、快照流程及接口未动。
- 先在旧组件上核对新断言，双语动作和冲突条件说明共 3 项失败。实现后 `apps/desktop/test/` 的 `renderer-restore-components.test.ts`、`renderer-snapshots.test.ts`、`renderer-snapshot-views.test.ts`、`renderer-snapshot-refresh.test.ts`、`copy-coverage.test.ts` 共 106 项通过。覆盖空组及跳过原因、冲突改选、执行锁、初次及过期取消刷新次数、再次确认、结果与执行拒绝五码。
- 测试改动：apps/desktop/e2e/restore.spec.ts · 05 验收 15、29、33 的 restoreFile · 行内新增动作，原整行仅等于路径的期望改为精确核对唯一一行内的完整路径与还原动作，保留实际文件、权限、历史和结果检查。
- `apps/desktop/e2e/restore.spec.ts` 使用临时 Git 仓库与假文件，手动档触发窗口获焦事件，自动档推进 30 秒定时器，分别统计真实 SnapshotProvider 的后台请求和关框刷新。另用模拟预览与执行回复检查长清单和同名冲突的实际点击、唯一请求。对照框单列在 `apps/desktop/e2e/restore-controls.spec.ts`，依赖 #166。核对原 `approval-mode.spec.ts` 自动档用例，未修改该文件。
- 格式、lint、强制类型检查通过。共享锁无法以写方式打开，申请提权未成功，改为只读打开原锁并取排他锁，经仓库 call_heavy 串行运行。Playwright 只收集，未启动 Electron。spec-check 被 review 拦截，涉及本份和 settings-pages 的试译标题及结论格式、reply-parts 评审处置与审后改动。保持原记录，未改 Status。待协调者核对评审轮次、安排第 7 步独立评审、突变、CI 及后续现场走查。

- 更正（协调者，2026-12-16）：上面「审过 5b709d0e」那节原标题写成「评审 · 2026-12-16 · 可测性试译」、结论写成「先澄清再开工」，是协调者任务说明给错了格式，检查器认不出；只改了标题和结论一行的写法，内容和处置不变。
- 测试改动：apps/desktop/test/renderer-history-refresh.test.ts · 05 验收 18 两条 · 还原框改用底层弹框的 Popup 和 DialogPortal、DialogOverlay，测试替身补上这几个导出（与 renderer-restore-components.test.ts 的替身一致），断言不变。CI 在 400e2432 上发现，协调者补。
