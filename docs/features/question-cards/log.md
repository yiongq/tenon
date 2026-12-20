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

## 实施 · 2026-12-16 · 第 3 步

本节覆盖第 3–6 步。先在 `apps/desktop/test/session-store.test.ts` 加验收 10 的手动、广播两条「复现」单测。在未改实现时两条均红，提交和紧接的查询失败后待答请求变成 null，组件将卸载。修复后保留同一请求及卡内草稿，重查期间只留失败提示和重试。重新查到原请求才能修改答案，已结束或换请求就撤掉旧草稿。只调用原有查询和答复，不落盘。

提问卡随消息滚动，离屏显示「需要你处理」。原位保留详情与排队行，按当前会话、调用和请求匹配，单选前进，多选、其他、跳过或清空均逐页记住，末题整份明确发送。汇总沿用原结果和历史记录，跳过、停止、直答、预览分别显示。仅添加提问卡中英键。未改审批卡、会话打开流程和协议。

测试改动：apps/desktop/e2e/ask.spec.ts · 旧 176 的位置和逐题下一步 · 改查流内唯一提问，单选自动前进，回看重选，卡内展开其他，末题全部发送。

测试改动：apps/desktop/e2e/ask.spec.ts · 旧 24 的末题跳过与无偏好 · 跳过停在末页，点全部发送才投递，当场和重开后写已跳过，原结果仍为 null。

测试改动：apps/desktop/e2e/ask.spec.ts · 旧 134 回去和先审批后提问 · 末题跳过后显式发送，保留原来的顺序和消息检查。

测试改动：apps/desktop/e2e/text-fit-02-rest.spec.ts · 提问卡文字适配 · 单选直进，其他展开测量，翻页用箭头，测多选计数和全部发送，跳过后明确提交。

测试改动：apps/desktop/test/renderer-ask.test.ts · 单选重选和缺答 · 再选同项仍选中，未答时禁止构造可发送的整份答案，只有明确跳过写 null。

测试改动：apps/desktop/test/renderer-composer-slots.test.ts · 正在连接 · 待答时槽位为空，连接提示仍隐藏。

测试改动：apps/desktop/test/renderer-composer-card.test.ts · 提问与审批槽位 · 提问移入消息流，核对底部无提问副本、无审批卡且不显示连接提示。

本地检查：`pnpm exec oxfmt --write`、`pnpm lint`、`pnpm exec tsc -b --force` 通过。重任务经共享锁串行运行，沙箱不能写共享锁，改为只读打开同一把锁并持有排他锁，在临时用户目录运行 `--local-heavy`。相关 Vitest 单测（`--maxWorkers=2`）9 文件 247 项通过。文件在 `apps/desktop/test/`，包括 `session-store.test.ts`、`session-basics-switch.test.ts`、`session-basics-provider.test.ts`、`renderer-ask.test.ts`、`renderer-composer-card.test.ts`、`renderer-composer-slots.test.ts`、`renderer-step-groups.test.ts`、`renderer-tool-row.test.ts`、`renderer-scroll-latest.test.ts`。

独立预审与复核（新上下文，只读，基于 `2dc8c396` 的未提交差异，最终评审包摘要 `fe97e840256f`）：

- [major] 失败或恢复导致键盘焦点丢失。卡内原控件移除时把焦点交给重试或当前题面，焦点已移到主输入框则不抢回。补手动重试、广播恢复的焦点断言。
- [major] 旧会话迟到失败用例只等请求进入主进程。补等待旧答复完成的单测，桌面用例也等旧会话出现重查再核对新草稿。
- 两条均经静态复核确认已处理。建议的悬停区别、窄窗行高和徽标、中英文「下一题」不裁切均补测，语言改动另经单点核对。

在隔离副本验证 12 处新突变。去掉调用匹配、恢复底部提问、重选清空、反向取消多选、去掉其他原文空白、缺答放行、忽略跳过、去掉防重、重查失败清请求、停止按直答显示、丢长答提示、撤掉详情入口均触发对应单测失败。停止用例初次未被名称过滤命中，补上验收 11 后确认能发现。桌面交互突变未运行。

未完成：`python3 .sdd/spec-check.py` 被评审记录拦截，跨规格已有记录未覆盖后续改动，另有总参考和索引等警告。按 `--base HEAD` 查看本次差异，唯一阻断是未新增绑定提交的正式评审。按任务约定不提交、不推送，预审不代签。Playwright 仅收集 `apps/desktop/e2e/ask.spec.ts` 和 `apps/desktop/e2e/text-fit-02-rest.spec.ts` 共 25 个用例，不在本机运行 Electron。待协调者核对提交、正式评审和 CI，验收 14 及统一现场走查待办。

## 评审 · 2026-12-16 · 审过 cce9744b

结论：不通过（第 1 轮，新上下文，只读，Codex）。

突变：0 个（本轮未跑）

发现：

- [blocker] 按住回车跨过发送失败和恢复会重复投递 · 证据：`AskWidget` 的发送按钮保留焦点，再次收到自动重复的回车会触发点击，违反验收 9、10 · 已修 a5da224d
- [major] 较早的重查返回后提前允许再次发送 · 证据：`SessionStore.answerQuestion` 在广播引发的新重查仍在等待时解除提交锁，`approval.respond` 由 1 次增至 2 次，违反验收 10 · 已修 a5da224d
- [major] 亮色空勾选框和「其他」输入框边界对比度不足 · 证据：`Choices` 的默认边框对比度约 1.58:1 和 1.52:1，低于设计系统「颜色」要求的 3:1 · 已修 a5da224d
- [blocker] 两处改动的用例名缺本规格验收号 · 证据：`e2e/ask.spec.ts` 的等待横幅和 `test/renderer-composer-card.test.ts` 的连接提示用例未满足 standard 命名规则 · 已修 a5da224d

## 实施 · 2026-12-16 · 评审第 1 轮修复

PR #167，基于 `cce9744b`。先补复现，再改实现。

- 验收 9、10。新增 `apps/desktop/e2e/ask.spec.ts` 的按住回车用例。以 React 服务端渲染取得发送按钮回调，模拟一次按下及恢复后的自动重复，修复前断言期望 1 次、实际 2 次。`AskWidget` 在「全部发送」与「重试」阻止重复回车的默认行为，修复后只有 1 次，重新按键才增至 2 次。
- 验收 9、10。`apps/desktop/test/session-store.test.ts` 用真实 Store 与模拟 IPC 挂起重查 A，广播触发 B，让 A 失败后在 B 返回前再提交。修复前实际投递 2 次。`SessionStore.answerQuestion` 与 `ToolRow` 中的提问卡只在查询就绪后允许发送，沿用 `refreshPending` 已有的查询顺序判断。修复后 B 确认原请求前后均为 1 次，主动再发才变 2 次。未改 #164 的 `SessionStore.open`。
- 验收 5、6、13。`Choices` 使用 `t-border-control` 与 `t-border-control-hover`。应用全局样式尚未提供这两枚令牌，卡片内用同主题同值令牌回退。检查编译出的 Tailwind 样式并按令牌计算，空框和输入框常态对比度亮色为 3.63:1、3.50:1，暗色为 4.18:1、5.17:1。新增 `apps/desktop/e2e/ask.spec.ts` 的亮暗常态及悬停边框断言，要求至少 3:1。
- 验收 1、2、8、9。等待横幅和连接提示用例补本规格验收号，原标记保留。按 PR 差异核对 8 个测试文件，涉及的 35 个用例定义均有本规格验收号，未削弱已有断言。

本地检查：`pnpm exec oxfmt --write`、`pnpm lint`、`pnpm exec tsc -b --force`、`git diff --check` 通过。Vitest 经共享锁与 `--local-heavy` 串行运行，沿用上次 9 个测试文件并加 `tokens-skin.test.ts`，共 10 文件 264 项通过，`--maxWorkers=2`。Playwright 仅收集 `ask.spec.ts` 和 `text-fit-02-rest.spec.ts`，共 27 项。沙箱拦截无界面 Chromium 启动，未运行本机 Electron，真实键盘与主题交互交 CI 验证。

交接检查：`python3 .sdd/spec-check.py --handoff` 通过。`python3 .sdd/spec-check.py` 仍有跨规格评审记录阻断。限定 `--base HEAD` 的 11 项阻断均为本次评审记录，涉及第 1 轮结论不通过、四项处置尚无修复提交号、六个实现与测试文件待复审。按任务保留「已修 a5da224d」，未提交、未推送。待协调者补实际提交号并复审。

## 评审 · 2026-12-16 · 审过 1fd84a94

结论：通过　评审：Codex 独立子 agent，新上下文，standard 第 2 轮，增量：只看 cce9744b..1fd84a94，排除 log.md、plan.md，核对上轮四项处置、修复及调用方。未开自动合并，PR #167 仍为草稿。

突变：0 个，增量复审不出新突变，历史突变留 CI。

发现：

- [blocker] 按住回车跨过发送失败和恢复会重复投递 · 证据：`apps/desktop/src/renderer/src/components/composer/AskWidget.tsx` 的 `preventHeldEnter` 在发送和重试按钮上阻止重复回车的默认行为。通过 React 服务端渲染取得按钮回调，模拟首次按下、自动重复、重新按下，两处累计调用次数均为 1、1、2。核对 `apps/desktop/e2e/ask.spec.ts` 新增的真实键盘用例，覆盖失败恢复后保留焦点及主动再次发送 · 已修 a5da224d，已复审
- [major] 较早的重查返回后提前允许再次发送 · 证据：`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.answerQuestion` 只在 `pendingRead` 为 `ready` 时提交。`ToolRow` 传递既有查询状态，`AskWidget` 在加载中禁用发送，失败时保留重试。`apps/desktop/test/session-store.test.ts` 的重查交错用例复跑通过，旧查询失败、新查询尚未返回及确认原请求后三个时点均未重复投递，主动再发才增至 2 次 · 已修 a5da224d，已复审
- [major] 亮色空勾选框和「其他」输入框边界对比度不足 · 证据：核对 `AskWidget.tsx` 的 `Choices` 与 `apps/desktop/src/styles/tokens.css` 的亮暗主题回退值。空框与卡片、输入框与填充色的常态对比度分别为亮色 3.63∶1、3.50∶1，暗色 4.18∶1、5.17∶1。计入选项悬停底色后，复算悬停态最低约 4.82∶1。新增桌面用例检查两种主题的实际边框宽度、常态与悬停颜色及对比度 · 已修 a5da224d，已复审
- [blocker] 两处改动的用例名缺本规格验收号 · 证据：`apps/desktop/e2e/ask.spec.ts` 的等待横幅用例补验收 1、8、9，`apps/desktop/test/renderer-composer-card.test.ts` 的连接提示用例补验收 2，原有标记和断言保留 · 已修 a5da224d，已复审

复核结果：按本规格「防谁和怎么定级」及细则 8 核对，未发现修复引入的退化或未处置的 blocker、major。`python3 .sdd/spec-check.py --local-heavy -- pnpm test --maxWorkers=2 session-store renderer-composer-card` 通过，2 个文件 119 项。增量 `git diff --check` 通过，工作树干净。

未跑项：未启动 Electron，真实键盘、焦点和主题切换待 CI 验证。未复跑全量单测、格式、lint、类型检查及规格检查，未操作远端。协调者提供的草稿 CI 状态为 `spec-check`、`draft-ok` 未通过，需追加评审记录后核对新提交的 CI。

## 实施 · 2026-12-16 · 前置修复联验

#167 的 `045ad1be` 运行 49727747302，Linux 桌面五片 401 项通过，6 项平台跳过，macOS 桌面 16 项通过，单测通过。规格检查仍计入前置分支，历史重放在 session-basics 的 M28 无法判定。同步 dev 和 #164 的读取测试修复后，相对原头的应用目录只改了该测试，不涉及提问卡实现或验收预期。

## 整合 · 2026-12-16 · 外壳里的提问位置

CI 49744108287 在外壳与提问合流时复现。旧外壳测试等待底部提问槽直到超时。shell-chrome「不做」将提问卡交给本规格，「审批与提问卡未移动」约束外壳本身。这里按本规格将提问卡移入工具行，审批卡位置不变。已在隔离 Linux 桌面跑通提问与横幅往返。该分片另有归档发送回归，沿用 #165 的修复。

测试改动：apps/desktop/e2e/shell-chrome.spec.ts · a question follows its root through the banner and back · 提问卡改按消息流的 16px 缩进、最大 508px 宽及不盖输入框核对，要求工具行内只有一张且无底部副本，保留根行、停止、横幅与返回的全部检查。

单点核对：cc279445 · `apps/desktop/e2e/shell-chrome.spec.ts` 的提问横幅往返用例按 question-cards「一处答题」和验收 13 核对工具行内唯一卡片、无底部副本、左缩进 16px、宽度随列收窄且不超过 508px、不遮挡输入框。保留根行等待点、停止、横幅和返回断言。已核对隔离 Linux 桌面运行记录，该用例 1 项通过 · 通过

## 合入核对 · 2026-12-20 · question-cards

- #167 的 `603ab351` 通过 50560267635 的全部 12 项检查，独立评审合入 `89c59cc5`。核对 Linux 五个分片共 451 项，包含提交失败后恢复草稿、归档后发送和步骤重绘重启对比。
- 实施 PR 增加 1502 行、删除 315 行，15 项验收。按本批 #156 的 5425 行、15 项参照，均未超过 1.5 倍。

## 整合复核 · 2026-12-20 · question-cards

- #167 合入后的 dev 检查 50561475179 通过。
