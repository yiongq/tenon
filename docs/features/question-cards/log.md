# question-cards · 记录

## 评审 · 2026-12-15 · 审过 00ce59e9

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

发现：

- [major] 提问卡移除工具标题后，原有详情入口去向不明 · 证据：`docs/features/question-cards/spec.md` §对旧规格的替换与增补、验收 1、12；`docs/features/stream-progress/spec.md` §对 02 §阶段 2 做的组件 的改动仍要求 `ToolRow` 可展开查看输入和输出，新稿只替换了提问槽位 · 明确保留详情入口的位置并补验收，若要撤去则点名替换对应条款。 · 已修 8363f709
- [major] 提交失败后重查也失败，草稿可能丢失 · 证据：`docs/features/question-cards/spec.md` §逐题操作、验收 10；`runtime/session-store.ts` 的 `refreshPending` 只读推演得到同一请求 `Q → null → Q`，而 `AskWidget.tsx` 的草稿存在组件内，卸载即丢失 · 补测投递失败、重查失败、同一请求恢复的连续过程，明确恢复后保留草稿且不自动重投。 · 已修 8363f709

## 评审 · 2026-12-15 · 审过 adf34bcb

结论：不通过。评审者为另一个只读的 Codex 会话，第二轮。

突变：0 个。spec 阶段不跑突变

发现：

- [major] 提问连续失败后缺少用户可触发的恢复路径 · 证据：`docs/features/question-cards/spec.md` §发送失败和恢复、验收 10；`runtime/session-store.ts` 的 `refreshPending` 在明确失败后清空待答，提问不经 `HostConfirm`，`ChatProvider.tsx` 的窗口聚焦也只刷新模型，单会话静置时没有下一次查询，重开又可能丢失草稿 · 明确同一会话内手动重查的入口，并从该入口验证草稿恢复和不自动重投。 · 不修：现有入口无法同时做到手动重查和保留草稿。新增「重试」需另批，已列入 spec「开放问题」。验收 10 仅核对已有查询恢复同一请求时草稿不丢、不自动重投。

只读核对 dev `8cc87577`，以下路径相对 `apps/desktop/src/renderer/src/`。点当前会话时，`lib/session-page.ts` → `rowPress` 只返回列表前的画面或不动作。`runtime/ChatProvider.tsx` → `ChatProvider` 聚焦时不查待答，`runtime/session-list.ts` → `SessionListStore.refresh` 只刷新列表。切换后重开会重建 `ChatProvider`，`components/composer/AskWidget.tsx` → `AskWidget` 的本地草稿不会随会话重建。`runtime/session-store.ts` → `SessionStore.attach` 收到审批广播会调用 `refreshPending`，但提问本身不发这种广播。停止或发送会结束或回答原题，不能用作重查。

## 评审 · 2026-12-15 · 审过 cfb27958

结论：通过。评审者为另一个只读 Codex 会话，第三轮，也是本 spec 的最后一轮。剩一条 major 按最后一轮规则交 owner。

突变：0 个。spec 阶段不跑突变。

- [major] 提问连续失败后仍缺少主动恢复入口 · 证据：`docs/features/question-cards/spec.md` §发送失败和恢复、§验收标准第 10 条、§开放问题。现有广播可触发重查，但单会话静置可能一直无法恢复，切走重开可能丢失草稿 · 交 owner，建议：转 ready 前批准增加仅重查待答、不自动提交的「重试」入口，并补齐失败样式和验收。

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → §发送失败和恢复、验收 10、14。原题处「重试」只重查本会话，保留草稿，不重发答案。
- 开放问题 2 → §逐题操作「跳过」「全部发送」、验收 8、9。末题多选可整份发送，跳过可辨可改。
- 开放问题 3 → §逐题操作「多选」「翻页」「跳过」、验收 5、7、8。逐题保留最新草稿，未答不算跳过。
- 开放问题 4 → §逐题操作「其他」、验收 6、11。单选和多选均在卡内填写，主输入框仍答整份。
- 开放问题 5 → §逐题操作「单选」、验收 4、14。回看选中底色用 `t-alpha-3`。
- 开放问题 6 → §对 presentation-r1 §00 的两条中设计令牌取值的替换、§一处答题、§不做、验收 3。owner 2026-12-16 已批准修订 reply-parts「对旧规格的替换」，放宽到本份负责的区域；修订由协调者在 reply-parts 的修订记录里落实，本份不改 reply-parts。返回浮钮互斥，占位文案由输入框规格负责。

第三轮 [major] 提问连续失败后仍缺少主动恢复入口 · owner 2026-12-16 定加 → 已修，待协调者提交。此处指草稿已补「重试」和验收，尚未实施。

补记：上文第三轮 major 处置中的『已修 87b5d3e5』指提交 129246ec；复核评审 129246ec 对 question-cards 无意见。

更正：上一行引号里的处置原文是「已修，待协调者提交」（批量绑定时被误替换），它指的提交是 129246ec。

## 评审 · 2026-12-16 · 审过 7289ca40

结论：通过（复核第 2 轮，新上下文，只读，Codex；范围 129246ec~1..7289ca40）。
突变：0 个。只改规格文字。

- [建议] plan.md 交接仍写待提交 · 证据：plan.md「当前」「交接」 · 已修：改为已提交并指向本节

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。
