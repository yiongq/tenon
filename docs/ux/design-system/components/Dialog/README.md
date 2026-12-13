# Dialog

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

弹窗：要你停下来看一眼、点一下的事。

- 宽 440，圆角 `t-radius-lg`，内边距 24，底 `t-surface-modal`，`t-shadow-lg`，后面一层 `t-scrim`。暗色里底是暗的，不提亮。
- 标题 `t-title`，直接问要做的事：「删除这个会话？」。说明 `t-micro`，写清会怎样、能不能撤销。
- 按钮靠右，主按钮在最右，写动词。
- 窗口窄了：左右各留 12；内容太高时中间滚，标题和按钮不动。
- 进出用 `t-dur-sheet`。打开时焦点进弹窗：有输入框就在输入框，删除这类落在「取消」。Tab 不出去；Esc 等于取消；关掉后焦点回到原处。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`ui/dialog.tsx、alert-dialog.tsx`。
