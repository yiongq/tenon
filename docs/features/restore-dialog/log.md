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
