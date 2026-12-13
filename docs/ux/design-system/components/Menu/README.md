# Menu

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

菜单：点一个钮弹出来的一列动作。

- 圆角 `t-radius-box`，内边距 4，底 `t-surface-overlay`，边 `t-border-subtle`，`t-shadow-md`。
- 一行高 28、圆角 `t-radius-control`；图标 16；快捷键放最右，用 `t-text-muted`。带说明的行最低 44，说明用 `t-micro`；选中的那行除了打勾，整行垫 `t-alpha-2`。
- 删除这类动作放最后，用线隔开，字用 `t-text-danger`。
- 删除那行指上去、按下用浅红底，不用灰底。
- 离窗口边不到 8 时换到另一边弹；太长就在里面滚，最高到窗口边留 8（建议值）。
- 出现用 `t-dur-snap` 淡入，消失用 `t-dur-fast`。Esc 关掉，焦点回到原来那个钮；上下键移动，打字母跳到那一项。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/dropdown-menu.tsx`。
