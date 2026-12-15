# reply-parts · plan

## 当前 / 需要你

当前：第 3 步代码和单测已写，待协调者补跑单测、审后提交。下一步第 4–7 步从该提交各开独立工作树并行。
需要你：无。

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
- [ ] 4. 依赖 3。排版与链接。在 `styles/tokens.css`、线程 `StepGroup.tsx`、`Message.tsx`、`Thread.tsx` 落实正文和小结的缩进、宽度与间距，给第 5 步保留独立代码块宽度。写 `test/renderer-streamdown-text.test.ts`、`e2e/ux-foundation.spec.ts` 和 `e2e/reply-layout.spec.ts`，覆盖 1、2、7、14。链接框只记录版式和焦点差异。
- [ ] 5. 依赖 3。代码块。在 `apps/desktop/package.json`、`pnpm-lock.yaml` 管依赖，核对许可证。写线程 `ReplyCode.tsx`、`lib/reply-highlight.ts`、`lib/reply-highlight.worker.ts`、`test/reply-highlight.test.ts`、`e2e/reply-code.spec.ts`，覆盖 3–6、14。与 4 的宽度配合、插件注册和实窗测量在 8。
- [ ] 6. 依赖 3。文件名。在 `lib/reply-file.ts` 和线程 `ReplyFile.tsx` 实现识别、独占至少 24×24px 的点击区和四周 4px 外扩、长路径省略与全文提示、单项菜单和复制。写 `test/reply-file.test.ts`、`e2e/reply-file.spec.ts`，覆盖 8、14。行内代码覆盖与链接共存由 8 接入验证。
- [ ] 7. 依赖 3 的两路查询状态、`listRulesOutWait` 和轮界。线程 `MessageActions.tsx` → `AssistantActionBar` 读取快照，计算末轮的 `pendingRound` 传给 `showsAssistantBar`，复用 `lib/end-card.ts` 判断结束卡。在 `lib/message-text.ts`、`lib/reply-speech.ts` 拼接前限制消息数、片段和长度，按总时限取消转换。完整结果按轮次复核后才复制或朗读。写 `test/renderer-message-text.test.ts`、`test/reply-speech.test.ts` 和 `e2e/reply-actions.spec.ts`，覆盖 9–12、14。单测验证待答时隐藏，并用两个 store 模拟同会话广播，验证两个动作不串轮。第 8 步集成后跑 e2e，核对恢复时 current 为空、list 返回其他会话 0、19、20、19 条时末轮显、显、隐、显，任一路加载或失败时隐藏。另验重开、超限文案、剪贴板及与 6 合并后的长路径全文。13 留现场。
- [ ] 8. 等 4–7。由一人合并线程 `StreamdownText.tsx`、`Message.tsx`、`styles/theme.css` 和两份 common.json 的公共改动。更新 `e2e/message-craft.spec.ts`、`e2e/text-fit-02-rest.spec.ts`，保留用户时间、单框、复制、外链和卡片保护。改弱旧期望逐条记「测试改动」。集成后跑 1–12、14，非 live e2e 在 CI 验证确切提交。
- [ ] 9. 依赖 8。同步 `docs/architecture/overview.md` 模块和依赖、`docs/ux/tokens.md` 和 `docs/ux/components.md`。按队列跑格式、lint、typecheck、构建、许可证、相关单测和 spec-check，Vitest 限两个 worker。核对 1–12、14 的 CI 结果，独立评审记录进 log.md。
- [ ] 10. 依赖 9。按 spec 确认逐项授权和证据，13、15 现场听音、对照六个画面，真实窗口另获同意。验收 7 的外链差异单列。逐项记入 log.md，不额外启动本机 e2e。
- [ ] 11. 依赖 10。核对 1–15、预算与旧测试改动，清理临时材料，复核本目录、入口页和 spec-check。涉及实现修订时重验对应编号及 e2e。
- [ ] 12. owner 验收 → 改 Status

## 交接

2026-12-15 · 分支 `feat/reply-parts-state` 基于 `b29b70a2`（本地 `origin/dev`，合入规格 PR #155），本步未提交，远端 PR、CI 未核实。格式、lint、typecheck 已过。沙箱无法打开共享队列锁，单测未启动，协调者补跑并评审后提交。普通 spec-check 拦 1 条，缺绑定实施提交号的独立评审记录，按第 9 步补齐。第 4–7 步从同一提交并行，第 8 步集成后跑 e2e。

第 4–7 步共用 `runtime/session-store.ts` 的 `SessionSnapshot`。第 7 步按 `model.turns` 下标看 `uncertainFrom`，页首缺用户的轮还要单独核对起点，`persistedUser` 标出已确认的用户气泡。线程 `StreamdownText.tsx` 的 `Markdown` 只有正文传 `reply`，思考沿用默认。新增键为 `code.view`、`code.notAvailable`、`file.copyPath`，以及 `message` 下的 `readAloud`、`stopReading`、`copyFailed`、`copyTooLong`、`extractTimeout`、`noLocalVoice`、`speechTooLong`、`speechFailed`。

## Open

- 外链确认框的实窗差异等第 8 步 CI 和第 10 步现场核对，交 owner 判定，不直接改框。
