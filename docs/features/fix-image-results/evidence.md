# 连接器返回图片后会话不能继续 · evidence

## 事实

### E1 · 智谱的工具消息只能放字符串，图片只能放在用户消息
结论：对话补全接口里，工具消息的 `content` 是字符串。用户消息的 `image_url.url` 接受图片地址或 Base64。文档没有「禁止在工具消息里放图片」的明文，结论取自接口定义。
一手来源：https://docs.bigmodel.cn/api-reference/模型-api/对话补全
核查：核实，2026-12-24。
什么时候重核：智谱更新对话补全接口时。

### E2 · 智谱哪些模型能看图，上限是多少
结论：GLM-5.3-Flash 系列支持图片。GLM-5.3 只支持文本。支持 jpg、png、jpeg，每张 5M 以下，像素不超过 6000*6000，GLM-5.3-Flash 系列限 50 张。没有查到图片的用量算法和整个请求的大小上限。用量的实测见 P1。
一手来源：https://docs.bigmodel.cn/cn/guide/models/vlm/glm-5.3-flash.md 、https://docs.bigmodel.cn/cn/guide/models/text/glm-5.3.md 、E1 的接口页
核查：核实，2026-12-24。FlashX 没有单独的输入模态说明，但仓库 2026-09-26 的探测里，Flash 和 FlashX 都认出了 base64 图片的颜色，GLM-5.3 对同样的请求返回 400（记录在 `packages/kernel/src/provider/definitions/zhipu.ts` 的文件注释）。
什么时候重核：增加智谱模型行，或智谱更新视觉模型页时。

### E3 · Anthropic 的图片上限
结论：支持 JPEG、PNG、GIF、WebP。单张 base64 后不超过 10 MB，边长不超过 8000 像素。一次请求超过 20 张时，对每张的边长要求更严，超出会被拒，文档建议宽和高都不超过 3000 像素。20 万窗口的模型一次最多 100 张，其余 600 张。工具结果里的图片计入张数。整个请求不超过 128 MB。
一手来源：https://platform.claude.com/docs/en/build-with-claude/vision 、https://platform.claude.com/docs/en/api/overview
核查：文档核实，2026-12-24。超限会让会话卡住是推出的，没有实测。
什么时候重核：Anthropic 更新 Vision 页，或增加 Anthropic 模型行时。

### E4 · Anthropic 的图片用量
结论：每张按 28×28 像素一块计，超过上限先缩小。高分辨率档单张最多 4784，标准档最多 1568。
一手来源：同 E3。
核查：核实，2026-12-24。
什么时候重核：同 E3。

### E5 · Anthropic 不收失败工具结果里的图片
结论：`tool_result` 的 `is_error` 为真而内容含图片时，接口返回 400，报错原文是「all content must be type `text` if `is_error` is true」。官方文档没有写这条限制。
一手来源：公开的用户报告，https://github.com/openclaw/openclaw/issues/211056 、https://github.com/cortexkit/anthropic-auth/issues/1013 、https://github.com/earendil-works/pi/issues/10792 。另搜到四个项目的同一条报错。
核查：多个独立报告一致，2026-12-24。没有在 Tenon 上调用真实接口验证。
什么时候重核：Anthropic 更新工具结果的文档时。

### E7 · Anthropic 不收失败而没有内容的工具结果
结论：`tool_result` 的 `is_error` 为真而没有内容时，接口返回 400，报错原文是「content cannot be empty if `is_error` is true」。官方文档没有写这条限制。
一手来源：公开的用户报告，https://github.com/get-bb/bb/issues/7271 、https://github.com/devkade/pivot/issues/638 、https://github.com/aakshintala/fiber/issues/3841 、https://github.com/magimetal/magi-code/issues/136 。
核查：多个独立报告一致，2026-12-24。没有在 Tenon 上调用真实接口验证。
什么时候重核：Anthropic 更新工具结果的文档时。

### E8 · Anthropic 收不收只有空白字符的消息，按角色和模型不同
结论：报错原文是「text content blocks must contain non-whitespace text」，返回 400。
- 用户消息只有空白：Haiku 4.5、Opus 5.5、Sonnet 5.5 都拒收。
- 助手消息只有空白：Haiku 4.5、Opus 5.5 拒收 `"\n\n"`；Sonnet 5.5 收 `" "`。
- 空白旁边有别的文字或工具调用：Haiku 4.5、Opus 5.5 照收。
一手来源：两个公开项目的实测，https://github.com/lm15-dev/lm15-contract/issues/4 （Haiku 4.5、Opus 5.5）、https://github.com/pydantic/pydantic-ai/issues/11124 （Sonnet 5.5）。
核查：2026-12-24 读过两处原文，助手消息一项两家结论不同，模型和空白内容也不同。Tenon 会这样发已用复现测试确认，没有调用真实接口验证。思考内容加空白文字的消息收不收，没有查到，照旧发送。
什么时候重核：Anthropic 更新消息格式的文档时。

### E6 · OpenAI 官方接口的工具消息也只收文字
结论：Chat Completions 的工具消息只支持 `text`。用户消息接受 Base64 data URL。Tenon 目前没有直接接 OpenAI 的模型行，只作旁证。
一手来源：https://developers.openai.com/api/reference/resources/chat 、https://developers.openai.com/api/docs/guides/images-vision
核查：核实，2026-12-24。
什么时候重核：增加 OpenAI 模型行时。

## 探针

### P1 · 工具消息之后紧跟带图的用户消息，智谱收不收
做什么：用 `glm-5.3-flash` 发两次请求，都带工具表，形状与真实会话相同。第一次：一次工具调用、一条字符串工具消息、一条含说明和 base64 PNG 的用户消息、一条文字用户消息。第二次：接着第一次的历史，加上回传的思考、又一次工具调用和又一张图。
结果是 X 就改什么：两次都返回 200 且说得出颜色，按规则 5、6 做。有一次返回 400，改为 D1 的 B，并重写这两条规则。
实际结果：2026-12-24 跑通，花费约 0.005 元。`glm-5.3-flash` 两次都返回 200，先后答出 Red 和 Blue，第二次请求带着回传的思考。规则 5、6 不改。
- 用量：同一句话不带图 149，带 64×64 的图 167，带 1920×1080 的图 2842。后者的图约 2693，与 ⌈1920/28⌉×⌈1080/28⌉ = 2691 相差 2，小图按公式是 9，实际 18。估算公式不改。
- 另外两次只测用量的请求里，64×64 的深绿色小图被答成红色，1920×1080 的同色图答对。颜色判断不是这个探针的判据，验收 16 用纯红、纯蓝。
