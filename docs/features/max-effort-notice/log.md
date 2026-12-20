# max-effort-notice · 记录

## 评审 · 2026-12-15 · 审过 fe62bf95

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

- [major] 待发确认与菜单预判交错的验收缺失 · 证据：`max-effort-notice/spec.md` §模型选择与数据去向、验收 8，依赖提交 `42fc53c5` 的 `ModelMenu.tsx` 中 `commit` 异步读取会话事实后直接设置确认页，待发确认先到、预判后返回时，旧改档可覆盖待发确认，现有验收只明确枚举了主进程补问的交错 · 补测菜单预判晚于待发确认打开及关闭两种顺序，核对实际提交意图与主机。 · 处置：已修 4b8d47e1
- [major] 换主机重问缺少可执行的测试条件 · 证据：`max-effort-notice/spec.md` §验收标准 7、`custom-vendors/spec.md` §目标与非目标、`provider-routes.ts` 的 `describeInstance`，现有支持分档的内置厂商只认官方主机，自定义实例没有分档，现有假厂商重定向也不改变确认主机 · 明确通过可控的主进程返回模拟两次不同主机，并分别验证界面重问与真实主机复核。 · 处置：已修 4b8d47e1
- [建议] 补齐 heavy 实施评审安排 · 证据：`max-effort-notice/plan.md` §步骤 6–7、`docs/spec-driven-dev.md` §本项目补充第 5 条，计划已写 e2e 手工突变，但未明确 StrykerJS 报告及多视角独立汇总 · 补列实施阶段的评审与报告要求。 · 处置：已修 4b8d47e1

本轮只修订规格和计划。迟到预判覆盖待发确认的代码问题需在 #157 修复，见 spec「开放问题」。

## 评审 · 2026-12-15 · 审过 11665577

结论：通过。评审者为另一个只读 Codex 会话，第二轮；第一轮两条 major 复核已修。

突变：0 个。spec 阶段不跑突变。

- [建议] #157 的修复依赖还应明确包含迟到的主进程补问 · 证据：`max-effort-notice/spec.md` §模型选择与数据去向、§开放问题，`42fc53c5` 的 `ModelMenu.tsx` 中 `choose`。内存复现确认，迟到的 `needs-confirm` 同样会覆盖待发确认，取消后还会重新弹出旧改档确认 · 将菜单预判和主进程补问两条路径都列为 #157 合入前的修复核对项。 · 交协调者：在 #157 下一轮修复中一并核对菜单预判与主进程补问两条路径（PR #157）

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

owner 先前已按推荐选了卡 M3 的 A，本次原话再次覆盖这条开放问题，无需单列确认。

按本次修订前的开放问题顺序记录。

- 开放问题 1 → 「思考档位」「提醒内容」及验收 1–4。无中档或默认最高时，右侧由「用中」换为「保持当前档」。
- 开放问题 2 → 「模型选择与数据去向」及验收 6–8。先用量后去向、原确认优先。
- 开放问题 3 → 「接口」「模型选择与数据去向」及验收 8。迟到的菜单预判覆盖待发确认由 #157 第 2 轮修复处理，本份联验预判和主进程补问。
- 开放问题 4 → 「接口」及验收 6–8。已确认主机只在 #157 的会话内存里记住，用过、换走、清空或退出就失效，不写盘、不加接口。#157 合入后核对实际返回与验收 6–8，语义不符就停。
- 开放问题 5 → 「需先进设计系统（待批）」及验收 4。340px 紧凑提醒列为第 20 项，通用 440px 弹窗不变。

## 更正 · 2026-12-16

上一节「无需单列确认」作废。M3 涉及历史外发，选错难退。两次批量回复均未单列 M3。A 方案仅作草稿，ready 前仍待 owner 另写一行确认「M3=A」。

## 评审 · 2026-12-16 · 审过 18a51178

结论：不通过。评审者为新上下文的只读 Codex 会话，复核 owner 2026-12-16 决定的落实。

突变：0 个。只改规格文字。

- [blocker] M3 涉及历史外发，选错难退。两次批量回复均未单列 M3，仍将其记为「无需单列确认」，违反《规格驱动开发》「模块：决策卡」逐卡另写一行的要求。 · 处置：已修 eb2ea6ee
- [blocker] decisions.md「owner 原话」只有 2026-12-15 的回复，缺少 2026-12-16 的逐字原话及对话出处。 · 处置：已修 eb2ea6ee
- [major] 原开放问题 1 要求 owner 定稿前核对两套按钮，plan.md「交接」改由协调者核对，「需要你」也漏掉这项待办。 · 处置：已修 eb2ea6ee

## 评审 · 2026-12-16 · 审过 4b88509c

结论：通过（复核第 2 轮，新上下文，只读，Codex；范围 18a51178~1..4b88509c）。
突变：0 个。只改规格文字。

- [建议] plan.md「当前」「交接」仍写待协调者提交 · 证据：plan.md · 已修：改为已提交并指向本节

## owner 决定 · 2026-12-16 · M3 单列确认

- owner 原话（对话）：「M3 选 A」。回答的是协调者的提问「卡 M3 你确认选 A 吗？可以照这句回复：「max-effort-notice M3 选 A」」。
- 落实：decisions.md D2 改为选 A 并补录原话；spec「给你看的一页」「开放问题」与 plan 去掉「待单列确认」。正文的 A 方案草稿不变。不涉及 Status。

## 可测性试译 · 2026-12-16 · 审过 ecb368b5

独立新上下文按验收 1–8 和「一直要成立的规矩」试译，未发现必须猜测才能编写的断言，无待处置项。已对照 #157 合入后的选择确认、迟到返回和待发消息的观测位置。本次为静态核对，未执行桌面用例。

协调者在整合提交 9745860d 上核对 #157 的前置行为，`renderer-model-menu-race.test.ts` 和 `model-selection.test.ts` 共 105 项通过，含待发确认与旧预判、取消、成功、补问交错的用例。用量提醒与确认顺序的联验仍在实施步骤中。

## owner 决定 · 2026-12-16 · max-effort-notice 改 ready

- owner 本次对话原话「确认两套按钮，批准 max-effort-notice 改 ready 并实施」。
- 左侧均为「用最高」。有中档且默认不是最高时，右侧「用中」按中档继续。无中档或默认最高时，右侧「保持当前档」关闭且不提交。默认聚焦右侧。按已确认的 M3 选 A，去向确认仍另行进行。
- 设计清单第 20 项已随 1–20 批准并导出。340px 紧凑提醒不改共用弹窗默认值。

## 实施前测试 · 2026-12-16

核对 `c6a1b680` 继承 dev 的 PR #157。现有 `ModelMenu.tsx` 的 `commit` 和 `choose` 校验待发序号与当前确认页，迟到结果失效。主进程 `model-routes.ts` 的 `registerModelRoutes` 返回实际待确认主机，改档及待发确认均保留默认模型。原型 10.10 与导出版 Dialog 的已批紧凑变体尺寸一致，通用弹窗和菜单规格各有独立范围。

测试作者提交：b09313d2

- 协调者在 Lima 运行验收 1，以 `c6a1b680` 产品代码确认红例。主动选最高后，用量提醒的对话框不可见。
- 验收 7 集成用例通过。缺失、错误的主机值均返回实际主机、保留待发及默认设置，假网络仅见本机请求。主机匹配后才提交最高档并放行待发。
- 测试提交通过 staged、格式、lint、类型与提交消息检查。代码体量试用在两个指定测试文件发出评审提醒。用例按验收顺序留在既有模型菜单及主机复核套件，复用假厂商、IPC 和 Tape 检查支撑，方便与 #157 的先例同查。合入前再核对是否拆出共用测试支撑。

## 测试修订 · 2026-12-16

- 测试改动：`apps/desktop/e2e/model-menu.spec.ts` · 验收 4「紧凑弹窗双语、键盘与取消」 · 等焦点进入模型首行和档位首行后再按 End，等入场缩放结束后仍断言宽 340px。Lima 首轮曾在 95% 入场态量到 323px。
- 测试改动：`apps/desktop/e2e/model-menu.spec.ts` · 验收 8「待发确认优先于预判及补问」 · 待发选择沿用主进程读回的内置模型来源，精确请求断言补上 `capabilitySource: 'builtin'`。取消或完成后等旧菜单退出，再单击打开，同一页须无旧确认且可手动重选。

## 评审 · 2026-12-16 · 审过 8f1374f9

结论：不通过    评审：实施第 1 轮，范围 c299268f..8f1374f9。规格与设计、用量与历史外发、突变与测试三个独立视角及独立汇总均为新上下文，各用 gpt-6.3-astra high。核对机器评审包、实际差异、各视角原始报告、Linux 桌面结果和刷新探针。远端 PR、CI 和 macOS 桌面结果未核实。带证据的 blocker 交 owner，未开自动合并。
突变：独立实跑 2 个，首跑存活 0 个。隔离副本两份 Vitest 文件基线 106 项通过，逐个突变后分别有 3 项、4 项断言失败。仅登记下方两个 test 块。桌面手跑突变 0 个，验收 1–6 的桌面突变仍缺实测，第 6 步未收口。

核对结果：

- Linux 桌面用例 35 项，33 过、2 败。验收 1–3 的实际选择、回退、重选和缺行通过。验收 4 中文亮暗通过，英文亮暗失败。验收 5 的两轮请求、默认设置和选择记录符合预期，失败覆盖见下。验收 6 的切换、取消和另开通过，原本无受阻消息，须与 7、8 合看。验收 7 的两次主机补问通过，真实主机集成测试在缺失及错误主机时保留受阻消息和原选择，匹配后才按最高档发送。验收 8 原 16 项通过，另加刷新探针失败。核对两份测试文件的 tamper 提醒，未削弱基线断言，无门禁改动。
- StrykerJS 报告的两份源码与被审提交一致。4 份 Vitest 文件共 126 例，152 个突变中检出 21 个、局部存活 48 个、无覆盖 83 个。未跑 Playwright，不能据此判定全量存活。真实主机返回错误确认值会被验收 7 检出。迟到回包只查序号、忽略当前视图会被原 model-switch-confirm 验收 2 检出，仍需单独验证刷新中点击最高。（M1、M2）

发现：

- [blocker] 验收 8，待发消息已受阻、选择还在刷新时，最高档提醒仍可抢先提交改档并放行待发消息 · 证据：三个视角均复核。用 `apps/desktop/e2e/model-menu.spec.ts` 的 launchPublicEffort 建立本机历史并展开档位，holdRoute 暂停 `session.modelChoice`，sendIntoHold 后等刷新请求到达，点最高、「用最高」和「切换」。Linux 探针观察到提醒仍可见，同一主机实际提交 `effort: 'max', intent: 'effort'`，应由待发确认提交 `effort: null, intent: 'confirm'`。原 before-pick 用例等确认页出现才检查，遗漏这段时间。`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 在刷新中同时持有新序号与旧列表，pickEffort、answerNotice 均通过 stillCurrent。规格视角按错误意图报 major，安全和突变视角按提前放行报 blocker。核对 `apps/desktop/src/main/model-routes.ts` 的 registerModelRoutes 仅按意图区分默认写入，`packages/kernel/src/loop/mailbox.ts` 的 selectModelTurn 在本例主机匹配时写入选择并调用 releaseHeld，验收 7 的真实路径也验证了同组参数能放行。故按「防谁和怎么定级」中「普通操作可使……提前放行」定 blocker。探针止于可见性断言，未实测外发，用户仍点过正确主机的「切换」 · 交 owner：按「接口」核定 #157 刷新期间的优先顺序。修复须覆盖旧入口和新增提醒，并保留取消后手动重选。新增协调状态须点名批准。保留现状会让改档确认先于待发确认生效。
- [major] 验收 4，英文亮暗两例在窄窗第二次键盘打开时失败 · 证据：三个视角均复核 `apps/desktop/e2e/model-menu.spec.ts` 的 chooseMaxWithKeyboard。Esc 回焦后改为 800×520，亮色按 ArrowUp 后 model-more 未获焦，暗色按 ArrowRight 后未找到 model-effort-low，均超时 10 秒。按「失焦或其他违反验收」定级。产品导航和测试同步尚未区分，须保留真实按键及焦点断言，核对重开时机后复跑。
- [major] 验收 5，模拟写失败绕过提醒后的提交路径 · 证据：`apps/desktop/e2e/model-menu.spec.ts` 的 watchSelections 在第二次提交才报错。「用最高」首次成功，随后选 high 直接提交，未走 answerNotice。两条路径共用 choose，现有断言证明普通改档失败保留原档，未证明提醒回答后失败也不重试。未发现产品自动重交的证据。规格视角报 major，突变视角报建议，定级表对这种测试缺口没有对应行，按细则 8 取高。应直接让提醒回答后的写入失败，等失败返回后核对选择、默认设置、Tape 和提交次数。
- [建议] 验收 3 补默认非最高、已显式选最高时重选 · 证据：规格视角核对 `apps/desktop/e2e/model-menu.spec.ts` 的「已有会话」，重选发生在默认最高的 GLM，无法单独排除只看默认档的实现 · 不修：只算建议
- [建议] 验收 4 逐键核对两套按钮正反循环，兼查进入确认页的焦点 · 证据：突变视角核对 `apps/desktop/e2e/model-menu.spec.ts` 的「紧凑弹窗双语、键盘与取消」，弹窗内有一个焦点不能排除焦点停在原处，保持组合只走 Tab 再 Shift+Tab。验收 6、7 未直接检查确认页焦点 · 不修：只算建议
- [建议] 常规动效下核对关闭和遮罩，主机确认接管时仍须避免叠层 · 证据：规格视角核对 `apps/desktop/src/renderer/src/components/composer/MaxEffortNotice.tsx` 的 MaxEffortNotice，关闭时立即隐藏内容，沿用 `apps/desktop/src/renderer/src/components/ui/dialog.tsx` 的 DialogOverlay 默认背景模糊。验收 4 只测减少动态效果 · 不修：只算建议
- [建议] 连续改档时较早的预判可能覆盖较新的低档选择，涉及下一轮用量 · 证据：安全视角在内存模拟中扣住「用最高」的首次会话事实回包，重开菜单选低并成功，再返回首次预判，记录到先 low 后 max。`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 在 c299268f 已有列表身份复用逻辑。尚未证实真实宿主会按此顺序返回，本份未规定两次已回答操作的先后 · 交 owner：核实既有费用风险，不计为本次新增退化

既有问题：

- [既有] 旧改档确认页在待发刷新中仍可操作 · 证据：c299268f 的 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 在 refreshModel 完成后才替换旧页，stillCurrent 同样只比较当前序号和视图。安全视角用内存模拟在刷新中点旧「切换」仍得到最高档改档，刷新后才为待发确认。此处记录依赖行为，新增提醒的衔接单列在验收 8，不重复计级。

### 突变 M1 · max-effort-notice 验收 7 · 门禁 test
文件：apps/desktop/src/main/model-routes.ts
测试：apps/desktop/test/model-selection.test.ts
原文：
```ts
host: selected.needsConfirm.host,
```
改成：
```ts
host: q.confirmedHost ?? selected.needsConfirm.host,
```

### 突变 M2 · max-effort-notice 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx
测试：apps/desktop/test/renderer-model-menu-race.test.ts
原文：
```ts
if (!stillCurrent(source)) return false
    if (written.ok && !written.data.ok && written.data.code === 'needs-confirm') {
```
改成：
```ts
if (store.getSnapshot().heldSeq !== heldSeq) return false
    if (written.ok && !written.data.ok && written.data.code === 'needs-confirm') {
```

## 待发刷新期间的决定 · 2026-12-20

owner 原话（Codex 对话）「两项都批准，继续定位修复 #165，批准 max-effort-notice 增加临时状态，按之前的流程派任务、复审和合并，后台运行」。

本份只在模型菜单标记待发确认刷新中，阻止旧选择，刷新后仍走原确认和取消。无新增请求、存储和放行规则。验收 4、5、8 的首轮意见继续处理，未批准现场验收或状态变更。

## 评审 · 2026-12-20 · 审过 412eab60

结论：不通过    评审：实施第 2 轮，增量：只看 8f1374f9..412eab60。机器评审包基线 c299268f。规格与体验、安全与调用链、突变与测试三个视角及独立汇总各用新上下文 gpt-6.3-astra high。核对三份原始报告、评审包及运行证据。手填入口仍能绕过待发确认的优先顺序。远端 PR、CI 及 macOS 桌面未核实，未开自动合并。
突变：本轮新增 0 个，首跑存活 0 个。首轮两项登记原文各唯一匹配，未重放历史突变或旧代码。突变视角核对 StrykerJS 两份源码与被审提交一致，4 份 Vitest 文件共 127 例，302 项检出 99、局部存活 107、未覆盖 96。忽略当前视图的改动由同序号取消后迟到补问的用例检出，刷新初始标记置假、刷新身份判断恒真在该范围内存活。报告不含桌面用例，不能据此判全量存活。验收 1–6 的桌面突变仍缺实测。

核对结果：

- Linux 模型菜单分三组通过 27、4、37 项，共 68 项。Vitest 5 份文件 139 项通过。独立手填探针另计，零提交断言失败。验收 7 的真实主机复核和模拟两次补问均通过。
- 已核对三处测试变动提示，无门禁改动。模型选择集成测试本轮未改。规格「接口」仅补充 owner 点名批准的渲染端临时标记，未改架构接口、持久化或放行规则，无须同步 overview。突变视角未收到单独风险清单，按差异及首轮记录核对。
- 测试改动：apps/desktop/e2e/model-menu.spec.ts · model-switch-confirm 验收 2 · 刷新中旧行应零提交，故分开验证旧行拦截和刷新前发起的真实拒绝迟到，保留主机、确认页和三家请求断言。
- 测试改动：apps/desktop/test/renderer-model-menu-race.test.ts · 旧操作与待发确认交错 · 六种旧操作改在新序号到达前发起，保留调用次数、主机、菜单及刷新次数断言，另测同序号取消后迟到补问。

发现：

- [blocker] 验收 8 的旧菜单入口没修全 · 证据：安全和突变视角核对独立 Linux 探针。用 `apps/desktop/e2e/model-menu.spec.ts` 的 launchHeld、heldRound 留一条受阻消息，暂停 `session.modelChoice`，点「立即发送」等刷新到达，从「更多模型」手填 Ollama 的 qwen3:8b。恢复读取后，手填框与待发确认同时可见。未回答待发确认，点「使用」即提交一次 `intent: 'row', effort: null`、无确认主机的选择，待发确认消失。探针只证实提交，未实测写入、队列释放或公网外发。沿用首轮交 owner 的处置，临时标记已获批，仍须拦住刷新中开启的手填入口，核对取消后重选、默认设置、Tape、队列和假主机请求。
- [major] 验收 4 英文窄窗键盘 · 证据：三个视角核对，英文暗色中 End 滚动使静止指针下的「更多」在 ArrowUp 前获焦。`apps/desktop/e2e/model-menu.spec.ts` 的 chooseMaxWithKeyboard 等菜单退出、内容区达到 800×520，移开指针，保留真实按键、焦点、回焦、两种默认动作和零提交断言。中英亮暗四例通过，仅验证纯键盘路径，未改产品悬停逻辑 · 已修 dec25bc6、6c72518c
- [major] 验收 5 提醒回答后写失败 · 证据：三个视角核对，`apps/desktop/e2e/model-menu.spec.ts` 的 watchSelections 保留普通 high 失败。第三次成功改为 high，第四次回答「用最高」后暂停并返回 invalid-value。请求与首次改最高一致，失败前后仍显示 high，无第五次提交，默认不变，Tape 仅记 max 和 high，模型请求仍为两次。该例通过 · 已修 dec25bc6

验收 8 分歧与处置依据：

- 三个视角均确认旧最高档、旧提醒和旧改档确认的直接路径已修 412eab60。授权见 3bb94c39 和「待发刷新期间的决定」。修前六例中点最高仍出提醒两败，旧确认提交最高档两败，旧提醒两过。修后六例通过，刷新时零提交、零选择写入、待发仍在、目标零请求。刷新后取消不提交，切换只带待发选择、空档、确认意图和所示主机，随后可手动重选。已移除的提醒未实际点击。
- 规格视角按直接路径判已修。安全视角按 c299268f、8f1374f9 已有相同手填逻辑列为既有风险，突变视角判首轮 blocker 未修全。旧版只核对代码。按「模型选择与数据去向」和验收 8「刷新后只允许处理待发确认」，手填来自同一旧菜单，属于首轮要求覆盖的旧入口。按「防谁和怎么定级」中「普通操作可使……提前放行」保留 blocker，不认定本轮引入新退化。
- `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 仅在刷新开始清空手填状态，刷新中仍可 setTyping。刷新后 TypeModelDialog 的 onUse 借当前确认页调用 pick、commit，stillCurrent 放过该选择。本机目标无需公网确认。`apps/desktop/src/main/model-routes.ts` 的 registerModelRoutes 允许 row 改默认，`packages/kernel/src/loop/mailbox.ts` 的 selectModelTurn 在根会话成功选择时可调用 releaseHeld。未见绕过公网主机复核。

首轮验收 3、4 及动效建议沿用原处置。连续改档顺序的费用风险仍交 owner，不计本轮新增退化。

## 复审修复与测试对照 · 2026-12-20

- 测试作者在 `67e15113` 单独补复现。在隔离 Linux 扣住原选择刷新，旧档位仍弹提醒、旧确认仍提交最高档，各有取消和切换两例失败。旧提醒收起对照两例通过。产品作者在 `412eab60` 复用菜单会话实例，按本次待发序号标记刷新，旧视图、旧回复和已切走的实例不得提交或覆盖确认。刷新完成后沿用原取消和确认。没有新增读写或主机放行条件。
- 测试改动：apps/desktop/e2e/model-menu.spec.ts · 验收 4 的 chooseMaxWithKeyboard · 改用窗口内容尺寸并等旧菜单卸载。英文暗色中 End 后列表滚动，静止指针触发「更多」悬停，在首个方向键之前抢走焦点。每次开始纯键盘操作前移开指针，保留所有按键及焦点断言。鼠标悬在菜单上的混合操作单独留待走查。
- 测试改动：apps/desktop/e2e/model-menu.spec.ts · 验收 5 · 保留普通改档失败，增加回答用量提醒后提交失败，核对当前档、持久记录、默认值与没有自动重交。
- 测试改动：apps/desktop/e2e/model-menu.spec.ts · model-switch-confirm 验收 2 的待发刷新中发起的选择迟到返回 needs-confirm · 原前置要求刷新期间旧行仍能提交，与批准的拦截要求冲突。拆为刷新期间点击旧行零提交，及刷新前发起选择、扣住真实拒绝回包直到待发确认显示。仍检查主机、去向、排队和最终答复。
- 测试改动：apps/desktop/test/renderer-model-menu-race.test.ts · model-switch-confirm 验收 2 的待发刷新期间的旧选择 · 将旧请求提前至待发到达前，保留提交前、取消后及四类答复对照。另加同序号取消后旧补问不能重开。
- 第二轮发现的手填入口用 `8583d07e` 单独复现。待发刷新期间手填框与确认并存，测试桩截获一次不该出现的模型行提交，未验证真实放行或外发。产品作者在 `c2f7f872` 只在手填入口复用 stillCurrent。相同窗口用例已通过，取消后能重新手填，既有队列保留。
- 体量提醒涉及 ModelMenu 及模型菜单窗口套件。标记与会话生命周期、当前视图和原确认目标紧密相关，保留在原组件内便于逐条核对。窗口用例沿用同一组受控主机、菜单及队列夹具，避免复制夹具和变更测试收集范围。
