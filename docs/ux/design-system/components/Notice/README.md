# Notice

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

小提示：做成了、没做成、离线了，用一小条告诉你。

- 做成了：右下角，圆角 `t-radius-md`，6 秒后自己消失；指着它或焦点在上面时不消失（建议值）。
- 出错了：同一个位置，红边，一直留着等你关，说清接下来能怎么办。
- 同时只出一条：新的换掉旧的；出错的不会被做成了的换掉（建议值）。
- 离线、「再按 Esc 停止」：在输入框上方 8，和输入框一样宽，圆角 `t-radius-box`，边 `t-border-subtle`。
- 出错的那种要让读屏软件马上念出来；其他的等它念完手上的再念。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：要新建；现在有 ui/tooltip.tsx，输入框上面的条在 composer/ComposerBanner.tsx、composer/ConnectorStatusNotice.tsx。

## 已批变体（2026-12-16）

- 降档条：输入框上方，13/20 琥珀样式、6 的点、「知道了」；位置照 spec 06。连续、累计、子任务三种。来自 approval-card-look。
