# shell-chrome · 记录

## 草稿独立复核 · 2026-12-15

基于 `8cc87577` 的未提交文档。首轮评审包摘要 `5f197fb0bdca`，修订后 `bfaa825d9697`（SHA-256 前 12 位）。以下问题经原评审窄复核，均已在草稿中处置。

- 验收 7 · 已补跨会话提问、子任务转到根会话的审批，以及三种信号叠加和依次移除。按 02「会话、识别与工具集」，子会话工具表没有提问工具，提问用另一根会话验证。

仅核对文档和测试设计。未执行应用测试或突变，未作提交级评审与 owner 验收。

## 评审 · 2026-12-15 · 审过 0b832bd1

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

- [blocker] 顶栏默认标题被意外改成与侧栏一致 · 证据：`docs/features/shell-chrome/spec.md` §对旧规格的替换，`docs/features/session-basics/spec.md` §渲染端。只读复现同一长首句，侧栏为 199 字符，顶栏保留完整 410 字符，已有 `session-basics-topbar-title.test.ts` 验收 12 明确保护此区别 · 保留原有标题取值规则，仅替换菜单触发钮，并将长首句纳入验收 11。 · 已修 eb89f4ce
- [建议] 遗漏归档当前会话时的原型差异 · 证据：原型 `window/index.html` 的 `archive` 会跳到新对话，`docs/features/session-basics/spec.md` §改名、归档、删除要求原会话留在屏幕且任务继续，`docs/features/shell-chrome/spec.md` §开放问题未明确这项差异 · 补记差异，并明确归档当前会话不新增历史站点。 · 已修 eb89f4ce

验收 11 回归 session-basics 的长首句、只载入会话尾部与用户改名。归档当前会话沿用原行为，访问顺序的验证见 window-history 验收 4。

## 评审 · 2026-12-15 · 审过 4facb958

结论：通过。评审者为另一个只读的 Codex 会话，第二轮。

突变：0 个。spec 阶段不跑突变

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → 「对旧规格的替换」「对 stream-progress 的增补」及验收 13。owner 2026-12-16 已批准修订 reply-parts「对旧规格的替换」，放宽到本份负责的区域；修订由协调者在 reply-parts 的修订记录里落实，本份不改 reply-parts。用户气泡只改外层定位。
- 开放问题 2 → 「需先进设计系统（待批）」「对 session-basics 和 02 的增补」及验收 1、7、9、10。壳底、运行位置组合和菜单宽度待设计端逐项批准并导出。运行点复用单程 960ms，不批原型 1.2 秒例外。
- 开放问题 3 → 「对旧规格的替换」及验收 2、4。最近保留 8 条，仅零会话时报空，避让 macOS 系统按钮。
- 开放问题 4 → 「对旧规格的替换」及验收 3、11。保留原地改名、纯文字记录项、归档限制和底部账号菜单。
- 开放问题 5 → 「对 session-basics 和 02 的增补」及验收 7、8。按已确认结果画点，保留横幅。
- 开放问题 6 → 「对 session-basics 和 02 的增补」。全部会话页的标题状态由 list-and-model-menu 定，定前保留顶栏标题。
- 开放问题 7 → 「对旧规格的替换」及验收 11、window-history 验收 4。归档当前会话后留在原会话，任务继续，不新增历史站点。

## 评审 · 2026-12-16 · 审过 18e13255

结论：通过（新上下文，只读，Codex；复核 owner 12-16 决定的落实，连同 b17c6d74 的 log 记录）。
突变：0 个。只改规格文字。

- [建议] 交接仍写「未提交」 · 证据：plan.md「交接」 · 已修：改为已提交并指向本节

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。

## 实施 · 2026-12-16 · 第 3–6 步

按已批导出同步壳底，侧栏宽 288px，顶栏高 44px。固定新对话、搜索与本机配置，调整分组、空提示、折叠和行尾状态。搜索复用全部会话页的按钮与焦点逻辑。当前待答取本次读取，其他根会话复用横幅已有列表，运行取已有推送，未读描述独立保留。运行点单程 960ms。顶栏补本机与文件夹提示。两种会话菜单宽 200px，侧栏和全部会话页共用行菜单。用户气泡、操作栏、排队气泡、步骤和进度只调外层间距。未改导航、共享契约、设计导出或规格。

下表文件相对 `apps/desktop/`。单测通过，所有 Electron 用例待 CI，未在本机启动 Electron。

| 验收 | 证据与剩余工作 |
| --- | --- |
| 1 | `e2e/shell-chrome.spec.ts` 的 fixed edges 测宽度、固定入口、滚动、收放和亮暗底色。 |
| 2 | fixed edges 和 `e2e/composer-frame.spec.ts` 的 macOS title bar 测高度、系统按钮避让和拖动区。 |
| 3 | `e2e/shell-i18n.spec.ts` 的 shell fits、account menu 和 zero sessions 测首页、快捷键、配置入口及新建次数。 |
| 4 | `test/session-basics-sidebar.test.ts` 分组和分页通过。`e2e/session-basics-sidebar.spec.ts`、`e2e/session-basics-archive.spec.ts` 和 zero sessions 测折叠、仅归档和空列表。 |
| 5 | zero sessions 和 `e2e/session-basics-page.spec.ts` 的 a task keeps running 测两种入口、焦点、草稿和任务。 |
| 6 | fixed edges、sidebar rows 和原 `e2e/row-click-focus.spec.ts` 核对行样式、全文与焦点。`test/renderer-row-click-focus.test.ts` 通过。 |
| 7 | `test/shell-chrome.test.ts` 的 waiting wins、only the current read 和 `test/session-store.test.ts` 通过。waiting line、a question follows 及 `e2e/subagent.spec.ts` 测单点、提问及转交审批。 |
| 8 | 同上单测。another question、a question follows 和 `e2e/recovery.spec.ts` 测满页、失效和迟到结果、查询次数及三种横幅返回。 |
| 9 | location uses the first basename 单测通过。late workspace facts 测首读、切换、迟到、多个与专用文件夹。同会话刷新限制见下。 |
| 10 | shared row menus 测尺寸、图标、危险色、分段、进出动效、方向键与 Esc 回焦。 |
| 11 | `test/session-basics-topbar-title.test.ts` 通过。shared row menus 和原 actions、archive 测记录、改名与归档。历史交 window-history 验收 4。 |
| 12 | `test/session-basics-menu.test.ts` 通过。shared row menus、`e2e/session-basics-actions.spec.ts` 和原 delete 核对快捷键、退格和确认前零调用。 |
| 13 | 正文、代码、步骤和状态行相关单测通过。`e2e/reply-layout.spec.ts`、`e2e/chat-polish-thread.spec.ts`、subagent、waiting line、a question follows 和原 reply-code 核对各自边线、操作栏与卡片。 |
| 14 | shell fits 覆盖中英两档窗口与截图，fixed edges、waiting line 测主题、焦点、强制颜色和减弱动效。 |
| 15 | （人工）按计划并入统一走查。旧暗色行悬停、选中与新底色的对比度分别约 1.10 和 1.12，待真窗判断。实际侧栏行按规格用 t-alpha-2、t-alpha-3，未自行改旧令牌。 |

测试改动：apps/desktop/test/tokens-skin.test.ts · 亮暗 shell-bg 派生值 · 同步已批第二层表面色，保留其他令牌原期望。
测试改动：apps/desktop/test/session-basics-sidebar.test.ts · an empty list still offers 查看全部 · 验收 4 要求零会话也有入口。以上两项先在原实现确认三处期望失败，实施后转绿。
测试改动：apps/desktop/e2e/session-basics-archive.spec.ts · archiving the last row · 仅归档时按验收 4 改查无组名、无空提示、有查看全部，保留原焦点和数量断言。
测试改动：apps/desktop/e2e/session-basics-page.spec.ts · a task keeps running · 先核对普通开页，再从搜索开页，保留任务结束、未读和焦点检查，增加草稿检查。

本地 `pnpm exec oxfmt --write`、`python3 .sdd/spec-check.py --run build`、`pnpm lint`、`pnpm exec tsc -b --force` 通过。`python3 .sdd/spec-check.py --local-heavy -- pnpm exec vitest run <相关文件> --maxWorkers=2` 通过 51 个文件、902 条用例。沙箱不能写默认队列锁，重命令在同一共享锁上以只读打开并独占排队，项目入口使用临时主目录。未运行历史突变或 Electron。普通 `python3 .sdd/spec-check.py` 被 reply-parts、shell-chrome、window-history 的评审记录和评审后改动阻断，需由协调者核对实际提交与评审。PR 和 CI 未核实。

独立只读复核（新上下文，未提交差异）后补了跨会话返回、迟到名称闪现、菜单退出动效、危险项交互、步骤及卡片位置检查。复核仍有一项 major，交协调者处理验收 9。已有文件夹时切换审批模式会经 `SessionStore.setApprovalMode` 调用 `refreshFacts`，挂起或失败不更新共享 facts，顶栏可能沿用旧名。任务分工限制跨路修改，未动 `runtime/session-store.ts`。需独立读取状态及同会话挂起、失败和恢复测试。未加请求，未清空其他功能依赖的数据。此轮不替代提交后的正式评审。

## owner 决定 · 2026-12-16 · 侧栏行悬停与选中色

- 原话（对话）：「改用原型两档」。回答的是协调者「侧栏的悬停色和选中色改用原型的 alpha-2、alpha-3 吗？」；起因是新侧栏底色下暗色旧值对比约 1.10、1.12。
- 设计系统已改：`t-shell-row-hover` = `t-alpha-2`，`t-shell-row-selected` = `t-alpha-3`（亮暗同），在线版 1797380016-d67c，导出随本 PR 提交。

## 实施 · 2026-12-16 · 侧栏行两档

按 owner 决定把亮色、跟随系统暗色、显式暗色的行悬停和选中分别指向 `t-alpha-2`、`t-alpha-3`。同步 [令牌表](../../ux/tokens.md) 的壳底与派生规则。导航行、会话行和本机配置入口共用行令牌。菜单打开保持悬停色，当前或按下优先。未改设计系统导出、规格或其他路文件。

验收 1、6、14 · 侧栏到行的中间容器透明。构建产物按 8 位透明度复算，悬停、选中与壳底的对比度亮色约 1.17、1.39，暗色约 1.35、1.74。令牌表未规定行底与壳底的最低比值。侧栏主次文字在两档上均达到 4.5∶1。验收 3、6、14 相关的 `apps/desktop/e2e/shell-chrome.spec.ts` 的 fixed edges 增查行的首个有底色祖先及账号入口悬停、按下、菜单保持色，真窗待 CI。

测试改动：apps/desktop/test/tokens-skin.test.ts · writes every light colour、writes every dark colour 及 shell-chrome 验收 6、14 · 两个行状态按批准的引用逐块核对，保留 alpha 数值重算和两份暗色块逐键一致。新用例在改动前因旧实色失败，改后通过。

独立预审（未提交增量）在隔离副本把亮色悬停换成等值实写、把系统暗色选中换成悬停档，两次均触发测试失败，还原后 17 条全过。账号按下色可能被暗色悬停和展开态覆盖，已提高按下态优先级，补按住时的断言，编译结果及测试差异经原评审复核。提交级评审待协调者安排。

本地格式化、构建、lint、强制类型检查通过。排队运行 tokens-skin、theme-css、shell-chrome、session-basics-sidebar、session-basics-menu、session-basics-page、session-basics-select、renderer-row-click-focus，8 个文件 103 条通过。沙箱不能写默认队列锁，按上轮做法只读打开同一把锁独占排队，项目入口用临时主目录。未启动 Electron，验收 15 留统一走查。普通规格检查仍受评审记录门禁阻断。

验收 10 · 菜单项用独立浮层底，不引用侧栏行令牌。全部会话页行与页签在内容底上，选中行悬停时仍切到悬停档，亮色多选行时间文字对比度约 4.24∶1，交会话页路核对。验收 9 同会话刷新等 #167。

## 评审 · 2026-12-16 · 审过 68639f4d

结论：不通过（第 1 轮，新上下文，只读，Codex）
突变：0 个（本轮未跑）

- [blocker] 暗色菜单删除文字和悬停快捷键对比度不足 · 证据：`apps/desktop/src/styles/theme.css` 的 `.session-menu`、`tokens.css` 的暗色块。复算删除文字普通态为 3.44∶1，悬停为 3.35∶1，普通项悬停快捷键约 3.75∶1，均低于设计系统「颜色」规定的 4.5∶1。设计导出的危险字色已更新为 `#e09da0`，应用仍用旧值。· 同步已批危险字色，快捷键按设计预览在悬停和按下时分别提高字色，补实际叠色对比测试。 · 已修 379471fb
- [major] 菜单交互底色和暗色阴影未对齐设计，测试还固定了错误期望 · 证据：`apps/desktop/src/styles/theme.css` 的 `.session-menu`、`--shadow-md`，`apps/desktop/e2e/shell-chrome.spec.ts` 的 `shared row menus`。普通项按下仍用 `alpha-2`，删除悬停和按下均用 10% 红底，设计系统 `Menu/preview.html` 分别要求 `alpha-3`、18% 和 28%。暗色阴影使用浅色 `alpha-2`，导出 `t-shadow-md` 为黑色 44%。· 分开实现交互状态，按导出修正菜单阴影及测试期望。 · 已修 379471fb
- [major] 新增图标仍使用 Lucide，未采用指定图形 · 证据：`Sidebar.tsx` 的 `Sidebar`、`TopBar.tsx` 的 `RunLocation`、`AccountMenu.tsx` 的 `AccountMenu`、`session-menu.tsx` 的 `TITLE_ICONS`、`ThreadTitleMenu.tsx` 的 `ThreadTitleMenu`。设计系统 `Icons` 指定公开图标库及自绘笔记本，当前测试只检查尺寸和数量。· 本次新增及替换的图标按已批图形落实，保留许可证。 · 已修 379471fb
- [major] 新增快捷键提示和多文件夹数量绕过双语资源 · 证据：`Sidebar.tsx` 的 `Sidebar` 直接拼入 `⌘N`、`Ctrl+N`，`shell-state.ts` 的 `folderLabel` 直接拼接 ` +数字`，与 shell-chrome「一直要成立的规矩」及 00「国际化」不符。· 将显示格式放入中英资源，数量用 ICU 格式化。 · 已修 379471fb
- [建议] 验收 11 的回归用例缺少对应验收号 · 证据：`apps/desktop/test/session-basics-topbar-title.test.ts` 的长首句用例和 `apps/desktop/e2e/session-basics-actions.spec.ts` 的原地改名用例仍只标旧规格。· 补 `shell-chrome 验收 11`，方便独立追踪。 · 已修 379471fb

## 实施 · 2026-12-16 · 评审第 1 轮修复

- 验收 10、14 · 两个暗色块的 `--t-text-danger` 同步到已批 `#e09da0`，在 [令牌表](../../ux/tokens.md) 标为种子规则的例外。普通项悬停、按下分别取 alpha-2、alpha-3，快捷键对应 secondary、primary。删除文字、图标和快捷键同色，红底按 sRGB 叠 18%、28%。仅会话菜单引用导出的中号阴影，暗色为黑色 44%。按应用令牌合成到 8 位通道，暗色删除常态、悬停、按下约 5.03、4.72、4.53∶1，亮色约 7.60、5.72、4.87∶1，判断前不舍入比值。
- 验收 3、9、10、14 · `components/shell/ShellIcon.tsx` 的 `ShellIcon` 采用图标表所列的 Plus、Search、DotsHorizontal、Pin、EditPencil、Archive、Trash，笔记本用同粗细自绘。仅替换本 PR 新增或换形的图标。保留 MIT 头，NOTICE 和打包许可已覆盖同一版本。两种平台提示和多文件夹格式进中英 common 资源，ICU 选择平台、格式化数量。
- 验收 11 · `test/session-basics-topbar-title.test.ts` 的长首句与 `e2e/session-basics-actions.spec.ts` 的原地改名保留旧编号并补本份编号。
- list-and-model-menu 验收 3 · `components/shell/AppShell.tsx` 的 `AppShell` 将现有 pageOpen 传给侧栏与顶栏。开页时仅「查看全部」持有当前标识，隐藏原会话标题、运行位置和菜单，保留拖动区与展开钮。关闭后按实际会话恢复。未改后台会话、草稿或导航。按分工只补 `test/shell-page.test.ts`。本分支原 `e2e/session-basics-page.spec.ts` 在两次留在原会话及多选时仍期待 CUR，合并时须保留 #165 的 expectPageOverCurrent 与 expectCurrent 联验。
- 测试改动：apps/desktop/e2e/shell-chrome.spec.ts · shared row menus · 原 10% 红底期望与已批预览冲突，改查 18% 悬停。另测按住时 28%、普通项两档、快捷键、阴影和亮暗渲染叠色对比度，保留 ≥ 4.5∶1。补当前行悬停、按住时仍选中。
- 测试改动：apps/desktop/test/tokens-skin.test.ts · writes every dark colour · 暗色危险字色改按设计系统批准值逐块断言，保留两块一致性及所有对比承诺。新增菜单对比测试在修复前实测 3.44∶1 失败。联验单测首次渲染缺少运行状态的服务端快照，隔离该外部订阅后在修复前复现原行误标当前，修复后通过。
- 本地 `pnpm exec oxfmt --write`、`pnpm lint`、`pnpm exec tsc -b --force`、`python3 .sdd/spec-check.py --run build` 通过。沿用共享锁排队运行 `python3 .sdd/spec-check.py --local-heavy -- pnpm exec vitest run <相关文件> --maxWorkers=2`，tokens-skin、theme-css、shell-chrome、shell-page、session-basics 系列与 renderer-row-click-focus 共 38 文件、447 条通过。未启动 Electron，浏览器实际叠色和联验待 CI。未提交、未推送。
- 其他色值仅核对。应用两主题的 role-code-bg 默认指向 surface-3，导出为 surface-1，ReplyCode 已局部覆盖。暗色 border-default 应用为 #898b8b，导出为 #5c5f5f。应用两主题尚无导出的 surface-modal、border-control、border-control-hover、alpha-4。本轮未同步这六项。
- 独立增量复核（新上下文，只读，未提交补丁 f771177dd0cb）核对了五项修复、编译样式、图标路径和联验调用方，未发现确定的新缺陷。逐图比对七个路径、填充规则及 MIT 声明均匹配导出。未跑突变或 Electron，正式复审须绑定协调者提交。
- 普通 `python3 .sdd/spec-check.py` 仍有 210 条 review 阻断，其中本份 26 条，涉及第 1 轮不通过、五项处置待补提交号及评审后的工作区改动。另有 reply-parts 100 条、window-history 84 条。未代填提交号，未改其他路记录。

## 实施 · 2026-12-16 · 补令牌与旧 E2E

- shell-chrome 验收 14 · 按[设计导出](../../ux/design-system/tokens.css)在亮色、系统暗色、显式暗色各补 `--t-border-control`、`--t-border-control-hover`、`--t-surface-modal`、`--t-alpha-4`。同步[令牌表](../../ux/tokens.md)与 Tailwind 内联主题。两份样式文件逐行核对只有新增。暗色 border-default、亮暗 role-code-bg 未改，未改 #167 提问卡。
- `apps/desktop/test/tokens-skin.test.ts` 逐块核对派生值、双暗色一致性与 3∶1 承诺。按设计系统「颜色」核对内容、卡片、弹窗与浮层，相邻实色最低约 3.25∶1。列表、提问卡和设置开关的交互叠色最低约 3.20∶1。#167 空勾选框与卡片、输入框与自身底色的常态比值，亮色约 3.63、3.50，暗色约 4.18、5.17。亮色常态边框与 surface-3 仅约 2.75∶1，当前控件未使用这一组合，已在令牌表标明限制。
- `apps/desktop/test/theme-css.test.ts` 实编译四个工具类，检查生成的属性仍引用主题变量。补样式前五条测试因缺少令牌和映射失败，补齐后通过。
- 测试改动：apps/desktop/e2e/session-basics-page.spec.ts · session-basics 验收 20 的两次「留在这里」和验收 24 的多选 · 按 list-and-model-menu 验收 3 与 #165 的 expectPageOverCurrent 对齐，开页时仅「查看全部」标当前，按首条用户消息确认后台仍是原会话。保留任务、选中、焦点与草稿断言。该文件与 #165 的 `0eaea468` 三方模拟合并无冲突。
- `pnpm exec oxfmt --write`、`pnpm lint`、`pnpm exec tsc -b --force` 与 `git diff --check` 通过。沿用共享锁排队运行 `python3 .sdd/spec-check.py --local-heavy -- pnpm exec vitest run <相关文件> --maxWorkers=2`，tokens-skin、theme-css、shell-chrome、shell-page、session-basics 系列与 renderer-row-click-focus 共 38 文件、450 条通过。Playwright 仅收集会话页的 15 条用例，未启动 Electron，实际运行待 CI。
- 独立增量核对（新上下文，只读，未提交补丁 494498d8ed5b）复算相邻底色和交互叠色，核对 #165 联验与 #167 用色，未发现本次增量阻断问题。未提交、未推送。
- 普通 `python3 .sdd/spec-check.py` 退出 1，共 223 条 review 阻断。本份 27 条涉及第 1 轮不通过及评审后的提交和未提交改动，另有 reply-parts 106 条、window-history 90 条。协调者提交后按实际版本复审。

## 评审 · 2026-12-16 · 审过 96b1b152

结论：通过    评审：Codex 独立子 agent，新上下文只读，standard 第 2 轮，增量：只看 68639f4d..96b1b152。核对上轮五项发现与处置、排除 log.md 和 plan.md 的修复差异及调用方，按核心细则第 8 条和本规格「防谁和怎么定级」判定。未开自动合并，本轮仅授权只读复审。

突变：0 个。上轮没有待复跑的存活突变，本轮未出新突变。

发现：

- [blocker] 暗色菜单删除文字和悬停快捷键对比度不足 · 证据：按 `apps/desktop/src/styles/tokens.css` 两主题实值与 `theme.css` 的 `.session-menu` 复算，暗色删除常态、悬停、按下分别为 5.03、4.72、4.53∶1，普通项快捷键对应 5.04、5.44、6.05∶1。亮色两组最低 4.87∶1。`apps/desktop/test/tokens-skin.test.ts` 的菜单叠色用例通过 · 已修 379471fb
- [major] 菜单交互底色和暗色阴影未对齐设计 · 证据：`theme.css` 的 `.session-menu` 普通项悬停、按下分别用 alpha-2、alpha-3，删除项按 18%、28% 叠色。`components/ui/dropdown-menu.tsx` 的 `DropdownMenuContent` 仅会话菜单切换到专用阴影，两暗色块均为黑色 44%。`e2e/shell-chrome.spec.ts` 的 `checkMenuInk` 已替换旧 10% 期望，保留对比度下限 · 已修 379471fb
- [major] 新增图标未采用指定图形 · 证据：`components/shell/ShellIcon.tsx` 的七条图形路径及填充规则逐一匹配设计导出 `Icons/preview.html`，自绘笔记本轮廓尺寸一致，保留 MIT 声明。核对 `Sidebar`、`RunLocation`、`AccountMenu`、`TITLE_ICONS` 和 `ThreadTitleMenu` 的实际引用，行菜单仍无前置图标 · 已修 379471fb
- [major] 快捷键和多文件夹数量绕过双语资源 · 证据：`Sidebar` 与 `shell-state.ts` 的 `folderLabel` 分别读取中英 `common.json` 的 `sidebar.newChatShortcut` 和 `session.moreFolders`。`test/shell-chrome.test.ts` 在两语言下覆盖三种平台、空值、单个、多个、千位分组及专用文件夹，复跑通过 · 已修 379471fb
- [建议] 验收 11 缺回归用例编号 · 证据：`test/session-basics-topbar-title.test.ts` 的长首句与 `e2e/session-basics-actions.spec.ts` 的原地改名用例均补上本份编号，保留原编号和断言 · 已修 379471fb

调用方与后续增量：`App.tsx` 的浮层与 `AppShell` 传给 `Sidebar`、`TopBar` 的 `pageOpen` 同源。`test/shell-page.test.ts` 验证开页仅「查看全部」标当前、顶栏保留展开钮、关页按实际会话恢复。`4427cf10` 在 `e2e/session-basics-page.spec.ts` 的两次「留在这里」及多选用例改用 `expectPageOverCurrent`，同时查后台首条消息，未移除任务、选择及关页回归。四枚新增令牌在亮色和两份暗色块中匹配导出，边框对比与 Tailwind 实编译测试通过。未发现本轮修复引入的新退化或未处置的阻断问题。

验证：`python3 .sdd/spec-check.py --local-heavy -- pnpm test --maxWorkers=2 shell-chrome shell-page tokens-skin theme-css` 退出 0，4 文件 39 条通过。`git diff --check` 通过，工作树干净。未运行 Electron、完整门禁及人工走查，未操作远端。按协调者提供的草稿 CI 状态，`spec-check` 和 `draft-ok` 仍红，待追加记录后重核。验收 9 同会话刷新仍按 plan 等 #167，验收 15 留统一走查。本结论仅覆盖本轮增量。

## 实施 · 2026-12-16 · ready CI 回归

复现记录为 #169 的 `f41221b3`，CI 49726162041。Linux 第 3 分片的两条语言切换布局用例被账号菜单阻挡。第 4 分片的账号行按下色检查失败，任务运行时打开全部会话的当前标识实为两个。第 5 分片最窄窗打开文件夹开关后，输入框的纵坐标从 566 变成 538。第 1、2 分片及两项 macOS 作业通过。汇总的 `spec-check` 在收集失败的 E2E 报告时中止，尚未验证该轮规格检查结果。

- 验收 14 与 presentation-r1 验收 10、13 · 侧栏从 264px 增至 288px 后，旧的工具间距让审批档在最窄窗另起一行。参照原型 15.1、15.3 及设计系统 Composer 的工具，`apps/desktop/src/renderer/src/components/thread/Composer.tsx` 的 `Composer` 在小于 576px 的内容列收紧工具之间及工具行的水平间距，共腾出 24px。侧栏仍为 288px，对话列两侧各留 24px。短文件夹的输入框位置和行高照旧逐像素核对，补测展开侧栏宽度与审批档文字完整。长文件夹名继续可折行。
- list-and-model-menu 验收 3 · 全部会话打开时，页内原会话那一行也标当前。沿用 #165 的删法，在 `SessionsPage` 到 `SessionsPageRow` 去掉行的 `current` 参数与对应 `aria-current`。保留 E2E 的唯一标识、后台会话和焦点断言。用三方合并核对两分支的 E2E 文件无冲突，公共规格的回链冲突留协调者合并时处理。
- 测试改动：`apps/desktop/e2e/shell-chrome.spec.ts` · fixed edges · Base UI 在鼠标按下时打开模态账号菜单。独立触发 `:active` 样式并核对 `alpha-3`，再以真实鼠标按下检查菜单打开和 `alpha-2`，保留悬停、移开后保持底色、关闭后回焦。
- 测试改动：`apps/desktop/e2e/reply-layout.spec.ts` · 两条 same-message summary and prose · 语言单选后菜单保持打开。先用两次 Esc 关闭子菜单与主菜单，再执行原来的悬停、字号、间距和布局断言。

验证：格式、lint、类型检查、排队构建与 `git diff --check` 通过。排队执行 `pnpm test --maxWorkers=2 shell-chrome shell-page theme-css tokens-skin session-basics-page renderer-composer`，11 个文件 112 条通过。Playwright 仅收集五条失败用例。Lima 启动时后台进程继承了共享队列锁，已停止虚机并恢复原状态。未启动 Electron，真窗结果待新 CI。普通 `python3 .sdd/spec-check.py` 退出 1，214 条均为评审门禁，其中本份 6 条是本轮待复审的代码和测试变更，reply-parts 112 条、window-history 96 条是分支已有记录。另有历史评审记录超过三轮的警告，交协调者按流程处理。保留未提交的工作区差异。

## owner 决定 · 2026-12-16 · 验收 9 的读取确认标记

原话（Codex 对话）「批准 shell-chrome 增加该显示标记」。回答的是「是否批准 shell-chrome 在渲染端加一个‘本次读取已确认’的标记，仅供顶栏显示使用，不增加请求、不写盘？」

## 实施 · 2026-12-16 · 验收 9 同会话读取

按「顶栏与运行位置」恢复原型 9.6 的本机提示。`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.refreshFacts` 在重查开始时取消显示确认，最新读取成功时一并更新事实和确认。失败或更早的结果迟到时保留最后有效事实。`apps/desktop/src/renderer/src/components/thread/ThreadExtras.tsx` 的 `PendingApprovalBanner` 仅把确认的工作区交给顶栏。沿用同一批请求，标记只在内存中使用。

`apps/desktop/test/shell-workspace.test.ts` 的验收 9 用真实会话 store 和顶栏提示复现。旧实现于重查挂起、失败及较早的成功结果迟到时都显示「在本机运行，文件夹 previous」，三条断言失败。修复后核对首读、三个省略文件夹的时点、最后有效事实、恢复后的新文件夹名与请求次数。

验证：`python3 .sdd/spec-check.py --local-heavy -- pnpm test --maxWorkers=2 shell-workspace shell-chrome shell-page session-store renderer-folder-controls renderer-folder-feedback renderer-06-mode session-basics-topbar-title`，8 个文件 150 条通过。格式、lint、类型检查及 `git diff --check` 通过。普通规格检查仍被评审门禁拦住，本份 10 条为前次 ready CI 修复的 6 个文件与本次待复审的 4 个文件，window-history 另有 86 条。#169 的 `7d66e64a` 对应 CI 49728772912，五个 Linux E2E 分片与两项 macOS 作业均通过，该次远端 `spec-check` 的 6 条阻断均为前次评审后的变更。此次未提交增量待独立评审与新 CI，未在本机启动 Electron 或运行历史重放。

## 评审 · 2026-12-16 · 审过 f77ecaf7

结论：通过    评审：Codex 独立子 agent，新上下文，standard 第 3 轮（最后一轮），增量：只看 96b1b152..f77ecaf7。核对上一轮处置、评审包中的修复差异、调用方和原失败用例。未开自动合并，本轮仅授权复审。

突变：0 个。上轮无存活项待复跑，未出新突变。

发现：

- [blocker] 暗色删除文字与悬停快捷键对比度不足 · 证据：上轮实测下限 4.53∶1，本轮未改菜单配色，`tokens-skin.test.ts` 与 `shell-chrome.spec.ts` 的双主题对比度用例通过 · 已修 379471fb
- [major] 菜单交互底色和暗色阴影未对齐设计 · 证据：本轮未改会话菜单，`shell-chrome.spec.ts` 的悬停、按下和阴影用例通过 · 已修 379471fb
- [major] 新增图标未采用指定图形 · 证据：上轮核过的 `ShellIcon` 图形和引用未改 · 已修 379471fb
- [major] 快捷键和多文件夹数量绕过双语资源 · 证据：`shell-chrome.test.ts` 的平台快捷键和文件夹标签双语用例通过，`TopBar.tsx` 的 `RunLocation` 仍经 `folderLabel` 和翻译资源取文案 · 已修 379471fb
- [建议] 验收 11 缺回归用例编号 · 证据：上轮核对的两处编号保留，`session-basics-topbar-title.test.ts` 通过 · 已修 379471fb
- [major] 同会话重查时顶栏显示未确认的旧文件夹名 · 证据：`runtime/session-store.ts` 的 `SessionStore.refreshFacts` 在重查时只撤销显示确认，仅最新成功结果同时更新事实和标记。`ThreadExtras.tsx` 的 `PendingApprovalBanner` 只过滤上报给顶栏的工作区，等待列表、文件夹控件、审批档及模型选择仍读原数据。符合 owner 点名批准和规格「修订记录」。`shell-workspace.test.ts` 验证挂起、失败、较早的成功迟到均省去旧名，保留原事实，恢复后显示新名，四次调用仅四次原请求。未新增持久化 · 已修 2926c3d9，f77ecaf7 仅补复现用例名

桌面回归：对照 CI 49726162041 与 `7d66e64a` 的 CI 49728772912，第 3、4、5 分片原失败的五条均实跑通过。两种窗口切换语言后关闭菜单再量布局，账号行分别核对按下样式和真实按下打开菜单。`SessionsPage` 不再给 `SessionsPageRow` 传当前标记，运行任务时开页仅「查看全部」标当前。`Composer` 在窄列收紧工具间距，最窄窗保留 288px 侧栏，工具行与审批档无截断。未见本轮引入的新退化。

验证范围：

- `7d66e64a` 的 Linux 桌面测试 397 条通过、6 条 macOS 专例跳过，含验收 9 跨会话的用例通过。macOS 单测作业通过，桌面作业 16 条通过，未选中验收 2 的 `composer-frame.spec.ts` 标题栏专例。该项按平台待核，验收 15 留统一走查。该次 `spec-check` 有 6 条上轮后改动的 review 阻断，`ci-ok` 未通过。
- `8fa3bebd` 和 `f77ecaf7` 分别独立排队运行 `python3 .sdd/spec-check.py --local-heavy -- pnpm test --maxWorkers=2 shell-workspace shell-chrome shell-page session-store renderer-folder-controls renderer-folder-features renderer-folder-feedback renderer-06-mode session-basics-topbar-title theme-css tokens-skin session-basics-page renderer-composer`，两次均为 17 文件 257 条通过。`renderer-folder-features` 无匹配文件，实际覆盖控件和反馈两组。增量 `git diff --check` 通过。
- 本结论限增量评审。`7d66e64a` 未含确认标记，`8fa3bebd` 的 CI 49731088946 仍在进行，`f77ecaf7` 尚未推送。含标记的桌面回归与最终提交的 `ci-ok` 仍待核，未在本地启动 Electron 或做历史重放。

## 标题栏联验 · 2026-12-16 · #169

- 13dc2090 的运行 49732621172 已通过全部 12 项检查，包括 ci-ok，目标是 #158 的规格分支。第 3 轮修复已随本次运行验证。合入 dev 前另核对应版本的检查。
- owner 本次授权「允许本机只跑标题栏与相关拖动专例」。在整合分支 15e887f0 上以隔离资料和内存凭据串行运行三条 macOS 专例，3 项通过。该版本与 13dc2090 的顶栏、侧栏及标题栏测试一致。没有进行统一现场验收。
- 验收 2 的 `composer-frame.spec.ts` 在展开和收起两种状态下核对 macOS 系统按钮避让，展开时检查两处顶栏高度、拖动区域与收起按钮排除。最小窗口下弹框和遮罩可点击，打开菜单时不引发拖窗。与 #165 联验的 `list-and-model-menu.spec.ts` 验收 3、4 另核收起侧栏时顶栏可拖、展开按钮不可拖，返回会话和回焦通过。

## 整合复核 · 2026-12-20 · shell-chrome

- #169 正式检查通过后，dev 检查 49743076191 中归档后发送与设置连接器页滚动两例失败。归档修复见 #165。设置页出现一次预期为空的滚动容器列表含 settings-scroll，尚未确认原因。#167 和 #174 的完整检查均通过这两项。原滚动断言不变，走查时再核对切页后的滚动区域。
- 实施 PR #169 增加 1919 行、删除 229 行，15 项验收。按本批 #156 的 5425 行、15 项参照，均未超过 1.5 倍。
