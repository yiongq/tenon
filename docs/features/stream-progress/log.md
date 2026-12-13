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
