# list-and-model-menu · 记录

## 评审 · 2026-12-15 · 审过 fe62bf95

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

- [blocker] 暗色「用量最大」标签对比度不达标 · 证据：`list-and-model-menu/spec.md` §需先进设计系统、`docs/ux/design-system/README.md` §颜色，按原型 10.9 和导出令牌复算，普通行约 3.81∶1、选中行约 3.00∶1，均低于规定的 4.5∶1 · 将此冲突列入开放问题，调整待批变体并在验收 11 补对比度断言。 · 处置：已修 4b8d47e1
- [major] 暗色勾选框被写死为白勾 · 证据：`list-and-model-menu/spec.md` §多选与搜索、§需先进设计系统，原型 9.8 使用 `t-text-on-accent`，该令牌在暗色主题为深色 · 改为跟随主题使用该令牌，验收 5 覆盖亮暗两套。 · 处置：已修 4b8d47e1

## 评审 · 2026-12-15 · 审过 11665577

结论：通过。评审者为另一个只读 Codex 会话，第二轮；第一轮的 blocker 与两条 major 复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

按本次修订前的开放问题顺序记录。

- 开放问题 1 → 「页头与列表」及验收 1、4。保留独立返回和主按钮「新对话」。
- 开放问题 2 → 「页头与列表」「多选与搜索」及验收 5、6、8。保留三态全选与独立搜索行，多选栏可打开搜索。
- 开放问题 3 → 「多选与搜索」及验收 5、6。按页签提供批量动作，多选仍显示未读。
- 开放问题 4 → 「对 02 的增补」「一直要成立的规矩」及验收 9–14。按真实目录显示默认和用量标签，保留厂商、地址、长文本与运行提示。
- 开放问题 5 → 「需先进设计系统（待批）」及验收 11。待批清单第 19 项采用不透明混色底，逐态核对对比度。
- 开放问题 6 → 「页面打开期间的外壳」及验收 3、4。分别断言页面标识与实际会话，保留任务和草稿检查。
- 开放问题 7 → 「对 presentation-r1 §00 的两条的替换」。owner 2026-12-16 已批准修订 reply-parts「对旧规格的替换」，放宽到本份负责的区域；修订由协调者在 reply-parts 的修订记录里落实，本份不改 reply-parts。

## 评审 · 2026-12-16 · 审过 18a51178

结论：不通过。评审者为新上下文的只读 Codex 会话，复核 owner 2026-12-16 决定的落实。

突变：0 个。只改规格文字。

- [blocker] decisions.md「owner 原话」只有 2026-12-15 的回复，缺少 2026-12-16 的逐字原话及对话出处。 · 处置：已修 eb2ea6ee

## 评审 · 2026-12-16 · 审过 4b88509c

结论：通过（复核第 2 轮，新上下文，只读，Codex；范围 18a51178~1..4b88509c）。
突变：0 个。只改规格文字。

- [建议] plan.md「当前」「交接」仍写待协调者提交 · 证据：plan.md · 已修：改为已提交并指向本节

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。

## 实施 · 2026-12-16 · 第 3、4 步

- `SessionsPage` 分标题与操作两行，页签改为下划线，搜索行独立保留，框内清除后回焦当前模式的搜索钮。`SessionsPageRow` 对齐 768px 内容列、52px 行高、行间线和两侧各 10px 外延，去掉列表行的当前页标记。保留行菜单调用。
- `SessionsSelectBar` 与行共用 `SessionCheck`。表头原生三态，行保留单个复选目标及未读描述，批量删除图标改为中性色。未改确认框、批量范围、请求和持久化。
- `apps/desktop/e2e/list-and-model-menu.spec.ts` 覆盖验收 1–8 的页头与行测量、外壳联验、焦点、勾选和筛选、两种搜索截图、模拟部分删除失败和两页签读取失败重试。`apps/desktop/e2e/session-basics-page.spec.ts` 复用并加强任务、草稿、焦点、逐层 Esc、批量动作和迟到答复检查。
- 测试改动：apps/desktop/e2e/session-basics-page.spec.ts · session-basics 验收 20、24 · 全部会话页打开时用「查看全部」的唯一当前页标记、后台首条消息和返回后的会话核对未切换，保留停止任务调用次数。其余相关用例补验收号或焦点断言。
- 构建、格式、lint、强制类型检查通过。相关单测 13 个文件 155 项通过，涵盖 session-basics 的 page、page-flow、pages、select、focus、menu、copy-page、boxes、list-ops、unread，以及 renderer-row-click-focus、renderer-composer-focus 和 theme-css。Playwright 在上述两文件收集 23 项，未在本机启动 Electron，实际结果与截图交 CI。
- PR #162 的 `ecd2bd59` 上 spec-check 和 draft-ok 失败，E2E 跳过。本地 spec-check 提示既有评审处置、评审后变更和本轮未提交实现待审。协调者合入外壳后联验、提交并安排正式评审。第 5 步和验收 9–14 下一轮，未改规格状态。
- 本地 spec-check 共 87 条阻断，全部来自 review，其中 18 条对应本轮 6 个未提交文件在三份旧评审后的变更。另有 21 条警告，包括同一 PR 已有四条规格评审记录，超轮次待 owner 裁决。新上下文只读预审核对了 6 个文件的哈希及验收 1–8 用例，未发现新增阻断或重大问题。未跑突变，预审不替代最终提交评审。

## 评审 · 2026-12-16 · 审过 2a6d3c37

结论：不通过（PR #165 第 1 轮，新上下文，只读，Codex）。

突变：0 个（本轮未跑）

- [major] 搜索框内的 × 按下时向下跳动 15px，原地松开可能无法清空 · 证据：`SessionsPage.tsx` 的 SessionsPage 以半高位移居中，`ui/button.tsx` 的 buttonVariants 按下时将位移改成 1px · 已修 4af5124a
- [major] 强制颜色模式下多选空框及键盘焦点标识消失 · 证据：`SessionCheck.tsx` 的 SessionCheck 只靠阴影描边，`SessionsSelectBar.tsx` 的 SessionsSelectBar 将原生框设为透明，强制颜色模式下阴影会被移除 · 已修 4af5124a
- [major] 验收 3 的外壳联验尚未满足 · 证据：`Sidebar.tsx` 的 Group、Sidebar 仍标记原会话，`TopBar.tsx` 的 TopBar 仍显示标题和菜单 · 不修：归 #169 外壳路接入 pageOpen，合入顺序 #169 在前
- [建议] 选中行时间文字对比度线索在本 PR 不成立 · 证据：`SessionsPageRow.tsx` 的 SessionsPageRow 将选中底与悬停底互斥处理 · 不修：本 PR 选中底已是 bg-alpha-1，约 5.44∶1

## 实施 · 2026-12-16 · 评审第 1 轮修复

- `SessionsPage` 在搜索框清除钮局部覆盖按下位移，保持垂直居中。`SessionCheck` 在强制颜色模式使用系统色实线边框、勾和横线，表头与 `SessionsPageRow` 的键盘焦点均用 2px 实线轮廓。未改通用按钮、外壳、行菜单及选中底，保留 expectCurrent 和 expectPageOverCurrent。
- `apps/desktop/e2e/list-and-model-menu.spec.ts` 新增验收 8 按住 × 定位、原地松开清空收起并回焦，验收 5 强制颜色下表头和行的边框与键盘焦点，验收 2、5 选中底优先于悬停、时间文字与合成底色对比度不低于 4.5∶1。未改弱已有测试。
- 修前用组件类名和编译后的 CSS 复现按下位移及强制颜色缺失，修后样式检查通过。按令牌复算时间文字对比度，亮色约 5.44∶1、暗色约 6.93∶1。无界面 Chromium 在沙箱内未能启动，未运行 Electron。Playwright 在两个会话页测试文件收集 26 项，实际交互与外壳联验待 CI。
- oxfmt、构建、lint（含 colors:check）、强制类型检查和相关 Vitest 通过，14 个文件共 171 项。待协调者提交、给前两项补提交号并安排复审。
- spec-check 仍被评审门禁拦截。第 1 轮结论为不通过，两项已修待填提交号，修复后的工作区需复审。

## 评审 · 2026-12-16 · 审过 0eaea468

结论：不通过    评审：PR #165 第 2 轮，Codex 新上下文独立复审第 3、4 步，增量：只看 2a6d3c37..0eaea468。另核对 #169 的 96b1b152 调用方。未开自动合并。
突变：0 个。按增量规则不出新突变，上轮无存活突变。

- [major] 搜索框内的 × 按下时跳动 · 证据：`SessionsPage.tsx` 的 SessionsPage 局部覆盖 `ui/button.tsx` 的 buttonVariants。实跑 `lib/utils.ts` 的 cn，按下态只保留负半高位移，编译 CSS 与静止态一致。closeSearch 仍清空、收起并回焦当前搜索钮，验收 8 新增原地按住和松开断言 · 已修 4af5124a
- [major] 强制颜色下多选空框及键盘焦点消失 · 证据：`SessionCheck.tsx` 的 SessionCheck 在强制颜色下保留系统色实线框，空框 1px，半选和全选 2px。`SessionsSelectBar.tsx` 的 SessionsSelectBar 保留原生框与相邻标记，`SessionsPageRow.tsx` 的 SessionsPageRow 仍由行持有焦点。编译 CSS 两处均有 2px 实线焦点轮廓，未改变普通模式与键盘事件。验收 5 新增键盘切换和框线断言 · 已修 4af5124a
- [major] 验收 3 外壳联验尚未满足 · 证据：本提交 `Sidebar.tsx` 的 Group 仍按 ui.currentId 标记原行，`TopBar.tsx` 的 TopBar 未接入 pageOpen。#169 的 96b1b152 中 `AppShell.tsx` 的 AppShell 已传入 pageOpen，Sidebar 开页时只标记「查看全部」，TopBar 移除标题与菜单并保留拖动和展开入口。该提交尚未包含在本次被审版本，expectCurrent 与 expectPageOverCurrent 联验断言仍在 · 不修：按规格「页面打开期间的外壳」由 #169 先实现，#165 不重复改外壳，合入后须在整合版本联验
- [建议] 选中行时间文字对比度线索不成立 · 证据：`SessionsPageRow.tsx` 的 SessionsPageRow 对选中底与悬停底取其一。按编译 CSS 叠加选中底与页面底，再用 `apps/desktop/e2e/helpers/contrast.ts` 的 contrastOf 复算，亮色约 5.44∶1，暗色约 6.93∶1 · 不修：本 PR 选中底已是 bg-alpha-1，两种主题均高于 4.5∶1

共享队列重跑 session-basics-page、session-basics-select，4 个文件 64 项通过。修复及调用方未发现新增退化。未运行 Electron，未核实远端 CI。按细则 8，验收 3 及新增交互断言尚无整合版本全绿证据，须以 #169 合入后的联验结果复核。

## 实施 · 2026-12-16 · 合流回归

- #165 的 05584630 与 #169 联验，验收 3 在 CI 49729290228 通过。第 2、4 个分片的直接删除与部分失败重试均在「选择」已出现后失焦。第 4 个分片的后台删除不抢搜索焦点用例通过。
- `SessionsPage.tsx` 的 SessionsPage 在选择状态提交后再排回焦，优先落在「选择」，为空时落到页面。用真实渲染器与内存桥在无头 Chromium 控制删除答复后、工具栏提交前的帧时序，修前 5 次均落到页面，修后 5 次均落到「选择」。另核对部分失败仅重试一项并回焦，以及后台答复时保留搜索焦点。
- 原有删除步骤及断言保留。构建、格式、lint、类型检查通过。相关 Vitest 11 个文件共 101 项通过，三个 e2e 文件共收集 30 项。完整 Electron e2e 待 CI。未改模型菜单。
- 本机 spec-check 只因评审门禁拦截，现有评审绑在合流前提交且结论未通过，待协调者处置。

## owner 决定 · 2026-12-16 · 删除回焦

- Codex 对话原话「批准 list-and-model-menu 增加一次性回焦标记」。只在本页记住现有回焦决定，选择状态提交时取出并清除，原有动画帧负责落焦。没有新的请求或持久化。

## 实施 · 2026-12-16 · 两种菜单回焦联验

保留会话菜单回调接口，顶栏菜单使用回调的布尔结果。构建、类型检查及 11 文件 122 项单测通过。无头 Chromium 中归档后输入 3 次均保留输入框焦点并发出一次请求。批量删除提前帧 5 次均回到「选择」。部分失败时两次请求分别为 2 项和 1 项，迟到答复未抢走搜索焦点。未启动本机 Electron。

## 评审 · 2026-12-16 · 审过 92ea9303

结论：通过    评审：#165 第 3 轮（最后一轮），增量：只看 0eaea468..92ea9303，第 3、4 步及调用方。规格、用户行为与测试视角（GPT-6），调用链、状态与时序视角（GPT-6），独立汇总（GPT-6）。两视角核至 ae871abd，汇总复核其后合流差异。未开自动合并。
突变：新增 0 个，首跑存活 0 个。增量复审无上轮存活项，历史重放交 CI。

两视角的发现合并如下。按细则 8，普通操作违反验收定为 major。

- [major] 搜索框内的 × 按下时跳动 · 证据：`SessionsPage.tsx` 的 SessionsPage 局部保留居中位移。验收 8 按住、原地松开清空收起、两种模式回焦均通过 · 已修 4af5124a
- [major] 强制颜色下多选空框及键盘焦点消失 · 证据：`SessionCheck.tsx` 的 SessionCheck 保留系统色实线边框，表头及行的键盘轮廓仍在。验收 5 强制颜色下空框、焦点和选中标识及亮暗主题勾色通过 · 已修 4af5124a
- [major] 验收 3 外壳联验缺口 · 证据：05584630 已并入 #169。`AppShell.tsx` 的 AppShell 向 Sidebar 和 TopBar 传 pageOpen，开页时仅「查看全部」是当前页，标题及菜单卸载。验收 3、4 核对两个会话的消息、后台任务、草稿、返回及键鼠开行焦点通过 · 已修 05584630
- [建议] 选中行时间文字对比度线索不成立 · 证据：`SessionsPageRow.tsx` 的 SessionsPageRow 互斥处理选中底和悬停底，验收 2、5 亮暗主题实测通过 · 不修：两种主题均高于 4.5∶1
- [major] 验收 7 直接删除及部分失败重试成功后失焦 · 证据：CI 49729290228 的 153191773517、153191773621 均在「选择」回焦处失败。`SessionsPage.tsx` 的 SessionsPage 只在 deleteFocus 返回 toggle 时置标记，选择状态提交后先清标记再排帧。提前帧探针 5 次均回到「选择」，部分失败按 2 项、1 项请求，迟到答复保留搜索焦点。核对验收 7 修订记录及 owner 原话「批准 list-and-model-menu 增加一次性回焦标记」。两种删除和迟到答复的桌面用例均通过 · 已修 d2b51cfb

CI 49734003001 对应 ae871abd，五个 Linux 分片及 macOS 桌面作业成功。153208948108 覆盖验收 1–8 含部分失败重试，153208948153 覆盖直接删除、迟到答复及页面任务和草稿。macOS 作业未运行本页仅在 Darwin 检查的拖动样式断言，静态核对了 TopBar 的拖动区和展开按钮。

ae871abd..92ea9303 合入 #162 的更新（含 #157）和 #164，未改上述组件、焦点决策及对应用例。`App.tsx` 的 App 在返回或重选当前行时取消在途切换，保留关页落焦和离开确认。合流后相关单测 17 个文件 274 项通过，未见新增退化。归档后发送见 session-basics 同轮记录。前置合入 dev 及最新提交完整 CI 仍待核实。

单点核对：e0f9b337 · `apps/desktop/e2e/redraw-groups.spec.ts` 的 drawn 先将行滚入视口并聚焦，仍由 answeredLine 点击展开、断言详情可见，等展开动画结束再读授权行。分组、小结、行句、回执、授权行及重启前后完整比对均保留。隔离 Linux 连续 5 次通过 · 通过
