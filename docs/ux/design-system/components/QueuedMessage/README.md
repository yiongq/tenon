# QueuedMessage

> 目标样子，不是现状；和已批准的 spec 不一样时，照 spec。见 [总说明](../../README.md)。

**还没生效：** 喊停以后排队的话怎么处理，现在照 [spec 02](../../../../architecture/02-agent-loop/spec.md)，留在队里。要换成下面这样，先得有 owner 点名批准的新 spec。

排着的话：它在干活时你又说的话，先排着，还没发出去。

- 和你说的话一样靠右，圆角 `t-radius-box`，右边「···」里有修改和撤回，下面能「立即发送」：先停下手上的事，再发这一句。
- 这一轮做完、或你点了拒绝：排着的自动发出。出错或到了上限：继续排着，点「立即发送」再发。
- 你喊停：排着的话全部回到输入框，由你决定还发不发。几句就按先后一句一行，放在你正在写的字前面，正在写的不丢。
- 点「立即发送」也会停下手上的事，但只发这一句，别的继续排着，不回输入框。
- 没发出去的样子见 [UserMessage](../UserMessage/README.md)。
- 代码里的位置（都在 `apps/desktop/src/renderer/src/components/` 下）：`thread/ThreadExtras.tsx`。
