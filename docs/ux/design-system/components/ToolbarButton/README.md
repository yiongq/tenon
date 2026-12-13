# ToolbarButton

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

输入框下面的按钮：选模型、选审批档，平时像一行普通的字。

- 高 28，左右 10，字 `t-ui`、`t-text-secondary`，圆角 `t-radius-control`。
- 指上去 `t-alpha-2`；点开菜单后一直保持这个底色，直到菜单关掉。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`composer/ModelMenu.tsx、ApprovalModeMenu.tsx`。
