# StepGroup

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

步骤组：一轮里做过的每一步收成一行，想看再点开。

- 收着：一行摘要，`t-ui`（14 / 20）、最低 28、`t-text-muted`，和干活时的那行字一样大、在同一个位置：「读了 1 个文件，查找 1 次，改了文件，运行了 1 条命令 ›」。有没做成的，步数写进摘要。
- 点开：下面一张卡，圆角 `t-radius-md`，1px `t-border-subtle`，不铺底色；每步一行高 36，行间一条细线。
- 没有时间轴的圆点和竖线。
- 在跑的时候也能点开，新的一步从下面加进来，已经点开的不会自己收。
- 卡里的每一行见 [ToolRow](../ToolRow/README.md)。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：thread/ToolRow.tsx，外面这层要新建。
