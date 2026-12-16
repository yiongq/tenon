# TextField

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

单行输入：高 36，放在设置的一行里时高 32。

- 底 `t-surface-1`，边 `t-border-control`，圆角 `t-radius-control`，左右 12。
- 指上去边换 `t-border-control-hover`；按下和正在写时边换 `t-border-focus`，外面再加 1px 同色，看起来是 2px。
- 填错了：边换 `t-text-danger`，下面一行 `t-micro` 写怎么改；离开输入框才检查，不边写边报错（建议值）。
- 命令、地址、标识这类内容用等宽 `t-code-inline`。
- 你要提供：左边或上面的名字；占位文字只举例子，不代替名字。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/input.tsx`。

## 已批变体（2026-12-16）

- 密钥：340 × 32，只显示固定圆点占位，不反映真实长度；已配置、输入替换、清空待删除三种状态照 settings-pages。来自 settings-pages。
