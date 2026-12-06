# 界面 → 组件映射

把 UX 规格里的每个界面落到具体组件上。规格来源见 [README](README.md)；阶段划分按 [master-reference §8.5](../architecture/master-reference.md)；阶段 0 的最小集见 [00-foundation/spec.md「UI 最小集」](../architecture/00-foundation/spec.md)。

## 约定

- **底座**：shadcn/ui 的 Base UI flavour + Tailwind 4，组件源码进仓库。「shadcn/ui 映射」列写的是**组件角色**，不是导出符号名——子菜单 / 单选项 / 勾选项这些在 Base UI flavour 里怎么导出，落地时按当时的 registry 复核，本表不当契约。角色层面已知的两处差异：`Sheet` 是 `Dialog` 的侧边变体；没有 cmdk 那个 `Command`，命令面板与 `/` 菜单用 `Dialog` / `Popover` + `Combobox` 组。
- **消息流用 assistant-ui 原语**：`ThreadPrimitive` / `ComposerPrimitive` / `MessagePrimitive` / `ActionBarPrimitive` / `BranchPickerPrimitive` / `AttachmentPrimitive`，正文交给 Streamdown。
- **「自建」** = 没有合适的现成组件，用 Base UI 的底层原语或纯元素自己写；样式仍然只走 `tokens.md` 的令牌，不引第三方 class 串、令牌值、字体名或图标包。图标用 lucide。
- **组件标识只是本表的指代**，不是 class 名——实现时的 class 串由 Tailwind 工具类生成，不要把这些名字拼成选择器。
- **数值只写令牌键名**：控件高、圆角、间距、层级、时长一律引 `tokens.md` 的键，本表和组件里都不写字面量。唯一的例外是侧栏宽 264px——它是 master-reference §8.5 与 spec「UI 最小集」已经公开写出的 IA 数值。
- **阶段列**：`0 / 2 / 3 / 5 / 6` 按 §8.5 的 UX 阶段映射；跟随后端能力才出现的页面写「随能力」。**加粗的 `0` 是阶段 0 要做的行**，实现 plan step 10 时只看这些，其余行是排期依据，现在不写代码。
- 表里的中文名是指代，不是最终文案；所有用户可见文字走 `t()`，界面文本引号用「」。
- 「规格」列只给指针，不摘抄；fixtures 只用来看结构。

## §0 全局约定与基础控件

对应 `interactions.md §0`。这一组就是阶段 0 的「基础组件」清单，后面所有表都建立在它上面。

| Tenon 名称 | 组件标识 | shadcn/ui 映射 | 阶段 | 行为要点 | 规格 |
|---|---|---|---|---|---|
| 主题提供器 | `ThemeProvider` | 自建 | **0** | 亮 / 暗两套令牌挂在 `<html data-theme>`，默认跟随系统；壳层背景是独立一层，切主题两层一起走；`<html lang>` 跟界面语言 | interactions.md §0 |
| 按钮 | `Button` | Button | **0** | 高度只引 `--t-h-control`，控件内再嵌的引 `--t-h-control-nested`；变体 primary / secondary / ghost / danger；`:focus-visible` 焦点环走 `--t-border-focus` | interactions.md §0；tokens.md「h-control」 |
| 图标按钮 | `IconButton` | Button（icon 尺寸）+ Tooltip | **0** | 正方形、必带无障碍名；纯图标控件必须配 Tooltip | interactions.md §0、§1.1 |
| 标记块 | `Chip` | Badge（静态）/ Button（可点）/ ToggleGroup（多选一） | **0** | 静态标记用 Badge，能点的一律是真按钮，不用带 onClick 的 `<span>`；高度走 `--t-h-control-compact`。承载来源跳转的锚点形态见 §3 的 `ObjectChip` | interactions.md §0 |
| 开关 | `Switch` | Switch | **0** | 受控；标签可点；状态变化向同容器的 `role="status"` 播报 | interactions.md §0 |
| 浮层 | `Popover` | Popover | **0** | 默认向上开，贴边时翻转；`Esc` 关并把焦点还给触发钮 | interactions.md §0、§2.3 |
| 菜单 | `Menu` | DropdownMenu | **0** | 上下键循环、首字母跳转、`Esc` 逐级关；子菜单走底座自带的子菜单原语，不自己做悬停延时 | interactions.md §0 |
| 模态 | `Modal` | Dialog（内容）/ AlertDialog（确认） | **0** | 焦点陷阱 + 归还；`Esc` 关；破坏性确认统一「取消 + 危险色主操作」两钮 | interactions.md §0、§6 |
| 气泡提示 | `Tooltip` | Tooltip | **0** | 悬停延时进入、即时退出；键盘聚焦同样触发；内容不可交互 | interactions.md §0 |
| 层级 | `zLayer` | 自建（令牌） | **0** | 五档按 tokens.md 的 z 层：`--t-z-sticky` < `--t-z-popover` < `--t-z-modal` < `--t-z-tooltip` < `--t-z-toast`；Tooltip 要能压在 Modal 上，所以排在它之上。组件只引键名，不写字面量 | interactions.md §0；tokens.md「z」 |
| 动效降级 | `MotionGuard` | 自建 | **0** | 所有动画包在 `prefers-reduced-motion` 与显式开关下有无动画降级，缓动与时长只取令牌 | interactions.md §0、§5 |
| 快捷键层 | `Hotkeys` | 自建 | **0** | 全局键在一处注册并暴露给 `aria-keyshortcuts`；输入焦点内不抢单键；键位是 Tenon 自己的表 | interactions.md §0 |

## §1 壳层

对应 `interactions.md §1`。阶段 0 只做「侧栏（264px、可折叠）+ 顶栏 + 内容列 + 空的右面板」。

| Tenon 名称 | 组件标识 | shadcn/ui 映射 | 阶段 | 行为要点 | 规格 |
|---|---|---|---|---|---|
| 侧栏 | `Sidebar` | Sidebar（只取结构与折叠状态）+ ScrollArea + Separator | **0** | 阶段 0 固定 264px（§8.5 的 IA 数值）；折叠 = 整条撤出、内容列居中补位；状态持久化 | interactions.md §1.1 |
| 品牌行 | `BrandRow` | 自建 | **0** | 只有标识与产品名；对话 / 任务的模式切换不在这里，在首页输入框内（见 §2）。（2026-10-15 补：两档切换将由输入框里的「在文件夹里工作」开关取代，见本表 `ModeSwitch` 一行的同日补记）（2026-10-22 补：已由 presentation-r1 R7 做了：两档切换已换成输入框里的「在文件夹里工作」开关。）（2026-12-06 补：这一行不再写产品名「Tenon」，只留收起侧栏的按钮，仍是窗口的拖动区，macOS 上左端照旧让出红绿灯的位置；窗口标题与应用菜单仍叫 Tenon。owner 2026-12-06 看真窗口时点名「这个tenon 去掉」） | interactions.md §1.1；parity-audit 2026-09-16 |
| 导航项 | `NavItem` | Button（ghost）+ Tooltip（折叠态） | **0** | 行高走 `--t-h-control-compact`（tokens.md 把侧栏行、Menu item、Chip 定在同一档）；当前项 `aria-current`；上下键 roving tabindex；hover 才浮出行尾 `⋮` | interactions.md §1.1；tokens.md「h-control」 |
| 新建行 | `NewChatRow` | Button + Button（icon，hover 出）+ Tooltip | **0** | 侧栏顶部的新建会话主行（带快捷键角标）；行尾 hover 才出的「快速任务」钮直接开一条任务模式会话，跟随模式切换（3）出现 | interactions.md §1.1；parity-audit §2 |
| 侧栏底部动作组 | `SidebarFooterActions` | Button（icon）+ Tooltip | **0** | 折叠 / 搜索 / 设置三个图标钮；每个都有 Tooltip 与快捷键提示 | interactions.md §1.1 |
| 账号行与菜单 | `AccountMenu` | DropdownMenu（含子菜单） | **0** | 整行是单一菜单触发器，不另挂齿轮。阶段 0 只有「语言」（跟随系统 / 中文 / English，当前项打勾），切换即时生效并写盘；「设置」与 `SettingsModal` 同批出现，别先放一个点不开的入口；「用量」「配置档案」随各自后端能力再排 | interactions.md §1.1；spec.md「国际化」；parity-audit §2 |
| 侧栏宽度拖拽条 | `SidebarResizer` | 自建（`separator` + 指针拖拽） | 6 | 侧栏首个子元素，有无障碍名与键盘调宽；宽度记住。阶段 0 不做，固定 264px | interactions.md §1.1；parity-audit §2 |
| 折叠态悬停浮层 | `SidebarFlyout` | Popover（悬停触发） | 6 | 左上角悬停区浮出临时侧栏，移开即收，点击则恢复占位展开 | interactions.md §1.1 |
| 分组标题行 | `NavGroupHeader` | Collapsible + Button + Tooltip | 随能力 | hover 追加「去列表页 ↗」与筛选两个图标钮，标题本身可折叠分组（2026-12-06 补：session-basics 的组名只管折叠，没有悬停出的两个钮：去列表页是组下的「查看全部」一行，筛选不做，见本表「会话分组」一行。） | interactions.md §1.1；parity-audit §2 |
| 置顶分组 | `PinnedGroup` | Collapsible + 自建拖拽落点 | 随能力 | 分组常驻（没有置顶项也渲染），空态是可见的拖拽落点与一句说明（2026-12-06 补：session-basics 的「置顶」组没有置顶项时整组不出、没有拖拽，置顶走菜单或 P 键，见本表「会话分组」一行。） | interactions.md §1.1；parity-audit §2 |
| 会话分组 | `Sidebar` 的会话区（`Group`；分法在 `lib/session-list.ts` → `sidebarGroups`、`sidebarBody`） | 自建（组名是带 `aria-expanded` 的按钮）+ Button | **随 session-basics 段二** | 「新对话」下两组：「置顶」是置顶且没归档的，按置顶时刻倒序，没有就整组不出；「最近」是没置顶没归档的最新 8 个，按最近活动倒序。点组名折叠（▾ / ▸），重启回到展开。有任何会话就在组下出「查看全部」，打开 §4 的全部会话页；只剩已归档的，两组都不出，只留区头「对话与任务」和「查看全部」；一个都没有，区头下写「还没有对话」。第一页读着写「正在加载…」，读失败写「会话列表没读出来」和「重试」；其余页在后台读，读到之前两组只按已读到的行算。正在看的会话不在两组里时不另加行；侧栏没有筛选框。删除的确认框已被关掉、又有没删掉的，侧栏底部一行「有 N 个没删掉」加「关闭」，不抢焦点（播报区常驻） | [session-basics §侧栏](../features/session-basics/spec.md)、§改名、归档、删除 |
| 项目两级树 | `ProjectTree` | Collapsible + Button（icon）+ `SessionStatusDot` | 随能力 | 项目行内嵌「展开该项目会话」钮（自己的无障碍名），钮上叠未读标；展开后在项目下缩进渲染该项目的会话行 | interactions.md §1.1；parity-audit §2 |
| 会话行状态点 | `SessionStatusDot` | 自建（`role="status"`） | 4 | 四态：有新内容 / 普通 / 已读 / 等你定夺；点本身可点（即标为已读）；只靠颜色不够，形状也要区分。按 03 Q12 A 不在阶段 3 做，挪到阶段 4（2026-10-08 改，见 03 §界面）（2026-12-06 补：session-basics 只做了「有新内容」一态：会话行右侧的强调色圆点，点不了，标已读靠打开它或菜单，见本表「会话行」一行；其余三态仍随能力。） | interactions.md §1.1；parity-audit 2026-09-16；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 会话行 | `SessionRow` | 自建（`role="link"` 的整行）+ Button（icon）+ DropdownMenu | **随 session-basics 段二** | 整行能取焦点、是点击目标：点它或按 Enter / 空格换到那个会话，有任务在跑先过离开确认；点另一行后侧栏重画，新的当前行取得焦点。标题单行省略、悬停出全名；当前行高亮、`aria-current="page"`；未读在右侧一个强调色圆点，悬停或键盘焦点在行上（或菜单开着）时圆点让位给「…」。行的无障碍名只是标题，未读是它的描述，`aria-keyshortcuts` 列这一行菜单的单键。未读的时机（`lib/unread.ts` → `unreadAction`）：根会话的 Run 结束（含停下等批准；用户自己点「停止任务」的不算）时，窗口没焦点、显示的不是它、或全部会话页开着，就标未读；在有焦点的窗口里打开它，或窗口回到前台时消息区正显示它，就标已读。（2026-12-06 补：row-click-focus —— 上面「新的当前行取得焦点」只对键盘打开的成立：焦点在行上按 Enter / 空格打开另一行，侧栏重画后新的当前行取得焦点；用指针（鼠标、触控板、触屏）点开的，焦点落在输入框，可以直接打字，单键要先把焦点移回那一行（或用「…」菜单）才生效。点击事件的 `detail` 为 0（键盘、辅助技术触发）按键盘算。） | session-basics §侧栏、§未读、上翻、错误边界；row-click-focus |
| 会话行行尾标记 | `NavItemTrailing` | Badge + 自建 | 随能力 | 行尾的计数与频率位：定时任务行显「N 条新」或频率文字，会话行显相对时间；与 `⋮` 互斥，hover 时让位 | interactions.md §1.1；parity-audit §3 |
| 会话行菜单 | `SessionRowMenu` | DropdownMenu（含子菜单） | 随能力 | 置顶 / 重命名 / 加入项目 › / 移动到分组 ›（含「新建分组…」）/ 归档 / 删除；单键快捷键只在行悬停时生效（2026-12-06 补：session-basics 做的会话菜单项集与单键规则不同：没有加入项目、移动到分组，单键看焦点不看悬停，见本表「会话菜单与单键」一行。） | interactions.md §1.1；parity-audit §2 |
| 会话菜单与单键 | `useSessionMenu`（`components/shell/session-menu.tsx`；项与键在 `lib/session-menu.ts` → `menuItems`、`shortcutAction`） | DropdownMenu | **随 session-basics 段二** | 三处用同一套：侧栏行与全部会话页行的「…」、顶栏标题旁的 ▾。没归档的行「标为未读 U ｜ 置顶 P · 改名 R ｜ 归档 A · 删除 D」，已归档的行「标为未读 U ｜ 改名 R ｜ 取消归档 A · 删除 D」；未读时、已置顶时换成「标为已读」「取消置顶」；顶栏 ▾ 没有第一段；全部会话页的行在第一段后多一段「选择」（没有键）；「删除」用危险色，键写在项右侧并带 `aria-keyshortcuts`。单键在焦点在行上、或这一行（或顶栏）的菜单开着时生效，大小写、带不带 Shift 一样；带 Cmd / Ctrl / Alt、在输入框里、在多选里、按住的自动重复都不算，菜单里没有的项按了什么都不做；D 只开删除确认框。开东西的项（改名、删除、选择）等菜单收完再开，不把焦点还给触发钮。改名框、删除确认、离开确认任一开着时菜单不开，开着的随之关掉。焦点去处：焦点在行上（或这一行的菜单开着）时归档，落到下面一行，没有就上面一行，再没有就第一个组名，再没有就「新对话」；置顶、取消置顶后跟着这一行换组 | session-basics §行菜单与快捷键 |
| 定时任务行菜单 | `ScheduleRowMenu` | DropdownMenu（含子菜单） | 随能力 | 另一套项集：立即运行 / 暂停（已暂停显「恢复」）/ 全部标已读 / 编辑 / 删除；与会话行菜单不共用 | interactions.md §1.1；parity-audit §3 |
| 项目行菜单 | `ProjectRowMenu` | DropdownMenu | 随能力 | 取消置顶 / 编辑详情 / 分隔线 / 归档 / 删除；**不给快捷键角标**（会由项目菜单与全局快捷键表撞车），角标只有会话行菜单有 | parity-audit §2 |
| 列表筛选菜单 | `ListFilterMenu` | DropdownMenu（含单选项与子菜单） | 随能力 | 五段（类型 / 状态 / 最近活动 / 分组 / 排序），每行右侧显当前值；补「显示空分组」与「恢复默认」；最近活动 1 / 3 / 7 / 30 天 | interactions.md §1.1；parity-audit 2026-09-16 |
| 批量选择与操作条 | `ListSelectionBar` | Checkbox + 自建浮条 + Button | 随能力 | 行 hover 出多选框，选中后底部浮出操作条（计数 + 归档 / 删除 / 取消）；归档动作与单行菜单的项集必须一致，不能一边有一边没有（2026-12-06 补：session-basics 的多选只在全部会话页里，选择条换掉页签行，不是底部浮条，见 §4「全部会话页」。） | parity-audit §2 |
| 改名框 | `RenameDialog` | Dialog + Input + Button | **随 session-basics 段二** | 行菜单「改名」或 R 打开：居中小框「改名」，输入框预填显示出来的标题（含默认标题）并全选；「保存」或回车存，「取消」或 Esc 放弃；关掉后焦点回到打开它的那一面（侧栏或全部会话页）的这一行。规整（控制字符换空格、连续空白并成一个、去首尾空白）后与显示的标题相同、或本来没改过名而结果为空，算没改、不发请求；清空保存回到默认标题。顶栏标题的原地改名见 `TopBar` 一行 | session-basics §改名、归档、删除 |
| 删除确认框 | `DeleteSessionsDialog` | AlertDialog | **随 session-basics 段二** | 菜单「删除」、D 或全部会话页的批量删除打开：居中、背景压暗；标题「删除这个会话？」（批量「删除 N 个会话？」），正文「会永久删除，不能撤销。」；打开时问一次 `session.deletePreview`，答回前「删除」不可点，有专用文件夹多一句「专用文件夹会保留。」，有正在跑的任务多一句「正在跑的任务会先停下。」。左「取消」右「删除」（危险色），焦点在「取消」，Esc 等于取消，没有勾选项。点「删除」后按钮写「正在删除…」、「取消」换成「关闭」，关了删除在后台接着做；框还开着时没删掉的写「有 N 个没删掉」，再点只删它们；框已关掉的不再弹出，改在侧栏底部写（见「会话分组」）。删掉的是正在看的会话，窗口开空白新会话。框只由用户自己的操作打开，晚到的答复不弹；它和改名框、离开确认任一开着时，菜单栏的「新对话」（Cmd+N）不接 | session-basics §改名、归档、删除 |
| 顶栏 | `TopBar` | 自建 + Separator | **0** | 无背景；左标题右操作；标题过长省略但保留完整无障碍名（2026-10-15 起标题是当前会话第一条消息的首句，没有会话时为空；macOS 上整条是拖动区，见文末补记）（2026-12-06 补：session-basics 起，列表里有这一行的会话，标题是按钮：点它（或 ▾ 里「改名」）原地变输入框并全选，回车或失焦存，Esc 还原；回车或 Esc 收尾后焦点回到标题，失焦保存不拉回；规整与「算没改」同 `RenameDialog`。列表里还没有这一行时（还没发出第一句，或刚发出、列表还没读到）标题不能点，▾ 里也没有会话菜单。） | interactions.md §1.2 |
| 会话标题菜单 | `ThreadTitleMenu` | DropdownMenu | 2 | 标题旁 `⌄` 打开；「查看本次记录」按需打开过程记录，不做标签页、不进侧栏（2026-10-29 补：[05 §审批卡、工具行、结算行与「查看本次记录」](../architecture/05-file-bridge/spec.md) 已实现「查看本次记录」：只读列表，本轮每次调用的工具、对象、判决摘要、可逆性、快照号、还能不能还原，从消息与快照轮次现算。）（2026-12-06 补：session-basics 起 ▾ 里「查看本次记录」之上是会话菜单：「置顶 P · 改名 R ｜ 归档 A · 删除 D」，已归档时「改名 R ｜ 取消归档 A · 删除 D」，没有标未读，见本表「会话菜单与单键」一行。） | interactions.md §1.2；parity-audit 2026-09-13 |
| 顶栏操作区 | `TopBarActions` | Button + Button（icon）+ Tooltip | 5 | 右面板开关与产物入口（`aria-pressed` 与面板显隐同步）；生成中相关按钮置灰而不是消失 | interactions.md §1.2 |
| 右面板容器 | `SidePanel` | 自建分栏 + ScrollArea | **0** | 阶段 0 只留空壳与宽度、折叠状态（spec「UI 最小集」明写的例外）；打开时主列压窄左移，不覆盖 | interactions.md §1.3；spec.md「UI 最小集」 |
| 右面板分段 | `PanelSection` | Collapsible + Separator + Badge | 5 | 四段各自可折叠、折叠状态记住、**收起时段头下仍留一句说明**：进度 / 产物 / 上下文 / 建议连接器。上下文段内部再分三块：文件夹 chip + 本次用过的技能 + 连接器子段。建议连接器段可 ✕ 关闭 | interactions.md §1.3；parity-audit §8、2026-09-16 |
| 产物分栏 | `ArtifactSplit` | 自建（复用 `SidePanel`） | 5 | 文件与文档产物触发右半屏通栏；内联产物不开分栏。分栏里按产物类型分流到下面两种渲染器 | interactions.md §1.3 |
| 表格类产物查看器 | `ArtifactViewerPanel` | 自建头 + Select + ToggleGroup + 自建 iframe + Skeleton | 5 | 产物段内的第一种渲染器：头部为产物名 + 类型后缀 + 版本选择器 +「预览 / 代码」分段 + 复制 / 下载 / 在系统默认应用中打开 / Expand（撑到全宽，`aria-expanded` 翻转）/ Close（回产物列表，不是折叠整段）；内容是无网络沙箱 iframe，底部常驻一行元信息；左边缘可拖拽调宽并记住 | interactions.md §3.6；parity-audit 块词汇 |
| 文档阅读面板 | `DocReaderPanel` | 自建头 + Button（分裂钮）+ ScrollArea | 5 | 第二种渲染器：头部为文档标题 + 复制分裂钮（主键复制全文，副键给 Markdown / 纯文本）+ 导出 + Expand + Close；正文用衬线正文体，独立滚动，左侧可选 h2 章节导航；与主栏文档卡的按下态双向同步；没有对应能力的动作直接省掉，不放空按钮 | interactions.md §3.6；parity-audit 块词汇 |
| 内容列 | `ContentColumn` | 自建 | **0** | 定宽居中、滚动容器在这一层；消息列永不横滚，横向溢出由块内部自己处理 | interactions.md §1.1、§3.2 |
| 设置模态 | `SettingsModal` | Dialog + Tabs（垂直）+ ScrollArea | 3 | 哈希路由，从任何页打开不丢上下文；`Esc` 关；阶段 3 只做「连接器」一栏（「模型与密钥」并进同一弹窗，03 读法 38，owner 2026-10-08 接受），文件夹访问、网络白名单与收在「高级」折叠区的沙箱档位都挪到阶段 4（2026-10-08 改，见 03 §界面）；审批模式三档（默认手动）挪到阶段 4。「以后都允许」过的规则在这里可逐条撤销。（2026-10-15 补：阶段 4 的两个新栏合成一栏「权限与网络」——出网白名单是正文主体，沙箱状态只在部分降级或不可用时占一行，命令档位放在「高级」里，owner 2026-10-15 选；全文见 [04](../architecture/04-sandbox/spec.md)，阶段 3 的栏位照旧。06 的审批档、文件夹访问与「以后都允许」规则的撤销预期也并进这一栏，怎么放由 06 定）（2026-10-22 核对：04 第 17 步已由 `SandboxPane` 实现这一栏，白名单增删与错误就地显示、包管理器预设及域名和可写缓存的展开说明、「高级」内工作区可写 / 只读单选均已接入；状态正常时隐藏，降级或不可用时展开看原因、修法与详情，测试接缝另显示状态行。）（2026-11-27 补：06 第三段在「权限与网络」最上面加「审批档」（新任务默认，两档各一句；只改以后的新任务）和「文件夹访问」（「以后都允许」过的文件夹逐条撤销），网络白名单与「高级」照旧在后，见 [06](../architecture/06-approval-modes/spec.md) §界面。） | interactions.md §1.4；parity-audit 2026-09-13；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md)；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 设置后续分页 | `SettingsTabs` | Tabs + Switch + Select + Table | 随能力 | 审计 §7 的 A 类五项，各随自己的后端能力上线：通用与全局指令（全局指令与项目指令分层，项目指令注明叠加关系）/ 通知（回答完成、需要批准、定时任务失败）/ 隐私与数据（导出 + 逐类清理，本地版不放训练开关）/ 用量（单栏无左导航）/ 能力（工具加载方式、产物与内联可视化开关）。左栏分两组，第二组是定制页的整页跳转 | parity-audit §7、§6 |
| 记忆页 | `MemoryPage` | 自建整页 + Switch + Table + `Composer`（精简） | 随能力 | 三个独立开关（检索并引用历史 / 从对话生成记忆 / 敏感话题）+ 四段分组（你 / 话题 / 领域 / 项目）+ 条目表格（名 / 摘要 / 更新时间 / 编辑 · 删除）+ 贴底的「告诉它要改什么」输入行；入口在设置左栏 | parity-audit §7 |
| 命令面板 | `CommandPalette` | Dialog + Combobox | 随能力 | 全局唤起，搜会话与项目；无结果时保留「用这个词新建」的动作项 | interactions.md §1.1；parity-audit §2 |

## §2 输入框

对应 `interactions.md §2`。阶段 0 只做「文本、发送、生成中停止」——工具行、模式切换、`+` 菜单都不在阶段 0。

| Tenon 名称 | 组件标识 | shadcn/ui 映射 | 阶段 | 行为要点 | 规格 |
|---|---|---|---|---|---|
| 输入框 | `Composer` | ComposerPrimitive.Root + Textarea（自增高） | **0** | 空态与会话内两种宽度；`Enter` 发送、`⇧Enter` 换行；输入法组合中的 `Enter` 不发送。（2026-12-06 补：编辑区从一行起随内容长高，最高取 360px 与窗口高度一半中较小的那个，再多在框内滚动，框贴底、向上长，两行框体和框下一行不变。按住 `Enter` 只有第一下发送：`Enter` 与 `Cmd/Ctrl+Enter` 的连发被吞掉，既不再发、也不往已清空的框里打换行；`⇧Enter` 连发照旧打换行。输入框画出来时（窗口打开、新对话、换到另一个会话，三者都会重画它）从「没有焦点」手里取得焦点，用户直接就能打字；焦点已在别处则不取：侧栏刚按下的会话行、审批卡、改名框和别的输入框，打开着的对话框和菜单，全部会话页（关页后的去处仍按 `pageCloseFocus`）。）（2026-12-06 补：row-click-focus —— 用指针（鼠标、触控板、触屏）点开一行会话换过来时，输入框画出来后取得焦点，接着打的字直接进框；用键盘（焦点在行上按回车或空格）打开的，输入框不取，焦点留在新的当前行上，U / P / R / A / D 接着能用（`composerMayTakeFocus` 多一个「这次是怎么打开的」入参，键盘打开的不取）；点行遇到离开确认选「留在这里」，会话没换，焦点回到那一行，不进输入框。） | interactions.md §2.1、§2.2；spec.md「国际化」 |
| 占位文案 | `ComposerPlaceholder` | 自建 | **0** | 随上下文切换（空态问候 / 会话内 / 有技能时 / 输入 `/` 后 / 提问 widget 在场时），全部走目录 | interactions.md §2.1 |
| 发送钮 | `SendButton` | ComposerPrimitive.Send + Button（icon） | **0** | 有正文或有附件即激活；禁用态也要能聚焦并说明原因；阶段 2 起生成中与停止钮并存，发送 = 入队，`Cmd/Ctrl+Enter` = 立即发送（2026-10-15 起是圆形图标钮，位置固定，见文末补记） | interactions.md §2.2；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 停止钮 | `StopButton` | ComposerPrimitive.Cancel + Button（icon） | **0** | 阶段 2 起与发送钮并存（阶段 0 生成中原地替换发送钮；2026-10-15 起是方形图标钮，出现在模型 chip 左侧，chip 与发送钮都不挪位，见文末补记）；`Esc` 等效；阶段 2 起「停止」即杀，杀整棵进程树，结果写在失败卡的副作用行 | interactions.md §2.2；parity-audit 2026-09-16；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 免责行 | `ComposerDisclaimer` | 自建（静态文案） | **0** | 输入框下方常驻一行 `t()` 文案，不是控件；窄屏缩短为短句（§7 的响应式在阶段 6 统一过） | interactions.md §2.1、§7 |
| 输入框上方槽位 | `ComposerSlots` | 自建（槽位容器） | 2 | 输入框上方只有这一个宿主，优先级写死：审批席 > 提问 widget > 到量条；**最多同时显示一条**，其余折叠成一行「还有 N 条 ›」。槽位本身不渲染内容，只排序与折叠。阶段 2 只放提问 widget，审批卡内联在消息流里、不进槽位 | parity-audit 块词汇「到量提示条」；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 工具行 | `ComposerToolbar` | 自建（Base UI Toolbar）+ Button | 2 | 阶段 0 没有工具行（spec 的 Composer 最小态只有文本 / 发送 / 停止）；它随第一个占位者（模型菜单）出现，**2026-10-15 做了**：框内第二行，左簇 `ComposerLead`（模式切换）、右簇（停止钮）、模型 chip 与发送钮（见文末补记）。左键组右键组，左右箭头在组内移动；有内容时只有语音那一组会被发送钮替换，模型标记常驻（2026-10-22 补：[presentation-r1 R7、R8](../features/presentation-r1/spec.md) 已把左簇改为「在文件夹里工作」开关与文件夹 chip；建立后不显示开关，任务会话仍显示 chip，右簇保留停止、模型 chip 与发送。） | interactions.md §2.1；parity-audit §1 |
| 模式切换 | `ModeSwitch` | Tabs（或 ToggleGroup） | 2 | 对话 / 任务两档，位置在首页输入框内而不是侧栏品牌行；新会话发出第一条消息之前可切，建立后只显示形态、不能改。（2026-10-15 补：owner 定由输入框里的「在文件夹里工作」开关取代这两档：Tenon 不跟 Claude 的合并入口，仍保留对话 / 任务两种会话形态（02 的 H1），只是入口从两颗胶囊换成一个开关；细节在 4d（`docs/features/task-mode-ui`）或展示层 spec 里定，那份 spec 照 [docs/spec-driven-dev.md](../spec-driven-dev.md) 的第三个例外替换 02 的 `ModeSwitch` 条款（契约 `session.selectProfile` 与 H1 不变），在那之前本行照旧。Claude 自 2026-09-16 起已把 Pro / Max 的 Chat 与 Cowork 合成一个入口，见 [parity-audit](parity-audit-2026-09-12.md) 的头注）（2026-10-22 补：已由 [presentation-r1 R7](../features/presentation-r1/spec.md) 替换为「在文件夹里工作」开关，新会话发出第一条消息前可切，建立后不显示开关；H1 与 session.selectProfile 不变。） | parity-audit 2026-09-16；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 文件夹 chip | `FolderChip` | Button（chip 变体）+ 系统目录对话框 | 2 | 只在任务形态出现，位于输入框下方（2026-10-15 曾挪进框内工具行，当天按 02 §界面范围 挪回框下，见文末补记）：列出本会话的文件夹，第一个标为 cwd，没选时显示「专用文件夹」；点开由主进程弹系统目录选择框，可多选，点确认才生效，每一项都能移除；行为照 02 §工作区（只在任务形态）。授权弹窗、「以后都允许」、撤销在阶段 4（2026-10-08 由阶段 3 挪来，见 03 §界面）（2026-10-22 补：已由 [presentation-r1 R3、R8](../features/presentation-r1/spec.md) 移到工具行开关旁；没选时写「专用文件夹」，单个写完整名字、可在 chip 内折行，多个写「<第一个> +N」。点开是列出全部文件夹的浮层，第一个标 cwd，每项可移除，「添加」才打开系统目录框；预填逐行列出完整路径，打开开关时自动展开，焦点留在开关，点确认才生效。）（2026-11-27 补：06 起选到或确认预填的、没「以后都允许」过的文件夹先弹 `GrantDialog` 的文件夹版，答完回到这个浮层；浮层底部「管理文件夹访问」链到设置，撤销在设置里做，见 06 §界面「文件夹授权」。） | [02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md)；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 无痕入口 | `IncognitoToggle` | Button（`aria-pressed`）+ Tooltip | 随能力 | 首页头部的常驻入口：本次对话不入记忆、不入过程记录；开启态在输入框上有可见标记，不是只改一个开关 | parity-audit §1、§2 |
| 附加菜单 | `AttachMenu` | DropdownMenu（含子菜单与勾选项） | 4 | `+` 打开；对话与任务两套菜单项，不共用一套（任务模式去掉加入项目 / 从 GitHub 添加 / 网络搜索，能力组末尾多一项运行位置）；默认向上开，贴顶时向下开。按 03 Q12 A 不在阶段 3 做，挪到阶段 4（2026-10-08 改，见 03 §界面） | interactions.md §2.3；parity-audit §1；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 菜单开关组 | `AttachToggles` | DropdownMenu（勾选项） | 随能力 | `+` 菜单末段的开关组：网络搜索 / 记忆（各自随后端能力出现），打勾即开；开启后在工具行留一枚对应 chip。网络搜索开关挪到阶段 4（2026-10-08 改，原随阶段 3 的 `AttachMenu` 做，见 03 §界面），关掉即「本会话不提供搜索」，按工具表冻结规则从新会话起生效 | interactions.md §2.3；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md)；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 技能子菜单 | `SkillsSubmenu` | DropdownMenu 子菜单 + ScrollArea | 随能力 | 已装技能列表 + 管理 / 浏览两个动作项 | interactions.md §2.3 |
| 连接器子菜单 | `ConnectorsSubmenu` | DropdownMenu 子菜单 + Switch | 随能力 | 每个连接器一行开关；末尾「工具加载方式 ›」二级单选 | interactions.md §2.3 |
| 插件子菜单 | `PluginsSubmenu` | DropdownMenu 子菜单 | 随能力 | Tenon 特有且保留：「插件 ›」下是按角色的工具包 + 管理 / 浏览插件；入口位置与对照对象的单行动作项相同，不下沉 | interactions.md §2.3；parity-audit §1 |
| 运行位置子菜单 | `RunLocationSubmenu` | DropdownMenu 子菜单（单选项） | 随能力 | 取代规格里的设备列表，值只有「本机」，默认项打勾；会话顶栏的同名指示与它一致 | interactions.md §2.3；parity-audit 处理规则 C、§8 |
| 模型菜单 | `ModelMenu` | DropdownMenu（含单选项与子菜单） | 2 | 按厂商分组，只列已配置厂商的模型行，未配置的厂商只留一行置灰组头「去设置填 key」；每行双行：模型名 + 用途句或行标记（`<主机> · 仅文字对话`，回环时为「本机」/ 未验证 · 仅文字对话 / 自定义厂商探测通过的行「本机探测 · 不保证 · <主机>」/ 自定义厂商没通过探测的行「尚未通过探测 · 仅文字对话 · <主机>」）与目标主机，当前项打勾；任务形态里「已验证」与「本机探测」以外的行置灰；自定义厂商每个实例一组、排在内置厂商之后、组名用用户起的名字，不给手填模型 ID，会话用的实例或模型被删时触发器写「<模型 ID>（已删除）」；「思考强度 ›」子菜单；「更多模型 ›」收 Legacy 行与各内置厂商的手填模型 ID 输入框；末尾「管理模型…」打开设置。生成中或有待批时标「下一条消息起生效」；有历史的会话从本机或私网切到公网时，菜单原地确认并给「用新模型开新会话」（2026-10-22 补：[presentation-r1 R15、R16、R19、R26、R29–R31、R33、R34](../features/presentation-r1/spec.md) 已将官方默认地址内置行的主机收进悬停、键盘高亮提示与外发确认，实例与改过地址的 Ollama 行仍在行内写主机；未配置组头按缺 key、地址被拒分句；「本机探测」改「探测通过」。发不了的原因在框下给「改用 <厂商> <模型>」与「去设置」，改用照菜单的选择与外发确认规则，行内带主机的候选先打开菜单并高亮。） | interactions.md §2.4；parity-audit §1；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md)；[M6 §运行时](../features/custom-vendors/spec.md) |
| 思考强度子菜单 | `EffortSubmenu` | DropdownMenu 子菜单（单选项） | 2 | 逐档说明，默认档标「默认」，最高档标注用量代价；没有思考描述的模型不显示（不做退化开关）；档位随会话记，换模型回到新模型的默认档 | interactions.md §2.4；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 斜杠菜单 | `SlashMenu` | Popover + Combobox | 随能力 | 输入 `/` 在框上方弹紧凑列表，首项高亮，上下键选择，`Esc` 关并保留已输入文本 | interactions.md §2.4 |
| 类别入口标记 | `PromptCategoryChips` | Button（chip 变体） | 6 | 空态才出现，点开是原地展开的建议面板而不是直接填词；有内容后收起 | interactions.md §2.5；parity-audit §1 |
| 建议面板 | `SuggestionPanel` | Collapsible + ThreadPrimitive.Suggestion | 6 | 在标记下方原地展开，`role="option"` 列表 + 关闭钮；点某条 = 直接发送展开后的长指令，不预填 | interactions.md §2.5 |
| 深度检索前置确认 | `ResearchConfirmDialog` | AlertDialog | 6 | 开启深度检索后**首次发送**弹一次前置确认（讲清耗时与用量），确认过不再弹 | interactions.md §2.3；parity-audit 2026-09-17 |
| 附件缩略卡 | `AttachmentChip` | ComposerPrimitive.Attachments + AttachmentPrimitive + Button | 4 | 插在编辑区上方，正文为空也激活发送；hover 出圆形移除钮，移除钮有完整无障碍名。按 03 Q12 A 不在阶段 3 做，挪到阶段 4（2026-10-08 改，见 03 §界面） | interactions.md §2.6；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 附件灯箱 | `AttachmentLightbox` | Dialog（全屏无边框） | 4 | 点缩略图打开，遮罩 + 原图 + 文件名，`Esc` 关并把焦点还给缩略图。按 03 Q12 A 不在阶段 3 做，挪到阶段 4（2026-10-08 改，见 03 §界面） | interactions.md §2.6；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 审批模式菜单 | `ApprovalModeMenu` | DropdownMenu（含单选项） | 4 | 三档各带一句后果说明，默认手动；手动档说明：在连接器页设为总是允许的连接器工具不再问；server 声明必须亲自确认的、组织要求每次都问的除外。会话内从左下角向上弹。阶段 2、3 只有手动档，不显示本菜单。（2026-10-15 补：Claude 的统一体验已把消息框里的审批菜单改成 Auto / Manual 两档、默认 Manual，Skip 不在消息框里，Enterprise 统一版（公测、默认关）的管理员文档仍把 Skip 留给统一体验里的定时任务和内置浏览器，见 [parity-audit](parity-audit-2026-09-12.md) 标「上游已变」的行；Tenon 不做跳过档（[04](../architecture/04-sandbox/spec.md) 的 Q17 A 已定），06 起草时带日期删本行的跳过项；手动 / 自动两档的文案照 06 定）（2026-11-27 补：已由 06 实现，跳过项删去：只有手动、自动两档，默认手动，只在任务会话（含发第一条消息之前）出现，在工具行文件夹之后、向上弹；自动档的说明改成按规则拦：「工作区里能还原的改动和沙箱里的命令不再问你；撤不回的、越出文件夹的、按规则拦下的照样问。」快照不可用时自动项下加一句；策略关掉自动档时没有自动项。） | interactions.md §2.7；parity-audit §1；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 项目选择器 | `ProjectPicker` | Popover + Combobox | 随能力 | 搜索 + 置顶分组 + 全部 + 「新建项目」；每行可设为默认。定时任务表单里的项目选择器用同一份 | interactions.md §2.7；parity-audit §3 |
| 输入框上方浮条 | `ComposerBanner` | Alert + Button | 4 / 6 | `ComposerSlots` 的占位者之一，框外与输入框同宽：自动确认横幅常驻可见且点它能降回手动（4）；长任务提醒（6）。到量提示归 `QuotaBanner`，不在这一行重复（2026-11-27 补：06 的自动档横幅「自动档：能还原的改动不再问你 · 切回手动」常驻、不能关，整条是回手动的按钮；第一次切到自动档时另出一次说明条，「设置」链到「权限与网络」；降档后换成可关的一行，横幅不在。长任务提醒仍在阶段 6。） | interactions.md §2.2；parity-audit 2026-09-16；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |

## §3 消息流

对应 `interactions.md §3`，落地规格见 parity-audit「块词汇」。阶段 0 只做用户消息、助手消息（Streamdown）、错误态，块渲染器注册表里只注册 `text`。

| Tenon 名称 | 组件标识 | shadcn/ui 映射 | 阶段 | 行为要点 | 规格 |
|---|---|---|---|---|---|
| 会话流 | `Thread` | ThreadPrimitive.Root / Viewport / Messages + ScrollArea | **0** | 跟随到底、用户上滚即脱离；脱离时出「回到最新」按钮（2026-12-06 补：「回到最新」是一枚浮在内容上的圆形图标钮（向下箭头，屏读名与悬停提示都是「回到最新」），居中压在输入框顶边之上，不占版面，它出现或消失时消息流与输入框都不动；视口离末尾超过 200px 才出现，淡入淡出，不到 200px 时是禁用且不可见（点不到，Tab 也到不了）；判定是纯函数（`lib/scroll-latest.ts`），跟随、脱离与上翻钉住的规则不变，钮只多了这条显示条件。消息流与输入框共用一列，列宽由 720px 改为 768px。连接器「正在连接」提示在钮显出时上移一档，仍在钮之上。） | interactions.md §3 |
| 空对话 | `EmptyThread`（`components/thread/EmptyThread.tsx`；时段在 `lib/greeting.ts` → `dayPartAt`） | 自建 + Button（outline） | 随聊天打磨第 1 批 | 还没有消息时消息区正中：一句衬线问候（`font-serif`、`text-h1`），按时段「上午好 / 下午好 / 晚上好，想做点什么？」（5:00 起上午、12:00 起下午、18:00 起到次日 5:00 前晚上；英文 Good morning / afternoon / evening. What would you like to do?），时刻读 `runtime/clock.ts` 的粗粒度时钟，不自己读表；下面三枚描边按钮折行排开：「帮我梳理一下这个文件夹里有什么」「把下面这段话改得更清楚」「解释一个我不懂的概念」。点其中一枚 = 把它的话放进输入框并把焦点交给输入框，**不发送**，用户可先改；框里原有的草稿被换掉。上次会话还在恢复时只显示原来那一行灰字「开始对话」，不出问候和按钮。第一条消息发出后整块消失。与阶段 6 的 `PromptCategoryChips` / `SuggestionPanel`（展开面板、点某条直接发送）是两回事，后者仍待做 | interactions.md §2.5（只取起手话）；本表 2026-12-06 修订 |
| 上翻提示 | `EarlierTop`（读在 `SessionStore.loadEarlier`，状态是快照的 `earlier`） | 自建（`output`）+ Button | **随 session-basics 段四** | 开窗只读尾部 200 条；滚到离顶部不到一屏时读前 200 条接上，视口钉在读之前最上面那条消息（读在途时又滚过的，钉在最后一次滚动时最上面的那条）。消息流顶上三种样子：读着写「正在加载更早的消息…」；读失败写「更早的消息没读出来」和「重试」，之后滚动不再自动读，只有「重试」读同一页；还可能有更早的、或已读到第一条（不满一页）时什么都不写，读到头后不再请求 | session-basics §未读、上翻、错误边界 |
| 块渲染器注册表 | `BlockRegistry` | MessagePrimitive.Parts 的 components 映射 | **0** | 按块类型查表渲染，阶段 0 只注册 `text`；未知类型渲染成可见的占位而不是静默丢弃；不写 markdown 特例分支 | spec.md「UI 最小集」 |
| 用户消息 | `UserMessage` | MessagePrimitive.Root + Parts | **0** | 右对齐气泡、限宽；气泡前有仅供屏读的标题，气泡后留空的 `role="status"` 发送状态区（2026-12-06 补：内容高过约 300px 时折成约 200px，底部渐隐，下面一枚「显示更多」，展开后写「收起」，按钮带 `aria-expanded`；键盘焦点（`:focus-visible`）落到被折住的那一截就展开，免得焦点落在看不见的地方；鼠标点开头可见部分里的链接或按钮不展开，Tab 到可见部分里的也不展开（判定是纯函数 `focusOpensClamp`）。高度用 ResizeObserver 量（列变窄、文字折得更多行时跟着变），是否该折是纯函数 `needsClamp`（`lib/clamp.ts`），思考块共用同一个 `ClampBox`；短消息没有折叠，也没有按钮。）（2026-12-06 补：气泡里的字与助手正文同字号（正文一档），仍是无衬线；原为界面一档，比回复小一号。owner 2026-12-06 走查时「文字大小不一致」） | interactions.md §3.1；parity-audit 块词汇 |
| 助手消息 | `AssistantMessage` | MessagePrimitive.Root + Parts | **0** | 左对齐；一轮内块序固定：屏读隐藏标题 → 状态行 → 工具回执行与回执卡 → 正文 → 产物块 → 来源脚注行 → 动作条。动作条永远收尾，后面不排任何块；一轮里「正文 → 又调工具 → 再正文」时工具行按时间插在两段正文之间，动作条仍只出现一次 | interactions.md §3.1；parity-audit 块词汇 |
| 正文排版 | `Markdown` | Streamdown + 自建令牌样式 | **0** | 流式安全（未闭合的标记不闪烁）；图片不渲染，链接只放行 https:、http:、mailto:，挂 CJK 插件处理中文加粗；标题、列表、表格、引用、公式各自的边距规则在阶段 6 统一过一遍（2026-12-06 补：回复还在写时，新到的文字逐字淡入（Streamdown 的 `animated`，每字约 0.16 秒），只在这条回复流式进行中；写完的、重放的、恢复出来的消息整条直接出现，没有动画；减弱动效时关。） | interactions.md §3.2 |
| 错误态 | `MessageError` | Alert + Button | **0** | 阶段 0 的基础错误态：失败原因用人话 + 重试；错误文案由界面按代码查目录，内核只给代码与事实。带副作用与恢复路径的失败走 `FailureCard`，不要把两者合成一个（2026-10-22 补：[presentation-r1 R9](../features/presentation-r1/spec.md) 已把 auth 改为「API 密钥无效或没有填。」并给「去设置」；错误态与内容列同宽。） | interactions.md §6；spec.md「国际化」 |
| 消息区出错界面 | `MessageAreaError`（`components/shell/ErrorBoundary.tsx`） | 自建 + Button | **随 session-basics 段四** | 消息区里渲染出错时只换掉消息区，侧栏照常能点；边界的 key 是「会话 id:重新载入次数」，换会话或重新载入就重来。标题「这个会话显示出错了」，下面「重新载入」与「回到列表」：「重新载入」先过离开确认（选「留在这里」出错界面原样留着、不停任务），过了按 id 重新打开这个会话，不重载整个窗口；「回到列表」打开全部会话页、不停任务。焦点：标题 `tabIndex=-1`，焦点原在消息区里（随消息区卸掉、落到页面上）时落到标题，一个 Tab 到按钮；焦点在顶栏（正在改标题）、侧栏或开着的框里时不动（`lib/error-focus.ts` → `takesFocus`）。边界自己不打日志，接住的错误由 `createRoot` 的 `onCaughtError` 记一行。整窗那一层见 §5–7「整窗出错界面」 | session-basics §未读、上翻、错误边界 |
| 代码块 | `CodeBlock` | 自建（Streamdown 渲染钩子）+ Button + ScrollArea | 2 | 自建的 markdown 特例渲染器，阶段 0 不做（spec 明写不做 markdown 特例分支）。顶栏语言标签 + 复制钮，复制结果向块内 `role="status"` 播报；块内自己横滚。**2026-10-15 做了其余部分**：单框（外框一层描边，里层去掉描边、底与圆角）；头栏一行 = 语言名 + 复制钮，复制走 `navigator.clipboard`（同失败卡「复制诊断信息」的写入接缝），结果向块内 `<output>` 播报，生成中禁用；块内横滚，横向放不下时还有内容的一侧渐隐（右缘，滚到头换成左缘；由块自己的横向滚动驱动，放得下的块没有渐隐），macOS 不显示滚动条也看得出能横滚；行号关。样式在 theme.css，依赖 Streamdown 2.6.0 的 `data-streamdown` 钩子（e2e/message-craft.spec.ts 量单框）。**语法着色没做**：Streamdown 2.x 只经独立的 `@streamdown/code` 提供，它依赖 shiki 与整套语法文件，属重依赖，有明确需求再议；「输出」区随命令子行留在阶段 4。（2026-12-06 补：代码块与表格不再限高（原来最高 400px 与 300px，块里再竖滚，滚动套着滚动），按内容长高，只横向滚；放得下的块行为不变。） | interactions.md §3.3；parity-audit 块词汇 |
| 用户消息动作条 | `UserActionBar` | ActionBarPrimitive + Button（icon） | 2 | hover 或键盘聚焦时在气泡正下方右对齐出现，收回成等高的隐藏触发钮、不留高度跳动。顺序固定：**从这里重来（以同一条用户消息重新发起一轮，会产生版本）→ 编辑（原地换成输入框）→ 复制 → 相对时间**；复制向同条内的 `role="status"` 播报。**2026-10-15 做了复制与相对时间**（右对齐，hover 或聚焦出现，占位等高；相对时间过一周改日期，悬停给完整时间）；「从这里重来」「编辑」不做，02 §留到后续阶段把「编辑重发与分支」放在阶段 6 | interactions.md §3.1；parity-audit 块词汇 |
| 助手消息动作条 | `AssistantActionBar` | ActionBarPrimitive + `BranchPicker` | 2 | 顺序固定：复制 → 朗读 → 有用 → 没用 → 重试 → [版本分页，仅多版本时] → 相对时间；复制钮后紧跟播报区。末尾消息与多版本消息常驻，其余历史折叠成等高触发钮；生成中不渲染，本轮结束整条淡入。**中断态隐藏「重试」**（那一轮没跑完），此时重跑入口只在用户消息的「从这里重来」。不做语音输出就省掉「朗读」，不留空钮。**2026-10-15 做了复制与相对时间**：一轮（用户消息之后的连续几条助手消息）只在最后一条出一次，复制整轮的文字；最新消息常驻，其余 hover 或聚焦；生成中与停在审批 / 提问上（`paused`）时不渲染。朗读、有用、没用、版本分页不做；**「重试」不做**：02 §失败卡与结束原因 规定除失败卡上那一种情况都不给「重试」，其余留阶段 6（裁决 B17） | interactions.md §3.1；parity-audit 块词汇、§8 |
| 来源脚注行 | `SourceFootnote` | 自建 + `Chip` | 随能力 | 独占动作条**上面**一行、与正文左边界对齐：技能 · 项目知识 N 份 · 连接器 · 引用 N 处，各自可点跳到对应落点。与工具子行并存不冲突——子行说在第几步用的，这一行说这一轮一共用了什么 | parity-audit 块词汇 |
| 对象锚点标记 | `ObjectChip` | Button（chip 变体）+ Tooltip | 5 | 回执行与正文里指向来源的 chip：支持两段式面包屑（`记忆 › 沟通偏好`），hover 出细下划线与绝对路径 tooltip，点击按来源类型路由（本地文件 / 项目知识 / 记忆 / 连接器 / 外呼对象）。来源不可用时置灰并在 tooltip 里说明原因，不静默失效。随用它的 `SkillReadSubRow` 挪到阶段 5（2026-10-08 改，见 03 §界面） | parity-audit 块词汇；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 版本分页器 | `BranchPicker` | BranchPickerPrimitive + Button | 2 | 多版本时才出现，位置在重试之后、时间之前；左右箭头切换，首末版禁用态保留占位 | interactions.md §3.7 |
| 思考块 | `ThinkingBlock` | Collapsible | 2 | 收起显用时 + 首句，点开展开厂商返回的思考文本（Anthropic 为摘要，智谱为 reasoning_content；拿不到原始思维链）；首句同时从状态行收起；展开状态按消息记住；重放的历史消息不显示用时。**2026-10-15 补**：前面加 chevron（展开转 90°）；仍是回复末尾、回复还在写时标「思考中 · N 秒」，chevron 脉动、字不动，后面一有内容就变「思考了 N 秒」；展开后文本左侧带引线缩进。（2026-12-06 补：展开后的正文不做逐字淡入（打开时文字已经在了，不该整段淡一遍）；用时满 60 秒写成「m 分 s 秒」（`lib/duration.ts`，状态行共用同一个格式）；展开后的正文按 Markdown 排，与回复用同一个渲染器、同样的安全规则（图片仍不渲染），颜色比回复淡；展开后高过约 240px 时折成约 200px，带「显示更多 / 收起」（`ClampBox`，与用户长消息共用；阈值比折后高度多留一截，免得为藏几行字多一个按钮）。） | interactions.md §3.4；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 会话状态行 | `StatusLine` | 自建（`role="status"`） | 2 | 词汇固定（2026-12-06 补：放宽为「状态词固定，等第一个字时的话术轮换」，见本行末）：思考中 / 正在干活 / 正在你的电脑上操作 / 撰写中 / 正在问你 / 等你定夺 · 已等 N；本轮结束整行移除，不是改文案。**2026-10-15 做了三个状态**：思考中… / 撰写中… / 正在干活 · N 秒（N 从这一轮开始算）；位置改在最新一轮的下方（消息流末尾，不在助手消息内部），因为刚发出、还没有助手消息时也要有。只读 `run.state` 与线程，不新增内核事件；`running` 为 false 就没有状态行。点了停止、Run 还在收尾时也没有：02 §模型菜单与输入框「停止与发送」写明停止的结果在失败卡第 ② 行、「不另加文案」，同日做过的「正在停止…」因此撤回；停在审批 / 提问上的 Run 已结束，不出状态行（卡就是反馈）。思考块还是回复末尾时不出状态行，由思考块自己写「思考中 · N 秒」（两处都写「思考中」是重复）；命令在卡上批准后、新 Run 还没写出东西时，最新回复里有已发出、未结束、也不在等卡的调用，算「正在干活」。「正在你的电脑上操作」「正在问你」「等你定夺 · 已等 N」没做；重连 / 重试的措辞也没做：内核只有 `attempt-discarded`，它在不再重发时也发（§一轮回复怎么分流），不是「重试中」的信号。（2026-12-06 补：等第一个字时，「思考中」这一态每约 8 秒换一句我们自己写的话（思考中 / 整理思路 / 仔细推敲 / 还在琢磨 / 再想一想，英文同义五句），到头从第一句重来；从 5 秒起后面带已等秒数，满 60 秒写成「m 分 s 秒」。撰写中没有秒数，正在干活照旧带秒数。时间读 `runtime/clock.ts` 的一秒时钟（只在 Run 进行中走，组件不自己读表），话术与秒数怎么取是 `lib/status-line.ts` 的纯函数。屏读：状态词是一份不变的仅屏读文字，轮换的话术与秒数都 `aria-hidden`，朗读区不会随换句和计数反复念。） | interactions.md §3.8；parity-audit 2026-09-16 |
| 流式光标 | `StreamCursor` | 自建 | 2 | 光标闪烁与逐段进入，减动效下只留最终态 | interactions.md §3.8、§5 |
| 单工具回执行 | `ToolRow` | Collapsible + 自建行 | 2 | 一行一句人话，可展开看输入 / 输出 / 副作用；默认视图里不出现 JSON。阶段 2 展开只有输入和输出（纯文本），副作用段与写操作行的可逆性标记在阶段 3 加（2026-10-22 补：[presentation-r1 R4、R24、R25](../features/presentation-r1/spec.md) 已将连接器调用句改为连接器显示名与工具原名，找不到时退回映射名；展开后按工具类别写做了什么、能不能撤，只读、Agent、AskUserQuestion、未完成的调用不出该行，联网只写「联网」，改文件须 isError === false；仅撤不回的行带标记、悬停与屏读文字。）（2026-10-29 补：[05 §审批卡、工具行、结算行与「查看本次记录」](../architecture/05-file-bridge/spec.md) 加 Delete 展开后一行「删了这个文件 · ④」，只在成功完成时出；收起时完成但出错的行换成失败图标、提示「没做成」，不再出「撤不回」，带沙箱回执的行照 04。）（2026-12-06 补：进行中的行，句子本身有一道流光扫过（只用令牌里的渐变色），行尾灰字「进行中…」从画面上拿掉，换成一份仅屏读的同一句；调用成功完成后句子换成过去式（读取了 / 写入了 / 编辑了 / 运行了 / 删除了…，英文 Read / Wrote / Edited / Ran / Deleted），各种工具句两种语言都有（`tool.past.*`）；失败、被拒、没做的行措辞与图标照旧。展开箭头只在行 hover 或键盘焦点（`:focus-visible`）时显出，位置一直占着，行高与行尾标记不动，键盘永远够得到；展开时详情有约 0.24 秒（`dur-base`）的高度加淡入，收起直接收。减弱动效时流光与展开动画都关。审批卡与权限不动。） | interactions.md §3.5；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 轮级折叠头 | `ToolGroupHeader` | Collapsible | 4 | 一轮多工具时折叠成一句「用了 N 个工具」，展开是子行列表；**写入 / 外呼 / 被拦 / 失败的回执行不进折叠头**，固定展示在头下方。2026-10-08 由阶段 3 挪到阶段 4「任务模式成型」（见 03 §界面） | interactions.md §3.5；parity-audit 2026-09-16；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 命令子行 | `CommandSubRow` | Collapsible + `CodeBlock` | 4 | 展开 = 命令原文代码块 +「输出」段，两段同构；超长命令折叠给「展开全部（N 行）」——多行脚本必须能在展开体里看到全文。2026-10-08 由阶段 3 挪到阶段 4「任务模式成型」（见 03 §界面） | interactions.md §3.5；parity-audit 块词汇；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 技能读取子行 | `SkillReadSubRow` | Collapsible + `ObjectChip` | 5 | 与写入行语义不同，不要合并：动宾「读取技能」，对象 chip 两段（技能名 + 技能文件名，tooltip 给绝对路径），右侧放来源（内置 / 项目 / 个人）而不是耗时，可逆性固定「只读」；展开是被注入的片段摘要 +「打开技能文件」。2026-10-08 由阶段 3 挪到阶段 5，随 Skills（见 03 §界面） | parity-audit 块词汇；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 产物交付子行 | `ArtifactDeliverySubRow` | Collapsible + `ObjectChip` | 5 | 与写入行语义不同，不要合并：写入讲磁盘动作，交付讲交给你的东西。动宾「交付」，右侧给类型与体积，展开显示落盘路径与版本号 +「在右栏打开」「下载」；与正文尾部的产物卡指向同一个产物 | parity-audit 块词汇 |
| 连续只读折叠行 | `ReadOnlyFoldRow` | Collapsible | 4 | Tenon 特有：同一轮内连续 ≥2 次同类只读调用折成一行（「读取 N 个文件」+ 合计耗时），中间一出现写入 / 外呼 / 被拦 / 失败就断开分组。折叠行的雪佛龙必须真的可点，否则去掉。2026-10-08 由阶段 3 挪到阶段 4「任务模式成型」（见 03 §界面） | parity-audit 块词汇；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 子任务行 | `SubtaskRow` | Collapsible + 自建步流 | 4 | Tenon 特有：形态同回执行，右侧状态位显「第 M 步 / 共 N 步 · 剩余 mm:ss」；展开是内嵌步流（每步一行 + 状态圆点）。步内触发审批时该步变「等你定夺」；与右面板「进度」互不复制——右栏只收任务级里程碑。2026-10-08 由阶段 3 挪到阶段 4「任务模式成型」（见 03 §界面） | parity-audit 块词汇；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 任务活动时间线 | `ActivityTimeline` | 自建 + Separator | 4 | 任务主栏的竖向活动行；与对话的卡片式回执是两套渲染，不要合并。2026-10-08 由阶段 3 挪到阶段 4「任务模式成型」（见 03 §界面） | interactions.md §3.5；parity-audit 2026-09-16；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 内联审批卡（最小态 · 阶段 2） | `ApprovalCard` | Card + Button + Badge | 2 | 照 02 §最小审批卡：接在发起请求那一行下面，不钉在输入框上方；问题式标题 / 对象一行（完整显示，控制字符显示为可见转义）/ 为什么停 / 撤不回时单独一句 / 改动默认收起、按纯文本展开（连接器卡的参数默认展开，2026-09-26 补，见 [02 §最小审批卡](../architecture/02-agent-loop/spec.md)）/ 拒绝与允许，期限写在允许旁。一般的卡与连接器卡拒绝 `Esc`、允许 `⏎`；不可逆卡默认焦点在「拒绝」、`⏎` = 拒绝，放行只能点「允许」或焦点在「允许」上按 Space。同批后面的调用以「排队中」叠在卡下；新卡出现后 400ms 内的点击不算数（`APPROVAL_CLICK_GUARD_MS`，2026-09-27 补：暂定值，Cowork 09-17 修过的叠卡行为本机没法自测，plan 第 34 步校准）（2026-10-22 补：[presentation-r1 R11–R14](../features/presentation-r1/spec.md) 已将 ③ 改为不重复对象的原因句，例行询问与撤不回的卡不出 ③；④ 说后果，撤不回仍单独一句，网络卡照原因避免重复。期限写进「允许」钮，按键、默认焦点与放行的钮照 02 不变；主会话允许塌行不重复工具行的对象，仍补命令 cwd、网络主机与不同于显示槽位的真实文件路径，子任务塌行保留对象；拒绝塌行写「已拒绝 · 这一轮到此为止」，不再重复收口句。） | interactions.md §3.8；parity-audit 2026-09-16；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 内联审批卡（完整 · 阶段 3） | `ApprovalCard` | Card + Button + Badge | 3 | 阶段 3 在最小态之上加可逆性刻度，连接器卡加 server 名与「定义已变」；带样式的改动预览挪到阶段 4（2026-10-08 改，见 03 §界面）；「能否还原」一句随阶段 4 的快照（2026-10-22 补：[presentation-r1 R11–R14](../features/presentation-r1/spec.md) 已将 ③ 改为不重复对象的原因句，例行询问与撤不回的卡不出 ③；④ 说后果，撤不回仍单独一句，网络卡照原因避免重复。期限写进「允许」钮，按键、默认焦点与放行的钮照 02 不变；主会话允许塌行不重复工具行的对象，仍补命令 cwd、网络主机与不同于显示槽位的真实文件路径，子任务塌行保留对象；拒绝塌行写「已拒绝 · 这一轮到此为止」，不再重复收口句。）（2026-10-29 补：[05 §审批卡、工具行、结算行与「查看本次记录」](../architecture/05-file-bridge/spec.md) 已实现「能否还原」一句：Write、Edit、Delete 拍得了快照时 ④ 写「有快照，这一轮可以一键还原。」，Bash 的卡不出这句；快照号不上卡，只在工具行展开处与「查看本次记录」；碰凭据位置、写会被自动执行的名字或有多个名字的文件时每次都问，卡上写原因。） | interactions.md §3.8；parity-audit 2026-09-16；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md)；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 授权弹窗 | `GrantDialog` | AlertDialog | 3 | 只有文件夹与连接器授权才有「以后都允许」，三钮：取消 / 以后都允许 / 允许。文件夹弹窗写「允许访问这个文件夹」，只给访问权、不放行写入；连接器弹窗授权「使用这个连接器」，不给任何工具设总是允许；允许过的规则在设置里可撤销。阶段 3 只做连接器弹窗，即添加与改配置时的确认框（「允许」= 本次运行期间，「以后都允许」= 直到命令、参数、环境或地址变）；文件夹弹窗挪到阶段 4（2026-10-08 改，见 03 §界面）（2026-11-27 补：文件夹弹窗已由 06 实现：标题「允许访问这个文件夹」，三钮次序同连接器、焦点在「取消」；「允许」只加进这个任务，「以后都允许」另存进 `folderAccess`，以后再选不弹、新任务不自动带上；只给读取与查找，写入照档位问。） | parity-audit 2026-09-16、2026-09-13；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md)；[03 §界面（2026-10-08）](../architecture/03-mcp-host/spec.md) |
| 提问块 | `AskWidget` | Card + RadioGroup + Button | 2 | 与输入框共用外框、走 `ComposerSlots`；选项 + 跳过 + 「直接回复」；可最小化（塌成一行进度，不等于跳过），切走再回来恢复；中断时显示「未作答」。阶段 2 不做最小化 | interactions.md §3.8；parity-audit 块词汇；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 提问汇总卡 | `AskSummaryCard` | Card | 2 | 答完后在消息流留一张问题 / 所选答案的汇总，跳过项标为无偏好 | parity-audit 2026-09-16；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 轮次结算行 | `TurnSummaryLine` | 自建 | 2 | 一轮结束一行人话：读了 N 个、改了 M 个、有没有对外发送、能不能还原。阶段 2 不写「能不能还原」（2026-10-22 补：[presentation-r1 R5](../features/presentation-r1/spec.md) 已改为读文件、查找、改文件、命令、联网、连接器六类计数，并入子任务，计数全零的轮不出，暂停不出；仍不写「能不能还原」。）（2026-10-29 补：[05 §审批卡、工具行、结算行与「查看本次记录」](../architecture/05-file-bridge/spec.md) 加「删了 N 个文件」一类；这一轮的清单里还有要放回或删除的路径（只有跳过的不算）、快照还在时末尾加「 · 可还原」，点开还原清单（清单按这一轮最近一次记下条目时算），跑过命令或有改动没进快照时写「可还原（不含被排除的文件）」，命令派发前没拍成整树时再加「 · 命令的改动可能无法还原」；任务会话重启或切换后的历史也画结算行。） | parity-audit 2026-09-13；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 失败卡 | `FailureCard` | Card + Button | 2 | Tenon 特有，固定三行且**每行都不能空**：①发生了什么（带步骤号与对象名）②已造成的副作用（哪些已完成并留了快照号、哪些确定没发生）③一行可点动作（去重新授权 / 按原样重跑第 N 步 / 改权限后重跑），没有恢复路径时也要给「复制诊断信息」。四类失败视觉可区分：你停下的＝中性、模型失败＝红、工具失败＝红且指名步骤与对象、被拦截＝琥珀。阶段 2 只做基础三行，各结束码的动作与视觉类见 02 §失败卡与结束原因（2026-10-22 补：[presentation-r1 R9、R10](../features/presentation-r1/spec.md) 已将 ① 的 provider-error 按 errorCode 分句，厂商与模型写显示名，② 按对象聚合、先列五组，其余展开全部；三行都不能空、③ 的动作照旧，卡与内容列同宽。user-rejected 不出失败卡，由拒绝塌行说明这一轮到此为止。） | parity-audit 块词汇；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 拦截回执 | `BlockedNotice` | Alert | 2 | Tenon 特有：被策略拦下的动作也要有可见回执，写清拦了什么、拒绝原因已回传模型、怎么放行（永不放行的只给「查看保护名单」）。阶段 2 没有「从回执放行」。（2026-10-15 补：owner 定沙箱回执不讲机制——不写「拒绝原因已回传模型」这类话，只写拦下了什么、用平常话说为什么、每个按钮放行什么与管多久；全文见 [04 §回执上有什么](../architecture/04-sandbox/spec.md)，4a 实现）（2026-10-22 补：[presentation-r1 R6](../features/presentation-r1/spec.md) 已将旧四码回执改为一行说为什么，不写工具名与「已告诉模型」，protected 按读、写、抓取分句；没有放行入口。带 sandbox 的三段回执与放行按钮已由 04 第 18 步在 `ToolRow` 的 `SandboxNotice` 实现：按成员有无选择，诊断调用也显示；按钮与下方说明写清放行对象、时机、范围与期限，不出「查看保护名单」入口。命令卡的「沙箱不可用，将以你的权限运行」在原因与后果之间；不受限制运行的卡写明这一次能读写所有可访问文件、连任何网站、不会记住，并展示完整命令，按键与焦点照 02 不变。） | parity-audit 块词汇；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |
| 产物卡 | `ArtifactCard` | Card + Button + DropdownMenu（分裂钮） | 5 | 整卡是 toggle（`aria-pressed` = 右栏已打开该产物，同时只允许一张按下）；主区点开右分栏，`⌄` 打开下载子菜单（本机应用打开 / 在访达中显示 / 复制落盘路径 / 历史版本 ›）。文档卡是同结构但没有分裂钮组 | interactions.md §3.6；parity-audit 2026-09-16、块词汇 |
| 内联图像 | `InlineImage` | 自建 + Dialog（灯箱） | 5 | 图像与矢量图直接内联渲染，不做卡片也不开右分栏；右上角悬浮全屏查看与「查看请求 / 响应」 | interactions.md §3.6 |
| 内联产物 | `InlineArtifact` | 自建 iframe | 5 | 内联沙箱 iframe，不开右分栏；壳层不访问其内部 | interactions.md §3.6 |
| 引用角标 | `Citation` | 自建 `sup` + Tooltip | 6 | 句末上标，悬停出来源，点开右面板来源列表；键盘可达 | interactions.md §3.8 |

## §4 页面

对应 `interactions.md §4`。这些页面跟随各自后端能力出现，阶段 0 一行都不做。

| Tenon 名称 | 组件标识 | shadcn/ui 映射 | 阶段 | 行为要点 | 规格 |
|---|---|---|---|---|---|
| 面包屑 | `Breadcrumb` | Breadcrumb | 随能力 | 详情页用面包屑代替标题，末段是当前项且不可点 | interactions.md §1.2、§4.1 |
| 任务模式首页 | `TaskHome` | 自建两段 + `SessionStatusDot` + Button | 随能力 | 两段：进行中（行 = 标题 +「需要你批准 · 刚刚」+ 查看钮，带未读点，点未读点即标已读）与定时任务（行 = 任务名 + 下次运行时间）。段头带「清空活动」，段尾「显示更多」 | interactions.md §4.1；parity-audit §1、2026-09-16 |
| 列表页骨架 | `ListPage` | 自建 + Button + DropdownMenu（分裂钮）+ Input | 随能力 | 大标题 + 副标题 + 右上（搜索 / 排序 ⌄ / 新建 ⌄）；搜索展开为输入框；「新建 ⌄」是分裂钮，菜单两项：对话式创建 / 手动设置 | interactions.md §4.1、§4.2；parity-audit §3 |
| 全部会话页 | `SessionsPage`（行 `SessionsPageRow`，多选条 `SessionsSelectBar`） | 自建整页 + Tabs 式页签 + Button + Input + 复选框 + DropdownMenu | **随 session-basics 段三** | 盖在消息区上（`AppShell` 的 `overlay`，下面的消息区 `inert`，会话照旧挂着、任务照跑）。头一行：左端「返回」（图标按钮，无障碍名「返回」）、大标题「全部会话」、搜索图标、「选择」、主按钮「新对话」；下面「进行中 / 已归档」两个页签；行：标题单行省略、右侧相对时间（`relativeTime`）、未读圆点在时间前，悬停或焦点时时间换成「…」（同侧栏行菜单）。点行换到那个会话并回到消息区，有任务在跑时先过离开确认（选「留在这里」页面原样开着）；点正看着的那一行只是回到消息区。「返回」和 Esc 回到原来的会话（输入框里没发的草稿还在），Esc 一次收一层：菜单、框和页上按钮开着的提示，搜索，多选，都没有才关页；回到会话（返回、Esc、点那一行）都把它读过；关页后焦点回侧栏里正看着的那一行，没有就「查看全部」，再没有输入框。搜索图标展开页签下的一行输入框，边打边筛当前页签的标题（只筛已读到的行，不问主进程）；× 清空收起，焦点在搜索框里按 Esc 同样。「选择」把页签行换成「☐ N 项已选」、一排图标按钮和 ×，每行左侧出复选框，点行只勾选；表头复选框只管可见行；批量是「设为」，删除走同一个确认框；批量做完、退出多选后焦点回「选择」钮（批量删除的答复晚到、确认框已被关掉时不动焦点），批量标记没成功时回到多选、勾选保留。行的「…」菜单比侧栏多一段「选择」：进多选并勾上这一行，已在多选里就加进已勾的。空页签居中一句；列表还没读完时不下「空」的结论：末尾写「正在加载…」，读失败写「会话列表没读出来」和「重试」（从失败那页接着读）。（2026-12-06 补：row-click-focus —— 关页后的焦点去处分开：用指针点页里一行（另一个会话，或正在看的那一行）关页的，焦点落在输入框；「返回」、Esc，或用键盘（焦点在行上按 Enter / 空格）打开一行关页的，照上面回侧栏里正看着的那一行，没有就「查看全部」，再没有输入框。多选里点行只勾选，焦点不动。） | [session-basics §全部会话页](../features/session-basics/spec.md)；[row-click-focus](../features/row-click-focus/spec.md) |
| 定时任务列表 | `ScheduleList` | Card 网格 + Badge + DropdownMenu | 随能力 | 卡片：标题 + 指令截断 + 状态标记 + 来源；hover 出 `⋮`（复用 `ScheduleRowMenu`，已暂停显「恢复」）；页脚一行本机执行说明（应用关闭期间不跑，错过的时间点下次启动补跑一次并标注） | interactions.md §4.1；parity-audit §3 |
| 定时任务表单 | `ScheduleFormDialog` | Dialog + Input + Textarea + Select + DropdownMenu（含单选项） | 随能力 | 创建与编辑同一表单；频率六档默认「手动」，联动出时间 / 星期 / 起始日期；必填标星、必填齐才激活保存；有改动关闭 → 放弃确认；标题行有关闭位。项目内新建时项目锁定为当前项目、不可改 | interactions.md §4.1；parity-audit §3、§4 |
| 定时任务详情 | `ScheduleDetail` | 自建两栏 + Switch + Badge + Button | 随能力 | 左列：启用开关 + 状态 chip + 下次运行时间 + 立即运行 + 运行历史（点历史行进那次运行的会话）。右列三块按序：指令（可展开）/ 频率（整句）/ 一直允许（本任务收拢的常驻规则，逐条可撤销，空态说明运行中授予的批准会出现在这里） | interactions.md §4.1；parity-audit §3 |
| 项目列表 / 详情 | `ProjectList` / `ProjectDetail` | Card 网格 / 自建两栏 + `SidePanel` | 随能力 | 详情页头标题可点即改名 + 描述行；页内输入框带「对话 / 任务」分段（项目页是新起一轮的入口，不属于会话内豁免，选任务时框下显示已锁定的当前项目；2026-10-15 补：分段将由「在文件夹里工作」开关取代，见本表 `ModeSwitch` 一行的同日补记）；右面板四段：说明 / 记忆 / 上下文 / 定时任务，每段自己的新增入口与空态（2026-10-22 补：[presentation-r1 R7、R8](../features/presentation-r1/spec.md) 已确定输入框入口采用「在文件夹里工作」开关与工具行文件夹 chip，项目页随其能力实现时照此承接；项目页本身仍未实现。） | interactions.md §4.2；parity-audit §4 |
| 新建项目模态 | `ProjectCreateDialog` | Dialog + Input + Textarea | 随能力 | 两问句（你在做什么 = 名字 / 你想达成什么 = 描述）+ 创建；卡片描述位显示项目描述 | parity-audit §4 |
| 项目最近行 | `ProjectRecentsRow` | 自建行 + Badge + DropdownMenu | 随能力 | 行上两态标记：未读 / 等你定夺（与侧栏同一套语义）；定时任务派生的会话标来源并链到该任务；hover 出行级 `⋮`，菜单复用 `SessionRowMenu` | parity-audit §4 |
| 项目文本模态 | `ProjectTextDialog` | Dialog + Textarea | 随能力 | 项目说明、项目指令与文本上下文共用一个模态；项目指令要写明叠加在全局指令之上并给跳设置的链接；保存前离开要确认 | interactions.md §4.2；parity-audit §4 |
| 产物列表 | `ArtifactList` | Tabs + Card 网格 + DropdownMenu | 5 | 缩略图卡 + 标题 + 编辑时间，hover 出 `⋮` 与可按图钉；标题是产物标题（可重命名），不是文件名；共享相关的分段本地版不做 | interactions.md §4.3；parity-audit §5 |
| 产物查看器 | `ArtifactViewer` | 自建全屏 + 自建 iframe + Button | 5 | 无侧栏；点标题 = 原地重命名（不是菜单）；内容是跨域 iframe | interactions.md §4.3 |
| 首次引导气泡 | `Coachmark` | Popover（受控） | 5 | 与它要引导的界面同批上线（首个宿主是 `ArtifactViewer`）；只在首次出现，层级低于模态；关掉后不再来 | interactions.md §4.3 |
| 技能 / 连接器 / 插件页 | `CustomizePage` | Tabs + ToggleGroup + DropdownMenu + Table + Card | 随能力 | 一层分段（我的 / 发现）+ 筛选 / 排序 / 添加，工具条随分段变化；我的是单列行列表（名 + 来源 · 描述 + 行菜单），发现页是卡片网格；未连接行给「连接」主按钮 | interactions.md §4.4；parity-audit §6 |
| 详情多页签 | `DetailTabs` | Tabs + ScrollArea | 随能力 | 先进整页详情（面包屑 + 标题 + 元数据行 + 页签），编辑表单收在页签或「编辑」之后；内容页签是文件树 + 说明渲染。连接器页签按工具给「总是允许 / 每次问 / 永不」三态菜单，「永不」旁写「本会话里再调用会被拦下，新会话起不再提供」；声明 requiresUserInteraction 的工具不给「总是允许」，组织要求每次问时总是允许不生效 | interactions.md §4.4；parity-audit §6；[02 §界面范围（2026-09-25）](../architecture/02-agent-loop/spec.md) |

## §5–7 状态、动效、响应式

对应 `interactions.md §5`、`§6`、`§7`。

| Tenon 名称 | 组件标识 | shadcn/ui 映射 | 阶段 | 行为要点 | 规格 |
|---|---|---|---|---|---|
| 动效令牌 | `motion` 令牌组 | 自建（令牌） | **0** | 五档时长（`--t-dur-fast / snap / base / sheet / slow`）与四条缓动写进令牌，组件只引用不写字面量；减动效下把五档统一重写成 `1ms`，不逐个组件写降级分支 | interactions.md §5；tokens.md「dur / ease」 |
| 展开 / 折叠过渡 | `CollapseMotion` | 自建（`Collapsible` 的过渡） | 6 | 列表行与分段展开走 `grid-template-rows` 过渡（不是 max-height 猜值），依赖状态驱动而不是 `transitionend`；减动效下直接切换 | interactions.md §5 |
| 滚动边缘遮罩 | `ScrollEdgeFade` | 自建（滚动容器装饰） | 6 | 长列表与消息流的上下边缘按滚动位置淡入淡出，纯装饰不挡命中区；减动效下保留静态边缘或直接去掉 | interactions.md §5 |
| 原地播报区 | `LiveRegion` | 自建（`role="status"`） | **0** | 复制成功、发送失败、开关变化都在就近的播报区出；阶段 0 只有就近播报，不引入全局通知 | parity-audit 块词汇 |
| 全局通知 | `Toast` | 自建（或底座当时提供的通知组件） | 6 | `--t-z-toast` 的宿主——阶段 0 只立键不做组件。用于离开当前上下文也要知道的事（后台任务完成、定时任务失败）；就近能说清的一律留给 `LiveRegion`，不要两头出 | tokens.md「z」；parity-audit §7 |
| 空态 | `EmptyState` | 自建 + Button | 随宿主 | 插画 + 一句说明 + 一个主动作。**跟着它所属的页面 / 分区同批上线**（页面不能先于自己的空态发布）；阶段 6 再统一过一遍文案与插画 | interactions.md §6 |
| 骨架屏 | `Skeleton` | Skeleton | 6 | 结构与真实内容同形，减动效下不呼吸 | interactions.md §5、§6 |
| 到量提示条 | `QuotaBanner` | Alert + Button | 6 | `ComposerSlots` 里优先级最低的占位者，框外与输入框同宽、紧贴输入框：警示图标 +「接近本周用量上限」+ 文字钮 + ✕（只对本会话生效）；用琥珀不用红，不阻塞输入。同一套槽位复用给连接器未就绪等通知 | interactions.md §6；parity-audit 块词汇、2026-09-16 |
| 破坏性确认 | `DestructiveConfirm` | AlertDialog | 3 | 统一两钮，危险色只给主操作；说明后果（如相关会话会被归档、已写成的常驻规则去向） | interactions.md §6；parity-audit §3 |
| 兜底页 | `FallbackPage` | 自建（无壳层） | 6 | 路由未命中时的居中兜底页：一句说明 + 回首页；不套侧栏与顶栏 | interactions.md §6 |
| 整窗出错界面 | `WindowError`（`main.tsx` 最外层的 `ErrorBoundary`） | 自建（无壳层）+ Button | **随 session-basics 段四** | 顶层渲染出错时整窗换成它，不套侧栏与顶栏：标题「界面出错了」，一句「重新载入会停下正在跑的任务。」和「重新载入」（重载整个窗口），不另弹框。一出现焦点就落到标题（不看原来在哪），一个 Tab 到按钮。顶上留一条 `app-drag` 拖动带（macOS 隐藏了标题栏，侧栏和顶栏不在时靠它拖窗口），按钮在带外 | session-basics §未读、上翻、错误边界 |
| 断点与响应式 | `breakpoints` | 自建（Tailwind 断点） | 6 | 窄屏依次：内容列变窄 → 分段收成图标 → 侧栏撤出、输入框铺满；会话内窄屏把模型与强度移到框下、免责行缩短 | interactions.md §7 |
| 侧栏抽屉 | `SidebarDrawer` | Sheet（Dialog 侧边变体） | 6 | 窄屏点 ☰ 全宽覆盖，比桌面版多一个搜索框；`Esc` 或 ✕ 关 | interactions.md §7 |
| 双语回归基线 | — | 自建（Playwright） | **0** | 中英各截一张壳层截图 + DOM 断言：侧栏导航项与输入框文字不换行、不截断 | spec.md 验收 12 |

## 不映射的部分

- **规格 §8 的开发壳与 §4.5 的设计壳**：按 master-reference §8.5「不做」行，两个壳都不做，这里不给组件。
- **审计里的 C 类**：语音听写与语音模式（工具行不出现麦克风与语音组，画板上写明「不做」而不是静默留空）、套餐购买与「下载应用与扩展」、第三方云盘打开；规格里的设备列表一律换成 `RunLocationSubmenu`，值只有「本机」。
- **云端分享**：分享按钮、协作者头像、公开链接、共享版本这一族，本地版没有对应后端，未排期。
- **2026-09-13 简化作废的界面**：内核机制的可视化（层号、判决顺序、效力矩阵、独立的记录标签页与侧栏入口）不做；过程记录只从会话标题菜单按需打开；沙箱档位不在输入框上暴露，收进设置的「高级」折叠区。
- **深度检索**：按 2026-09-17 补记排在阶段 6，卡片、右面板时间线与来源下钻的组件等画板补齐后再进本表（`ResearchConfirmDialog` 先占位）。

## 2026-10-15 版面工艺补记

按 UX 诊断（D03–D06、P01、P02、P06、C01、N02）补的一轮版面，不改 02、03 spec 已写明的呈现条款（五格可逆性刻度、模型菜单逐行主机、审批卡措辞、对话 / 任务切换、失败卡三行都留给后续的呈现 spec）。（2026-10-22 补：结局已由 [presentation-r1](../features/presentation-r1/spec.md) 逐项落实：五格刻度由 R23 去掉；逐行主机由 R16 只收起官方默认地址内置行的主机，实例与改过地址的行照旧；审批卡措辞由 R11–R13 改了；对话 / 任务切换由 R7 改为开关；失败卡由 R9 换了 ① 与 ② 的写法，三行都不能空照旧。）

- **路径与命令只在 `/` 和空格处折行**：`PathText`（`components/ui/path-text.tsx`，断点规则在 `lib/path-wrap.ts`）。每段名字是一个不可拆的盒子，连字符不再是断点，只有比整行还长的名字才在中间断（`overflow-wrap: anywhere` 兜底）。审批卡对象行仍然完整显示（02 E4），只是换了断法；全仓不再有 `break-all`。
- **消息流的竖向节奏由容器给**：`Thread` 的内容列给 24px（同一轮的相邻助手消息 8px），消息内各块之间 8px；消息、工具行、卡片自己不写外边距。助手消息末尾的空占位（28px）去掉。
- **设置弹窗**：固定 744px 宽、最高 640px，面板自带头、唯一的滚动区（`scrollbar-gutter: stable`）和脚；打开时焦点停在弹窗本身，不落到第一个控件上。分栏由 `lib/settings-sections.ts` 的清单驱动（栏、面板、账号菜单项、`#settings/<id>` 同源）。账号菜单每项都有图标。
- **嵌套弹窗让位**：弹窗上再开弹窗时，下层淡出（`data-nested-dialog-open`），只剩上层压在一层遮罩上；连接器授权框因此不再把表单字段露在上下。
- **侧栏**：项目、产物、定时任务、技能与连接器四行点了没反应，先不画（文案键保留），随各自的页面回来；「查看全部」随全部会话页一起画，页面没有之前同样不画；「还没有对话」只在一个会话都没有时出现，只剩已归档的会话时只留区头「对话与任务」和「查看全部」（`lib/session-list.ts` → `sidebarBody`）。
- **输入框下的两行**：「为什么发不了 / 发送会取消待批操作 / 免责」共用一行，内容换、位置不动。模式切换与文件夹的位置见下一节。
- **被截断的输出**：工具输入输出和卡片里的改动超过一屏高时，底部渐隐，下方一行「展开全部（N 行）」，再点收起（`ClampedPre`，对应 `CommandSubRow` 的「展开全部」）；审批卡的「展开改动」展开后变「收起改动」。滚动区的上下边缘渐隐（顶栏下、输入框上沿、设置面板）。
- **应用菜单**：打包版没有「重新加载」「开发者工具」；「帮助」里两种构建都有「打开日志文件夹」，开发版另留一项灰着的「了解更多」（`src/main/menu-template.ts`）。打不开时弹框写出文件夹的路径。
- **弹窗说明的中文断行**：`DialogDescription` / `AlertDialogDescription` 在 `:lang(zh)` 下 `word-break: keep-all`（兜底 `overflow-wrap: anywhere`），只在标点和空格处换行，仍保持 `text-wrap: balance`；此前 balance 为了两行等长会从词中间拆开（「离⏎开」「使⏎用」）。
- **工具输出里的绝对路径**：输出整体仍是 `wrap-anywhere`，但以 `/` 或 `~/` 开头的词（落盘提示写的那个文件）也走 `PathText`，名字不拆、只在 `/` 后断。
- **侧栏「还没有对话」**用 `text-muted`（在壳层上约 4.8:1），不是禁用色——它是提示，不是不能点的控件；字号与上面的分组标题同为 `micro`、不比标题大，分组标题用 `text-secondary`（约 8.5:1）压住它，两行不再像两条平级的条目。
- **授权框的警示**：句子是界面文案（一行、不截断，03 验收 46），它引用的参数、包名、变量名是内容（`PathText`，可折行），分成两个 span 各守各的规则。

## 2026-10-15 输入框与原生外壳补记

按 UX 诊断（M03、M07、N01、N02）改的一轮，仍不改 02、03 spec 已写明的呈现条款：对话 / 任务切换、文件夹 chip、模型菜单每行的主机、审批卡措辞、五格刻度、失败卡三行都原样保留，等后续的呈现 spec。（2026-10-22 补：结局已由 [presentation-r1](../features/presentation-r1/spec.md) 逐项落实：对话 / 任务切换由 R7 改为开关；文件夹 chip 由 R3、R8 移到工具行开关旁；模型菜单由 R16 只收起官方默认地址内置行的主机，实例与改过地址的行照旧；审批卡措辞由 R11–R13 改了；五格刻度由 R23 去掉；失败卡由 R9 换了 ① 与 ② 的写法，三行都不能空照旧。）

- **输入框是两行框体**（`Composer`）：上面编辑区（整框宽），下面工具行（`composer-tools`，在框内，一行不折）。左簇是 `ComposerLead`（2026-10-15 当时只放 `ModeSwitch`，一个可整体替换的槽位；2026-10-22 已由 presentation-r1 R7、R8 改为开关与文件夹 chip），右簇是（停止钮、）模型 chip 与发送钮。框体用高一层表面（`surface-1`）加 `shadow-sm`。模式切换的选中项除了底色再加一道 `border-default` 描边：框面是 `surface-1`，暗色下 `fill-neutral` 对它只有 1.1:1。
- **文件夹在框下**（02 §界面范围 `FolderChip`「位于输入框下方」）：一度挪进框内工具行（切到任务时框不上移），但 02 写明了位置，按 owner 2026-10-15 的裁决挪回框下，框内放法留给呈现 spec（2026-10-22 补：已由 presentation-r1 R8 做了，文件夹 chip 在工具行开关旁，框下不再留文件夹占位行）。顺序是「框 → 淡字行 → 文件夹行」：淡字行在两种形态下都紧贴框下 8px；对话里也留着文件夹那一行的高度（空着，当作底边留白），切到「任务」时文件夹行填进这块占位，框和淡字行都不动；只在首页留会让第一条消息一发出框就往下掉一行，所以每个对话都留。这一行的每一项至少一个控件高（20px，描边在内），名字不长时有没有文件夹都一样高，加第一个文件夹也不挪框。文件夹名是内容，完整显示，不省略（02 §界面范围：路径完整显示、允许折行）：名字太长或文件夹多时这一行折成两行，框和淡字行随之上移一行；「专用文件夹」「命令在这里运行」是界面文案，各占一个不折行的 span。
- **发送与停止并存**（02 §模型菜单与输入框「停止与发送」）：圆形图标「发送」一直在工具行最右；有 Run 在跑、卡或提问在等、会话可续跑时，方形图标「停止」（`composer-stop`，`chat.stop`）出现在模型 chip 左边，占的是左簇右侧的空位，chip 与发送钮都不挪；发送钮从不卸载，键盘焦点不会丢到 `body`。`Cmd/Ctrl+Enter` 立即发送、`Esc` 停止不变。两钮的无障碍名仍是「发送」「停止」，没有文字。「同一位置按有无输入切换」的单钮做法与 02 这条冲突，2026-10-15 撤回，留给呈现 spec（2026-10-22 补：presentation-r1 开放问题 14 A 决定本轮未做单钮，仍保留两钮；单钮留给 4d，已写进 04 的 4d 清单，届时按第三个例外替换 02「停止与发送」）。
- **框的上下不再跳**：工具行取最高控件的高度；框下只有一行淡字（免责、发送会取消待批操作、发不了的原因共用，内容换、位置和居中对齐都不动，`min-h-4`）；`ComposerSlots` 里「正在连接」条不占位，浮在框上沿，落在「回到最新」胶囊那一行，整行宽（800px 宽、侧栏展开也放得下完整的「正在连接 <显示名>…」，03 验收 46）；胶囊出现（往上翻过）时它抬高一行、落在胶囊上方，仍是整行宽，两者不重叠。它从不省略：句子是界面文案、显示名是内容（02 §界面范围），名字长到一行放不下就向上折行；自带底色，压在消息区淡出的下沿上也读得清（提问 widget 仍在流内，框是贴底的，它出现只压缩消息区）。曾在胶囊出现时退到左半边、长名字省略，与 03 验收 46 冲突，2026-10-15 撤回。
- **模型名**：内置行的第一行与 chip 都是显示名（「Opus 5.5 · 中」，`model.name.*`，行数据多一个 `nameKey`，与 `purposeKey` 同构、不进 `WIRE_MODEL_FIELDS`；这是 01、02 已实现的 `ModelInfo` 与 `provider.list` 行上的新成员，全文在 amending spec [model-display-names](../features/model-display-names/spec.md)，01 与 02 各加了 `Amended by:`）；设置里「新会话默认模型」的下拉用同一个显示名，id 是悬停提示；手填、本机和自定义厂商的行没有显示名，仍写 id。第二行照旧：用途句或行标记，后接目标主机。（2026-10-22 补：presentation-r1 R16、R29 已将官方默认地址内置行的主机收进悬停与确认，实例与改过地址的行照旧在行内写。）智谱两个轻量行的用途句改成真正的用途（原文只是再写一遍型号，新句子对得上 zhipu.ts 里「日常」「快档」的注释）；glm-5.3 的仍是「智谱 GLM-5.3」——「旗舰」这类说法没有出处，不写。
- **macOS 外壳**：`titleBarStyle: 'hiddenInset'`，红绿灯固定在 (20, 15)，侧栏一直到窗口顶，品牌行与顶栏是拖动区（`app-drag`，里面的按钮 `no-drag`）；弹窗、遮罩、菜单、提示在 portal 里，排在拖动区之后，各自 `no-drag`（Electron 按文档顺序叠拖动区，不看谁在上面，矮窗口里设置弹窗的顶边落在这条带内）；品牌行左留 72px、侧栏折起时顶栏左留 80px 给红绿灯（`mac:` 变体，只在 `<html data-platform="darwin">` 下生效，平台由预加载给）。Windows 与 Linux 不变：原生边框、没有拖动区、没有留白。全屏时红绿灯收起，这一小块留白没去掉。
- **顶栏标题**：用户给会话改过名时是改后的名字（列表那一行的标题）；没改过名时是当前会话第一条用户消息的首句（`lib/session-title.ts`，`Intl.Segmenter`），整句不截，一行放不下由顶栏 CSS 省略，悬停提示与无障碍名都是整句（代码里不拼省略号，00 §国际化「标点写在目录里」）；没有会话（还没发出第一条消息）时顶栏是空的；窗口里不再单独写「Tenon」（2026-12-06 起侧栏头部行不写产品名，名字只在窗口标题与应用菜单里）。提问的作答不算消息（`Turn.answering`）。恢复的会话只读到尾部 200 行，第一条消息不在其中时，标题取最早读到的那条。
- **类名合并认识 Tenon 的字号**（`lib/utils.ts` 的 `cn`）：默认的合并器把 `text-ui-sm`、`text-micro` 当成颜色，和 `text-*` 颜色类相遇时丢掉其一——小号主按钮（审批卡「允许」等）丢了白字、工具输出丢了 12px。组件一律从 `@/lib/utils` 引 `cn`，renderer 里直接 `import 'cn'` 由 oxlint 拦下。
- **Markdown 表格一个框**：Streamdown 给表格外面又套了一层描边加底色的框，压平，只留表格自己那层圆角描边（theme.css `table-wrapper`）。
- **动效走令牌**：动作条淡入 `dur-snap ＋ ease-snap`，回复的逐字淡入同一对，工具行的箭头显隐 `dur-fast ＋ ease-snap`（hover 那一对），思考块的 chevron 与工具行详情的展开 `dur-base ＋ ease-in-out`，工具行的流光 `dur-slow ＋ ease-in-out`（循环类）；「思考中」的 chevron 与状态行的点用 `animate-ebb`（`dur-slow ＋ ease-in-out`），只给图形用：标签文字放在它上面，低谷时 muted 字对底面不到 2:1，所以「思考中 · N 秒」几个字不动；减动效时五档 `--t-dur-*` 改成 1ms，过渡与展开自然停下；只有时长改成 1ms 反而频闪的循环动画（`animate-ebb`、工具行流光，流光还要把文字填充还回去）和不是令牌的逐字错开延迟，在 theme.css 末尾整条关掉；组件里不再各写 `motion-reduce` 分支。theme.css 里自定义的工具类、关键帧和变体用 Tenon 自己的名字（`edge-mask-*`、`ebb`、`overflow-hint`、`ctl-h-*`、`mac`），每个都在 uxkit 里数过命中，见 tokens.md「自查」。

## 待呈现 spec 替换的条款（2026-10-22 已替换）

下面两条已于 2026-10-22 由 [presentation-r1 R1、R2](../features/presentation-r1/spec.md) 写入 `Replaces:`，00 原文行末的指针与顶部 `Clauses replaced by:` 已同步。[spec-driven-dev](../spec-driven-dev.md) 的「替换表现层条款」（2026-10-15 owner 确认）已在 `dev`，不再等待 PR #45。这一节保留原文与实施经过，替换后的条款见 presentation-r1。

| 条款 | 原文 | 本分支的做法 | 呈现 spec 要写的 |
|---|---|---|---|
| [00 §UI 最小集](../architecture/00-foundation/spec.md)「设计令牌」 | 「值用 §8.1 临时皮肤」 | 2026-10-15 换成中性临时种子，现行值在 [tokens.md](./tokens.md)「2026-10-15 临时换装记录」；只在主参考 §8.1 加了注记，00 没有指针 | 2026-10-22 已由 presentation-r1 R1 替换为「值见 docs/ux/tokens.md 的临时种子」；00 行末指针与顶部 `Clauses replaced by:` 已加 |
| [00 §国际化](../architecture/00-foundation/spec.md)「英文更长」（「阶段 0 覆盖侧栏导航项与 Composer」）与验收 12 的证据（[00 plan](../architecture/00-foundation/plan.md)「第 1–4、7、11、12 步完成交接」里「阶段 0 有意不放的入口」一条；「第 14 步：验收记录」第 12 行） | 00 的条款没要求画这四行，主参考 §8.5 写这些页面「跟随各自后端能力出现」；00 plan 记的决定是项目、产物、定时任务、技能与连接器四行留作无动作的占位行，让双语回归从第一天覆盖它们的文案，验收 12 的证据是「侧栏 5 个导航行」 | 四行不画，`shell-i18n.spec.ts` 的 `NAV_ITEM_COUNT` 由 5 改为 1，`sidebar.projects/artifacts/scheduled/customize` 四个键退出回归（键保留）；00 plan 已加 2026-10-15 注记 | 2026-10-22 已由 presentation-r1 R2 替换：每一行随自己的页面回来时，重新计入 `NAV_ITEM_COUNT`、回到双语回归；00 行末指针与顶部 `Clauses replaced by:` 已加 |

## 修订

- 2026-12-06 · §1「品牌行」一行：去掉侧栏顶上的产品名，只留收起按钮；「查看全部」与会话行同色（原为次要色）；§3「用户消息」一行：气泡字号与助手正文一致 · owner 2026-12-06 走查时「这个tenon 去掉」「查看全部偏灰」「文字大小不一致」 · 本 PR
- 2026-12-06 · §3「用户消息」「思考块」「单工具回执行」与「动效走令牌」四处按独立评审改：长消息只有键盘焦点落进被折住的那一截才展开，思考块正文不逐字淡入，流光、展开、箭头显隐与逐字淡入的时长曲线改走令牌配对（展开约 0.24 秒） · 聊天打磨第 1 批评审 · 本 PR
- 2026-12-06 · §2「输入框」、§1「会话行」、§4「全部会话页」三行各补一句：用指针点开一行会话（侧栏，或全部会话页里的行，页随之关掉）后键盘焦点落在输入框；用键盘（回车、空格）打开的照旧；「返回」、Esc 关页与离开确认的「留在这里」不变 · row-click-focus（lite，2026-12-06 ready） · 本 PR
- 2026-12-06 · §3「会话流」「用户消息」「正文排版」「代码块」「思考块」「会话状态行」「单工具回执行」七行各补一段：回复流式淡入，等待话术轮换与已等秒数，工具行流光、过去式与悬停箭头，用户长消息与思考块折叠，思考块按 Markdown 排、满 60 秒写分秒，代码块与表格不限高，「回到最新」改成浮钮，列宽 768px · 聊天打磨第 1 批后半 · 本 PR
- 2026-12-06 · §2「输入框」一行补自增高上限（360px 与窗口一半取小）、按住 `Enter` 只发一次、画出来时取焦点；§3 加「空对话」一行（时段问候与三条起手话，点一条只填框不发送） · 聊天打磨第 1 批，owner 已在可点原型上认可 · 本 PR
- 2026-12-06 · §1 加「会话分组」「会话行」「会话菜单与单键」「改名框」「删除确认框」五行，`NavGroupHeader`、`PinnedGroup`、`SessionStatusDot`、`SessionRowMenu`、`ListSelectionBar`、`TopBar`、`ThreadTitleMenu` 各加一句补记；§3 加「上翻提示」「消息区出错界面」；§4「全部会话页」补行菜单「选择」与列表末尾的读取状态；§5–7 加「整窗出错界面」；版面工艺补记「侧栏」一条的区头名照代码改为「对话与任务」并补「查看全部」 · session-basics plan 第 6 步文档同步 · 本 PR
- 2026-12-05 · §4「全部会话页」一行：Esc 先给页上按钮开着的提示；返回与 Esc 回到会话也读；晚到的批量删除答复不动焦点 · session-basics 段三评审第 2 轮 · 本 PR
- 2026-12-05 · §4「全部会话页」一行加出口：左端「返回」按钮与 Esc 的次序、关页和批量后的焦点去处；owner 2026-12-05 点名同意（见 session-basics decisions「owner 原话」） · session-basics 段三评审第 1 轮 · 本 PR
- 2026-12-05 · §4 页面加「全部会话页」一行：盖在消息区上的整页，页签、相对时间、空状态、搜标题、多选与批量；侧栏「查看全部」打开它 · session-basics 段三 · 本 PR
- 2026-12-04 · 侧栏、顶栏标题两行：侧栏的 `lib/sidebar-chats.ts` 改指 `lib/session-list.ts` → `sidebarGroups`（该文件已随 session-basics 段二删除），「查看全部」随全部会话页一起画；顶栏标题写明改过名时取列表那一行的标题、没改过名仍是整句 · session-basics 段二评审第 1 轮 · 本 PR
- 2026-11-28 · 应用菜单一行：「帮助」加「打开日志文件夹」，打包版也有「帮助」 · error-logs 验收 12、19 · 本 PR
- 2026-10-23 · 正文排版 Markdown 一行：图片不渲染、链接只放三种协议、挂 CJK 插件 · 回答渲染收紧与中文加粗修复（ux-01、ux-02），按普通修复处理 · 本 PR
