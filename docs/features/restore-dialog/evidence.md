# 文件还原确认框 · 核对依据

2026-12-15 对照原型、设计系统和 `8cc87577`。只核对资料和代码，不操作真实文件，不依赖第三方探针。

### E1 · 清单型宽度和关闭后的反馈

原型 5.5 页面样式为宽 480、内边距 24、圆角 18，纯压暗，预览无关闭图标。5.6 的成功提示依靠改动条。以页面样式和可点击窗口核准，入场中的半透明截图不用来取色。[Dialog](../../ux/design-system/components/Dialog/README.md) 标准宽 440，规定了窄窗边距、滚动和焦点。[Button](../../ux/design-system/components/Button/README.md) 规定主按钮靠右。

什么时候重核：画面、Dialog 导出或改动条的结果承接规则变化时。

### E2 · 预览三组和冲突重叠

`apps/desktop/src/main/host/snapshot-restore.ts` 的 `planRestore` 把冲突另列为还原或删除候选的子集。`applyRestore` 检查覆盖项属于冲突。`packages/contracts/src/ipc/snapshot.ts` 的 `snapshotPreview` 给跳过项原因和可选的曾承诺标记，`snapshotRestore` 限一次覆盖选择最多 50,000 条，结果带实际数量和失败路径。此上限不限制预览行数。

`apps/desktop/src/renderer/src/lib/visible.ts` 的 `visible` 将制表符显示为 `\u{0009}`，与直接含这段字面文本的路径显示相同。两者都可能在冲突集合里，只检查提交项是否属于冲突无法识别错选。验收 8 需要从实际控件点击到请求逐字核对。

什么时候重核：快照计划、覆盖选择、跳过原因或结果契约变更时。

### E3 · 取消、重看和结果保留

`apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `previewGroups`、`overwritePaths`、`RestoreFlow.open`、`RestoreFlow.confirm`、`RestoreFlow.cancel` 处理预览迟到、冲突选项、执行锁和延迟刷新。`apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx` 的 `RestoreLink`、`RestoreSkipReason` 显示确认、原因、结果或错误。05 的 log「评审 · 2026-10-30 · 审过 6549a1f」及 `apps/desktop/e2e/restore.spec.ts` 的 05 验收 33 记录了结果可读的要求。

`apps/desktop/src/renderer/src/runtime/SnapshotProvider.tsx` 的 `SnapshotProvider` 在窗口获焦及每 30 秒刷新。`apps/desktop/src/renderer/src/components/thread/RunEndCard.tsx` 的 `SummaryLine` 在入口消失时仍保留 `RestoreLink`，后台刷新独立于 `RestoreFlow.cancel` 触发的刷新。

什么时候重核：结算入口、关闭刷新时点或结果框生命周期变化时。
