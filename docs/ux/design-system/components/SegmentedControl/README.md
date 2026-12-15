# SegmentedControl

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

分段选择：两三个选项排成一条，选中的那段浮起来。

- 外框 `t-alpha-1` 底、圆角 `t-radius-control`、内边距 2；每段高 24、圆角 `t-radius-sm`、字 `t-micro`。
- 选中的底是 `t-surface-overlay`，外加一圈 1px `t-border-control`（暗色里用 `-hover` 那档）。
- 换的是眼前的内容（预览 / 代码）用标签页的读法；改的是一项设置（跟随系统 / 亮色 / 暗色）用单选的读法，左右键换。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/toggle-group.tsx`。

## 已批变体（2026-12-16）

- 下划线页签（全部会话页）：高 32、左右内距 2、间隔 12，选中无底色、下面 2 的主文字色线；读法和键盘照标签页。来自 list-and-model-menu。
