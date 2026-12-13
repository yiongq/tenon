# SessionListRow

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

全部会话里的一行：名字在左，时间在右。

- 高 52，圆角 `t-radius-control`，行间一条 `t-border-subtle`。名字和页面标题左边线对齐，底色往两边多出 10。指上去，时间换成「···」。
- 选几个的时候左边出现勾选框，上面多一条操作栏：置顶、标为未读、归档、删除。「全选」只选筛选之后看得到的。删了一部分没删掉的，没删掉的还勾着。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`shell/SessionsPageRow.tsx`。
