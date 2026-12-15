# reply-parts · plan

## 当前 / 需要你

当前：下一步第 10 步现场走查，核对本机朗读与六个画面。启动真实窗口前需 owner 同意。
需要你：请确认是否同意第 10 步打开真实窗口走查并现场听音。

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
- [x] 9. 独立评审三轮，最后一轮通过，owner 裁决「现在修」的软换行问题已修复并经协调者单点核对，架构总览、设计令牌和组件文档已同步，E2E 待 CI。
- [ ] 10. 依赖 9。按 spec 确认逐项授权和证据，13、15 现场听音、对照六个画面，真实窗口另获同意。验收 7 的外链差异单列。逐项记入 log.md，不额外启动本机 e2e。
- [ ] 11. 依赖 10。核对 1–15、预算与旧测试改动，清理临时材料，复核本目录、入口页和 spec-check。涉及实现修订时重验对应编号及 e2e。
- [ ] 12. owner 验收 → 改 Status

## 交接

2026-12-15 · 分支 `feat/reply-parts-state`，HEAD `b85d684b`。第三轮评审审过 `70e839f1`。协调者在旧实现上复现复制、朗读两条边界测试失败，在 `b85d684b` 上确认通过，`reply-speech` 与 `renderer-message-text` 共 63 条通过。处置更新已追加到 log.md。第 9 步文档已同步，未提交。spec-check 仍拦最后一轮评审之后的实现、测试和本次同步的三份文档。协调者的单点核对不计入独立评审。

第 10 步先确认真实窗口授权，再按验收 13、15 现场听音、对照六个画面，验收 7 的中英文外链框差异单列。PR、CI 未核实。核对两平台安装包的 `licenses/MIT-OpenAI.txt` 与设计系统原件一致。按实际提交跑非 live e2e，重点看 `reply-actions.spec.ts` 的漏消息、整轮转换、双语操作栏间距，`reply-code.spec.ts` 的嵌套围栏和按需加载，`reply-file.spec.ts` 的首行 1–5px，兼看 `reply-layout.spec.ts`、`message-craft.spec.ts`、`text-fit-02-rest.spec.ts`、`ux-foundation.spec.ts`、`chat-polish-thread.spec.ts`。

## Open

- 外链确认框的实窗差异等 CI 和第 10 步现场核对，交 owner 判定，不直接改框。
