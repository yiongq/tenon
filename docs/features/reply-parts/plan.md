# reply-parts · plan

## 当前 / 需要你

当前：分支 `docs/reply-parts`，当前提交 `0947e3c2`。首评 `a3cda22d` 和复审 `0947e3c2` 均为「改完再批」。第 2 步复审意见已写入工作区，规格仍为 draft，未实施。PR 与 CI 未核实。
需要你：协调者提交后补齐修订提交号，安排第三轮复审。通过后由 owner 点名批准「reply-parts 改 ready」，实施授权另核。评审模板的「已修 <提交号>」须有实际提交，当前七条先记「交 owner」。本轮已按要求修订，无新增决策卡。补记后可按提交复核，漏记则处置仍显示待办。

## 步骤

路径约定：线程相对 `apps/desktop/src/renderer/src/components/thread/`，lib 和 runtime 相对 `apps/desktop/src/renderer/src/`，样式和语言目录相对 `apps/desktop/src/`，test 和 e2e 相对 `apps/desktop/`。测试标题标 reply-parts 验收号。

- [x] 1. 核对设计系统、画面、旧规格及实现，完成初稿，评审见 log.md。仅文档，无 e2e。
- [x] 2. 按拆分决定修订 spec、decisions、plan 和 log，保留 00、presentation-r1 的表现层回链，登记总参考、刷新索引。覆盖 1–15，无 e2e。
  - [x] 2.1 记录 owner 的点名原话，回填 D1–D9 和单项菜单决定，核对验收及回看范围。将反馈与原评审要求登记到「以后再说」，撤下当前阶段的反馈依赖。
  - [x] 2.2 已收到对 `0947e3c2` 的只读复审，逐项修订草稿。追加两轮可解析发现到 log.md，核对处置和 spec-check，无 e2e。
  - [ ] 2.2.1 协调者提交修订，在 log.md 关联真实提交号，再请独立评审对两轮发现和修订影响做第三轮复审。
- [ ] 2.3 owner 点名批准 ready。随后更新页头、阶段表和索引，另核实施授权。
- [ ] 3. 依赖 2.3。在 `runtime/session-store.ts` 分开维护待答、可续跑查询结果与失效轮界，配合 `runtime/thread-model.ts` 识别未匹配的用户事件，核对 `runtime/ChatProvider.tsx` 的重挂载入口。用 `test/session-store.test.ts`、`test/renderer-thread-model.test.ts` 覆盖恢复、重查、翻页、旧结果迟到和另一窗口发言。线程 `StreamdownText.tsx` 区分正文与思考，核对 `block-registry.tsx`。在 `i18n/locales/{zh-CN,en}/common.json` 补齐双语键。单测 7、10–12、14。第 4–7 步均从这一步的同一提交起，各用独立工作树，可并行。各自写 e2e 和跑可独立执行的单测，集成后才跑 e2e。
- [ ] 4. 依赖 3。排版与链接。在 `styles/tokens.css`、线程 `StepGroup.tsx`、`Message.tsx`、`Thread.tsx` 落实正文和小结的缩进、宽度与间距，给第 5 步保留独立代码块宽度。写 `test/renderer-streamdown-text.test.ts`、`e2e/ux-foundation.spec.ts` 和 `e2e/reply-layout.spec.ts`，覆盖 1、2、7、14。链接框只记录版式和焦点差异。
- [ ] 5. 依赖 3。代码块。在 `apps/desktop/package.json`、`pnpm-lock.yaml` 管依赖，核对许可证。写线程 `ReplyCode.tsx`、`lib/reply-highlight.ts`、`lib/reply-highlight.worker.ts`、`test/reply-highlight.test.ts`、`e2e/reply-code.spec.ts`，覆盖 3–6、14。与 4 的宽度配合、插件注册和实窗测量在 8。
- [ ] 6. 依赖 3。文件名。在 `lib/reply-file.ts` 和线程 `ReplyFile.tsx` 实现识别、4px 点击范围、长路径省略与全文提示、单项菜单和复制。写 `test/reply-file.test.ts`、`e2e/reply-file.spec.ts`，覆盖 8、14。行内代码覆盖与链接共存由 8 接入验证。
- [ ] 7. 依赖 3 的两项查询和轮界状态。在线程 `MessageActions.tsx`、`lib/message-text.ts`、`lib/reply-speech.ts` 复用 `lib/end-card.ts` 判定，在拼接前限制消息数、片段和长度，按总时限取消转换。完整结果按轮次复核后才复制或朗读。写 `test/renderer-message-text.test.ts`、`test/reply-speech.test.ts`、`e2e/reply-actions.spec.ts`，覆盖 9–12、14。用两个 store 模拟同会话广播，验证两个动作不串轮。e2e 核对恢复、重开、超限文案与剪贴板，长路径全文与 6 合并后验证。13 留现场。
- [ ] 8. 等 4–7。由一人合并线程 `StreamdownText.tsx`、`Message.tsx`、`styles/theme.css` 和两份 common.json 的公共改动。更新 `e2e/message-craft.spec.ts`、`e2e/text-fit-02-rest.spec.ts`，保留用户时间、单框、复制、外链和卡片保护。改弱旧期望逐条记「测试改动」。集成后跑 1–12、14，非 live e2e 在 CI 验证确切提交。
- [ ] 9. 依赖 8。同步 `docs/architecture/overview.md` 模块和依赖、`docs/ux/tokens.md` 和 `docs/ux/components.md`。按队列跑格式、lint、typecheck、构建、许可证、相关单测和 spec-check，Vitest 限两个 worker。核对 1–12、14 的 CI 结果，独立评审记录进 log.md。
- [ ] 10. 依赖 9。按 spec 确认逐项授权和证据，13、15 现场听音、对照六个画面，真实窗口另获同意。验收 7 的外链差异单列。逐项记入 log.md，不额外启动本机 e2e。
- [ ] 11. 依赖 10。核对 1–15、预算与旧测试改动，清理临时材料，复核本目录、入口页和 spec-check。涉及实现修订时重验对应编号及 e2e。
- [ ] 12. owner 验收 → 改 Status

## 交接

2026-12-15 · 当前提交 `0947e3c2`。首评 `a3cda22d`、复审 `0947e3c2` 都是「改完再批」。本轮已补整轮预算、跨窗口归属、恢复等待和文件名规则，当前为文档修订，未实施。首轮 13 条、复审 7 条发现均可解析，spec-check 为 0 拦 10 警。下一步由协调者提交并补记处置提交号，再安排第三轮复审，尚未批准 ready。PR 和 CI 未核实，实施测试待跑。

## Open

- 外链确认框的实窗差异等第 8 步 CI 和第 10 步现场核对，交 owner 判定，不直接改框。
