# approval-card-look · 记录

## 评审 · 2026-12-15 · 审过 00ce59e9

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

标题一项按 owner 指定的第一种方案处理，保留原中英文标题及①②③原文，不替换 command-undo-copy。以下处置只指草稿修订，尚未复审。

发现：

- [blocker] 连接器参数缩短预览后，关键信息不可见仍能直接批准 · 证据：`docs/features/approval-card-look/spec.md` §对象和说明、验收 7、10；`docs/architecture/02-agent-loop/spec.md` §最小审批卡⑤、验收 36 要求参数默认展开。用九行参数推演，收件人位于 120px，原 240px 预览可见，新 100px 预览隐藏，但 `lib/approval-card.ts` 的默认焦点和回车判定均为允许 · 保留完整参数的默认展示，若坚持折叠后仍可批准，须将知情审批风险单独交 owner 裁决。 · 已修 8363f709
- [blocker] 新审批标题违反另一份已冻结规格的逐字约束 · 证据：`docs/features/command-undo-copy/spec.md` §一直要成立的规矩要求审批标题及①②③与改动前逐字相同；`docs/features/approval-card-look/spec.md` §对 02 §最小审批卡的替换与增补修改了普通标题，但页头只列 `Related`，旧稿也没有对应回链 · 补齐双向替换声明，仅放宽可拆分的呈现条款，保留原有权限语义。 · 已修 8363f709
- [major] 重跑命令与沙箱不可用的授权期限缺少对照验收 · 证据：`docs/features/approval-card-look/spec.md` §对象和说明、验收 4；`docs/architecture/04-sandbox/spec.md` §不变量第 18 条允许沙箱不可用时复用同条件下的会话授权，实际调用 `grants.ts` 的 `answerScope` 得到 `elevated → once`、普通 `command + unavailable → session` · 分开写明两种卡的风险句和期限，分别断言按钮文字与真实授权范围。 · 已修 8363f709
- [major] heavy 验收矩阵遗漏单元测试门禁 · 证据：`docs/features/approval-card-look/plan.md` §验收矩阵将验收 4、6、8–11、13 全列为 `test:e2e`，但 `spec.md` §验收标准明确引用渲染端单测，尤其验收 10 的不可逆连接器组合只能通过构造渲染输入验证 · 补列对应的 `test` 门禁和用例名，区分可由 CI 重放的单元突变与手跑桌面突变。 · 已修 8363f709

## 评审 · 2026-12-15 · 审过 adf34bcb

结论：不通过。评审者为另一个只读的 Codex 会话，第二轮。

突变：0 个。spec 阶段不跑突变

发现：

- [blocker] 长命令重新判定换卡后，新增风险警告可能留在视口外 · 证据：`docs/features/approval-card-look/spec.md` §外壳与折叠、§命令风险与期限、验收 11；`ComposerSlots.tsx` 的 `CardSlot` 只给内层卡设置请求键，外层滚动容器复用，长命令滚到底后若重判为沙箱不可用，新卡顶部的警告可能不可见，400ms 后仍可批准 · 要求换请求时滚动位置归顶，补测旧卡滚到底、重判新增警告、换卡后警告可见且防误点重新生效。 · 已修 ce664002

## 评审 · 2026-12-15 · 审过 cfb27958

结论：通过。评审者为另一个只读 Codex 会话，第三轮，也是本 spec 的最后一轮；第二轮 blocker 复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → §对 02 §最小审批卡的替换与增补、§外壳与折叠、§不做、验收 2、7。只折改动，旗标延期，原因取系统事实，保留标题原文和完整参数。
- 开放问题 2 → §对象和说明、§命令风险与期限、验收 2–5、15。分开核准命令、有快照和不可逆删除、默认收起及隔离凭据样例。
- 开放问题 3 → §对 presentation-r1 §审批卡的替换、§对象和说明、验收 8、15。检查失败用危险文字色，独立判断不可逆，保留红色后果。
- 开放问题 4 → §操作与降档、验收 7–10、14、15。补齐真实卡例，窄卡仍显示实际键位，放不下交 owner，不改键、不截期限。
- 开放问题 5 → §对 06 §界面的增补、§操作与降档、验收 13、15。保留横幅和降档提示的条件及位置，补累计、子任务、重开与缺拍样例。
- 开放问题 6 → §对 presentation-r1 §00 的两条中设计令牌取值的替换。owner 2026-12-16 已批准修订 reply-parts「对旧规格的替换」，放宽到本份负责的区域；修订由协调者在 reply-parts 的修订记录里落实，本份不改 reply-parts。完成小结和回复区保持原状。

## 评审 · 2026-12-16 · 审过 129246ec

结论：不通过。评审者为新上下文中的只读 Codex 会话，复核 owner 2026-12-16 决定的落实。

突变：0 个。只改规格文字。

- [major] approval-card-look 验收 14 只指定 800×520 窗口。按现有 `Sidebar.tsx` 264px 和 `Thread.tsx` 列宽算，扣卡内边距和边框后仍有 458px，原开放问题说的「卡内可用宽度不足 448px」根本没被测到，错误沿用原型隐藏键帽也能通过。建议：加一个卡内可用宽度低于 448px 的明确用例（例如收起侧栏前后、更窄窗口或放大字号，任选可复现的方式），核对真实键位可见、期限完整。 · 已修 87b5d3e5
- [建议] 原开放问题 2 要求真实命令、两类删除、默认收起、隔离凭据样例「转 ready 前分开核准」，新稿只写「实施前批准」。建议写明这些样例须在转 ready 前由 owner 分别核准。 · 已修 87b5d3e5

## 评审 · 2026-12-16 · 审过 7289ca40

结论：通过（复核第 2 轮，新上下文，只读，Codex；范围 129246ec~1..7289ca40）。
突变：0 个。只改规格文字。

- [建议] plan.md 交接仍写待提交 · 证据：plan.md「当前」「交接」 · 已修：改为已提交并指向本节

## 可测性试译 · 2026-12-16 · 审过 ecb368b5

独立新上下文按验收 1–15 和「一直要成立的规矩」试译，未发现必须猜测才能编写的断言，无待处置项。核对了折叠与常驻事实、窄卡的实测宽度与键位、两种删除后果和隔离样例。本次为静态核对，未执行桌面用例。

## owner 决定 · 2026-12-16 · approval-card-look 改 ready

- 先前点名的批准原话见规格页头。2026-12-16，owner 在本次对话逐例补齐验收 15 要求的核准。
- 「核准 approval-card-look 命令样例」对应完整命令、单列工作目录，风险与授权期限始终可读。
- 「核准有快照的删除样例」对应完整路径与本轮一键还原说明。
- 「核准不可逆的删除样例」对应完整路径、红色后果和危险允许钮，默认与回车均拒绝。
- 「核准写入与编辑默认收起的样例」对应只折叠改动内容，保留对象、原因、后果与期限。
- 「核准隔离凭据对照样例」对应受保护的假凭据与同名普通文件，前者说明内容去向且只允许一次。
- 本次按「先把已有的复审和整合做完，再继续剩下的 UI 对齐」执行。样例核准不授权执行真实命令、删除文件或使用真实凭据。

## 测试与初稿复核 · 2026-12-16

初稿 `536eb96b` 在 30 项隔离桌面用例通过后，独立评审仍确认了测试追踪、图标按钮、授权对照、视觉样式和测试作者分工的问题。实际运行两套旧文字检查，四项把无文字图标误判成应有一行文字。按下色错误，两种主题的灰格与按钮圆角实为 12px，暗色阴影不符。原型分支未作为交付分支。回到 #167 的干净基线，由独立测试作者按规格和已核实的缺口先交测试，再另派实现。

测试作者提交：cbe9f57e

测试作者提交：5d2e512e

- 第一份提交只有重判复现。隔离 Linux 桌面实测新卡离顶部 696px，期望为 0。第二份补验收 1–14 的实际场景，旧卡的危险样式、命令分块与双语降档按钮有 6 项单测失败。
- 测试改动：apps/desktop/test/renderer-approval-keys.test.ts · 防误点时长 · 收紧为严格等于 400ms，另核 399ms 与 400ms 的答复。
- 测试改动：apps/desktop/test/renderer-approval-card.test.ts · elevated risk · 风险句与命令分块后逐字检查双语原句、命令、目录、顺序和一次性范围。
- 测试改动：apps/desktop/e2e/write-card.spec.ts · 写入和删除 · 改核箭头的可访问名、开合和键盘操作，命令与目录分别核对完整原值。
- 测试改动：apps/desktop/e2e/ux-craft.spec.ts · a path breaks only after a slash · 对象用代码元素，开合图标核对双语可访问名，原路径断行检查保留。
- 测试改动：apps/desktop/e2e/text-fit-02.spec.ts · step 22’s write · 无文字箭头改核可访问名、开合、可见性、位置与图标边界，保留其余文字防裁切。
- 测试改动：apps/desktop/e2e/text-fit-r1.spec.ts · approval reasons · 展开前后分别核图标、可访问名和状态，文字仍按原规则检查。
- 测试改动：apps/desktop/e2e/sandbox.spec.ts · 04 验收 18、32 · 双语共用同一工作区命令，按请求标识对照待批范围、按钮和实际授权，保留拒绝与重跑后回到沙箱的验证。
- 测试改动：apps/desktop/e2e/composer-card.spec.ts · 2000-character command · 检查新间隔及内外圆角，保留半窗滚动和按钮命中，增加长参数全文检查。
- 测试改动：apps/desktop/e2e/subagent.spec.ts · a subtask card keeps its object · 将间隔上限收紧为精确 8px，并补重开检查。

审批卡组件中将对象分块和键帽拆成各自的展示函数，原有风险判定、答复与焦点放在同一张卡中，避免普通与不可逆的键位判断分叉。StepGroup、StepRow 保留原开合结构。renderer-approval-card 的既有组合用例统一核对原因、类型和可逆性矩阵。本地 124 项相关单测、构建、类型、格式和 lint 通过。换卡与焦点见 E6。

## 评审 · 2026-12-16 · 审过 536eb96b

结论：不通过。评审：实施第一轮，范围 `b51c350c..536eb96b`。规格与设计、知情审批与权限语义、突变与测试充分性三个独立视角，另由独立汇总者合并同项证据。四个新上下文的派发配置均为 `gpt-6.3-astra high`。本轮只审原型提交，未覆盖后续测试与实现分开的版本。不开自动合并。

突变：新出并实测 14 个，首跑存活 0 个。隔离副本单元 12 个，各自触发断言失败，基线和还原后均为 123 项通过。另手跑桌面 2 个，均触发断言失败，还原后 2 项通过。macOS 专属 0 个。单元重放块待复审按最终源码核实，桌面只记数。下列 Stryker 报告另计。

发现：

按规格「防谁和怎么定级」的「违反成文规则」行列 4 项 blocker，按「其余违反验收或规矩」行列 6 项 major。本轮均待处置，待复审核对实际修复提交或处置依据。测试缺口不据此推断已发生误批或泄漏。下列代码路径相对 `apps/desktop/`，组件相对 `src/renderer/src/components/`。

- [blocker] 验收 1、7、12 没有任何按本规格点名的测试，且多处验收矩阵与真实用例不符（三个视角） · 证据：细则 7 要求「每条验收都要有测试点名它，或者标（人工）/（live）」「standard 起，测试用例名带『spec 编号或名字 + 验收号』」。检索该提交的测试只得 12 处，桌面只点名 2、3、5、6、8、9、11、13、14，单元只点名 4、10、11。矩阵单元 6、8、9、13 和桌面 4、10 无对应点名用例。验收 3 的真实名称与拟名不同，验收 9 的桌面点名用例在 `e2e/subagent.spec.ts`。旧规格用例已有部分覆盖，见下方核对 · 待处置，补断言与点名，保留旧规格覆盖，按实际用例、层级与平台校准矩阵。
- [blocker] 修 bug 的复现用例缺「复现」标记，重判复现未单独提交（规格、突变） · 证据：细则 7 和所引 testing.md「修 bug」。`e2e/composer-card.spec.ts` 的「重判归顶、警告可见与重新防误点」及「卡内可用宽度低于 448px 时键帽可见、期限完整」均未标「复现」。重判旧卡实测 `scrollTop` 预期 0、实得 696，修后聚焦验证已绿。窄卡焦点也有前后记录，见 E6。该区间只有一次同时含复现和实现的提交 · 待处置，区分旧缺陷与本次引入的退化，保留引入证据和独立复现提交，不倒填原型历史。
- [blocker] heavy 测试作者提交缺失（突变） · 证据：细则 7 所引 testing.md「先写测试」要求测试作者单独提交并记「测试作者提交」。本区间只见一次同时改测试与产品的提交，log.md 没有独立测试作者提交记录，无法核对定稿测试的前后差异。此证据只证明记录缺失，无法据此判断两个角色是否同一人 · 待处置，复审核实独立测试基线、记录及之后的差异，无法补证的流程偏差须由 owner 裁决。
- [blocker] 伪对象未在文件头说明复现的真实行为（规格、突变） · 证据：heavy 验收矩阵要求「每个伪对象，在文件头写一句『它复现了真依赖的哪几条行为』」，plan 第 6 步亦有此要求。`e2e/approval.spec.ts` 验收 8 覆盖 `approval.current`，`e2e/composer-card.spec.ts` 验收 11 覆盖 `approval.current` 和 `approval.respond`，仅用例前有局部注释 · 待处置，在两份文件头分别说明检查失败组合、重判换请求和答复的模拟范围。
- [major] 卡内样式实际取值不符合「卡面细则 / 外壳与折叠」和批准的 Button、阴影取值（规格，验收 1、9、14、15） · 证据：`thread/ApprovalCard.tsx` 的 `FIELD_CLASS`、`BUTTON_CLASS` 用 `rounded-lg`，`src/styles/theme.css` 的 `--radius-lg` 指向 `src/styles/tokens.css` 中的 12px，灰格和按钮均应为 8px。`composer/ComposerSlots.tsx` 的 `CardSlot` 用 `shadow-xs`，暗色映射为浅色 6%，设计导出为黑色 28%。普通允许钮的 `active:bg-fill-accent-pressed` 缺少对应的颜色映射 · 待处置，仅局部修正并断言亮暗计算值，不改全局令牌。
- [major] 新图标箭头会使原有双语文字回归测试报错（安全、突变，验收 2、14） · 证据：独立一组桌面回归 6 例，4 失败、2 通过。`e2e/text-fit-02.spec.ts` 的 step 22 和 `e2e/text-fit-r1.spec.ts` 的 approval reasons 各中英两例均报 `approval-change-toggle` 呈现 0 行、预期 1 行。`thread/ApprovalCard.tsx` 的 `ApprovalCard` 改用带可访问名的图标按钮。`e2e/helpers/text-fit.ts` 的 `measureTextFit` 只取直接包含非空文本节点的元素，`textFitViolations` 对该按钮要求 1 行 · 待处置，保留实际文字的适配断言，另核图标钮双语可访问名、开合状态、可见性、尺寸与裁切，记录测试改动并重跑两组中英用例。
- [major] 验收 4 缺同一工作区命令、逐例同一请求的按钮、待批和实际授权对照（三个视角） · 证据：`e2e/sandbox.spec.ts` 的 04 验收 18 在第一次拒绝的请求上查中英按钮，第二次允许时查授权，未再核按钮。04 验收 32 绑定重跑用另一条命令且仅英文。`test/renderer-approval-card.test.ts` 的双语重跑断言使用手填 `allowScope` 的静态卡 · 待处置，同一命令分别测两条路径的中英文，逐个请求核对按钮、`allowScope` 和 `grant.scope`。
- [major] 验收 7、10 的连接器组合未落到桌面（三个视角） · 证据：`e2e/composer-card.spec.ts` 的 2000 字符用例仅查 notes / echo 超 240px 的长参数、收件人、末项、无渐隐和独立限高，最后点击拒绝。`e2e/connectors.spec.ts` 的定义变化场景也只点击拒绝。`test/renderer-approval-card.test.ts` 分别核对 `objectParts`、`changeView`、`connectorCardName` 及焦点、键盘纯函数，无法检出 `ApprovalDetails` 漏渲染或真实按键答复错误 · 待处置，补短参数、九行约 120px 处收件人及长参数的可读对照，核原名分隔符、隐藏字符与身份回退。补普通连接器默认焦点、回车、Esc、空格及点击的真实答复，并核不可逆连接器构造输入各焦点的回车拒绝，对照请求和决定。
- [major] 验收 12、14 的间距、长对象和实际按键对照不完整（三个视角） · 证据：`e2e/approval.spec.ts` 的 `expectNoPrefixGap` 只量单步，中文用发送取代，组摘要只核文字。`e2e/composer-card.spec.ts` 的 `expectNarrowActions` 对应窄卡用例仅中文亮色、英文暗色，网址主机短且路径长。普通卡只按 Esc，不可逆只按回车，仅核卡消失与请求数。长参数另在英文用例，未核齐长文件路径、长参数、长域名期限、其他预览高度 · 待处置，补拒绝后单步与组摘要中英间距，补双语亮暗长对象、窄卡两键及实际答复对照。
- [major] Stryker 的字段、说明与按钮外观有可复现单元盲区（突变） · 证据：删除字段名、去掉灰格与普通按钮配色、改错说明色后，受测单元仍绿。四份源码与被审版本一致，117 个候选中 49 检出、50 存活、18 未覆盖。`thread/ApprovalCard.tsx` 为 47、43、18，`thread/StepGroup.tsx` 有 7 个存活，`thread/StepRow.tsx` 与 `composer/ComposerBanner.tsx` 各检出 1 个。报告没有 `composer/ComposerSlots.tsx` 条目 · 待处置，按细则 8 对正常误删或改错条件的缺口补证，核字段、配色、箭头状态、说明与警告次序及组摘要。已有部分桌面断言，不能据单层结果认定全门禁存活。

补充核对：

- 验收 1 的 `e2e/composer-card.spec.ts` → `cardFits` 点名 stream-progress 验收 12、27。`e2e/subagent.spec.ts` 的子任务卡首次只量左内距，重开未量内距。未核齐卡、自动档条、输入框同屏顺序。验收 2 未核齐各卡型双语标题逐字及无旗标、无模型理由。验收 3 已实测两类删除与自动档免问。验收 5 普通同名文件位于工作区外，验收 15 另需项目内普通文件。
- 验收 6 搜索后端、原始网址与规范化主机有桌面断言。验收 8 四组合检查存在性和类名，验收 9 有五种期限和真实子任务样例，未核齐危险文字、按钮前景、底色、边色与各期限配色。验收 11 的重判用例实测归顶、警告可见、399/400ms 边界和只答新请求，未核到同 ID 阅读位置以及首张、普通换卡同样边界的完整对照。验收 13 已查三种降档、关闭、首次标记和重开，普通失败样例为读取缺失文件。
- Linux 聚焦桌面两次分别 23 项和 30 项通过，重叠不相加，且未包含上述 4 个失败用例。后一次与被审桌面差异还涉及还原动作翻译。已有测试改动理由与分格、可访问名、间隔及 400ms 收紧相符，未见删除安全断言。未见改动权限判定、IPC 契约、持久化或新增外发。准确 PR 提交的 CI、旧代码验证、历史重放及验收 15 的 macOS 同状态实拍和 owner 现场走查均未核实。

既有问题：

- [既有] 越界 Delete 在没有 `facts.toolName` 时沿用「修改这个文件？」（安全、规格） · 证据：`b51c350c` 的 `src/renderer/src/lib/approval-card.ts` → `titleKey` 已作同一判断，`536eb96b` 的 `e2e/write-card.spec.ts` 验收 3 明确复现该标题并核对真实路径和「撤不回。」。验收 2 要求「对照改动前的中英标题逐字核对各卡型」，验收 3 要求「标题均不承诺永久删除」，本次保留原文，不计入本轮结论。按既有安全问题列入 plan「需要你」供 owner 走查。维持原状会让人只从标题无法分辨删除和编辑，修改需另核旧规格标题约束及可靠的动作来源。

## 提交复核 · 2026-12-16 · 独立测试后的产品实现

- 初稿没有作为交付基线。以 #167 为起点，先交独立测试 `cbe9f57e`、`5d2e512e`，产品提交 `5bb507f1`。补齐实际验收号、复现标记、伪对象说明、验收矩阵和图标开合检查。原评审的标题提醒保留在 plan「需要你」。
- 已核对实际变更的应用文件与测试文件摘要。Linux 桌面 41 项通过，含验收 1–14 点名用例和两组旧文字回归。覆盖连接器、重判、真实授权范围、中英亮暗窄卡、等待与拒绝间距。验收 15 仍须现场。
- 提交复审时按三份原报告逐项核对，尤其是原单元覆盖薄弱处，待复核后登记实际可重放的突变。

## 回归 · 2026-12-16 · 卡槽与操作行

- 单元测试替换了卡的子组件，仍要求滚动容器负责固定末行。第一次合流全检和突变基线暴露了这项回归。恢复滚动容器负责定位和背景，保留局部阴影和卡内双语按钮。没有改变原断言。见 `6f811934`。
- 11 份单元测试 282 项通过。逐一核对变更的应用和测试文件摘要后，隔离 Linux 桌面验收 1–14 及两套历史文字回归再次 41 项通过。验收矩阵现列每层的真实代表标题，参数化用例按标题模板记录。

## 评审 · 2026-12-16 · 审过 eba4d681

结论：通过。评审：实施第二轮，增量：只看 536eb96b..eba4d681 中首轮发现、修复及受影响的调用方。原型提交未进入交付分支，实际核对范围为 `603ab351..eba4d681` 及本轮验收矩阵回填。规格与设计、知情审批与权限语义、突变与测试充分性三个视角及独立汇总者沿用各自的上下文，派发配置均为 `gpt-6.3-astra high`。本轮未开自动合并。

突变：本轮新出 0 个。首轮 14 个首跑存活 0 个，其中桌面手跑 2 个只记数。首轮 12 个单元候选在 `3d4a2fa3` 的隔离副本逐个实测，均因断言失败退出 1，基线及还原后均为 124 项通过。已核对 `eba4d681` 中各段原文唯一命中、指定测试仍在，按验收 2–13 登记为 M1–M12。未在该提交重跑这 12 项。Stryker 结果另计。

发现与处置：

沿用首轮「违反成文规则」和「其余违反验收或规矩」两行定级。下列路径相对 `apps/desktop/`，组件相对 `src/renderer/src/components/`。

- [blocker] 验收点名缺失、矩阵与真实用例不符 · 证据：`5d2e512e` 补齐验收 1–14 的点名测试，包括 1、7、12 及单元 6、8、9、13 和桌面 4、10。核对订正后的代表标题与层级，验收 9 子任务在 `e2e/subagent.spec.ts`，验收 10 连接器在 `e2e/approval-interactions.spec.ts`。本轮矩阵另补新增单元及验收 3、5 的旧单元检出用例，验收 15 保留人工 · 已修 3d4a2fa3
- [blocker] 重判复现缺标记且未单独提交 · 证据：`e2e/composer-card.spec.ts` 的「复现重判归顶、警告可见与重新防误点」单独先交，旧卡重判后距顶部 696px，修后归零、警告可见，399ms 未答、400ms 只答新请求。同 ID 重投保留阅读位置。窄卡焦点是原型迭代中的新布局问题，交付分支先在 `5d2e512e` 核四种语言和主题组合下的实线外框，未作为旧版缺陷登记 · 已修 cbe9f57e
- [blocker] heavy 测试作者提交及记录缺失 · 证据：`cbe9f57e` 仅含复现，`5d2e512e` 仅含测试及助手，随后产品提交登记两条「测试作者提交」。至 `3d4a2fa3` 测试无差异。核对合流后本规格的变更，`eba4d681` 只补单元用例、断言和注释，未削弱原断言 · 已修 5bb507f1
- [blocker] 伪对象缺文件头说明 · 证据：`e2e/approval.spec.ts` 说明四种检查与可逆性组合，`e2e/composer-card.spec.ts` 说明重判、换请求、沙箱警告与拦截网络答复，`e2e/approval-interactions.spec.ts` 区分真实连接器答复与未执行的模拟请求。新增静态渲染用例亦写明替代范围 · 已修 5d2e512e
- [major] 灰格、按钮、按下色与暗色阴影不符 · 证据：`thread/ApprovalCard.tsx` 的 `FIELD_CLASS`、`BUTTON_CLASS` 局部取 8px，普通允许钮直接使用既有按下色。`composer/ComposerSlots.tsx` 的 `CardSlot` 使用 `src/styles/tokens.css` 仅为审批卡定义的阴影。中英亮暗四组桌面用例实测两钮及灰格圆角、按下色、亮色阴影及暗色黑 28%，未改全局按钮 · 已修 5bb507f1
- [major] 两组中英文字回归误测无文字图标 · 证据：`e2e/text-fit-02.spec.ts` 的 step 22、`e2e/text-fit-r1.spec.ts` 的 approval reasons 保留文字测量，改由 `e2e/helpers/approval-look.ts` 的 `expectChangeArrow` 核双语可访问名、开合状态、可见性、图标边界及标题对齐。已记测试改动，原失败 4 例均绿 · 已修 5d2e512e
- [major] 两类命令未逐请求核对中英文按钮和实际授权 · 证据：`e2e/sandbox.spec.ts` 的 04 验收 18、32 共用 `workspaceCommand`。普通命令拒绝后在实际允许的请求上重查警告、对象、按钮和 `allowScope`，绑定重跑另核完整风险句。中英各按请求 ID 对应授权记录，分别为 `session`、`once`，保留下一次回到沙箱的验证 · 已修 5d2e512e
- [major] 连接器真实卡面和键鼠答复缺对照 · 证据：`e2e/approval-interactions.spec.ts` 验收 7、10 核短参数、隐藏字符、九行收件人和末项。普通卡核焦点，按同请求 Tape 对照回车、空格、点击和 Esc。不可逆构造卡核分隔符、已删回退、原因、后果及默认拒绝，在主进程边界逐项核各焦点回车等操作的请求 ID 与决定。`e2e/composer-card.spec.ts` 和 `e2e/connectors.spec.ts` 补长参数及定义变化 · 已修 5d2e512e
- [major] 拒绝间距、窄卡长对象及按键对照不全 · 证据：`e2e/approval-interactions.spec.ts` 验收 1、12 在拒绝后测中英单步与组摘要的字符间距。`e2e/composer-card.spec.ts` 验收 9、14 中英各跑亮暗，800×520、110% 缩放下实测可用宽度低于 448px，核长主机、长路径、长参数、键帽、期限和焦点。普通回车直接核请求和允许，普通 Esc、不可逆回车及 Esc 在窄卡通过卡片关闭与后续请求验证，明确的拒绝决定另由键鼠专项覆盖。`e2e/ux-craft.spec.ts` 验收 14 保留其他预览 240px 断言 · 已修 5d2e512e
- [major] 字段、说明、按钮和箭头的单元测试盲区 · 证据：`test/renderer-approval-look.test.ts` 的 `fields` 和开合用例查字段名、原值、灰格、说明、两钮配色、参数及箭头方向。`test/renderer-approval-card.test.ts` 的 `factsInOrder` 锁定两类命令警告、后果与对象顺序。`test/renderer-step-group.test.ts` 验收 12 核等待、运行、完成三态的组箭头。Stryker 在同一批 126 个候选中保留原 51 个检出，另检出原存活 47 个、未覆盖 6 个，包含首轮所报缺口 · 已修 eba4d681

修复影响与证据边界：

- `6f811934` 将操作行固定位置和背景移回 `CardSlot`，核对 `ApprovalCard` 的末行仍匹配选择器。长命令和连接器在滚动首尾均能命中按钮。首张、排队换卡和重判各核 399/400ms 边界。未改权限键表、默认焦点、授权来源或答复路径。
- 修复后相关单元 282 项、Linux 聚焦桌面 41 项通过。复核至本轮提交，所涉桌面用例和审批组件无后续改动，合流带入的双语目录差异仅为还原操作。补测后的 Stryker 报告对应本轮 4 份产品源码和 11 份测试源码，基线 273 项，104 检出、13 存活、9 未覆盖。卡槽不在报告内，另有单元和桌面证据。
- 剩余 22 项均在 `thread/ApprovalCard.tsx`。16 项涉及焦点、键帽、点击、开合及改动提示，有对应桌面断言，未逐项在桌面施加突变。4 项在现有命令、参数和写入输入下等价。另 2 项涉及 React 列表键，未认作等价，双格与编辑前后值已有测试，未见实际产品退化。
- 结论限本轮增量复审。准确提交的 CI、历史重放和旧代码验证尚未核实。验收 15 的 macOS 同状态走查、项目内同名普通文件对照及 owner 逐项验收仍待进行。

既有问题：

- [既有] 越界删除缺工具名时仍显示「修改这个文件？」 · 证据：`b51c350c` 的 `src/renderer/src/lib/approval-card.ts` → `titleKey` 已有该分支。按验收 2、3 保留原标题、路径与后果，已在 plan「需要你」提示 owner 走查。

### 突变 M1 · approval-card-look 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/approval-card.ts
测试：apps/desktop/test/renderer-approval-card.test.ts
原文：
```
input['replace_all'] === true ? 'confirm.change.replaceAll' : null
```
改成：
```
input['replace_all'] === false ? 'confirm.change.replaceAll' : null
```

### 突变 M2 · approval-card-look 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/approval-card.ts
测试：apps/desktop/test/renderer-06-copy.test.ts
原文：
```
if (card.facts['toolName'] === 'Delete') return 'confirm.title.file.delete'
```
改成：
```
if (card.facts['toolName'] === 'Delete') return 'confirm.title.file.write'
```

### 突变 M3 · approval-card-look 验收 4 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/ApprovalCard.tsx
测试：apps/desktop/test/renderer-approval-card.test.ts
原文：
```
elevated ? { command: '' } : visibleFacts(card.facts)
```
改成：
```
visibleFacts(card.facts)
```

### 突变 M4 · approval-card-look 验收 5 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/approval-keys.ts
测试：apps/desktop/test/renderer-approval-card.test.ts
原文：
```
category === 'auto-run' || category === 'hardlink' ? category : 'credential'
```
改成：
```
category === 'auto-run' || category === 'hardlink' ? category : 'hardlink'
```

### 突变 M5 · approval-card-look 验收 6 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/ApprovalCard.tsx
测试：apps/desktop/test/renderer-approval-card.test.ts
原文：
```
? { host: hostOfUrl(card.target.url) }
```
改成：
```
? { host: card.target.url }
```

### 突变 M6 · approval-card-look 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/approval-card.ts
测试：apps/desktop/test/renderer-approval-card.test.ts
原文：
```
kind: 'arguments', expanded: true
```
改成：
```
kind: 'arguments', expanded: false
```

### 突变 M7 · approval-card-look 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/ApprovalCard.tsx
测试：apps/desktop/test/renderer-approval-card.test.ts
原文：
```
why === 'confirm.reason.flagged.inspector-failed'
```
改成：
```
irreversible
```

### 突变 M8 · approval-card-look 验收 9 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/approval-keys.ts
测试：apps/desktop/test/renderer-approval-keys.test.ts
原文：
```
'confirm.scope.subtaskDomain' : 'confirm.scope.subtask'
```
改成：
```
'confirm.scope.sessionDomain' : 'confirm.scope.subtask'
```

### 突变 M9 · approval-card-look 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/approval-card.ts
测试：apps/desktop/test/renderer-approval-card.test.ts
原文：
```
if (card.reversibility === 'irreversible') return 'deny'
```
改成：
```
if (card.reversibility === 'irreversible' && from !== 'allow') return 'deny'
```

### 突变 M10 · approval-card-look 验收 11 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/approval-keys.ts
测试：apps/desktop/test/renderer-approval-keys.test.ts
原文：
```
export const APPROVAL_CLICK_GUARD_MS = 400
```
改成：
```
export const APPROVAL_CLICK_GUARD_MS = 300
```

### 突变 M11 · approval-card-look 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/StepRow.tsx
测试：apps/desktop/test/renderer-step-group.test.ts
原文：
```
{t('step.lead.not-run')}
```
改成：
```
{t('step.lead.not-run')}{' '}
```

### 突变 M12 · approval-card-look 验收 13 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ComposerBanner.tsx
测试：apps/desktop/test/renderer-06-mode.test.ts
原文：
```
onClick={() => store.dismissDowngrade()}
```
改成：
```
onClick={() => void store.dismissAutoNotice()}
```

单点核对：84602d8d · 从 fb3e5bdf 同步 dev 89c59cc5，核对重新生成的 docs/README.md。相对该基线，审批卡 25 份产品与测试文件的增删内容与第二轮审过的 eba4d681 一致。提问卡计划沿用 dev 版本 · 通过

单点核对：7711177d · 同步 dev c27786b3 后再次核对目录及审批卡差异。21 份文件与 eba4d681 逐字相同，另将已审改动逐处应用到该基线的中英文目录、tokens.css 和 text-fit-02.spec.ts，结果与合流后 4 份文件逐字相同。docs/README.md 相对 dev 仅更新审批卡和提问卡的走查提醒 · 通过

## 草稿检查 · 2026-12-16 · #174

- `fb3e5bdf` 对 #167 的 `603ab351`，CI 49754625814 草稿通过。任务 153282815286 在旧代码上重放了 17 个变更测试文件，15 项断言失败，0 条阻断。验收 11 的桌面复现不在单元门禁内，产生 1 条提示。修复前的 696px 与修复后的归顶、399/400ms 由隔离窗口实测，见本份实施和复审记录。
- 草稿不跑完整桌面和历史突变。以 dev 为目标后，再核对完整检查与 M1–M12。

## 合入核对 · 2026-12-20 · approval-card-look

- #174 的 `b35101be` 通过正式检查 50563031949 的全部 12 项，独立评审合入 `df5ec1e8`。12 项登记突变全被检出，旧代码回放对 17 个文件得到 15 条失败断言，另有 1 条提示。重判归顶的桌面用例未取得旧代码回放的有效失败断言。前期隔离实测旧版仍偏移 696px，修复后归零。正式 Linux 测试中重判归顶、警告可见和重新防误点均通过。
- 实施 PR 增加 2343 行、删除 251 行，15 项验收。按本批 #156 的 5425 行、15 项参照，均未超过 1.5 倍。
- 合入后的 dev 检查 50564803973 对应 `df5ec1e8`，12 项全通过。正式 PR 的 Linux 五片共 544 项，macOS 桌面 26 项，包含此前归档发送、步骤重绘、设置切页和手填入口的回归。整合版 `19af4384` 的 apps 和 packages 与最终 dev 相同。构建通过，首次 pnpm check 中工具行展开用例超时，原文件单独复跑 20 项通过。未改断言或超时，完整复跑 7482 项通过、149 项跳过。现场走查和状态批准另记。
