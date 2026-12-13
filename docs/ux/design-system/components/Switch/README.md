# Switch

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

开关：36×20，圆点 16，点了马上生效。

- 关：空心，`t-alpha-2` 底加一圈 1px `t-border-control`，圆点 `t-border-control-hover`。开：实心 `t-fill-accent`，圆点 `t-text-on-accent`。不看颜色也分得清。
- 指上去、按下：底深一档。圆点滑过去走 `t-dur-snap`。
- 不要和「保存」按钮一起用。能点的范围往外扩 4。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/switch.tsx`。
