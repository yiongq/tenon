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

- 更正（协调者，2026-12-16）：上面「审过 5b709d0e」那节原标题写成「评审 · 2026-12-16 · 可测性试译」、结论写成「先澄清再开工」，是协调者任务说明给错了格式，检查器认不出；只改了标题和结论一行的写法，内容和处置不变。

## 评审 · 2026-12-16 · 审过 0abe609e

结论：通过    评审：#168 所含 restore-dialog 可测性试译复核，heavy。增量：只看 5b709d0e..0abe609e 的试译处置、验收文字与修订出处。规格与测试、调用方与安全两个独立视角及新上下文汇总均为 GPT-6。未开自动合并。
突变：0 个，仅复核规格文字。本记录不评 #170 的还原实现，不计入其实施评审轮次，不代表现场验收。

发现：

- [major] 验收 1 限定 440 对照为改名框和删除确认框，修正实施依赖 · 证据：dialogs-turn-end「改名和删除确认框」及验收 1，共用默认宽度不变 · 已修 81841d6b
- [建议] 验收 1、2 明确各阶段无 × 及关闭方式 · 证据：设计系统 Dialog「已批变体」的清单型 · 已修 81841d6b
- [建议] 验收 5、6 分开统计首次取消与过期取消刷新次数 · 证据：`apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` 与 `RestoreFlow.cancel` · 已修 81841d6b
- [建议] 验收 6 用获焦事件与 30 秒定时器观察后台请求 · 证据：`apps/desktop/src/renderer/src/runtime/SnapshotProvider.tsx` 的 `SnapshotProvider` 与组件测试的模拟差异 · 已修 81841d6b
- [建议] 验收 7 补执行阶段五种业务拒绝 · 证据：`packages/contracts/src/ipc/snapshot.ts` 的 `snapshotRestore` 和 `apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` · 已修 81841d6b
- [blocker] restore-dialog 试译修订记录缺少版本出处并引用旧标题，按「违反成文规则」定级。 · 证据：细则「4. 改动两条路」要求 ready 后每条修订注明相关提交或 PR。修订行原先未注明版本，所引「可测性试译」节已更名。现已指向 log.md「评审 · 2026-12-16 · 审过 5b709d0e」并注明 81841d6b（PR #168）。 · 已修 1f4eab76

两视角核对一致。验收 1 的普通框对照限于改名和删除确认框各宽 440，清单框宽 480。验收 1、2 覆盖五阶段的关闭方式。验收 2、5、6 明确初次取消零刷新，过期重读中或新预览后取消一次，结果关闭前零次、关闭后一次，获焦和 30 秒后台刷新另计。验收 7 的五种业务拒绝均须逐码检查，不重试、不显示假成功。未放宽冲突默认保留或确认要求。
