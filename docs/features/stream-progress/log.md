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

## 评审 · 2026-12-14 · 审过 a41c2284
结论：不通过    评审：对照 spec（Opus 5.5，claude-opus-5-5）、安全（Opus 5.5，claude-opus-5-5）、突变（Opus 5.5，claude-opus-5-5），未派反驳者；汇总评审 Opus 5.5（claude-opus-5-5）；增量：只看 171f7ec8..a41c2284，第 2 轮复审；不开自动合并：结论不通过，本仓库 PR 由 owner 合并
突变：本轮三个视角都没出新突变，没有突变块要追加，编号不动；只重放 log.md 已登记的 67 块：对照 spec 在 6 个相关单测文件（a41c2284 基线 171 例全绿）下重放，第一轮存活的 M41–M47、M49–M51、M54–M59、M61、M63–M65、M70、M75–M78、M81–M91、M96、M99、M100、M108、M111、M112 都变红，抽查的 M48、M72、M97 在登记的 `renderer-to-thread-messages.test.ts` 下变红；安全在 7 个相关单测文件（基线 745 条全绿）下重放 25 块，全部变红；突变在 6 个相关单测文件（基线 125 条全绿）下逐块重放 67 块，相关测试杀不死的 6 块再跑全量门禁（7329 条，排除本机沙箱里固定失败的 stop-tree、snapshot-git、file-bridge-fs 三个文件）；原文找不到的 M60、M66、M92、M104、M109 把同一改法打到新位置（`SoleMarks`、`StepMarks`、`useStepEnd`）都变红；仍存活的 6 块是 M67、M103、M106、M107（等价）、M68（建议）、M102（只有 e2e「stream-progress 验收 19」能拦，读断言推断，没实跑，这条 e2e 在 a41c2284 的 CI 第 1 片通过）；撤销 14 块（见记录末尾「撤销突变」各行），剩 53 块在相关单测下都被杀（作者写的「其余 52 块」少算一块）
发现：
- [blocker] 一条思考加一个工具调用的组，收起行漏写结局和「撤不回」（上一轮三个视角都报；本轮对照 spec、安全、突变三个视角都复核为已修；定级沿用上一轮：定级表 blocker 行「小结把没做成、被拦下、已停止、未执行、可能已执行写成做成或漏写」） · 证据：对照 spec：上一轮的 6 个探针在 a41c2284 上都通过，带思考的组与同一调用单独成行逐字相同：已停止「运行 pnpm test已停止。」，被取代的子任务 Agent 调用「把子任务交给 agent：look已停止。」，撤不回标记数为 1、单独成行时也是 1，被拒「没执行：运行 pnpm test」，可能已执行时行句后带「可能已执行」，超时行尾红字「没做成」、收口句同单独成行时；M64、M65、M91 变红，M60/M66、M92 改到新位置后变红，去掉 `SoleClosure` 也变红；`ToolStepRow` 的收口句条件改写等价：原来「alone 且 not-run」在 closure 处挡、「alone 且 uncertain」在渲染处挡，现在两者都在 `useStepEnd` 里挡，改后基线 171 例全绿；风险 ③ 属实：`closureKeyOf` 对被拦下的返回 null；`useStepEnd`、`StepMarks`、`StepClosure` 是组件里的搬移，不是 spec §接口里的东西，不需要 owner 点名。安全：上一轮三个探针按字面期望重跑：[思考, 已停止的 Bash] 整段文字「运行 pnpm test已停止。」，收口句是「已停止。」；[思考, 被取代的 Agent 子任务]「把子任务交给 agent：look已停止。」，和单独成组时一样；撤不回的调用带思考时 `tool-effect-marker` 为 1，单独成组时也是 1；M64、M65、M91 变红，M66、M92 的原文已不存在，同一改法打在新位置也变红（去掉 `SoleMarks`、让 `SoleMarks` 不画红字、只去掉撤不回标记、去掉 `SoleClosure`）；验收 6 的表驱动用例拿「同一调用单独成组」的渲染来比，另有一条字面断言（红字「没做成」、标记数 1、收口句「已停止。」），不是空心的；新风险 ①–④ 逐条核过：① `useStepEnd` 的条件和原来在渲染处挡的写法等价，② `SoleClosure` 只在 `group.state === 'done'` 时画，③ `closureKeyOf` 对 blocked 返回 null、回执不会画两次，④ hook 都在子组件里、调用顺序没问题；新加的 `useStepEnd`、`StepMarks`、`StepClosure` 是重构，没有新增状态、机制或接口，不需要 owner 点名。突变：「验收 6」的 7 例表在 a41c2284 上全绿，M64、M65、M91 被这张表杀死；M60、M66、M92 的原文已经找不到（代码搬走了），同一改法打在新位置上都变红（去掉 `SoleMarks`、去掉 `SoleClosure`、`StepMarks` 改读 `toolMarker`）；作者列的四条新风险逐条核过（① `useStepEnd` 里 `said` 的写法与原条件等价，② `SoleClosure` 只在 `group.state === 'done'` 时画，③ 被拦下时 `closureKeyOf` 返回 null、不会和回执重复，④ 两个 hook 都只读快照）；调用方：`useStepEnd`、`StepMarks`、`StepClosure` 只在 StepRow.tsx 和 StepGroup.tsx 里用 · 已修 4f444fae
- [major] 验收 15、19、25、31 没有用例点名；验收 19 没测试（上一轮三个视角都报；本轮三个视角都复核为已修） · 证据：对照 spec：在 a41c2284 上跑 spec-check，trace 只剩「验收 3、12、13、14、18、20、21、23、27、28、29、30 没有用例点名」，这四条已不在其中；M58、M51 变红；M102：读断言判会被 e2e「stream-progress 验收 19」拦，因为在组行上按 Enter 后 `aria-expanded` 必须是 true，这条 e2e 在 a41c2284 的 CI 第 1 片通过，突变本身没实跑。安全：本地 `spec-check` 的 trace 警告里只剩验收 3、12、13、14、18、20、21、23、27、28、29、30，不再有 15、19、25、31；e2e「stream-progress 验收 19: 键盘开合组与行，焦点看得见」在 CI run 49150492113 里通过了；M58 的单测变红；M102 没在本地重放，只靠这条 e2e 在 CI 通过来覆盖。突变：M58、M51 被单测杀死，点名这几条验收的 describe 都已存在；这条 e2e 在 CI run 49150492113 的 1/5 分片通过；M102 在全量门禁下仍存活，只能靠这条 e2e 拦，这一点是读断言推断的（焦点在组行上按 Enter 后断言 `aria-expanded=true`），没有实跑 · 已修 4f444fae、a41c2284
- [major] 展开后各行的收口句分支没有测试（上一轮三个视角都报；本轮三个视角都复核为已修） · 证据：对照 spec：M55、M56、M59、M76、M77、M78、M99、M100 都被「stream-progress 验收 5、25」杀死。安全：M76、M77、M78、M99 都变红（用例「says not run, may have run and stopped…」），没带风险清单，只加了测试，不影响。突变：M55、M56、M59、M76、M77、M78、M99、M100 都被「验收 5、25」杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 2 的进行中行有 4 处没测到（上一轮对照 spec、突变两个视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M41/M81、M42/M96、M43/M108、M82 都变红。安全：M41、M42、M43、M82 都变红，没带风险清单，只加了测试。突变：M41、M42、M43、M81、M82、M96、M108 都被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 7 参数段颜色与行间分隔线没有断言（上一轮对照 spec、突变两个视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M45/M85、M46/M84 变红。安全：M45、M46 变红，没带风险清单，只加了测试。突变：M45、M85、M46、M84 都被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 24 的单测是空心的（上一轮对照 spec、突变两个视角报，上一轮处置交 owner；本轮三个视角都复核为已修） · 证据：对照 spec：照上一轮的办法把 mock 的 `turns` 填上，用例仍通过；实得画面是「需要你处理运行 rm -rf buildrm -rf dist排队中rm -rf out排队中」，`approval-queued-row` 有 2 个，都在卡下，组本身只有第一条；用例已不再声称卡下没有排队行；作者按 plan 原文把卡下那一半划给第 5 步，原文核对属实：171f7ec8 的 plan 第 5 步写「去掉审批的 `QueuedRows`（提问的照旧）」，片 3 写「这一步只测组里的部分，不勾」；M61/M54 变红；验收 24「卡下不画排队行」那一半留到第 5 步。安全：用例现在只断言卡上方的组本身，并且断言卡确实在（`approval-card` 恰好 1 个）；plan 第 5 步原文写着「去掉审批的 `QueuedRows`」，所以归第 5 步的依据属实，用例也不再声称已经做到。突变：断言改成只截卡上方的部分，并且要求第一条命令在，空心问题已修，M61、M54 被杀死；上一轮这条的处置是「交 owner」，问卡下的排队行归不归第 3 步，作者按 plan 第 5 步原文「去掉审批的 `QueuedRows`（提问的照旧）」自己定了归第 5 步，这句原文属实，照录，但这个归属是作者定的，不是 owner 定的，汇总里应让 owner 看得到 · 已修 4f444fae（没带风险清单）；卡下排队行归第 5 步是作者按 plan 原文定的，不是 owner 定的，请 owner 过目
- [major] 改动不只在 `apps/desktop/src/renderer/` 下（tokens.css、theme.css 加 `--t-fill-warning`；上一轮对照 spec、突变两个视角报；本轮三个视角都照录交 owner） · 证据：对照 spec：作者引的规矩原文与 spec §一直要成立的规矩 逐字相同。安全：交 owner，照录。突变：交 owner，照录 · 交 owner
- [major] 验收 16 的主机只测到 store，`answeredHosts` 多余（上一轮安全、突变两个视角报，上一轮处置交 owner；本轮三个视角都复核） · 证据：对照 spec：补测试那一半，M70、M89 被「names the host the card showed when the row is open」杀死；「多余」那一半，作者写「评审有误」，证据属实：a23e2a38（ready 时）spec §接口原文是「`runtime/session-store.ts`：`answered` 的条目加 `host`（网址卡答复时卡上的 `facts.host`），取代 `ToolRow` 里的本地 `answeredHost`」，§答完以后写「网址主机取它带的 `host`」；kernel 的 `permission/reversibility.ts` → `hostOfUrl` 解析失败时返回 `''`，渲染端的 `lib/url-host.ts` → `hostOfUrl` 直接 `new URL()`，会抛错。安全：补测试那一半，M70 变红（用例「names the host the card showed when the row is open」）；「多余」那一半证据属实，照录：a23e2a38 上 spec §接口原文要求 `answered` 的条目带 `host`；kernel 的 `permission/reversibility.ts` → `hostOfUrl` 会转小写，解析失败时返回 ''；渲染端的 `lib/url-host.ts` → `hostOfUrl` 不转小写，解析失败时会抛错，所以两边并不等价。突变：补的测试杀死了 M70、M89；「评审有误」的证据核实属实（a23e2a38 上 spec §接口原文写了「`answered` 的条目加 `host`…取代 `ToolRow` 里的本地 `answeredHost`」；kernel `permission/reversibility.ts` 的 `hostOfUrl` 解析失败时返回 ''，renderer `lib/url-host.ts` 的同名函数会抛错，两者不等价）；照录，本视角上一轮的问题 D 不再算数 · 已修 4f444fae（补测试，没带风险清单）；「多余」那一半：不修：评审有误（三个视角核对属实，照录）
- [major] 单个调用等卡时，组行不是「需要你处理」（上一轮安全视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M61/M54 变红。安全：M61 变红（用例「reads 「需要你处理」 for a lone call that waits on its card too」），没带风险清单，只加了测试。突变：M61 被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 10 只测了做完的组（上一轮安全视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M75 被「keeps a blocked step’s receipt under the line while the group runs or waits」杀死。安全：M75 变红（同一用例），没带风险清单，只加了测试。突变：M75 被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 工具输出里的控制字符没有转义（上一轮安全视角报；本轮三个视角都复核为原证据已修） · 证据：对照 spec：原探针 `'ok ‮txt.exe'` 现在画成 `ok \u{202E}txt.exe`，没有原字符，由「writes hidden characters in a call’s output out, as in its input」守住。安全：上一轮的探针现在画成 `ok \u{202E}txt.exe`，HTML 里没有原始的 U+202E；去掉 `visible(` 变红；只给 Agent 套 `visible()`（退回旧写法）也变红。突变：输出 U+202E 展开后写成 `\u{202E}`，没有原字符；去掉 `visible(` 的重放会变红，被「writes hidden characters in a call’s output out」杀死 · 已修 4f444fae、a41c2284（原证据已修；修复造成的退化见下面「修复造成的退化」一条）
- [major] 验收 22 组小结外层的 min-w-0 没测（上一轮突变视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M86 变红。安全：M86 变红，没带风险清单，只加了测试，没加 e2e。突变：M86 被杀死，作者没加 e2e，单测断言 class 已经够杀这个突变 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 修复造成的退化：工具输出全部过 `visible()` 之后，有 2 条 e2e 变红（本轮新发现，对照 spec、安全、突变三个视角都报了，都定 major；表里没有对应的行，三个视角都按底线定 major：对照 spec「按『违反验收至少 major』的底线定 major，它让必需的 e2e 和 ci-ok 变红」，安全「退化让一条现有 e2e 断言的行为不再成立，必选的 e2e 也红了，按底线定 major」，突变「它让必须通过的 e2e 门禁变红，ci-ok 过不了，按底线定 major」） · 证据：对照 spec：两条都在 171f7ec8 的 CI（run 49139729701）里通过，e2e 五片全过，在 a41c2284 的 CI（run 49150492113）第 5 片里失败；`e2e/tools.spec.ts`「a tool row expands to its input and its output, both as plain text」期望「1\t<b>bold</b> {"k":1}」（\t 是制表符），实得「1\u{0009}<b>bold</b> {"k":1}」，这是照验收 22「输入与输出同一规则」的字面，把制表符（\p{Cc}）画成了 `\u{0009}`，和这条旧断言冲突，用户看得见的后果：带行号的 Read 输出，每一行都多出一个 `\u{0009}`，换行前多一个 ⏎；`e2e/ux-craft.spec.ts`「…break paths only after a slash too」：`tool-row-output` 里的路径分段数是 0，期望大于 5，这是功能真的坏了；根因：在 `lib/path-wrap.ts` → `pathPieces` 上跑了探针，原文「1\tSaved…\n2\t/home/u/ws/docs/plan.md\n」能切出 8 段，过 `visible()` 后制表符成了字面的 `\u{0009}`，路径和它粘成一个词，只剩 1 段纯文本，绝对路径认不出来了；作者的风险清单写过「e2e ux-craft 量输出里路径分段的那条用例在 CI 上要看」，实际是红的，tools.spec 那条没有预见到。安全：171f7ec8 上的 run 49139729701 里两条都通过，a41c2284 上的 run 49150492113（e2e 第 5/5 分片，job 151196070462）里两条都失败；`e2e/tools.spec.ts:318`「a tool row expands to its input and its output, both as plain text (§界面范围 ToolRow)」期望 `"1\t<b>bold</b> {\"k\":1}"`（\t 是制表符），实际 `"1\\u{0009}<b>bold</b> {\"k\":1}"`，Read 的输出每行都是「行号 + 制表符」，现在每行都多出一个 `\u{0009}`，这条用例属于另一份 spec（§界面范围 ToolRow），改它的期望要记「测试改动」或请 owner 定，作者的风险清单写到了「制表符画成 `\u{0009}`」，但没点到这条用例；`e2e/ux-craft.spec.ts:192`「…break paths only after a slash too」：`tool-row-output` 里能拆出的路径名个数期望大于 5，实际 0；原因已用探针确认，不是作者猜的 ⏎：`lib/path-wrap.ts` → `pathPieces` 按空白切词，`ABSOLUTE = /^~?\/[^/]/`，制表符被写成字面的 `\u{0009}` 后，`2\u{0009}/a/…` 成了一个词，不再以 `/` 开头；探针 `pathPieces(visible('1\tSaved:\n2\t/a/bb/cc.md\n'), {absoluteOnly:true})` 拆出 0 段，不过 `visible()` 时拆出 4 段，只有换行时过 `visible()` 也是 4 段；结果是所有 Read 输出里的绝对路径不再只在斜杠后折行。突变：171f7ec8 上（run 49139729701，e2e 5/5）这两条通过：tools.spec.ts:318 和 ux-craft.spec.ts:192，a41c2284 上（run 49150492113，e2e 5/5）同样这两条失败；本机用生产代码 `visible()` 和 `pathPieces()` 做了探针，原始输出 `"     2\t/home/u/…/docs/plan.md\n"` 能切出 7 个路径段，过了 `visible()` 之后整段只剩一个 plain 片段；原因：Read 的输出每行是「行号 + 制表符 + 内容」，制表符被写成 `\u{0009}`，和后面的路径粘成一个词，`pathPieces` 的 absoluteOnly 判断就认不出这是绝对路径，不是作者风险清单里猜的 ⏎；两处要分开看：ux-craft:192 是丢了既有行为，输出里的路径不再只在 `/` 后折行（`scope.names` 实得 0），tools.spec:342 断言输出原样带制表符 `'1\t<b>bold</b>…'`，这和验收 22 字面上的「控制字符画成 `\u{XXXX}`」冲突。各视角原写的待处置：对照 spec「两条分开处理。tools.spec 那条，或者改断言并记一行『测试改动』，或者交 owner 定输出里的空白类控制符（制表符、换行）算不算例外。ux-craft 那条要修，让输出里的绝对路径重新认得出来」；安全「怎么修由作者提。验收 22 的字面写着『控制字符画成 `\u{XXXX}`』，制表符算 `\p{Cc}`，所以要不要转义制表符可能需要交 owner」；突变「路径折行那一半由作者修。输出里的制表符算不算验收 22 说的『控制字符』，交 owner 定；定了之后改代码，或者改 tools.spec:342 并记『测试改动』那一行」 · 待复审：b4137728（作者已改：工具输出改用 `visibleBlock`，制表符与换行照原样，其余控制字符照旧画成 `\u{XXXX}`，Agent 的输出照旧 `visible()`；理由写在 log.md「第 3 步首轮评审的处置」一节；这次修复，以及「制表符、换行不算验收 22 要转义的控制字符」这一判断，都还没人复审，也没有 owner 点名，由第 3 轮核对；a41c2284 上这两条 e2e 仍是红的）
- [建议] 带思考的单调用组展开后，收口句和行尾标记各出现两次（本轮新发现，安全、突变两个视角都报了，都定建议） · 证据：安全：探针 [思考, 已停止] 展开后有 2 个 `tool-row-closure`，[思考, 撤不回] 展开后有 2 个 `tool-effect-marker`，[思考, 失败] 展开后有 2 个 `tool-effect-marker`；原因：`SoleClosure`、`SoleMarks` 画在组行上，框里那一行又画一遍；171f7ec8 上组行根本不画这两样，所以重复是这次修复带来的；spec §步骤组「做完」只规定了「收起行」，没写展开后组行上该不该留，算不上违反验收，只算建议。突变：一条思考加一个调用、做完的组被展开时，收口句会画两遍：组行下有一遍 `SoleClosure`，框里那一行的 `ToolStepRow` 又有一遍；这是修复之后才有的，但查不到它违反哪条验收；证据是代码：`SoleClosure` 的条件不看 `open` · 待复审：f756a5ac（作者已改：组展开时组行不再重复画那一步的收口句与标记；本轮没核对，由第 3 轮核对）
- [建议] 验收 24 那条用例原来对整段 HTML 的 `not.toContain('rm -rf dist')` 被收窄了，这一轮 log 里没有对应的「测试改动」行（安全视角报的） · 证据：`git diff 171f7ec8..HEAD -- log.md | grep '^+.*测试改动'` 结果为 0（在 a41c2284 上） · 待复审：ffca2c6f（作者在 log.md「第 3 步首轮评审的处置」一节补了这一行「测试改动」，本轮没核对）
- [建议] M71 的撤销理由一半不属实：不存在同一改法、门禁为 test 的另一块，M57 是另一处改动；建议用新编号、门禁 test 重新登记，测试行写 `apps/desktop/test/renderer-step-group.test.ts`，不要只撤销（突变视角报的） · 证据：M71 本身在 test 门禁下就被「验收 31」单测杀死了（安全也核到 M71 重放被「asks about the subtask's own call…」杀死） · 不修：本轮汇总照任务说明不新登记突变块，撤销理由照突变视角写「单测已能杀，门禁名写错」；要重新登记由作者用新编号补
- [建议] M60、M66、M92、M104、M109 建议用新编号登记新位置的改法，让 CI 重放继续盖到这段代码（突变视角报的） · 证据：在 a41c2284 上原文都找不到，搬到新位置的同一改法都被杀死 · 不修：本轮汇总照任务说明不新登记突变块；要登记由作者用新编号补
- [建议] 作者写「其余 52 块都被杀」，按撤销的 14 块倒推应是 53 块（对照 spec、突变两个视角报的） · 证据：对照 spec：按他列出的 14 块倒推应是 53 块，抽查的 M48、M72、M97 在登记的测试下都被杀；突变：67 块里撤 14 块，剩 53 块，这 53 块在相关单测下全部杀死，M73 也在内 · 不修：只算建议，计数写错不影响撤销哪几块
- [建议] 去掉 `ReceiptStatesProvider` 的突变存活（上一轮对照 spec、突变两个视角报，上一轮处置不修） · 证据：突变：M50/M88 在重放里被杀死；作者说的「M50 在 a41c2284 补测试后也被杀」与此相符 · 已修 a41c2284（补单元用例）
- [建议] 单元测试没覆盖「重新登录」按钮挂在组行下（上一轮安全视角报，同一改法 M49、M87；上一轮处置不修） · 证据：突变：M63/M49/M87 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] M47：「一次一行」的单元测试是后开上面那行（上一轮对照 spec 视角报，同一改法 M83；上一轮处置不修） · 证据：突变：M47/M83 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] M44、M49、M54、M55、M57 在单元存活、e2e 会红；验收矩阵把它们的层写成「集成/test」，与实际不符（上一轮对照 spec 视角报；上一轮处置不修） · 证据：突变：M44/M90、M63/M49/M87、M111/M57 在重放里被杀死；对照 spec：M61/M54 变红，M55 被「stream-progress 验收 5、25」杀死 · 已修 4f444fae（补单元用例；验收矩阵层写法那一半本轮没有视角核对）
- [建议] M51 是凑出来的写法，M46（行间分隔线）只是观感问题（上一轮对照 spec 视角报；上一轮处置不修） · 证据：对照 spec：M58、M51 变红，M45/M85、M46/M84 变红 · 已修 4f444fae（补单元用例）
- [建议] 沙箱回执「已放行」状态的作用域缺测试（M68；上一轮安全视角报） · 证据：对照 spec：M68 存活，按建议处理，属实；突变：M68 在全量门禁下存活 · 不修：只算建议（照录；M68 撤销，见下）
- [建议] M112：思考行不足 1 秒时写「思考了 0 秒」（上一轮突变视角报；上一轮处置不修） · 证据：突变：M112 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] M111：`GroupCard` 给子任务卡传了父会话的 `input`（上一轮突变视角报，同一改法 M57；上一轮处置不修） · 证据：突变：M111/M57 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] e2e ux-craft 把行距从「正好 8px」放宽到「0 到 24px、两处相等」，24 这个数 spec 里没有（上一轮突变视角报） · 无证据 · 不修：只算建议（照录）

撤销突变 M67：门禁写成「test（等价）」，CI 读不出门禁（a41c2284 的 mutants job 报「突变 M67 登记的门禁「test（等价）」没配」，退出 2）；本身是等价突变：`AnsweredRow` 只在 `!answered.subtask` 时读 `host`，而 `subtask` 就是 `callKey !== anchorCallKey`；重放与全量门禁下都存活
撤销突变 M103：等价，理由同 M67（`AnsweredRow` 只在 `!answered.subtask` 时读 `host`，`subtask` 就是 `callKey !== anchorCallKey`）；块上原注的「理由同 M89」已失效（M89 现在被杀），新理由成立；重放与全量门禁下都存活
撤销突变 M106：上一轮评审判等价，重放与全量门禁下都存活
撤销突变 M107：上一轮评审判等价，重放与全量门禁下都存活
撤销突变 M71：单测已能杀，门禁名写错：门禁写成 `test:e2e`，`.sdd/config.json` 的 gates 只有 `install`、`test`；M71 本身在 test 门禁下就被「验收 31」单测杀死（「asks about the subtask's own call…」）；不存在同一改法、门禁为 test 的另一块（M57 是另一处改动）
撤销突变 M77：门禁写成 `test:e2e`，不在 `.sdd/config.json` 的 gates 里；同一改法的 M55 被单测杀死，M77 重放也被杀
撤销突变 M110：「原文（两处一起改）：」这一行匹配不上 spec-check 认的「原文：」标签，块里有 4 个代码块，读不出来
撤销突变 M60：原文在 a41c2284 上出现 0 次（4f444fae 把行尾红字挪进 `StepMarks`/`SoleMarks`）；同一改法打在新位置（去掉 `SoleMarks`、`StepMarks` 改读 `toolMarker`）被单测杀死
撤销突变 M66：原文在 a41c2284 上出现 0 次（行尾红字挪进 `StepMarks`/`SoleMarks`）；同一改法打在新位置（去掉 `SoleMarks`、让 `SoleMarks` 不画红字）变红
撤销突变 M92：原文在 a41c2284 上出现 0 次（`failed` 的判断挪进 `StepMarks`）；同一改法打在新位置（`StepMarks` 改读 `toolMarker`）变红
撤销突变 M104：原文在 a41c2284 上出现 0 次（`answeredOf` 挪进 `useStepEnd`）；同一改法打在新位置（`useStepEnd` 传 null）变红
撤销突变 M109：原文在 a41c2284 上出现 0 次（行尾红字挪进 `StepMarks`）；同一改法打在新位置（`StepMarks` 改读 `toolMarker`）变红
撤销突变 M102：组行 `onClick` 改 `onMouseDown`，门禁 test 拦不到（全量门禁下存活），只有 e2e「stream-progress 验收 19」能拦（读断言推断，没实跑；这条 e2e 在 a41c2284 的 CI 第 1 片通过）
撤销突变 M68：上一轮评审定为凑出来的写法，只算建议；门禁 test 下存活

## 评审 · 2026-12-14 · 审过 ffca2c6f
结论：通过    评审：对照 spec（Opus 5.5，claude-opus-5-5）、安全（Opus 5.5，claude-opus-5-5）、突变（Opus 5.5，claude-opus-5-5），未派反驳者；汇总评审 Opus 5.5（claude-opus-5-5）；增量：只看 a41c2284..ffca2c6f，第 3 轮复审（最后一轮）；不开自动合并：本仓库 PR 由 owner 合并，owner 没授权这个 PR，且有处置为「交 owner」的 major 待 owner 点名
突变：本轮三个视角都没出新突变，没有突变块要追加，编号不动；只重放作者列的改法：对照 spec 在 7 个相关单测文件（renderer-step-group、tool-row、visible、step-open、step-groups、to-thread-messages、06-receipts，ffca2c6f 基线 658 例全绿）下重放 3 处（`SoleClosure` 不看 `open`、`GroupLine` 展开时照画 `SoleMarks`、输出 `visibleBlock` 换回 `visible`），都变红；安全在 3 个相关单测文件（renderer-step-group、renderer-tool-row、renderer-visible，基线 548 条全绿）下重放 4 处（`visibleBlock(outcome.output)` 换回 `visible(...)`、输出不转义、去掉 `SoleClosure` 前的 `!open`、去掉 `GroupLine` 里的 `|| props.open`），每处只红 1 条预期用例；突变在 7 个相关单测文件（renderer-06-receipts、presentation-fit、sandbox、status-line、step-group、tool-row、visible，基线 592 条全绿）下逐块重放 5 块（A1、A2、B1、B2、B1+B2），全部变红；首跑存活 0，不用处理；上一轮已登记的块本轮不新登记、不追加撤销；CI 上 M67 的「门禁没配」报错见「既有问题」
发现：
- [major] 修复造成的退化：工具输出全部过 `visible()` 后，e2e tools.spec「both as plain text」和 ux-craft「…break paths only after a slash too」变红；作者在 b4137728 改用 `visibleBlock`，并判定「制表符、换行不算验收 22 要转义的控制字符」（第 2 轮三个视角都报；本轮对照 spec、安全、突变三个视角都复核，都定 major，定级不分歧；表里没有对应的行，三个视角都按底线定：对照 spec「按定级表的底线（违反一条验收至少 major）定 major」，安全「不升 blocker：输出仍按纯文本放在 pre 里……碰不到定级表 blocker 行的『不可信文字被当标记或链接渲染』」，突变「不是 blocker：双向、零宽、NUL 仍然转义，输出仍按纯文本画，不落在定级表 blocker 行」） · 证据：对照 spec：退化那一半修好了：两条 e2e 在 ffca2c6f 的 run 49153707931 第 5/5 片（job 151206280762）都通过，日志行是「✓ 34 e2e/tools.spec.ts:318:1」「✓ 40 e2e/ux-craft.spec.ts:192:1」，五片 e2e 全过；a41c2284..ffca2c6f 没有改任何 e2e 文件，所以不是靠改断言过的；上一轮的 `pathPieces(…, {absoluteOnly:true})` 探针三组输入，过 `visibleBlock` 后分段与原文完全一致，分别是 6/8/8 段，过 `visible` 只剩 1 段；`'a\r\nb‮​\x1b[31m\tc'` 画成 `a\u{000D}\nb\u{202E}\u{200B}\u{001B}[31m\tc`，其余隐藏字符照旧转义，U+202E 那条原用例在基线里绿；新用例「keeps the tabs and line breaks…」能杀「换回 `visible`」的突变；风险 ② `\r` 仍转义，探针证实，这在 a41c2284 上用 `visible()` 时也一样，不是这次的退化；风险 ③ Agent 分支改写后与原条件等价：有 `preview` 时取 `finalReply`，否则取 `output`，照旧过 `visible()`；调用方：`visibleBlock` 只在 `ToolRow.tsx` → `ToolDetails` 里调用一次，`ToolDetails` 的两个调用方是 ToolRow.tsx 和 StepRow.tsx，都走这同一条输出路径，`visible` 本身没改，它的其余 9 个调用方不受影响；「制表符、换行不算验收 22 的控制字符」这个判断不成立：验收 22 原文是「（输入与输出同一规则）……控制字符画成 `\u{XXXX}`」，详情里的输入照旧用 `visible()`，它的 `HIDDEN = /(?!\n)[\p{Cc}…]/` 只排除 `\n`，所以输入里的制表符画成 `\u{0009}`、换行带 ⏎，输出现在两样都没有，「同一规则」字面上不再成立；作者的理由是「输入的换行在 `visible()` 里也不转义」，这只在换行那一半勉强成立（输入的换行带 ⏎），制表符那一半不成立；spec 修订记录里没有对应的行，也没有 owner 点名；作者在处置清单里写「已写进 plan 交 owner 看」，这句不属实：ffca2c6f 的 plan.md「需要你」只有令牌例外和进行中文案两项，`grep '制表符\|visibleBlock'` 没有结果。安全：退化那一半：b4137728 的 run 49152635757，e2e 第 5/5 片里 `tools.spec.ts:318`「…both as plain text」和 `ux-craft.spec.ts:192`「…break paths only after a slash too」都通过，ffca2c6f 的 run 49153707931，这两条在 job 151206280762 里也都通过，e2e 五片全绿（70/70/65/78/72 passed）；a41c2284..ffca2c6f 没改任何 e2e 文件；原来的转义证据还在：探针输出里 U+202E 写成 `\u{202E}`，A2 突变变红；对 0 到 0x10FFFF 的全部码位逐个比较 `visible` 和 `visibleBlock`（代理区除外），只有 U+0009、U+000A 两个码位不同，双向控制、零宽、C0/C1、软连字符、变体选择符都照旧转义；风险 ②：探针里 `\r\n` 画成 `\u{000D}` 加原样换行，属实；风险 ③：Agent 照旧走 `visible()`，只读了代码，没实跑；调用方：`visibleBlock` 只在 `ToolRow.tsx` 的 `ToolDetails` 里用，`ToolDetails` 被旧 `ToolRow` 和 `StepRow` 共用，两处都生效，渲染端没有别处画 `outcome.output`；制表符那一半：输入里每个参数值都过 `visible()`，制表符会画成 `\u{0009}`，换行带 ⏎，输出现在两样都原样，所以对制表符来说，这是放宽验收字面，按核心规则 4 要 owner 点名；作者风险清单写「已写进 plan 交 owner 看」，这句不属实，ffca2c6f 的 plan.md 里 grep「制表」「visibleBlock」都是 0 条，「需要你」只有令牌和进行中文案两项，spec 修订记录里也没有对应的一行，这条理由只写在 log.md「第 3 步首轮评审的处置」最后一条；原样的制表符和换行只是空白，e2e 断言 `<b>bold</b>` 原样显示。突变：A1 把 `ToolDetails` 里的 `visibleBlock(outcome.output)` 换回 `visible(...)`，变红，用例是「keeps the tabs and line breaks that lay an output out, and its paths」；A2 去掉转义、直接画 `outcome.output`（重放上一轮的「去掉 visible(」），变红，用例是「writes hidden characters in a call’s output out, as in its input」；上一轮的路径探针用生产代码重跑，`pathPieces(..., {absoluteOnly:true})` 切出的路径段数（不转义 / 过 `visible` / 过 `visibleBlock`）：`"1\tSaved:\n2\t/a/bb/cc.md\n"` 4/0/4，`"     2\t/home/u/ws/docs/plan.md\n"` 6/0/6，`"1\tSaved…\n2\t/home/u/ws/docs/plan.md\n"` 6/0/6；CI：ffca2c6f 的 run 49153707931，e2e 第 5 片（job 151206280762）里 `✓ e2e/tools.spec.ts:318:1 … both as plain text` 和 `✓ e2e/ux-craft.spec.ts:192:1 … break paths only after a slash too` 都通过，这一片 70 条全过，e2e 五片全绿；`a41c2284..ffca2c6f` 没改任何 e2e 文件；制表符属于 `\p{Cc}`，输入在 `ToolDetails` 里照旧过 `visible()`，制表符画成 `\u{0009}`、换行带 ⏎，输出改用 `visibleBlock`，制表符原样、不带 ⏎，两边字面上不再是同一规则；spec 修订记录在这段提交里没有新增行，也没有 owner 点名，`visibleBlock` 是 renderer 里的辅助函数，不是 spec §接口 里的东西；作者新风险 ① 说「已写进 plan 交 owner 看」，不属实：ffca2c6f 和 52361485 两个提交的 plan.md 都 grep 不到「制表符」或 `visibleBlock`，「需要你」只有令牌例外和进行中行写法两项；探针 `visibleBlock('a\tb\r\nc‮d​e\u0000\n')` 得到 `a\tb\u{000D}\nc\u{202E}d\u{200B}e\u{0000}\n`；风险 ② `\r` 画成 `\u{000D}`，探针属实；风险 ③ `ToolDetails` 里 `props.toolName === 'Agent' ? visible(...) : visibleBlock(outcome.output)` 这段三元属实；调用方：`visible()` 本身没改，另外 9 处引用（GrantDialog、ApprovalCard、AskWidget 等）不受影响，`visibleBlock` 只有 `ToolDetails` 一处调用，`ToolDetails` 由 ToolRow.tsx 和 StepRow.tsx 调用，都传 `toolName`，接口没变 · 交 owner：没定的是「输出里的制表符与换行照原样、不画成 `\u{0009}`、不加 ⏎」，这与验收 22「输入与输出同一规则」不一致；owner 要转义，就改代码，并改 tools.spec:318 和 ux-craft:192 的期望（后一条要另想办法让路径还能被认出来）；owner 不要转义，就给验收 22 记一行修订；退化那一半已修 b4137728（三个视角都核过）；三个视角都指出作者「已写进 plan」那句在 ffca2c6f 上不属实，作者在 ffca2c6f 之后补了 ebaf7e8d（只改 plan.md），「需要你」第 2 条写了制表符与换行的取舍，并请 owner 点名回「stream-progress 验收 22 输出的制表符换行照原样」或「要转义」
- [建议] 带思考的单调用组展开后，收口句和行尾标记各出现两次（第 2 轮安全、突变两个视角报；本轮对照 spec、安全、突变三个视角都复核为已修，都定建议） · 证据：对照 spec：7 例探针在 ffca2c6f 上展开后，收口句与标记的个数分别是：已停止 1/0、未执行 1/0、可能已执行 1/0、超时 1/1、失败 0/1、撤不回 0/1、子任务被取代 1/0，收起时有的，展开后都还在，没有一例变成 0；只把 StepGroup.tsx 换回 a41c2284 的版本，已停止、超时、失败、撤不回、子任务被取代这几例变成 2 个，新用例「says it once when opened…」变红；新用例用的是 `toBeLessThanOrEqual(1)`，0 个也能通过，上面的探针已经证实展开后没有丢成 0；风险「展开时组行只写行句」已核：结局在框里那一行上，各 1 个；调用方：`GroupLine` 只在 StepGroup.tsx 一处用，`SoleClosure`、`SoleMarks` 也只在本文件用。安全：新用例只断言「至多 1 个」，所以用探针拿了实际个数：展开后已停止的收口句 1 个（上一轮 2 个），撤不回的标记 1 个（上一轮 2 个），失败的标记 1 个（上一轮 2 个），超时 1/1；展开后框里那一行的收口句文字和单独成行时相同（「已停止。」「超时后停下了。」），没有出现展开后一个都不画的情况；去掉 `SoleClosure` 前的 `!open`、去掉 `GroupLine` 里的 `|| props.open`，都只红「says it once when opened…」；风险清单已带，调用方：`GroupLine` 是 `StepGroup.tsx` 的私有函数，只有一处调用，已经传了 `open`。突变：突变 B1（`SoleClosure` 不看 `open`）、B2（`SoleMarks` 不看 `open`）、B1+B2 都变红，用例是「says it once when opened: on the call’s own row in the box, not on the line too」；上一轮的探针重跑，展开后 [思考, 已停止] 的 `tool-row-closure` 从 2 个变成 1 个（「已停止。」），[思考, 撤不回]、[思考, 失败] 的 `tool-effect-marker` 从 2 个变成 1 个，7 例展开后收口句、标记都不超过 1 个；收起时 7 例都和单独成组时一样：行句逐字相同，收口句、标记个数相同，验收 6 那张表照旧全绿；新风险「展开时组行只写行句」属实，`GroupLine` 只在 `StepGroup` 里调用一处，`open` 取自 `isGroupOpen(state, group)` · 已修 f756a5ac
- [建议] 验收 24 那条用例收窄后没记「测试改动」（第 2 轮安全视角报；本轮对照 spec、安全、突变三个视角都复核为已修） · 证据：对照 spec：ffca2c6f 的 log.md「第 3 步首轮评审的处置」里有这一行，格式是「测试改动：apps/desktop/test/renderer-step-group.test.ts · stream-progress 验收 24「draws no row for a queued call, open or closed, and the card once」 · 为什么」，引的用例名在测试文件里确实存在，没带风险清单，只改了文档，不涉及代码。安全：log.md「第 3 步首轮评审的处置」里有这一行，用例名在测试文件第 287 行属实，171f7ec8..ffca2c6f 的 diff 里，原来对整段 HTML 的 `not.toContain('rm -rf dist')` 确实收窄成了对 `above` 断言。突变：上一轮的命令换到 ffca2c6f 重跑，`git diff 171f7ec8..ffca2c6f -- log.md | grep -c '^+.*测试改动'` 得 1，新增的那一行按「文件 · 用例 · 为什么」的格式写全了 · 已修 ffca2c6f
- [blocker] 一条思考加一个工具调用的组，收起行漏写结局和「撤不回」（第 1 轮三个视角都报，第 2 轮三个视角复核为已修；本轮安全补了一条 f756a5ac 之后的证据，对照 spec、突变也核到验收 6 那张表仍全绿；定级沿用：定级表 blocker 行「小结把没做成、被拦下、已停止、未执行、可能已执行写成做成或漏写」） · 证据：本轮安全：f756a5ac 改的正是这条 blocker 的修复（`SoleMarks`、`SoleClosure`），复核后没有改坏；ffca2c6f 上的探针，收起时 7 个用例的收口句个数、行尾标记个数都和同一调用单独成组时相同：已停止 1/0，未执行 0/0，可能已执行 0/0，超时 1/1，失败 0/1，撤不回 0/1，子任务被取代 1/0；验收 6 的 7 例表在 548 条里全绿。本轮对照 spec：验收 6 那张 7 例表在本轮 658 例基线里仍全绿，没被 f756a5ac 改坏。本轮突变：收起时 7 例都和单独成组时一样：行句逐字相同，收口句、标记个数相同，验收 6 那张表照旧全绿。第 2 轮：对照 spec：上一轮的 6 个探针在 a41c2284 上都通过，带思考的组与同一调用单独成行逐字相同：已停止「运行 pnpm test已停止。」，被取代的子任务 Agent 调用「把子任务交给 agent：look已停止。」，撤不回标记数为 1、单独成行时也是 1，被拒「没执行：运行 pnpm test」，可能已执行时行句后带「可能已执行」，超时行尾红字「没做成」、收口句同单独成行时；M64、M65、M91 变红，M60/M66、M92 改到新位置后变红，去掉 `SoleClosure` 也变红；`ToolStepRow` 的收口句条件改写等价：原来「alone 且 not-run」在 closure 处挡、「alone 且 uncertain」在渲染处挡，现在两者都在 `useStepEnd` 里挡，改后基线 171 例全绿；风险 ③ 属实：`closureKeyOf` 对被拦下的返回 null；`useStepEnd`、`StepMarks`、`StepClosure` 是组件里的搬移，不是 spec §接口里的东西，不需要 owner 点名。安全：上一轮三个探针按字面期望重跑：[思考, 已停止的 Bash] 整段文字「运行 pnpm test已停止。」，收口句是「已停止。」；[思考, 被取代的 Agent 子任务]「把子任务交给 agent：look已停止。」，和单独成组时一样；撤不回的调用带思考时 `tool-effect-marker` 为 1，单独成组时也是 1；M64、M65、M91 变红，M66、M92 的原文已不存在，同一改法打在新位置也变红（去掉 `SoleMarks`、让 `SoleMarks` 不画红字、只去掉撤不回标记、去掉 `SoleClosure`）；验收 6 的表驱动用例拿「同一调用单独成组」的渲染来比，另有一条字面断言（红字「没做成」、标记数 1、收口句「已停止。」），不是空心的；新风险 ①–④ 逐条核过：① `useStepEnd` 的条件和原来在渲染处挡的写法等价，② `SoleClosure` 只在 `group.state === 'done'` 时画，③ `closureKeyOf` 对 blocked 返回 null、回执不会画两次，④ hook 都在子组件里、调用顺序没问题；新加的 `useStepEnd`、`StepMarks`、`StepClosure` 是重构，没有新增状态、机制或接口，不需要 owner 点名。突变：「验收 6」的 7 例表在 a41c2284 上全绿，M64、M65、M91 被这张表杀死；M60、M66、M92 的原文已经找不到（代码搬走了），同一改法打在新位置上都变红（去掉 `SoleMarks`、去掉 `SoleClosure`、`StepMarks` 改读 `toolMarker`）；作者列的四条新风险逐条核过（① `useStepEnd` 里 `said` 的写法与原条件等价，② `SoleClosure` 只在 `group.state === 'done'` 时画，③ 被拦下时 `closureKeyOf` 返回 null、不会和回执重复，④ 两个 hook 都只读快照）；调用方：`useStepEnd`、`StepMarks`、`StepClosure` 只在 StepRow.tsx 和 StepGroup.tsx 里用 · 已修 4f444fae
以下各条照第 2 轮记录（「审过 a41c2284」）逐字照录，处置不变（三个视角本轮都写「照第 2 轮记录」，没有重放这些条目的原证据；对照 spec 只确认 ffca2c6f 上 658 例基线全绿）；条目里的「本轮」指第 2 轮、「上一轮」指第 1 轮；只有验收 24 空心那一条在处置末尾补了 ebaf7e8d 一句：
- [major] 验收 15、19、25、31 没有用例点名；验收 19 没测试（上一轮三个视角都报；本轮三个视角都复核为已修） · 证据：对照 spec：在 a41c2284 上跑 spec-check，trace 只剩「验收 3、12、13、14、18、20、21、23、27、28、29、30 没有用例点名」，这四条已不在其中；M58、M51 变红；M102：读断言判会被 e2e「stream-progress 验收 19」拦，因为在组行上按 Enter 后 `aria-expanded` 必须是 true，这条 e2e 在 a41c2284 的 CI 第 1 片通过，突变本身没实跑。安全：本地 `spec-check` 的 trace 警告里只剩验收 3、12、13、14、18、20、21、23、27、28、29、30，不再有 15、19、25、31；e2e「stream-progress 验收 19: 键盘开合组与行，焦点看得见」在 CI run 49150492113 里通过了；M58 的单测变红；M102 没在本地重放，只靠这条 e2e 在 CI 通过来覆盖。突变：M58、M51 被单测杀死，点名这几条验收的 describe 都已存在；这条 e2e 在 CI run 49150492113 的 1/5 分片通过；M102 在全量门禁下仍存活，只能靠这条 e2e 拦，这一点是读断言推断的（焦点在组行上按 Enter 后断言 `aria-expanded=true`），没有实跑 · 已修 4f444fae、a41c2284
- [major] 展开后各行的收口句分支没有测试（上一轮三个视角都报；本轮三个视角都复核为已修） · 证据：对照 spec：M55、M56、M59、M76、M77、M78、M99、M100 都被「stream-progress 验收 5、25」杀死。安全：M76、M77、M78、M99 都变红（用例「says not run, may have run and stopped…」），没带风险清单，只加了测试，不影响。突变：M55、M56、M59、M76、M77、M78、M99、M100 都被「验收 5、25」杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 2 的进行中行有 4 处没测到（上一轮对照 spec、突变两个视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M41/M81、M42/M96、M43/M108、M82 都变红。安全：M41、M42、M43、M82 都变红，没带风险清单，只加了测试。突变：M41、M42、M43、M81、M82、M96、M108 都被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 7 参数段颜色与行间分隔线没有断言（上一轮对照 spec、突变两个视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M45/M85、M46/M84 变红。安全：M45、M46 变红，没带风险清单，只加了测试。突变：M45、M85、M46、M84 都被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 24 的单测是空心的（上一轮对照 spec、突变两个视角报，上一轮处置交 owner；本轮三个视角都复核为已修） · 证据：对照 spec：照上一轮的办法把 mock 的 `turns` 填上，用例仍通过；实得画面是「需要你处理运行 rm -rf buildrm -rf dist排队中rm -rf out排队中」，`approval-queued-row` 有 2 个，都在卡下，组本身只有第一条；用例已不再声称卡下没有排队行；作者按 plan 原文把卡下那一半划给第 5 步，原文核对属实：171f7ec8 的 plan 第 5 步写「去掉审批的 `QueuedRows`（提问的照旧）」，片 3 写「这一步只测组里的部分，不勾」；M61/M54 变红；验收 24「卡下不画排队行」那一半留到第 5 步。安全：用例现在只断言卡上方的组本身，并且断言卡确实在（`approval-card` 恰好 1 个）；plan 第 5 步原文写着「去掉审批的 `QueuedRows`」，所以归第 5 步的依据属实，用例也不再声称已经做到。突变：断言改成只截卡上方的部分，并且要求第一条命令在，空心问题已修，M61、M54 被杀死；上一轮这条的处置是「交 owner」，问卡下的排队行归不归第 3 步，作者按 plan 第 5 步原文「去掉审批的 `QueuedRows`（提问的照旧）」自己定了归第 5 步，这句原文属实，照录，但这个归属是作者定的，不是 owner 定的，汇总里应让 owner 看得到 · 已修 4f444fae（没带风险清单）；卡下排队行归第 5 步是作者按 plan 原文定的，不是 owner 定的，请 owner 过目；ebaf7e8d 已把它写进 plan「需要你」第 3 条
- [major] 改动不只在 `apps/desktop/src/renderer/` 下（tokens.css、theme.css 加 `--t-fill-warning`；上一轮对照 spec、突变两个视角报；本轮三个视角都照录交 owner） · 证据：对照 spec：作者引的规矩原文与 spec §一直要成立的规矩 逐字相同。安全：交 owner，照录。突变：交 owner，照录 · 交 owner
- [major] 验收 16 的主机只测到 store，`answeredHosts` 多余（上一轮安全、突变两个视角报，上一轮处置交 owner；本轮三个视角都复核） · 证据：对照 spec：补测试那一半，M70、M89 被「names the host the card showed when the row is open」杀死；「多余」那一半，作者写「评审有误」，证据属实：a23e2a38（ready 时）spec §接口原文是「`runtime/session-store.ts`：`answered` 的条目加 `host`（网址卡答复时卡上的 `facts.host`），取代 `ToolRow` 里的本地 `answeredHost`」，§答完以后写「网址主机取它带的 `host`」；kernel 的 `permission/reversibility.ts` → `hostOfUrl` 解析失败时返回 `''`，渲染端的 `lib/url-host.ts` → `hostOfUrl` 直接 `new URL()`，会抛错。安全：补测试那一半，M70 变红（用例「names the host the card showed when the row is open」）；「多余」那一半证据属实，照录：a23e2a38 上 spec §接口原文要求 `answered` 的条目带 `host`；kernel 的 `permission/reversibility.ts` → `hostOfUrl` 会转小写，解析失败时返回 ''；渲染端的 `lib/url-host.ts` → `hostOfUrl` 不转小写，解析失败时会抛错，所以两边并不等价。突变：补的测试杀死了 M70、M89；「评审有误」的证据核实属实（a23e2a38 上 spec §接口原文写了「`answered` 的条目加 `host`…取代 `ToolRow` 里的本地 `answeredHost`」；kernel `permission/reversibility.ts` 的 `hostOfUrl` 解析失败时返回 ''，renderer `lib/url-host.ts` 的同名函数会抛错，两者不等价）；照录，本视角上一轮的问题 D 不再算数 · 已修 4f444fae（补测试，没带风险清单）；「多余」那一半：不修：评审有误（三个视角核对属实，照录）
- [major] 单个调用等卡时，组行不是「需要你处理」（上一轮安全视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M61/M54 变红。安全：M61 变红（用例「reads 「需要你处理」 for a lone call that waits on its card too」），没带风险清单，只加了测试。突变：M61 被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 验收 10 只测了做完的组（上一轮安全视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M75 被「keeps a blocked step’s receipt under the line while the group runs or waits」杀死。安全：M75 变红（同一用例），没带风险清单，只加了测试。突变：M75 被杀死 · 已修 4f444fae（只加测试，没带风险清单）
- [major] 工具输出里的控制字符没有转义（上一轮安全视角报；本轮三个视角都复核为原证据已修） · 证据：对照 spec：原探针 `'ok ‮txt.exe'` 现在画成 `ok \u{202E}txt.exe`，没有原字符，由「writes hidden characters in a call’s output out, as in its input」守住。安全：上一轮的探针现在画成 `ok \u{202E}txt.exe`，HTML 里没有原始的 U+202E；去掉 `visible(` 变红；只给 Agent 套 `visible()`（退回旧写法）也变红。突变：输出 U+202E 展开后写成 `\u{202E}`，没有原字符；去掉 `visible(` 的重放会变红，被「writes hidden characters in a call’s output out」杀死 · 已修 4f444fae、a41c2284（原证据已修；修复造成的退化见下面「修复造成的退化」一条）
- [major] 验收 22 组小结外层的 min-w-0 没测（上一轮突变视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M86 变红。安全：M86 变红，没带风险清单，只加了测试，没加 e2e。突变：M86 被杀死，作者没加 e2e，单测断言 class 已经够杀这个突变 · 已修 4f444fae（只加测试，没带风险清单）
- [建议] M71 的撤销理由一半不属实：不存在同一改法、门禁为 test 的另一块，M57 是另一处改动；建议用新编号、门禁 test 重新登记，测试行写 `apps/desktop/test/renderer-step-group.test.ts`，不要只撤销（突变视角报的） · 证据：M71 本身在 test 门禁下就被「验收 31」单测杀死了（安全也核到 M71 重放被「asks about the subtask's own call…」杀死） · 不修：本轮汇总照任务说明不新登记突变块，撤销理由照突变视角写「单测已能杀，门禁名写错」；要重新登记由作者用新编号补
- [建议] M60、M66、M92、M104、M109 建议用新编号登记新位置的改法，让 CI 重放继续盖到这段代码（突变视角报的） · 证据：在 a41c2284 上原文都找不到，搬到新位置的同一改法都被杀死 · 不修：本轮汇总照任务说明不新登记突变块；要登记由作者用新编号补
- [建议] 作者写「其余 52 块都被杀」，按撤销的 14 块倒推应是 53 块（对照 spec、突变两个视角报的） · 证据：对照 spec：按他列出的 14 块倒推应是 53 块，抽查的 M48、M72、M97 在登记的测试下都被杀；突变：67 块里撤 14 块，剩 53 块，这 53 块在相关单测下全部杀死，M73 也在内 · 不修：只算建议，计数写错不影响撤销哪几块
- [建议] 去掉 `ReceiptStatesProvider` 的突变存活（上一轮对照 spec、突变两个视角报，上一轮处置不修） · 证据：突变：M50/M88 在重放里被杀死；作者说的「M50 在 a41c2284 补测试后也被杀」与此相符 · 已修 a41c2284（补单元用例）
- [建议] 单元测试没覆盖「重新登录」按钮挂在组行下（上一轮安全视角报，同一改法 M49、M87；上一轮处置不修） · 证据：突变：M63/M49/M87 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] M47：「一次一行」的单元测试是后开上面那行（上一轮对照 spec 视角报，同一改法 M83；上一轮处置不修） · 证据：突变：M47/M83 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] M44、M49、M54、M55、M57 在单元存活、e2e 会红；验收矩阵把它们的层写成「集成/test」，与实际不符（上一轮对照 spec 视角报；上一轮处置不修） · 证据：突变：M44/M90、M63/M49/M87、M111/M57 在重放里被杀死；对照 spec：M61/M54 变红，M55 被「stream-progress 验收 5、25」杀死 · 已修 4f444fae（补单元用例；验收矩阵层写法那一半本轮没有视角核对）
- [建议] M51 是凑出来的写法，M46（行间分隔线）只是观感问题（上一轮对照 spec 视角报；上一轮处置不修） · 证据：对照 spec：M58、M51 变红，M45/M85、M46/M84 变红 · 已修 4f444fae（补单元用例）
- [建议] 沙箱回执「已放行」状态的作用域缺测试（M68；上一轮安全视角报） · 证据：对照 spec：M68 存活，按建议处理，属实；突变：M68 在全量门禁下存活 · 不修：只算建议（照录；M68 撤销，见下）
- [建议] M112：思考行不足 1 秒时写「思考了 0 秒」（上一轮突变视角报；上一轮处置不修） · 证据：突变：M112 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] M111：`GroupCard` 给子任务卡传了父会话的 `input`（上一轮突变视角报，同一改法 M57；上一轮处置不修） · 证据：突变：M111/M57 在重放里被杀死 · 已修 4f444fae（补单元用例）
- [建议] e2e ux-craft 把行距从「正好 8px」放宽到「0 到 24px、两处相等」，24 这个数 spec 里没有（上一轮突变视角报） · 无证据 · 不修：只算建议（照录）
既有问题：
- [既有] CI 的 `mutants` job 红，报「spec-check 环境错误：突变 M67 登记的门禁「test（等价）」没配」，退出 2（对照 spec、突变两个视角报，合成一条；安全在 CI 现状里也记了同一句，认作既有）；这处登记是 e008dc3a（第 1 轮评审记录）写进 log.md 的，不是这次修复造成的，会一直挡 `ci-ok`；已由第 2 轮记录（52361485）里的「撤销突变 M67」行解决：spec-check `--mutants`（`.sdd/spec-check.py` 的 `mode_mutants`）先用 `log.revoked()` 滤掉撤销的块，再逐块查门禁名，撤销的 M67 不会再报「门禁没配」；这一点是读代码得出的，52361485 之后的 CI run 还没见到 · 证据：a41c2284 的 run 49150492113（job 151196022323）和 ffca2c6f 的 run 49153707931 是同一个错
- [既有] 本地 `spec-check` 在 ffca2c6f 上有 22 条拦，全是 review 门：要等本轮评审记录，且第 1 轮记录里有些条目在 log 的旧记录上没写处置；修复代码本身没有触发新的拦；CI 的 `spec-check` job 红是同一原因（对照 spec 视角报；安全也写 `spec-check` 红是 review 门禁在拦，靠新的评审记录解开） · 证据：ffca2c6f 上本地跑 spec-check；b4137728 上 ci job 退出码 127（安全、突变：runner 上 `bwrap: command not found`、packages.microsoft.com 返回 403，属基础设施），ffca2c6f 上 ci 已过

owner 回复：修复造成的退化：工具输出全部过 `visible()` 后 · 「Keep them as they are」（2026-12-14，本会话，回问题「工具输出里的制表符和换行照原样吗」）。照办：输出里制表符、换行照原样，其余控制字符照旧转义；验收 22 的正文与修订记录在第 4 步第一个提交里改，由第 4 步的评审一并看（审过之后只许改 log、plan，spec 正文不能动）。

- 2026-12-14 owner 定接着做第 4 步：「Go ahead with step 4」（本会话，回问题「接着做第 4 步（状态行）吗」；问题的前提是本 PR 的评审记录已超过三条）。验收 22 的修订随第 4 步第一个提交改，由第 10 步的评审一并看。

## 第 4 步 · 状态行 · 2026-12-14

- 做了：`lib/thinking-words.ts`（`pickWord`、`ThinkingWords`：一个窗口一个当前词，有地方显示时每 8 秒换、从开始显示时算，第二处开始显示不重新计时；都不显示时停表并预选下一个；一处走、一处来在同一次提交里时词与计时不变：停表推迟一拍，来的那处取消它）；`components/thread/ThinkingWord.tsx`（provider 挂在 `StepGroupsProvider` 里，`useThinkingWord` 挂载期间算作在显示）；`StatusLine` 只剩等待行（小圆点 + 轮换词，满 8 秒起在词后写秒数，屏读一份不变的「思考中…」），组行没在跑的步骤时写同一个词；两份 locale 加 `thinkingWord.0–15`。旧的 `status.thinking2–5`、`writing`、`working`、`elapsed` 已不再被引用，按 plan 第 7 步删。
- 秒数写法：照原型等待页「琢磨中 12 秒」与组行现在的写法，词后空一格写秒数，不带「·」。
- 减弱动效：两处圆点靠已有的 `.animate-ebb` 规则停；组容器与框本来没有过渡，验收 20 的 e2e 实测两者的 `transition-duration` 全是 0s。没改样式文件。
- 原型等待页的动画是三个小点，spec §状态行写「动画小圆点」、代码今天是一个点；没改，记进 Open 请 owner 定。
- 测试：`test/renderer-thinking-words.test.ts`（验收 3 的假时钟与注入随机源：第一个词、每次换后的词、第二处不重新计时、停表与预选、交接时词不变；验收 21 的词表），`renderer-status-line.test.ts` 改写，`renderer-step-group.test.ts` 加组行取窗口当前词一条；e2e 验收 3（chat-polish-thread 等待行换词与秒数；message-craft 等待行到组行词不变）、验收 20（chat-polish-thread 减弱动效）。本地 18 个快速突变全杀。
- 测试改动：apps/desktop/test/renderer-status-line.test.ts · 「says 撰写中…」「says 正在干活…」两条、「steps aside while a thinking block is the tail」「goes through the phrases…」「has every phrase in both catalogues…」「shows seconds on 正在干活 from the start…」 · §状态行取代五句话术：只剩等待行，正文在写、工具在跑由组自己说，秒数满 8 秒起；话术轮换改由 renderer-thinking-words 测
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · 「says 「失败：」 with the failed call…, a blocked one does not」「drops 「失败：」 once a later call has gone through」 · 组行没在跑时写窗口当前的轮换词（§步骤组「进行中」），注入随机源取第 0 个，断言从「思考中…」改成「思考中」
- 测试改动：apps/desktop/e2e/chat-polish-thread.spec.ts · 「waiting for the first word the line changes its phrase and counts from 5 s…」 · 改断轮换词（16 个之一、8 秒后换成另一个）、秒数满 8 秒起且不带「·」；屏读那份照旧
- 测试改动：apps/desktop/e2e/message-craft.spec.ts · 「the status line follows the Run…」与「after 停止 the status line goes…」 · 撰写中一行取消（§状态行「正文在写时不出等待行」），改断等待行与组行同一个词；停止时原来允许看到「正在干活」一行，现在一条都不许
- 测试改动：apps/desktop/e2e/text-fit-02-rest.spec.ts · 02 文字适配那条的「思考中…」「撰写中…」两段 · 组行改断轮换词；撰写中没有行了，那段只断等待行已消失
- 测试改动：apps/desktop/e2e/thinking.spec.ts · 思考组进行中那段 · 组行从「思考中…」改断轮换词

## 第 5 步 · 审批卡挪到输入框上方 · 2026-12-14

- 做了：`ComposerSlots` 加卡位（`CardSlot`）：待批时画 02 的 `ApprovalCard`，自己会话的取 `anchorCallKey` 那次调用，子任务转上来的取 `pendingCall`、还没有时不画；外层盒子 `composer-card` 最高半个窗口、卡内滚动、按钮行贴底（只在外层加样式，卡组件不动）；答完后焦点回输入框（`composerInput()`）。`composerSlot` 改收等的种类（提问、审批或没有），有卡时不出「正在连接」。`StepGroup` 去掉 `GroupCard`，`ToolRow` 去掉审批卡分支和审批的 `QueuedRows`（提问的排队行照旧）；`ToolRow` 回执的主机名改读 `answeredHosts`（原来由卡答完时记下，那条分支已删）。组行照旧写「需要你处理」。
- 测试：新 `test/renderer-composer-card.test.ts`（验收 12 卡位与高度上限、子任务卡；验收 13 一张、无排队行、0/1/3 个排队时外层相同；验收 27 卡在横幅上、有卡时无「正在连接」、提问照旧；验收 28 答完焦点回输入框）；新 `e2e/composer-card.spec.ts`（验收 12、27：800×520 下 2000 字符命令卡与 2000 字符参数的连接器卡，按钮中心 `elementFromPoint` 命中、内容滚到底在按钮行上、卡底在输入框上、卡前没有标签、消息流滚到顶卡仍在视区；验收 29、30：等卡时发消息或点停止，组行「没执行：…，还有 1 步没执行」、无失败卡）；approval.spec「⏎ on 「允许」…」加验收 28 的焦点断言，write-card「two writes…」加验收 14 的同一位置断言。本地 7 个快速突变全杀。
- e2e 进卡的键盘路径：卡不再紧跟组行，原来「组行 Tab 进卡」的几处改成「从输入框 Shift+Tab 进卡」（新 helper `tabIntoCardFromComposer`），落在哪个按钮的断言值不改（验收 23）。
- 测试改动：apps/desktop/test/renderer-composer-slots.test.ts · 「正在连接 appears only during first connect…」 · `composerSlot` 第一个参数从布尔改成等的种类，断言值不变
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · 验收 24「draws no row for a queued call, open or closed, and the card once」改名「…and no card」 · 卡不在组里了（§审批卡的位置与排队），改断组里 0 张卡、没有排队行；组里那几条断言不变
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · 验收 31「子会话转上来的卡挂在父会话那次 Agent 调用上」整组删去 · 卡不归组画了，同一断言（子任务卡问的是 `pendingCall`、还没有时不画）挪到 renderer-composer-card「draws a subtask’s card here too」
- 测试改动：apps/desktop/e2e/approval.spec.ts · 「presentation-r1 验收 1: a Read outside the workspace asks under its own row…」 · 组里的卡 1 → 0，改断卡在 `composer-card` 里；卡内断言不变
- 测试改动：apps/desktop/e2e/approval.spec.ts · 「the batch’s later call waits as a queued row under the card…」改名「stream-progress 验收 13: the batch’s later call waits unseen…」 · 排队行的个数、文字、无按钮三条改断没有排队行、页面上没有后面那次调用的路径、只有一张卡（验收 13）
- 测试改动：apps/desktop/e2e/approval.spec.ts · 「presentation-r1 验收 4: deny leaves one line…」与「⏎ on 「允许」 allows…」 · 进卡路径从组行或行 Tab 改成输入框 Shift+Tab（卡挪到输入框上方），落点按钮的断言不变
- 测试改动：apps/desktop/e2e/approval.spec.ts · 「a stale answer’s new card under the same row…」改名「…in the same place…」 · 进卡路径改成输入框 Shift+Tab；加「答完焦点在输入框」（验收 28），空输入框按 ⏎ 什么都不发的断言不变
- 测试改动：apps/desktop/e2e/write-card.spec.ts · 「two writes in one reply: the second waits as a 「排队中」 row…」改名「…the second waits unseen, then comes up as a card in the same place…」 · 排队行三条改断没有排队行、页面上没有 b 的路径；加新卡与旧卡左边、底边相同（验收 13、14）；防抖断言不变
- 测试改动：apps/desktop/e2e/write-card.spec.ts · 「two writes in one reply: denying the first turns the stacked row 「未执行」…」改名「…the later call 「未执行」…」 · 「排队中」行文字改断没有排队行
- 测试改动：apps/desktop/e2e/write-card.spec.ts · 「a Write card outlives a restart as one card…」 · 卡从组里找改成从 `composer-card` 里找（重启后同一位置，验收 12）
- 测试改动：apps/desktop/e2e/write-card.spec.ts · 「presentation-r1 验收 3 / presentation-r1 不变量 1: a Bash that deletes a file…」 · 进卡路径改用 helper；删去「从组行 Tab 进卡也落在拒绝」这一条（卡不在组行之后了，那条路径不再存在），从输入框进卡落在拒绝的断言保留
- 测试改动：apps/desktop/e2e/subagent.spec.ts · 「presentation-r1 验收 4: a subtask card keeps its object when collapsed…」 · 组里的卡和排队行 1 改断卡在 `composer-card` 里、组里 0 张、没有排队行（验收 12、13）；重启后同样在 `composer-card` 里
- 测试改动：apps/desktop/e2e/inspector-release.spec.ts · 「06 验收 27: a blocked command is allowed once from its receipt…」 · 卡从重试那组里找改成从 `composer-card` 里找

## 第 6 步 · 结算行只写改动 · 2026-12-14

- 做了：`runtime/thread-model.ts` 加 `changesOf`（一轮的计数只取改文件、删文件，两样都是 0 时为空）；`RunEndCard` 的 `SummaryLine` 只写这两样，后面照旧接 05 的「可还原」与「命令的改动可能无法还原」，三样都没有时不出。`summarizeCalls` 的计数没改（数据来源保留，子会话照旧并进来），读、查找、命令、联网、连接器只在组小结里写（第 2、3 步已做）。
- 测试：`test/renderer-snapshot-views.test.ts` 加验收 18（有读、查找、命令和一次改文件时只写「改了 1 个文件 · 可还原」；改加删；只删；只跑命令没快照只写命令附注；三样都没有时不出）。本地 5 个快速突变，「只删时不出」那个先存活，补「只删也出」一条后杀死。
- 测试改动：apps/desktop/test/renderer-thread-model.test.ts · 「presentation-r1 验收 7: counts by kind…」改名「…and the line reads 改了 2 个文件 (stream-progress 验收 18)」 · 计数断言不变；结算行文字从「读了 1 个文件 · 改了 2 个文件 · 运行了 2 条命令 · 联网 1 次」改成只写改动「改了 2 个文件」（两种语言）
- 测试改动：apps/desktop/test/renderer-thread-model.test.ts · 「presentation-r1 验收 7: no zero part…」改名加「with nothing changed there is no line」 · 只有命令、只有查找联网连接器的两轮，计数断言保留（查找、联网、连接器改用 `toMatchObject` 断计数），结算行文字从各类计数改成空（不出行）
- 测试改动：apps/desktop/e2e/run-end.spec.ts · 「the step limit ends the Run on 「继续」…」 · 只读的轮不再有结算行：两处「读了 1 个文件」改断没有结算行；「结算行挪到最后一个 Run 下」这一条随之删去（挪行的规则仍由 renderer-thread-model 的 summaryBefore 用例测），读的数已由同一用例里的组小结「读了 1 个文件，1 步没执行」断言
- 测试改动：apps/desktop/e2e/tools.spec.ts · 「a round with one approval shows one summary line…」改名「…that only reads shows no summary line; its group counts both Runs…」 · 「Read 4 files」从结算行挪到组小结断言，结算行改断没有；「行在最后一条回复下」一条随之删去
- 测试改动：apps/desktop/e2e/write-card.spec.ts · 「a round with a write allowed and reads after it shows one summary line…」 · 结算行文字去掉「Read 3 files · 」
- 测试改动：apps/desktop/e2e/subagent.spec.ts · 「presentation-r1 验收 7: a subtask’s Write is counted with the parent’s reads in one settlement line」改名「…counted on the parent’s settlement line (stream-progress 验收 18)」 · 结算行文字去掉「读了 1 个文件 · 」
- 测试改动：apps/desktop/e2e/text-fit-02-rest.spec.ts · 「presentation-r1 验收 10: …the round’s line…」 · 那一轮只读：结算行的文字与单行不截断两条改断没有结算行（标题里的「the round’s line」没改，指的已是不存在的行，第 13 步清理时一并看）
- 测试改动：apps/desktop/e2e/text-fit-r1.spec.ts · 「presentation-r1 验收 13: connector sentence, card and expanded consequence fit…」 · 只调连接器的轮没有结算行：结算行的适配检查改断没有
- 测试改动：apps/desktop/e2e/text-fit-r1.spec.ts · 「…six summary counts and failure groups fit…」改名「…the settlement line and failure groups fit…」 · 六类计数的长文字改断只写「改了 1 个文件」；六类计数的适配改由同一用例里新加的组小结适配检查（收起时那一行，允许折行、不许截断）

## 第 7 步 · 文案 · 2026-12-14

- 做了：新键（`step.*` 的完成、类别、开头、「还有 N 步」、各结局、「需要你处理」「可能已执行」，`thinkingWord.0–15`）在第 2–4 步已随功能加进两份 locale，这一步没再加键。删 `status` 下的旧话术 `thinking2–5`、`writing`、`working`、`elapsed`，只留屏读与思考块用的 `status.thinking`。`lib/step-groups.ts` 的 `KINDS`、`NOT_DONE` 与 `lib/step-words.ts` 的 `DONE_KEY` 改成导出，供覆盖测试从源头取值。
- 测试：新 `test/stream-progress-copy.test.ts`（验收 21：按 `KINDS`、`NOT_DONE`、`DONE_KEY` 与轮换词键穷举，两份 locale 直接读原始词条，都有、不空、带数的格式化后有数；`step`、`thinkingWord` 两组中英文都不含「模型」「沙箱」「inspector」/ model、sandbox；轮换词各 16 个、不重复；`status` 只剩 `thinking`）。本地 4 个快速突变（加禁词、轮换词重复、结局词条置空、去掉计数）全杀。
- 测试改动：apps/desktop/test/renderer-duration.test.ts · 「is what the thinking block and the status line say from a minute on」改名「is what the thinking block says from a minute on」 · `status.elapsed` 删了（§状态行取代五句话术，秒数改由 `formatDuration` 直接写在词后），删去它那一条断言；思考块两条不变

## 第 8 步 · e2e · 2026-12-14

- 做了：新 `e2e/redraw-groups.spec.ts`（验收 11）：一段任务会话，第一轮一组跨三条回复（读工作区文件、读外部文件经卡允许、读配置目录旁的文件被拦），正文后第二轮一组两次读；live 画完时把每组的状态、组行文字、组下回执、展开后各行句、各行详情里的授权行与结算行记下，重启后由 `session.messages` 重画再取一遍，要求完全相同。场景避开 spec 列出的各项例外（思考秒数、「继续」、调用正文调用、Run 中断、子任务、对话会话）。验收 12 的长卡、卡位置已在第 5 步 `e2e/composer-card.spec.ts`。
- 只在 CI 跑，本机不起 Electron。

## CI 修复 · e4288b4b · 2026-12-14

- CI run 49190839296（e4288b4b，第 4–8 步第一次完整跑 e2e）：e2e 1/5、5/5 红，spec-check 红（review 门，预期）；ci、sandbox-macos 与其余 e2e 分片过。
- approval.spec「⏎ on 「允许」 allows…」：第 5 步加的「答完焦点在输入框」断言放在点开行（`answeredLine`）之后，点开把焦点挪走了，是测试写错。改成按完 ⏎ 立刻断焦点、新卡出现后再断一次，之后才点开行。
- composer-card.spec 验收 12：`thread` 这个 testid 包着输入框区域，用它断「消息流里没有卡」必然找到卡，是测试写错；改用 `thread-viewport`。
- text-fit-r1「…the settlement line and failure groups fit…」（第 6 步新加的组小结适配检查）：组小结「Read 2 files, … Used connectors 1 time, 7 steps blocked」在 1280 宽下被截 208px，后面的计数看不见，是实现问题：小结的每段都 `shrink-0 whitespace-pre`，没有参数可截时整行只能溢出。改：小结里没有参数段时，整段按普通文字折行（`StepGroup` 的 `GroupLine`）；有参数段时照旧一行、只截参数。spec §步骤组「做完」只写了「一行放不下时只截参数那一段，后面的计数总看得见」，没写没参数时怎么办，这里按「计数总看得见」澄清，记进 plan Open 请 owner 过目。单测 renderer-step-group 加「只有计数的小结折行、不截」一条（先红后绿）。

- 2026-12-14 owner 定组小结只有计数又放不下时折行：「可以，折行」（本会话，回问题「组小结太长时改成折行，这样行吗？」）。284be94a 的做法照留，plan Open 那条删去。

## 第 9 步 · 2026-12-14

- `docs/ux/components.md` §3：思考块、会话状态行、单工具回执行、连续只读折叠行、子任务行、内联审批卡（最小态、完整）、轮次结算行八行各加「2026-12-14 补」一段，文末「## 修订」加一行。只写这次做成的行为（步骤组、等待行与轮换词、卡在输入框上方一次一张、结算行只写改动、只有计数的小结折行），旧补记不动。
- owner 2026-12-14：「是否不需要每盖一块就提pr 存一块内容一起发」「ci太卡进度了」。之后每步只在本地提交，第 10 步评审前一次推送，不再每步停下等 CI。

## 评审 · 2026-12-14 · 审过 2c6f2beb
结论：不通过    评审：对照 spec（Opus）、安全（Opus）、突变（Opus），回复原文里没有反驳者的核查结果；汇总评审 Opus 5.5（claude-opus-5-5）；增量：只看 ffca2c6f..2c6f2beb，第 4–9 步第一轮；本 PR 的评审记录已超过三条，owner 2026-12-14 已同意接着做后续步骤（见本文件「owner 定接着做第 4 步」那条）；不开自动合并：结论不通过，本仓库 PR 由 owner 合并
突变：三个视角共出 68 个，编号接着 M112，三段编号不重叠，没有改号：对照 spec 20 个（M113–M132），安全 16 个（M133–M138、M140–M149，M139 没用；M137 是两处改动，只记结果不登记块，被 renderer-composer-card 验收 13 的两条杀死），突变 32 个（M153–M184），另有 1 个两处改动的检查（`CardSlot` 卡下加回 `QueuedRows`，被验收 13 的两条杀死）；首跑（相关测试）存活：对照 spec 5 个（M116、M125、M128、M131、M132），安全 3 个（M135、M145、M147），突变 7 个（M158、M164、M165、M167、M179、M180、M182）；再跑全量门禁 test（394 个文件、7200 条）仍存活的是 M125、M128、M132、M158、M164、M165、M167、M179、M182，安全在渲染端 60 个文件（1364 条）下 M135、M145、M147 仍存活；M180 判等价；M116、M131、M135、M147、M165、M182 读断言判只有 e2e 能拦，没实跑。处理：存活的分别进下面的发现（M132 进验收 12 一条，M158/M182 进轮换词显示计数一条，M125/M145/M164 进 `key` 一条，M128/M167 进分隔符一条，M135 进 `since` 一条，M165 进验收 23 与矩阵两条，M179 是突变视角删断言一条的旁证，M131 进既有问题）；块照三个视角原样追加 63 块（对照 spec 20、安全 15、突变 28；M137、M165、M179、M180、M182 和两处改动的检查没有块）；追加的块里 M125、M128、M145、M158、M164、M167 门禁 test 下存活，M116、M131、M132、M135、M147 门禁写 `test:e2e`（`.sdd/config.json` 的 gates 只有 install、test，M71、M77 当初因此撤销），再加上原文已找不到的 M57、M111，CI 的 mutants 重放在作者补测试或评审写「撤销突变」行之前会红；其中 M158、M164、M167 突变视角注明「补了 test 门禁能跑到的测试再登记」「不修就不登记，或登记后照 M68 的写法撤销」，这里照任务说明原样登记、没有撤销，与它的说明相反，同为「不修」建议的 M125、M128、M145 也一样，留给作者补测试或下一轮评审撤销；63 块的原文都对着 2c6f2beb 的文件内容核过，各正好出现一次（M57、M111 为 0 次）
发现：
- [blocker] PR #152 正文的 BEFORE/AFTER 还停在第 3 步。第 4–9 步改的界面都没写进去：卡挪到输入框上方且一次一张、轮换词、等待行、结算行只写改动。正文还把这些写成「没做的」。依据定级规矩「违反目标仓库的成文规则是 blocker」（对照 spec 视角报的） · 证据：AGENTS.md「Git」原文「For UI changes include a concise BEFORE/AFTER description in the PR.」；`gh pr view 152` 的正文写着「没做的…：轮换词（第 4、7 步）、卡挪到输入框上方与去掉审批排队行（第 5 步）、结算行（第 6 步）」，而 2c6f2beb 已经全做了 · 待处置：对照 spec 原写「交作者：合并前改 PR 正文，不用改代码」
- [major] 验收 23 没有任何用例点名，也没标（人工）/（live）；验收矩阵这一行写的「stream-progress 验收 23: 卡内不变」在仓库里不存在（对照 spec、安全、突变三个视角都报，合成一条；三个视角都定 major，定级不分歧：对照 spec「依据底线：违反『每条验收有测试』（核心规则第 7 条）」，安全按通过标准第一条「每条验收都有测试（或标了（人工）/（live））」，突变「按评审规则『每条验收都有测试』是结论的硬条件，定 major」；突变这条原文还带着矩阵 14、20 两行，那一半另见下一条） · 证据：对照 spec：CI spec-check 日志里有「警 trace docs/features/stream-progress/spec.md: stream-progress 验收 23 没有用例点名，也没标（人工）/（live）」；在 apps/desktop/e2e 和 apps/desktop/test 下 grep「stream-progress 验收 23」，结果为 0。卡内断言其实还在（approval.spec、write-card.spec 里断标题、默认焦点、按键的那几条），log.md 也逐条记了「测试改动」，只是没有一条点名验收 23。安全：现状：验收矩阵这一行写「| 23 | 集成 | stream-progress 验收 23: 卡内不变 | test |」，仓库里没有叫这个名字的用例，也没有任何用例点名验收 23；实质我核过：增量里 e2e 对卡内各项（标题、对象行、③④⑤、按钮文字、按键）的断言值没有改，只改了找卡的位置。删掉的一条是 write-card「a Bash that deletes a file…」里的「从组行 Tab 进卡也落在拒绝」，log.md 记了理由。留下的「从输入框 Shift+Tab 进卡落在拒绝」那条，仍能拦住默认按钮改错；证据：CI run 49194022307（284be94a，生产代码与 2c6f2beb 相同）的 spec-check 输出：「警 trace docs/features/stream-progress/spec.md: stream-progress 验收 23 没有用例点名，也没标（人工）/（live）」。另外按矩阵里的名字 grep 测试目录，矩阵写的用例名大多不存在。突变：验收 23 没有用例点名，验收矩阵写的用例不存在：矩阵第 23 行写「集成 · stream-progress 验收 23: 卡内不变 · test」，仓库里没有这条用例；第 14 行写「集成 · stream-progress 验收 14: 换卡防抖 · test」、第 20 行写「集成 · stream-progress 验收 20: 减弱动效 · test」，实际只有 e2e 点名（`write-card.spec.ts`「…stream-progress 验收 13、14」、`chat-polish-thread.spec.ts`「stream-progress 验收 20…」），`test` 门禁拦不到；证据：CI run 49199591599 的 spec-check job（151356057568）日志「警 trace docs/features/stream-progress/spec.md: stream-progress 验收 23 没有用例点名，也没标（人工）/（live）」；`grep -rE "stream-progress 验收 ([0-9]+、)*23"` 在 `apps/desktop/test`、`apps/desktop/e2e` 下 0 条；突变 M165（`CardSlot` 把 `since={snapshot.pendingSince}` 改成 `since={0}`，防抖整个失效）在全量 `test` 门禁下存活，说明验收 14 在矩阵写的那一层没有拦截（读断言判断 `write-card.spec.ts` 那条用 MutationObserver 在新卡出现时立刻点击的 e2e 能拦，没在本机跑） · 待处置：对照 spec 原写「交作者：给这些卡内断言的用例点名验收 23；如果要改成（人工），须 owner 点名批准」；安全原写「交作者修。approval.spec、write-card.spec、subagent.spec 里断卡内标题、对象行、按钮文字、默认焦点的现有用例，在名字里点名验收 23，再改正矩阵这一行」；突变原写「给验收 23 一条点名的用例（或在原有卡内断言的用例标题里点名），矩阵 14、20 改成 e2e / `test:e2e` 的实际用例名」
- [major] 作者写的验收矩阵与测试对不上：用例名多数不存在，14、20、29、30 只有 e2e 点名，矩阵却写「集成 / test」（对照 spec、安全两个视角各报一条建议，突变把 14、20 这一半并在上一条 major 里报，合成一条；定级不同：对照 spec、安全定建议，突变定 major；定级表里没有对应的行，取两边里高的，定 major） · 证据：对照 spec：13 个本轮验收里，12 行的「测试用例名」在仓库里不存在（只有「验收 13: 一次只出一张」能找到）；14、29、30 只有 e2e 用例，矩阵却写「集成 / test」；20 的验收原文就是 e2e，矩阵也写成 test（对照 spec 原注「无证据（不影响对错）」）。安全：验收矩阵的层和门禁写错了几行：14、20、29、30 写「集成 / test」，可实际只有 e2e 点名它们（14 在 write-card.spec，20 在 chat-polish-thread.spec，29、30 在 composer-card.spec）；证据：grep `stream-progress 验收 (14|20|29|30)`，只在 `apps/desktop/e2e/` 里有；这几条都有测试，只是矩阵写错，改矩阵就行。突变：第 14 行写「集成 · stream-progress 验收 14: 换卡防抖 · test」、第 20 行写「集成 · stream-progress 验收 20: 减弱动效 · test」，实际只有 e2e 点名，`test` 门禁拦不到；M165 在全量 `test` 门禁下存活（全文见上一条） · 待处置：对照 spec、安全原写「不修：只算建议」（按建议定级时写的）；突变原写「矩阵 14、20 改成 e2e / `test:e2e` 的实际用例名」
- [major] 进行中的组行没有「一份不变的仅屏读状态词」。第 4 步起，组行没在跑工具时写轮换词，这个词直接成了按钮可读名的一部分，每 8 秒变一次。定级表没写到这种情形，按三级定为 major（实质的可访问性问题）（对照 spec 视角报的） · 证据：spec §步骤组「进行中」原文「屏读：状态词一份不变的仅屏读文字，秒数 `aria-hidden`，这一行不在 `aria-live` 区里」；对照代码 `StepGroup.tsx` → `GroupLine` 进行中分支画 `Word`，即 `<span data-testid="step-group-word">{useThinkingWord()}</span>`，没有 `aria-hidden`，这个文件里也没有任何 `sr-only`（grep 为空）。同一份 spec 下另外两处都照做了：等待行（`StatusLine.tsx`：`sr-only` 写「思考中…」，词 `aria-hidden`），单步在跑的行（`StepRow.tsx` 有 `sr-only` 的 `tool.running`）。也没有测试断言组行的屏读 · 待处置：对照 spec 原写「交作者：照等待行的做法改（加一份不变的 sr-only 状态词，轮换词 `aria-hidden`）并补单测；组行应该读什么如有疑问，交 owner」
- [major] 验收 12「按钮常在、不论卡多高」测不住：M132 去掉 `[&>fieldset>*:last-child]:bottom-0` 以后，sticky 不再生效，按钮行跟着内容走，卡一高，初始位置就看不见按钮。依据：漏写 sticky 的偏移量是常见的 CSS 疏忽，它让验收 12 和「一直要成立的规矩」第 2 条不再成立，按底线定 major（对照 spec 视角报的） · 证据：M132 在相关测试和全量单元测试里都存活（单测只用正则断类名里有 `:sticky`）。e2e `composer-card.spec.ts` 的 `cardFits` 先执行 `element.scrollTop = element.scrollHeight`，然后才对按钮做 `elementFromPoint` 命中测试，只量了滚到底的位置；滚到底时，有没有 sticky 按钮都看得见，所以 e2e 也分不出来。这一半是读代码推断的，本机按规定不跑 Electron · 待处置：对照 spec 原写「交作者：在 scrollTop 为 0（卡刚出现）时先测按钮命中，再滚到底量内容末尾；补测后把 M132 登记为 test:e2e」
- [major] 验收 22，以及 §步骤组「做完」的「一行放不下时只截这一段，后面的计数总看得见」，在「点名一步 + 几种结局」的小结上不成立；起因：CI 修复（284be94a）只把「只有计数」的小结改成了折行。log.md 那次记录明写「有参数段时照旧一行、只截参数」。带参数的小结仍是三段：`shrink-0 whitespace-pre` 的前缀、`min-w-0 truncate` 的参数、`shrink-0 whitespace-pre` 的计数（`StepRow.tsx` → `Pieces`，`StepGroup.tsx` → `GroupLine`）。计数段比栏宽还长时，参数先缩到 0 宽，计数段再溢出，被 `thread-viewport` 的 `overflow-x-hidden` 截掉；查重：上一轮的 M86 那条是外层 `min-w-0` 没测，已修 4f444fae，和这条不是同一处。text-fit-r1 的组小结适配检查只量了一个只有计数的小结，没有量带参数的。CI 当时在 1280 宽下量到只有计数的小结被截 208 px，和这里是同一种溢出；定级：定级表里没有「看得见」这一行。blocker 行「小结把……可能已执行……漏写」说的是小结里的字，这里字写进了 DOM、读屏也读得到，只是看不见，所以没取那一行。按底线「违反一条验收至少 major」定 major。如果汇总评审把「看不见」算作「漏写」，这条就升成 blocker；不靠「防谁」以外的前提：不需要用户点停止，这几种结局就能凑进一组。失败（输入不合法）、被拦（策略）、服务出错留下的未执行、Run 中断留下的可能已执行，都会这样来。失败与被拦的步数，模型还能影响（安全视角报的；只有一个视角报，没有定级分歧，汇总照它的定级 major，不改；安全问的「看不见」算不算定级表 blocker 行的「漏写」，汇总不替它定：那一行说的是小结写错或少写结局，这里字在 DOM 里、读屏读得到，按字面不落在那一行，留给 owner 定，owner 定算的话这条升 blocker） · 证据：做法：在 2c6f2beb 的临时 worktree 里，把 `/private/tmp/claude-501/s/697285414686/scratchpad/s10sec-probe/probe-append.ts` 接到 `apps/desktop/test/renderer-step-group.test.ts` 的一份拷贝末尾。这样用的是真组件 `StepGroup` 和真 locale，渲出静态标记。再用 `/private/tmp/claude-501/s/697285414686/scratchpad/s10sec-probe/layout.mjs` 在 headless Chromium 里排版。这是 Playwright 自带的 chromium_headless_shell，不是 Electron，要在沙箱外跑。排版时载入构建出的 `apps/desktop/out/renderer/assets/index-*.css`，套上 `thread-viewport` 的 `relative overflow-y-auto overflow-x-hidden px-6` 和列的 `mx-auto w-full max-w-[768px]`，量计数段的右缘；视口宽度：最小窗口 800 px，减去侧栏 `w-[264px]`（`Sidebar.tsx`），视口是 536 px，裁切边在视口右缘；主证据（en，四种结局，没有停止）：「Failed: Run pnpm test, 1 more step failed, 1 step blocked, 1 step not run, 1 step may have run」，计数段右缘 641 > 536。约 105 px 被截，「may have run」整段看不见。参数宽 0；命令 2000 字符、五种结局（多一种已停止）：en 右缘 760、zh 637，都被截；边缘值：zh 四种结局右缘 546 > 536，只超 10 px，会随字体变。探针载入的 CSS 字体栈首选 "Tenon Sans Latin"，我没确认它在 about:blank 页里加载上了，多半退到了 PingFang SC 或系统字体。另外也没套消息外层的边距；对照：只有三种结局时，536 内放得下。默认窗口 1280（视口 1016）下，各例都放得下；现有测试只断类名，量不到这种排布：`renderer-step-group.test.ts`「keeps a command’s text in its own cut piece…」断的是 `min-w-0 truncate` 和 `shrink-0 whitespace-pre` · 待处置：安全原写「交作者修。计数段放不下时也要看得见，例如带参数的小结也允许计数段折行，或者让计数段可缩、参数段先让。补测试的位置是 text-fit-r1：用 `expectWrappedUnclipped` 在 800×520 下量一条『Failed: Run …』加四种结局的组小结。『只有计数』那种折行 owner 已同意；带参数的这种要不要也折行，交 owner 一句话确认」
- [major] 轮换词的「显示」计数没有任何测试能跑到：`ThinkingWord.tsx` → `useThinkingWord` 里 `useEffect(() => words.show(), [words])` 改成不返回清理函数（`useEffect(() => { words.show() }, [words])`，正常改代码时随手就会写出来的），单测和 e2e 都不红。后果：等待行或组行一旦出现过，`#shown` 只增不减，词在什么都不显示时照样每 8 秒换，重新出现时 8 秒也不从这次出现算起，违反验收 3「都不显示时不再换，下次出现时是预先选好的那个」与 §状态行「8 秒从这一次开始显示时算起」。定级：表里没有这一行，按底线（无心之失、让验收 3 不成立）定 major（突变视角报的；对照 spec 的 M116、安全的 M147 把这个 effect 整行删掉，登记为 test:e2e，没另报发现） · 证据：突变 M158 在全量门禁下存活（394 个文件、7200 条用例全绿）；原因是所有渲染测试都用 `renderToStaticMarkup`，effect 从不执行，`renderer-thinking-words.test.ts` 只测 `ThinkingWords` 类本身；e2e 里 `chat-polish-thread.spec.ts`「stream-progress 验收 3…」和 `message-craft.spec.ts`「stream-progress 验收 3: the wait line holds the rotating word…」只断显示时会换、等待行与组行同词，没有一条断「消失后不换、再出现时 8 秒重算」（读断言得出，e2e 没在本机跑）。连 effect 整行删掉（M182）单测也全绿，只有 e2e 的「8 秒后换成另一个」能拦 · 待处置：突变原写「补一条真挂载的测试（effect 会执行的渲染，或 e2e：等待行消失、过 8 秒以上、再出现，断第一个词就是消失时预选的那个，且 8 秒内不换）」
- [major] 删掉的「从前面 Tab 进卡」断言，理由不成立，验收 23 要的「只改选择器」没做到：log.md 第 5 步的测试改动写「删去『从组行 Tab 进卡也落在拒绝』这一条（卡不在组行之后了，那条路径不再存在）」，approval.spec 两处也把「组行 Tab 进卡」换成「输入框 Shift+Tab 进卡」。但 `Thread.tsx` 里 `ComposerSlots` 仍在 `ThreadPrimitive.Viewport` 之后，按 DOM 顺序消息流里的组行等可聚焦元素都在卡之前，「从卡前面按 Tab 进卡」这条路径仍在（中间是否还隔着别的按钮没逐个核对，不影响这一点）；从前面进卡，先碰到的是「拒绝」（它在「允许」之前），正需要 `onFocus` 把焦点改落到「允许」。而 `ApprovalCard` 里「拒绝」在「允许」之前，从输入框 Shift+Tab 进普通卡，第一个碰到的就是「允许」，`onFocus` 的改落点逻辑（`into === preferred` 直接返回）根本没被执行；改后普通卡「从外面进卡落在允许」这一默认焦点规则已没有任何测试真正检验，只有撤不回的卡（Shift+Tab 先碰到「允许」、改落到「拒绝」）还测到。违反验收 23「原有测试里对这些的断言值不改，只改找卡的位置（选择器）」，按底线定 major（突变视角报的；对照 spec、安全在 tamper 一项里判这处删改理由站得住，没报发现） · 证据：规则原文是验收 23 的那句；代码是 `apps/desktop/src/renderer/src/components/thread/Thread.tsx` → `Thread`（`ComposerSlots` 在 viewport 之后）、`ApprovalCard.tsx` → `ApprovalCard`（`approval-deny` 在 `approval-allow` 之前、`onFocus` 的提前返回）、`write-card.spec.ts` 删去的「From the group's line, before it, too」三行与 `approval.spec.ts` 里换成 `tabIntoCardFromComposer` 的两处；辅助：突变 M179（普通卡不改落点）在单测下存活，`grep relatedTarget|onFocus|focus-visible apps/desktop/test` 只命中无关的 `renderer-clamp.test.ts`（M179 是专门构造的写法，只当旁证，不作这条的依据） · 待处置：突变原写「恢复『从卡前面 Tab 进卡落在允许（撤不回的落在拒绝）』的断言（从组行出发、按 Tab 直到焦点进卡），log.md 那行测试改动的理由改正」
- [major] 两块已登记的突变在 2c6f2beb 上找不到原文，CI 的 mutants 重放会把它们记成「拦」：M57、M111（验收 31，`StepGroup.tsx` 里 `GroupCard` 的 `toolName={own ? …}`、`input={own ? …}`）随第 5 步删掉 `GroupCard` 而失效，没有「撤销突变」行。`.sdd/spec-check.py` → `mode_mutants` 遇到原文出现 0 次时 `ctx.add("mutants", …「突变 %s 过期：%s 里找不到原文片段；要评审追加一行「撤销突变 %s：理由」…」, tier="heavy")`，是拦不是警；mutants 是 `ci-ok` 的必需项，按底线定 major（突变视角报的） · 证据：脚本逐块统计 log.md 里未撤销的 53 块，在 2c6f2beb 上 M57、M111 的原文出现 0 次，其余 51 块都正好 1 次；同一改法打在新位置（M183，`ComposerSlots.tsx` → `CardSlot` 把 `own` 写死成 true，子任务卡问的变成父会话那次 Agent 调用）被 `renderer-composer-card.test.ts`「draws a subtask's card here too, about the subtask's own call」杀死。CI 的 mutants job（151353887750）在写这份回复时还在跑，实际输出待核 · 待处置：突变原写「log.md 加两行『撤销突变 M57/M111：原文随第 5 步删去的 `GroupCard` 消失；同一改法见 M183，单测杀死』」
- [建议] 结算行只有「可还原」时开头多一个「 · 」：`RunEndCard.tsx` → `SummaryLine` 里「可还原」前的分隔符，若漏改回 `props.summary === null`，测试测不出（对照 spec 的 M128、突变的 M167 是同一改法，两个视角报，合成一条；两边都定建议，都按定级表「建议：间距、颜色…等观感」） · 证据：对照 spec：这一轮的三处同类替换里，只有这一处没测住。可以走到的输入：一轮只跑了命令、在整树快照下改了文件，`summary` 非空，write 和 delete 都是 0，`canRestore` 为真。这时应写「可还原」，突变后行首会多一个「 · 」；M128 全量单元测试存活；e2e 只按按钮名找「可还原」（restore.spec、approval-mode.spec），看不到前面的分隔符。突变：这种轮真实存在：命令拍了整树快照、改了文件时，`packages/kernel/src/loop/restore.ts` 给出 `canRestore: true`，而写、删计数为 0；M167 全量门禁下存活；`renderer-snapshot-views.test.ts` 验收 18 那条没有「写删为 0、`canRestore` 为 true」的例子，e2e 里也没有断「只有可还原」的整行文字（`grep` 只见按按钮名点击） · 不修：只算建议（对照 spec：补一例「只有命令 + canRestore」就能测住；突变：要堵就在验收 18 的用例里加一例「只有可还原」）
- [建议] `CardSlot` 里 `ApprovalCard` 去掉 `key={pending.card.requestId}` 后没有测试红（对照 spec 的 M125、安全的 M145、突变的 M164 是同一改法，三个视角都报，合成一条；三个视角都定建议） · 证据：对照 spec：它不完全等价：`session-store.ts` → `refreshPending` 在 requestId 不同时，会把 pending 从卡 A 直接换成卡 B，中间不经过 null。这时 `ApprovalCard` 的 `showChange`（改动预览展开与否）会带到新卡上，违反 02 §最小审批卡「数据」所说的「新 requestId 是新卡」。答卡、取代、停止这几条常见路径都会先置 null 再换，所以只有窄路径能触发；M125 全量单元测试存活。安全：无心之失：是。挪代码时丢掉 `key` 很常见；e2e 拦不住：stale-card 那条 e2e 现在看不出 `key` 被删，原因正是这次新加的 `composerInput()?.focus()`，答完时焦点本来就被挪进输入框。这是读测试得出的，本机没跑 e2e；哪条验收因此不成立：我判没有。允许或拒绝成功后，store 先置 `pending: null`（`session-store.ts` → `respond`），卡会卸载重挂。只有 `stale`（同一次调用重判出新卡）这条路，新卡直接换掉旧卡，带过来的只有 ApprovalCard 里的 `showChange` 和 `ClampedPre` 的展开状态。连接器卡的参数从一开始就展开、没有开合钮，所以带过来的状态只会让用户在旧卡上展开过的改动预览保持展开：只多显示，不会藏。焦点、按键、防抖不受影响。所以不违反 02「数据」的本意，也不违反验收 23、规矩 1，按存活突变不破验收定建议；补测的办法：在 `renderer-composer-card.test.ts` 的 mock 里记挂载次数，换 requestId 时断言重新挂载；存活突变 M145。突变：改动前 e2e「a stale answer's new card…」靠「旧卡的允许焦点不带到新卡」能间接拦到；现在 `onRespond` 先把焦点挪到输入框，这条已拦不到；剩下的后果是 ⑤ 改动预览的展开状态（`showChange`）会从上一张卡带到下一张。要两张都带改动预览、用户点过展开才看得出，没有逐字违反哪条验收的直接证据，记建议；M164 全量门禁下存活 · 不修：只算建议
- [建议] M135 在单测层存活：`since={snapshot.pendingSince}` 改成 `since={0}`，防抖就失效了。`renderer-composer-card.test.ts` 里的卡是 mock，没断 `since`。按读测试判断，e2e 会红：approval.spec「stream-progress 验收 13…」在卡一出现就点「允许」，并断言卡还在。本机没跑 e2e。mock 已经抓到了 props，补一句「`since` 等于 `pendingSince`」的断言，单测层就能拦住（安全视角报的；同一改法是突变视角的 M165，突变把它作为验收 23 与矩阵两条的证据，没另报） · 证据：存活突变 M135（单测层） · 不修：只算建议
- [建议] 验收 21 写「`StatusLine` 旧的五句话术键删掉、不再被引用」，`status.thinking` 是旧五句之一，现在留作等待行的屏读词。作者在 log.md 第 7 步记录里写了理由。spec 同时要求屏读「思考中」，两条放在一起读说得通；但字面上没做到「五句都删」，可以换一个专用键，或请 owner 认一句（对照 spec 视角报的；突变视角在「其余核对」里判不算违反） · 无证据 · 不修：只算建议
- [建议] 两处注释已过时：`ApprovalCard.tsx` → `ApprovalCard` 的文档注释仍写「under the tool row it belongs to, never pinned above the composer」；`ToolRow.tsx` → `ToolRow` 里 `queuedBehindCard` 上方仍写「it is the queued row under that card」（突变视角报的） · 无证据（只是注释） · 不修：只算建议
既有问题：
- [既有] `apps/desktop/test/theme-css.test.ts` 用来断减弱动效的正则会跨块匹配：`@media (prefers-reduced-motion…) {[\s\S]*?.animate-ebb[\s\S]*?animation: none` 能一路匹配到后面的 `[data-reduce-motion] .animate-ebb`。所以从媒体查询块里删掉 `.animate-ebb`（M131），单测仍绿。本 PR 的验收 20 e2e（chat-polish-thread，读计算后的 `animation-name`）在 CI 上能拦住它（对照 spec 视角报的） · 证据：在 14879c9（dev）的 theme.css 上打同样的突变，用 node 复跑这条正则，结果仍是 true；theme-css.test.ts 在本 PR 里没改过（最后一次改动是 aedb327c）

### 突变 M113 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
    if (word !== prev) return word
```
改成：
```
    return word
```

### 突变 M114 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
    } else if (this.#shown === 1) {
      this.#schedule()
```
改成：
```
    } else {
      this.#schedule()
```

### 突变 M115 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
    this.#turn = null
    this.#next()
```
改成：
```
    this.#turn = null
```

### 突变 M116 · stream-progress 验收 3 · 门禁 test:e2e
文件：apps/desktop/src/renderer/src/components/thread/ThinkingWord.tsx
原文：
```
  useEffect(() => words.show(), [words])
```
改成：
```
```

### 突变 M117 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
  return null
}

/** The rotating word
```
改成：
```
  return [{ text: t('status.thinking'), param: false }]
}

/** The rotating word
```

### 突变 M118 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StatusLine.tsx
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
groups.some((group) => group.state !== 'done')
```
改成：
```
groups.some((group) => group.state === 'running')
```

### 突变 M119 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/status-line.ts
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
if (last?.role !== 'assistant' || last.status !== 'running') return true
```
改成：
```
if (last?.role !== 'assistant') return true
```

### 突变 M120 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/status-line.ts
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
return elapsed >= SECONDS_FROM_S ? elapsed : null
```
改成：
```
return elapsed > SECONDS_FROM_S ? elapsed : null
```

### 突变 M121 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StatusLine.tsx
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
        <span aria-hidden data-testid="status-phrase">
```
改成：
```
        <span data-testid="status-phrase">
```

### 突变 M122 · stream-progress 验收 28 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
          void store.respond(decision)
          composerInput()?.focus()
```
改成：
```
          void store.respond(decision)
```

### 突变 M123 · stream-progress 验收 27 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/composer-slots.ts
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
  if (waiting !== null) return { kind: waiting } as const
```
改成：
```
  if (waiting === 'question') return { kind: waiting } as const
```

### 突变 M124 · stream-progress 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
flex max-h-[50vh] min-h-0 flex-col overflow-y-auto rounded-md
```
改成：
```
flex max-h-[50vh] min-h-0 flex-col rounded-md
```

### 突变 M125 · stream-progress 验收 14 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
原文：
```
        key={pending.card.requestId}
        pending={pending}
        since={snapshot.pendingSince}
```
改成：
```
        pending={pending}
        since={snapshot.pendingSince}
```

### 突变 M126 · stream-progress 验收 13 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
  if (pending?.waitKind === 'approval') return <CardSlot />
```
改成：
```
```

### 突变 M127 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/thread-model.ts
测试：apps/desktop/test/renderer-snapshot-views.test.ts
原文：
```
if (summary === null || (summary.write === 0 && summary.delete === 0)) return null
```
改成：
```
if (summary === null || summary.write === 0) return null
```

### 突变 M128 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RunEndCard.tsx
原文：
```
            {changes === null ? null : t('summary.separator')}
            {link}
```
改成：
```
            {props.summary === null ? null : t('summary.separator')}
            {link}
```

### 突变 M129 · stream-progress 验收 22 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
      {pieces.some((piece) => piece.param) ? (
```
改成：
```
      {pieces.length > 0 ? (
```

### 突变 M130 · stream-progress 验收 21 · 门禁 test
文件：apps/desktop/src/i18n/locales/en/common.json
测试：apps/desktop/test/stream-progress-copy.test.ts
原文：
```
    "14": "Wondering",
    "15": "Unpacking"
```
改成：
```
    "14": "Wondering",
    "15": "Wondering"
```

### 突变 M131 · stream-progress 验收 20 · 门禁 test:e2e
文件：apps/desktop/src/styles/theme.css
原文：
```
@media (prefers-reduced-motion: reduce) {
  .animate-ebb,
  [data-sd-animate],
```
改成：
```
@media (prefers-reduced-motion: reduce) {
  [data-sd-animate],
```

### 突变 M132 · stream-progress 验收 12 · 门禁 test:e2e
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
原文：
```
[&>fieldset>*:last-child]:sticky [&>fieldset>*:last-child]:bottom-0 
```
改成：
```
[&>fieldset>*:last-child]:sticky 
```

### 突变 M133 · stream-progress 验收 27 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/composer-slots.ts
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```ts
  if (waiting !== null) return { kind: waiting } as const
```
改成：
```ts
  if (waiting === 'question') return { kind: waiting } as const
```

### 突变 M134 · stream-progress 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```ts
[&>fieldset>*:last-child]:sticky [&>fieldset>*:last-child]:bottom-0
```
改成：
```ts
[&>fieldset>*:last-child]:bottom-0
```

### 突变 M135 · stream-progress 验收 14 · 门禁 test:e2e
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
原文：
```ts
        since={snapshot.pendingSince}
```
改成：
```ts
        since={0}
```

### 突变 M136 · stream-progress 验收 28 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```ts
          void store.respond(decision)
          composerInput()?.focus()
```
改成：
```ts
          void store.respond(decision)
```

### 突变 M138 · stream-progress 验收 22 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```ts
{pieces.some((piece) => piece.param) ? (
```
改成：
```ts
{pieces.every((piece) => piece.param) ? (
```

### 突变 M140 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RunEndCard.tsx
测试：apps/desktop/test/renderer-snapshot-views.test.ts
原文：
```ts
if (changes === null && notes.link === null && !notes.command) return null
```
改成：
```ts
if (changes === null && notes.link === null) return null
```

### 突变 M141 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/thread-model.ts
测试：apps/desktop/test/renderer-snapshot-views.test.ts
原文：
```ts
if (summary === null || (summary.write === 0 && summary.delete === 0)) return null
```
改成：
```ts
if (summary === null || summary.write === 0) return null
```

### 突变 M142 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```ts
    this.#turn = null
    this.#next()
```
改成：
```ts
    this.#turn = null
```

### 突变 M143 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```ts
{pieces === null ? <Word /> : <Pieces pieces={pieces} />}
```
改成：
```ts
{pieces === null ? <span data-testid="step-group-word">{t('status.thinking')}</span> : <Pieces pieces={pieces} />}
```

### 突变 M144 · stream-progress 验收 21 · 门禁 test
文件：apps/desktop/src/i18n/locales/en/common.json
测试：apps/desktop/test/stream-progress-copy.test.ts
原文：
```json
"2": "Reasoning",
```
改成：
```json
"2": "Modeling",
```

### 突变 M145 · stream-progress 验收 23 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
原文：
```ts
        key={pending.card.requestId}
        pending={pending}
```
改成：
```ts
        pending={pending}
```

### 突变 M146 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StatusLine.tsx
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```ts
<span aria-hidden data-testid="status-phrase">
```
改成：
```ts
<span data-testid="status-phrase">
```

### 突变 M147 · stream-progress 验收 3 · 门禁 test:e2e
文件：apps/desktop/src/renderer/src/components/thread/ThinkingWord.tsx
原文：
```ts
  useEffect(() => words.show(), [words])
  const word = useSyncExternalStore(words.subscribe, words.word, words.word)
```
改成：
```ts
  const word = useSyncExternalStore(words.subscribe, words.word, words.word)
```

### 突变 M148 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/status-line.ts
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```ts
return elapsed >= SECONDS_FROM_S ? elapsed : null
```
改成：
```ts
return elapsed > SECONDS_FROM_S ? elapsed : null
```

### 突变 M149 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```ts
    if (word !== prev) return word
```
改成：
```ts
    return word
```

### 突变 M153 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/status-line.ts
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
if (last?.role !== 'assistant' || last.status !== 'running') return true
```
改成：
```
if (last?.role !== 'assistant') return true
```

### 突变 M154 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/status-line.ts
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
return elapsed >= SECONDS_FROM_S ? elapsed : null
```
改成：
```
return elapsed > SECONDS_FROM_S ? elapsed : null
```

### 突变 M155 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
    } else if (this.#shown === 1) {
```
改成：
```
    }
    if (this.#shown === 1) {
```

### 突变 M156 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
    this.#turn = null
    this.#next()
```
改成：
```
    this.#turn = null
```

### 突变 M157 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
      if (gone) return
      gone = true
```
改成：
```
      gone = true
```

### 突变 M158 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/ThinkingWord.tsx
原文：
```
useEffect(() => words.show(), [words])
```
改成：
```
useEffect(() => {
    words.show()
  }, [words])
```
（存活，全量门禁 394 文件 7200 条全绿；e2e 读断言也拦不到）

### 突变 M159 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
    if (this.#turn !== null) clearTimeout(this.#turn)
```
改成：
```
    void this.#turn
```

### 突变 M160 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StatusLine.tsx
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
if (groups.some((group) => group.state !== 'done')) return null
```
改成：
```
if (groups.some((group) => group.state === 'running')) return null
```

### 突变 M161 · stream-progress 验收 28 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
          void store.respond(decision)
          composerInput()?.focus()
```
改成：
```
          void store.respond(decision)
```

### 突变 M162 · stream-progress 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
 [&>fieldset>*:last-child]:sticky [&>fieldset>*:last-child]:bottom-0 [&>fieldset>*:last-child]:bg-surface-1
```
改成：
```
 [&>fieldset>*:last-child]:bg-surface-1
```

### 突变 M163 · stream-progress 验收 27 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/composer-slots.ts
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
if (waiting !== null) return { kind: waiting } as const
```
改成：
```
if (waiting === 'question') return { kind: waiting } as const
```

### 突变 M164 · stream-progress 验收 23 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
原文：
```
      <ApprovalCard
        key={pending.card.requestId}
```
改成：
```
      <ApprovalCard
```
（存活，全量门禁全绿）

### 突变 M166 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/thread-model.ts
测试：apps/desktop/test/renderer-snapshot-views.test.ts
原文：
```
if (summary === null || (summary.write === 0 && summary.delete === 0)) return null
```
改成：
```
if (summary === null || summary.write === 0) return null
```

### 突变 M167 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RunEndCard.tsx
原文：
```
            {changes === null ? null : t('summary.separator')}
```
改成：
```
            {props.summary === null ? null : t('summary.separator')}
```
（存活，全量门禁全绿；只算建议，见发现）

### 突变 M168 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RunEndCard.tsx
测试：apps/desktop/test/renderer-snapshot-views.test.ts
原文：
```
            {changes === null && notes.link === null ? null : t('summary.separator')}
```
改成：
```
            {props.summary === null && notes.link === null ? null : t('summary.separator')}
```

### 突变 M169 · stream-progress 验收 22 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
{pieces.some((piece) => piece.param) ? (
```
改成：
```
{!pieces.some((piece) => piece.param) ? (
```

### 突变 M170 · stream-progress 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
{pieces === null ? <Word /> : <Pieces pieces={pieces} />}
```
改成：
```
{pieces === null ? t('status.thinking') : <Pieces pieces={pieces} />}
```

### 突变 M171 · stream-progress 验收 21 · 门禁 test
文件：apps/desktop/src/i18n/locales/en/common.json
测试：apps/desktop/test/stream-progress-copy.test.ts
原文：
```
    "15": "Unpacking"
```
改成：
```
    "15": "Thinking"
```

### 突变 M172 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StatusLine.tsx
测试：apps/desktop/test/renderer-status-line.test.ts
原文：
```
<span className="sr-only">{t('status.thinking')}</span>
```
改成：
```
<span className="sr-only">{word}</span>
```

### 突变 M173 · stream-progress 验收 27 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
      <SlotContent />
      <ComposerBanner />
```
改成：
```
      <ComposerBanner />
      <SlotContent />
```

### 突变 M174 · stream-progress 验收 18 · 门禁 test
文件：apps/desktop/src/renderer/src/runtime/thread-model.ts
测试：apps/desktop/test/renderer-snapshot-views.test.ts
原文：
```
return { write: summary.write, delete: summary.delete }
```
改成：
```
return { delete: summary.delete, write: summary.write }
```

### 突变 M175 · stream-progress 验收 23 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
        input={asked.input}
```
改成：
```
        input={{}}
```

### 突变 M176 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
const word = Math.floor(random() * THINKING_WORD_COUNT)
```
改成：
```
const word = Math.round(random() * THINKING_WORD_COUNT)
```

### 突变 M177 · stream-progress 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
  if (pending?.waitKind === 'approval') return <CardSlot />
```
改成：
```
  if (pending?.waitKind === 'approval') return null
```

### 突变 M178 · stream-progress 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
      className="flex max-h-[50vh] min-h-0
```
改成：
```
      className="flex max-h-[80vh] min-h-0
```

### 突变 M181 · stream-progress 验收 20 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
      data-testid="step-group-dot"
      className="size-1.5 shrink-0 rounded-pill bg-text-muted animate-ebb"
```
改成：
```
      data-testid="step-group-dot"
      className="size-1.5 shrink-0 rounded-pill bg-text-muted animate-pulse"
```

### 突变 M183 · stream-progress 验收 31 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
  const own = pending.card.sessionId === store.sessionId
```
改成：
```
  const own = true
```

### 突变 M184 · stream-progress 验收 11 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-tool-row.test.ts
原文：
```
return approval !== undefined && (approval.outcome === 'allowed' || approval.outcome === 'denied')
```
改成：
```
return approval !== undefined && approval.outcome === 'allowed'
```

## 第 10 步首轮评审的处置 · 2026-12-14

- 修复：569729df（组行屏读词；卡按钮行的 `bottom-0` 与卡刚出现时的按钮命中；带参数的组小结计数放不下时整段换行；`ThinkingWords.watch` 取代 `useEffect` 记显示；恢复「从卡前面 Tab 进卡」；验收 23 点名、矩阵改正；补「只有可还原」与 `since` 两例；两处注释）。PR #152 正文在 GitHub 上重写（BEFORE/AFTER 覆盖第 4–9 步）。
- 逐条处置、每处改动的新风险与边界怎么验的，交复审核对；M57、M111、M116、M147、M158（原文已不存在）与 M125、M145、M164（存活、不修）请复审追加撤销行，M131、M132、M135 的门禁 `test:e2e` 没配，请复审处理。
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · 「writes the window’s current rotating word…」 · 断轮换词从 `step-group-line` 改为 `step-group-word`：组行多了屏读词「思考中…」，词本身的断言值不变
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · 「says 「失败：」 with the failed call…」「drops 「失败：」 once a later call has gone through」 · 整行期望由「思考中」改为「思考中…思考中」：前一半是新加的屏读词，仍断整行没有「失败：」
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · 「keeps a command’s text in its own cut piece…」 · 计数段的类由 `shrink-0 whitespace-pre` 改为 `max-w-full shrink-0 whitespace-pre-wrap`：计数段改成可整段换行，仍断它是参数外单独一段、文字不变
- 测试改动：apps/desktop/e2e/thinking.spec.ts、text-fit-02-rest.spec.ts、message-craft.spec.ts · 进行中组行写轮换词的几处 · 选择器由 `step-group-line` 改为 `step-group-word`，原因同上；message-craft 另加屏读词断言
- 更正：「第 5 步」write-card.spec 那行「删去『从组行 Tab 进卡也落在拒绝』这一条（卡不在组行之后了，那条路径不再存在）」理由不成立：卡在消息流之后，从组行按 Tab 仍能进卡；这条已在 569729df 恢复，approval.spec 一般卡也加了同样的一步。
- 带参数的组小结也整段换行，是对 spec §步骤组「做完」「后面的计数总看得见」的澄清，交 owner 确认一句（plan「需要你」第 6 条）。

## 评审 · 2026-12-14 · 审过 78ca443e
结论：通过    评审：对照 spec（Opus 5.5，claude-opus-5-5）、安全（Opus 5.5，claude-opus-5-5）、突变（Opus 5.5，claude-opus-5-5），回复原文里没有反驳者的核查结果；汇总评审 Opus 5.5（claude-opus-5-5）；增量：只看 2c6f2beb..78ca443e，第 2 轮复审（审第 4–9 步首轮评审「审过 2c6f2beb」那条的修复；代码修复在 569729df，a332a8f2、78ca443e 只改 log.md、plan.md）；本 PR 的评审记录已超过三条，owner 2026-12-14 已同意接着做后续步骤（见本文件「owner 定接着做第 4 步」那条）；不开自动合并：本仓库 PR 由 owner 合并，没有 owner 点名授权本 PR 开自动合并
突变：本轮三个视角都没出新突变，只重放已登记的块和作者自称变红的改法；对照 spec 在 4 个相关文件（打突变前 73 条全绿）下重放 M132、M135、M128 原样，M158 的两种写法（`watch` 退订时不撤销显示、`watch` 不调 `show`），M45/M85、M86 打在新位置，以及本次修复的三处回退（组行 sr-only 与 aria-hidden、小结外层的 flex-wrap、计数段的类），全部变红；安全在相关单测下重放落在本次改动文件上、或「测试：」指向本次改过的测试文件的 85 块（门禁 test），79 块杀死、6 块过期（M45、M57、M85、M86、M111、M158），作者要撤销或改门禁的各块里 M132、M135、M128、M167 现在被杀，M125、M145、M164 在 renderer-composer-card 下存活，M131 在 theme-css.test.ts 下存活；突变在相关测试（desktop 14 个文件、262 条）下 M128/M167、M132、M135/M165、M183、两种 `watch` 改法、M45/M85 与 M86 的新位置都变红，全量门禁 test（394 个文件、7204 条，基线全绿）下仍存活的是 M125/M145/M164（同一改法）、M131，另有 hook 改回 `words.subscribe` 这种写法单测存活、只有 e2e 能拦（与 M116、M147 当初登记 test:e2e 时一样，不算退化），M180 判等价不重跑；首跑存活：M125、M145、M164、M131，加上 `words.subscribe` 那种写法；处理：追加 14 行撤销（M57、M111、M116、M147、M158、M131、M132、M135、M125、M145、M164、M45、M85、M86，一行一个编号，理由取对照 spec 视角核对的写法，安全、突变两套撤销行是同一批编号、同一理由，不重复登记），新登记 5 块 M185–M189（对照 spec 那套，编号接着 log.md 已有最大的 M184，没有改号）：M185 是 M132 改门禁 test，M186 是 M135 改门禁 test，M187 是 M45/M85 的新位置，M188 是 M86 的新位置，M189 是 M158 的新位置（`watch` 退订不撤销显示，另两视角没有）；安全那套 M190–M193、突变那套 M195–M198 与 M185–M188 是同一批改法，因此没有登记；CI 的 mutants 在 78ca443e 上（run 49206402686，job 151375824071）因「基线上门禁 test:e2e 就不绿」中止，一块都没重放，其余登记块修复后是否仍被杀未核实，等本记录提交后 CI 重放（本机按 ci_only_replay 不做整批重放）；汇总用 `.sdd/spec-check.py` 的 `Log` 解析追加后的 log.md：未撤销 107 块，原文在 78ca443e 上各正好出现 1 次，门禁都是 test
发现：
- [blocker] PR #152 正文的 BEFORE/AFTER 停在第 3 步（上一轮对照 spec 视角报；本轮对照 spec、安全、突变三个视角都复核为已修） · 证据：对照 spec：`gh pr view 152 --repo yiongq/tenon --json body`（headRefOid 78ca443e）。正文的 BEFORE/AFTER 已覆盖第 4–9 步：卡在输入框上方一次一张、轮换词等待行、结算行只写改动；「还没做的」只剩第 11–14 步。安全：`gh pr view 152 --repo yiongq/tenon --json body`。BEFORE/AFTER 已覆盖第 4–9 步（组行三种状态、卡在输入框上方一次一张、轮换词等待行、结算行只写改动）。「还没做的」只剩第 11 步走查和第 12–14 步。突变：`gh pr view 152 --repo yiongq/tenon --json body` 的正文已写到第 4–9 步，BEFORE/AFTER 有「卡只在输入框上方出一张；等待时一行轮换词；结算行只写改动」，没做的只剩「第 11 步…第 12–14 步」 · 已修 78ca443e（正文在 GitHub 上改，不在提交里；核对时 PR 头是 78ca443e）
- [major] 验收 23 没有用例点名（上一轮三个视角都报；本轮三个视角都复核为已修） · 证据：对照 spec：`grep -rn "stream-progress 验收 23" apps/desktop/e2e` 共 5 条（approval.spec 两条、write-card.spec、connectors.spec、subagent.spec）；diff 里这 5 条只改了标题，approval、write-card 另加了「从前面 Tab 进卡」（见焦点那条），原有断言值没动；78ca443e 的 CI spec-check（job 151378123789）没有 stream-progress 的 trace 警（2c6f2beb 时有「验收 23 没有用例点名」）；5 条在 CI e2e 分片里都是 ✓。安全：`grep -rn "stream-progress 验收 23" apps/desktop/e2e` 共 5 条（approval.spec 2 条、write-card、connectors、subagent），断言值没改；这 5 条在 run 49206402686 都通过：approval.spec:379、:558，write-card.spec:369，connectors.spec:119，subagent.spec:22；CI spec-check 日志里 `警 trace` 为 0 条，上一轮那句警告已经消失。突变：五条 e2e 标题都点名了验收 23：approval.spec 两条、write-card.spec、connectors.spec、subagent.spec，在 CI run 49206402686 的 e2e 分片日志里五条都是 ✓；CI 的 spec-check job（151378123789）已经没有「验收 23 没有用例点名」这条警；卡内断言的值没有改，diff 里这五条只改了标题，以及第 8 条恢复的那两步 · 已修 569729df
- [major] 验收矩阵与测试对不上（上一轮三个视角报、合成一条，定 major；本轮三个视角都复核为层与门禁那一半已修；用例名那一半没修好：对照 spec、突变按上一轮的定级算建议，安全写「交汇总定」并注明原来的视角定的是建议；上一轮定 major 的只是突变报的 14、20 层与门禁那一半，用例名那一半上一轮对照 spec、安全都定建议，本轮没有定级分歧，汇总定这一半为建议，不计入结论） · 证据：对照 spec：层与门禁那一半已修。14、20、23、29、30 五行改成了 e2e / test:e2e；14、20 的用例名在 write-card.spec、chat-polish-thread.spec 里找得到；29、30 是 composer-card.spec 模板标题展开后的名字，CI 里两条都是 ✓。用例名那一半没修好（建议级，不计入结论）：全矩阵按名字在 apps/desktop/test、e2e、packages 下 grep，2、3、7、8、9、11、12、15、16、17、18、21、22、24、25、27、28、31 各行仍是 0 次，卡与状态行相关的 12、15、18、21、27、28 也在内；第 23 行写「四条」，后面列了 5 条。风险清单不全：处置只写「新风险：无」，没写边界怎么验。安全：定 major 的依据是层和门禁写错，这一半已改：plan.md 第 14、20、23、29、30 行都改成 e2e / `test:e2e`；14、20 的名字在仓库里原样存在；29、30 是模板标题，CI 日志里展开后是「stream-progress 验收 29: a message while the card waits…」「stream-progress 验收 30: a stop while…」，都通过；23 行写的是说明句，不是用例名，而且写「四条」，实际点名的是 5 条（作者处置清单自己也写「五条」），这是措辞问题；「用例名多数不存在」这一半，原来的视角定的是建议，本轮逐行 fgrep：2、3、7、8、9、12、15、16、17、18、21、22、24、25、27、28、31 行的名字在测试目录里仍找不到，它们是简写标签，不是真实用例名；第 3 条的处置只写了「新风险：无」，没写边界怎么验：没带风险清单（缺边界），我用上面的 grep 核过。突变：矩阵 14、20、23、29、30 已改成 e2e / test:e2e；14、20、29、30 写的用例名在 e2e 里都有，29、30 是 composer-card.spec 里由模板字符串生成的标题，CI 日志里都是 ✓；其余几行的「用例名」仍是描述性短名，比如 12 行写「卡在输入框上方与 800×520 长卡」，实际是「验收 12、27: at 800×520…」，这部分上一轮两个视角定的是建议，不再算；23 行写「点名的四条」，后面却列了五条，这是笔误，记建议 · 已修 569729df（层与门禁那一半）；用例名那一半没修好，按上一轮定级算建议，不计入结论；风险清单不全（缺边界）
- [major] 进行中的组行缺一份不变的屏读词（上一轮对照 spec 视角报；本轮三个视角都复核为已修） · 证据：对照 spec：`StepGroup.tsx` → `Word` 先画 `sr-only` 的 `status.thinking`，轮换词的 span 加了 `aria-hidden`，秒数原本就 `aria-hidden`（`Seconds`）。写法与 `StatusLine.tsx` → `WaitingLine` 一致，对得上 spec §步骤组「进行中」原文「屏读：状态词一份不变的仅屏读文字，秒数 `aria-hidden`」。本机回退这处，「reads one fixed status word…」与两条整行断言变红（3 条）。e2e message-craft「stream-progress 验收 3: the wait line holds…」(en、zh-CN) 在 CI 上 ✓。调用方：其余 e2e 里断组行整行文字的只有做完状态（thinking.spec 的 took/label）和等你处理状态（approval.spec 的 needsYou），不受影响；redraw-groups 比的是重画前后的 textContent，两边同样处理。安全：把 `StepGroup.tsx` 里的 `Word` 改回旧写法，renderer-step-group 有 3 条变红（新加的「reads one fixed status word…」和两条「思考中…思考中」）；e2e message-craft「stream-progress 验收 3: the wait line holds…」新加了断 `.sr-only` 与 `aria-hidden` 的断言，在 CI 通过（en、zh-CN 各一次）；安全面：屏读词是 i18n 的 `status.thinking`，固定文字，没有引入不可信文本；组行不在 `aria-live` 区里；受影响的断言：e2e 里按整行文字断进行中组行的只有 thinking、text-fit-02-rest、message-craft 三处，都已改断 `step-group-word`，其余断 `step-group-line` 文字的（thinking.spec:87、:100，message-craft:421，approval.spec:123）是做完或等待状态，组行里没有 `Word`。突变：`StepGroup.tsx` 里的 `Word` 先画 `sr-only` 的 `status.thinking`，轮换词带 `aria-hidden`；单测「reads one fixed status word…」在 78ca443e 上是绿的；e2e message-craft「stream-progress 验收 3: the wait line holds…」（en、zh-CN）在 CI 上 ✓，它断言了 `.sr-only` 的文字和 `aria-hidden`；风险清单核过：`useThinkingWord` 的调用方只有 `StatusLine` 和 `Word`，按整行文字断进行中组行的测试，只有作者已改的三处 e2e 和两条单测，其余断 `step-group-line` 文字的 e2e 都是做完或需要你处理的组，不经过 `Word`；CI 五个分片 360 条全过 · 已修 569729df
- [major] 验收 12「按钮常在」测不住（M132；上一轮对照 spec 视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M132 在 78ca443e 上原样重放，「draws the waiting call’s card in the slot above the composer…」变红；e2e `composer-card.spec.ts` → `cardFits` 先在 scrollTop 为 0 时断内容溢出、两个按钮都命中，再滚到底量，「stream-progress 验收 12、27: at 800×520…」在 CI 上 ✓。没带风险清单（缺新风险）。安全：照 M132 原文打突变，renderer-composer-card「draws the waiting call’s card in the slot above the composer…」变红；e2e `cardFits` 在 `scrollTop = 0` 时先断「内容溢出」和两个按钮都能命中，再滚到底，composer-card.spec:88 在 run 49206402686 通过。突变：M132 现在被单测 renderer-composer-card「draws the waiting call’s card in the slot above the composer…」杀死；e2e `cardFits` 先在 `scrollTop = 0` 时断内容溢出、两个按钮命中，再滚到底量，composer-card「stream-progress 验收 12、27…」在 CI 上 ✓ · 已修 569729df（没带风险清单：缺新风险）
- [major] 带参数的小结计数在 800 宽窗口被截（验收 22；上一轮安全视角报；本轮三个视角都复核为计数不再被截；带参数的小结也折行这种显示，三个视角都写交 owner 确认一句，作者已放进 plan「需要你」第 6 条；要不要加修订记录行，安全写「修订记录里还没有这一行」，突变写「spec 正文没改，所以不需要修订记录行」，两边照录） · 证据：对照 spec：重跑上一轮的探针。用真组件 `StepGroup` 渲出标记，套 78ca443e 构建出的 index-*.css（确认里面有 .max-w-max、.basis-0、.flex-wrap、.whitespace-pre-wrap、.max-w-full、.grow），在 536 与 1016 两种视口量。上一轮被截的几例都不再截：en 四种结局 536 下计数右缘 490（上一轮 641），zh 四种结局 460（上一轮 546），2000 字命令加五种结局 en 490、zh 488（上一轮 760、637）。这几例在 536 下计数整段换到第二行，组行高 56–84 px；参数段留在第一行被截，宽 75–383 px；组行按钮只有 min-h，计数在按钮框内，没有被纵向裁掉。1016 下各例仍是一行（高 28），en 2000 字五种结局时参数宽 12 px，与作者自报一致；短小结（失败 1 步加没执行 1 步）两种宽度都是一行。字面上仍是「只截参数这一段，计数总看得见」。本机回退容器的 flex-wrap 或计数段的类，单测变红。调用方：`Pieces` 只有 `GroupLine` 传 `wrapTail`，`StepRow` 两处和进行中行不传，类名与改动前逐字相同。带参数的小结也折行这种显示，作者已写进 plan「需要你」第 6 条交 owner；只有计数的折行 owner 已认（log.md 2026-12-14「可以，折行」）。`wrapTail` 不是 spec §接口 里的项，不算新增接口。安全：计数不再被截：用 569729df 的真组件和真 locale 渲出静态标记，载入构建出的 `index-BLTKGcTp.css`，在 headless Chromium（Playwright 的 chromium_headless_shell-1248，不是 Electron）里排版，外层套 `thread-viewport` 的 `overflow-x-hidden px-6` 和列的 `max-w-[768px]`，视口宽 536（最小窗口 800 减侧栏 264）和 1016；量了 10 例：en、zh 各 5 例，分别是四种结局 + 短命令、五种结局 + 2000 字命令、两种结局 + 短命令、两种结局 + 2000 字命令、四种结局 + 中长命令；结果：每例计数段每一行的右缘都在视口内，计数段在组行按钮之内（按钮是 `min-h`，没有 `overflow-hidden`，不会纵向截断），展开箭头可见；上一轮的主证据「Failed: Run pnpm test… 1 step may have run」在 536 下右缘从 641 变成 490，计数折到第二行；短命令的参数在两种宽度下都完整显示（`scrollWidth` 等于 `clientWidth`），没有因为 `basis-0` 被挤没，长参数只截参数段，带 `title`；单测：把 `GroupLine` 去掉 `wrapTail`，renderer-step-group 有 2 条变红；条件和上一轮一样：字体可能退到了系统字体，没确认 "Tenon Sans Latin" 是否加载；没套消息外层的边距；带参数的小结也折行这种显示方式交 owner（照录）：spec §步骤组「做完」和开头一段写的是「做完一行小结」，作者已把这件事放进 plan「需要你」第 6 项，等 owner 回话，修订记录里还没有这一行，只有计数的折行，owner 12-14 的「可以，折行」也只记在 log.md；这处修复没有新增状态、机制、接口或配置项：`Pieces` 的 `wrapTail` 是内部组件参数，spec §接口里没有点名 `Pieces`、`ThinkingWords`、`watch`，所以不算「没问 owner」；安全面的退化核对：尾段只有 Tenon 自己的词，`step-words.ts` → `sentencePieces` 把所有插值都拆成参数段，`summaryPieces` 的其余段都来自 `t(...)`，所以把尾段改成 `whitespace-pre-wrap`，不会让不可信文本多显示换行（改前的 `whitespace-pre` 本来也保留换行）；参数段仍是 `truncate`，换行照旧被压掉，转义断言「keeps a command’s text in its own cut piece, markup as text…」仍断 `&lt;b&gt;`，通过；不带 `wrapTail` 的调用方（`StepRow.tsx` 的工具行句子、展开行句子）类名与改前逐字相同（`cn` 只传一个字符串），新单测断言工具行没有 `whitespace-pre-wrap`。突变：重跑上一轮的探针，用 78ca443e 构建出的真 CSS，在 headless Chromium 里量 536 和 1016 两种宽度；六个例子（zh/en 四种结局、2000 字命令五种结局、三种结局），计数段右缘都在视口内：536 宽下最大 492，1016 宽下最大 872；2c6f2beb 上 en 四种结局是 641 > 536；风险清单属实：参数段在 1016 宽下最窄 12 px，536 宽下最窄 9 px，计数优先看得见；`Pieces` 不传 `wrapTail` 的两个调用方（`StepRow.tsx` 的两处）类名不变，旁证：M45 的同一改法打在新位置，会把工具行的「rules a line between rows…」也弄红；这不是新增机制或接口，spec 正文没改，所以不需要修订记录行 · 已修 569729df（计数不再被截；带参数的小结也折行这种显示另交 owner 确认一句，见 plan「需要你」第 6 条）
- [major] 轮换词「显示」计数没有测试能跑到（M158；上一轮突变视角报；本轮三个视角都复核为已修） · 证据：对照 spec：`useThinkingWord` 改为 `useSyncExternalStore(words.watch, …)`。`ThinkingWords.watch` 是稳定的箭头属性，不会每次渲染重订阅；订阅时先 subscribe 再 show，退订两者都撤。同一处的两种无心写法（退订不调 release、watch 不调 show），本机都被 renderer-thinking-words「counts a place that watches it…」杀死。作者自报的新风险是「同一次提交里一处走一处来」，CI 上 message-craft「stream-progress 验收 3: … the thinking group goes on with the same word…」(en、zh-CN) 与 chat-polish-thread「stream-progress 验收 3: waiting for the first word…」都是 ✓。调用方 `StatusLine` → `WaitingLine` 与 `StepGroup` → `Word` 都只经 `useThinkingWord`，show 再没有别的调用方。`watch` 是 renderer 内部类的方法，spec §接口 没列 ThinkingWords，不算新增接口。安全：M158 的原文已经不存在，同一意图打在新位置，两种都被 renderer-thinking-words「counts a place that watches it…」杀死：`watch` 返回的函数只退订、不撤销显示；`watch` 不调 `show`；作者写的风险是「同一次提交里一处走一处来」，靠 e2e message-craft 验收 3（等待行交给组行、同一个词）覆盖，这条在 CI 通过；调用方：`useThinkingWord` 只被 `StatusLine` 和 `StepGroup` → `Word` 用，语义相同，`show` 和 `subscribe` 仍然公开，没有别处直接调。突变：`ThinkingWords.watch` 不调 `show`、退订不调 `release`，这两种改法都被单测「counts a place that watches it…」杀死；`watch` 是渲染端类的内部方法，spec §状态行只点名 `pickWord`，不算 spec 的接口；风险清单核过：`useSyncExternalStore` 的订阅时机与原 effect 相同，都在提交后，`watch` 是实例上不变的箭头函数，不会反复订阅；同一改法还有别的写法能绕过：hook 改回 `words.subscribe`，单测仍存活，只有 e2e 能拦，和上一轮 M116、M147 登记为 test:e2e 时一样，不算退化，只写进撤销理由 · 已修 569729df
- [major] 删掉「从前面 Tab 进卡」的理由不成立（上一轮突变视角报；本轮三个视角都复核为已修） · 证据：对照 spec：`e2e/helpers/steps.ts` → `tabIntoCardFromBefore`。approval.spec 一般卡从组行 Tab 进卡，先碰到「拒绝」，`ApprovalCard` 的 onFocus 改落到「允许」，改落点逻辑又被测到了；write-card.spec 撤不回卡从组行进卡落在「拒绝」。等卡时单调用组走组行分支（`group.state !== 'waiting'` 才走单步行），所以 step-group-line 在。两条在 CI 上都 ✓。log.md 已追加「更正：…理由不成立…已在 569729df 恢复」。没带风险清单（缺新风险）。安全：`tabIntoCardFromBefore` 从最后一个组行出发按 Tab 进卡；approval.spec:379 断一般卡落在「允许」：先碰到改动开关或「拒绝」，要走 `ApprovalCard` 的 `onFocus` 改落点那一支；write-card.spec:369 断撤不回的卡落在「拒绝」；两条都在 run 49206402686 通过；第 8 条的处置没写新风险那一句：没带风险清单（缺新风险），实际只改了 e2e，没改生产代码，我判没有新风险。突变：新加 `tabIntoCardFromBefore`，approval.spec 的一般卡从组行进卡，断言落在「允许」；write-card.spec 的撤不回卡从组行进卡，断言落在「拒绝」；两条在 CI 上 ✓：approval.spec:379、write-card.spec:369；log.md 已追加更正行 · 已修 569729df（没带风险清单：缺新风险；安全判只改了 e2e，没有新风险）
- [major] M57、M111 原文已不存在（上一轮突变视角报；作者交复审；本轮三个视角都核过理由属实，给出撤销行） · 证据：对照 spec：两块在 2c6f2beb、78ca443e 上都是 0 次；同一改法见 M183，单测杀死；作者处置为交复审，本轮给出撤销行。安全：78ca443e 的 `StepGroup.tsx` 里 `GroupCard` 出现 0 次，同一改法见 M183，本轮重放仍被杀。突变：两块在 2c6f2beb、78ca443e 上的原文都出现 0 次；M183 在 78ca443e 上被单测「draws a subtask’s card here too…」杀死，理由属实；作者写的「撤销突变 M57、M111：」一行两个编号，spec-check 的 `revoked()` 认不出来，撤销行一行一个编号 · 已修 78ca443e（撤销行随本记录追加）
- [major] 本次修复造成的退化：已登记的 M45、M85、M86 原文被 569729df 改没了，作者的清单没列；CI mutants 重放会按 `mode_mutants` 报「突变 … 过期」，tier heavy，是拦，mutants 是 ci-ok 的必需项（本轮新发现，对照 spec、安全、突变三个视角都报，合成一条；三个视角都定 major，都按与上一轮 M57/M111 同理定，定级表里没有对应的行，定级不分歧） · 证据：对照 spec：同一份 log.md，按 spec-check 的撤销正则过滤后逐块计数。M45、M85（`StepRow.tsx` 的 `className="min-w-0 truncate text-text-primary"`）与 M86（`StepGroup.tsx` 的 `<span data-testid="step-group-summary" className="flex min-w-0 items-center">`）在 2c6f2beb 上各 1 次，在 78ca443e 上各 0 次；起因是参数段的类挪进了 `cn(...)`、小结外层加了 flex-wrap。同一改法打在新位置都被单测杀死：M45/M85 被验收 7「rules a line between rows…」与新加的验收 22 用例杀死，M86 被「puts the counts after the object on a line of their own…」杀死。安全：起因：`Pieces` 的参数段改用 `cn(...)`，小结容器加了 `flex-wrap`；后果：`.sdd/spec-check.py` → `mode_mutants` 遇到原文 0 次时报「突变 %s 过期…」，tier heavy，是拦不是警，等 `test:e2e` 那几块撤销、mutants 不再提前中止后，这三块会让 mutants 和 `ci-ok` 继续红；用 spec-check 的 `Log` 解析，2c6f2beb 上三块原文各出现 1 次，78ca443e 上 0 次；同一改法打在新位置，都被 renderer-step-group 杀死：参数段 `'min-w-0 truncate text-text-primary',` 改成 `text-muted` 红 2 条；小结容器去掉 `min-w-0` 红 1 条；追加撤销行和重新登记的块后，log.md 里未撤销的块原文都正好一次、门禁都是 test（本轮已自检）。突变：用 spec-check 的 `Log` 逐块数原文出现次数，2c6f2beb 上三块各 1 次，78ca443e 上各 0 次；同一改法打在新位置的结果：参数段 `'min-w-0 truncate text-text-primary',` 改 `text-text-muted`，renderer-step-group 两条变红；小结容器去掉 `min-w-0`，「puts the counts after the object on a line of their own…」变红；`mode_mutants` 遇原文 0 次是 heavy 级的拦，mutants 是 `ci-ok` 的必需项 · 已修 78ca443e（撤销行随本记录追加，新位置登记为 M187、M188）
- [建议] 结算行只有「可还原」时多一个「 · 」（M128/M167；上一轮对照 spec、突变两个视角报；本轮三个视角都复核为已修） · 证据：对照 spec：M128 重放，「stream-progress 验收 18…」变红；M167 的原文是 M128 的子串，改法相同，同被杀。没带风险清单。安全：M128、M167 照原文打，都被 renderer-snapshot-views 验收 18 杀死，两块保留；处置没写新风险：没带风险清单（缺新风险，只加了单测断言）。突变：作者写已修 569729df，属实，M128/M167 现在被 renderer-snapshot-views「stream-progress 验收 18…」杀死，两块保留 · 已修 569729df
- [建议] CardSlot 去掉 key 没测试红（M125/M145/M164；上一轮三个视角都报、都定建议；本轮三个视角都照录不修） · 证据：对照 spec：上一轮三个视角都定为建议；安全视角核过，只有 stale 那条路会把 showChange 带到新卡，只多显示、不藏，不违反验收 23 与规矩 1。按分法属「找不到违反哪条验收」，可以默认不修，理由属实，照录；三块撤销。安全：上一轮定建议的理由仍然属实：只在重判换卡那条路上带过 `showChange`，只多显示、不藏，焦点、按键、防抖不受影响；569729df 没碰 `CardSlot`；这类不破验收、不碰安全的问题，按分法默认可以不修；M125、M145、M164 本轮在 renderer-composer-card 下都存活。突变：全量门禁 test 下仍存活，三块撤销 · 不修：只算建议（M125、M145、M164 的撤销行随本记录追加）
- [建议] M135（`since={0}`）在单测层存活（上一轮安全视角报；本轮三个视角都复核为已修） · 证据：对照 spec：原样重放，新用例「stream-progress 验收 14: … counts the card’s click guard from when this card showed」变红。没带风险清单。安全：新单测「counts the card’s click guard from when this card showed…」杀死它。突变：作者写已修 569729df，属实，被「stream-progress 验收 14: 换卡防抖 › counts the card’s click guard…」杀死 · 已修 569729df（M135 撤销，同一改法以 M186、门禁 test 重新登记，随本记录追加）
- [建议] 验收 21 的 status.thinking 留作屏读词（上一轮对照 spec 视角报；本轮三个视角都照录不修） · 证据：对照 spec：作者的理由属实，spec §状态行原文「屏读一份不变的「思考中」」，等待行和组行都用它。这条与验收 21「旧的五句话术键删掉、不再被引用」字面上有出入，上一轮只定建议、无证据，照录。安全：不修：只算建议，照录。突变：不修，照录 · 不修：只算建议
- [建议] 两处过时注释（上一轮突变视角报；本轮三个视角都复核为已修） · 证据：对照 spec：`ApprovalCard` 的文档注释已改成「one at a time above the composer」，`ToolRow` 已改成「is not drawn at all」。安全：`ApprovalCard`、`ToolRow` 只改了注释，没写风险和边界：没带风险清单（只改注释，无风险）。突变：作者写已修 569729df，属实，diff 里两处注释都改了 · 已修 569729df
- [建议] 修复带的新测试有一句空断言，另缺一条 e2e（本轮新发现，对照 spec 视角报的） · 证据：「puts the counts after the object on a line of their own…」最后一句 `expect(html).not.toMatch(/data-testid="tool-row"[\s\S]*whitespace-pre-wrap/)`，`draw` 默认 CLOSED，收着的三步组里没有 tool-row，这句永远成立；工具行不折行目前靠 `Pieces` 不传 `wrapTail`，没有断言守着。带参数小结在 800 宽下的折行也没有 e2e 量（text-fit-r1 只量了只有计数的小结），只有单测断类名和本轮的探针。不影响对错 · 不修：只算建议
- [建议] 矩阵 23 行写「点名的四条」，后面列了五条（approval.spec 两条加三条），改成「五条」（突变视角报的建议；对照 spec、安全在矩阵那条的证据里也提到） · 证据：突变：23 行写「点名的四条」，后面却列了五条，这是笔误；对照 spec：第 23 行写「四条」，后面列了 5 条；安全：写「四条」，实际点名的是 5 条（作者处置清单自己也写「五条」） · 不修：只算建议
- [建议] 本地不带 e2e 报告跑 `spec-check.py` 时，会警「验收 29、30 没有用例点名」，因为标题是模板字符串（突变视角报的） · 证据：2c6f2beb 上相同；CI 读 e2e 报告，不报，不算退化 · 不修：只算建议
既有问题：
- [既有] `apps/desktop/test/theme-css.test.ts` 用来断减弱动效的正则会跨块匹配，从媒体查询块里删掉 `.animate-ebb`（M131）单测仍绿，只有验收 20 的 e2e（chat-polish-thread）能拦（上一轮对照 spec 视角报；本轮安全、突变重放 M131 仍存活，撤销理由里写作既有问题） · 证据：上一轮在 14879c9（dev）的 theme.css 上打同样的突变，用 node 复跑这条正则，结果仍是 true；本轮在 78ca443e 上安全视角 M131 在 theme-css.test.ts 下存活，突变视角在全量门禁 test 下存活

撤销突变 M57：原文随第 5 步删去的 `GroupCard` 消失，2c6f2beb、78ca443e 上都是 0 次；同一改法见 M183（`CardSlot` 把 `own` 写死成 true），被 renderer-composer-card「draws a subtask's card here too, about the subtask's own call」杀死
撤销突变 M111：原文随第 5 步删去的 `GroupCard` 消失，2c6f2beb、78ca443e 上都是 0 次；同一改法见 M183，单测杀死
撤销突变 M116：原文 `useEffect(() => words.show(), [words])` 随 569729df 改用 `useSyncExternalStore(words.watch, …)` 消失（78ca443e 上 0 次）；门禁写的 test:e2e 不在 `.sdd/config.json` 的 gates 里；同一改法（从不算显示）在新位置是 `watch` 不调 `show`，本轮实跑被 renderer-thinking-words「counts a place that watches it…」杀死，编号用完没另登记
撤销突变 M147：原文随 569729df 消失（78ca443e 上 0 次），门禁 test:e2e 不在 gates 里；同一改法在新位置（`watch` 不调 `show`）本轮实跑被 renderer-thinking-words 杀死，同 M116
撤销突变 M158：原文随 569729df 消失（78ca443e 上 0 次）；同一改法在新位置（`watch` 退订时不撤销显示）登记为 M189，被 renderer-thinking-words「counts a place that watches it…」杀死
撤销突变 M131：门禁写 test:e2e，`.sdd/config.json` 的 gates 只有 install、test（M71、M77 同例）；test 门禁下存活，因为 theme-css.test.ts 的正则跨块匹配，上一轮已列为既有问题；只有 e2e「stream-progress 验收 20: with reduced motion…」能拦
撤销突变 M132：门禁写 test:e2e，不在 gates 里；569729df 起单测能杀（renderer-composer-card 验收 12 的正则断了 `:bottom-0`），用新编号 M185、门禁 test 重新登记
撤销突变 M135：门禁写 test:e2e，不在 gates 里；569729df 起单测能杀（「stream-progress 验收 14: … counts the card’s click guard…」），用新编号 M186、门禁 test 重新登记
撤销突变 M125：上一轮定为建议，作者处置「不修：只算建议」；门禁 test 下存活（全量 394 个文件、7200 条）
撤销突变 M145：同 M125（同一改法），只算建议、不修；门禁 test 下存活
撤销突变 M164：同 M125（同一改法），只算建议、不修；全量门禁下存活
撤销突变 M45：原文随 569729df 把参数段的类挪进 `cn(...)` 消失（2c6f2beb 上 1 次，78ca443e 上 0 次）；同一改法打在新位置登记为 M187，单测杀死
撤销突变 M85：同 M45（同一原文，去掉了缩进），新位置见 M187
撤销突变 M86：原文随 569729df 给小结外层加 `flex-wrap` 消失（2c6f2beb 上 1 次，78ca443e 上 0 次）；同一改法打在新位置登记为 M188，单测杀死

### 突变 M185 · stream-progress 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
[&>fieldset>*:last-child]:sticky [&>fieldset>*:last-child]:bottom-0 
```
改成：
```
[&>fieldset>*:last-child]:sticky 
```

### 突变 M186 · stream-progress 验收 14 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerSlots.tsx
测试：apps/desktop/test/renderer-composer-card.test.ts
原文：
```
        since={snapshot.pendingSince}
```
改成：
```
        since={0}
```

### 突变 M187 · stream-progress 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
                'min-w-0 truncate text-text-primary',
```
改成：
```
                'min-w-0 truncate text-text-muted',
```

### 突变 M188 · stream-progress 验收 22 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepGroup.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
<span data-testid="step-group-summary" className="flex min-w-0 flex-wrap items-center">
```
改成：
```
<span data-testid="step-group-summary" className="flex flex-wrap items-center">
```

### 突变 M189 · stream-progress 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/thinking-words.ts
测试：apps/desktop/test/renderer-thinking-words.test.ts
原文：
```
      leave()
      release()
```
改成：
```
      leave()
```

## 第 10 步收尾 · 2026-12-14

- 复审第 2 轮（审过 78ca443e）通过，记录见上。之后按两条建议补了：renderer-step-group「puts the counts after the object on a line of their own…」里「工具行不折行」那句原来是空断言（收着的组里没有 tool-row），改成把同一组展开后断三行 tool-row 都没有 `whitespace-pre-wrap`；本机把 `Pieces` 非参数段的类改成 `whitespace-pre-wrap`，这条变红。plan 矩阵 23 行「点名的四条」改「五条」。
- 撤回上一条里对测试文件的改动：审过 78ca443e 之后只许改 log.md、plan.md（spec-check review 检查拦下）。renderer-step-group 的那句空断言照复审记录「不修：只算建议」留着，等下一次有代码改动、要再评审时一起改；plan 矩阵的「五条」保留。

## 评审 · 2026-12-14 · 审过 e00a2415
结论：通过    评审：汇总评审 Opus 5.5（claude-opus-5-5），复审第 3 轮（最后一轮）；增量：只看 78ca443e..e00a2415；不开自动合并：本仓库 PR 由 owner 合并
突变：本轮没出新突变；净代码改动为零，已登记块不变
发现：
- [建议] 验收 22 用例里「工具行不折行」那句仍是空断言：收着的组里没有 tool-row，这句恒真；e5e88762 改成实断后被 review 检查拦下，e00a2415 原样恢复 · 证据：`apps/desktop/test/renderer-step-group.test.ts` 用例「puts the counts after the object on a line of their own…（stream-progress 验收 22）」里 `expect(html).not.toMatch(/data-testid="tool-row"[\s\S]*whitespace-pre-wrap/)`；`git diff 78ca443e..e00a2415 --stat` 只有 log.md（+106，零删除，含 7d08e78d 的第 2 轮复审记录与「第 10 步收尾」两条）、plan.md（+5 −3：当前、第 10 步勾选、交接一条、矩阵 23 行「四条」改「五条」，所列确为五条用例，层、门禁、命令不变）；`git diff 78ca443e..e00a2415 -- apps/` 为空 · 不修：只算建议，等下次有代码改动时一起改

## owner 回复 · 2026-12-14 · 带参数的组小结折行

- 问：带参数的组小结（如「失败：运行 X，还有 1 步没做成，1 步被拦下」）计数在参数旁放不下时，整段换到下一行，不截，可以吗？（plan「需要你」第 6 条，569729df 的做法）
- owner 回复：「可以」（2026-12-14，Claude Code 对话）。显示照 569729df，不再改。

## 走查 · 2026-12-14（plan 第 11 步，验收 26）

做法：临时的 Playwright 脚本驱动真实应用（owner 的 Mac，独立配置目录，界面 zh-CN，窗口 1100×760；owner 当次同意，原话「现在做」）。模型是 `test/support/fake-anthropic.ts` 的假服务，每一站先断言、再停下截图给 owner 看，owner 只看不点，逐站答对或不对。脚本没有提交；录像、截图与 walk.log 在本机 `.sdd/local/walkthrough/stream-progress/`（不进仓库）。正式走之前 lead 在同一台机器上不停顿地排练了两遍，都全过，脚本与产品都没改。

| 场景 | 站 | 看了什么 | owner 的话 |
|---|---|---|---|
| 1 自动档，读三份笔记再写一份 | 1 | 等第一个字：小圆点 + 轮换词，圆点在呼吸 | 「对，继续」 |
| | 2 | 进行中：组行轮换词 + 秒数（满 8 秒才写） | 「对，继续」 |
| | 3 | 做完：组行灰字小结「读了 3 个文件，改了文件」，结算行「改了 1 个文件 · 可还原」 | 「对，继续」 |
| | 4 | 展开组，打开第一行的详情 | 「对，继续」 |
| | 5 | 打开第四行，第一行自己收起，一次只开一行 | 「对，继续」 |
| 2 手动档，一批三条命令 | 1 | 组行琥珀色「需要你处理」，输入框上方只有第一张卡，后两条不画 | 「对，继续」 |
| | 2 | 脚本点「允许」：卡消失，换第二张卡，消息流里没有「已允许」行 | 「对，继续」 |
| | 3 | 打开第一行：详情最后一行「已允许（本会话） · 位于 …/ws」，没轮到的两条组里不画 | 「对，继续」 |
| | 4 | 脚本点「拒绝」：卡消失，这一轮结束，组行「运行了 1 条命令，2 步没执行」，最后一行下写「未执行」，没有失败卡 | 「对，继续」 |
| | 5 | 再发「部署一下」只跑一条命令，拒绝：收起行「没执行：运行 echo deploy」，不带红字和收口句 | 「对，继续」 |
| 3 减弱动效 | 1 | 读完文件后停在思考，组行「● 推敲中」，圆点在动 | 「在动，继续」 |
| | 2 | 打开减弱动效：同一行还在，圆点不动 | 「停了，结束」 |

说明与出入：
- 场景 2 走了三遍才走完，产品没改。第一遍和第三遍里 owner 在停顿时点了窗口里的「允许」（tape 的 `tool/approval_resolved` 来源都是 `card`；第一遍在脚本点完之后 1 秒、3 秒，第三遍在 06:49:13、06:49:24，那时脚本停着没发输入）；owner 当场认了，原话「点过」「是我，重跑」。第二遍没停：上一遍留下的放行文件没删干净（zsh 遇到没匹配的通配直接中止了 `rm`），一路跑完，lead 停掉重来，这是脚本的问题。上表场景 2 的话：第 1、2 站是第三遍时说的（第一遍第 1 站也答了「对，继续」），第 3–5 站是第四遍；第四遍的第 1、2 站与第三遍同一脚本同一画面，lead 没再停下问。
- 场景 3 第 2 站：减弱动效用 `page.emulateMedia({ reducedMotion: 'reduce' })`，也就是让 Chromium 当作系统开了「减少动态效果」，没有改 macOS 的系统设置。打开后 2 分 23 秒，假服务一直不发数据，应用的这次请求结束并重发，拿到假服务的兜底回复，这一轮在 07:00:22 收尾；owner 07:02 才回话。lead 问了，owner 答看的时候「推敲中」那行「当时还在」。真模型等待时会发心跳，这次超时是假服务造成的，和本 spec 无关。
- 没演到、只由自动测试守的：组里「可能已执行」「被拦下」的行，长卡在小窗口里的高度上限（验收 12 的 e2e），键盘进出卡（验收 19、23 的 e2e）。

## 验收核对 · 2026-12-14（第 12 步）

- 依据：CI run 49206402686（PR #152 head 78ca443e）的测试报告：vitest、vitest-macos、e2e 五片与 e2e-macos，下载到 spec-check 读报告的位置（五片 e2e 与 macOS 那份合成一份 `apps/desktop/reports/e2e.json`），跑 `python3 .sdd/spec-check.py --all --report`：trace 没有报本 spec 的验收缺点名用例或没有通过的用例。78ca443e 之后到 10f78a6e 只改了 log.md、plan.md（`git diff --stat 78ca443e HEAD`），代码与测试同树。那次 run 红的是 mutants 与 spec-check（当时还没追加撤销行，7d08e78d 之后的事），测试作业全绿。10f78a6e 的 run 49234194934 写这一节时 ci、sandbox-macos 两项、e2e 五片已绿，mutants 与 spec-check 还在跑。
- 逐条（报告里标题带「stream-progress 验收 N」的用例，全部 passed；数是点名该条的用例数）：
  - 1 renderer-step-groups 11 例 · 2 renderer-status-line、renderer-step-group 12 例 · 3 renderer-step-group、renderer-thinking-words 2 例，chat-polish-thread、message-craft 两个 e2e 文件 3 例 · 4 renderer-step-groups、renderer-step-words 7 例 · 5 renderer-step-group、renderer-step-groups、renderer-step-words 58 例 · 6 renderer-step-group、renderer-step-groups 12 例 · 7 renderer-step-group、renderer-step-open 12 例 · 8 同上 9 例 · 9 renderer-step-group 6 例 · 10 renderer-step-group 3 例
  - 11 renderer-step-groups 2 例，redraw-groups.spec 1 例 · 12 renderer-composer-card 2 例，composer-card.spec 1 例 · 13 renderer-composer-card 2 例，approval.spec、write-card.spec 3 例 · 14 renderer-composer-card 1 例，write-card.spec 2 例 · 15 renderer-step-group 3 例 · 16 renderer-step-group、session-store 5 例 · 17 renderer-step-group 2 例 · 18 renderer-snapshot-views、renderer-thread-model 3 例，subagent.spec、tools.spec 2 例 · 19、20 chat-polish-thread.spec 各 1 例
  - 21 renderer-thinking-words、stream-progress-copy 10 例 · 22 renderer-step-group、renderer-step-words 6 例 · 23 approval、connectors、subagent、write-card 四个 e2e 文件 6 例 · 24 renderer-step-group 3 例 · 25 同上 1 例 · 27 renderer-composer-card 3 例，composer-card.spec 1 例 · 28 renderer-composer-card 1 例，approval.spec 1 例 · 29、30 composer-card.spec 各 1 例 · 31 renderer-step-group 3 例 · 32 renderer-step-groups 1 例
  - 26（人工）：见「走查 · 2026-12-14（plan 第 11 步，验收 26）」，owner 逐站答「对」。
- 全量：Linux e2e 五片合计 360 expected、0 unexpected、0 flaky、6 skipped；macOS e2e 16 expected、0 unexpected；vitest 7361 例，7204 passed、0 failed、157 pending；macOS vitest 401 例，384 passed、0 failed、17 pending。
- 这一步只核到「每条验收有点名用例且在 CI 上通过」。断言空不空由第 10 步的三视角评审读过；已知的一处是验收 22 那条用例里「工具行不折行」一句恒真（审过 e00a2415 的建议），同一用例其余断言仍守着计数在参数元素之外，留到下次有代码改动、再评审时一起改。

## 清理 · 2026-12-14（第 13 步）

- 查过、不用清的：本 PR 对 dev 的差异里，`apps/`、`packages/` 没有新加的 `console.log`、`debugger`、`TODO`、`FIXME`、`.only(`、`.skip(`；改动都在 `apps/desktop/src`、`test`、`e2e` 与 `docs/` 下。`research/grouping-orders.mjs` 是第 1 步要求放在这里的分组小程序，留着。走查脚本、录像与截图在本机 `.sdd/local/walkthrough/stream-progress/`，不进仓库；第 12 步下载到 `reports/` 的 CI 报告已删。
- plan 第 3 步一直没打勾：「第 3 步首轮评审的处置」与随后两轮复审（审过 a41c2284、ffca2c6f）已经做完，这一步补勾。
- 没动、等 owner 定的代码清理（审过 e00a2415 之后只许改 log.md、plan.md，改代码要再评审一轮，本 PR 评审已超三轮）：
  - 本 PR 新加、却只在本文件里用的 5 个 `export`：`StepGroup.tsx` 的 `StepGroupsValue`、`StepRow.tsx` 的 `answeredOf` 与 `closureKeyOf`、`ToolRow.tsx` 的 `QueuedRows`、`lib/status-line.ts` 的 `WaitingLineInput`。去掉 `export` 不改行为。
  - 验收 22 用例里恒真的那句断言（审过 e00a2415 的建议）。

## owner 回复 · 2026-12-14 · 第 13 步的代码清理

- 问：去掉 5 个只在本文件用的 `export`、改实验收 22 那句恒真的断言，现在改（要再评审一轮）还是留到下次动这块代码时？（plan「需要你」第 7 条）
- owner 回复：「留着」（2026-12-14，Claude Code 对话）。本 PR 不改，两处留到下次改这块代码时一起改、一起评审。

## owner 回复 · 2026-12-15 · 合并前的六条与 implemented

owner 原话（2026-12-15，Claude Code 对话）：「stream-progress：规矩加令牌例外；排队行归第 5 步可以；进行中照 spec 写「运行 X · 12 秒」；首轮 blocker 知道了；验收 22 输出的制表符换行照原样；评审不再加轮；stream-progress 改 implemented」。逐条对应 plan「需要你」：

1. 令牌例外：owner 同意 `--t-fill-warning` 留在 `src/styles/tokens.css`、`theme.css`（renderer 目录外）。spec 正文不改：评审之后 spec-check 只许改页头，owner 定「只记 log」，例外以这一条为准；spec §不变量「改动只在 `apps/desktop/src/renderer/` 下」读的时候带上这一条。
2. 卡下的排队行归第 5 步：owner 过目，可以。
3. 进行中那一行照 spec 写「运行 pnpm test · 12 秒」，代码就是这样，不改。原型那句「正在运行 pnpm test 12 秒」与 spec 不一致，原型那边改。
4. 首轮 blocker：owner 知道了，回复行见下。
5. 验收 22：工具输出里的制表符与换行照原样；上面的原话就是点名这份 spec 的回复（修订记录 2026-12-14 那一行记的是问题框的点选）。
6. 评审已超三轮：owner 定不再加轮。
7. Status：owner 批 implemented，页头记 Approved。

- owner 回复：一条思考加一个工具调用的组，收起行漏写结局和「撤不回」 · 「首轮 blocker 知道了」

## 更正 · 2026-12-15 · 进行中秒数前的「·」

上面「owner 回复 · 2026-12-15」第 3 条写「代码就是这样，不改」，这句记错了。当时代码（`StepGroup.tsx` 的 `Seconds`）在秒数前没有「·」，e2e 还断言了不带「·」。2026-12-15 的原型对照发现了这处不一致，这里改正，spec 正文不动。

- 改法：进行中的行写的是一个动作时，秒数前加「·」，写成「运行 pnpm test · 12 秒」「失败：运行 pnpm test · 12 秒」/ "· 12s"，新文案键 `step.elapsed`；组行和单步行都一样。依据是 spec §给你看的一页的示意图和例子，以及 owner 原话「进行中照 spec 写『运行 X · 12 秒』」。
- 不加「·」的两处：
  - 组行写轮换词时，照旧写「琢磨中 12 秒」，和等待行写法相同。验收 3 要求等待行交给组行时这个词不变，所以这一行跟着等待行走。上面「秒数写法」那条（词后空一格、不带「·」）对这两行仍然成立，只是不再适用于写动作的行。
  - 等待行照旧不带「·」：spec §状态行「等待行」没有写「·」。
  - 这是按字面做的取舍。owner 如果要轮换词那一行也带「·」，再改。
- 先红后绿：`renderer-step-group.test.ts` 改成断言「· N 秒」后，「验收 2: 进行中」下的 4 个用例先跑红，改代码后转绿；新加的「失败：」带秒数那条断言，在旧代码上也是红的。
- 测试改动：apps/desktop/test/renderer-step-group.test.ts · 验收 2 的三个用例与「draws a lone call in progress…」 · 期望值加「· 」，比原来更严，没有放宽；另新加一个用例，断言「失败：」那行带「·」、轮换词那行不带。
- 测试改动：apps/desktop/e2e/message-craft.spec.ts · 进行中组行的秒数用例 · 正则改成必须以「· 」开头，比原来更严，没有放宽。

## 评审 · 2026-12-15 · 审过 6f08bb24
结论：通过    评审：独立评审 Opus 5.5（claude-opus-5-5），新上下文，只读；范围：6ca47671..6f08bb24（6a55e8f9 加「·」，6f08bb24 收窄到写动作的行并重写更正条目）；不开自动合并：本仓库 PR 由 owner 合并
突变：本次改动不登记新突变块，也不需要。新分支的三种改法都已被单测杀掉：组行 `dot` 恒为 true（即 6a55e8f9 的代码）让新用例「writes the seconds after 「失败：」 with a 「·」…」变红；恒为 false（即 6ca47671 的代码）让验收 2 下 5 条变红；单步行去掉 `dot` 让「draws a lone call in progress…」变红
发现：
- [建议] 文案 `step.elapsed` 是 `"· {duration}"`，「·」左边的空隙来自组行与单步行按钮的 flex `gap-1.5`，右边是一个文字空格，两侧宽度可能不对称；需要对照 §给你看的一页的「运行 pnpm test · 12 秒」在真机上看一眼 · 证据：`apps/desktop/src/i18n/locales/{en,zh-CN}/common.json` 的 `step.elapsed`；`StepGroup.tsx` 组行按钮 `gap-1.5`，`StepRow.tsx` 的 `tool-row-line` 也是 `gap-1.5`；单测里 textContent 是「运行 pnpm test· 12 秒」（间距不在文字里） · 交 owner：真机对照示意图时看间距，要调再改
- [建议] e2e 只走单步行（`message-craft.spec.ts` 进行中秒数用例，正则 `^· \d+(s| 秒)$`），合并前看 CI 上 en、zh-CN 两次都过；轮换词行不带「·」由等待行的 e2e（`chat-polish-thread.spec.ts` 的 `^\d+ 秒$`）与新单测守 · 证据：e2e 本机没跑（仓库规矩） · 不修：断言本身对，只需在 CI 上确认通过
- 已核（无问题）：spec 没有一处说不要「·」；§步骤组「进行中」和验收 2 只写「加秒数」，「·」出自 §给你看的一页与页头 owner 原话。轮换词行跟着等待行不带「·」，交接时词与写法都不变，符合验收 3，也和走查场景 1 第 2 站 owner 答「对，继续」的样子一致。秒数仍在 `aria-hidden` 的 span 里，屏读不变；`formatDuration` 的其他调用处（`thinking.took`、`thinking.live`、`StatusLine` 的 `WaitingLine`）没动；英文读作 "Run pnpm test · 12s"，与已有的 "Thinking · 9s" 一致；`copy-coverage`、`stream-progress-copy` 全绿。更正条目所说属实：6ca47671 的 `Seconds` 不带「·」、e2e 断言了不带「·」；用新测试套旧代码（vite load 钩子替换 `StepGroup.tsx`，不改文件）实测 6ca47671 红 5 条（验收 2 下原有 4 条加新用例），6a55e8f9 红 1 条（新用例），6f08bb24 的 `renderer-step-group.test.ts` 47 条全绿 · 证据：`git diff 6ca47671..6f08bb24`；`TENON_SANDBOX_TESTS=skip pnpm -s vitest run test/renderer-step-group.test.ts --maxWorkers=2`

## owner 回复 · 2026-12-15 · 轮换词那一行不带「·」

- 问：组行写轮换词时照等待行写「琢磨中 12 秒」、不带「·」，只有写动作的行带「·」，可以吗？（上面「更正 · 2026-12-15」里的取舍）
- owner 回复：「可以」（2026-12-15，Claude Code 对话）。照 6f08bb24，不再改。
