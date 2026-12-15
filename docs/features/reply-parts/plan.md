# reply-parts · plan

## 当前 / 需要你

当前：第 9 步独立评审三轮，最后一轮通过，待 owner 裁决验收 11、12 的图片前软换行问题。
需要你：请裁决是否现在修复不可见图片前多出的空格。建议「现在修：只在两侧都有可见行内内容时写软换行空格，补复制和朗读边界测试」。

- 规则原文见 spec「操作栏与朗读」和「验收标准」。操作栏与朗读规定「整条复制和朗读仅在用户操作时调用 `plainReply`，共用下述提取预算和同一份可见纯文本。」验收 11 要求「跨两条助手消息复制含强调、列表、链接、代码和表格的回复，逐字核对纯文本、段间空行、列表换行和表格制表符，不含思考、工具或相邻轮，单块复制独立。」验收 12 要求「模拟声音列表，核对中英文选择和纯文本。」「朗读 4000 码元完整读，4001 不读但仍能完整复制。」
- 问题是图片不显示，图片前的软换行却留下一个空格。正好 4000 个码元的可见回复因此变成 4001 个码元，朗读会报超长。
- 现在修改的代价是一处判断加两条测试，再跑一次单点核对。不改的代价是极少数恰好卡在上限的回复朗读失败，复制多一个空格。

## 步骤

路径约定：线程相对 `apps/desktop/src/renderer/src/components/thread/`，lib 和 runtime 相对 `apps/desktop/src/renderer/src/`，样式和语言目录相对 `apps/desktop/src/`，test 和 e2e 相对 `apps/desktop/`。测试标题标 reply-parts 验收号。

- [x] 1. 核对设计系统、画面、旧规格及实现，完成初稿，评审见 log.md。仅文档，无 e2e。
- [x] 2. 按拆分决定修订 spec、decisions、plan 和 log，保留 00、presentation-r1 的表现层回链，登记总参考、刷新索引。覆盖 1–15，无 e2e。
  - [x] 2.1 记录 owner 的点名原话，回填 D1–D9 和单项菜单决定，核对验收及回看范围。将反馈与原评审要求登记到「以后再说」，撤下当前阶段的反馈依赖。
  - [x] 2.2 已收到对 `0947e3c2` 的只读复审，逐项修订草稿。追加两轮可解析发现到 log.md，核对处置和 spec-check，无 e2e。
  - [x] 2.2.1 第二轮修订已提交，第三轮复审已结束。修订 m3 的点击范围及 m2 的交接，按最后一轮规则将 M7 交 owner。
  - [x] 2.2.2 协调者已提交两项 blocker 的修订（`a049c9ab`），保留原处置并追加第三轮记录（`a7e4489e`）。
  - [x] 2.3 owner 已点名批准 ready，回复第二轮七项并裁决 M7 现在修。已核对批准页头与 log.md 的回复，修订快照、操作栏判断和验收 10，更新修订记录、阶段表和索引。
- [x] 3. 依赖 2.3。已实现两路读取状态、轮界失效与翻页定位、正文入口和双语文案，已补对应单测。在 `runtime/session-store.ts` 分开维护待答、可续跑查询与失效轮界。`SessionStore.refreshResumable` 同步发布 `resumeRead`、`resumable` 和 `listRulesOutWait`，供第 7 步读取。在 `test/session-store.test.ts` 用空 current 和 0、19、20、19 条其他会话的 resume 验证快照，覆盖本会话等待、加载、失败、恢复重查、乱序和旧结果迟到。配合 `runtime/thread-model.ts` 识别未匹配的用户事件，核对 `runtime/ChatProvider.tsx` 的重挂载入口。与 `test/renderer-thread-model.test.ts` 一起覆盖翻页和另一窗口发言。线程 `StreamdownText.tsx` 区分正文与思考，核对 `block-registry.tsx`。在 `i18n/locales/{zh-CN,en}/common.json` 补齐双语键。单测 7、10–12、14。第 4–7 步均从这一步的同一提交起，各用独立工作树，可并行。各自写 e2e 和跑可独立执行的单测，集成后才跑 e2e。
- [x] 4. 已合入排版和链接（`05fcb2bf`），正文与收起小结对齐，保留代码独立宽度、链接三态和确认框核对，覆盖 1、2、7、14。
- [x] 5. 已合入单框代码、按需着色、原文回退和单块复制（`cc9fadec`），覆盖 3–6、14。
- [x] 6. 已合入行内路径识别、独占点击区、长路径提示和复制路径菜单（`48e5573a`），覆盖 8、14。
- [x] 7. 已合入操作栏、整轮提取与本机朗读（`f0af4309`），按两路查询、轮界与结束卡判断显隐，覆盖 9–12、14，13 留现场。
- [x] 8. 已在助手正文接入代码块和链接外文件名，核对公共样式、双语键和整轮纯文本，补集成单测、旧 e2e 期望与 NOTICE，检查结果见 log.md。
- [ ] 9. 依赖 8。独立评审三轮（最后一轮通过），剩 1 条 major 交 owner。同步 `docs/architecture/overview.md` 模块和依赖、`docs/ux/tokens.md` 和 `docs/ux/components.md`。按队列跑格式、lint、typecheck、构建、许可证、相关单测和 spec-check，Vitest 限两个 worker。核对 1–12、14 的 CI 结果，独立评审记录进 log.md。
- [ ] 10. 依赖 9。按 spec 确认逐项授权和证据，13、15 现场听音、对照六个画面，真实窗口另获同意。验收 7 的外链差异单列。逐项记入 log.md，不额外启动本机 e2e。
- [ ] 11. 依赖 10。核对 1–15、预算与旧测试改动，清理临时材料，复核本目录、入口页和 spec-check。涉及实现修订时重验对应编号及 e2e。
- [ ] 12. owner 验收 → 改 Status

## 交接

2026-12-15 · 分支 `feat/reply-parts-state`，HEAD `70e839f1`。第 9 步第三轮独立评审通过，记录已追加到 log.md。评审确认 `b52e1af5` 修复了行内内容拼接问题。不可见图片前的多余空格仍未修，交 owner 裁决，见「需要你」。本 PR 的三轮评审已结束，未开自动合并。

下一步等 owner 裁决后记录回复。若决定现在修，补复制和朗读边界测试并单点核对验收 11、12。PR、CI 未核实。核对两平台安装包的 `licenses/MIT-OpenAI.txt` 与设计系统原件一致。按实际提交跑非 live e2e，重点看 `reply-actions.spec.ts` 的漏消息、整轮转换、双语操作栏间距，`reply-code.spec.ts` 的嵌套围栏和按需加载，`reply-file.spec.ts` 的首行 1–5px，兼看 `reply-layout.spec.ts`、`message-craft.spec.ts`、`text-fit-02-rest.spec.ts`、`ux-foundation.spec.ts`、`chat-polish-thread.spec.ts`。

## Open

- 外链确认框的实窗差异等第 9 步 CI 和第 10 步现场核对，交 owner 判定，不直接改框。
