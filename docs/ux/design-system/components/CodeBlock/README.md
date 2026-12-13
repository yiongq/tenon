# CodeBlock

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

代码块：左上角写语言，右上角查看和复制。

- 底 `t-role-code-bg`，圆角 `t-radius-md`，内边距左右 16、下 16，边是 0.5px `t-border-subtle`，字 `t-code`（14 / 23）。
- 语言和两个钮在同一条中线上。查看和复制平时不显示，指上去或键盘走到时才出来。
- 复制好了，图标换成勾，1.4 秒后换回来。没写语言就不写字，不写「text」（建议值）。
- 不限高，只横向滚。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`thread/block-registry.tsx`。
