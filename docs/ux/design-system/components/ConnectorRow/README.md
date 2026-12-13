# ConnectorRow

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

连接器一行：图标、名字、它能做什么、现在的状态。

- 图标外面的方块 32、圆角 `t-radius-sm`；名字 `t-ui-strong`，说明 `t-ui-sm`，状态 `t-micro`。
- 接好了：名字后面一个绿勾。要登录：黄字。出错：红字，右边给「查看日志」和「重启」。状态总有文字，不只靠颜色。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`settings/ConnectorsPane.tsx`。
