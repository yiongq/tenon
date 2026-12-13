# Link

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

链接：带下划线的 `t-text-accent` 字。

- 指上去下划线加粗到 2px；按下字换 `t-text-primary`。
- 会离开 Tenon 的链接（`http`、`https`、`mailto`）先弹窗问一句，写出完整网址，太长就折行，默认停在「取消」上；别的协议不打开。没打开就出小提示（默认停在哪、没打开怎么说是建议值）。
- 小号用在设置说明和提示条里，能点的范围往外扩 4。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/button.tsx，variant=link`。
