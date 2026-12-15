# SettingRow

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

设置里的一行：左边名字和说明，右边控件。

- 最低 56，上下 12，行与行之间 1px `t-border-subtle`。
- 名字 `t-ui`，说明 `t-ui-sm`、`t-text-muted`。说明写它会带来什么，不重复名字。
- 右边只放一个控件：开关、下拉、输入框或描边小按钮。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`settings/sections.tsx`。

## 已批变体（2026-12-16）

- 添加网站：右侧输入框 340 × 32 加描边按钮高 28，间隔 12；窄窗先缩输入框，保留添加和移除。来自 settings-pages。
