# IconButton

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

图标按钮：只有图标，平时没有底色，28 和 24 两种。

- 28×28 放 16 的图标，圆角 `t-radius-control`；24×24 放 14 的图标，圆角 `t-radius-sm`。
- 指上去 `t-alpha-2`，按下和点开之后 `t-alpha-3`；图标从 `t-text-secondary` 变成 `t-text-primary`。
- 能点的范围不小于 24×24。
- 你要提供：图标，和一句给读屏软件念的名字。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/button.tsx，size=icon-sm / icon-xs`。
