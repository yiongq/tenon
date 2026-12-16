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

## 已批变体（2026-12-16）

- 会话行菜单（侧栏和全部会话页的「···」）宽 200；通用菜单宽不变。来自 shell-chrome。
- 思考强度子菜单：宽 260，左隔 6（照清单第 19 项原文）；顶部说明 `t-micro`，内距上下 8、左右 10；右侧胶囊 `t-tag`，左右内距 6。默认胶囊灰底；「用量最大」字用 `t-text-warning`，胶囊底是 14% `t-text-warning` 与 86% `t-surface-0` 按 sRGB 混出的**不透明**色（两者取当前主题），各通道取整到 8 位；行底变化不透过胶囊。复算对比亮约 4.88∶1、暗约 6.04∶1。只用于这个变体，不改全局警示色。原型没画、要补的状态：双标签加勾（同一行两个胶囊并带当前项的勾）。来自 list-and-model-menu。
