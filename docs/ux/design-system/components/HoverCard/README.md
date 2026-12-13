# HoverCard

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

悬停卡片：指到出处上、点开上下文圆环时出来的小卡。

- 圆角 `t-radius-box`，内边距 12，底 `t-surface-overlay`，`t-shadow-md`。
- 指上去等 300 毫秒再出；从出处移到卡片上的路上不消失。键盘走到出处也会出，Esc 关掉（建议值）。
- 出处：标题加网站名。往上弹；上面不到 88 才往下弹；右边放不下就靠右对齐。上下文：用了多少、占几成、快满了会怎样。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/popover.tsx`。
