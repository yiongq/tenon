# StatusLine

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

进度的一行字：它正在做什么，排在对话最后。

- 高 28，字 `t-ui`、`t-text-muted`，左边三个小点在动（`t-fill-brand`）。
- 刚发出还没动作时用一个短词（「琢磨中」）。有动作就写动作：「正在读 src/store/pick.ts」「正在运行 pnpm test」。
- 这一步满 8 秒，后面才写秒数。
- 后面有「›」，点开能看已经做过的每一步。
- 读屏软件只念动作，不念秒数。减弱动效时点不动，留三个静止的点。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`thread/StatusLine.tsx`。
