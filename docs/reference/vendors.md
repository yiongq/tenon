# 厂商现状

我们依赖的外部厂商能力，一张现行的表（docs/spec-driven-dev.md「厂商现状」）。每行写能力、实测结果、核实日期、一手来源、依赖它的 spec、什么时候重核。厂商文档变了或实测出新结果，就改这一行和核实日期，并在文末「## 修订」记一行。「X 不支持 Y」这类说没有的话，也要实际查过才写；查不实的标「未核实」。

现在收 Anthropic 和智谱的图片部分（ADR-004 A12：随 claude-5-5-models 第 1 步先核实 Anthropic，其余厂商随以后的核实补上）。

## Anthropic

一手来源都在 `https://platform.claude.com/docs/en/` 下，表里只写路径。Tenon 把 `anthropic-version` 钉在 `2023-06-01`，有两处：packages/kernel/src/provider/wire/anthropic-messages.ts 的 `ALLOWED_HEADERS`，以及 packages/kernel/src/tools/search/backends.ts 里网络搜索请求的固定头；SDK 是 `@anthropic-ai/sdk` 0.128.0。下表凡与 API 版本有关的，都按这个版本读。「依赖它的 spec」一列带上 claude-5-5-models §事实与出处 的编号（F 几），方便查回原文。

| 能力 | 实测结果 | 核实日期 | 一手来源 | 依赖它的 spec | 重核 |
|---|---|---|---|---|---|
| Sonnet 5.5：id `claude-sonnet-5-5`，上下文 1M、同步 Messages API 输出上限 128K，输入 $2、输出 $10、5 分钟缓存写 $2.50、缓存读 $0.10（每百万 token） | 2026-11-28 live：`claude-sonnet-5-5` 官方组 3 例与新加三例的请求全部 200；价格没对账单 | 2026-11-28 | `models/sonnet-5-5/overview`；`about-claude/pricing`；`release-notes/overview`（2026-10-07 缓存读降价） | claude-5-5-models F12 | 价格页或发布记录改价时 |
| Haiku 5.5：id `claude-haiku-5-5`，固定 id、无日期后缀、无别名；上下文 1M、同步 Messages API 输出上限 128K | 2026-11-28 live：`claude-haiku-5-5` 官方组 3 例与新加三例的请求全部 200 | 2026-11-28 | `models/haiku-5-5/migration-guide`；`models/haiku-5-5/overview` | claude-5-5-models F1、F2 | 厂商发新一代时 |
| Haiku 5.5 按单次请求的提示长度分两档计价：不超过 100 000 token 时输入 0.10、输出 0.50、缓存读 0.01、5 分钟缓存写 0.125；超过时 0.50、2.50、0.05、0.625。提示长度含缓存读写 | 未实测 | 2026-10-23 | `about-claude/pricing`（分档规则只在这一页）；`models/haiku-5-5/overview`（价格表） | claude-5-5-models F11 | 价格页改价时 |
| 两行都有 low 到 max 五档 effort；Haiku 5.5 默认 medium；Sonnet 5.5 在 Claude API 上默认 high | Sonnet 5.5 发 `output_config.effort: low` 返回 200（2026-11-28 live）；两行的默认档没测 | 2026-11-28 | `build-with-claude/effort` | claude-5-5-models F3 | 厂商发新一代、或 effort 页改档位时 |
| Haiku 5.5 默认开思考；`disabled` 只在 high 及以下可发，发了就不能逐条改 effort；预算式 `budget_tokens` 是 400 | 摘要请求发 `thinking: { type: 'disabled' }` 加 effort high、不带 tools、历史里有一对 tool_use / tool_result，返回 200（2026-11-28 live）；预算式没测 | 2026-11-28 | `build-with-claude/effort`；`models/haiku-5-5/migration-guide` | claude-5-5-models F4 | 同上 |
| Sonnet 5.5 关思考要发 `between_tools`（发 `disabled` 是 400），只在 high 及以下、不能带别的键；不带 tools 时只回正文；用它时不能逐条改 effort；预算式 `budget_tokens` 是 400 | 摘要请求发 `thinking: { type: 'between_tools' }` 加 effort high、不带 tools、历史里有一对 tool_use / tool_result，返回 200（2026-11-28 live）；发 `disabled` 是 400、预算式都没测 | 2026-11-28 | `models/sonnet-5-5/whats-new-sonnet-5-5` | claude-5-5-models F13 | 同上 |
| display 两行默认都是 omitted；两行都收 `display: "summarized"` | 两行发 `display: 'summarized'` 都返回 200，回来的思考块文本非空（2026-11-28 live）；默认 omitted 没测 | 2026-11-28 | `models/haiku-5-5/migration-guide`；`models/sonnet-5-5/migration-guide` | claude-5-5-models F5、F12、F18 | 同上 |
| 采样参数（API 版本 2026-10-21 之前）：页面列出的模型（含 Opus 5.5、Opus 5、Sonnet 5.5、Sonnet 5、Fable 5.1、Haiku 5.5 这六行）的非默认值都是 400，开不开思考都一样；`top_p` 默认 0.99；`temperature` 与 `top_p` 同发是 400。更早的模型只在开思考时受限；Haiku 4.5 属不属这一类，页面没点名，未核实 | 未实测 | 2026-10-23 | `build-with-claude/thinking` §Sampling parameters | claude-5-5-models F14 | 改 `anthropic-version` 或升 SDK 之前 |
| API 版本 `2026-10-21` 的 Messages API 不兼容改动：任何模型带 `temperature`、`top_p` 或 `top_k`（取任何值）都是 400；assistant 消息里直接放 `document` 块是 400；user 消息里 text 块带非空 `citations` 是 400。TypeScript 要 `@anthropic-ai/sdk` 1.0.0 起才用这个版本。Haiku 5.5 迁移页改为只写「省略这三个采样参数」。Tenon 现在不发这个版本 | 未实测 | 2026-10-23 | `api/migration-2026-10-21`；`api/versioning`；`build-with-claude/thinking` §Sampling parameters | claude-5-5-models F6、F14 | 改 `anthropic-version` 或升 SDK 之前 |
| 两行都拒 assistant 预填（Haiku 5.5 关思考也拒） | 未实测 | 2026-10-23 | `models/haiku-5-5/migration-guide`；`models/sonnet-5-5/migration-guide` | claude-5-5-models F7 | 厂商发新一代时 |
| 强制 `tool_choice`：Haiku 5.5 收（响应从工具调用开始、没有思考块）；Sonnet 5.5 不收 | 未实测 | 2026-10-23 | `models/haiku-5-5/migration-guide`；`models/sonnet-5-5/whats-new-sonnet-5-5` | claude-5-5-models F10 | 同上 |
| 拒答按 `stop_details.category` 分类：Haiku 5.5 四类（cyber、frontier_llm、bio、general_harms），没有服务端 fallback；Sonnet 5.5 五类（多 reasoning_extraction），有 beta 版服务端 fallback（Claude API 与 Google Cloud 上的 Anthropic 托管版） | 未实测；Tenon 不解码分类、不发 `fallbacks` | 2026-10-23 | `models/haiku-5-5/migration-guide`；`build-with-claude/prompt-engineering/prompting-claude-haiku-5-5`；`models/sonnet-5-5/whats-new-sonnet-5-5` | claude-5-5-models F8、F17 | 要解码拒答分类或接 fallback 时 |
| 思考块绑账号（别的账号发来的块被丢弃、请求照常成功）；前缀校验：块之前的内容变了块就失效（2026-08-31 起建的账号默认强制） | 未实测 | 2026-10-23 | `build-with-claude/preserved-thinking` | claude-5-5-models F9；02-agent-loop | 改思考块的回放规则时 |
| 工具调用的输入流式返回，不分型号（`input_json_delta` 片段；标准流式按完整键值吐，可能有停顿）；细粒度工具流式在 Claude API 上所有模型都支持，要在工具上设 `eager_input_streaming: true` | 未实测 | 2026-10-23 | `build-with-claude/streaming` §Input JSON delta；`agents-and-tools/tool-use/fine-grained-tool-streaming` | claude-5-5-models F21 | 要开细粒度工具流式时 |
| 两行都收图片输入（vision） | 未实测 | 2026-10-23 | `models/overview`；`models/haiku-5-5/overview`；`models/sonnet-5-5/whats-new-sonnet-5-5` | claude-5-5-models F18 | 厂商发新一代时 |
| 图片上限：JPEG、PNG、GIF、WebP；单张 base64 后 10 MB，宽高各 8000 像素；一次请求超过 20 张时对每张的宽高要求更严，页面没有写死门槛，建议不超过 3000 像素；20 万窗口的模型一次 100 张，其余 600 张；整个请求 128 MB | 未实测 | 2026-12-24 | `build-with-claude/vision`；`api/overview` | fix-image-results E3 | Vision 页更新，或增加模型行时 |
| 图片用量：每 28×28 像素算 1，高分辨率档单张最多 4784，标准档最多 1568 | 未实测 | 2026-12-24 | `build-with-claude/vision` | fix-image-results E4 | 同上 |
| `is_error` 为真的工具结果里不能有图片，否则整个请求返回 400 | 已实测（2026-12-24，Sonnet 5.5，直接发请求，不经 Tenon）；官方文档没有写 | 2026-12-24 | 见 fix-image-results 的 evidence.md E5 | fix-image-results E5 | 工具结果的文档更新时 |
| `is_error` 为真的工具结果不能没有内容，否则整个请求返回 400 | 已实测（2026-12-24，Sonnet 5.5，直接发请求，不经 Tenon）；官方文档没有写 | 2026-12-24 | 见 fix-image-results 的 evidence.md E7 | fix-image-results E7 | 同上 |
| 一轮用户或助手的话只有空白字符时返回 400；旁边有别的内容时照收，相邻的同角色消息算同一轮 | 已实测（2026-12-24，直接发请求，不经 Tenon）：助手回答测了 Haiku 4.5、Haiku 5.5、Sonnet 5.5、Opus 5.5，用户消息和思考内容加空白只测了 Sonnet 5.5；空白旁边是文字或工具调用时照收，来自公开项目的实测 | 2026-12-24 | 见 fix-image-results 的 evidence.md E8 | fix-image-results E8 | 消息格式的文档更新时 |
| Sonnet 5.5 在工具调用之间写的较长说明以 progress-update 思考块返回，默认 display 下文本为空 | 未实测 | 2026-10-23 | `models/sonnet-5-5/migration-guide` | claude-5-5-models F19 | 改工具行的思考展示时 |
| 两行的最小可缓存提示长度是 512 token（Sonnet 5 是 1 024） | 提示约 2 150 token 时，两行第一个请求写缓存 2 146、第二个请求读到 2 146（2026-11-28 live）；512 这个下限本身没测 | 2026-11-28 | `models/sonnet-5-5/whats-new-sonnet-5-5`；`models/haiku-5-5/overview` | claude-5-5-models F20 | 改缓存策略时 |
| Haiku 4.5（`claude-haiku-4-5-20251001`）：弃用页状态 Active、Deprecated 一栏 N/A、退役「不早于 2026-10-15」（下限已过，仍无弃用公告）；退役前至少提前 60 天通知 | — | 2026-10-23 | `about-claude/model-deprecations` | claude-5-5-models F15、§Haiku 4.5；02-agent-loop | 每次动内置表时，或弃用页出现它的条目时 |
| Sonnet 5、Haiku 4.5、Opus 5 都在 Legacy 名单里：不再更新、以后可能弃用，不等于弃用 | — | 2026-10-23 | `models/overview`；`about-claude/model-deprecations` | claude-5-5-models F16 | 同上 |

## 智谱

一手来源都在 `https://docs.bigmodel.cn/` 下。只收 fix-image-results 用到的图片事实，其余随以后的核实补。

| 能力 | 实测结果 | 核实日期 | 一手来源 | 依赖它的 spec | 重核 |
|---|---|---|---|---|---|
| 工具消息的 `content` 是字符串，图片放在用户消息的 `image_url` 里。取自接口定义，文档没有明文禁止工具消息带图 | 2026-12-24 live：`glm-5.3-flash` 收「字符串工具消息、带图用户消息、文字用户消息」，两轮都返回 200 并答对颜色 | 2026-12-24 | `api-reference/模型-api/对话补全` | fix-image-results E1、P1 | 对话补全接口更新时 |
| GLM-5.3-Flash、FlashX 收图片；GLM-5.3 只收文字。GLM-4.6 只收文字，依据是 2026-09-26 读的模型页，记在 `packages/kernel/src/provider/definitions/zhipu.ts` 的文件注释 | 2026-09-26 live：Flash、FlashX 认出 base64 图片的颜色，GLM-5.3 对同样的请求返回 400；GLM-4.6 没测 | 2026-12-24 | `cn/guide/models/vlm/glm-5.3-flash.md`；`cn/guide/models/text/glm-5.3.md` | fix-image-results E2 | 增加模型行时 |
| 图片上限：jpg、png、jpeg；每张 5M 以下；像素不超过 6000*6000；GLM-5.3-Flash 系列 50 张。整个请求的大小上限没有公布 | 上限本身没测 | 2026-12-24 | 对话补全页 | fix-image-results E2 | 视觉模型页更新时 |
| 图片用量没有公布算法 | 2026-12-24 live：1920×1080 约 2693，64×64 约 18 | 2026-12-24 | 无 | fix-image-results P1 | 公布算法时 |

## 修订

- 2026-10-23 · 新建，先收 Anthropic：claude-5-5-models 的 F1–F21 逐条对一手页面重核，19 条不变（其中 5 条只改了措辞），F6、F14 因 API 版本 2026-10-21 变了 · claude-5-5-models plan 第 1 步，ADR-004 A12，b1b1577
- 2026-11-28 · Sonnet 5.5、Haiku 5.5 七行的实测结果与核实日期 · claude-5-5-models plan 第 12 步官方 key live 冒烟 · PR #97
- 2026-12-24 · 加 Anthropic 图片三行，新建「智谱」一节，只收图片 · fix-image-results
