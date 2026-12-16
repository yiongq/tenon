# dialogs-turn-end · 记录

## 评审 · 2026-12-15 · 审过 923b5ead

结论：不通过

评审：另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

发现：

- [blocker] 缺少不可信内容的定级规则 · 证据：`docs/features/dialogs-turn-end/spec.md`「回合结束卡」、验收 13 涉及模型提供的工具参数和路径，`docs/architecture/overview.md`「信任边界」明确其不可信，`docs/spec-driven-dev.md`「spec 的节」要求 standard 写明后三项，草稿缺失 · 补写「防谁和怎么定级」中的不防范围、资源预算和定级表，沿用已有处理边界。 · 已修 e0b405d4
- [major] 保存中防误关的验收范围超出现状 · 证据：`docs/features/dialogs-turn-end/spec.md`「一直要成立的规矩」、验收 8 要求保存中禁止关闭和切页，但 `apps/desktop/src/renderer/src/components/settings/sections.tsx` 的 `VIEWS` 仅向模型与密钥页传递保存状态，`SandboxPane` 的保存状态由页面自行管理 · 将验收限定为已有的保存保护，避免要求其他页面新增跨组件锁定机制。 · 已修 e0b405d4
- [major] 发送失败的呈现差异与验收未对齐 · 证据：`docs/features/dialogs-turn-end/spec.md`「回合结束卡」「开放问题」、验收 14、15，原型 14.7 和 `docs/ux/design-system/components/UserMessage/README.md` 将错误及重试放在用户气泡内，草稿采用内容列同宽的独立错误行，开放问题只说明放弃操作的差异，验收 14 也未核对新增样式 · 明列保留独立错误行的依据和预期差异，明确其文字、按钮和布局要求并补入验收 14。 · 已修 e0b405d4

## 评审 · 2026-12-15 · 审过 e16ed45c

结论：通过。评审者为另一个只读 Codex 会话，第二轮；第一轮的 blocker 与两条 major 复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → 「局部设计令牌」。owner 2026-12-16 已批准修订 reply-parts「对旧规格的替换」，放宽到本份负责的区域；修订由协调者在 reply-parts 的修订记录里落实，本份不改 reply-parts。
- 开放问题 2 → 「设置窗口」「需先进设计系统（待批）」及验收 16。无匹配时左栏显示双语提示、隐藏孤立分隔线，右栏不动。外观随待批清单第 10 项核对。
- 开放问题 3 → 「设置窗口」及验收 6、8。保留账号菜单顺序、三个设置直达地址和连接器窗格，协调者跨 PR 核对 shell-chrome 入口表。
- 开放问题 4 → 「回合结束卡」「一直要成立的规矩」及验收 10–13。保留内容列同宽、最多一个有效动作与完整结果说明。
- 开放问题 5 → 「回合结束卡」「不做」及验收 11、13、15。保留同一请求最多三次尝试、最终失败卡和主会话百步上限，实窗复核小结与空白。倒计时另立规格。
- 开放问题 6 → 「回合结束卡」「不做」及验收 14、15。保留气泡下方独立错误行和原重试条件，「放弃」及草稿恢复另立规格。
- 开放问题 7 → 「不做」。14.10 沿用原生退出确认，14.12 按实际配置和数据去向确认选择候选，分别交对应规格核对。

## 评审 · 2026-12-16 · 审过 fa786a0e

结论：通过（新上下文，只读，Codex；复核 owner 12-16 决定的落实）。
突变：0 个。只改规格文字。

- [建议] plan.md「交接」仍写本轮修订尚未提交 · 证据：plan.md「交接」 · 已修：交接改为已提交 `fa786a0e` 并指向本节

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。

## 实施 · 2026-12-16 · 第 3–6 步

- 第 3 步（验收 1–4）。改名、会话删除局部启用 440 宽弹框，纯压暗、同底页脚、中间滚动。保留原焦点、提交及删除流程。消息区标题下先回列表再重载，整窗不变。新增 `e2e/dialogs-turn-end.spec.ts` 测量和预览等待，复用 `session-basics-actions`、`session-basics-delete`、`session-basics-page`、`session-basics-errors` 和 `reply-layout` 回归。
- 第 4 步（验收 5–9、16）。设置外框最大 980 × 760，三页共用 44 高标题栏、218 宽导航和右栏滚动区。入口按当前语言原样筛选，左栏无匹配时隐藏分隔线并显示双语说明。搜索状态与右栏隔离，账号菜单顺序、关闭和保存保护不变。覆盖 `e2e/ux-craft.spec.ts`、`e2e/ux-foundation.spec.ts`、`e2e/provider-settings.spec.ts` 和 `e2e/dialogs-turn-end.spec.ts`，保留连接器测试。
- 第 5 步（验收 10–14）。有结束原因的卡与独立发送错误行共用布局，保留原动作资格与聚合，仅在截断文案插值时分组。补 `test/renderer-end-card.test.ts`、`e2e/run-end.spec.ts`、`e2e/retry.spec.ts`，覆盖失效后不递补、结果分类、路径转义、三次断流、诊断范围和中英两档请求值。沿用 `e2e/reply-actions.spec.ts` 的操作栏回归。
- 第 6 步。格式、`pnpm lint`、`pnpm exec tsc -b --force`、`git diff --check` 通过。Playwright 仅收集本次变动的七份桌面测试，59 条，未运行。九份关联单测为 `apps/desktop/test/` 下的 `session-basics-boxes`、`session-basics-error-focus`、`session-basics-error-views`、`session-basics-copy-errors`、`renderer-settings-sections`、`theme-css`、`renderer-end-card`、`end-reason-copy`、`renderer-message-text`（均为 `.test.ts`）。`python3 .sdd/spec-check.py --local-heavy -- pnpm exec vitest run <文件…> --maxWorkers=2` 因共享锁不可写退出 2，提权请求失败，未启动 Vitest。桌面交 CI，验收 15 待统一人工走查。
- 独立只读预审与增量复核覆盖未提交差异。预审指出工具已派发后网络中断、拦截与主动停止的样式缺少直接断言，已补并复核。增量建议等待结束事件再取会话标识，已加等待。未实跑突变，未作提交级通过结论。`python3 .sdd/spec-check.py` 退出 1，review 仍引用 dialogs-turn-end 与 reply-parts 的旧评审，两份记录均不能覆盖未提交实现。未改其他路的记录。无架构和对外接口变更。
- 预算初核以相邻的 reply-parts（15 项、#156 增 5425 行）为参照。本份 16 项，连同协调分支文档和新增文件约增 1400 行，均未超过 1.5 倍，入库前复核。全局样式归外壳路，弹窗底与阴影用现有语义令牌组合，暗色 `t-text-danger` 当前值与设计导出有差异，协调者汇合时核对。
- 测试改动：apps/desktop/e2e/session-basics-errors.spec.ts · 消息区错误标题后的 Tab · 按验收 4 先到列表再到重载，保留外部焦点、离开确认与整窗断言。
- 测试改动：apps/desktop/e2e/ux-foundation.spec.ts · 设置和连接器宽度上限 · 按验收 5 仅设置上限从 768 改为 980，连接器原上限不变。
- 测试改动：apps/desktop/e2e/ux-craft.spec.ts · 设置三页等大与滚动 · 原 744 × 640 改为宽窗 980 × 760，增加两档窄窗和第三页，保留初始焦点与单层滚动。
- 测试改动：apps/desktop/test/theme-css.test.ts · 设置尺寸编译 · 验收 5 改为 980 × 760，上限覆盖所有宽度，实窗另验窄窗断点。
- 测试改动：apps/desktop/test/renderer-settings-sections.test.ts · 设置入口顺序 · 保留原账号顺序、去重与集合断言，另核左栏顺序和三个地址。
- 测试改动：apps/desktop/e2e/run-end.spec.ts · 截断上限与诊断 · 由直接转字符串改为按界面语言分组，核对请求数值与中英两档，诊断保留 HTTP 400 并补断网分支。
- 测试改动：apps/desktop/test/renderer-sandbox.test.ts · 04 验收 30「one 权限与网络 pane」 · 设置条目新增左栏排序字段 railOrder（验收 6 的左栏顺序），期望对象补上该字段，原有 id 与文案断言不变。CI 在 da598665 上发现，协调者补。

## 评审 · 2026-12-16 · 审过 6aff4dd9

结论：不通过    评审：独立 Codex 子会话（GPT-6），standard 实施第一轮，全面核对第 6 步评审包及 `f057525d..6aff4dd9`。草稿阶段未运行桌面测试，尚缺自动验收全绿证据。未开自动合并。
突变：按验收 1–16 各设计 1 个，在隔离副本逐个运行。已完成 14 个，其中 6 个被相关单测检出。另 8 个仅通过相关单测，未跑完整门禁，不能判定存活。第 15、16 个仍在排队。
发现：

- 被审范围无待处置的 blocker 或 major。验收 1–14、16 有相应用例，验收 15 已标人工。四份相关单测在原树与隔离副本分别通过 67/67。核对 10 处 tamper 提示，原有尺寸、键盘次序、导航顺序和输出上限预期调整均对应规格，未改门禁和硬规矩。
- 设置高度和导航顺序改错分别由 `apps/desktop/test/theme-css.test.ts`、`apps/desktop/test/renderer-settings-sections.test.ts` 检出（验收 5、6）。去掉两类重试的队列保护、去掉上限分组、漏报单次可能执行，均由 `apps/desktop/test/renderer-end-card.test.ts` 检出（验收 11–14）。验收 1–4、7–10 的宽度、全选、预览、标题、空格匹配、忙碌、内距、拦截描边还需桌面门禁判断。
- 依赖核对。暗色危险色在 `6aff4dd9` 仍是旧值。已核对 #169 的 `379471fb` 更新了自动与显式暗色，整合提交 `571cf0b8` 同时包含两个提交。颜色以整合版联验。
- 联验风险。整合提交 `571cf0b8` 的 `apps/desktop/e2e/run-end.spec.ts` 三次断流后打开设置、`apps/desktop/e2e/ux-foundation.spec.ts` 暗色输入边框两例仍查找 `provider-select`。该标识在 `6aff4dd9` 的 `ProviderSettings` 存在，在整合版渲染进程已经移除。建议在整合分支改查 `provider-config-apiKey`，保留地址与对比度断言。上述检查只核对源码，未将尚未运行的 E2E 记为失败。

## 实施 · 2026-12-16 · 设置页联验

测试改动：apps/desktop/e2e/run-end.spec.ts · three dropped streams leave one retry · 整合版本已移除厂商选择框，改查新旧设置页都有的当前厂商输入框，保留错误操作、可见性和设置页地址断言。暗色输入框的同类改动见 settings-pages 的「设置页联验修复」。

突变更正（实施首轮，审过 `6aff4dd9`）：原排队会话中断，已还原隔离副本，重跑基线和第 15、16 项。基线、恢复遮罩模糊、把无匹配条件改成恰好一项匹配，三次相关单测各通过 67/67。16 个突变均已逐一跑过相关单测，6 个被检出，另 10 个（验收 1–4、7–10、15、16）未跑带突变的完整门禁，存活数未定。原评审结论不变。

## 评审 · 2026-12-16 · 审过 98bcf021

结论：通过    评审：独立 Codex 子会话（GPT-6），standard 实施第 2 轮，增量：只看 6aff4dd9..98bcf021。核对评审包、首轮发现与计数更正、定位改动及其调用方、#166 同提交 CI 49727741362。未开自动合并。
突变：本轮不新增。沿用首轮更正，16 个中相关单测检出 6 个，另 10 个未跑带突变的完整门禁，存活数未定。本次 CI 的 mutants 按 standard 跳过重放。
发现：

- 首轮缺少桌面执行证据，已补齐。验收 1–14、16 的相关单测及桌面用例均通过，验收 15 仍待人工走查。Linux 五片依次通过 82、78、81、80、78 条，另 6 条限 macOS 跳过，汇总核齐 405 条。改动的 7 份桌面测试共 59/59 通过，其中 19 条点名本规格。macOS desktop 16/16 通过。
- [建议] 结束卡跳转设置的旧定位 · 已修 98bcf021。核对 `apps/desktop/e2e/run-end.spec.ts` 的 three dropped streams 与 `apps/desktop/src/renderer/src/components/settings/ProviderSettings.tsx` 的 ProviderSettings，改查当前厂商的 `provider-config-apiKey`。保留三次断流、手动重试、旧按钮失效、密钥错误后打开设置、字段可见及地址断言，分片 3/5 实跑通过。无新增退化或待处置的 blocker、major。暗色输入框与危险色仍由 #168、#169 联验。
- 合并门禁未通过。GitHub 未分配到 macOS 执行器，sandbox-macos (unit) 取消，未执行且缺报告。spec-check 的两条阻断均为首轮结论与其后改动未复审，ci-ok 失败。提交本轮记录后仍需核对新提交全部必需检查。

## 整合核对 · 2026-12-16 · dialogs-turn-end

- #160、#166、#168、#169、#170 均已合入 dev。阶段表和入口页已列出各份规格。核对 `apps/desktop/src/renderer/src/lib/settings-sections.ts` 的 `SETTINGS_SECTIONS`、`SETTINGS_NAVIGATION` 和 `settingsHash`。账号菜单保持模型、连接器、权限的顺序，语言单列。窗口左栏为模型、权限、连接器。已批准的待批清单第 10 项包含无匹配提示，原测试保留右栏草稿断言。
- #169 已将自动与显式暗色危险文字调至设计系统导出值。整合版 `a850c746` 的隔离 Linux 桌面 6 项通过。临时指定暗色并确认实际主题后，核对改名与删除框、双语还原长清单、错误卡，另跑暗色设置输入框对比度与三次断流后的设置跳转。只改隔离副本的主题前置条件，保留原断言。
- #166 最终增加 1026 行，16 项验收，按原参照 #156 的 5425 行和 15 项核对，均未超过 1.5 倍。整合版构建和 `pnpm check` 通过，7481 项通过、149 项跳过。仍需现场核对验收 15。
