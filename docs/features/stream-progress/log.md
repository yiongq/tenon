# stream-progress · 记录

## 挑刺评审 · 2026-12-11 · 审过 5c25527

新上下文的 Opus agent 只拿到 spec、decisions 和相关的 02、04、05、06、presentation-r1 与渲染端代码。它附了小程序 `research/grouping-orders.mjs`，在仓库根目录跑 `node docs/features/stream-progress/research/grouping-orders.mjs`。程序把长度 1–5 的事件序列全部枚举一遍，约 17.7 万条，四条不变量里有三条破了。评审共报 12 条：8 条 major，2 条 minor，2 条建议，没有 blocker；另有 1 条是既有问题。主会话重跑了这个程序，并抽查了第 1、5、7、9 条的出处，都成立。

| # | 级别 | 问题 | 处置 |
|---|---|---|---|
| 1 | major | 同一组有两张回执时分不出各是哪一步，因为 presentation-r1 规定回执不重复对象 | 改：挂在组行下的回执第一行先写那一步的行句；在 Changes 里加上 presentation-r1 §拦截回执。owner 2026-12-11 同意（decisions.md「owner 原话」） |
| 2 | major | 组小结有改、删的数，结算行也有，同一个数出两遍；有些组的小结会是空的 | 改：组小结里改、删只写「改了文件」「删了文件」，不带数；补上「一项都没有」时写什么 |
| 3 | major | 跟在 AskUserQuestion 后面、同一批的调用不画，小结里也漏掉 | 改：提问答完后，同批的调用另成一组；步骤位给提问留特例；补验收 1 |
| 4 | major | 卡还没读回的那一小段时间里，outcome 为 null 的调用被算成「做成」 | 改：outcome 为 null 的调用不算结局，组保持进行中；删掉「只在 live 有」；补验收 5 |
| 5 | major | 连接器未授权、输入不合法、工具不可用被算成「没执行」；小结和行尾的「没做成」定义不一样 | 改：「未执行」只收括注里列举的来源，其余算没做成；05 的行尾标记改用同一个定义。05 改动的范围扩大，owner 2026-12-11 同意 |
| 6 | major | 「observed 回执挪进详情」这条没有依据，和同一节的说法自相矛盾 | 改：删掉这条（§回执挂在组行下、§对 04… 的改动、验收 10） |
| 7 | major | 等卡时停止并不会出失败卡 | 改：§答完以后 与验收 30 都改成「不出失败卡」 |
| 8 | major | Changes 页头漏了 02 例子、02 验收 20/36、presentation-r1 验收 4/7 | 改：页头和对端的 Changed by 补上，正文加两节；plan 第 3、5、6 步各记一行测试改动 |
| 9 | minor | 英文轮换词和参照产品的等待词重合了 3 个（另记） | 改：换掉其中 2 个 |
| 10 | minor | 插入的用户消息、结束原因为 null 的 error、startedAt 取哪个、跨暂停的秒数，这四处没写清 | 改：每处补一句规则 |
| 11 | minor | 验收 3、20、25、28 测不出东西或含糊 | 改：3 注入随机源和时钟；20 改成 e2e 查计算后的样式；25 按三种情形分别写期望；28 分有草稿、无草稿两种情形 |
| 12 | 建议 | 换卡防抖从卡读回时算起；卡内滚动时对象行可能被滚走 | 不改：卡内部的规则不动（「一直要成立的规矩」第 1 条），留给之后的「审批卡新机制」 |
| 既有 | — | 子任务卡的排队行，02 写的是读子会话，代码读的是父会话那一行 | 不改：记在这里；实现第 5 步时按代码现状核对，影子卡的个数照代码取数 |

spec-check 报「Changes 指的节『多卡』不存在」：节名「多卡、拒绝与取代」里的顿号被拆开了，这是检查脚本的误报，不改节名。

## 可测性试译 · 2026-12-11 · 审过 e802783

一个新的 Sonnet agent 只读 spec，不读代码和别的文档，把每条验收、每条规矩翻成测试骨架，交回 31 条要靠猜的地方。规矩 6、8 没有问题。

- 验收 1 · 「paused 以外的码」与参数化对象没说 · 改：写明按断开原因参数化（正文、提问、用户消息、error 带不带原因、done、paused 不断开）
- 验收 1 · 结束码全集、事件字段 · 不改：取自 02 §Run 结束 与契约，本 spec 有意引用
- 验收 2 · 没卡时分不清已派出与排队 · 改：当前动作取最后一批里排在最前、outcome 为 null 的那一步
- 验收 2 · 续跑后秒数从哪算 · 改：从新 Run 的 `runSince`；`startedAt` 注释补上「第一步在更早的 Run 里时为 null」
- 验收 2、3、6 · 秒数取整与「满 8 秒」 · 改：向下取整，≥ 8000 毫秒算满；分秒字样照 `lib/duration.ts`，不改
- 验收 6 · 多条思考的 N、思考还在写时 · 改：N 取各条之和，不足 1 秒写 1；还在写时组是进行中、写轮换词
- 验收 3 · 取词函数、重抽还是顺移、计时起点 · 改：`pickWord(prev, random)`，下标 `floor(random() × 16)`，撞上一个就重抽，计时从开始显示算，第二处显示不重置，预选词也不与上一个相同
- 验收 3 · 等待行与组行「同时显示」造不出来 · 改：改成「等待行消失、组行出现时词不变」
- 验收 3 · 不重复播报看哪里 · 改：这一行的 `aria-live` 区里没有内容变化；行不在 `aria-live` 区里
- 验收 4、5、32、规矩 9 · 工具名到类别、`own-output-read` 怎么标 · 不改：在 presentation-r1 §结算行 原表与代码里，本 spec 有意引用
- 验收 4 · 「交给子任务」排在哪 · 改：排在连接器之后；各类过去时句式照 presentation-r1 原表，不改
- 验收 4、5 · 类别名取哪些步骤、只有 `own-output-read` 时 · 改：类别名只取不是「做成」的步骤；只有做成的 `own-output-read` 时只写「读文件」、不接结局项
- 验收 4、5 · `SummaryItem` 的 key · 改：注释写明 outcome 的 key 是 `StepStatus` 字面量并给对应文字，done 和 category 的 key 是八个类别字面量
- 验收 5、规矩 4 · state、source、approval.outcome 全集 · 不改：在 02 原因码表与契约里
- 验收 29、30 · `cancelled-by-stop`、`superseded` 不在结局表里 · 改：`approval.outcome` 为这两个值的归「未执行」；验收 30 写明 N 含排队的，例为「2 步没执行」
- 验收 25、30 · 停止收尾句出在哪、英文文案 · 不改：照 02 与现有 locale
- 验收 7、8、19、24 · 外观词没有可断言的值 · 不改：实现时断 testid 或类名，颜色值照令牌；验收 26 人工看
- 验收 9、15、17 · 旧组件没有可认的标记 · 不改：实现时用旧组件现有的 testid 断「不存在」
- 验收 10、规矩 5 · 各回执的触发字段 · 不改：在 04、06 与 presentation-r1 §拦截回执
- 验收 11、规矩 7 · 事件与行的字段；规矩 7 含不含授权行 · 不改：字段在契约里；规矩 7 的例外以验收 11 为准
- 验收 12、规矩 2 · 「很长」的长度、看得见的判据、滚动区 · 改：2000 字符；按钮中心点 `elementFromPoint` 命中按钮；内容区为标题与按钮行之外
- 验收 13 · 屏读的 N、播报几条、「不可点」 · 改：整个影子区一条，N 是排队调用数，点了没反应
- 验收 14 · 恰好到点算不算、起点 · 改：≥ 即算数；起点照 02
- 验收 16 · 授权行的字样 · 不改：照 presentation-r1 §答完与拒绝 原塌行逐字
- 验收 18 · 附注条件与分隔 · 不改：在本 spec §结算行 与 05
- 验收 20 · 取哪个元素的计算样式 · 改：圆点元素取 `animation-name`，组容器取 `transition-duration`，每一项都是 0s
- 验收 21 · 查哪些键、大小写 · 改：只查本 spec 新加的键，不分大小写
- 验收 22、规矩 10 · 小结里没有放不可信文字的位置；输出转义 · 改：验收 22 去掉小结，写明详情的输入与输出同一规则
- 验收 23、规矩 1 · 「与改动前相同」的基准 · 不改：以现有测试的断言值不改为准，验收 23 已写
- 验收 27 · 横幅、提示的出现条件 · 不改：在 02 与 auto-tier；各自单独测
- 验收 28 · 第一张卡的焦点、superseded 在哪看见 · 改：第一张卡照 02 取默认焦点；superseded 看小结里那一步写「没执行」
- 验收 31 · 子任务卡怎么关联父调用 · 改：写明由 `anchorCallKey` 指到父会话那次 Agent 调用
- 规矩 3 · 范围 · 改：一个根会话，含子会话转上来的卡
- 规矩 11 · 路径白名单 · 改：改动只在 `apps/desktop/src/renderer/` 下（含两份 locale）

## 评审 · 2026-12-12 · 审过 484b585

新上下文的 Opus agent 对照 2026-12-12 的修订（一次一张、「没执行：」「失败：」前缀），看了 spec、02、presentation-r1 和渲染端、kernel 代码。首轮审 4fe6ee1，报 11 条，修正在 713fbf3；同一 agent 复核 713fbf3，11 条关闭、另报 2 条，修正在 df59e59；再单点核对 df59e59，通过。484b585 只补了修订记录一行的字，评审说明过不用再看。

结论：通过    只针对这次文档修订，不代表实现或验收通过
突变：0 个：只改文档，没有生产代码和测试可突变

| # | 级别 | 问题 | 处置 |
|---|---|---|---|
| 1 | blocker（流程） | ready 之后又记「自定」；「还有 N 步」和 owner 选的写法不同 | 改：问了 owner，定「写出还有几步」；两条「自定」删掉。只有被拦下、已停止、可能已执行的组写类别名是批 ready 时就有的，不另问 |
| 2 | major | 停止时没派发的步骤落进「已停止」，与验收 25、30 矛盾 | 改：`not-run` 加 `stopped`、`app-exit` 归未执行 |
| 3 | major | 验收 4 与单步组规则矛盾；带思考的单步组、单步的 `uncertain`、「撤不回」没写清 | 改：验收 4 换成两次调用；思考不影响算不算单步，有思考时点开是两行；`uncertain` 照 02 写「可能已执行」；单步收起行带两种标记 |
| 4 | major | 做到一半被取代的子任务写成「没执行」 | 改：`aborted` 加 `superseded` 归已停止，收口句也换 |
| 5 | major | 「第一步」会点名思考或做成的那一步 | 改：第一个未执行的那一步；验收 5 加一例 |
| 6 | major | 「给你看的一页」的例子与规则不符 | 改例子 |
| 7 | major | Changes 漏了 02 验收 36 末句、52、§暂停、转发、排队与期限、F6、§目标 ① 与 presentation-r1 验收 4 的拒绝一半 | 改：都列上，02 页头新增一行 `Changed by` |
| 8 | major | 「排队」引用的取数已被本 spec 删掉；规矩与提问的排队行冲突 | 改：在 §步骤组 写全定义，照代码 `queuedBehindCard` 取父会话那一批（取代 2026-12-11 记的「影子卡的个数照代码取数」）；规矩限定为等审批时 |
| 9 | minor | 用量上限、截断、服务出错时没开始的步骤写成「失败」 | 改：owner 定写「没执行」；崩溃照 2026-12-11 仍是没做成 |
| 10 | minor | 参数能冒充 Tenon 的计数，长命令会把计数挤走 | 改：参数单独成元素、字色不同、只截参数；验收 22 加两例 |
| 11 | minor | plan 第 5 步漏记 `approval.spec.ts` | 改 |
| 12 | major | 展开后那一行的收口句只看来源码，和组行说的结局对不上（复核带出） | 改：§展开 写明先看结局，`ToolRow` 替换文指到那里；验收 5 加三例 |
| 13 | minor | 连接器的显示名、工具原名不在单独的元素里（复核带出） | 改：一并算进去；验收 22 加一例 |

代码现状：结局 `uncertain` 的行今天只写来源码的收口句（如「已停止。」），没有照 02 写「可能已执行」，实现第 3 步时一并改正（`ToolRow.tsx` 的 `closureKey`）。

overview：本 spec 还没实现，`docs/architecture/overview.md` 等改 implemented 的那个 PR 再看。

## 实施 · 2026-12-12

第 2 步（纯函数），提交 4abe7af、6883d8a。先写用例、对着空壳跑：75 条全红。其中 9 条（按卡的答复定结局）那一次红在夹具字段写错，不是红在断言，改好夹具后没有再对空壳跑。实现后全绿，连同后补的共 79 条；受影响的 12 个测试文件 359 条全绿。全量测试没在本机跑，以 CI 为准。

- 测试改动：apps/desktop/test/renderer-thread-model.test.ts · 「maps text, thinking and tool requests in order…」「attaches the calls to the reply that asked for them…」与结算行一处夹具 · `ToolPart` 多了 `seenAt`，补上字段，断言没减
- 测试改动：apps/desktop/test/renderer-status-line.test.ts · `tool` 夹具 · 同上
- 测试改动：apps/desktop/test/renderer-end-card.test.ts · `read` 夹具 · 同上

## 评审 · 2026-12-12 · 审过 4abe7af

新上下文的 Opus agent 对照 spec 看了这次提交；用真 kernel 加脚本化 provider 跑出事件与存下的行，比了 live 与重画，子任务卡与提问用合成事件跑。

结论：通过    只针对第 2 步的纯函数，不代表界面或整份 spec 验收通过
突变：评审 40 个，存活 5 个：2 个是第 3、4 条，已补用例；另 3 个在可达输入上等价，或不影响显示（删文件不带数）。实现时另跑 26 个，先存活 2 个，补用例后全杀

| # | 级别 | 问题 | 处置 |
|---|---|---|---|
| 1 | minor | 一条回复里「调用、正文、调用」，或连着两个思考块，live 与重画分组不同，验收 11 没列为例外 | 交 owner：推荐写进例外，见 plan 的 Open |
| 2 | minor | Run 意外崩掉、没写收口时，组一直是进行中 | 交 owner：推荐算「可能已执行」，见 plan 的 Open |
| 3 | minor | 思考秒数的用例分不出向下取整和四舍五入 | 改：6883d8a |
| 4 | minor | 没有用例断同一条回复里两组的 `key` 不同 | 改：6883d8a |
| 5 | minor | `thoughtSeconds` 对没有思考的组返回 1 | 改：6883d8a，返回 null |
| 6 | 建议 | 两次调用之间发消息，小结会闪一下 | 不修：照 spec 字面没错；第 3 步看真画面，记在 plan 交接 |
| 7 | 建议 | 上翻载入后页首那一组的 `key` 会变 | 第 3 步处理，记在 plan 交接 |

overview：界面还没接上，`docs/architecture/overview.md` 等改 implemented 的那个 PR 再看。

单点核对：6883d8a · 第 3、4、5 条的修正：两个存活的突变现在都被杀，`thoughtSeconds` 只多了没有思考时返回 null，spec 只补注释和提交号，别的行为没变 · 通过

owner 回复：2026-12-12 「都按推荐」——评审第 1 条写进验收 11 的例外；第 2 条算「可能已执行」，代码与用例同一次提交。

## 评审 · 2026-12-13 · 审过 a23e2a38

2026-12-13 Tenon 的 git 历史改写过，上文的提交号是旧号，对应新号：5c25527 → b71a904e，e802783 → 8564644b，4fe6ee1 → de1f29d0，713fbf3 → b9899184，df59e59 → e7e37138，484b585 → ebc57aaf，4abe7af → d93419e1，6883d8a → 478394b4，66bc253 → 124edab3。旧号原样留着（本文件只往后追加），plan 与 spec 已换成新号（0ec1dcf6）。

上一次评审审过 d93419e1，之后 478394b4、124edab3 改了生产代码，所以对整条分支再做一次正式评审。先把 dev 合进分支（ca62df6e，没有冲突）。新上下文的 Opus agent 对照 spec 的 §接口、§步骤组与验收 1、4、5、6、11、32，审 `origin/dev...0ec1dcf6`，重点是 124edab3；修正在 a23e2a38，同一 agent 复核通过。

结论：通过    只针对第 2 步的纯函数，不代表界面或整份 spec 验收通过
突变：评审 40 个，存活 7 个：M1、M38、M9 是下面第 1、2 条，修正后都被杀；M11、M20、M39 在可达输入上等价；M32 是已处置的「删文件不带数」。复核另加 2 个，都被杀

| # | 级别 | 问题 | 处置 |
|---|---|---|---|
| 1 | major | 124edab3 起 `stateOf` 只看在跑的步骤：重画时一条回复里两次调用之间夹着正文和思考，后一组只剩排队的步骤，被算成做完，排队的那步进了小结（违反 §组的状态、验收 5）。live 碰不到 | 改：a23e2a38，排队的步骤也算进行中；先写复现用例，对旧代码红 |
| 2 | major | 124edab3 的判断只测了一个 Run：前一轮正常结束、后一轮中断（M1），中断后「继续」又停在别的卡上（M38），留下的那步会一直在跑 | 改：a23e2a38 补两条用例，两个突变都被杀 |

第 3 步要记住的三点（评审提的，已写进 plan 交接）：`uncertain` 现在也会出现在 outcome 为 null 的步骤上，行要看 `step.status`；`soleCall` 把排队的步骤也算进调用数；重画时中断留下的那步又是在跑（验收 11 的例外），kernel 写下崩溃收口之前重开会话会一直转。

spec-check 另报的「敏感词『变现』」是误报：第 118 行的原文是「突变现在」。

overview：界面还没接上，`docs/architecture/overview.md` 等改 implemented 的那个 PR 再看。

## 实施 · 2026-12-13

第 3 步，片 1（store 与思考块的位置）。先写用例、对着旧代码跑红，再改。

- spec §接口 写「`answered` 的条目加 `host`」；`answered` 那一条在调用自己的 outcome 到时就删（主机也跟着没了），所以主机记在快照另一张表 `answeredHosts`，按同一个 key，outcome 到了也不删。只是内部字段放在哪，不进契约，spec 修订记录记一行
- 思考块按它在 assistant-ui 保留下来的内容里排第几个查组 key（`TurnCustom.thinkingKeys`、`thinkingKeyAt`），不按文字找；用例过真转换，前面有空白思考与空白正文、两块思考文字相同
- 测试改动：apps/desktop/test/renderer-to-thread-messages.test.ts · 「carries each thinking block’s timing in order, and null timings for a replayed one」 · `custom` 多了 `thinkingKeys`，期望值补上这个字段，断言没减

第 3 步，片 2、片 3（325b3b5a、4db00d1e、fa5095ed）：

- 片 2：`lib/step-words.ts` 把小结与行句变成字，参数、连接器显示名、工具原名各成一段（`sentencePieces` 用行自己的 `toolSentence`，值换成占位再切开，字不会和行走样）；文案键 `step.*` 两份 locale 加齐。用例 `renderer-step-words.test.ts` 24 条，先红后绿
- 设计系统有 `t-fill-warning`（只画「在等你」的点和边），应用的令牌表没誊进来；照设计系统的值补进 `tokens.css` 三块、`theme.css` 与 `docs/ux/tokens.md`，令牌测试过
- 思考步骤带自己的 key（`消息 id:下标`，和以它开头的组同一写法），行的开合按它记；转换用例补一条存盘里两段思考相邻的（live 的 delta 会并成一段，只有重画会相邻），第二段的位置不是组 key，那一位不画
- 开合状态 `lib/step-open.ts`：放在消息流之上，按组里任一步的 key 记，上翻换了组 key 仍开着；开组时每行都收着；一次一行。用例 7 条
- 组件 `StepGroup.tsx`（上层状态、两个步骤位、组行、卡）与 `StepRow.tsx`（工具行、思考行、回执）；`ToolRow.tsx` 只剩 AskUserQuestion 那条路径，抽出 `ToolDetails`、`ReloginButton` 共用；`StatusLine` 在有组进行中或等你时不画。用例 `renderer-step-group.test.ts` 15 条（验收 2、7、8、9、10、17、22、24 的静态部分与只有一个调用的组）
- 参数段用纯文本加 `title`，不用 `PathText`：`PathText` 把路径拆成可换行的块，截断时出不来省略号；设计系统 ToolRow 写「放不下用省略号，指上去读到全名」
- 没做、留给后面的：轮换词先用固定的「思考中…」（第 4、7 步）；审批的排队行仍在卡下（第 5 步删，验收 24「不写个数」那半条不勾）；回执「已放行」仍是回执组件自己的状态，组开合不卸载所以不丢，上翻载入更早一页让组换到别的消息里重挂时会丢（记进 plan 的 Open）；`renderer-tool-row`、`renderer-presentation-fit`、`renderer-sandbox`、`renderer-06-receipts` 里直接画 `ToolRow` 的用例，测的是现在只给 AskUserQuestion 用的那条路径，要挪到组里的行上再算覆盖；没对照原型看真画面（「需要你处理」原型是带淡底的小签，这里先是点加琥珀字），跨消息的组后面那条消息只剩空壳，留没留空隙也没看

第 3 步片 4（e2e，没在本机跑，靠 CI）：选择器按组的状态改，加了 `e2e/helpers/steps.ts`（开组、开一行、读答复行）。改弱或改了意思的断言：

- 测试改动：e2e/thinking.spec.ts · 「a thinking block shows its first sentence…」「each thinking block of a reply shows its own time」 · 收起的思考不出首句、进行中不带秒数（§步骤组「思考行」，轮换词归第 4 步），改断组行与展开后的「思考了 N 秒」和正文
- 测试改动：e2e/approval.spec.ts · 验收 1 · 卡不再画在锚定的那一行里，改断卡在组里、锚定那行 `data-status=waiting`；第 5 步卡挪到输入框上方时再改
- 测试改动：e2e/approval.spec.ts · 旧 21，e2e/queue.spec.ts · 「while a card waits, Cmd/Ctrl+Enter…」 · 只有一个调用的组未执行时写「没执行：<行句>」、不带收口句（§步骤组「做完」），「你发了新消息」那句原因不再出现
- 测试改动：e2e/approval.spec.ts · 「a denied card is the only feedback: no closure line (live)」 · 同上，没有收口句是规定，不再经拒绝逻辑判出来
- 测试改动：e2e/recovery.spec.ts · 「the stop button of a resumable session」 · `not-run` 加 `stopped` 写「未执行」（§步骤组「展开」），不再是「已停止。」；另加组小结一条
- 测试改动：e2e/message-craft.spec.ts · 状态行两条 · 进行中的组行取代「正在干活」状态行，秒数满 8 秒才出（验收 2）；思考正文左边那条竖线没了，改断展开框的边
- 测试改动：e2e/tools.spec.ts · 撤不回标记 · › 紧跟在字后面（设计系统 ToolRow），不再顶到行尾，改断 › 是行里最后一个、不出行
- 测试改动：e2e/ux-craft.spec.ts · 节奏与路径折行两条 · 两步不再分在两条消息里，改断同一组里行距相等、不超过 24px（这个数是改测试时定的，spec 没给）；行句改成省略号截断，路径折行改在展开后的输入里查
- 测试改动：e2e/text-fit-02-rest.spec.ts · 状态行一条 · 量组行与在跑那一行的动词段，不再量带秒数的思考标签与状态行
- 测试改动：e2e/live-provider.spec.ts · `allowCard` · 答复行挪进详情，改等卡消失（不在 CI 跑）
- 改测试时假设、要 CI 证实的：run-end 步数上限后续跑的调用另成一组；recovery 停止后组小结的写法；text-fit-r1 的 15 个调用同一组；sandbox 提权重跑的两步同一组


第 3 步 PR #152 第一轮 CI（e2e 第 1、4 片红，spec-check 因第 1 片没出 inventory 跟着红；其余 15 处假设在第 2、3、5 片过了）：

- 组件的错：同批两个调用、后一个排队时，画出来的只有一步，组被当成单步组画成单独一行；轮到后一个（或它出卡）又变回组行加框。形状来回换，行的开合（单步组按组记、组里按行记）跟着丢。改成和 `soleCall` 一样连排队的一起数，同批的调用从头到尾是一组。复现用例 `renderer-step-group.test.ts`「keeps a batch with a queued call a group…」，对着旧代码跑红
- 测试的错：text-fit-02 开着两个会话，`waitingApproval` 取到的是会话 A 那张卡，页面上是会话 B，按它的 callKey 找不到行；改取本会话最后一行（同文件后两处的写法）
- `openStepGroups` 先等线程画出一组再点，免得在组出来之前什么都不开；chat-polish 那条另等组行出来（流式时前一个调用会先单独画一下）
- 测试改动：e2e/text-fit-02.spec.ts · presentation-r1 验收 5 · 按 callKey 找行改成取最后一行，断言没减
- 测试改动：e2e/text-fit-r1.spec.ts · 连接器四个调用那条与「edit」那段 · 答复行挪进各行详情、一次只开一行（§步骤组「展开」），「3 条答复行同时在」的计数断言改成逐行打开再量，每行仍量单行不截；补记，第一轮漏写

第 3 步收尾（片 5）：

- Open「回执的已放行状态」定为做：组由第一步的位置画，上翻载入更早一页时组挪到别的消息里重挂，回执组件自己的状态会回到「允许这一次」（再点一次服务端答「已放行过」，不出错，但画面退回去了；旧的按调用画的行没有这个问题，是分组带进来的）。放行结果提到消息流之上（`components/thread/receipt-states.tsx` 的 `ReceiptStatesProvider`，挂在 `StepGroupsProvider` 里），按「种类:callKey」与放行对象记；没有 provider 时照旧是组件自己的状态。重新登录的「进行中 / 出错」是一闪而过的，不提。用例 `renderer-step-group.test.ts`「draws a release done before the group moved…」，旧代码读不到这份状态，会画成「允许这一次」
- 测试改动：apps/desktop/test/renderer-06-receipts.test.ts · 06 验收 20、26 · 这两条把组件当函数调用，React 渲染之外拿不到 context，改为 mock `receipt-states` 的 `useReleaseState`，状态仍由测试给，断言没动
- 「需要你处理」组行照原型画：环形圆点（`t-fill-warning` 点外一圈页面底色、再一圈 `t-fill-warning`），字在淡琥珀底的小签里（`t-fill-warning` 透明度 16%，写作 `bg-fill-warning/16`，`t-text-warning` 字）。spec 只写「琥珀色圆点 +「需要你处理 ›」」，原型的画法不和它冲突。设计系统的 NeedsYou 是往上翻时浮出的提醒胶囊，不是这一行，不套用
- 看真画面：不在本机起 Electron，在 chat-polish（进行中、展开一行、做完）与 text-fit-02（等你处理，两种语言）里把截图挂进报告（`attachShot`，只挂不比对，不挡门禁），CI 跑完下载对照原型 3.3–3.9、4.1
- 四个还在测 `ToolRow` 的单测文件：`renderer-tool-row`（14 条用 `renderRow` 的，改为按 `stepGroupsOf` 算出的步骤状态画单步组或两步组）、`renderer-presentation-fit`（1 条）、`renderer-sandbox`（1 条，另把 `useState` 的模拟换成模拟 `receipt-states`）改画组里的行；`renderer-06-receipts` 只画回执组件，不用挪。AskUserQuestion 那条仍画 `ToolRow`。`toolMarker` 的注释补一句：组里的行「没做成」看结局，它在那里只挡掉失败调用的「撤不回」
- 测试改动：apps/desktop/test/renderer-tool-row.test.ts · presentation-r1 验收 4 / 不变量 3 与「linked workspace 的 Write」 · 答复行挪进行的详情（§答完以后），先展开那一行再断言，断言没减
- 测试改动：apps/desktop/test/renderer-tool-row.test.ts · presentation-r1 验收 4「a denied card is the only feedback」 · 单步组被拒写「没执行：<行句>」、不带收口句（§步骤组「做完」），原断言挪到两步组里的那一行上验，单步的写法另断
- 测试改动：apps/desktop/test/renderer-tool-row.test.ts · 同一条里「后面的调用写未执行」那段 · 单步组的未执行行没有收口句，改在两步组里断收口句「未执行」
- 测试改动：apps/desktop/test/renderer-tool-row.test.ts · 05 验收 47 · 红字按 `step.status`（§步骤组「一步的结局」「只带 observed 违规的沙箱回执不改结局」），「回执压掉标记」只对被拦下的调用成立，改用 `source: 'sandbox'` 断；另加一条：只带回执而失败的仍写「没做成」
- 测试改动：apps/desktop/test/renderer-tool-row.test.ts · presentation-r1 验收 5（四种拦截码与 sandbox） · 回执挂在组行下（§步骤组「回执挂在组行下」），改画收着的单步组再断回执，断言内容没变
- 测试改动：apps/desktop/test/renderer-sandbox.test.ts、renderer-presentation-fit.test.ts · 画 `ToolRow` 的各 1 条 · 改画组，断言原样

## 评审 · 2026-12-14 · 审过 171f7ec8
结论：不通过    评审：对照 spec（Opus）、安全（Opus）、突变（Opus），汇总评审 Opus 5.5（claude-opus-5-5）；增量：只看 a23e2a38..171f7ec8；不开自动合并：结论不通过，有处置写「交 owner」的 blocker，本仓库 PR 由 owner 合并
突变：三个视角共出 69 个（对照 spec M41–M60 20 个，安全 M61–M78 18 个，突变 M81–M112 31 个；视角之间有不少是同一改法），test 门禁首跑存活：对照 spec 18 个、安全 13 个、突变 23 个；其中判等价的 6 个（M52 没登记、M67、M89、M103、M106、M107），读 e2e 断言判会被 e2e 拦的 13 个（没实跑）；其余存活的作者还没补测试，见下面各条；登记 67 块（M52、M74、M93 没登记），编号没有撞，不改号
发现：
- [blocker] 一条思考加一个工具调用的组，收起行漏写结局和「撤不回」（对照 spec、安全、突变三个视角都报了；突变视角的说法是「收起行没测到」）。对照 spec：违反 §步骤组「做完」：只有一个工具调用的组「有没有思考都算」，被拦下、已停止的行句后要带收口句，行尾「撤不回」也在（验收 6）；出问题的代码：`StepGroup.tsx` 的 `donePieces` 对单步组只在 not-run 和 uncertain 时加字，`GroupLine` 只给 failed 加红字。安全：§步骤组「做完」写明「只有一个工具调用的组（有没有思考都算）」：被拦下、已停止的照旧带收口句或回执，行尾的「撤不回」也在；但 `StepGroup.tsx` → `GroupLine` / `donePieces` 在有思考时只出那一步的行句，不出收口句、也不出撤不回标记，`tool-effect-marker` 为 0；只有没思考、单独画成一行的调用才对。突变（验收 6、17）：M91 删掉 `donePieces` 里 `not-run` 那个分支，收起行只剩「运行 pnpm test」，「没执行：」漏了；M92 行尾红字退回旧的「completed 且 isError」定义；这两个分支只有「思考加一个调用」的组走得到，而 renderer-step-group 的单步组用例都没带思考。定级：三个视角都指向定级表 blocker 行「小结把没做成、被拦下、已停止、未执行、可能已执行写成做成或漏写」，按这一行定 blocker（对照 spec、安全定 blocker，突变按存活突变的底线定 major）；对照 spec 与安全都注明：若 owner 认为这一行不算「小结」，按「违反验收 6、§做完」降为 major；安全另注：漏画撤不回违反验收 6，至少 major · 证据：对照 spec 的复现探针（renderer-step-group.test.ts 的夹具）：[思考 2 秒, Bash `aborted`+`stopped`] 收起文字是「运行 pnpm test」，同一调用单独成组时是「运行 pnpm test已停止。」；[思考, 撤不回的 Bash] 收起是「运行了 curl -X POST x」，没有 `tool-effect-marker`，单独成组时有；M60（把红字去掉）也存活，说明这条路径没有测试。安全的失败探针（在 `renderer-step-group.test.ts` 末尾追加，用它的 `group`、`thought`、`call`、`view`、`draw`、`text`、`count`）：`draw(group('done',[thought('m1:0',2), call('a','stopped','pnpm test', view({state:'aborted',source:'stopped',isError:true}))]))` 的文字实得「运行 pnpm test」，去掉思考后实得「运行 pnpm test已停止。」；换成被取代的子任务 Agent 调用（`aborted` 加 `superseded`），实得「把子任务交给 agent：look」，没有「已停止」；一个 `reversibility:'irreversible'` 的完成调用带思考时标记数为 0，单独一行时为 1；存活突变 M64、M65、M66：这条路径上「没执行：」、「可能已执行」和行尾红字三个分支都没有测试覆盖。突变：M91 真全量存活，M92 在 59 文件里存活 · 交 owner（对照 spec 原写「交 owner。验收 6 不在本段列出的验收里，但这段代码是本段新写的」；安全原写「应修，由作者修」；突变原写「待处置：补「思考 + 被拒命令」「思考 + 超时」两例」）
- [major] 验收 15、19、25、31 没有用例点名（CI trace 警告）（对照 spec、安全、突变三个视角都报了）。对照 spec：验收矩阵里写的用例名，比如「stream-progress 验收 15: 答完卡消失」，在仓库里都不存在；验收 19 完全没有测试：没有一条测试在组行或步骤行上按 Tab、Enter、Space，也没有查焦点看得见，e2e 只用 `.focus()`，所以 M58（`tabIndex={-1}`）在单元和 e2e 都存活；验收 15：行收着时没有断言「没有塌行」，M51 存活；验收 25、31：行为已由别的名字覆盖（recovery.spec、subagent.spec 第 109 行、step-groups 单元的验收 5），只差点名。安全：第 3 步范围内的验收 15、19、25、31 没有任何测试点名。突变：验收 19 键盘开合没有任何测试，依据定级表 major「键盘到不了组或行」；另在建议里写：验收 15、31 没有点名 stream-progress 的测试，实际靠 approval.spec 的卡消失断言、subagent.spec 的答复行和 presentation-r1 单测覆盖（M101 被杀），验收矩阵里第 15、19、25、31 条写的测试名在仓库里不存在，另外验收 2 矩阵的门禁写的是 `test`，但「不出状态行」那一半只有 e2e 在测（M90）。定级：对照 spec、安全定 major，突变的验收 19 定 major、点名那一半定建议；验收 19 按定级表 major 行「键盘到不了组或行」，点名缺失表里没有对应的行，取两边里高的 major · 证据：对照 spec：M58、M51 存活；安全：CI 的 spec-check 日志「警 trace … 验收 3、12、13、14、15、18、19、20、21、23、25、27、28、29、30、31 没有用例点名」，对测试和 e2e 的 grep 结果一致；突变：M102 把组行的 `onClick` 改成 `onMouseDown`，Enter 和 Space 就开合不了，真全量存活，e2e 只对组行做 `.focus()` 再按 Tab，从没在组行或步骤行上按 Enter 或 Space · 待处置：对照 spec 原写「补测试、补点名」；安全原写「应补测试点名」；突变原写「补 e2e，在组行和步骤行上各按一次 Enter、一次 Space」
- [major] 展开后各行的收口句分支没有测试（对照 spec、安全、突变三个视角都报了；对照 spec 的一条建议并入）。对照 spec：M56：删掉 `closureKeyOf` 的 uncertain 分支，多步组里那一行就不再写「可能已执行」，违反验收 5「展开后每一行的收口句与组行说的结局一致（uncertain 一例）」，也涉及验收 25，单元和 e2e 都存活；建议：M59：被取代的子任务那次 Agent 调用写「已停止。」的分支没有测试（验收 29，后续步骤）。安全：去掉 `uncertain` 那一条（M76），那一行就不写「可能已执行」；去掉被取代子任务写「已停止」的那一条（M78），那一行就改说「没执行：你发了新消息」一类，而 spec 要求写「已停止。」；去掉 `not-run` 加 `stopped` 写「未执行」的那一条（M77），那一行就说「已停止」；三个都在全量单元下存活，M76、M78 在 e2e 里也找不到断言；违反验收 5、25、29 里「行的收口句与组行一致」。突变：验收 25，展开后各行的收口句没测到：M99：`not-run` 加 `app-exit` 的行写「Tenon 关闭时停下了。」，组行却写「没执行」；M100：多步组里 `uncertain` 加 `stopped` 的行写「已停止。」，组行写「可能已执行」；现有测试只测了单独一步的 `uncertain`，走的是 `alone` 分支，不出收口句。定级：按定级表 major 行「小结数字与展开的行对不上」定 major（安全、突变引的就是这一行；对照 spec 的 M59 那条原定建议） · 证据：M56、M76、M100 是同一改法，对照 spec 称单元和 e2e 都存活，安全称全量单元存活，突变称真全量存活；M77、M78 全量单元存活（安全）；M59 与 M78 是同一改法；M99 真全量存活（突变） · 待处置：对照 spec 原写「补用例」；安全原写「应补测试」；突变原写「在多步组里补这两种行的收口句断言」
- [major] 存活的突变让验收 2 不再成立，验收 2 的进行中行有 4 处没测到（对照 spec、突变两个视角报的，定级相同）。对照 spec：三个都是正常改代码会写出来的，e2e 也拦不住：M41：8000 毫秒边界写成 `<=`，正好 8 秒时不出秒数（spec：≥8000 毫秒算满 8 秒）；M42：startedAt 和 runSince 先后写反，测试里 runSince 恒为 null，所以拦不住；M43：一步在跑、后面一步排队时，组行写「思考中…」而不是当前动作。突变（依据定级底线，违反验收）：M96：秒数起点先取 `runSince`，一个 Run 里的第二组会从 Run 开始算起；M108：在跑的一步后面跟着排队步骤时，组行写轮换词，不写当前动作；M82：失败之后下一步已经做成，组行仍写「失败：」；M81：已用正好 8000 ms 时不出秒数 · 证据：M41 与 M81、M42 与 M96、M43 与 M108 是同一改法；M82、M96、M108 真全量存活，M81 在 59 文件里存活；e2e message-craft 只用单步组、用正则等秒数出现，抓不到这几处 · 待处置：对照 spec 原写「补用例」；突变原写「补参数化单测，覆盖「startedAt 和 runSince 不同」「[在跑, 排队]」「[失败, 做成, 思考]」「恰好 8000 ms」」
- [major] 验收 7 的参数段颜色与行间分隔线没有断言（对照 spec、突变两个视角报的）。对照 spec：M45：参数段改成和前缀同色仍全绿，违反一直要成立的规矩「小结里…字色不同」和验收 7「动词与对象两种颜色」，测试的正则 `class="min-w-0 truncate[^"]*"` 没断颜色。突变：验收 7 的「行间分隔线」「动词与对象两种颜色」都没有断言，按定级表这类观感问题只算建议，但它写进了验收，按底线是 major。定级：定级表「建议：间距、颜色、动画节奏等观感」一行对得上，但这两样写进了验收 7 和规矩，按底线「违反验收或规矩至少 major」定 major；对照 spec 另在建议里把 M46（行间分隔线）算观感，见下面 M51、M46 那条 · 证据：M45 与 M85 是同一改法，对照 spec 跑全绿，突变在 59 文件里存活；M84 删掉行间的 `border-t` 在 59 文件里存活；e2e ux-craft 只量行距 · 待处置：对照 spec 原写「补断言」；突变原写「在单测或 e2e 里断这两样的 class 或计算后的样式」
- [major] 验收 24 的单测是空心的（对照 spec、突变两个视角报的）。对照 spec（建议）：验收 24 的单元断言 `not.toContain('rm -rf dist')` 是空心的，只因为 mock 的 `model.turns: []`，`QueuedRows` 返回 null 才成立；GroupCard 仍在卡下画「排队中」行，e2e（approval/write-card/subagent）也在断言它存在，这属第 5 步范围，第 5 步要同时改掉这个夹具。突变：renderer-step-group「draws no row for a queued call, open or closed, and the card once」里，mock 的快照 `model.turns` 是 `[]`，所以卡下面的 `QueuedRows` 永远画不出来，`not.toContain('rm -rf dist')` 怎么改都过；真应用里卡下面照样画出排队行。定级：对照 spec 定建议，突变定 major；表里没有对应的行，取两边里高的 major · 证据：对照 spec：把 turns 填上之后，这条断言失败，实际画面是「需要你处理运行 rm -rf buildrm -rf dist排队中…」；突变：e2e approval.spec「the batch’s later call waits as a queued row under the card」断言排队行存在，CI 是绿的 · 交 owner 定，卡下的「排队中」行算不算第 3 步「不画成行」的范围；如果归第 5 步，这条单测就不该声称已经做到
- [major] 违反 spec 一直要成立的规矩「改动只在 `apps/desktop/src/renderer/` 下（含两份 locale）」（对照 spec、突变两个视角报的，定级相同）。对照 spec：这个令牌设计系统里本来就有，实质没问题，是规矩字面要么放宽要么点名例外。突变：这两个文件都在 renderer 目录外；这个令牌在设计系统导出 `docs/ux/design-system/tokens.css` 里本来就有，内容没问题，是字面越界 · 证据：本段改了 `apps/desktop/src/styles/tokens.css`、`apps/desktop/src/styles/theme.css`（加 `--t-fill-warning`），还有 `docs/ux/tokens.md` · 交 owner（对照 spec 原写「交 owner」；突变原写「交 owner，改规矩的措辞，或者确认这样可以」）
- [major] 验收 16「网址接卡上的主机」只测到了 store；快照新加的 `answeredHosts` 对显示没有任何影响（安全、突变两个视角报的同一处，结论相反，都定 major）。安全：删掉 `StepRow.tsx` 传给 `AnsweredRow` 的 `host`（M70）后，全量单元全绿：渲染测试把 `answeredHosts` 一律模拟成空 Map，`session-store.test.ts` 只断言 store 里存了；按定级表 major「授权信息在详情里缺项」。突变（问题 D）：M89（不把它传给 `AnsweredRow`）和 M103（改用 `callKey` 当键）都是等价突变；它是实现中以「澄清 · 行为不变」写进 spec §接口的新快照字段，但哪条验收都没要求它；dev 上 `ToolRow` 已经有同样多余的本地 state。对照 spec 也把 M52 判为在可达输入上等价（卡上的 `facts.host` 由 kernel 的 `hostOfUrl(url)` 得出，和渲染端从网址算出的结果相同），没登记。M70 与 M89 是同一改法：安全判存活、缺测试，突变判等价、字段多余，汇总不裁定 · 证据：安全：存活突变 M70；突变：kernel `reversibility.ts` 里 `facts.host` 是 `hostOfUrl(args.url)`，`batch.ts` 里卡的 `target.url` 就是 `input.url`，渲染端兜底用的 `hostOfUrl(target.url)` 对任何合法 URL 算出同一个主机 · 交 owner（安全原写「应补测试」；突变原写「交 owner，或者删掉」）
- [major] 一个调用单独等卡时，组行不是「需要你处理」。去掉单步分支里的 `group.state !== 'waiting'`（M61）后，那一行写「运行 X」，没有琥珀圆点，但卡还在。验收 1 里「[AskUserQuestion, 命令] 答完后命令另成一组，出卡时是需要你处理」正是这种单步组。e2e 只在两步组上断言了 `needsYou`（安全视角报的）。对照 spec 把同一改法 M54 列在「单元存活、e2e 会红」的建议里（approval.spec「stale-card」对单步组的 `step-group-line` 调 focus），和安全对 e2e 的判断相反，两边都没实跑 e2e。定级：安全定 major，对照 spec 那条是建议；表里没有对应的行，取两边里高的 major · 证据：存活突变 M61（与 M54 是同一改法） · 待处置：安全原写「应补测试」
- [major] 验收 10 只测了组做完的状态。改成只在做完时画回执（M75）后，测试仍全绿。组在进行中或等卡时被拦的回执就不显示了，按定级表 blocker 行「带按钮的回执…看不见」。单元只覆盖了做完的组和无按钮的 policy 回执；inspector-release.spec 在等卡的组上只断言 `blocked-receipt` 个数为 0（安全视角报的） · 证据：存活突变 M75 · 待处置：安全原写「应补测试」
- [major] 验收 22 要求「输入与输出同一规则」，但工具输出里的控制字符没有转义。`ToolRow.tsx` → `ToolDetails` 只给 Agent 的输出套了 `visible()`，其余工具的 `outcome.output` 原样交给 `ClampedPre`。这段代码在 dev 14879c9 上一样，但验收 22 是这一步的验收，所以按本次发现报，不归既有问题。不是「当标记或链接渲染」，按「违反验收」底线定 major（安全视角报的） · 证据：探针，展开一行，输出为 `'ok ‮txt.exe'`，HTML 里有原始的 U+202E，没有 `\u{202E}`；双向控制字符能把文件名倒着显示，伪装成别的东西 · 待处置：安全原写「应修」
- [major] 验收 22「计数总看得见」只测了片段的 class，没测外层，依据定级底线（突变视角报的） · 证据：M86 去掉 `step-group-summary` 外层 span 的 `min-w-0`，参数段就截不动，计数会被挤出去；真全量存活，也没有 e2e 去量组小结的宽度 · 待处置：补一条 e2e，用 2000 字符的命令，量计数在可见区内
- [建议] 去掉 `ReceiptStatesProvider` 的突变存活（对照 spec、突变两个视角报的，都定建议）。对照 spec：M50：去掉 `ReceiptStatesProvider` 在所有测试下都存活；单步被拦、点了「允许这一次」，组随后长成多步（或上方加载了更早的消息）时，「已放行」会丢；验收原文没写这个场景，所以只算建议。突变：M88：去掉 `ReceiptStatesProvider` 后在 59 文件里存活；它的测试直接注入 `ReceiptStatesContext`，没走 `StepGroupsProvider` 的接线；会出问题的场景：单步组被沙箱拦下、点过放行，之后组又长出新步骤，回执重新挂载，按钮又回来了；验收原文没写这种情形 · 证据：存活突变 M50（与 M88 是同一改法） · 不修：只算建议
- [建议] 单元测试没覆盖「重新登录」按钮挂在组行下：删掉 `StepReceipts` 里的 `loginServerId` 条件（M63），全量单元全绿，只有 e2e 的 connector-oauth.spec 会拦（推断）（安全视角报的；对照 spec 的 M49、突变的 M87 是同一改法，也判 e2e 会拦） · 证据：存活突变 M63 · 不修：只算建议
- [建议] M47：「一次一行」的单元测试是后开上面那行，所以一个不收起别行的 `toggleRow` 能过。e2e text-fit-r1 自上而下开三行，会红。建议补一条自上而下的单元用例（对照 spec 视角报的；突变的 M83 是同一改法，读 approval.spec 判 e2e 会拦） · 证据：存活突变 M47 · 不修：只算建议
- [建议] M44、M49、M54、M55、M57 在单元存活、e2e 会红；验收矩阵把它们的层写成「集成/test」，与实际不符（对照 spec 视角报的；M54 与安全的 M61 是同一改法，安全判 e2e 拦不住，见上面单调用等卡一条；M55 与 M77 是同一改法，并入收口句一条；M44 与突变的 M90 是同一改法） · 证据：对照 spec 静态读 e2e：M44 message-craft `expect(line).toHaveCount(0)`；M49 connector-oauth、text-fit-03 断言 `tool-relogin` 可见；M54 approval.spec「stale-card」对单步组的 `step-group-line` 调 focus；M55 recovery.spec 断言收口句是「Not run」；M57 subagent.spec 点 `approval-change-toggle` · 不修：只算建议
- [建议] M51 是凑出来的写法，M46（行间分隔线）只是观感问题，都只算建议（对照 spec 视角报的；M46 与突变的 M84 相近，分隔线已并入验收 7 那条按底线定 major） · 证据：存活突变 M51、M46 · 不修：只算建议
- [建议] 沙箱回执「已放行」状态的作用域缺测试：把作用域写成常量 `'sandbox'`（M68）后相关测试全绿，几个调用的「在沙箱外重跑」会共用同一个状态。这是构造出来的写法（安全视角报的） · 证据：M68 相关测试存活 · 不修：只算建议
- [建议] M112：思考行不足 1 秒时写「思考了 0 秒」，在 59 文件里存活。和组那一级「不足 1 秒写 1」不一致（突变视角报的） · 证据：存活突变 M112 · 不修：只算建议
- [建议] M111：`GroupCard` 给子任务卡传了父会话的 `input`，在 59 文件里存活。卡内容归验收 23 和第 5 步；dev 的 `ToolRow` 是同一写法，突变视角没在 dev 上实跑（突变视角报的） · 证据：存活突变 M111 · 不修：只算建议
- [建议] e2e ux-craft 把行距从「正好 8px」放宽到「0 到 24px、两处相等」，24 这个数 spec 里没有，作者自己也说了。可以收紧成行距为 0、并且分隔线在（突变视角报的） · 无证据 · 不修：只算建议

突变块（三个视角原样追加）：

### 突变 M41 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
if (since === null || now - since < SHOW_SECONDS_FROM_MS) return null
```
改成：
```
if (since === null || now - since <= SHOW_SECONDS_FROM_MS) return null
```

### 突变 M42 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
const since = props.group.startedAt ?? runSince
```
改成：
```
const since = runSince ?? props.group.startedAt
```

### 突变 M43 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
if (step.status !== 'running' && step.status !== 'queued') break
```
改成：
```
if (step.status !== 'running') break
```

### 突变 M44 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StatusLine.tsx
原文：
```
  if (groups.some((group) => group.state !== 'done')) return null
```
改成：
```
```

### 突变 M45 · stream-progress 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
            className="min-w-0 truncate text-text-primary"
```
改成：
```
            className="min-w-0 truncate text-text-muted"
```

### 突变 M46 · stream-progress 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
index > 0 && 'border-t border-border-subtle',
```
改成：
```
index > 0 && 'border-border-subtle',
```

### 突变 M47 · stream-progress 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/step-open.ts
原文：
```
  const was = state.rows.has(row)
  const rows = new Set([...state.rows].filter((key) => !keys.has(key)))
```
改成：
```
  const was = state.rows.has(row)
  const rows = new Set([...state.rows].filter((key) => key !== row))
```

### 突变 M48 · stream-progress 验收 9 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/to-thread-messages.ts
测试：apps/desktop/test/renderer-to-thread-messages.test.ts
原文：
```
const place = content.slice(0, index).filter((part) => part.type === 'reasoning').length
```
改成：
```
const place = content.slice(0, index + 1).filter((part) => part.type === 'reasoning').length
```

### 突变 M49 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
if (outcome.sandbox === undefined && !blocked && !effect?.loginServerId) return []
```
改成：
```
if (outcome.sandbox === undefined && !blocked) return []
```

### 突变 M50 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
<ReceiptStatesProvider>{props.children}</ReceiptStatesProvider>
```
改成：
```
{props.children}
```

### 突变 M51 · stream-progress 验收 15 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
      {props.open ? (
        <div className="unfold">
```
改成：
```
      {props.open || answered !== null ? (
        <div className="unfold">
```

### 突变 M53 · stream-progress 验收 17 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
    if (answered?.outcome === 'denied') return null
```
改成：
```
```

### 突变 M54 · stream-progress 验收 24 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
if (group.steps.length === 1 && calls.length === 1 && group.state !== 'waiting') {
```
改成：
```
if (group.steps.length === 1 && calls.length === 1) {
```

### 突变 M55 · stream-progress 验收 25 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
  if (step.status === 'not-run' && (outcome.source === 'stopped' || outcome.source === 'app-exit'))
    return 'confirm.notRun'
```
改成：
```
```

### 突变 M56 · stream-progress 验收 5 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
  if (step.status === 'uncertain') return 'step.uncertain'
```
改成：
```
```

### 突变 M57 · stream-progress 验收 31 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
toolName={own ? step.part.name : (snapshot.pendingCall?.name ?? '')}
```
改成：
```
toolName={step.part.name}
```

### 突变 M58 · stream-progress 验收 19 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
        data-testid="step-group-line"
        aria-expanded={open}
```
改成：
```
        data-testid="step-group-line"
        tabIndex={-1}
        aria-expanded={open}
```

### 突变 M59 · stream-progress 验收 29 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
  if (step.status === 'stopped' && outcome.source === 'superseded') return 'closure.stopped'
```
改成：
```
```

### 突变 M60 · stream-progress 验收 6 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
  const failed = soleCall(group)?.status === 'failed'
```
改成：
```
  const failed = false
```

### 突变 M61 · stream-progress 验收 24 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
if (group.steps.length === 1 && calls.length === 1 && group.state !== 'waiting') {
```
改成：
```
if (group.steps.length === 1 && calls.length === 1) {
```

### 突变 M62 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
          receipts={<StepReceipts steps={calls} />}
```
改成：
```
```

### 突变 M63 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
if (outcome.sandbox === undefined && !blocked && !effect?.loginServerId) return []
```
改成：
```
if (outcome.sandbox === undefined && !blocked) return []
```

### 突变 M64 · stream-progress 验收 6 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
    if (sole.status === 'not-run')
      return [{ text: t('step.lead.not-run'), param: false }, ...sentence]
```
改成：
```
```

### 突变 M65 · stream-progress 验收 6 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
    if (sole.status === 'uncertain')
      return [...sentence, { text: ` ${t('step.uncertain')}`, param: false }]
```
改成：
```
```

### 突变 M66 · stream-progress 验收 6 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
      {failed ? <span className="shrink-0 text-text-danger">{t('tool.did.failed')}</span> : null}
```
改成：
```
```

### 突变 M67 · stream-progress 验收 16 · 门禁 test（等价）
文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
new Map(this.#snapshot.answeredHosts).set(pending.anchorCallKey, host)
```
改成：
```
new Map(this.#snapshot.answeredHosts).set(pending.callKey, host)
```

### 突变 M68 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/ToolRow.tsx
原文：
```
useReleaseStates(`sandbox:${props.callKey}`)
```
改成：
```
useReleaseStates('sandbox')
```

### 突变 M69 · stream-progress 验收 16 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
  if (kept !== undefined) return kept
  const approval = outcome?.approval
```
改成：
```
  if (kept !== undefined) return kept
  const approval = outcome?.approval
  if (outcome !== null) return null
```

### 突变 M70 · stream-progress 验收 16 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
                host={snapshot.answeredHosts.get(callKey)}
```
改成：
```
```

### 突变 M71 · stream-progress 验收 31 · 门禁 test:e2e
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
candidate.kind === 'tool' && candidate.part.callKey === pending.anchorCallKey,
```
改成：
```
candidate.kind === 'tool' && candidate.part.callKey === pending.callKey,
```

### 突变 M72 · stream-progress 验收 9 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/to-thread-messages.ts
测试：apps/desktop/test/renderer-to-thread-messages.test.ts
原文：
```
const place = content.slice(0, index).filter((part) => part.type === 'reasoning').length
```
改成：
```
const place = content.slice(0, index + 1).filter((part) => part.type === 'reasoning').length
```

### 突变 M73 · stream-progress 验收 22 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/step-words.ts
测试：apps/desktop/test/renderer-step-words.test.ts
原文：
```
typeof value === 'string' && slot !== 'count' ? standIn(value) : value
```
改成：
```
typeof value === 'string' && slot === 'command' ? standIn(value) : value
```

### 突变 M75 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
      <StepReceipts steps={calls} />
      {open ? (
```
改成：
```
      {group.state === 'done' ? <StepReceipts steps={calls} /> : null}
      {open ? (
```

### 突变 M76 · stream-progress 验收 25 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
  if (step.status === 'uncertain') return 'step.uncertain'
```
改成：
```
```

### 突变 M77 · stream-progress 验收 25 · 门禁 test:e2e
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
  if (step.status === 'not-run' && (outcome.source === 'stopped' || outcome.source === 'app-exit'))
    return 'confirm.notRun'
```
改成：
```
```

### 突变 M78 · stream-progress 验收 29 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
  if (step.status === 'stopped' && outcome.source === 'superseded') return 'closure.stopped'
```
改成：
```
```

### 突变 M81 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
if (since === null || now - since < SHOW_SECONDS_FROM_MS) return null
```
改成：
```
if (since === null || now - since <= SHOW_SECONDS_FROM_MS) return null
```
（存活，59 文件）

### 突变 M82 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
const last = calls.at(-1)
  if (last?.status === 'failed') {
```
改成：
```
const last = calls.findLast((step) => step.status === 'failed')
  if (last?.status === 'failed') {
```
（存活，真全量）

### 突变 M83 · stream-progress 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/step-open.ts
原文：
```
const was = state.rows.has(row)
  const rows = new Set([...state.rows].filter((key) => !keys.has(key)))
```
改成：
```
const was = state.rows.has(row)
  const rows = new Set([...state.rows].filter((key) => key !== row))
```
（单测存活；读 e2e 判断会被检出：approval.spec「⏎ on 「允许」…」先开第一行、再对第二行调 `answeredLine`，详情不会出现。未实跑）

### 突变 M84 · stream-progress 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
                  index > 0 && 'border-t border-border-subtle',
```
改成：
```
```
（删掉这一行；存活，59 文件）

### 突变 M85 · stream-progress 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
className="min-w-0 truncate text-text-primary"
```
改成：
```
className="min-w-0 truncate text-text-muted"
```
（存活，59 文件）

### 突变 M86 · stream-progress 验收 22 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
<span data-testid="step-group-summary" className="flex min-w-0 items-center">
```
改成：
```
<span data-testid="step-group-summary" className="flex items-center">
```
（存活，真全量）

### 突变 M87 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
if (outcome.sandbox === undefined && !blocked && !effect?.loginServerId) return []
```
改成：
```
if (outcome.sandbox === undefined && !blocked) return []
```
（单测存活；读 e2e 判断会被 text-fit-03 检出，它断言 `tool-relogin` 可见。未实跑）

### 突变 M88 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
<ReceiptStatesProvider>{props.children}</ReceiptStatesProvider>
```
改成：
```
{props.children}
```
（存活，59 文件）

### 突变 M89 · stream-progress 验收 16 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
                toolName={name}
                host={snapshot.answeredHosts.get(callKey)}
```
改成：
```
                toolName={name}
```
（等价：卡上的 host 恒等于从 URL 算出的 host）

### 突变 M90 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StatusLine.tsx
原文：
```
  if (groups.some((group) => group.state !== 'done')) return null
```
改成：
```
```
（删掉这一行；单测存活；读 e2e 判断会被 message-craft 检出，它断言 `status-line` 数量为 0。未实跑）

### 突变 M91 · stream-progress 验收 17 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
    if (sole.status === 'not-run')
      return [{ text: t('step.lead.not-run'), param: false }, ...sentence]
```
改成：
```
```
（删掉这两行；存活，真全量）

### 突变 M92 · stream-progress 验收 6 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
const failed = soleCall(group)?.status === 'failed'
```
改成：
```
const failed = soleCall(group)?.part.outcome?.isError === true && soleCall(group)?.part.outcome?.state === 'completed'
```
（存活，59 文件）

### 突变 M94 · stream-progress 验收 17 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
    if (outcome.approval === undefined) return 'confirm.notRun'
```
改成：
```
```

### 突变 M95 · stream-progress 验收 17 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
    if (answered?.outcome === 'denied') return null
```
改成：
```
```

### 突变 M96 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
const since = props.group.startedAt ?? runSince
```
改成：
```
const since = runSince ?? props.group.startedAt
```
（存活，真全量）

### 突变 M97 · stream-progress 验收 9 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/to-thread-messages.ts
测试：apps/desktop/test/renderer-to-thread-messages.test.ts
原文：
```
const place = content.slice(0, index).filter((part) => part.type === 'reasoning').length
```
改成：
```
const place = content.slice(0, index).length
```

### 突变 M98 · stream-progress 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
const pieces = sentencePieces(t, name, input, servers, status === 'done')
```
改成：
```
const pieces = sentencePieces(t, name, input, servers, outcome !== null)
```

### 突变 M99 · stream-progress 验收 25 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
if (step.status === 'not-run' && (outcome.source === 'stopped' || outcome.source === 'app-exit'))
```
改成：
```
if (step.status === 'not-run' && outcome.source === 'stopped')
```
（存活，真全量）

### 突变 M100 · stream-progress 验收 25 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
  if (step.status === 'uncertain') return 'step.uncertain'
```
改成：
```
```
（存活，真全量）

### 突变 M101 · stream-progress 验收 31 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
  const kept = answered.get(callKey)
  if (kept !== undefined) return kept
```
改成：
```
```

### 突变 M102 · stream-progress 验收 19 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
        onClick={onToggle}
```
改成：
```
        onMouseDown={onToggle}
```
（存活，真全量；e2e 也不按 Enter 或 Space）

### 突变 M103 · stream-progress 验收 16 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
? new Map(this.#snapshot.answeredHosts).set(pending.anchorCallKey, host)
```
改成：
```
? new Map(this.#snapshot.answeredHosts).set(pending.callKey, host)
```
（等价，理由同 M89）

### 突变 M104 · stream-progress 验收 16 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
  const answered = answeredOf(snapshot.answered, callKey, outcome)
  const status = step.status
```
改成：
```
  const answered = answeredOf(snapshot.answered, callKey, null)
  const status = step.status
```

### 突变 M105 · stream-progress 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
      <StepReceipts steps={calls} />
      {open ? (
```
改成：
```
      {open ? null : <StepReceipts steps={calls} />}
      {open ? (
```

### 突变 M106 · stream-progress 验收 24 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
  const card = group.state === 'waiting' ? <GroupCard group={group} /> : null
```
改成：
```
  const card = group.state !== 'done' ? <GroupCard group={group} /> : null
```
（等价：卡挂的那一步只要在组里且还没有 outcome，组就是 waiting）

### 突变 M107 · stream-progress 验收 24 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/step-open.ts
原文：
```
  return group.steps.filter((step) => step.kind !== 'tool' || step.status !== 'queued')
```
改成：
```
  return group.steps.filter((step) => step.kind !== 'tool' || step.status !== 'queued' || step.part.outcome !== null)
```
（等价：`statusesOf` 只把 outcome 为 null 的调用记成 queued）

### 突变 M108 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
if (step.status !== 'running' && step.status !== 'queued') break
```
改成：
```
if (step.status !== 'running') break
```
（存活，真全量）

### 突变 M109 · stream-progress 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
        {status === 'failed' ? (
          <span data-testid="tool-effect-marker" className="shrink-0 text-text-danger">
```
改成：
```
        {toolMarker(outcome) === 'failed' ? (
          <span data-testid="tool-effect-marker" className="shrink-0 text-text-danger">
```

### 突变 M110 · stream-progress 验收 9 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/block-registry.tsx
原文（两处一起改）：
```
import { StepThinkingSlot, StepToolSlot } from './StepGroup'
```
```
  Reasoning: StepThinkingSlot,
```
改成：
```
import { StepThinkingSlot, StepToolSlot } from './StepGroup'
import { ThinkingBlock } from './ThinkingBlock'
```
```
  Reasoning: ThinkingBlock,
```
（单测存活；读 e2e 判断会被 thinking.spec 检出，它断言思考组的 `step-group-line`。未实跑）

### 突变 M111 · stream-progress 验收 31 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
原文：
```
        input={own ? step.part.input : (snapshot.pendingCall?.input ?? {})}
```
改成：
```
        input={step.part.input}
```
（存活，59 文件）

### 突变 M112 · stream-progress 验收 9 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
原文：
```
Math.max(1, Math.floor((endedAt - startedAt) / 1000))
```
改成：
```
Math.floor((endedAt - startedAt) / 1000)
```
（存活，59 文件）

## 第 3 步首轮评审的处置 · 2026-12-14

- 修复：4f444fae（一条思考加一个调用的组，收起行照那一步自己的行画：结局、红字、撤不回、收口句，`useStepEnd`、`StepMarks`、`StepClosure` 从 `ToolStepRow` 搬出共用；工具输出转义；补用例），a41c2284（补剩下突变的用例），b4137728（复审查出的退化：工具输出改用 `visibleBlock`，制表符与换行照原样，其余控制字符照旧画成 `\u{XXXX}`；Agent 的输出照旧 `visible()`），f756a5ac（复审建议：组展开时组行不再重复画那一步的收口句与标记）。
- 处置清单与撤销突变的请求交复审核对，见下一条评审记录。
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · stream-progress 验收 24「draws no row for a queued call, open or closed, and the card once」 · 原来断整段 HTML 不含第二条命令，因 mock 的 `turns` 为空才成立（空心）；改为只断卡上方的组本身：卡下的排队行按 plan 第 5 步「去掉审批的 `QueuedRows`」归第 5 步
- 输出里的制表符与换行不转义：验收 22 举的是零宽与双向控制字符，输入的换行在 `visible()` 里也不转义；171f7ec8 之前的输出完全不转义，e2e tools.spec「both as plain text」断言输出带原样制表符，ux-craft 的路径折行靠空白切词。owner 若要制表符也画成 `\u{0009}`，再改，这两条 e2e 跟着改。
