# stream-progress · plan

## 当前 / 需要你

当前：第 13 步做完（只清了文档，代码清理两处等 owner 定，见下面第 7 条）。下一步第 14 步：owner 验收 → 改 Status。
需要你：下面 7 条等 owner 回话（第 4–8 步照做，不等）。
1. 「需要你处理」用的 `--t-fill-warning` 令牌加在了 `src/styles/tokens.css`、`theme.css`，在 renderer 目录外。spec 规矩原文「改动只在 `apps/desktop/src/renderer/` 下（含两份 locale）」。同意就把规矩改成「…（含两份 locale 与 `src/styles` 里设计系统已有的令牌）」，记一行修订；不同意就改用已有的 text-warning 颜色，和原型、设计系统不一致。请点名回「stream-progress 规矩加令牌例外」或「不加」。
2. 第 3 步首轮评审曾交 owner 的「卡下的排队行归第 3 步还是第 5 步」：按 plan 第 5 步原文「去掉审批的 `QueuedRows`」归了第 5 步，第 5 步已删，请过目。
3. 进行中那一行的写法。原型写「正在运行 pnpm test 12 秒」，spec §步骤组「进行中」写「运行 pnpm test · 12 秒」，用哪个。只动文案。
4. 首轮评审的 blocker「一条思考加一个调用的组，收起行漏写结局和撤不回」在 4f444fae 修了，第 2、3 轮都核过；那条记录里它的处置是交 owner，要你回一句才能合，回「stream-progress 首轮 blocker 知道了」即可。
5. 验收 22 的修订（工具输出里的制表符、换行照原样）按你在问题框点的「Keep them as they are」记了；规矩要回复点名这份 spec，请补一句「stream-progress 验收 22 输出的制表符换行照原样」。
6. 评审已超三轮，由你定：要不要再改一次代码、再评审一轮。
7. 代码清理两处（log「清理 · 2026-12-14」）：去掉 5 个只在本文件用的 `export`，改实验收 22 那句恒真的断言。都要改代码，改了就得再评审一轮；不改就留到下次动这块代码时。请回「stream-progress 清理现在改」或「留着」。

## 开工前读

- spec 的 §步骤组、§审批卡的位置与排队、§答完以后、§结算行与各「对 … 的改动」；decisions.md。
- 02 §最小审批卡 与 §阶段 2 做的组件；presentation-r1 §工具行、§答完与拒绝、§结算行；05 §审批卡、工具行、结算行与「查看本次记录」；04 §回执上有什么 与读法 31；06 §从回执允许一次、§界面；command-undo-copy §对 presentation-r1 §工具行 的替换。
- `components/thread/ToolRow.tsx`（`AnsweredRow`、`QueuedRows`、`SandboxNotice`、`BlockedNotice`、`InspectorRelease`）、`ThinkingBlock.tsx`、`StatusLine.tsx`、`RunEndCard.tsx` 的 `SummaryLine`、`lib/snapshots.ts` 的 `restoreNotes`、`components/composer/ComposerSlots.tsx`、`ComposerBanner.tsx`、`block-registry.tsx`、`Message.tsx`、`runtime/thread-model.ts`、`runtime/session-store.ts`。

## 步骤

- [x] 1. 批 ready 前：派新上下文做挑刺评审（至少含测试视角，配小程序把分组边界的各种先后试一遍，放 `research/`），处置后做可测性试译；两条记录进 log.md。
- [x] 2. 纯函数：先写验收 1、4、5、6 与验收 11 的数据部分的失败用例，再写 `lib/step-groups.ts` 的 `stepGroupsOf`、`groupSummary` 与一步的结局；`ToolPart` 加 `seenAt`；重画路径用 `threadFromRows` 的结果喂同一函数；验收 32。
- [x] 3. 步骤组组件：`block-registry.tsx` 的步骤位、`StepGroup` 三态（进行中、「需要你处理」、做完）与展开、一次一行、没做成的行尾红字、`uncertain` 写「可能已执行」（今天只写来源码的收口句）、思考行、回执挂在组行下；`ToolRow` 变成组里的一行，`AnsweredRow` 挪进详情，`answered` 带 `host`；验收 2、7、8、9、10、15、16、17、19、22、24、25、31。测试改动要记：`e2e/ask.spec.ts` 的 Ask 同批排队行（Ask 行仍照 02，答完后同批另成一组）。
- [x] 4. 状态行：等待行「小圆点 + 轮换词」、满 8 秒带秒数，轮换词的共用当前词与 8 秒换词（假时钟测试），去掉 `StatusLine` 的五句话术；减弱动效；验收 3、20。
- [x] 5. 审批卡挪进 `ComposerSlots`：一次一张、后面的不显示、高度上限与卡内滚动、与横幅和连接提示的先后、答完后焦点回输入框；去掉审批的 `QueuedRows`（提问的照旧）；卡组件内部不动；验收 12、13、14、23、27、28、29、30。测试改动要记：`e2e/approval.spec.ts`（「the batch’s later call waits as a queued row…」）、`e2e/write-card.spec.ts`、`e2e/subagent.spec.ts` 里断言 `approval-queued-row` 的用例改断「没有排队行、只有一张卡」，各记一行。
- [x] 6. 结算行：`SummaryLine` 只留改动类、05 的「可还原」与命令附注（D2）；验收 18。测试改动要记：presentation-r1 验收 7 的结算行用例（读、查找、命令的数挪到组小结）。
- [x] 7. 文案：两份 locale 加新键（进行中、小结各类与「N 步没做成 / 没执行」各项、「失败：」「没执行：」两种开头与「还有 N 步…」、「需要你处理」、「思考」、轮换词两份各 16 个），删 `StatusLine` 旧话术键；文案覆盖测试穷举；验收 21。
- [x] 8. e2e：live 与重启后重画同一段多步对话（验收 11），卡位置、800×520 下的长卡（验收 12）；在 CI 跑，不在本机起 Electron。
- [x] 9. 文档：`docs/ux/components.md` 的思考块、会话状态行、单工具回执行、内联审批卡（两行）、轮次结算行、连续只读折叠行、子任务行各补一段带日期的补记，文末「## 修订」记一行；02、04、05、06、presentation-r1 页头的 `Changed by` 已在起草时加。
- [x] 10. 门禁与评审：format、lint、typecheck、相关 Vitest（`--maxWorkers=2`）、`python3 .sdd/spec-check.py`；heavy 多视角评审（对照 spec、安全、突变），记录进 log.md。
- [x] 11. 真窗口人工验收 26（macOS，独立配置目录，owner 在场并同意起应用）。
- [x] 12. 对照验收逐条核对。
- [ ] 13. 清理。
- [ ] 14. owner 验收 → 改 Status

## 交接

2026-12-14（第 13 步做完）：只改了 log、plan（第 3 步补勾）。第 12、13 步的提交先留在本地，等 10f78a6e 那次 CI 的 mutants 跑完再推（现在推会把它取消）。代码清理两处等 owner；owner 回「现在改」就改那两处、派一轮评审，回「留着」就直接到第 14 步。

2026-12-14（第 12 步做完）：依据是 78ca443e 那次 CI 的报告（之后只改了 log、plan），spec-check trace 对本 spec 不报。10f78a6e 的 mutants、spec-check 结果还没看，第 13 步开头看一眼。第 12 步的提交只在本地，和第 13 步一起推。

2026-12-14（第 11 步做完）：三个场景 12 站 owner 都答「对」；场景 2 因 owner 停顿时点了窗口重跑过，减弱动效是模拟的媒体查询，不是系统设置，细节见 log。下一步第 12 步逐条核对验收；「需要你」1–5 仍等 owner，评审已超三轮由 owner 定。

2026-12-14（第 10 步做完）：复审第 2 轮通过（7d08e78d），撤销行与 M185–M189 已由汇总评审追加；之后改了矩阵 23 行「四条」为「五条」；验收 22 用例里那句空断言（复审建议）要改测试，审后不许改代码，留到下一次评审时一起改。CI 上 mutants 要等这次推送重放才知道其余登记块是否仍被杀。等 owner：「需要你」第 6 条（带参数的小结折行）与第 11 步起应用。

2026-12-14（第 10 步首轮评审已处置）：修复 569729df，处置清单与要复审撤销、改门禁的突变块写在 log「第 10 步首轮评审的处置」。下一步派复审三视角加汇总；复审只核对这 9 条与修复有没有改坏别的。CI 上 mutants 在复审追加撤销行之前会红（M57、M111 等原文已不存在、几块门禁写了没配的 test:e2e）。

2026-12-14（第 9 步做完）：components.md 的思考块、会话状态行、单工具回执行、连续只读折叠行、子任务行、内联审批卡两行、轮次结算行各补「2026-12-14 补」一段，修订记一行；只写已做成的行为，没改旧补记。推送照 owner 的话攒着：本地提交到第 10 步评审前一次推，不再每步等 CI。下一步第 10 步：门禁、heavy 多视角评审。

2026-12-14（第 8 步做完）：验收 11 的 e2e 在 `e2e/redraw-groups.spec.ts`，live 时取一遍、重启后取一遍，整体 `toEqual`；红了先看哪一项不同（组行、回执、行句、授权行），再对照 spec 的例外清单。下一步第 9 步，之后第 10 步评审前要先看 CI 上第 5–8 步的 e2e。

2026-12-14（第 7 步做完）：新键在第 2–4 步已加，这一步只删了 `status` 下七个旧键，覆盖测试在 `test/stream-progress-copy.test.ts`，从 `KINDS`、`NOT_DONE`、`DONE_KEY`、`THINKING_WORD_KEYS` 取值。`summary.read/search/command/online/connector` 仍被组小结用，留着。下一步第 8 步：验收 11（live 与重启后重画同一段多步对话）；验收 12 的长卡 e2e 已在第 5 步 `composer-card.spec.ts`。

2026-12-14（第 6 步做完）：结算行只经 `changesOf` 取改文件、删文件，`summarizeCalls` 的计数与数据来源没动；只读、只跑命令或只调连接器的轮不再出结算行（只跑命令且没快照时只出命令附注）。几条 e2e 改成断言组小结或断言没有结算行，见 log。第 7 步删旧键时注意：`summary.read/search/command/online/connector` 还被组小结（`lib/step-words.ts`）用，不能删。下一步第 7 步。

2026-12-14（第 5 步做完）：卡只在 `ComposerSlots` 的 `CardSlot` 画，外层 `composer-card` 限高半窗、按钮行 sticky 贴底，卡组件没动；`StepGroup` 不再画卡，`ToolRow` 的审批卡分支与审批排队行删了（提问的排队行在）。e2e 进卡改从输入框 Shift+Tab（helper `tabIntoCardFromComposer`）。新 e2e `composer-card.spec.ts`（800×520 长卡、发消息或停止取代）第一次在 CI 跑，红了先看 sticky 是否在 fieldset 里生效、连接器卡是否真的出卡。下一步第 6 步。

2026-12-14（第 4 步做完）：`lib/thinking-words.ts` 的 `ThinkingWords` 是窗口唯一的轮换词，provider 在 `StepGroupsProvider` 里；等待行和组行用 `useThinkingWord`，挂载期间算在显示。`StatusLine` 只剩等待行，`lib/status-line.ts` 只剩 `waitingLineOf` 与秒数。旧话术键没删（第 7 步删）。看 CI 时留意：message-craft 停止那条现在要求一条状态行都不出现，chat-polish-thread 新加的减弱动效那条用 `emulateMedia`。下一步第 5 步。

2026-12-14（第 3 步评审完）：首轮 heavy 评审（171f7ec8）1 blocker、11 major，全修：一条思考加一个调用的组收起行照那一步自己的行画（`useStepEnd`、`StepMarks`、`StepClosure` 共用），工具输出转义（`visibleBlock`，制表符与换行照原样，待 owner 点名），补齐验收 2、5、6、7、10、15、16、19、22、24、25、31 的用例，验收 19 的键盘在 e2e。第 2、3 轮复审核了修复；第 3 轮通过。log 里撤销了 14 块门禁名写错、等价或代码已搬走的突变。review 门还有两条警：本 PR 评审记录超过三条（第 2 步一条加第 3 步四条），首轮那条 blocker 的「交 owner」没有 owner 回复行（已在第 2、3 轮核为已修）。下一步：owner 的三条回话、截图对照原型、第 4 步。

2026-12-13（第 3 步片 1–3 做完）：组件已接上（`block-registry.tsx` 的两个步骤位、`Thread.tsx` 外面一层 `StepGroupsProvider`），渲染端单测 54 个文件全过。接下来：e2e 改完、推送、开正式 PR，CI 红了按组的状态逐条修；再把四个还在测 `ToolRow` 的单测文件挪到组里的行（每处记测试改动）；然后看真画面（原型的「需要你处理」小签、跨消息组的空壳消息）。没做的与原因见 log.md 片 2、片 3 一条。

2026-12-13（第 3 步开工）：做法定了，分片提交，每片过单元门禁：
- 片 1：store 的 `answered` 带 `host`（先写 store 测试：答复时记下、`tool-outcome` 之后还在）；`TurnCustom` 带一张表，按顺序记每个保留下来的思考块的组 key（assistant-ui 会丢空白思考，下标对不上 `turn.parts`），思考位按「前面有几个思考块」查表，不再按文字找；用真转换测一条前面有空白思考与空白正文的。
- 片 2：小结与行句变成字（纯函数，参数单独一段），组件用到的文案键随这一片加。
- 片 3：`StepGroupView`（纯视图：组、开没开、开着哪一行、now、回执、卡）加一层薄的有状态外壳；组在一个 provider 里每个快照算一次；开合、开着哪行、回执的「已放行」与重新登录状态放在消息流之上、按 callKey 记，上翻换 key 也不丢；回执永远画、不在可收起的部分里；卡只由有 `waiting` 那步的组画一次（子会话分支与 `key={requestId}` 照搬），第 5 步再挪。行读 `step.status`，不读 outcome。AskUserQuestion 那条路径原样保留。组在进行中或等卡时不出 `StatusLine`，免得两行进度；轮换词归第 4、7 步，这一步先用现有的固定词，验收 2 只算部分。验收 24 的「不写个数」与审批排队行冲突（第 5 步才删），这一步只测组里的部分，不勾。结算行在第 6 步前会和组小结重复计数，这一步不单独合进 dev。
- 片 4：e2e。旧选择器在 19 个文件里 137 处；组里那一行保留原来的 testid，单步、没有思考的组照今天的行画，加一个共用的「打开组」辅助函数，按新旧选择器对照表改。owner 12-13 定：开正式 PR、不合并，让 CI 跑 e2e，正文写明第 3 步中途、不要合并，推送攒着推。
- 交接里的待查已读代码：正常停止时收口先于 Run 结束到（`packages/kernel/src/loop/run.ts` 先 `await batch`，批里写收口，之后才发 `run-ended`），不会闪「可能已执行」；e2e 时再实看。

2026-12-13：第 2 步复审通过（log.md「审过 a23e2a38」），spec-check 的 `review` 拦已解开。历史改写后旧提交号的对照写在那一节；plan 与 spec 已换新号。复审修了一处：重画时只剩排队步骤的组被算成做完（a23e2a38）。第 3 步另记三点：行的收口、行尾标记与转圈看 `step.status`，不看 `part.outcome`（`uncertain` 可能在 outcome 为 null 的步骤上，今天 `ToolRow.tsx` 的 `closureKey` 读 outcome）；`soleCall` 把排队的步骤算进调用数，在「做完」以外的状态用它要先去掉排队的；重画时中断留下的那步又是在跑，看真画面时留意重开会话会不会一直转。

2026-12-12（晚）：第 3 步的做法（还没写代码）：
- 待批的卡先画在组行下面、不随组收起，第 5 步再挪进 `ComposerSlots`；组收着时卡绝不能跟着看不见。
- 组件要用的文案键随第 3 步加（提交门禁会查），轮换词与 `StatusLine` 旧键仍归第 4、7 步。
- 行句里的参数要单独成一个元素（验收 22），不要在拼好的句子里找那段文字；先试用控制字符占位再切开（`visible()` 会转义所有控制字符，参数里不可能有）。
- `answered` 的 `host` 要活过 `tool-outcome`：今天收到它就删掉那一条，删之前的主机得留下，补一条 store 测试。
- 没有 DOM 测试环境，不加 jsdom；「一次只开一行」做成纯函数测，真点击归 e2e。`ToolRow.tsx` 的导出有三个单元测试在用。旧行的断言散在 25 个 e2e 文件里，边改边记「测试改动」。
- 待查：助手消息的一个部分怎么知道自己的位置（两段相同的思考不能认错）；正常停止时，收口是不是先于 Run 的结束事件到，不是的话会闪一下「可能已执行」。

2026-12-12（下午）：第 2 步做完：`lib/step-groups.ts`（`stepGroupsOf`、`groupSummary`、`soleCall`、`thoughtSeconds`），`ToolPart` 加 `seenAt`，用例在 `test/renderer-step-groups.test.ts`。这些函数只给数据，不给文字：验收 4、5、6 里的句子要等第 3、7 步有了组件和文案才算测到，验收 11 的 e2e 在第 8 步，别看到用例名就当这几条做完了。第 3 步开工时记住两点（评审提的）：上翻载入更早一页后，页首那一组的 `key`、`firstTurnId` 会变，展开状态和「已放行」不能因此丢；Run 在两次调用之间时你发消息，组会短暂变成「做完」（消息还没进队列那一下），照 spec 字面没错，看真画面闪不闪再定。`spec-check` 现在拦 1 条 `review`：评审之后 478394b4 改了生产代码 `step-groups.ts`（三行以内的修正，同一评审核对过），单点核对盖不住代码；开 PR 前对这个分支再做一次正式评审，重新绑提交号。

2026-12-12：owner 定了两项，spec 已改：审批卡一次一张、后面的不显示（D7 改 B，02 的几条照旧由本 spec 改，不另开 spec）；流里写「没执行：<行句>」「失败：<行句>，N 步没执行」。第三项（自动档提示放进档位菜单）不归本 spec，记在 Open。修订评审 13 条已处置、结论通过（log.md），其中三处由 owner 当天点名：写出「还有 N 步」、没开始的步骤写「没执行」、失败后还在想时写「失败：…」加秒数。没动代码。下一步第 2 步。

2026-12-11（深夜）：owner 原话「stream-progress 改 ready」，Status 改 ready。下一步第 2 步。

2026-12-11（深夜）：第 1 步做完。可测性试译交回 31 条，按 log.md 逐条处置（22 条改了 spec，12 条不改：内容在别的 spec 或代码里）；原型补到 v3.7。下一步：owner 批「stream-progress 改 ready」，之后从第 2 步开始。

2026-12-11（夜）：第 1 步的挑刺评审做完（12 条带证据，8 major，处置见 log.md），spec 按处置改完；第 1 条（回执带那一步的行句）与第 6 条（删掉 observed 回执挪进详情）、05「没做成」标记的范围扩大，owner 已同意（「两处都同意」）。owner 要求先把原型补完（v3.5 在补），之后做可测性试译，再请 owner 批 ready。

2026-12-11（晚）：owner 定 D2–D4 按推荐（都选 A），同意 8 处改动；记进 decisions.md 的卡标题与「owner 原话」、spec「要你定的」。下一步是第 1 步。

2026-12-11（晚）：owner 定「轮换词需要」，改了 spec §状态行、§步骤组「进行中」、02 `ThinkingBlock` 替换句与验收 2、3、21：等待行改为「小圆点 + 轮换词」，满 8 秒带秒数，组行的「思考中」也换成轮换词，组行秒数同样满 8 秒才写；decisions.md 记了 owner 原话与自定一条；plan 第 4、7 步同步。其余照下一条。

2026-12-11：按对话页实拍改了 6 处（D5 依据、「需要你处理」改成组行并去掉卡上方标签、没做成的不自动展开且小结写「N 步没做成」、拒绝与取代写「N 步没执行」、D7 注明依据拆包、提问卡记为开放问题 2）；owner 定了开放问题 1：按文件夹授权分开另写 heavy spec，本 spec 不做。更早：草稿按第一轮独立评审改完（回执挂在组行下、结算行带命令附注、卡的高度上限、跨消息渲染层、重画边界例外、8 处改动），总参考阶段表登记一行，02、04、05、06、presentation-r1 页头加了 `Changed by`。下一步是第 1 步，等 owner 定 D2–D4 之后做；不要先动代码。

## Open

- 待 owner 定（2026-12-14）：原型等待页的动画是三个小点，spec §状态行写「动画小圆点」，代码是一个点；照原型改要点名改 spec。
- 已定（2026-12-14）：回执的「已放行」提到消息流之上（`receipt-states.tsx`），重新登录的一闪状态不提；见 log.md 片 5。此条关闭。

- 自动档提示放进档位菜单（owner 2026-12-12 定）：今天是 `ComposerBanner.tsx` 的 `approvalMode.notice.*` 说明条；本 spec 不改，归改档位菜单的那份 spec。那份落地之前，§审批卡的位置与排队「先后」里的说明条照旧。
- 对话页出卡时输入框能不能打字没核实（一处帧看着可输入）；本 spec 照 02「发新消息取代待批」不变，归后续输入框 spec 核对。

- 已定（2026-12-11）：按文件夹授权（spec §开放问题 1）照对话页实拍的做法、分开做，归后续另写的 heavy「按文件夹授权」spec；本 spec 不做，仍管手动档里每次出卡的样子和位置。此条关闭。
- 已核对（2026-12-11）：D5、D6 与「答完卡消失、改成过去式」原来的依据多来自写代码那页；owner 在对话页补录后逐条对过，删除卡与越界卡都停在输入框正上方、一次一张，答完卡消失；对不上的（「需要你处理」、没做成、拒绝的写法）已改。D7 影子卡对话页未见，依据拆包（2026-12-12 起 D7 改为 B，影子卡去掉）。此条关闭。
- 提问卡放哪（spec §开放问题 2）：对话页实拍里在消息流里、输入框占位变「或者直接回复…」；本 spec 不动 `AskWidget`，留给之后的提问卡或输入框 spec。

## 验收矩阵

每行一条验收：最低在哪一层测、由哪个门禁拦、被哪个突变盯着（评审出了再填，先写 `—`）。「平台」照本项目补充第 4 条：e2e 在 CI 里只在 Linux 上全量跑。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 单元 | stream-progress 验收 1: 分组边界 | test | — | 任意 |
| 2 | 集成 | stream-progress 验收 2: 进行中一行 | test | — | 任意 |
| 3 | 集成 | stream-progress 验收 3: 等第一个字只有小圆点 | test | — | 任意 |
| 4 | 单元 | stream-progress 验收 4: 小结按类计数 | test | — | 任意 |
| 5 | 单元 | stream-progress 验收 5: 没做成写成字 | test | — | 任意 |
| 6 | 单元 | stream-progress 验收 6: 只有思考的组 | test | — | 任意 |
| 7 | 集成 | stream-progress 验收 7: 展开与收起 | test | — | 任意 |
| 8 | 集成 | stream-progress 验收 8: 一次一行与没做成的行 | test | — | 任意 |
| 9 | 集成 | stream-progress 验收 9: 思考是组里一行 | test | — | 任意 |
| 10 | 集成 | stream-progress 验收 10: 回执挂在组行下 | test | — | 任意 |
| 11 | e2e | stream-progress 验收 11: live 与重画一致 | test:e2e | — | Linux（CI） |
| 12 | e2e | stream-progress 验收 12: 卡在输入框上方与 800×520 长卡 | test:e2e | — | Linux（CI） |
| 13 | 集成 | stream-progress 验收 13: 一次只出一张 | test | — | 任意 |
| 14 | e2e | two writes in one reply: the second waits unseen, then comes up as a card in the same place whose first clicks are ignored (旧 20, acceptance 20; stream-progress 验收 13、14) | test:e2e | — | Linux（CI） |
| 15 | 集成 | stream-progress 验收 15: 答完卡消失 | test | — | 任意 |
| 16 | 集成 | stream-progress 验收 16: 授权信息在详情里 | test | — | 任意 |
| 17 | 集成 | stream-progress 验收 17: 拒绝的小结 | test | — | 任意 |
| 18 | 集成 | stream-progress 验收 18: 结算行只剩改动类 | test | — | 任意 |
| 19 | 集成 | stream-progress 验收 19: 键盘开合 | test | — | 任意 |
| 20 | e2e | stream-progress 验收 20: with reduced motion both dots hold still and a group opens without animating | test:e2e | — | Linux（CI） |
| 21 | 单元 | stream-progress 验收 21: 文案覆盖 | test | — | 任意 |
| 22 | 集成 | stream-progress 验收 22: 不可信文本转义 | test | — | 任意 |
| 23 | e2e | stream-progress 验收 23 点名的五条：approval.spec 的一般卡两条、write-card.spec 的撤不回卡、connectors.spec 的连接器卡、subagent.spec 的子任务卡 | test:e2e | — | Linux（CI） |
| 24 | 集成 | stream-progress 验收 24: 等你处理与排队 | test | — | 任意 |
| 25 | 集成 | stream-progress 验收 25: 停下之后 | test | — | 任意 |
| 27 | 集成 | stream-progress 验收 27: 输入框上方的先后 | test | — | 任意 |
| 28 | 集成 | stream-progress 验收 28: 答完后焦点 | test | — | 任意 |
| 29 | e2e | stream-progress 验收 29: a message while the card waits closes it, and the waiting call and the one queued behind it did not run | test:e2e | — | Linux（CI） |
| 30 | e2e | stream-progress 验收 30: a stop while the card waits closes it, and the waiting call and the one queued behind it did not run | test:e2e | — | Linux（CI） |
| 31 | 集成 | stream-progress 验收 31: 子任务卡答完进 Agent 详情 | test | — | 任意 |
| 32 | 单元 | stream-progress 验收 32: 类别只看工具名 | test | — | 任意 |
| 26 | 你用 | （人工） | — | — | macOS |
