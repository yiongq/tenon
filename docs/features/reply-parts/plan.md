# reply-parts · plan

## 当前 / 需要你

当前：第 2 步文档修订已完成。D1–D9 已按卡号确认，反馈和文件操作已延期。规格仍为 draft，未实施。分支 `docs/reply-parts`，被审提交 `a3cda22d`，PR 与 CI 未核实。
需要你：复审通过后点名批准「reply-parts 改 ready」。实施授权另核。

## 步骤

路径约定：线程相对 `apps/desktop/src/renderer/src/components/thread/`，lib 和 runtime 相对 `apps/desktop/src/renderer/src/`，样式和语言目录相对 `apps/desktop/src/`，test 和 e2e 相对 `apps/desktop/`。测试标题标 reply-parts 验收号。

- [x] 1. 核对设计系统、画面、旧规格及实现，完成初稿，评审见 log.md。仅文档，无 e2e。
- [x] 2. 按拆分决定修订 spec、decisions、plan 和 log，保留 00、presentation-r1 的表现层回链，登记总参考、刷新索引。覆盖 1–15，无 e2e。
  - [x] 2.1 记录 owner 的点名原话，回填 D1–D9 和单项菜单决定，核对验收及回看范围。将反馈与原评审要求登记到「以后再说」，撤下当前阶段的反馈依赖。
- [ ] 2.2 协调者另开只读会话复审本轮修订，按结果追加 log.md。仅文档，无 e2e。
- [ ] 2.3 owner 点名批准 ready。随后更新页头、阶段表和索引，另核实施授权。
- [ ] 3. 依赖 2.3。先在 `runtime/session-store.ts` 区分待答查询的加载、失败、成功，在 `test/session-store.test.ts` 覆盖失败后刷新、成功为空和旧结果迟到。线程 `StreamdownText.tsx` 区分正文与思考，核对 `block-registry.tsx`。在 `i18n/locales/{zh-CN,en}/common.json` 补齐双语键。单测 7、10、14。第 4–7 步均从这一步的同一提交起，各用独立工作树，可并行。各自写 e2e 和跑可独立执行的单测，集成后才跑 e2e。
- [ ] 4. 依赖 3。排版与链接。在 `styles/tokens.css`、线程 `StepGroup.tsx`、`Message.tsx`、`Thread.tsx` 落实正文和小结的缩进、宽度与间距，给第 5 步保留独立代码块宽度。写 `test/renderer-streamdown-text.test.ts`、`e2e/ux-foundation.spec.ts` 和 `e2e/reply-layout.spec.ts`，覆盖 1、2、7、14。链接框只记录版式和焦点差异。
- [ ] 5. 依赖 3。代码块。在 `apps/desktop/package.json`、`pnpm-lock.yaml` 管依赖，核对许可证。写线程 `ReplyCode.tsx`、`lib/reply-highlight.ts`、`lib/reply-highlight.worker.ts`、`test/reply-highlight.test.ts`、`e2e/reply-code.spec.ts`，覆盖 3–6、14。与 4 的宽度配合、插件注册和实窗测量在 8。
- [ ] 6. 依赖 3。文件名。在 `lib/reply-file.ts` 和线程 `ReplyFile.tsx` 实现识别、单项菜单与复制。写 `test/reply-file.test.ts`、`e2e/reply-file.spec.ts`，覆盖 8、14。行内代码覆盖与链接共存由 8 接入验证。
- [ ] 7. 依赖 3 的待答状态。在线程 `MessageActions.tsx`、`lib/message-text.ts`、`lib/reply-speech.ts` 复用 `lib/end-card.ts` 判定，仅接复制、朗读。写 `test/renderer-message-text.test.ts`、`test/reply-speech.test.ts`、`e2e/reply-actions.spec.ts`，覆盖 9–12、14。13 留现场。
- [ ] 8. 等 4–7。由一人合并线程 `StreamdownText.tsx`、`Message.tsx`、`styles/theme.css` 和两份 common.json 的公共改动。更新 `e2e/message-craft.spec.ts`、`e2e/text-fit-02-rest.spec.ts`，保留用户时间、单框、复制、外链和卡片保护。改弱旧期望逐条记「测试改动」。集成后跑 1–12、14，非 live e2e 在 CI 验证确切提交。
- [ ] 9. 依赖 8。同步 `docs/architecture/overview.md` 模块和依赖、`docs/ux/tokens.md` 和 `docs/ux/components.md`。按队列跑格式、lint、typecheck、构建、许可证、相关单测和 spec-check，Vitest 限两个 worker。核对 1–12、14 的 CI 结果，独立评审记录进 log.md。
- [ ] 10. 依赖 9。按 spec 确认逐项授权和证据，13、15 现场听音、对照六个画面，真实窗口另获同意。验收 7 的外链差异单列。逐项记入 log.md，不额外启动本机 e2e。
- [ ] 11. 依赖 10。核对 1–15、预算与旧测试改动，清理临时材料，复核本目录、入口页和 spec-check。涉及实现修订时重验对应编号及 e2e。
- [ ] 12. owner 验收 → 改 Status

## 交接

2026-12-15 · `a3cda22d` 的独立评审结论为「改完再批」。本轮仅保留 reply-parts，九张卡均按 ★ 项确定，反馈整块和文件定位、打开均已登记到总参考「以后再说」。本轮 spec-check 为 0 拦 10 警。修订未提交、未复审，下一步由协调者另开只读会话复审。状态批准与实施授权分开核对。PR 和 CI 未核实，实施测试待跑。

## Open

- 外链确认框的实窗差异等第 8 步 CI 和第 10 步现场核对，交 owner 判定，不直接改框。
