# fix-image-results · log

## 挑刺评审 · 2026-12-24 · 审过 b851a36b

结论：不通过。新上下文的独立评审，角度是事实和接口、会话是否仍会卡住、安全、测试。它按草稿写了原型并跑了现有测试。突变：无（审 spec）。

- [blocker] Anthropic 不收失败工具结果里的图片，草稿没提，会话仍会卡死 · 已改：规则 1 加 `failed-result`，加验收 8，evidence 加 E5
- [blocker] 编码器开始读 `supportsVision`，草稿没写要加进 `WIRE_MODEL_FIELDS`，也没写它与 custom-vendors 不变量 5 冲突 · 已改：写进接口和 Changes，加决策卡 D4
- [blocker] 换掉旧图违反 02 前缀纪律第 4 条和不变量 8 · 已改：只拦新来的图，历史不变，加验收 10
- [major] Anthropic 上累积的图片仍会超出张数和总大小 · 已改：规则 2 按张数、总长度和 20 张之后的边长判断，加验收 9
- [major] 「长度超过上限 1」不可能是合法 base64 · 已改：验收 6 用下一个合法长度
- [major] 宽或高为 0 的图会照发 · 已改：归为 `unreadable`
- [major] 验收 5 的消息形状在真实流程里不会出现 · 已改：按会话重建后的真实顺序写，改为集成测试
- [major] 说明里的调用 id 是注入点 · 已改：改写序号，加验收 13
- [major] 编码器版本、历史不变、数据不进日志没有验收 · 已改：验收 10、13、15
- [minor] 估算数字算错、小图高估、验收歧义、说明原文缺失、用户消息里的图片没写、plan 漏了写死版本的用例 · 已改
- [建议] 探针改成真实形状并加一轮 · 已改。`image/jpg` 的既有行为记进开放问题

## 可测性试译 · 2026-12-24 · 审过 e900a3e5

新的 agent 只读 spec.md，交回 22 条，全部处置，没有要改方案的。

- 验收 3 · 旧会话停在哪个模型、断言什么没写 · 改了，分三种情况写
- 验收 4 · 摘要和子任务用哪个模型判断没写 · 改了
- 验收 5 · 看哪一次请求没写 · 改了，同一轮和重开后都看
- 规则 5 · 只有图、没有文字时内容没写 · 改了，就是 `moved`
- 验收 6 · 类型名写法、数字格式、半个文件头各没写清 · 改了，三处都写明
- 规则 4 · Anthropic 上说明的形式没写 · 改了，单独成一个文本块
- 验收 9、规则 2 · 总长度测几条线路、到顶后更小的图发不发 · 改了，两条都测，放得下的照发
- 验收 10 · 图加在哪里、用哪一行没写 · 改了
- 验收 11 · 缺前提和换算 · 改了，写明用量、阈值和每 4 个字符算 1
- 验收 13 · 从哪一层放入、怎么造失败、在哪里看 · 改了
- 验收 14 · 样例来源、`promptHash` 含不含版本 · 改了
- 验收 15 · 漏改一个版本时怎样 · 改了，漏任何一个都失败。同时写明现在的版本号
- 验收 16 · 先后和判定没写清 · 改了，分两轮，按顺序对应
- 规矩「不能让 `encode()` 抛错」 · 范围没写 · 改了，`data` 和 `mediaType` 为任意字符串时也成立

## 实施 · 2026-12-24

- 探针 P1 前两次没有读到钥匙串，没有发出请求。owner 说「用钥匙串」后第三次跑通，结果见 evidence.md。
- 花费：2026-12-24 · 探针 P1，7 次请求 · 约 0.005 元 · 累计 0.005 / 10 元
- 先做不依赖 P1 的部分：`packages/kernel/src/provider/wire/image.ts` 的识别和判断、`MODEL_NOTES.image`，提示层升到 14。`openai-chat` 当时还没有接上，等 P1。
- `anthropic-messages` 已接上（编码器版本 5），用量估算已改，`WIRE_MODEL_FIELDS` 加了两个字段。相关 kernel 测试 2174 条通过。
- 测试改动：`packages/kernel/test/prompts/version.test.ts` · 写死 13 的两条用例 · 提示层升到 14，按版本门禁的要求登记新哈希
- 测试改动：`packages/kernel/test/provider/wire/anthropic-messages.test.ts` · 02 不变量 10: builds the documented body · 原样例是失败结果带残缺的 PNG，正是接口会拒收的形状，改为成功结果带完整文件头的 PNG
- 测试改动：`packages/kernel/test/provider/vendor-blocks.test.ts` · leaves modelWireHash alone when only a field encode() never reads changes · `contextLimit` 现在会被编码器读，从「不影响」改到「影响」，补 `supportsVision`
- 测试改动：`packages/kernel/test/provider/vendor-blocks.test.ts`、`definitions.test.ts` · 写死 Anthropic 编码器版本 4 的用例 · 版本升到 5
- 测试改动：`packages/kernel/test/provider/wire/encoder-version.test.ts` · M6 不变量 5 的两个 `modelWireHash` 样例 · 按 D4 换成新值，请求字节的样例没有改，只追加了版本 5 的行
- `openai-chat` 已接上（编码器版本 3）。带「复现」的用例换回旧编码器后全部变红
- 测试改动：`packages/kernel/test/provider/wire/openai-chat.test.ts` · refuses an image anywhere a user message cannot carry it · 工具结果里的图片不再抛错，拆成只查助手消息的一条，另加工具结果写成一个字符串的用例
- 测试改动：`packages/kernel/test/provider/definitions.test.ts` · 写死 `openai-chat` 编码器版本 2 的用例 · 版本升到 3
