# ScrollToLatest

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

回到最新：往上翻之后浮在输入框上方的圆形按钮，点它回到最后。

- 高宽 `t-h-control`（36），圆形，底 `t-surface-overlay`，`t-shadow-sm`；离末尾超过 200px 才出现，走 `t-dur-snap` 淡入淡出。
- 任务进行中，箭头换成三个在动的 4px 小点，做完变回箭头。名字里同时说「任务进行中」。
- 消息流底部、输入框上方有一段 48 高的渐隐，内容像从输入框后面滑出去。渐隐不挡点击。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`thread/ScrollToLatest.tsx`。
