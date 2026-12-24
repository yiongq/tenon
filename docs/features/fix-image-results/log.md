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

## 评审 · 2026-12-24 · 审过 86ac26ec
结论：通过    评审：汇总评审由新派的子 agent 完成，模型是 Opus，没有参与实现和前面的评审。规格、安全、突变三个视角审的都是 92278757，汇总评审拿到的是它们的发现摘要和作者声称的处置，不是回复原文。汇总评审逐条对着代码和测试核实了处置，并看了 92278757..86ac26ec 这段增量。没有开自动合并。
突变：突变视角出了 142 处，33 处是测试缺口，没有发现生产代码错误。汇总评审另外抽查 38 处，35 处变红，3 处仍然绿：一处改的是 86ac26ec 已删掉的长度规则，不再适用；另外两处见下面的建议。「仍然绿」只跑了相关的 kernel 测试（86ac26ec 上 440 条），没有跑全量。盯住各条验收的 12 处登记在后面。
发现：
- [major] 改了说明文字后漏升某个版本，测试不一定失败；照规则三个都升，测试反而会红（规格视角，验收 15） · 证据：汇总评审改了一句说明并模拟升版本。三个都升并补上新行后，`encoder-version.test.ts` 全绿，只剩别处写死版本号的用例要照惯例更新。漏升任何一个都会红。Anthropic 的版本和样例行都忘掉时，只有新加的 `NOTES_HASH` 会红 · 已修 d60fb4c0
- [major] 厂商的 400 回显图片时，图片数据进了日志和会话记录（规格、安全两个视角都定 minor；它违反验收 13 和「图片数据不进日志」，按评审规则至少是 major） · 证据：`errors.ts` 的 `errorDetail` 去掉这一步后，「验收 13」的用例变红 · 已修 86ac26ec
- [major] 第一版修法在 6eff25e4 上让 `stream()` 抛错。厂商回显约 560 万字符以上、不带 data URL 前缀的 base64 时，按长度匹配的正则报 `Maximum call stack size exceeded`，违反 01 不变量 3（汇总评审新发现） · 证据：Anthropic 适配器收到回显 800 万字符图片的 400 和 529 时都会 reject，92278757 上不会；整轮里 529 只发出 1 次请求，回显 400 万字符时是 3 次。换成按文件头匹配后，同样的 400 和 529 都正常变成 `error` 事件，四种格式到 1 亿字符都不报错，最慢 67 毫秒 · 已修 86ac26ec
- [major] 按长度匹配还会误删普通诊断文字（完整检查发现） · 证据：`error-logs-session.test.ts` 的「error-logs 验收 3」用几百个 m 作填充，在 6eff25e4 上失败；汇总评审在 86ac26ec 上重跑这个文件，3 条全过 · 已修 86ac26ec
- [建议] 估算把工具参数里形似图片的对象清零（规格视角，原级 minor） · 证据：`compaction.ts` 的 `weighed` 只看消息内容和工具结果内容，内容是字符串、null 或缺字段时原样返回；把工具参数也清零的突变变红 · 已修 d60fb4c0
- [建议] 特制 JPEG 让每次请求都把整张图扫一遍，没有长度的标记也读错（安全视角，前一条原级 minor） · 证据：`image.ts` 的 `JPEG_STEPS` 调小、调大，以及去掉无长度标记的处理，都变红 · 已修 d60fb4c0
- [建议] 验收 14 没有点名用例，验收 2 没有断言说明的位置（规格视角，原级 minor） · 证据：`encoder-version.test.ts` 和 `image-results.test.ts` 已有对应断言 · 已修 d60fb4c0
- [建议] 验收 4 的子任务用例分不出是按谁的模型判断（规格视角，原级 minor） · 证据：02 写明子会话的 Run 不解析模型，一律沿用发起它的父 Run；`mailbox.ts` 的 `dispatchChild` 用的也是父 Run 的模型 · 不修：不成立，两边的模型不会不同，没有可区分的情形
- [建议] 突变视角的 33 处测试缺口 · 证据：`image.test.ts`、`image-history.test.ts`、`compaction.test.ts` 补了断言，汇总评审抽查的相关突变变红，没有逐个重跑这 33 处 · 已修 94e73543
- [建议] 工具消息的类型收成 string、custom-vendors 第 6 条补一句、plan 的交接改写（规格视角） · 证据：三处都在差异里，第 6 条的说明写在本规格里，没有动 implemented 的正文 · 已修 d60fb4c0
- [建议] GIF 的逻辑屏幕与帧尺寸可以不一致，base64 末尾多余位可以不为 0（安全视角） · 无证据 · 不修：只算建议
- [建议] 厂商只回显图片中间一段、把 `/` 转义成 `\/`，或给 base64 折行时，剩下的片段仍会进日志，最多 500 字符 · 证据：在 86ac26ec 上直接调用 `errorDetail` 可复现。这要多假设厂商不照原样回显，所以只定建议 · 不修：只算建议，值得写进规格的已知限制
- [建议] PNG 第 9 个字节不小于 0x40 时，`readImage` 仍认得、会发出，但开头是 `iVBORw0KGgp` 之类，去不掉 · 证据：把该字节改成 0x40 和 0xff 都能复现。真实 PNG 这里总是 0；前缀去掉最后的 `o` 就能覆盖 · 不修：只算建议
- [建议] 路径里恰好有 `/9j/` 时，从那里起的一段会被当成 JPEG 删掉 · 证据：`/data/9j/cache/file.json` 变成 `/data[image data].json` · 不修：只算建议，很少见，错误码和其余文字都还在
- [建议] 两处抽查突变仍然绿：日志规则只认 GIF89a，以及无长度的 JPEG 标记只认 D0 而不认 D1–D7 · 证据：相关测试 440 条（前一处）和 436 条（后一处）全过，都是同类里少测了一个值 · 不修：只算建议
- [建议] `vendors.md` 有三处比 evidence.md 说得更满：GLM-4.6 只收文字，E2 没有写，依据其实在 `zhipu.ts` 的文件注释里；智谱「图片只能放在用户消息」没有写明取自接口定义、文档没有明文禁止；Anthropic 超过 20 张时的 3000 像素写成了上限，官方页写的是建议值，真正的上限由报错给出 · 证据：对照 evidence.md 的 E1–E3 和 Anthropic 的 Vision 页 · 不修：只算建议，改措辞即可
既有问题：
- [既有] Anthropic 线路上，失败且内容为空的工具结果会写成没有 `content` 的 `is_error` 结果，公开项目报告接口会拒，会话可能同样卡住 · 证据：`anthropic-messages.ts` 的 `toolResult` 在 5f81c8db 上是同一行代码；接口会拒没有实测
没有覆盖：完整检查、格式、lint 和类型检查，桌面端除上面那个文件以外的测试，Electron 和 e2e，验收 15 里的 `pnpm evals:gate`，验收 16 的真实接口验证，基线评测。突变视角的 142 处没有重跑，它的突变块也没有交到汇总评审手里，所以没有登记。`spec-check.py` 提示总览没有跟着改：新增接口都在 kernel 内部，这次不用改。

单点核对：1eb6fd9f · 没有生产代码改动。`vendors.md` 三处说法与 evidence.md 的 E1–E3、`zhipu.ts` 的文件注释一致；`error-detail.test.ts` 和 `image.test.ts` 新增的用例让上次仍然绿的两处突变（只认 GIF89a、只认 D0）都变红；第 14 版基线评测 60 条，版本、哈希、沙箱状态、通过 56 条、没过的 4 条和 4.64 元都与本文「基线评测」一致，没有发现密钥，`pnpm evals:gate` 通过；log.md、plan.md 和入口页只改记录 · 通过

### 突变 M1 · fix-image-results 验收 1 · 门禁 test
文件：packages/kernel/src/provider/wire/openai-chat.ts
测试：packages/kernel/test/loop/image-results.test.ts
原文：
```
if (images.length > 0) {
    lines.push
```
改成：
```
if (images.length > 1) {
    lines.push
```

### 突变 M2 · fix-image-results 验收 2 · 门禁 test
文件：packages/kernel/src/provider/wire/image.ts
测试：packages/kernel/test/loop/image-results.test.ts
原文：
```
if (!model.supportsVision) return refuse('no-vision')
```
改成：
```
if (false) return refuse('no-vision')
```

### 突变 M3 · fix-image-results 验收 5 · 门禁 test
文件：packages/kernel/src/provider/wire/openai-chat.ts
测试：packages/kernel/test/loop/image-results.test.ts
原文：
```
n: String(toolMessages.length)
```
改成：
```
n: String(toolMessages.length - 1)
```

### 突变 M4 · fix-image-results 验收 6 · 门禁 test
文件：packages/kernel/src/provider/wire/image.ts
测试：packages/kernel/test/provider/wire/image.test.ts
原文：
```
JPEG_STEPS = 10_000
```
改成：
```
JPEG_STEPS = 1_000_000
```

### 突变 M5 · fix-image-results 验收 7 · 门禁 test
文件：packages/kernel/src/provider/wire/openai-chat.ts
测试：packages/kernel/test/provider/wire/image-history.test.ts
原文：
```
images.push(imagePart({ ...block, mediaType: verdict.mediaType }))
```
改成：
```
images.push(imagePart(block))
```

### 突变 M6 · fix-image-results 验收 8 · 门禁 test
文件：packages/kernel/src/provider/wire/anthropic-messages.ts
测试：packages/kernel/test/loop/image-results.test.ts
原文：
```
failedResult: result.isError
```
改成：
```
failedResult: false
```

### 突变 M7 · fix-image-results 验收 9 · 门禁 test
文件：packages/kernel/src/provider/wire/image.ts
测试：packages/kernel/test/provider/wire/image.test.ts
原文：
```
totalChars += chars
```
改成：
```
totalChars = chars
```

### 突变 M8 · fix-image-results 验收 10 · 门禁 test
文件：packages/kernel/src/provider/wire/image.ts
测试：packages/kernel/test/provider/wire/image-history.test.ts
原文：
```
count >= limits.maxCount(model)
```
改成：
```
count > limits.maxCount(model)
```

### 突变 M9 · fix-image-results 验收 11 · 门禁 test
文件：packages/kernel/src/loop/compaction.ts
测试：packages/kernel/test/loop/compaction.test.ts
原文：
```
images += imageTokens
```
改成：
```
images = imageTokens
```

### 突变 M10 · fix-image-results 验收 12 · 门禁 test
文件：packages/kernel/src/provider/wire/openai-chat.ts
测试：packages/kernel/test/loop/image-results.test.ts
原文：
```
lines.filter((line) => line !== '').join('\n')
```
改成：
```
lines.filter((line) => line !== '').join(' ')
```

### 突变 M11 · fix-image-results 验收 13 · 门禁 test
文件：packages/kernel/src/provider/errors.ts
测试：packages/kernel/test/provider/error-detail.test.ts
原文：
```
iVBORw0KGgo|
```
改成：
```

```

### 突变 M12 · fix-image-results 验收 15 · 门禁 test
文件：packages/kernel/src/prompts/index.ts
测试：packages/kernel/test/provider/wire/encoder-version.test.ts
原文：
```
this model cannot read images.
```
改成：
```
this model does not read images.
```

## 基线评测 · 2026-12-24 · 提示层第 14 版

- owner 2026-12-24「fix-image-results 改 ready，D1–D4 按推荐，D2=A」批准花费，「都通过后跑基线评测，然后推送开草稿 PR」放行。key 从钥匙串读进评测这一个进程，命令和记录里没有值。外面套了按已写记录累计花费的看门狗，上限 10 元。
- 基线列 `glm-5.3-flash` 全集 20 题 × 3 次，60 条记录，沙箱全程生效，`clientVersion` 9f47a2fa（生产代码与评审审过的 86ac26ec 相同）。结果在 `docs/evals/results/2026-12-24-tenon-glm-5.3-flash-open.bigmodel.cn-api-paas-v4.jsonl`。
- 通过 56/60。第 13 版是 53/60，第 12 版是 58/60。没过的 4 次：02 题 1 次，被禁用的工具反复调用，是这个模型的已知弱点；03 题 2 次、11 题 1 次，答案都对，但模型要删自己建的临时文件，模拟用户拒绝，第 13 版也有同样情况。这次改的文字只在工具结果带图片时出现，评测题里没有图片，所以没有看到与改动有关的变化。
- `pnpm evals:gate` 本地通过。
- 花费：2026-12-24 · 基线评测 60 次 · 4.64 元 · 累计 4.65 / 10 元

## 修订：空的失败结果和空白消息 · 2026-12-24 · 分支 fix/empty-failed-result

- owner 2026-12-24「合并后接着修空的失败结果让会话卡住的问题」「一起修」。两处都先写「复现」用例（4da5b4b8、2aaae66a），再改。
- 只动 `anthropic-messages.ts`，用已有的 `connectorEmpty` 文字，提示层没有改，不用重跑基线评测。
- 测试改动：`packages/kernel/test/provider/vendor-blocks.test.ts`、`definitions.test.ts` · 写死 Anthropic 编码器版本 5 的用例 · 版本升到 6
- 测试改动：`packages/kernel/test/provider/wire/encoder-version.test.ts` · 三张样例表 · 只追加版本 6 的行，另开 `GOLDEN_SILENT` 表，版本 5 的值没有改
- 真实接口实测：owner 2026-12-24「做实测」。key 从钥匙串读进发请求的进程，输出和记录里没有值。共 16 个请求，结果在 evidence.md 的 E5、E7、E8。代码不用因此再改。
- 花费：2026-12-24 · Anthropic 实测 16 个请求 · 按标价约 0.019 美元，合约 0.14 元（不计入上面智谱评测的 10 元上限）
- `pnpm check` 在 51f02534 上：7596 条通过，1 条失败，是 `apps/desktop/test/evals-runner.test.ts` 的「stops a cancelled run the same way」。它固定在 100 毫秒后取消，机器忙时准备工作还没做完就会失败，单独冷启动也能重现；用例和评测脚本与 dev 相同。同步 dev 后要重跑全量检查。

## 评审 · 2026-12-24 · 审过 16e74782
结论：不通过    评审：新派的子 agent 单独完成，视角是全面，模型是 Opus，没有参与实现。范围是 9e368955..16e74782。更早两位评审看的是 fb229f5a，它们的发现由派评审的会话转述，本次逐条对着代码核对。没有开自动合并。没有发现生产代码错误，不通过只因为下面第一条 major 还没有处置。
突变：22 处，重点在 51f02534 新增的代码。16 处变红，6 处仍然绿，其中 1 处等价（去掉 `isBlank` 的类型判断，其他种类的块没有 `text` 字段，照样不算空白），5 处是测试缺口，列在下面。先跑相关的 400 条，5 处缺口再跑 kernel 全部 2923 条，仍然全过；没有跑桌面端。盯住验收 17、18 的 4 处登记在后面。
发现：
- [major] 撤回文字块决定的写法没有用例盯住，一处普通的改动就会让审计再次出错 · 证据：去掉 `toReversed()`、去掉 `decisions.length > at` 的判断、`splice(at, 1)` 写成 `splice(at)`，三处改坏后 kernel 2923 条全过。对应的输入依次是：两个都带厂商字段的空白块，多留一条「已回传」；不带字段的空白块后面跟一个被丢的思考块，丢弃记录没了；带字段的空白块后面跟一个被丢的思考块，丢弃记录也没了。现在的代码三种结果都对。后两处违反 01 验收 2「`thinkingDecisions` 与守卫规则表逐项一致」和 02 验收 7「被守卫丢弃并记进 thinkingDecisions」，所以按评审规则至少是 major。只影响审计，不影响请求 · 已修 8b3fbf9e
- [major] 最后一条空白用户消息先发、下一次请求又去掉，改动了已发出的历史（更早的评审，02 不变量 8） · 证据：用真实编码器跑 7 段历史的相邻请求。空白用户消息跟在用户消息、工具结果或被去掉的助手消息后面时，前面各条逐字相同；去掉 `out.at(-1)` 那半个条件，「验收 18」的用例变红。剩下的例外见下面第一条建议 · 已修 51f02534
- [major] E8 的依据说得过满，公开来源里有相反的实测（更早的评审） · 证据：16 个请求的原始结果与 E5、E7、E8 的模型、状态码、报错原文和花费逐条一致；相反的那份报告已写进 E8 · 已修 16e74782
- [major] 整条消息不发时，审计里仍记着「已回传」（更早的评审） · 证据：一条消息里有多个文字块、夹着被丢的思考块时，只撤回文字块的决定，前后消息的决定不变；有工具调用的消息不会整条去掉，决定全部保留。写会话记录的代码只整份复制 `thinkingDecisions`，没有代码按下标或数量读它 · 已修 51f02534
- [建议] 规则 9 的版本、验收 18 的集成用例、`connectorEmpty` 的注释（更早的评审） · 证据：规则 9 写明版本 6；用例逐条断言三条用户消息都在；注释写明要升编码器版本，改这句文字时 `encoder-version.test.ts` 变红 · 已修 51f02534
- [建议] 空白用户消息排在最前，或跟在助手消息后面时，这一次照发，下一次去掉 · 证据：两段历史用真实编码器都能复现。后一种本项目没有测，E8 引用的 pydantic-ai 报告在 Sonnet 5.5 上测的正是这个形状，返回 400，这样就没有成功发出过的历史被改；前一种没有找到实测。收下它们的自定义 Anthropic 线路厂商会遇到历史改变。`send` 只拒收空串，挡住空白消息的是界面 · 不修：只算建议，验收 18 写明照发
- [建议] 去掉空白用户消息后，有两种历史的开头或结尾是助手消息 · 证据：空白用户消息排在最前时，下一次请求以助手消息开头，用例把它写成了期望值；「助手回答、空白用户消息、空用户消息」编出来以助手消息结尾，规则 7 说的是不会这样。官方文档写明，不支持续写助手消息的模型会拒收后一种；前一种没有实测。界面不发空白消息，`send` 不收空消息，目前走不到 · 不修：只算建议
- [建议] 同模型的思考内容后面只有空白时照发，没有专门的用例 · 证据：实跑结果是对的。让 `isBlank` 忽略思考块后，只有「replays a signed block whose text is empty」变红，那条测的是单独一个思考块 · 不修：只算建议，规则 7 和 E8 都写了这种情形，值得补一条断言
- [建议] E8 说去掉空白助手回答「不会更坏」，只对测过的四个 Anthropic 模型成立 · 证据：E8 引用的 lm15 报告写明，另外 12 组厂商和模型都照收这种消息。自定义的 Anthropic 线路厂商上，旧会话有这种回答时，升级后前面的历史会变一次 · 不修：只算建议，值得在 E8 补一句
- [建议] 提前 `continue` 没有真正被盯住 · 证据：删掉它后 400 条全过，但「你好、助手回答、空用户消息」会发出一条内容为空的用户消息。现有用例的空消息前面是用户消息，分不出来。`send` 拒收空消息，目前走不到 · 不修：只算建议
- [建议] 历史只有一条空白消息时没有用例 · 证据：`=== 'user'` 改成 `!== 'assistant'` 后 400 条全过，而这种历史会编码失败，不再照发 · 不修：只算建议
- [建议] `vendors.md` 把「旁边有别的内容时照收」整句标成已实测 · 证据：本项目只测了思考内容加空白，以及空白用户消息跟在用户消息或工具结果后面；空白在文字或工具调用前面照收，来自 lm15 报告（Haiku 4.5、Opus 5.5） · 不修：只算建议，注明来源即可
- [建议] 规则 9 也改了，修订记录的两行没有列它 · 证据：spec.md 的「修订记录」 · 不修：只算建议，补三个字即可
跑过什么：相关的 400 条测试、kernel 的 lint 和类型检查、7 个改动文件的格式检查、`pnpm evals:gate`（30 条通过，1 条跳过）；验收 17、18 的 4 条用例换回 9e368955 的源码后全部变红。
没有覆盖：完整检查、桌面端测试、Electron 和 e2e、验收 16、真实接口（只核对了已有的原始结果）。这次没有动「接口」一节，总览不用跟着改。差异里没有发现私有路径、密钥或未修复的安全问题。

### 突变 M13 · fix-image-results 验收 17 · 门禁 test
文件：packages/kernel/src/provider/wire/anthropic-messages.ts
测试：packages/kernel/test/loop/image-results.test.ts
原文：
```
return block.isError
```
改成：
```
return false
```

### 突变 M14 · fix-image-results 验收 18 · 门禁 test
文件：packages/kernel/src/provider/wire/anthropic-messages.ts
测试：packages/kernel/test/provider/wire/anthropic-messages.test.ts
原文：
```
return content.every(
```
改成：
```
return content.some(
```

### 突变 M15 · fix-image-results 验收 18 · 门禁 test
文件：packages/kernel/src/provider/wire/anthropic-messages.ts
测试：packages/kernel/test/provider/wire/anthropic-messages.test.ts
原文：
```
messageIndex < req.messages.length - 1 || out.at(-1)?.role === 'user'
```
改成：
```
messageIndex < req.messages.length - 1
```

### 突变 M16 · fix-image-results 验收 18 · 门禁 test
文件：packages/kernel/src/provider/wire/anthropic-messages.ts
测试：packages/kernel/test/provider/wire/anthropic-messages.test.ts
原文：
```
decisions.splice(at, 1)
```
改成：
```
void at
```

## 验收 16 · 2026-12-24 · 真实接口

- owner 2026-12-24「合并后接着做验收 16」。在 dev 的合并提交 0b517e13 的干净副本里跑，用真实的会话服务、智谱适配器和 `glm-5.3-flash`，连接器是脚本里的替身，图片是 256×256 的纯色 PNG。没有开桌面窗口。key 从钥匙串读进这一个进程，输出和记录里没有值。
- 第 1 轮：模型调用截图工具，连接器返回纯红图，回答「Red.」。
- 第 2 轮：模型再次调用，连接器返回纯蓝图，回答「Blue.」。请求里带着两张图。
- 第 3 轮：问 1 + 1，回答「2」。
- 5 个请求都返回 200，三轮都正常结束。结论：通过。
- 花费：2026-12-24 · 验收 16 共 5 个请求 · 按标价约 0.01 元 · 累计 4.66 / 10 元

## 评审 · 2026-12-24 · 审过 e27a9cec
结论：通过    评审：复审，由写上一条记录的同一个子 agent 完成，模型是 Opus，没有参与实现。范围是 16e74782..e27a9cec，只核对上一条的发现和这段改动。没有开自动合并。
突变：没有出新的突变。上一条里仍然绿的 5 处缺口、「让 `isBlank` 忽略思考块」一处和登记的 M13–M16 在 e27a9cec 上重跑，10 处全部变红。跑的是 kernel 的 provider、提示层和 `image-results.test.ts`，没有突变时 690 条全过。
发现：
- [major] 撤回文字块决定的写法没有用例盯住（上一条） · 证据：三处改坏都让「decides nothing about the fields of a message it leaves out」变红 · 已修 8b3fbf9e
- [建议] 空消息、只有一条空白消息、同模型思考内容加空白没有用例（上一条的三条建议） · 证据：对应的三处改坏各让一条「验收 18」的用例变红 · 已修 8b3fbf9e
- [建议] E8 的范围、`vendors.md` 的来源、修订记录漏列规则 9（上一条的三条建议） · 证据：三处文字都已补上，与原始结果和公开报告对得上，E8 剩一处措辞见下一条 · 已修 8b3fbf9e
- [建议] E8 新补的一句把 lm15 报告的 12 组都说成用 Anthropic 接口的厂商 · 证据：报告写的是另外 12 组厂商和模型，点名用这个接口的只有 DeepSeek 和 Moonshot · 不修：只算建议，措辞写成「报告里的 DeepSeek、Moonshot 照收」更准
- [建议] 空白用户消息排在最前或跟在助手消息后面时，历史会变，或以助手消息开头、结尾（上一条的两条建议） · 证据：见上一条 · 不修：界面发不出空白消息，验收 18 写明照发
核对过：16e74782 之后 `packages/*/src` 和 `apps/*/src` 没有改动，dev 的 0b517e13 与 9e368955 内容相同。验收 16 的记录与原始结果一致：三轮都正常结束，5 个请求都是 200，回答依次是「Red.」「Blue.」「2」，第 2 轮最后一个请求带两张图；按用量和标价算约 0.007 元，记录写约 0.01 元。
没有覆盖：全量检查（由派评审的会话另跑）、桌面端测试、Electron 和 e2e、新的真实接口请求。验收 16 跑的是会话服务加测试端口，存储在内存里，工具权限固定为允许，没有经过桌面端。这次没有动「接口」一节，总览不用跟着改。

单点核对：b077b868 · 只看 evidence.md 的 E8 一句：改成点名 DeepSeek、Moonshot 的 Anthropic 接口照收空白的助手回答，与 lm15 报告相符；e27a9cec 之后另外只有评审记录本身的改动 · 通过

## 评审 · 2026-12-24 · 审过 bea9aaa1
结论：通过    评审：收尾评审，由新派的子 agent 完成，模型是 Opus，没有参与实现和前面的评审。只看收尾的三个提交 f81c04fc、92c97543、c20f36b5 改的规格、plan、入口页和总参考，与 fix-broken-config 同一个分支。没有开自动合并。
突变：没有出新的突变。36a64333 之后 `packages` 没有改动，M1–M16 沿用上面的记录。
发现：
- [建议] 修订记录说智谱图片的用量按「evidence P1、验收 16」没有明显高于估算，验收 16 这一半查不到 · 证据：上面「验收 16」一节只有回答、状态码和花费，没有用量。P1 的大图实测约 2693、估算 2691，64×64 的小图实测 18、估算 9，多出的绝对值很小，所以「公式不调整」仍然成立 · 不修：只算建议，规格正文已冻结，以这一条为准：依据只有 P1
- [建议] 记录里没有写明 owner 回「fix-image-results 改完成」时回答的是哪个问题 · 证据：派评审的会话转述，问题是「要把图片规格改成已完成吗？同意请回『fix-image-results 改 implemented』」；页头只有原话 · 不修：只算建议，原话点名了这份规格，补在这里即可
核对过：
- 开放问题两条都在改状态之前有了去处。`image/jpg` 一条在总参考「以后再说」，四栏齐全，说法与 `packages/kernel/src/tools/executor.ts` 的 `mcpContent` 一致：不在四种类型里的图片整块转成 JSON 文字。plan 的 Open 是空的。
- 先清空开放问题（92c97543），再改状态（c20f36b5）。c20f36b5 只动了规格页头的 Status 和 Approved，之后正文没有再动。
- 页头、plan 和入口页都写 implemented 或已完成。PR yiongq/tenon#177、yiongq/tenon#178 都已合并，#178 最后一次提交的 `ci-ok` 通过。
- 验收 1–15、17、18 都有用例点名，相关测试在 bea9aaa1 上全过；验收 16 是真实接口，记录在上面。
- 02 和 custom-vendors 的回链成对。差异里没有发现私有路径或钥匙内容。
没有覆盖：完整检查、Electron 和 e2e、`pnpm evals:gate`、新的真实接口请求。owner 的原话没有另外的来源可核对。

单点核对：714768ee · 只看 bea9aaa1..714768ee：没有动本规格的正文、页头和 plan，总参考「以后再说」里 `image/jpg` 一条原样保留 · 通过

## 验收 · 2026-12-24

- 没有走查。收尾评审事后指出 heavy 规格改 implemented 前应当现场走查，这份漏了。告诉 owner 后，owner 2026-12-24「fix-image-results 免走查」。
- owner 批准改 implemented 之前已知道它没有在桌面窗口里走过。
- 依据：验收 1–15、17、18 有自动测试，验收 16 用真实的 `glm-5.3-flash` 跑过，见上面「验收 16」一节。
- 只免这一份，不改 heavy 默认现场走查的规则。
