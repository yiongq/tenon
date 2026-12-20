# session-basics · log

## 评审 · 2026-12-04 · 审过 408537a

结论：不通过（阻断 0、主要 9、次要 17）。逐条处置如下，修在 0cd1619；复审见 plan 1.3。
范围：spec、plan、decisions、evidence，连同 00、01、02 被增补的各节与 overview 的信任边界；角度是对照 spec、安全、状态和时序；draft spec，没有生产代码。
突变：无（审 spec）。
原文：私有笔记（另记）。

- [major] 主要 1 · 三项 agent 自定落在决策卡必须出卡的范围：子会话级联删除、专用文件夹移废纸篓、不开 secure_delete 却写「永久删除」 · 证据：docs/spec-driven-dev.md「模块：决策卡」第 1、3 类；01 §SQLite 实现约束 开了 WAL，01 §删除语义 自己写了 WAL 会留字节 · 已修 0cd1619（级联并进 D6 的 A，owner 定；专用文件夹出 D7，owner 定 A「总是留着」；残留出 D9，owner 定「删时抹干净」，spec 改为开 secure_delete 并截断 WAL，验收 4 扫哨兵字节）
- [major] 主要 2 · `readSessionMeta` 没有上限，放宽了 01 §不变量 第 16 条 · 证据：01 §不变量 第 16 条「端口上没有无界读取」；spec §kernel 原签名 · 已修 0cd1619（1..1000 个 id，超了抛 `TapeReadLimitError`，验收 2 加一例；`rootSessionIds` 同）
- [major] 主要 3 · `deleteSession` 级联是改已合入方法的语义，页头写成了增补 · 证据：`mailbox.ts` → `removalTurn` 注释「the child's Tape outlives the root's facts」；`ofLiveTree`；核心细则 4 · 已修 0cd1619（页头与「需要你」写成改动并点名；§kernel 写明在同一个 `removalTurn` 里先收口子卡片、再删子会话、最后删根，多事务中途失败时根还在、可重删，`ofLiveTree` 为清空会话保留）
- [major] 主要 4 · 认根没有可用接口，`rootSessionOf` 是内部闭包 · 证据：`packages/kernel/src/session/service.ts` → `constructSessionService` · 已修 0cd1619（`SessionService` 增 `rootSessionIds(ids)`，列进对 02 的增补）
- [major] 主要 5 · 「删干净」与「目录删不掉只记日志、没人补删」矛盾 · 证据：`session-removal.ts` 注释「nothing sweeps it later」；02 §大响应落盘「删目录失败不在启动时清扫」 · 已修 0cd1619（每次删除后与每次启动清扫没有 head 的 UUID 目录，写成对 02 §大响应落盘 的改动；已不存在的 id 再删算 `deleted`；验收 4）
- [major] 主要 6 · 验收 19 要 `chat.stop` 恰好 1 次，可删除在主进程里直接 abort，不经这条路由 · 证据：`createSessionRemoval` 里 `runs?.abort({ rootSessionId }, 'user-stop')`；`e2e-routes.ts` 数的是路由到达 · 已修 0cd1619（改为窗口收到那个 Run 恰好一条 `user-stopped` 收尾、`chat.stop` 0 次、不弹离开确认；另加空闲时删正在看的会话）
- [major] 主要 7 · 整窗出错时离开确认框也在出错的界面里，规矩 8 做不到 · 证据：`LeaveRunDialog` 挂在 `App.tsx` 里；02 §停止与退出 的 `watchOwner` 重载时不弹框 · 已修 0cd1619（整窗出错界面先写一句「重新载入会停下正在跑的任务。」，不另弹框；规矩 8、对 02 的增补、验收 30 一致）
- [major] 主要 8 · 验收 29、30 在 node 环境的单测里做不出来 · 证据：`apps/desktop/vitest.config.ts` 的 `environment: 'node'`；评审探针在 React 19.3.0 下 `renderToStaticMarkup` 不经错误边界 · 已修 0cd1619（改 e2e，接缝 `TENON_E2E_RENDER_THROW` 只在非安装版生效、经 `additionalArguments` 递给渲染端；E9）
- [major] 主要 9 · 列表重读合并没写规则、没有验收，晚到的旧页会把删掉的行并回来 · 证据：spec §渲染端 数据一段；`listRootSessions` 多次 await 的时序 · 已修 0cd1619（`lib/session-list.ts` → `mergePage` 的规则写进 spec；新验收 33）
- [建议] 次要 1 · decisions 记的总参考改动与 diff 不符 · 已修 0cd1619
- [建议] 次要 2 · 页头漏了 02 §界面范围 · 已修 0cd1619（页头与 02 的 `Changed by` 都补上，另补 §大响应落盘）
- [建议] 次要 3 · 时间格式重造了 `relativeTime`，且「昨天」「前天」没写 · 已修 0cd1619（复用，验收 21 写明 1 天、2 天）
- [建议] 次要 4 · `session.mark` 置顶与归档同时出现、已归档时置顶的语义没写 · 已修 0cd1619（合约拒收两者同为 true；表上 CHECK；批量是「设为」）
- [建议] 次要 5 · 验收 3 里「再删一次不报错」「盘上」说法不清 · 已修 0cd1619（已不存在的 id 算 `deleted`；「盘上」改为快照与落盘目录）
- [建议] 次要 6 · `firstText` 按 UTF-16 截会拆开代理对 · 已修 0cd1619（照 02 §大响应落盘 的切法，验收 1 加一例）
- [建议] 次要 7 · 游标做法没写；P3 的退路和「不由事实推出」冲突 · 已修 0cd1619（游标写进 §kernel；退路改为投影加列、升 `PROJECTION_VERSION`；「在定 D5 之前跑 P3」不适用，D5 已由 owner 定）
- [建议] 次要 8 · 全部会话页开着时未读怎么判没写 · 已修 0cd1619（算没在看，验收 26 加一例）
- [建议] 次要 9 · 错误边界接住的错误会记两行 · 已修 0cd1619（`createRoot` 设 `onCaughtError` 记一行，边界自己不打）
- [建议] 次要 10 · 删掉的 id 能被后来的发送重建，并接管留下的专用文件夹 · 已修 0cd1619（主进程记本次运行删过的 id，发送类请求拒收；验收 3）
- [建议] 次要 11 · 删除不清排队与 held · 已修 0cd1619（`DesktopQueue.dropRoot`；草稿是组件状态，会话卸下就没了）
- [建议] 次要 12 · 删除可能一直卡住，框能不能关没写 · 已修 0cd1619（「取消」换成「关闭」，关了后台接着删；验收 18）
- [建议] 次要 13 · 移进废纸篓的专用文件夹可能正被别的会话当工作区用 · 不修：D7 定了 A，删除不再移动专用文件夹，这个情形不存在
- [建议] 次要 14 · 「被攻破的渲染端可以直接删」举错了先例 · 已修 0cd1619（改为 `mcp.delete`、`customVendor.delete`，写明要更严就走主进程原生确认框、另开一份）
- [建议] 次要 15 · 长会话的顶栏默认标题和侧栏可能不一样 · 已修 0cd1619（顶栏取列表行的标题，验收 12 加一例）
- [建议] 次要 16 · 从列表点开能续跑的会话会直接续跑，正文和验收没提 · 已修 0cd1619（写进代价、对 02 §离开会话 的增补、验收 8 与走查；是 02 现有规矩，不出卡，在「需要你」里请 owner 留意）
- [建议] 次要 17 · 若干正文行为没有验收守 · 已修 0cd1619（闸进验收 17，子会话 id 进 13，空闲时删进 19，「正在删除…」进 18，页内圆点与「新对话」进 20，批量分批进 24，折叠初始展开进 6，两处 200 相等进 1）

## 更正 · 2026-12-04 · 第 1 轮记录

第 1 轮记录里有两处说过头。log 只往后追加，原行不改，在这里更正：
- 主要 1 那行写残留「出 D9，owner 定『删时抹干净』，spec 改为开 secure_delete 并截断 WAL，验收 4 扫哨兵字节」，读起来像删干净已经做到。实际那个做法抹不掉编辑、撤回、页分裂留下的旧副本（P2：150 个布局里 70 个有残留），第 2 轮评审判「修歪了」，改法见下面第 2 轮记录的第一条。
- 主要 2 那行末尾的「`rootSessionIds` 同」只对签名成立（写了 1..1000 的上限），当时没有用例守。6cbff88 给验收 1 加了一例：`rootSessionIds` 只回已有的根会话，给 1001 个 id 抛 `TapeReadLimitError`。

## 评审 · 2026-12-04 · 审过 f4a43d7

结论：不通过（第 1 轮 26 条：已修 24、修歪了 1、不修 1 且理由成立；回归 5，主要 1、次要 4）。逐条处置如下，修在 6cbff88；第 3 轮见 plan 1.5。
范围：第 2 轮，只判第 1 轮每条的处置和修复带来的回归，不重新全量找；连同探针 P2、P3 的实测结果。
突变：无（审 spec）。
原文：私有笔记（另记）。

- [major] 修歪了 · 第 1 轮主要 1 的 D9 部分：只在删除时开 `secure_delete`，抹不掉编辑、撤回、页分裂时留在页空隙里的旧副本；01 的增补允许 checkpoint 被挡时补做，规矩 4 和定级表却写成无条件 · 证据：评审探针删后主库仍有一份分裂前的旧副本；P2 在 150 个随机布局里 70 个有残留；spec §对 01 的增补 与规矩 4 的原文 · 已修 6cbff88（owner 重选 D9「平时就一直开着」：连接打开就设 `secure_delete = ON`，老库升 3 时跑一次 `VACUUM`，删后 TRUNCATE 那一句 `busy_timeout` 设 0、被挡当场返回并在之后补做；新增对 01 §SQLite 实现约束 的增补；规矩 4 与定级表改按 checkpoint 成功的时点；验收 4 加了编辑、撤回、页分裂、关着 `secure_delete` 的对照组，以及被挡、老库两例；索引页里留下的会话 id 写进不防什么）
- [major] 回归 1 · 孤儿目录清扫直接删 `snapshots/<id>/`，绕过快照宿主，可能和宿主的 `initialize` 交错，宿主内存里的状态留着 · 证据：`apps/desktop/src/main/host/snapshots.ts` → `DesktopSnapshots.initialize`、`DesktopSnapshots.removeSession`；05 的 D30 把这个目录交给宿主删 · 已修 6cbff88（`snapshots/` 下的孤儿调 `host.snapshots.removeSession(id)`，启动那次在宿主 `ready` 之后、不挡启动恢复的闸；`tool-output/` 照旧直接删；规则写进对 00 §本地持久化布局 的增补，那是 05 这条规则所在的节，05 不进 Changes；验收 4 数 `removeSession` 的调用）
- [建议] 回归 2 · 级联要删「之前各 incarnation 留下的」子会话，怎么查没写，按现有端口每删一个根要翻一遍全部会话 · 证据：`TapeStore` 没有按父会话查的入口；P3 一遍热 0.55 秒、冷 2.9 秒，批量 200 个外推约 110 秒 · 已修 6cbff88（新增 `SessionService.childSessionsOf`，一次 `session.delete` 请求只翻一遍；`deleteSession` 多可选参数 `children`，并上根当前的 `session/parent_link`；资源预算写了上界与冷热判据；验收 3 数调用；列表不加投影列，认根改读 2 行，理由记在 evidence P3）
- [建议] 回归 3 · 级联会改坏 `subagent-run.test.ts` 的 delete 一例，plan 没记「测试改动」 · 证据：`packages/kernel/test/loop/subagent-run.test.ts` 的 `closes the child card its tree waits on when the root is cleared or deleted (%s)`，注释写子会话的 Tape 比根活得久 · 已修 6cbff88（plan 2.2 记了「测试改动：文件、用例、为什么」）
- [建议] 回归 4 · 测试接缝什么时候抛、重载后会不会再抛没写；验收 29 要「出错时有 Run 在跑」只能靠碰巧 · 证据：spec 原句「在下一次渲染时抛一次」；`additionalArguments` 重载后还在 · 已修 6cbff88（`window` 载入后就抛，`message` 在收到某个 Run 的第一段助手文字后抛；触发后一直抛到边界接住才撤，接住时记进 `sessionStorage`，同一窗口重载后不再触发；React 并发渲染出错会同步重试一次，E9 补了出处；验收 29 配扣住不放的假回复并写明操作顺序，验收 30 断言重载后不再抛；preload 多暴露的字段点了名）
- [建议] 回归 5 · D5、D6 记的原话是「都按推荐」，不合 decisions 自己「选错难退的卡逐张一行」的规矩 · 证据：decisions.md 页首；D5、D6 的「选错难退吗」都是「较难」 · 已修 6cbff88（如实记成 owner 一起说的「都按推荐」，不替 owner 补原话；plan「需要你」第 2 条请 owner 批 ready 时逐张点名）
- [建议] 附带三处（评审标了不计数）：`rootSessionIds` 没有用例、`mergePage`「正在删的不并回」没有用例、preload 要多暴露的字段没点名 · 已修 6cbff88（验收 1、33 各加一例；字段名 `e2eRenderThrow`）

## 可测性试译 · 2026-12-04 · 审过 6cbff88

派一个没参与起草的子 agent 只读 spec.md，把 33 条验收和 11 条规矩翻成骨架，交回 50 条「要靠猜」。改了 spec 的，和本条记录在同一个提交里。
- 验收 1 · 第 200 个单位是代理对前半时留几个 · 改了 spec（§kernel：退一位，得 199）
- 验收 1 · 首条 user 没有 text 块时 `firstText` 是什么 · 改了 spec（为 null）
- 验收 1 · kernel 那份 200 叫什么、在哪 · 改了 spec（`session/service.ts` 导出 `FIRST_TEXT_MAX`，测试比它和合约常量）
- 验收 1 · 「清空前留下的子会话」怎么造 · 改了 spec（根 `resetSession` 之前起的）
- 验收 2、规矩 2 · 别的租户怎么造 · 不改：照 01 验收 4 现成的做法，spec 已指过去
- 验收 2 · 重建投影用什么触发 · 改了 spec（`rebuildProjections`）
- 验收 3、规矩 4 · 「投影、游标」指哪几张表 · 改了 spec（规矩 4 写明三张投影表与 `projection_cursor`）
- 验收 3 · 待批列表、排队、held 从哪读 · 改了 spec（`listPendingRoots`、`DesktopQueue` 的排队与 held）
- 验收 3、19 · `user-stop` 与 `user-stopped` 的关系、在哪看 · 改了 spec（验收 3 数停 Run 的调用和它的原因；验收 19 原文看的是窗口收到的收尾事件）
- 验收 3 · `chat.send` 被拒的形状 · 改了 spec（规矩 9：拒法同删除进行中的 `refuseWhileRemoving`）
- 验收 3、4、25 · 故障怎么注入 · 不改：spec 规定结果，注入手段（包一层抛错的 store、删不掉的目录）由测试作者定
- 验收 3 · 「子会话按空显示」看哪 · 改了 spec（子会话 id 读消息为空）
- 验收 3 · 「翻表之后、停 Run 之前起子会话」的时点怎么卡 · 不改：测试作者包住 `childSessionsOf`，在它返回后写子会话的开头和根的 `parent_link`
- 验收 3 · `children` 是空数组算不算传 · 改了 spec（算传，不再翻）
- 验收 4 · 改写、撤回是什么操作 · 改了 spec（追加新修订、追加 `message/retracted`）
- 验收 4 · 关着 `secure_delete` 的连接怎么来 · 改了 spec（测试包住驱动拿到连接，设回 OFF）
- 验收 4 · 哨兵「一段」的单位 · 改了 spec（互不相同的令牌串，按整串扫）
- 验收 4 · 「记一行」记到哪；「1 秒内返回」指谁 · 改了 spec（`SqliteTapeStoreOptions` 只增可选的 `log`；`deleteSession` 1 秒内 resolve）
- 验收 4 · 老库夹具怎么造、`VACUUM` 怎么数 · 改了 spec（迁移 2 时期的 store 写好的库文件，连同生成脚本入库；包住驱动数）
- 验收 4 · `deletePreview` 两个数的口径 · 改了 spec（§合约 加一条定义）
- 验收 5 · 标题长度按什么单位、规整前还是后 · 改了 spec（UTF-16 单位，按规整前的原文）
- 验收 6 · 只剩已归档的会话时侧栏写什么 · 改了 spec（两组都不出，只有「查看全部」）
- 验收 6 · 后面某页读失败怎么显示、重试读哪 · 改了 spec（已显示的照旧，从失败那页接着读）
- 验收 6、7 · 折叠重启后是回到展开还是恢复 · 改了 spec（一页里改成「重启后回到展开」，和 §侧栏 一致）
- 验收 7、20、24 · 没有文字的元素怎么定位 · 不改：test id、aria 标签由实现定，spec 只规定看得见什么
- 验收 6、9、23、24、26、33 · `lib/` 纯函数的形状 · 改了一处（`mergePage` 写明参数）；其余不改：内部函数的形状由实现和测试作者定，验收规定的是行为
- 验收 8、18、19、规矩 8 · 「暂停」「进行中」含不含等批准的 · 改了 spec（规矩 8：还没收尾的才算，等批准的已以 paused 收尾）
- 验收 8、16 · 「能续跑的会话」的夹具 · 不改：02 §启动恢复与发送防护 已定义能续跑（`recover` 回的 resumable），夹具照它造
- 验收 9 · 已归档且未读的行、顶栏已置顶时换不换字 · 改了 spec（三种菜单换法一样）
- 验收 10 · 大写、Shift、已归档行按 P、顶栏菜单开着、多选模式 · 改了 spec（§行菜单与快捷键 与验收 10）
- 验收 11、12、23 · 默认标题「第一句」的切法 · 不改：沿用现成的 `lib/session-title.ts`，期望值用它算
- 验收 11 · 预填什么、「没改」怎么比 · 改了 spec（预填显示的标题；规整后与显示的相同，或本来就是默认标题且结果为空，算没改）
- 验收 13 · 控制字符、空白的范围 · 改了 spec（Unicode Cc 类；JS 正则 `\s`）
- 验收 14 · 「不再置顶」在哪看 · 改了 spec（`session.list` 里 `pinnedAt` 为 null）
- 验收 18、25、27 · 过渡态怎么停住 · 不改：e2e 用现成手段（扣住不放的假回复、路由接缝）让它停住，属测试手段；要加新接缝时在 plan 记一行
- 验收 21 · 边界取值 · 改了 spec（按经过的毫秒向下取整；6 天 23 小时写「6 天前」，7 天整写月日，即 `relativeTime` 现有的分档）
- 验收 22 · 「页签空」指什么 · 改了 spec（这个页签没有会话，不看搜索词）
- 验收 23、规矩 10 · 「IPC 0 次」和后台读页冲突 · 改了 spec（等全部页读完再筛）
- 验收 24 · 半选时点表头、「可见行」的范围 · 改了 spec（半选时点 → 全勾；可见行是已读到且合搜索词的）
- 验收 25 · 部分失败后的勾选与按钮、预览要不要分批 · 改了 spec（按钮回到「删除」，再点只删没删掉的；预览分批，`withFolder` 相加、`running` 取或）
- 验收 26 · 焦点信号、等批准的事件名、已读时还发不发 · 改了 spec（等批准是 `endReason` 为 paused 的 done；已读的不重复发）；焦点信号不改：渲染端的实现细节
- 验收 27 · 「原来最上面那条」、「条」的单位 · 改了 spec（读之前视口里最上面那条；`session.messages` 的行）
- 验收 29 · `renderer.error` 从哪读、基线是什么 · 改了 spec（应用日志里比触发前多一行）
- 验收 31 · 新文案的键名清单 · 不改：键名由实现定，两份对齐由 `i18n:check` 守，文案清单在 decisions「新文案」
- 验收 17 · 「不应答」等多久算 · 不改：照 02 启动恢复闸现有用例的做法（放开前 pending、放开后应答）
- 验收 33 · 本地改动的时刻、`mergePage` 的输入 · 改了 spec（用户操作就地改的那一刻；`mergePage(rows, page, { startedAt, deleting, deleted })`）
- 规矩 3 · 「同一事务」怎么用测试守 · 不改：怎么造交错由测试作者定，可观察的结果（不存在的会话回 null、没有孤行）已在验收 2
- 规矩 4 · 「消息文字」的范围 · 改了 spec（写进库的文字：消息、工具参数与结果、改过的标题）
- 规矩 5 · 「不碰」的判据 · 改了 spec（目录和文件都在、内容不变；作废文件夹授权不算碰）
- 规矩 9 · 「发送类请求」指哪些、删失败的 id 算不算 · 改了 spec（`refuseWhileRemoving` 现在拦的那些；只记删成功的）

## 评审 · 2026-12-04 · 审过 6539ecb

结论：通过（第 3 轮，终轮；评审原文：要判的 9 条全部已修，没修 0、修歪了 0；回归 8 条都是次要，没有主要以上）。逐条处置如下，修在 287b43c；之后不再评审，改动只收紧、澄清、改正，没加新机制。
范围：第 2 轮的 6 条与没计数的 3 处，以及第 2 轮修复和可测性修订带来的回归。
突变：无（审 spec）。
原文：私有笔记（另记）。

- [建议] N1 · 验收 3 写「store 抛错时快照与落盘目录都不动」，和删除后清扫打架：根那步失败时，已删子会话没有 head，它们的落盘目录会被扫掉（第 2 轮漏看） · 证据：验收 3 原文；spec §主进程 每次 `session.delete` 之后都清扫 · 已修 287b43c（改成根和还有 head 的子会话的目录不动，已删掉的子会话的落盘目录由随后的清扫删掉，是预期）
- [建议] N2 · 验收 4 的对照组写和删都关着 `secure_delete`，被删的行本身就不清零，有没有编辑、撤回、页分裂都扫得到，证明不了夹具 · 证据：评审探针不分裂、不改写也照样残留 · 已修 287b43c（对照组改成写时关、删时开，即原 D9 的做法，只有旧副本会这样残留）
- [建议] N3 · `VACUUM` 失败后「之后的删除照样抹干净」说过头：升级前写入的旧副本只有 `VACUUM` 抹得掉；剩余空间写成一个库大小也不对 · 证据：第 2 轮探针「写时关、删时开」删后仍有旧副本；VACUUM 先拷进临时库再经 WAL 写回 · 已修 287b43c（spec 的不防什么、对 01 §SQLite 实现约束 的增补、一页的代价、decisions 的 D9 与自定都改准，剩余空间写最多两个库大小；不重试保持不变，每次打开重试要新机制，这一份不做，列进 plan「需要你」第 4 条请 owner 知情）
- [建议] N4 · `rootSessionOf` 从 8 行改 2 行改了 02 §启动恢复与发送防护 写明的读法，对 02 的改动条没写 · 证据：02 那一节的「读法」原文是 `limit: 8`，`approval.list` 用同一读法 · 已修 287b43c（改动条和页头 Changes 都补上，`approval.list` 跟着改；仍在 9 处之内）
- [建议] N5 · 批里靠后的根要轮到它才标删除中，翻表后新起子会话再被清空会漏删；`childSessionsOf` 的翻页法没写 · 证据：spec §主进程 原文「根会话逐个走 `SessionRemoval.delete`」；端口游标是严格小于 · 已修 287b43c（请求开头就把整批根记进 `createSessionRemoval` 现有的删除中计数，只是提前时机，不是新机制；`childSessionsOf` 游标同 `listRootSessions`；验收 3 加一例，批里靠后的根轮到之前发送被拒）
- [建议] N6 · plan「需要你：」那一行是空的，README 索引和 `--status` 看不到 owner 的待办 · 证据：`.sdd/spec-check.py` → `Plan.field` 只读同一行 · 已修 287b43c（那一行写了摘要，编号细节在下面；跑过 `--index` 与 `--status`，两处都显示了）
- [建议] N7 · P3 的判据是看过数据后改的，evidence 却写成第 2 轮评审要求的 · 证据：第 2 轮报告的修法只有一次请求翻一遍或投影加列，没提冷热两档 · 已修 287b43c（evidence 与 decisions 改成 agent 看过实测后自定，可推翻；plan「需要你」第 5 条写明全读冷启动从 1 秒放宽到 3 秒、第一页冷 ≤ 300 毫秒）
- [建议] N8 · 验收 23「等全部页读完再筛」和 §渲染端、decisions「读完前搜索只含已读到的」打架（可测性修订引入） · 证据：三处原文 · 已修 287b43c（统一成先筛已读到的；验收 23 改为打字筛选本身不发 IPC，后台读页的不算；可测性试译里验收 23 那条的处置随之作废）
测试作者提交：d0799d3

## 实现 · 2026-12-04 · 段 1（2.2–2.4）

测试改动：packages/kernel/test/loop/subagent-run.test.ts · 「reset / delete 后子 agent 的待批行」删除那一支 · 删除改成级联，子会话的 Tape 随根一起删掉，不再有行可关；改成断言子 Tape 为空、没有 head、`answer` 回 `not-found`，清空那一支不变（lead 点名要改的）。
测试改动：apps/desktop/test/tape/sqlite-store.test.ts · schema 版本、迁移阶梯、表清单三处 · 迁移 3 加了 `session_meta` 表，版本 3，阶梯 `[1,2,3]`（lead 点名要改的）。
测试改动：scripts/check-tape-schema.test.mjs · 夹具与阶梯用例 · 登记了第 3 条迁移后，夹具只传两条迁移就缺第 3 条的文件；夹具补上第三条，配对清单加 `[3, 'session_meta']`，「缺登记」那例改成 `[first]` 报迁移 2 和 3 缺、版本号用 `{...third, version: 4}`（lead 没点名，是登记第 3 条的直接后果）。
测试改动：packages/contracts/test/registry.test.ts · `ROUTE_CHANNELS` 的完整清单 · 加五条 `session.*`（lead 点名要改的）。
测试改动：packages/kernel/test/loop/subagent-run.test.ts · 同一用例的 expect 写法 · 上一条初稿用 `if` 分支会被 oxlint 的 `vitest(no-conditional-expect)` 拒，改成用 `action` 选期望值的单条 expect，断言内容不变。
测试改动：apps/desktop/test/session-basics-delete.test.ts · 「根的 store 抛错时…」一例 · `familyOf` 里根被清空后没有消息，而 `session.list` 只出有消息的根，断言「根还在、列得出来」不会成立；这一例在删除前给根补一条清空后的用户消息（同 cascade 测试的家族），断言不变。
测试改动：apps/desktop/test/support/fixtures/sessions-v2.db · 迁移 2 到 3 的升级用例所用夹具 · 没改：spec-check 的 tamper 把读不出文本的二进制文件当成「被删」误报；文件在测试作者提交 d0799d3 之后一个字节没动（`git diff d0799d3 HEAD -- apps/desktop/test/support/fixtures/` 为空）。

## 实现 · 2026-12-04 · 段 1 评审第 1 轮之后

测试改动：apps/desktop/test/support/session-basics.ts · `routeRig` · 它原来自己拼「已删的根」「删除中或已删」「清扫」，和 `index.ts` 各写一份，测试碰不到 `index.ts` 的那份（评审主要 4）；现在两边都用 `createSessionDeletion`（b7b9588），断言不变。
测试改动：apps/desktop/test/session-basics-sweep.test.ts · 新加「tool-output 的孤儿目录删不掉」一例，带 `it.skipIf(process.getuid?.() === 0)` · 它靠一个打不开的子目录让 `rm` 失败，root 不受权限限制，会一直删成功；不是为了让红的变绿，普通用户下照常跑（本地与 CI 都是），也没有改弱已有用例（0d602ad）。

## 评审 · 2026-12-04 · 审过 7fc4fd2

结论：不通过（实现评审第 1 轮：阻断 0、主要 4、次要 4 并入建议、建议 3）。逐条处置如下；每处先单独提交只含测试的提交（在现有代码上红，本来就对的代码则在改坏它的突变上红），再提交修复，提交号写在各条里；复审见 plan。
范围：段一的实现（验收 1–5、13、17 的代码与测试），全量，heavy；新上下文子 agent（Opus）只读评审，读了 spec、decisions、plan 步骤 2、diff 4224e48..7fc4fd2、段一的测试和 AGENTS.md。
突变：38 个，相关测试首跑存活 8 个，全量也全部存活；修后 7 个有了会变红的用例，逐个打回去验过：翻页停止条件 `<` 改 `<=`、去掉传给 `removal.delete` 的 `children`、去掉已删的根的发送拒绝、去掉启动清扫、去掉「已归档的行跳过置顶」、响应里的 `title` 换回 `.max(200)`、满页也给 `next`（后一个即评审里的那一个，评审内部编号的 M1、M38、M19、M20、M27、M29、M5）。另 1 个是等价突变：不删翻表找到的子会话的 tool-output 目录，同一个请求末尾的清扫会把它们删掉（子会话已经没有 head），清扫失败则下次启动再删，仍满足规矩 4，没有行为可观察，所以不补用例。登记 3 个（下面的 M1–M3，评审内部编号的 M1、M38、M6）。
原文：私有笔记（另记）。

- [major] 清扫把草稿会话（选了文件夹、还没发送、没有 head）当孤儿，删任何会话都会经 `removeSession` 扫掉它的 `snapshots/<id>` 和快照宿主里的状态，和第一次发送撞上时第一轮没有快照 · 证据：复现在 `apps/desktop/test/session-basics-draft-sweep.test.ts`（真 `DesktopSnapshots`，`setWorkspace` 之后对另一个会话 `session.delete`，目录被删）；spec §主进程原句「孤儿没有 head，列表和路由都碰不到它」对草稿不成立 · 已修 eb1d895（lead 裁定这是收紧，不交 owner；先 6a35f2b 单独提交复现；孤儿改为没有 head、且本次运行里宿主没为它配过工作区，启动时从盘上认出来的目录仍扫；spec 与验收 4 的清扫一条已改，修订记录在 52a7d6f）
- [major] 内部按 1000 行翻页的边界没测：只读第一页也全绿，会话过 1000 个后列表不全，翻表也漏掉更早的根的子会话 · 证据：翻页停止条件 `<` 改成 `<=` 后相关测试与全量都存活 · 已修 3147c1c（1010 个会话，同一时刻的 8 个跨过第 1000 行，两种 store、四种 limit 列全；最老的根带陈旧子会话、其后 520 个更新的根各带一个子会话，翻表与不带列表的删除都找得到；改回 `<=` 变红）
- [major] 「一次请求只翻一遍」的计数经 service 代理，kernel 内部的翻表绕过了它，不传 `children` 也全绿 · 证据：把 `removal.delete(id, children.get(id) ?? [])` 改成 `removal.delete(id)` 后全量存活 · 已修 1632d51（在 store 端口数 `listSessions`，1、3、5 个根的一次 `session.delete` 都恰好翻一遍；去掉传 `children` 变红）
- [major] `index.ts` 的接线（已删的根拒绝发送、启动时清扫）没有测试碰得到 · 证据：去掉 `deletedRoots` 的检查、去掉启动时的清扫，全量都存活 · 已修 b7b9588（1128b01 先加用例；这几行状态收进 `session-removal.ts` 的 `createSessionDeletion`，`index.ts` 与 `routeRig` 共用，两个突变各变红）
- [建议] `session.rename`、`session.mark` 答的 `activeAt` 取自 head，会和列表对不上；这是评审的「次要 1」 · 证据：探针 P2，列表是 1000，rename 答 5000（一条不动投影的待批权限请求在其后） · 已修 327781b（e5c89d4 先加用例；改成走列表自己的取数路径 `listRootSessions`，两处同一来源，没给端口加按 id 的读；撤掉 kernel 里没人再用的 `firstTextOf` 导出）
- [建议] 标题长度按 UTF-16 数是对的，但 spec §合约「（zod 的 `max`）」没改也没记修订，响应一侧的 `title`、`firstText` 没有表情用例；评审的「次要 2」 · 证据：把列表项的 `title` 换回 `.max(200)`，全量存活 · 已修 52a7d6f（spec 括号改正，修订记录一行；142d3d3 在响应一侧加 101 个表情的用例，`title` 与 `firstText` 各换回 `.max` 都变红）
- [建议] `session.mark` 遇到已归档的行跳过置顶（自定）没有测试；评审的「次要 3」 · 证据：去掉 `markPatch` 里这个条件，全量存活 · 已修 e0a4c31（一批里夹一个已归档的行，`pinned: true` 之后它原样返回、其余置顶，改坏变红）
- [建议] 「列表恰好读满一页时 `next` 为 null」（自定）没有测试；评审的「次要 4」 · 证据：读满一页也给 `next`，全量存活 · 已修 b96bed2（4 个会话 limit 2，后面还有没消息的根和子会话，最后一页 `next` 为 null，两种 store；改坏变红）
- [建议] kernel 的 `deleteSession(root, children)` 不核对传进来的 `children` 属于这个根 · 无证据 · 不修：唯一的调用方传的是翻表结果，够不着；以后有别的调用方再加核对
- [建议] 清扫测试没有 `tool-output/` 的 `rm` 失败（记一行、下次再删）的用例 · 证据：无，只是缺口 · 已修 0d602ad（一个带打不开的子目录的孤儿，记一行、下一个照扫、之后一次成功；失败抛出去变红；root 下跳过）
- [建议] 老库一次性 `VACUUM` 失败（记一行、不重试，spec 写明）没有用例 · 证据：无，只是缺口 · 已修 e4d55dd（让驱动的 `VACUUM` 抛错：打开成功、一行日志、再打开不再试；去掉捕获、或失败后把版本退回去，各变红）

### 突变 M1 · session-basics 验收 1 · 门禁 test

文件：packages/kernel/src/session/listing.ts
原文：
```
if (page.length < MAX_READ_LIMIT || last === undefined) return
```
改成：
```
if (page.length <= MAX_READ_LIMIT || last === undefined) return
```

### 突变 M2 · session-basics 验收 3 · 门禁 test

文件：apps/desktop/src/main/session.ts
原文：
```
await removal.delete(id, children.get(id) ?? [])
```
改成：
```
await removal.delete(id)
```

### 突变 M3 · session-basics 验收 3 · 门禁 test

文件：packages/kernel/src/session/service.ts
原文：
```
for (const child of new Set([...scanned, ...linked])) {
```
改成：
```
for (const child of new Set([...scanned])) {
```

## 评审 · 2026-12-04 · 审过 0dbea67

结论：不通过（实现评审第 2 轮，复审：第 1 轮 11 条里已修 9、不修照录 1、处置不成立 1，另有修复带来的退化 1）。不通过只因主要 1 的处置，现已补上 owner 点名同意的原话；这一轮之后又改了代码（退化的修复和一条日志文案），所以按规矩不在这里改成通过，终轮（第 3 轮）由评审者对最终代码提交判，记录另写。处置如下。
范围：增量，只看 7fc4fd2..0dbea67；新上下文子 agent（Opus）只读，读了第 1 轮的发现、修复的 diff、log.md 的处置清单、docs/spec-driven-dev.md §4「改动两条路」和 spec「防谁和怎么定级」。评审指出处置清单没带风险清单：每处修复的新风险与边界这样补记，修草稿判据的 eb1d895 只多问宿主一句，边界是「配过工作区」，起草中的会话都在其内，宿主从盘上认出来的目录不在其内；b7b9588 只是把几行状态挪进工厂；327781b 的代价是目标行离 head 时间远时多读几页（decisions 已记）。
突变：重放第 1 轮存活的 8 个，7 个现在变红（翻页停止条件、去掉传 `children`、满页给 `next`、已归档行置顶、响应 `title` 换回 `.max`，以及挪进 `createSessionDeletion` 的去掉已删拒绝与去掉启动清扫），1 个仍等价（理由同第 1 轮记录）；登记块 M1–M3 在 0dbea67 上手工重放都变红；另打 5 个检查修复自己的用例（草稿判据、真孤儿仍扫、删后清扫、VACUUM 失败、tool-output 删失败），都变红。第 2 轮之后的改动：退化的复现在现有代码上两种 store 都红，修后变绿；`--mutants` 在 72e2b0c 上重跑结果见 plan 交接。
原文：私有笔记（另记）。

- [major] 清扫把草稿会话当孤儿（第 1 轮主要 1） · 证据：第 1 轮探针 P1；eb1d895 后复现不再成立，草稿判据和「盘上认出来的照样扫」两处改坏都变红；第 1 轮记录里这条写的「lead 裁定为收紧，不交 owner」不成立，修法给 `DesktopSnapshots` 新增了接口 `isConfigured`，按 docs/spec-driven-dev.md §4 不算收紧，要 owner 点名 · 已修 eb1d895（owner 2026-12-04 对话里经提问点名同意，原话「同意 session-basics 加 isConfigured（推荐）」，已记进 spec 修订记录与 decisions 的 owner 原话，提交 7416134；代码没再动）
- [major] 内部 1000 行翻页没测（第 1 轮主要 2） · 证据：`sessionRows` 的 `<` 改 `<=` 存活 · 已修 3147c1c
- [major] 「一次请求只翻一遍」计数空心（第 1 轮主要 3） · 证据：不传 `children` 存活 · 已修 1632d51
- [major] `index.ts` 的接线没测（第 1 轮主要 4） · 证据：去掉已删的根拒绝、去掉启动清扫都存活 · 已修 b7b9588
- [建议] rename、mark 的 `activeAt` 和列表对不上（第 1 轮次要 1） · 证据：探针 P2 · 已修 327781b
- [建议] 长度按 UTF-16 数，spec 括号没改（第 1 轮次要 2） · 证据：列表项 `title` 换回 `.max` 存活 · 已修 52a7d6f、142d3d3
- [建议] 已归档行跳过置顶没测（第 1 轮次要 3） · 证据：去掉条件存活 · 已修 e0a4c31
- [建议] 恰好满页 `next` 为 null 没测（第 1 轮次要 4） · 证据：读满一页也给 `next` 存活 · 已修 b96bed2
- [建议] kernel `deleteSession` 不核对 `children` 属于这个根 · 无证据 · 不修：唯一调用方传的是翻表结果（评审判理由属实）
- [建议] tool-output 删失败没有用例 · 无证据 · 已修 0d602ad
- [建议] 老库 VACUUM 失败没有用例 · 无证据 · 已修 e4d55dd
- [建议] 修复引入的退化：head 低于列表行时（后追加的事实时间戳更早，比如时钟回拨），rename、mark 答的 `firstText` 变成 null · 证据：根会话 2000 有用户消息，再追加一条 1999 的待批权限请求，list 答「hello there」，rename、mark 答 null；在 7fc4fd2 上答「hello there」（两种 store） · 已修 4ced910（e1a4050 先加用例，两种 store 在原代码上都红；走完列表没找到、但有消息的会话，`firstText` 按首条消息取，`activeAt` 仍是 head 的时间，只作参考）
- [建议] `index.ts` 里传 `removing`、`deleted`、`sweep` 的三处仍没有测试碰得到 · 无证据 · 不修：纯传参，每个接收方（租约拒绝、`refuseWhileRemoving`、路由）各有自己的测试；要守它只能在 `index.ts` 的源文本上写断言，比它守的三行更脆，或者等段二的 e2e（删后发送被拒、重启后孤儿目录不在）自然覆盖
- [建议] `rowsOf` 每步读一页最多 1000 行摘要，最坏约是读完列表的 4 倍摘要行 · 无证据 · 不修：spec 没给 rename、mark 定预算，常见情形走一步就找到；`ROWS_STEP` 提到 200 会让常见情形每次多读 150 行的首句，是拿常见换最坏；已写进 plan 的 Open，段二真慢再改
- [建议] `createSessionRemoval` 的 `delete` 里日志仍写「nothing sweeps it later」，有了清扫已不对 · 无证据 · 已修 72e2b0c（只改文案：下次清扫再试）

## 评审 · 2026-12-04 · 审过 72e2b0c
结论：通过    评审：实现评审第 3 轮（终轮复审），增量：只看 0dbea67..e1ef86c；新上下文子 agent（Opus）只读，读了第 2 轮的发现和处置、修复的 diff（e1a4050、4ced910、72e2b0c、7416134）、docs/spec-driven-dev.md §4「改动两条路」；owner 原话出处是对话，评审照录，没有独立核对
突变：登记的 M1–M3 在 72e2b0c 上手工重放都变红（沙箱里不能建临时 worktree；plan 交接记了沙箱外 --mutants 三个全杀死）；另打 1 个检查退化的修复：没找到的那一支改回答 firstText null，两种 store 的新用例都变红；第 2 轮退化的复现探针原样重跑，已不复现
发现：
- [major] 清扫把草稿会话当孤儿（第 1 轮主要 1；第 2 轮判处置不成立：没问 owner） · 证据：第 1 轮探针 P1；草稿判据、「盘上认出来的照样扫」两处改坏都变红 · 已修 eb1d895（owner 点名同意新增 isConfigured，原话「同意 session-basics 加 isConfigured（推荐）」，记进 spec 修订记录与 decisions，提交 7416134）
- [建议] 修复引入的退化：head 低于列表行时，rename、mark 答的 firstText 变成 null · 证据：第 2 轮探针 r2-P3 · 已修 4ced910（e1a4050 先加用例，两种 store 在原代码上都红）
- [建议] index.ts 里传 removing、deleted、sweep 的三处没有测试碰得到 · 无证据 · 不修：纯传参，各接收方有自己的测试，段二 e2e 可补（评审判理由成立）
- [建议] rowsOf 最坏约是读完列表的 4 倍摘要行 · 无证据 · 不修：spec 没给 rename、mark 定预算，常见情形走一步就找到，提到 200 是拿常见换最坏；已进 plan 的 Open（评审判理由成立）
单点核对：7416134 · 只改 spec 修订记录、decisions 自定和 owner 原话清单、plan，内容与本记录主要 1 的处置一致，代码没动 · 通过

测试作者提交：037bfbb

## 实现 · 2026-12-04 · 段 2（3.2–3.4）

测试改动：apps/desktop/test/renderer-sidebar-chats.test.ts · 两例（有会话与没会话时侧栏那一节出不出「还没有对话」）· 删除，连同 `lib/sidebar-chats.ts` 一起：那条规则靠 `hasChats` 这个布尔判断，列表上线后侧栏按列表的 `status` 与有没有行来画，`hasChats` 不再存在；新规则由测试作者的 session-basics-sidebar.test.ts（验收 6）与 session-basics-copy.test.ts 守，断言没有改弱（lead 点名要改的）。
测试改动：apps/desktop/test/support/fixtures/session-list.db · 段二多会话夹具 · 没改：spec-check 的 tamper 把读不出文本的二进制文件当成「被删」误报（同段 1 的 sessions-v2.db）；文件在测试作者提交 037bfbb 之后一个字节没动（`git diff 037bfbb HEAD -- apps/desktop/test/support/fixtures/` 为空）。
没改的现有测试：apps/desktop/e2e/ux-craft.spec.ts 那例「有会话后侧栏这一节不出字」、apps/desktop/e2e/session-restore.spec.ts 的 `sidebar-chats-empty` 计数 0、apps/desktop/test/renderer-restore-components.test.ts 对 `thread-title-menu` 的源码检查，都读过：列表为空、读失败、读取中三种状态仍画 `sidebar-section` 标题，有会话后两组自己有名字、标题与空提示都不画，所以断言不用动；顶栏 ▾ 没加 `useState`，也没新增 `dropdown-menu` 导出，源码检查照旧。
实现验证：没启动 Electron。渲染端在草稿目录（不入仓库）里用无头 Chromium 和一个 `window.tenon` 桩、十条夹具式会话走了两遍：分组与折叠、行省略与悬停名、圆点与「…」互让、菜单三段与单键、带修饰键不触发、改名框与顶栏原地改名（Esc 还原）、归档与取消归档、删除框的文案与焦点与可关、删正在看的开空白会话、删失败重开框、未读的标记时机（含用户自己停止不算）、有任务在跑时切会话的离开框、事件与窗口回到前台的刷新；控制台无报错。e2e 的真机结果以 CI 为准。

## 实现 · 2026-12-04 · 段 2 评审第 1 轮之后

测试改动：apps/desktop/e2e/helpers/sessions.ts、apps/desktop/e2e/session-basics-delete.spec.ts · `holdRoute` 与验收 18 那一例 · 原先放行前 poll `session.delete` 的计数，计数在被扣住的处理函数里、放行后才加，永远等不到（CI 红）；现在 `holdRoute` 的包装在 `await gate` 之前记「已到达」（新导出 `heldRouteArrived`），放行前 poll 它，放行后仍断言计数恰好 1，「关框时请求已经发出」的原意保住（00b86ba）。
测试改动：apps/desktop/e2e/helpers/sessions.ts · `openRowMenu`、`openTopBarMenu` · 开头多等「上一个菜单已经没了」：渐隐中的旧菜单也满足 `toBeVisible`，紧接着的按键落在按钮上、新菜单还没拿到焦点（CI 验收 10 的遮罩那次）；只加等待，断言没动（f104c2d）。
测试改动：apps/desktop/e2e/session-basics-sidebar.spec.ts · 验收 7 · `sidebar-view-all` 的断言由 `toHaveText('查看全部')` 改为 `toHaveCount(0)`：components.md「点了没反应，先不画」，段三的页面接上之前不画（cdb01ea）。
测试改动：apps/desktop/e2e/session-basics-sidebar.spec.ts、apps/desktop/e2e/session-basics-actions.spec.ts · 验收 7、8、10、12 · 只加断言，不弱化：行的无障碍名与描述、`aria-keyshortcuts`（6a2dcfe）；切换、归档、顶栏改名收尾后焦点在哪（f104c2d）。
测试改动：apps/desktop/test/session-basics-dialog-flow.test.ts · 删除本轮自己加的这个文件（af0d018）· 它为遮罩 bug 的第一个猜想（对话框没关完就卸载）写了用例，无头 Chromium 里复现后证明猜想不对（真正的根因是菜单开得晚、键落在行上，见评审记录），文件随猜想一起撤掉；不是已有的测试，没有改弱任何已有断言（f104c2d）。
测试改动：apps/desktop/test/support/session-basics-ui.ts · `Press` 加可选的 `repeat`，新增 `shortcutKeysOf` · 给按住不放和 `aria-keyshortcuts` 两处新用例用，已有的适配函数与断言没动（6a2dcfe）。
新加的测试文件：apps/desktop/test/session-basics-focus.test.ts（下一行落点）、apps/desktop/test/session-basics-topbar-title.test.ts（顶栏标题整句）；apps/desktop/test/session-basics-list-ops.test.ts 与 session-basics-menu.test.ts、session-basics-sidebar.test.ts 各加用例，都没动已有的。
实现验证：没启动 Electron。遮罩 bug 在草稿目录（不入仓库）的无头 Chromium + `window.tenon` 桩里按 e2e 的那串按键重放了 15 遍（CPU 限速 1 倍与 4 倍），修前复现、修后不再出现；三处焦点各走了两遍（限速 1 倍与 4 倍）；行的无障碍名与描述也在那里读过。e2e 的真机结果以 CI 为准。

## 评审 · 2026-12-04 · 审过 ea0297d

结论：不通过（实现评审第 1 轮，全量，heavy：阻断 0、主要 2、次要 10、建议 5；另有 CI 的 e2e 红 3 条：顶栏标题、验收 18 两条评审预判到，验收 10 的遮罩那条没预判到）。逐条处置如下；每处先单独提交只含测试的提交（单测在现有代码上红，本来就对的代码则在改坏它的突变上红），再提交修复，提交号写在各条里；e2e 只能在 CI 上跑，改动都另在无头 Chromium 桩里重放过；复审见 plan。
范围：段二的实现（验收 6–12、14–16、18、19、26、31、33 的代码与测试），全量；新上下文子 agent（Opus）只读评审，读了 spec、decisions（段二 12 条自定）、plan 步骤 3、docs/ux/components.md、diff 87e8d8b..ea0297d、段二的单测与 e2e 和 AGENTS.md；e2e 不在本地跑，按代码预判。另加 PR #122 草稿的 CI 结果：ci、sandbox-macos 过，e2e 306 过 3 红。
突变：40 个，全在 lib/session-list.ts、lib/session-menu.ts、lib/unread.ts、runtime/session-list.ts；首跑存活 12 个：6 个等价，6 个真存活且全量也绿。等价的：M6（`>=` 改 `>`，只差同一毫秒，spec 没定归哪边）、M9（本地行里没有删除中或已删的 id，`remove` 已先移出）、M13（已归档行的菜单与 P 都到不了置顶）、M36（gone 的行不在界面上，调用方给不出它的 id）、M37（只有开发模式 StrictMode 的二次挂载会调两次 `start`）、M41（现有调用方不会并发进 `#readRest`）。真存活的 6 个（M20、M28、M29、M31、M39、M40）都补了用例并逐个打回去验过变红（08c73c6），登记进 `--mutants`（下面六块）。组件没出突变：没有单测碰得到，只有 e2e。
原文：私有笔记（另记）。

- [major] 顶栏默认标题改取列表行后，超 200 个 UTF-16 单位的首句被截短，composer-frame 的「a long first sentence … kept whole in its name」会红，CI 上果然红 · 证据：spec §渲染端「顶栏也取列表这一行的」；`TopBar.tsx` → `SessionTitle` 用 `rowTitle(row)`；探针 410 字符的句子得到 199 字符的标题；components.md「整句不截」 · 已修 8e66a3f（b3e0b1a 先加用例，现有代码上红：保留实现过的「整句不截」，不改那条 e2e；改过名的取行的标题，没改过名的取已载入消息的整句、已载入的是另一句时才用行的默认标题；改名后顶栏立刻变；输入框预填与「没改」的比较也按显示出来的整句、截到 200 单位；spec §渲染端改一句、修订记录一行，decisions 加一条，components.md 同步）
- [major] 验收 18 的 e2e 在 `release()` 之前 poll `session.delete` 的计数，放行前恒为 0，用例必红，CI 上红 · 证据：`session-basics-delete.spec.ts` 那一例的 poll 在 `release()` 上一行；`e2e-routes.ts` → `e2eRouteSeam` 在处理函数里计数；`holdRoute` 先 `await gate` 再调 original · 已修 00b86ba（测试作者的错，实现不动；`holdRoute` 记「已到达」，放行前 poll 它，放行后断言计数恰好 1；测试改动已记）
- [major] CI e2e 验收 10：键开的对话框关掉之后，`data-base-ui-inert` 的遮罩还留在页面上，盖住输入框，点输入框 30 秒超时 · 来源：CI e2e（PR #122 草稿），评审没预判到 · 证据：Base UI 点行上的「…」之后过一会儿才真的打开菜单，这段空当里按 R、D，键落在行上，行先开了框，菜单随后又开在框上；两层各有一层遮罩，Esc 只关一层，另一层遮罩留下；无头 Chromium 桩里按 e2e 的串重放可复现 · 已修 8466608（菜单在框开着时不开（`SessionUi.boxOpen`）；「…」或行上的单键经菜单自己的 `press` 走，菜单开着就和菜单里的键一样先关菜单；「…」按钮自己接一份 `onKeyDown` 并拦住冒泡，免得 Base UI 的触发钮再吃一次；修后 15 次重放不再出现。没有单测：jsdom 驱动不了 Base UI 的开合时序，由 e2e 验收 10 守，f104c2d 里 e2e 辅助的等待（上一个菜单渐隐完再开下一个）也是同一处；第一个猜想「对话框卸载太早」被重放证伪，已撤）
- [建议] runtime 的两处竞态守卫没有测试：重读中再请求重读会被吞，确认改名不重新盖章会让在途页把标题闪回 · 证据：突变 M29（`while (this.#again)` 改 `while (false)`）、M31（`#confirm` 去掉 `changedAt`）全量存活 · 已修 08c73c6（`createSessionList` 加两例，各在对应突变上变红）
- [建议] 已未读的会话 Run 收尾再标一次、加载中也能 `refresh`，两处守卫没有单测 · 证据：突变 M20、M28 存活 · 已修 08c73c6（各补一例，各在突变上变红）
- [建议] 删除预览跨批的 `withFolder` 相加、`running` 取或没有测试 · 证据：突变 M39、M40 存活 · 已修 08c73c6（450 个 id 分三批，各答不同的两个值，断言相加与取或，各在突变上变红）
- [建议] 切换会话（侧栏随 key 重挂）、按 A 归档、顶栏原地改名结束三处焦点掉到 body · 证据：`App.tsx` 的 `SnapshotProvider key` 包着 `AppShell`；归档后行被移出；`TitleInput` 收尾不还焦点 · 已修 1daa334（f104c2d 先加用例：落点的纯函数 `neighborOf`、`visibleOrder` 在没有模块时红，三处落点的 e2e 断言；切换后新的当前行取焦点，A 归档落到下一行、没有则上一行、再没有则第一个组名，置顶跟着行进另一组，顶栏改名回车或 Esc 收尾回到标题、失焦保存不拉回；DOM 上的部分只有 e2e 守，桩里走了两遍；spec §行菜单与快捷键写明，修订记录一行，decisions 一条）
- [建议] 行的无障碍名带上「未读」「更多操作」 · 证据：`SessionRow.tsx` 的 `role="link"` 按内容算名 · 已修 845363a（6a2dcfe 先加 e2e 断言：`aria-labelledby` 指向标题，未读用 `aria-describedby`）；链接里嵌着按钮（axe 的 nested-interactive）不修：要把「…」挪出链接，是结构改动，记进总参考「以后再说」，段三做全部会话页的行时一并定
- [建议] 禁用的「查看全部」点了没反应，和 components.md「点了没反应，先不画」冲突 · 证据：`Sidebar.tsx` 的 `sidebar-view-all` 带 `disabled` · 已修 fccc2ce（cdb01ea 先把 e2e 断言改成「没有」；`sidebarGroups` 的 `viewAll` 照算，段三随页面一起画；两组都没有行时侧栏写「还没有对话」；spec §侧栏一句、修订记录一行，decisions 第 156 行改写，components.md 同步；评审说的「交 owner」不需要：这是照既有 UX 规矩收紧，没放宽）
- [建议] 两条 lead 澄清改了 spec 字面却没改原文、没记修订：用户停的 Run 不标未读（验收 26）、删除失败重开已关的框 · 证据：`lib/unread.ts` → `unreadAction`；`App.tsx` → `confirmDelete` · 已修 b5ff319（§未读与验收 26 加「用户自己点『停止任务』停下的不算」，§改名、归档、删除一句改成「框已被关掉的重新打开并写同一句」，各记一行修订；两处都是只收紧，不用 owner 点名）。另：decisions 段二的自定是 12 条（评审数得对，派活时说 11 条是数错），本轮改 1 条、加 4 条
- [建议] 标题上限写死 200，没用 `SESSION_TITLE_MAX` · 证据：`RenameDialog.tsx` 的 `TITLE_MAX = 200`；`TitleInput` 的 `maxLength={200}` · 已修 8e66a3f（两处都用合约常量；顶栏的 `titleDraft` 也按它截）
- [建议] components.md 侧栏一条仍引用已删的 `lib/sidebar-chats.ts` · 已修 b5ff319（改指 `lib/session-list.ts` → `sidebarGroups`，文末「修订」记一行）
- [建议] 验收 6 的「两组初始都展开」与加载、失败两种文案没有测试断言画在屏幕上 · 已修 845363a 一半（6a2dcfe 先加用例：初始折叠态抽成 `INITIAL_FOLDED`，单测它）；加载、失败两种文案的 e2e 不修：这两句是 `t()` 直出、由 `copy:check` 与 `i18n:check` 守，状态由单测守，要断言屏幕上有没有得在 e2e 里扣住 `session.list` 或注入失败，Electron 不能在本地跑，加了没法验，留给段三通盘的列表 e2e
- [建议] 菜单项与行没有 `aria-keyshortcuts` · 已修 845363a（6a2dcfe 先加：`shortcutKeys` 纯函数的单测与行上的 e2e 断言）
- [建议] 按住键 `event.repeat` 会来回切 · 已修 845363a（6a2dcfe 先加用例，现有代码上红；焦点会跟着归档的行走，按住 A 会一路归档下去，所以更要紧；spec 写明，decisions 一条）
- [建议] `App` 订阅整个列表快照，每次变化整棵树重渲染 · 无证据 · 不修：草稿没丢（评审核对过），只是开销，列表大了再看
- [建议] 多窗口时别的窗口删的行会留着；改名、标记失败时静默回滚；`menuItems('page')` 的 `select` 段在段二是空段 · 无证据 · 不修：前两条已记进总参考「以后再说」（b5ff319），第三条段三补上「选择」时一并有文案

### 突变 M20 · session-basics 验收 26 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/unread.ts
原文：
```
if (seen || view.unread.has(event.sessionId)) return null
```
改成：
```
if (seen) return null
```

### 突变 M28 · session-basics 验收 6 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-list.ts
原文：
```
if (this.#snapshot.status !== 'ready') return Promise.resolve()
```
改成：
```
if (false) return Promise.resolve()
```

### 突变 M29 · session-basics 验收 33 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-list.ts
原文：
```
} while (this.#again)
```
改成：
```
} while (false)
```

### 突变 M31 · session-basics 验收 33 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-list.ts
原文：
```
rows.set(item.sessionId, { ...item, changedAt: at })
```
改成：
```
rows.set(item.sessionId, { ...item })
```

### 突变 M39 · session-basics 验收 25 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-list.ts
原文：
```
running ||= result.data.running
```
改成：
```
running = result.data.running
```

### 突变 M40 · session-basics 验收 25 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-list.ts
原文：
```
withFolder += result.data.withFolder
```
改成：
```
withFolder = result.data.withFolder
```

## 实现 · 2026-12-05 · 段 2 评审第 2 轮之后

测试改动：apps/desktop/e2e/helpers/sessions.ts、apps/desktop/e2e/session-basics-sidebar.spec.ts · 验收 8 的 `approval.resume` 基线 · 原先切到 CUR 之后立刻读计数当基线，CUR 那一次 resume 要等 `open()` 的五个读答完才发，晚于高亮，会漏进后面「恰好 1 次」的差里；现在 `quietRouteCalls` 等计数连续两次读到同一个值再当基线；只改基线的读法，「恰好 1 次」与之后再等 300ms 的断言都没动（4b8afec）。
测试改动：apps/desktop/test/support/session-basics-ui.ts · 新增 `bodyOf`、`SidebarBody`（给验收 6 的 `sidebarBody` 用例），已有的适配函数与断言没动（b86bf90）。
新加的测试：apps/desktop/test/session-basics-boxes.test.ts（失败的删除不重开已关的框、离开确认算开着的框）；apps/desktop/test/session-basics-topbar-title.test.ts 加一组（短首句、整段在首句内的、改名为被截的整句、`titleDraft` 的代理对）；apps/desktop/test/session-basics-sidebar.test.ts 加验收 6 一例；e2e 三处各加一例（session-basics-actions.spec.ts 的「…」空当按键、session-basics-sidebar.spec.ts 的 Cmd+N 叠层、session-basics-archive.spec.ts 的最后一行归档）。都没动已有的断言，没有删任何已有测试。
实现验证：没启动 Electron。草稿目录（不入仓库）的无头 Chromium 桩里重放：删除失败时框已关（菜单开着不被打断、焦点不动、侧栏出提示、「关闭」能收）、框还开着（框里写，不出提示）、改名框开着时失败（不叠、输入不丢）、框开着时 `chat.new` 不接、没框时接；「…」点后立刻 `dispatchEvent('keydown', r|d)`，CPU 限速 1 倍与 4 倍都只剩一层、Esc 后无遮罩、输入框点得到，并把 N10（去掉菜单的 `boxOpen` 守卫）打上再重放，变红；逐个归档到最后一行，焦点落在「新对话」。有 Run 在跑时菜单被离开确认关掉那一条桩里没有 Run 可造，只有 e2e 守。e2e 的真机结果以 CI 为准。

## 评审 · 2026-12-05 · 审过 8e8a000

结论：不通过（实现评审第 2 轮，复审，增量 ea0297d..8e8a000：阻断 0、主要 2、建议 6；其中主要 1 是 CI e2e 红，评审没预判到）。逐条处置如下；每处先单独提交只含测试的提交（单测在现有代码上红；只能 e2e 验的另说），再提交修复，提交号写在各条里；e2e 只能在 CI 上跑，改动都另在无头 Chromium 桩里重放过；终轮复审见 plan。
范围：第 1 轮 17 条的处置与修复本身（读了 log.md 的处置清单、修复的 diff、spec 的 5 行修订、decisions、components.md，并核对点名的 5 项）；新上下文子 agent（Opus）只读评审，e2e 不在本地跑，按代码预判。另加 PR #122 草稿在 8e8a000 上的 CI：e2e 308 过 1 红。
突变：重放第 1 轮存活的 M20、M28、M29、M31、M39、M40，全部变红；对修复新加的代码出 11 个（评审的 N1–N11），存活 4 个：N2（`topBarTitle` 改过名的守卫）、N3（`titleDraft` 的代理对）补用例后各在突变上变红，登记为 M42、M43；N10、N11（菜单在框开着时不开的守卫）单测碰不到，补了 e2e（9a9289c），并在桩里把 N10 打上重放，变红，e2e 不能登记进 `--mutants`。本轮新写的代码另出 4 个，登记为 M44–M47（下面六块）。
原文：私有笔记（另记）。

- [major] CI e2e 验收 8：开 WAIT 之后 `approval.resume` 记了 2 次，期望恰好 1 次 · 来源：CI e2e（PR #122 草稿，8e8a000），评审没预判到 · 证据：`session-basics-sidebar.spec.ts` 验收 8 先切到 CUR、读 `approval.resume` 计数当基线，再点 WAIT，断言差恰好 1；渲染端每次切会话都发一次 `approval.resume`（主进程对不能续跑的会话不答），请求要等 `open()` 的五个读答完才发，晚于高亮翻到 CUR；`store.open` 一个 store 只开一次（`session-store.test.ts`「opens once per store」守着），ea0297d 与 845363a 的渲染端调用序列逐一比过，一样，每次切换一次。根因判断：基线读得太早，CUR 那一次 resume 落在基线之后，和 WAIT 那一次一起算成 2。这是最可能的解释，不是证明：本机不能跑 Electron，CI 的那一次没有留下逐次的时间戳，所以不能保证就是这一个；若不是，第 3 轮的 CI 还会红在这一例 · 已修 4b8afec（只改基线：`quietRouteCalls` 等计数连续两次读到同一个值再当基线；「恰好 1 次」与之后等 300ms 再查一次的断言不动；「打开一次只恢复一次」在 store 一层由 `session-store.test.ts` 守，在窗口一层由这一例守，没有更便宜的无 Electron 办法）
- [major] 回归 · 顶栏标题用 `loaded.startsWith(own)` 判「已载入的是同一句」：首句很短的长会话里，尾部最早一条用户消息碰巧以同样的字开头，就被当成首句，顶栏和侧栏不一样，违反验收 12 和 spec §渲染端 修订后的原句 · 证据：`lib/session-list.ts` → `topBarTitle`；探针 firstText「你好」、已载入首句「你好，再帮我改一下。」，侧栏「你好」、顶栏「你好，再帮我改一下。」，「hi」/「highlight …」、「继续」/「继续写第二章。」同；e2e 夹具 BIG 的尾部碰不上 · 已修 518308c（1a45fc8 先加用例，现有代码上红：三例短首句、整段在首句内的、改名为被截的整句；只在 `firstText` 到了上限、且行的标题就是它整段（一句）时才取已载入的整句）
- [建议] 理由不成立 · 第 1 轮「两条 lead 澄清」里验收 26 那条记成「只收紧，不用 owner 点名」：它让验收 26 要求标未读的情形变少，按字面是放宽 · 证据：验收 26 修订前后的原文；核心规则 4 · 已修 3345548（评审说得对，第 1 轮那句理由作废；owner 已在 2026-12-05 对话里经提问点名同意，选项原文「session-basics 验收 26：自己停的不亮蓝点（推荐）」；spec 修订记录那一行改写成「放宽」并写明先改后问、owner 点名，decisions 那条自定改写，「owner 原话」补一行；plan「需要你」里这条不用再请 owner 知情）
- [建议] 回归 · 段三之前只剩已归档的会话时侧栏写「还没有对话」，话不实，也和验收 6「只剩已归档的只出『查看全部』」「一个都没有才只写『还没有对话』」对不上 · 证据：`Sidebar.tsx` 的 `listed` 条件与空状态分支；decisions「查看全部」那条 · 已修 5a80552（b86bf90 先加用例，现有代码上红：纯函数 `sidebarBody` 分出加载、失败、两组、没有、只剩已归档五种；只剩已归档的只留「对话」标题；spec §侧栏与验收 6、decisions、components.md 同步，修订记录一行）
- [建议] 遮罩修复没有能稳定变红的测试，「由 e2e 验收 10 守」不成立：f104c2d 的辅助等待让验收 10 不再落进空当 · 证据：突变 N10（去掉 `if (next && boxOpen) return`）、N11（`boxOpen` 恒 false）单测全绿；`openRowMenu` 先等旧菜单消失、新菜单可见才按键 · 已修 9a9289c（e2e：点「…」后立刻对按钮 `dispatchEvent('keydown', r|d)`，断言只有一层框、菜单不在、Esc 后没有 `[data-base-ui-inert]`、输入框点得到；桩里 N10 变红；单测碰不到 Base UI 的开合时序，评审说得对，e2e 只能在 CI 上验）
- [建议] 修复新加的两处守卫没测：改过名且名字是首句前缀时仍取名字、`titleDraft` 不劈开跨第 200 单位的代理对 · 证据：突变 N2、N3 存活 · 已修 1a45fc8（各补一例：改名为被截的整句；`'a' + 150 个表情`；代码本来就对，只补测试；登记为 M42、M43）
- [建议] 第 1 轮漏看 · 框或离开确认在菜单或另一个框开着时被别的来源打开，仍会叠两层：删除失败重开已关的框会叠在开着的菜单或改名框上，并在用户打字时拿走焦点；Cmd+N（`chat.new`）在有 Run 时弹离开确认，也会叠在开着的菜单或框上 · 证据：`App.tsx` → `confirmDelete` 的 `now?.ids === flow.ids` 分支不看 `renaming` 和菜单；`boxOpen` 不含 `leaving`；`main/menu-template.ts` 的 `CmdOrCtrl+N` → `chat.new` → `startFresh` → `leave` · 已修 3dcf2e6（f5aac75 先加用例，没有模块时红：纯函数 `afterDelete`、`boxOpen`，在 `lib/session-boxes.ts`；删除失败时框已关的不重开，行回到列表，侧栏底部一行 `<output>` 常驻区写「有 N 个没删掉」加「关闭」，不抢焦点，复用已有两条文案；`boxOpen` 并上离开确认，`useSessionMenu` 在 `boxOpen` 变真时让开着的菜单关掉且不还焦点，菜单栏的 `chat.new` 在任一框开着时不接；9a9289c 的 e2e 守 Cmd+N 两种叠层；spec 修订记录改写一行、加一行「框不叠」，decisions 加两条）
- [建议] 焦点边角：归档最后一个可见的行时没有组名，焦点掉到 body；「最近」满 8 行时归档最后一行，焦点落到上一行而不是补进原位置的那一行 · 无证据 · 已修 ccc457b（9a9289c 先加 e2e：逐个归档到最后一行，焦点在「新对话」、侧栏只剩标题；落点多一级「新对话」；DOM 上的落点只有 e2e 守；第二处不修：按归档前的顺序取下一行，spec 与 decisions 写的是「下一行，没有则上一行」，满 8 行补进来的那一行和它不矛盾，只算建议，不影响验收）

### 突变 M42 · session-basics 验收 12 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-list.ts
原文：
```
if (row.title !== null) return own
```
改成：
```
if (false) return own
```

### 突变 M43 · session-basics 验收 12 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-list.ts
原文：
```
shown.codePointAt(SESSION_TITLE_MAX - 1)! > 0xffff ? SESSION_TITLE_MAX - 1 : SESSION_TITLE_MAX
```
改成：
```
SESSION_TITLE_MAX
```

### 突变 M44 · session-basics 验收 12 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-list.ts
原文：
```
text.length >= SESSION_FIRST_TEXT_MAX - 1 &&
```
改成：
```
true &&
```

### 突变 M45 · session-basics 验收 6 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-list.ts
原文：
```
return groups.empty ? 'empty' : 'archived'
```
改成：
```
return 'empty'
```

### 突变 M46 · session-basics 验收 25 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-boxes.ts
原文：
```
if (same && now.open) {
```
改成：
```
if (same) {
```

### 突变 M47 · session-basics 验收 10 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-boxes.ts
原文：
```
on.deleteFlow?.open === true || on.leaving
```
改成：
```
on.deleteFlow?.open === true
```

## 评审 · 2026-12-05 · 审过 c897d33

结论：通过    评审：实现评审第 3 轮（终轮复审，代码增量 8e8a000..ccc457b），新上下文子 agent（Opus），只读；读了第 2 轮记录与处置清单、修复的 diff、spec 修订、decisions、components.md，验收 8 的根因按渲染端调用路径逐步核对；e2e 不在本地跑，按代码预判。CI 在 e9d7629 上 ci、e2e、sandbox-macos 全绿，验收 8 那一例也绿了。
范围：评审实际读的是 e9d7629，代码看到 ccc457b；c897d33 只把 owner 的点名写进 spec 修订记录与 decisions，代码与测试没动，所以记录绑 c897d33（审过之后只许改 log.md、plan.md）。
突变：抽跑登记的 M44、M46、M47，全部变红；M42–M47 都登记在 `--mutants` 里（先前沙箱外 15 个全变红）；N10、N11 单测碰不到，由 9a9289c 的 e2e 守，实现方在桩里验过，CI 上 e2e 已绿。
原文：私有笔记（另记）。
更正（log 只追加，不改旧记录）：上一条「审过 8e8a000」的标题日期写成 2026-12-05，那一轮评审实际在 2026-12-04 做的，以评审当时为准。上一条第 7 条的处置没写侧栏提示是 ready 之后新增的状态与界面元素、要 owner 点名，当时记成了澄清与自定；本轮查出，owner 已在 2026-12-05 对话里经提问点名同意（问题与选项原文在 spec 修订记录与 decisions「owner 原话」），c897d33 把那一行改写为「新增，owner 点名」、decisions 那条移进「owner 原话」。
说明：验收 8 的 `quietRouteCalls` 是「隔 300ms 两次读数相同」的估计，CI 慢到 CUR 那五个读超过 300ms 时，仍可能在 CUR 的 resume 之前就判为静了；它在 e9d7629 的 CI 上绿。若以后再红在这一例，改成确定的写法：点 CUR 之前记下计数，等它涨到 +1（每次切换恰好一次）再当基线。

- [建议] 第 2 轮「叠两层」的修法里，删除失败改为侧栏底部常驻提示，是 ready 之后新增的状态与界面元素（App 的 notice、SessionUi.notice 与 dismissNotice、Sidebar 的 `<output>` 区与「关闭」），spec 修订记录写成「澄清（只收紧）」、decisions 记成自定，与 docs/spec-driven-dev.md「ready 之后…新增状态、机制…一律先要 owner 点名批准，不能记成自定」不符 · 证据：App.tsx 的 notice 与 setNotice；runtime/session-ui.ts 的 notice、dismissNotice；Sidebar.tsx 的 sidebar-notice · 已修 c897d33（owner 2026-12-05 对话里经提问点名同意，原话「同意 session-basics 加删除失败提示（推荐）」；修订记录改写为「新增，owner 点名」，decisions 那条移进「owner 原话」；「框不叠」那一行仍是收紧，不动）

## 评审 · 2026-12-05 · 审过 11cc006

结论：通过。只看 `git show 11cc006`：只动了 `.github/workflows/ci.yml` 里 `spec-check` 作业的 `timeout-minutes`（30 → 60）这一行，作业的 `needs`、`if` 和三步检查（`spec-check.py`、`--red-on-base`、`--mutants`）都没改，没有放宽任何检查内容；上限只决定跑多久被取消，登记的突变仍须全部变红。c897d33..11cc006 之间除这一行外只改了 log.md、plan.md。owner 在对话里选了「把上限改成 60 分钟（推荐）」。改了门禁文件，不开自动合并，由 owner 合。
范围：补审一行 CI 改动，新上下文子 agent（Opus），只读；读了 `git show 11cc006`、该作业在 11cc006 上的全文、`git diff --stat c897d33..11cc006`。
突变：不出（只改了超时上限，没有能出突变的判断逻辑）。
发现：无。

## 评审 · 2026-12-05 · 审过 489d969

结论：通过。2516ed4 只改 `apps/desktop/test/session-basics-topbar-title.test.ts` 的「a name the user gave wins even when it is the cut sentence itself」一例：标题由带尾空格的 `CUT` 改为存盘时的样子 `CUT.trim()`，并加一行对照（同一行没名字时取 LONG），断言变严，不是改弱。489d969 只把 `.github/workflows/ci.yml` 里 `spec-check` 作业的 `timeout-minutes` 从 60 改到 120（`--mutants` 一步 51 分钟、整个作业 57 分钟），三步检查（`spec-check.py`、`--red-on-base`、`--mutants`）没动，没有放宽检查内容。607d887..489d969 之间没有别的改动。注意：owner 上次选的是 60 分钟，120 未见 owner 原话；改了门禁文件，不开自动合并，推送与合并都等 owner 点头。
范围：补审两个提交，新上下文子 agent（Opus），只读；读了 `git show 2516ed4`、`git show 489d969`、`git diff --stat 607d887..489d969`；本地打上 M42 跑 `session-basics-topbar-title.test.ts`（`--maxWorkers=2`），跑完还原。
突变：M42（`topBarTitle` 的 `if (row.title !== null) return own` 改成 `if (false) return own`）此前是误报的「变红」：用 607d887 的测试打上 M42，12 例全绿，CI 上存活属实；用 2516ed4 的测试打上后，那一例变红（期望截断后的名字，实得整句）。其余 14 个登记突变以 CI 实跑变红为准，本轮没重跑。
发现：
- [建议] M42 登记时没真跑，第 2 轮处置自报「各在突变上变红」不实；第 3 轮评审只核了锚点、抽跑的是 M44、M46、M47，却写了「N2 由那一例守、登记为 M42」，同样不成立。原因是那一例的标题 `CUT` 末尾带一个空格，永远不等于 trim 过的行默认标题，突变与原代码结果相同 · 证据：607d887 的测试打上 M42 后 12 例全绿；CI `--mutants` M42 存活 · 已修 2516ed4

## 实施 · 2026-12-05

测试作者提交：b866980
实现提交：ac60a92（代码），文档在随后的提交里。没有改任何测试文件。

测试改动：e2e/session-basics-sidebar.spec.ts · 验收 7 · 「查看全部」现在要求可见、文字为「查看全部」，之前断言数量为 0（段三把入口接上）

实现验证：没启动 Electron，没在本地跑 e2e。单测（`session-basics-{page,select,time,copy-page}.test.ts`）全绿。界面在草稿目录（不入仓库）的无头 Chromium + `window.tenon` 桩里按 e2e 的步骤走了一遍，控制台无报错：页的行、时间、未读点、省略与悬停、页签与换会话；有任务在跑时点别的行与「新对话」弹离开确认、「留在这里」页不动、「停止并离开」后页关；两个空页签与归档光了的「进行中」、「选择」随之隐去、侧栏只剩标题；搜索（不发请求、改名后按新名、切页签保留词、× 与 Esc）；选择（三态表头、行菜单「选择」、Esc 与 × 退出、搜索框里 Esc 先收搜索、改词清空勾选）；批量置顶、标未读、归档、取消归档，`session.mark` 失败时行回滚且回到选择模式勾选原样；单键在选择模式里不动；批量删除（确认框数目与文案、取消与 Esc 不动勾选、部分没删掉时框里重问只剩那一个、全删后退出）；后面几页被扣住时「进行中」不写空、读完才出行。e2e 的真机结果以 CI 为准。

没把握、可能在 CI 上红的：见 plan.md 交接。

## 评审 · 2026-12-05 · 审过 248829f

结论：不通过（实现评审第 1 轮，全量，heavy：阻断 0、主要 3、建议 10；另有 1 条要 owner 点名的新增，已点名）。逐条处置如下；每处先提交只含测试的提交（单测在现有代码上红，本来就对的代码则在改坏它的突变上红），再提交修复，提交号写在各条里；e2e 只能在 CI 上跑，改动都另在无头 Chromium 桩里重放过。CI 在 248829f 上 ci、e2e、sandbox-macos 全绿（草稿 PR #125，ci-ok 红是草稿的预期）。
范围：段三的实现（验收 20–25、31、10 的页上单键），全量；新上下文子 agent 只读评审，读了 spec、decisions、plan、components.md、diff 与全部测试；e2e 不在本地跑，按代码预判。
突变：评审出 37 个，22 个被单测杀死，15 个存活；其中 6 个只有 e2e 能杀（P2、P4、P6、A2、A4、W2），不登记；单测与 e2e 都没守的 9 个（A1、A3；P1、P3、P5；B1；P7；S3；W1）在本轮补了用例。评审给的 M48–M55 八块原样登记；补了用例后另登 M56（B1）、M57（P1）、M58（P3）、M59（P5）、M60（P7）、M61（S3），再加三个本轮新抽出的判断 M62（`rowPress`）、M63（`pageCloseFocus`）、M64（`tickRow`）。登记前逐个实跑：用 `Log.mutants()` 解析出原文，原文在文件里正好一次，打上后跑 `apps/desktop/test/session-basics*` 的 27 个文件（`--maxWorkers=2`），M48–M64 共 17 个全部变红，每个跑完还原，`git status` 干净。登记块是在 faf582b 的代码上跑的。`--mutants` 整个门禁（每个突变跑一遍全量 Vitest，要在沙箱外的临时 worktree 里）这一轮没有跑，留给 CI 的 `spec-check` 作业。A1、A3、W1 只有 e2e 能杀，本仓库 gates 里没有 e2e 门禁，所以不登记；A1、A3 在桩里实打过（把 `document.hasFocus` 钉成 true，按 e2e 新加的断言走一遍）：不动时全过，A1 打上后「Run 在页后面结束标未读」「页上出点」「点回后已读」三项都红，A3 打上后「点回后已读」红，打完还原。
原文：私有笔记（另记）。

- [major] 页开着时的未读接线没有测试守（验收 26 的「全部会话页开着 → 标未读」，段三才接上） · 证据：突变 A1（`App.tsx` → `applyUnread` 里 `listOpen: pageUp.current` 改成 `false`）、A3（`openSession` 里点页上正看着的那一行时删掉 `applyUnread({ type: 'opened', sessionId })`）全量单测全绿，e2e 也没有断言 · 已修 faf582b（2008b7b 先在 e2e 验收 20「a task keeps running while the page is open」补断言：Run 在页后面结束后，那一行在页上与侧栏出未读点、`session.list` 里 `unread` 为 true，点回那一行后变已读；点行的判断提成纯函数 `rowPress`，单测一例，登记 M62；A1、A3 的桩里重放见上）
- [major] 页关闭、批量操作之后键盘焦点掉到 body · 证据：`openSession` 点正看着的那一行只 `setPageOpen(false)`；点页上不在侧栏两组里的会话，整个 `AppShell` 重挂、`arrived()` 只在侧栏有这一行时取焦点；批量标记后多选条卸掉；批量删除全成功时 `DeleteSessionsDialog` 的 `finalFocus` 退回触发钮，而那个钮随多选条卸掉了 · 已修 faf582b（2008b7b 先加 e2e 断言：页关闭后焦点在侧栏当前行，两组折叠时在「查看全部」，批量标记与批量删除全成功后在「选择」钮；单测 `pageCloseFocus` 的三种落点，登记 M63；改名框、删除框的 `finalFocus` 改成到收起时才求值的函数，不指向已卸掉的钮；页上的批量删除先找「删除」钮，没有（已卸掉）就找「选择」钮；桩里按 e2e 的步骤走过，焦点都不在 body 上）
- [major] 修订记录说改了 §全部会话页，正文没改 · 证据：`git diff origin/dev...248829f -- spec.md` 只在修订记录加了一行；正文仍只写「× 或 Esc 退出」「批量操作成功后退出多选」等 · 已修 c00ec3d（九处澄清写进 §全部会话页正文与验收 20、22、23、24、25，批量标记那一条按实际时序写：一发出就退出多选，主进程没接再回来；另写明页关闭、批量做完、框收起后的焦点去处与行菜单「选择」在多选里的做法，修订记录补一行）。spec 全文字符数的警告还在：评审前 28535，现在 30038，超 heavy 档上限 25000；这一轮多写的约 1500 字符是出口、焦点和九处澄清，已合并段落里能压的重复话只有「时间」一条与验收 21 的重叠（几十字符），其余超出的部分是 §接口 的合约与主进程内容，压掉要丢信息，没压；按警告说该拆子阶段，要不要拆由 owner 定（plan Open）
- [新增，已点名] 页没有出口（评审建议 12）：在没发过第一句的新对话里打开页，没有一行能点回去，打了一半的草稿会丢 · 证据：没发过消息的会话不在 `session.list` 里，页上没有它的行；`startFresh` 换新 id，草稿与选的文件夹都丢 · 已修 faf582b（owner 2026-12-05 对话里经提问点名同意，选项原文「同意 session-basics 加返回：Esc 和返回按钮（推荐）」；2e5418b 先加单测 `escStep`（Esc 次序，登记 M58）、2008b7b 先加 e2e「the page has a way out」：新对话里打草稿 → 开页 → 返回，草稿还在、焦点在「查看全部」；Esc 先收菜单或框、搜索、多选，最后才关页；spec 正文、修订记录标「新增，owner 2026-12-05 点名同意」，decisions「owner 原话」，components.md 同步；桩里走通：按钮名「返回」、各层 Esc、草稿保留）
- [建议] 三处澄清行为没有任何测试：标记失败不回选择模式（P1）、搜索框里的 Esc 同时退出选择模式（P3）、没读完就写空（P5） · 证据：三个突变单测全量全绿，e2e 也没有对应断言 · 已修 faf582b（2e5418b 先加用例，提成纯函数：`afterBatchMark` 与 `runBatch`（M57）、`escStep`（M58）、`pageNotes`（M59）；各在突变上实跑变红；`session.mark` 的失败用晚到的答复注入，其中一例是我自己写错的，见「测试改动」）
- [建议] 重问后的删除框丢 `onAnswer` 没被守（B1） · 证据：`session-boxes.ts` → `afterDelete` 删掉那一行，全量全绿 · 已修 2e5418b（`session-basics-boxes.test.ts` 加一例，断言重问的 flow 带着同一个 `onAnswer`；原代码上红的是同例里 `from`（框从哪里开）那一半，`onAnswer` 那一半靠 M56 在突变上变红；登记 M56）
- [建议] 「选 450 个分 3 次发」只测到 store，没经过页（P7） · 证据：`batch` 里 `ui.mark(ticked.ids.slice(0, 200), patch)` 全量全绿 · 已修 faf582b（2e5418b 先加用例：页的批量提成 `runBatch`，用 450 个 id 经 `createSessionList` 测，三次请求 200、200、50；登记 M60）
- [建议] 表头「全勾 → 全不勾」只测了没有隐藏勾选的情形（S3），评审判为近似等价 · 已修 2e5418b（判断改了：不是等价，代码上可达：开着搜索时给一个勾着的行改名（从侧栏的菜单），它不再合搜索词、从页上隐去，勾选还在；桩里走过，「1 项已选」而可见 0 行；用例 `{ ids: [A, B, D] }`、可见 `[B, D]`，期望只剩 `[A]`；登记 M61）
- [建议] 多选模式里行的读屏状态没测（W1），e2e 的 `pickedKeys` 读的是 `aria-hidden` 的内层 input · 已修 2008b7b（`pickedKeys` 改读行的 `aria-checked`；W1 只有 e2e 能杀，不登记；这一处改了测试作者的辅助，记在「测试改动」）
- [建议] 选择模式里行菜单的「选择」会清掉已有勾选 · 证据：`act` 里 `select` 一律 `startSelect(sessionId)` · 已修 faf582b（选了「只把这一行加进已勾的」，与 spec 原文「点了进多选并勾上这一行」不冲突；2e5418b 先加 `tickRow` 的单测，登记 M64；e2e 在 2008b7b：多选里点另一行菜单的「选择」，两行都勾着；spec 正文与修订记录写明；decisions 那条改写）
- [建议] 页上的行没有 memo，勾选用数组 `includes`（性能，不阻断） · 已修 faf582b（勾选用 `Set`，`SessionsPageRow` 用 `memo`；回调稳定）；没量：本机不跑 Electron，量不了页的首次渲染，留到走查前在 CI 或虚拟机量一次（plan Open）；虚拟化 spec 没要求，不做
- [建议] `rowElementOf` 页优先，会把侧栏的焦点拉进页 · 证据：页开着，在侧栏行按 A，邻行落到页上那一行；侧栏行开的改名框关闭后焦点回到页上 · 已修 faf582b（`rowElementOf(id, scope)`，`RowScope`：框、键从哪里开就回哪里，调用方都分清了）；160271a 的 e2e 补在修复之后：e2e 本地不能跑，没法先红，改在桩里把旧的页优先写法打回去，两条断言（侧栏改名框取消后焦点在侧栏行、侧栏行按 A 后焦点在侧栏下一行）都红，还原后都绿
- [建议] 表头半选在 `useEffect` 里设，e2e 的 `checkState(all)` 不轮询（风险低） · 已修 faf582b（`SessionsSelectBar` 的 `indeterminate` 改 `useLayoutEffect`，提交时同步设好）
- 需要 owner 点名：没有新的。出口已由 owner 点名；lead 的澄清（i）「搜索藏起勾着的行时勾选保留」作废，plan 里已去掉。

### 突变 M48 · session-basics 验收 20 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-list.ts
原文：
```
return rows.filter((row) => row.archived === (tab === 'archived')).toSorted(compareRows)
```
改成：
```
return rows.filter((row) => !row.archived || tab === 'archived').toSorted(compareRows)
```

### 突变 M49 · session-basics 验收 22 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-list.ts
原文：
```
canSelect: inTab.length > 0,
```
改成：
```
canSelect: shown.length > 0,
```

### 突变 M50 · session-basics 验收 23 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-list.ts
原文：
```
return rowTitle(row, locale, untitled)
```
改成：
```
return (row.title ?? row.firstText ?? untitled)
```

### 突变 M51 · session-basics 验收 24 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-select.ts
原文：
```
return ticked === visibleIds.length ? 'all' : 'some'
```
改成：
```
return ticked === selection.ids.length ? 'all' : 'some'
```

### 突变 M52 · session-basics 验收 24 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-select.ts
原文：
```
return { on: selection.on, ids: [] }
```
改成：
```
return { on: false, ids: [] }
```

### 突变 M53 · session-basics 验收 25 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-select.ts
原文：
```
return { on: true, ids: selection.ids.filter((id) => left.has(id)) }
```
改成：
```
return { on: true, ids: [...failed] }
```

### 突变 M54 · session-basics 验收 24 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-list.ts
原文：
```
for (const batch of chunks(ids, SESSION_BATCH_MAX)) {
      let items
```
改成：
```
for (const batch of chunks(ids, SESSION_BATCH_MAX + 1)) {
      let items
```

### 突变 M55 · session-basics 验收 25 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-list.ts
原文：
```
for (const batch of chunks(ids, SESSION_BATCH_MAX)) {
      let answer
```
改成：
```
for (const batch of chunks(ids, 250)) {
      let answer
```

### 突变 M56 · session-basics 验收 25 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-boxes.ts
原文：
```
        ...(flow.onAnswer === undefined ? {} : { onAnswer: flow.onAnswer }),
```
改成：
```
```

### 突变 M57 · session-basics 验收 24 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-page.ts
原文：
```
  return ok || current.on ? current : ticked
```
改成：
```
  return current
```

### 突变 M58 · session-basics 验收 20 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-page.ts
原文：
```
  if (on.searchFocused) return 'close-search'
```
改成：
```
  if (on.searchFocused && !on.selecting) return 'close-search'
```

### 突变 M59 · session-basics 验收 22 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-page.ts
原文：
```
    empty: empty === 'tab' && settled,
```
改成：
```
    empty: empty === 'tab',
```

### 突变 M60 · session-basics 验收 24 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-page.ts
原文：
```
  void sink.mark(picks.ids, patch).then((ok) => {
```
改成：
```
  void sink.mark(picks.ids.slice(0, 200), patch).then((ok) => {
```

### 突变 M61 · session-basics 验收 24 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-select.ts
原文：
```
    return { on: true, ids: selection.ids.filter((id) => !drawn.has(id)) }
```
改成：
```
    return { on: true, ids: [] }
```

### 突变 M62 · session-basics 验收 20 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-page.ts
原文：
```
  return pageOpen ? 'return' : 'nothing'
```
改成：
```
  return 'nothing'
```

### 突变 M63 · session-basics 验收 20 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-page.ts
原文：
```
  if (has.row) return 'row'
```
改成：
```
  if (has.viewAll) return 'view-all'
```

### 突变 M64 · session-basics 验收 24 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-select.ts
原文：
```
  return selection.ids.includes(id) ? selection : { on: true, ids: [...selection.ids, id] }
```
改成：
```
  return startSelect(id)
```

## 实现 · 2026-12-05 · 段 3 评审第 1 轮之后

提交（按先后）：2e5418b（单测，先在现有代码上红）、2008b7b（e2e 断言）、19e3a06（更正我自己写错的一例）、faf582b（修复）、160271a（e2e，补在修复之后）、c00ec3d（spec、decisions、components.md）。登记的突变块在上一条评审记录里。

测试改动：apps/desktop/test/session-basics-page-flow.test.ts · 验收 24「a batch that main did not take puts select mode back with the same rows ticked」 · 本轮 2e5418b 新加的用例，把 `session.mark` 的答复写成已结算的 Promise，恢复在「一发出就退出多选」那句断言之前就发生了，用例自己打架；19e3a06 改成晚到的答复（像主进程那样），两种状态都断言，不是改弱。
测试改动：apps/desktop/e2e/helpers/sessions.ts · `pickedKeys` · 改读行的 `aria-checked`（读屏看得见的），不再读 `aria-hidden` 的内层 input（评审建议）；断言更严，不是改弱；这是测试作者 b866980 写的辅助，实现方改了，记在这里。
测试改动：apps/desktop/test/session-basics-boxes.test.ts · 测试用的 `DeleteFlow` 接口 · 加可选的 `onAnswer`、`from`，另加一例，既有用例不动。
测试改动：apps/desktop/test/session-basics-copy-page.test.ts · `SENTENCES` · 加「返回」一句，既有项不动。
测试改动：apps/desktop/e2e/session-basics-page.spec.ts · 验收 20「a task keeps running while the page is open」等几例 · 只加断言与注释，原有断言不动；新加三例（页的出口与草稿、侧栏行的焦点、折叠两组后落在「查看全部」）。

实现验证：没启动 Electron，没在本地跑 e2e。无头 Chromium 加 `window.tenon` 桩（草稿目录，不入仓库）里按新加 e2e 的步骤走了一遍，控制台无报错：「返回」钮与它的名字、各层 Esc（菜单、搜索框、多选、关页）、关页后焦点（侧栏当前行、没有行时在「查看全部」）、新对话里草稿保留、Run 在页后面结束的未读与点回后已读、批量标记与批量删除全成功后焦点在「选择」钮、部分没删掉时框重问不丢答复、从页上与侧栏上开的改名框和删除框收起后焦点各回各的行、多选里行菜单「选择」保留已勾的、隐藏勾选可达。A1、A3 在桩里打上会变红，旧的页优先 `rowElementOf` 打回去会红，都已还原。
检查：`pnpm format:check` 全部通过，`pnpm lint`（含 `i18n:check`、`colors:check`、`copy:check`、`tape:check`）与 `pnpm typecheck` 无报错；全量 `pnpm vitest run --maxWorkers=2`：3 个文件败、366 过、4 跳过，6 例败 6830 例过 150 跳过，败的都是沙箱里已知的 `stop-tree`、`file-bridge-fs`、`snapshot-git`；`apps/desktop/test/session-basics*` 27 个文件 337 例全过；`python3 .sdd/spec-check.py` 拦 0 条是评审记录提交之前的状态，加了评审结论「不通过」之后会拦到复审为止，其余是警。`--mutants` 整个门禁没在本机跑。master-reference 还是 1200 行。
没把握、可能在 CI 上红的：见 plan.md 交接。


## 实现 · 2026-12-05 · 段 3 评审第 2 轮之后

提交（按先后，都没推送）：8ce47b3（单测加 e2e，先在现有代码上红）、45100e6（修：晚到的删除答复不抢焦点）、6f0b4d7（e2e，先红）、3117eb4（修：「返回」与 Esc 也标已读）、8c7628c（单测加 e2e，先红）、c60a692（修：页的 Esc 让给页上按钮开着的提示）。评审记录不动，第 2 轮的评审记录由 lead 写。

处置：
- major（晚到的批量删除成功答复抢焦点）：`confirmDelete` 在改框之前按 `boxStillOpen` 算出「框还开着吗」，经 `onAnswer(failed, boxOpen)` 交给页；页按 `lib/session-page.ts` 的 `deleteFocus` 决定：没删全不动，框还开着或焦点会随选择条丢失（在条上的钮，或已在 body）才落到「选择」，否则不动。先红的原因：单测调用的 `deleteFocus`、`boxStillOpen` 在当时的代码里不存在，用例在运行时报「没有导出」；e2e 那例（点「关闭」、在搜索框打字、放行延后的删除答复）在旧代码上红，因为旧回调在答复到时无条件排一个 `requestAnimationFrame` 把焦点挪到「选择」，搜索框丢了焦点，后面接着打的字落不进去。e2e 没在本地跑，同样的步骤在无头 Chromium 桩里旧代码红、新代码绿。
- 「返回」与 Esc 不标已读：判为澄清、不改 spec 的要求。spec §未读写的触发是「打开未读会话」，页上三条回到正看着的会话的路（点那一行、「返回」、Esc）都是又看到它，原先只有点行的一条标，另两条漏了；改后三条共用 `App` 的 `closePage`（关页，并按「打开」标已读）。边角：手动标未读的正在看的会话，经页回去也会标已读，同点行，没有新增。守它的只有 e2e（接线在 `App`，单测够不到）。
- 「以后再说」两条：（一）Esc 监听不看 `defaultPrevented`：弹层的收起处理挂在 `document` 上，跑在页根的原生监听之后，也不看 `defaultPrevented`，所以这个判据没用；真能触发的是页上按钮的提示开着时，键盘落在批量钮上按 Esc，提示收了、多选也被页退了。页的 Esc 先看页里有没有带 `data-popup-open` 的触发钮，有就让给弹层（`escStep` 加 `popupOpen`，先返回 `'popup'`）；单测加 e2e，先红再修。（二）菜单开着、焦点在触发钮上按 Esc：在无头桩里鼠标与键盘打开行菜单，焦点都进了菜单，走不到这一状态；同一个守卫顺带兜住它，不另写用例。

测试改动：没有改弱任何已有测试，都是新加：apps/desktop/test/session-basics-page-flow.test.ts（`deleteFocus` 三例、`escStep` 的 `popupOpen` 一例）、apps/desktop/test/session-basics-boxes.test.ts（`boxStillOpen` 一例，测试用的 `DeleteFlow` 接口加 `boxOpen` 参数）、apps/desktop/test/support/session-basics-page-flow.ts（`deleteFocusOf`，`escStepOf` 加可选 `popupOpen`）、apps/desktop/e2e/session-basics-page.spec.ts（三例）。

实现验证：没启动 Electron，没在本地跑 e2e。三例新 e2e 的步骤在无头 Chromium 桩里走过：晚到答复三轮（焦点丢了落「选择」；框关了且焦点在搜索框，不动；框开着，落「选择」）、「返回」与 Esc 后各有一次 `session.mark unread:false`（旧代码没有）、提示开着按 Esc 只收提示。顺带看到：用户在删除进行中关掉确认框，框被卸掉，焦点落到 body（不在「删除」钮上）；这是旧行为，`focusAtRisk` 已把它算作要落「选择」的情形，没动。
检查：`pnpm format:check`、`pnpm lint`、`pnpm typecheck` 无报错；全量 `pnpm vitest run --maxWorkers=2`：3 个文件败、366 过、4 跳过，6 例败 6835 例过 150 跳过，败的还是沙箱里 `ps` 被拒的 `stop-tree`、`file-bridge-fs`、`snapshot-git`。

### 突变 M65 · session-basics 验收 25 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/session-page.ts
原文：
```
  return on.boxOpen || on.focusAtRisk ? 'toggle' : 'stay'
```
改成：
```
  return 'toggle'
```

M65 已在工作树上实跑：`apps/desktop/test/session-basics*` 里 `deleteFocus` 的「框关了答复晚到，不动焦点」那一例变红，恢复后绿。另试了一个没登记的突变（`escStep` 去掉对 `popupOpen` 的判断），「提示开着」一例同样变红；没登记，因为这条还有 e2e 一并守着，登记只会拉长 `--mutants` 的耗时（见 plan.md Open）。

## 评审 · 2026-12-05 · 审过 648ec5e

结论：不通过    评审：复审第 2 轮，增量：只看 248829f..648ec5e；新上下文子 agent（Opus），只读；读了上一轮的发现与处置、修复的 diff、spec §全部会话页 §改名、归档、删除 §未读 与「防谁和怎么定级」、decisions、log 的测试改动
突变：复审不出新突变；抽跑登记的 M48–M64 共 17 个（含 M56、M61、M62、M63），在 27 个 test/session-basics*.test.ts 上全部变红，四个指定的都红在本意那一例；A1、A3、W1 单测仍存活，e2e 已补对应断言，只有 e2e 能杀，不登记
发现：
- [major] 页开着时的未读接线没有测试守 · 证据：突变 A1、A3（第 1 轮） · 已修 faf582b，已复审（e2e 验收 20 断言未读点与 unread、点回后已读；M62 红）
- [major] 页关闭、批量操作之后键盘焦点掉到 body · 证据：第 1 轮 · 已修 faf582b，已复审（pageCloseFocus、landOnToggle、focusAfter、RowScope；M63 红；带出下面那条退化）
- [major] 修订记录说改了 §全部会话页，正文没改 · 证据：第 1 轮 · 已修 c00ec3d，已复审
- [建议] 三处澄清行为没有测试（P1、P3、P5） · 证据：第 1 轮 · 已修 faf582b，已复审（M57、M58、M59 红）
- [建议] 重问后的删除框丢 onAnswer（B1） · 证据：第 1 轮 · 已修 2e5418b，已复审（M56 红）
- [建议] 450 个分批没经过页（P7） · 证据：第 1 轮 · 已修 faf582b，已复审（M60 红）
- [建议] 表头带隐藏勾选（S3） · 证据：第 1 轮 · 已修 2e5418b，已复审（判为可达，理由成立；M61 红）
- [建议] 多选里行的读屏状态没测（W1） · 证据：第 1 轮 · 已修 2008b7b，已复审（只有 e2e 能杀）
- [建议] 多选里行菜单「选择」清掉已有勾选 · 证据：第 1 轮 · 已修 faf582b，已复审（M64 红）
- [建议] 页上的行没 memo、勾选用数组 · 证据：第 1 轮 · 已修 faf582b，已复审（没量，plan Open）
- [建议] rowElementOf 页优先 · 证据：第 1 轮 · 已修 faf582b，已复审（160271a 的 e2e）
- [建议] 表头半选在 useEffect 里设 · 证据：第 1 轮 · 已修 faf582b，已复审
- [major] 后台删除晚到的成功答复抢焦点（本轮修复带出的退化）：页上批量删除后点「关闭」，用户在搜索框里打字或在别处操作，删完时焦点被拉到「选择」钮 · 证据：SessionsPage.tsx → batch 传给 askDelete 的回调 `if (failed.length === 0) landOnToggle()` 不看框开没开，App.tsx → confirmDelete 框关了也调 flow.onAnswer；248829f 上这个回调只 setSelection、不动焦点（git blame 出自 faf582b）；spec §改名、归档、删除 对框已关的晚到答复写明「不抢焦点」，理由是会拿走正在打字的焦点；定级表没有焦点这一行，按同类的第 1 轮 major 2 定 · 已修 45100e6
- [建议] 「返回」和 Esc 关页不标已读，点正看着的行却标，两条路不一致 · 证据：App.tsx → closePage 只 setPageOpen(false)，openSession 的 return 分支调 applyUnread opened · 已修 3117eb4
- [建议] 页的 Esc 监听不看 defaultPrevented，收 tooltip 的 Esc 可能同时退出多选 · 证据：实现方在无头桩里复现（批量钮提示开着按 Esc，多选被退出） · 已修 c60a692

## 评审 · 2026-12-05 · 审过 e447aab

结论：通过    评审：复审第 3 轮（最后一轮），增量：只看 648ec5e..e447aab（2f3be02 合入 dev 的 sdd 2.6.0 已在 dev 上评审，不审；e447aab 只有第 2 轮记录与 README）；新上下文子 agent（Opus），只读；读了第 2 轮的发现与处置、8ce47b3、45100e6、6f0b4d7、3117eb4、8c7628c、c60a692、79cee78 的 diff、spec §全部会话页 §改名、归档、删除 §未读、decisions、log 的测试改动；e2e 没在本地跑，新加三例按代码判断，以 CI 为准
突变：复审不出新突变；实跑登记的 M65，在 27 个 test/session-basics*.test.ts（342 例）上只红本意那一例（框关了答复晚到不动焦点）；抽跑 M62、M63 仍各红本意那一例；closePage 标已读与 boxStillOpen 的接线只有 e2e 能杀，不登记
发现：
- [major] 页开着时的未读接线没有测试守 · 证据：突变 A1、A3（第 1 轮） · 已修 faf582b，已复审（e2e 验收 20 断言未读点与 unread、点回后已读；M62 红）
- [major] 页关闭、批量操作之后键盘焦点掉到 body · 证据：第 1 轮 · 已修 faf582b，已复审（pageCloseFocus、landOnToggle、focusAfter、RowScope；M63 红；第 3 轮确认框开着或焦点随选择条丢失时仍落「选择」，没回退）
- [major] 修订记录说改了 §全部会话页，正文没改 · 证据：第 1 轮 · 已修 c00ec3d，已复审
- [建议] 三处澄清行为没有测试（P1、P3、P5） · 证据：第 1 轮 · 已修 faf582b，已复审（M57、M58、M59 红）
- [建议] 重问后的删除框丢 onAnswer（B1） · 证据：第 1 轮 · 已修 2e5418b，已复审（M56 红）
- [建议] 450 个分批没经过页（P7） · 证据：第 1 轮 · 已修 faf582b，已复审（M60 红）
- [建议] 表头带隐藏勾选（S3） · 证据：第 1 轮 · 已修 2e5418b，已复审（判为可达，理由成立；M61 红）
- [建议] 多选里行的读屏状态没测（W1） · 证据：第 1 轮 · 已修 2008b7b，已复审（只有 e2e 能杀）
- [建议] 多选里行菜单「选择」清掉已有勾选 · 证据：第 1 轮 · 已修 faf582b，已复审（M64 红）
- [建议] 页上的行没 memo、勾选用数组 · 证据：第 1 轮 · 已修 faf582b，已复审（没量，plan Open）
- [建议] rowElementOf 页优先 · 证据：第 1 轮 · 已修 faf582b，已复审（160271a 的 e2e）
- [建议] 表头半选在 useEffect 里设 · 证据：第 1 轮 · 已修 faf582b，已复审
- [major] 后台删除晚到的成功答复抢焦点（第 2 轮修复带出的退化） · 证据：第 2 轮 · 已修 45100e6，已复审（confirmDelete 在改框前按 boxStillOpen 算框开没开，页按 deleteFocus 决定：框关了、焦点不在选择条上也不在 body 就不动；M65 红；e2e 两段：焦点随条丢失落「选择」、在搜索框里打字不动）
- [建议] 「返回」和 Esc 关页不标已读，点正看着的行却标 · 证据：第 2 轮 · 已修 3117eb4，已复审（三条路共用 closePage，只在窗口有焦点且当前会话未读时标；换会话、新对话、删当前会话走 show()，不经 closePage；e2e 验收 26 两段）
- [建议] 页的 Esc 不让开着的提示，收提示的 Esc 也退出多选 · 证据：第 2 轮 · 已修 c60a692，已复审（页里能带 data-popup-open 的只有批量钮的提示和行菜单的触发钮，菜单开着时焦点在菜单里；提示收了下一次 Esc 照常，没找到该关页却关不了的情形；e2e 一例）
- [建议] spec 正文点正看着的那一行一句，删掉了泛指的「它的未读标记随之清掉」，新句子只说 Run 在页后面结束而未读的；实现与修订记录②是任何未读（含手动标的）都清，正文比实现窄 · 证据：git show 79cee78 -- docs/features/session-basics/spec.md；lib/unread.ts → unreadAction 的 opened 分支 · 不修：复审新看到的文字出入，不算进结论，进以后再说

## 实现 · 2026-12-05 · 段 4

提交（按先后，都没推送）：031f226（上翻：`lib/earlier.ts`、`SessionStore.loadEarlier` 与快照的 `earlier`、`EarlierTop`）、69f0df3（错误边界两层、出错文案、`onCaughtError`、测试接缝）、729ff59（测试：假桥补字段）、之后的文档提交（spec 澄清、本记录、plan）。测试作者的 70185ee（单测）、01f64f8（e2e）、11ff552（说明）在这些之前，没动。

澄清（只收紧）：测试作者在 spec 留白处选了六种读法，都写进了 spec 正文（§未读、上翻、错误边界两条与验收 30 各加一句）和修订记录最后一条：游标是显示着的存储最旧一行的 `orderSeq`；`loading` 时再调不开第二次读、`start` 时不读、`failed` 时再读同一页；失败后滚动不自动重试、只有「重试」再读；「最上面那条消息」是底边落在视口顶边之下的第一条；消息区「重新载入」选「留在这里」时出错界面留着、不跳转、不 `chat.stop`；验收 30 重载之后 `renderer.error` 的行数不再增加。逐条核过：没有放宽要求、没有新机制、没有改已合入的接口（preload 多的 `e2eRenderThrow` 与 `--tenon-render-throw` 是 spec 测试接缝一段原文写的），不需要 owner 点名。

测试改动：apps/desktop/test/session-store.test.ts · `fakeBridge` · 预加载桥新增必填字段 `e2eRenderThrow`，假桥补 `e2eRenderThrow: null`，没改任何断言（729ff59，单独一个提交）。其余测试文件没动。

实现验证：没启动 Electron，没在本地跑 e2e。无头 Chromium 加 `window.tenon` 桩（桩在草稿目录，不入仓库；服务已关）里，对构建出的渲染端按两个新 e2e 的步骤走了一遍：450 条的会话先显示最后 200 条，没滚动前不读、不写提示；滚到顶部附近读到 400 条，原来最上面那条的位置差 ≤ 2px（页读回来时视口在近顶部、在最顶部、读的时候用户还在滚动，三种都量了）；再翻一次到 450 条后不再请求，第一条在最前；失败时写「更早的消息没读出来」与「重试」，滚动不自动重试，点「重试」读同一页；快速滑动再滚只读两次。消息区出错：只剩消息区换成出错界面、侧栏还能点，`renderer.error` 一行；有任务在跑时点「重新载入」弹离开确认，「留在这里」出错界面还在、`chat.stop` 0 次、没重载；「回到列表」打开全部会话页；`sessionStorage` 的键已写。整窗出错：「界面出错了」、停任务那一句与「重新载入」，`renderer.error` 一行；点「重新载入」后是正常界面。桩里看到的与 CI 上的 Electron 可能不同的地方见 plan.md 交接。

检查：`pnpm format:check`、`pnpm lint`（含 `i18n:check`、`colors:check`、`copy:check`、`tape:check`）、`pnpm typecheck` 无报错；全量 `pnpm vitest run --maxWorkers=2`：3 个文件败、370 过、4 跳过（377 个文件），6 例败 6886 例过 150 跳过，败的是沙箱里 `spawn EPERM` 的 `stop-tree`（4 例）、`file-bridge-fs`（1 例）、`snapshot-git`（1 例），单跑这三个文件也是这 6 例；`python3 .sdd/spec-check.py` 在写文档之前拦 0、警 3（plan 没动、overview 没动、session-store.test.ts 那一行）。`--mutants` 整个门禁没在本机跑。

突变：登记 M66–M74 共 9 个，都在工作树上实跑过：每个打上之后，`apps/desktop/test/session-basics-earlier.test.ts`、`session-basics-render-throw.test.ts`、`session-store.test.ts` 里有例变红，恢复后原样（`git status` 干净）。M66 红在三个「不到一屏就读」的例（599/600、700/900、0），M67 与 M68 红在验收 27 的两个读页用例，M69 红在「同一时刻只有一次读」，M70 红在拼接顺序与失败重试几例，M71 红在失败后的 `failed` 状态，M72 红在顶部写「更早的消息没读出来」那一例，M73 红在十个「别的值不开」的例，M74 红在「安装版根本不读环境变量」那一例。注意：M66、M72、M73、M74 改的文件（`lib/earlier.ts`、`main/render-throw-seam.ts`）测试支持文件是用拼出来的路径动态导入的，`vitest related` 找不到测试（实测「No test files found」），`--mutants` 对这四个会退回全量 `test` 门禁，耗时比其他的长（见 plan.md Open）。不登记：滚动触发与视口钉位（验收 27 的 2px）、两层边界的接线、重载与 `sessionStorage` 只抛一轮、「回到列表」与「留在这里」的去向（验收 29、30）只有 e2e 能杀。

### 突变 M66 · session-basics 验收 27 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/earlier.ts
原文：
```
  return top.earlier === 'idle' && top.scrollTop < top.clientHeight
```
改成：
```
  return top.earlier === 'idle' && top.scrollTop < top.clientHeight / 2
```

### 突变 M67 · session-basics 验收 27 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
page.length < RESTORE_LIMIT ? 'start' : 'idle'
```
改成：
```
page.length <= RESTORE_LIMIT ? 'start' : 'idle'
```

### 突变 M68 · session-basics 验收 27 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
this.#oldest = first.orderSeq
```
改成：
```
this.#oldest = first.entryId
```

### 突变 M69 · session-basics 验收 28 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
if (earlier === 'loading' || earlier === 'start') return
```
改成：
```
if (earlier === 'start') return
```

### 突变 M70 · session-basics 验收 28 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
turns: [...threadFromRows(page).turns, ...model.turns]
```
改成：
```
turns: [...model.turns, ...threadFromRows(page).turns]
```

### 突变 M71 · session-basics 验收 28 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
this.#set({ earlier: 'failed' })
```
改成：
```
this.#set({ earlier: 'idle' })
```

### 突变 M72 · session-basics 验收 28 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/earlier.ts
原文：
```
earlier === 'loading' || earlier === 'failed' ? earlier : null
```
改成：
```
earlier === 'loading' ? earlier : null
```

### 突变 M73 · session-basics 验收 29 · 门禁 test

文件：apps/desktop/src/main/render-throw-seam.ts
原文：
```
return value === 'message' || value === 'window' ?
```
改成：
```
return value !== undefined && value !== '' ?
```

### 突变 M74 · session-basics 验收 30 · 门禁 test

文件：apps/desktop/src/main/render-throw-seam.ts
原文：
```
  if (isPackaged) return []
```
改成：
```
  if (isPackaged && env[RENDER_THROW_ENV] === undefined) return []
```

## 实现 · 2026-12-05 · 段 4 评审第 1 轮之后

提交（按先后，都在 1003a81 之上，没推送；评审记录由 lead 写，这里不动）：938dba9（e2e 验收 29 的断言）、c74b3c6（单测补空档，当前代码上绿、对应突变下红）、d54d204（e2e：重新载入落回同一个会话，先红）、95d80fd（修：按 id 重新打开）、61e3f3e（测试：出错界面的焦点与拖动带，先红）、06ff1c3（修）、6e86e52（测试：改成静态导入）、8f4dab7（测试：拖动带的断言收紧）、93e1884（测试：ui 支持文件也改静态导入），之后是文档提交。

处置：
- major 1（消息区「重新载入」整窗重载，落到 `session.latest`）：d54d204 在 `session-basics-errors.spec.ts` 加两例（有 Run 时点「停止任务」、没有 Run 时无提问）：先把 CUR 归档，让 `session.latest` 不是 CUR，抛错后点「重新载入」，断言回来的还是 CUR（首条用户文字是夹具里 CUR 的首句、末条是「继续写。」）、`navigations()` 为 0、`chat.stop` 为 1（没有 Run 时 0）、第二轮不再抛、`renderer.error` 只多一行。先红的原因：旧代码 `window.location.reload()` 整窗重载，回到 `session.latest`（跳过已归档），断言的会话不对；e2e 没在本地跑，同样的步骤在无头 Chromium 桩里旧代码红、新代码绿。95d80fd：`App.tsx` 的 `switchTo` 与 `reloadWindow` 合成 `openById(sessionId, again)`，过 `leave(...)` 之后按 id 读尾部再 `show`；`again` 时重载计数加一，消息区边界的 key 是「会话 id 加计数」，同一个 id 重新画。接缝一轮用完不再抛（`sessionStorage` 的键），修复没有重抛接缝。
- major 2（验收 29 第一例 `.last()` 只看第二段文字）：938dba9 改看整条 `assistant-message`，两段都断言（「还在写」与「，写完了。」）；`before` 取在 `flushRendererErrors` 之后，与整窗那一例一致；第 119 行之后的步骤（出错界面不再出现、过 500 ms 仍没有）对照实现重读过，没有再发现别的问题。
- N1、N2、N7、N12（c74b3c6，都是 `session-basics-earlier.test.ts` 新加的用例）：N1 失败后滚动（0、300、599 px）不再读；N12 的表里加「恰好一屏（scrollTop 600、clientHeight 600）不读」一行；N2 开窗不满 200 行（0、2、120、198 行）是 `start`、恰好 200 行是 `idle`；N7 见下。这几条在当前代码上本来就绿（是没人守的行为，不是 bug 复现），所以不存在「先在现有代码上红」；它们各自对应的突变下红，见下面 M75–M78。
- N7（上翻回来的页上有 Agent 调用，要不要读它的子任务）：先查 spec。presentation-r1（已 implemented）§结算行与不变量 5 要求子会话的调用并进结算行、读 `session.messages` 的 `handoff.childSessionId`；一页新接上来的消息里有 Agent 调用，不读就画不出这一行，所以 `loadEarlier` 末尾的 `#refreshChildren()` 是 spec 要求的，现状合规；只补测试，没有加行为，plan 的 Open 里不用记。
- spec 正文与修订记录：读在途时用户又滚动过的，钉在页接上之前最后一次滚动时最上面的那条（只收紧）；另外按评审的「重新载入按 id 重新打开」「出错界面的焦点落点与拖动带」写进正文，修订记录最后一条写全。
- 焦点（61e3f3e 测试、06ff1c3 修）：两种出错界面出现后焦点落在标题（`tabIndex=-1`，`useEffect` 里 `focus()`），一次 Tab 到「重新载入」；与仓库里对话框的做法一致（`GrantDialog` 的 `initialFocus` 落在安全的一端、`ApprovalCard` 的 `tabIndex={-1}`）。e2e 在验收 29、30 各加标题 `toBeFocused` 与 Tab 后按钮 `toBeFocused`。
- 拖动带（同上两个提交）：`WindowError` 顶上放一条 `app-drag` 带（高 `ctl-h-lg`），按钮在带外；单测 61e3f3e 渲染 `WindowError`，要求有 `app-drag` 元素且其中没有 `<button`，8f4dab7 改成按嵌套深度逐个 `app-drag` 元素查。真正的拖动只有 macOS 上才有，e2e 看不到，这一条只有单测守。
- 「失败后再滚动不自动重试」（评审第 9 条）：行为不变；owner 2026-12-05 点名同意，spec 修订记录把它从「澄清（只收紧）」挪出来单列为「改动」，问题与选项原文记在 decisions.md「owner 原话」。
- 相关测试（第 10 条）：6e86e52、93e1884，查到的与结果见下面「related」一段。

测试改动：apps/desktop/e2e/session-basics-errors.spec.ts · 验收 29 第一例（消息区出错、Run 在途） · 断言从 `assistant-text` 的 `.last()` 改成整条 `assistant-message` 并多断言第一段，`before` 前加刷日志；原来的断言只看第二段、近乎没断言，改后更严，不是改弱（938dba9）。
测试改动：apps/desktop/test/session-basics-earlier.test.ts · 只新加，既有用例不动（c74b3c6）。
测试改动：apps/desktop/e2e/session-basics-errors.spec.ts · 验收 29、30 · 只新加（重新载入两例、焦点断言），不动原有断言（d54d204、61e3f3e）。
测试改动：apps/desktop/test/session-basics-error-views.test.ts · 新文件，拖动带一例（61e3f3e），8f4dab7 收紧，没有旧断言可改。
测试改动：apps/desktop/test/support/session-basics-page.ts、session-basics-page-flow.ts、session-basics-ui.ts 与 session-basics-boxes.test.ts · 把拼出来的路径动态导入改成静态导入（6e86e52、93e1884）；适配器的形状不变，没有改任何用例的断言，只是让 `vitest related` 找得到；缺导出时仍是那一例报错，不是整个文件。

实现验证：没启动 Electron，没在本地跑 e2e。无头 Chromium 加 `window.tenon` 桩（草稿目录，不入仓库）里：旧代码点「重新载入」后窗口导航、回到别的会话，新代码按 id 回到出错的那个会话，没有导航，`chat.stop` 次数对；两种出错界面出现后焦点在标题上、Tab 到按钮。

检查（9 个提交加文档提交之上）：`pnpm format:check`、`pnpm lint`（含 `i18n:check`、`colors:check`、`copy:check`、`tape:check`）、`pnpm typecheck` 无报错；全量 `pnpm vitest run --maxWorkers=2`：3 个文件败、371 过、4 跳过（378 个文件），6 例败 6897 例过 150 跳过，败的还是沙箱里 `spawn EPERM` 的 `stop-tree`（4 例）、`file-bridge-fs`（1 例）、`snapshot-git`（1 例）。`--mutants` 整个门禁没在本机跑。

related：`vitest related <文件>` 跟静态导入和字面量的动态导入，不跟变量路径的动态导入。6e86e52 之前，测试支持文件（`support/session-basics-page.ts`、`session-basics-page-flow.ts`）与 `session-basics-boxes.test.ts` 用变量路径导入，下面几个文件 `related` 找不到任何测试（实测 No test files found），`--mutants` 对它们的突变退回全量门禁：`lib/session-boxes.ts`（M46、M47、M56）、`lib/session-select.ts`（M51–M53、M61、M64）、`lib/session-page.ts`（M58–M60、M62、M63、M65）、`lib/earlier.ts`（M66、M72）、`main/render-throw-seam.ts`（M73、M74）。6e86e52 改成静态导入。93e1884 补 `lib/session-list.ts` 的 M45（`sidebarBody`）：它有别的测试静态导入，`related` 找得到测试但找不到杀它的那一例（只经 `support/session-basics-ui.ts` 的变量路径），所以 `related` 全绿、退回全量才被杀；`support/session-basics-ui.ts` 一并改成静态导入。6e86e52 之后把登记在这份 log 里的突变逐个打上、只跑 `vitest related`，只有 M45 全绿；93e1884 之后 M1、M2、M3、M20、M28–M80（含 packages/kernel 的 M1、M3）全部变红，每个文件恢复后 `git status` 干净。session-basics 的测试里还剩一处变量路径导入：`session-basics-sidebar.test.ts` 里读 `INITIAL_FOLDED`（`runtime/session-ui.ts`）的一例；`runtime/session-ui.ts` 没有登记突变，没动。

### 突变 M75 · session-basics 验收 28 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/earlier.ts
原文：
```
  return top.earlier === 'idle' && top.scrollTop < top.clientHeight
```
改成：
```
  return (top.earlier === 'idle' || top.earlier === 'failed') && top.scrollTop < top.clientHeight
```

### 突变 M76 · session-basics 验收 27 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
earlier: rows.length < RESTORE_LIMIT ? 'start' : 'idle',
```
改成：
```
earlier: 'idle',
```

### 突变 M77 · session-basics 验收 28 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/session-store.ts
原文：
```
    // An Agent call on the page has child rows to read, as one of the tail does.
    void this.#refreshChildren()
```
改成：
```
    // An Agent call on the page has child rows to read, as one of the tail does.
```

### 突变 M78 · session-basics 验收 27 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/earlier.ts
原文：
```
  return top.earlier === 'idle' && top.scrollTop < top.clientHeight
```
改成：
```
  return top.earlier === 'idle' && top.scrollTop <= top.clientHeight
```

### 突变 M79 · session-basics 验收 30 · 门禁 test

文件：apps/desktop/src/renderer/src/components/shell/ErrorBoundary.tsx
原文：
```
      <div className="app-drag ctl-h-lg shrink-0" />
```
改成：
```
      <div className="ctl-h-lg shrink-0" />
```

### 突变 M80 · session-basics 验收 30 · 门禁 test

文件：apps/desktop/src/renderer/src/components/shell/ErrorBoundary.tsx
原文：
```
      className="flex h-screen w-screen flex-col bg-surface-0 text-center"
```
改成：
```
      className="app-drag flex h-screen w-screen flex-col bg-surface-0 text-center"
```

突变（本轮）：登记 M75–M80，都在工作树上实跑过，`vitest related` 就变红，恢复后原样：M75 红在「失败后滚动不再读」的三例（0、300、599 px，验收 28），M76 红在开窗不满 200 行的四例（0、2、120、198 行，验收 27），M77 红在「上翻回来的页上有 Agent 调用，读它的子任务」一例（验收 28），M78 红在「只在离顶部不到一屏时读」一例（恰好一屏那一行，验收 27），M79、M80 都红在 `session-basics-error-views.test.ts` 的「拖动带」一例（验收 30；M79 去掉带，M80 把 `app-drag` 放到整窗根上，按钮落进带里）。不登记：重新载入按 id 重开、焦点落点（只有 e2e 杀得了）。

## 更正 · 2026-12-05 · 段 4 的实现记录

上面「实现 · 2026-12-05 · 段 4」几处写得不对，原文不动，在这里更正：
- M66（`lib/earlier.ts`，`< top.clientHeight` 改成 `< top.clientHeight / 2`）红的例是 300/600、599/600、700/900（scrollTop/clientHeight），不是「599/600、700/900、0」：scrollTop 为 0 时两个式子都成立，这一例杀不了它。评审第 1 轮指出，已按实测重看：三个红例是上面这三个。
- 那一段把「失败后滚动不自动重试」算进六处只收紧的澄清，说「不需要 owner 点名」，不对：这是改了 spec 原文的触发句（字面上失败后再滚也会读），是改动不是澄清。owner 2026-12-05 点名同意，spec 修订记录已拆成「五处澄清」与单列的一条「改动」；那一段的「六种读法」应读作五处澄清加这一处改动。
- 那一段说 M66、M72、M73、M74 的 `vitest related` 找不到测试、`--mutants` 退回全量：6e86e52 起已经找得到，plan 的 Open 对应一条已更新。

## 评审 · 2026-12-05 · 审过 1003a81

结论：不通过（实现评审第 1 轮，全量，heavy：阻断 0、主要 2、建议 8；另有 1 处澄清要 owner 点名）    评审：新上下文子 agent（Opus），只读；读了 spec §未读、上翻、错误边界 §一直要成立的规矩 §防谁和怎么定级 §对 02 的增补 验收 27–31 与修订记录最后一条、02 §离开会话、decisions、本文件「实现 · 2026-12-05 · 段 4」、plan、4460a40..1003a81 的全部代码与测试；e2e 没在本地跑，看的是 CI（#127，1003a81）：330 过、1 败（验收 29）、6 跳过，27、28、30 绿
突变：实跑登记的 M66–M74 共 9 个，在 5 个文件（139 例）上各红在本意那一例；M66 红的是 300/600、599/600、700/900（上一条记录写的「0」不对）。另出 5 个：N15（读回来后用读之前取的 model）被「流式中读更早一页」那例杀死；N1（`wantsEarlier` 在 failed 也读）、N2（打开时一律 idle）、N7（读页后不读子任务记录）、N12（正好一屏也读）在 `--project desktop` 全量（227 个文件）上存活，失败的只有沙箱已知的 6 例；运行后 `git status` 干净
原文：私有笔记（另记）。
发现：
- [major] 消息区「重新载入」是整窗重载：回来的是 `session.latest`（最新、没归档的），New Chat 开的窗口回到空白新对话，也不续跑；spec §对 02 的增补 写的是过离开确认「之后按第 4 条切换」（02 §离开会话 第 4 条：按 id 读尾部、换 key 重挂、`approval.current`、`approval.resume`） · 证据：`App.tsx` → `reloadWindow` 是 `leave(() => window.location.reload())`，恢复 effect 取 `sessionLatest`、`resumeOnOpen: false`，`startsNewChat` 时跳过恢复；照做：侧栏点开一个不是最新的（或已归档的）会话 → 消息区出错 → 「重新载入」→ 显示的是最新的那个会话；验收 29 只走「留在这里」，「停止任务」之后落在哪里没有用例；定级表没有对应行，按段三第 1 轮同类（正文与实现不符）定 major · 已修 95d80fd
- [major] 验收 29 的 e2e 在 CI 上红，错在测试的断言：`heldReply` 的两段文字是两个 text 块，`assistant-text` 每块一个，`.last()` 只拿到「，写完了。」 · 证据：CI e2e（run 47486774277）`session-basics-errors.spec.ts:119` 期望含「还在写」实得「，写完了。」，之前的断言都过了；`test/support/fake-anthropic.ts` 每个 text 步骤开一个 content block；`StreamdownText` 每块一个 `data-testid="assistant-text"`；通过的标准要每条验收的用例全绿 · 已修 938dba9
- [建议] ③「失败后滚动不自动重试」没有测试，`wantsEarlier` 表也缺「正好一屏」 · 证据：突变 N1、N12 全量存活；单测表没有 failed 行和 600/600，e2e 28 失败后没有再滚动 · 已修 c74b3c6
- [建议] 打开时不满 200 行就是 `start` 没有测试：改坏后短会话滚到顶会多读一次、闪一下「正在加载」 · 证据：突变 N2 全量存活 · 已修 c74b3c6
- [建议] 更早一页里的 Agent 调用不读子任务记录没有测试（夹具只有 Read） · 证据：突变 N7 全量存活；尾部那页在 `open()` 里读子任务 · 已修 c74b3c6
- [建议] 读在途时又滚动，钉的是页接上之前最后一次滚动时最上面那条，正文写「读之前」；实现更合理（不把正往上滑的用户拉回去），应补进正文与修订记录（澄清） · 证据：`EarlierTop` → `onScroll` 的 loading 分支重取 `pin` · 已修 7219864
- [建议] 出错界面出现后焦点落到 body（输入框随消息区卸掉；spec 没写焦点去处） · 证据：`MessageAreaError`、`WindowError` 没有焦点处理 · 已修 06ff1c3
- [建议] 整窗出错界面在 macOS 上拖不动窗口 · 证据：`hiddenInset` 标题栏，拖动区只在 `.app-drag`（theme.css），`WindowError` 整窗替换后没有它 · 已修 06ff1c3
- [建议] 上一条记录 M66 红的三例写错一处（「0」应为 300/600） · 证据：实跑 M66 的失败用例名 · 已修 7219864
- [建议] e2e 29 取 `before` 之前没 flush，启动后若已有一串未写计数的相同 `renderer.error`，会多冲出一行而误红 · 证据：`AppLog` → `merged`/`flushRun`；验收 30 那段是先 flush 再取的 · 已修 938dba9
- 需要 owner 点名：③（失败后滚动不自动重试）不是单纯收紧：原文「离顶部不到一屏时……读」字面上在 failed 也读，这句去掉了这条读；建议同意。major 1 若选保留整窗重载，要改 §对 02 的增补「之后按第 4 条切换」，也要点名。 · 交 owner：2026-12-05 点名同意③（只靠重试钮），原话在 decisions.md「owner 原话」；major 1 照 spec 改了，不用点名
- 其余判过的：澄清 ①②④⑤⑥ 只收紧；接缝在安装版够不着（主进程不读变量、preload 再校验、渲染端没有别的入口），够得着也不在定级表里；`onCaughtError` 记一行、经已有脱敏与截断、没有新增外泄；整窗重载经 `watchOwner` 停 Run；729ff59 没改弱；overview.md 不用改（preload 那行没列 `startsNewChat`，`e2eRenderThrow` 是接缝）；450 条渲染开销没量（spec 已接受）。

## 实现 · 2026-12-05 · 段 4 评审第 2 轮之后

提交（按先后，都在 1b45153 之上，没推送；第 2 轮评审记录由 lead 写，这里不动）：7e42025（只含测试，先红）、2ec95e5（修）、a65ccbc（测试：单测改静态导入），之后是文档提交。

处置：[major] 出错界面无条件抢焦点（06ff1c3 带出的退化）。
- 先红（7e42025）：e2e 一例，`session-basics-errors.spec.ts` 的验收 29「an error that comes while the top bar title is being edited leaves the focus, the typed words and the name alone」：回复在第一段文字之前就扣住（`wait` 步骤放在 `text` 之前，Run 在跑、文字没到），点开顶栏标题、填「改到一半」，放行；断言消息区出错之后焦点还在标题输入框、值还是「改到一半」、错误界面的标题没拿到焦点、过 500 ms 仍如此、`session.rename` 0 次；按 Esc 标题复原、仍 0 次。单测 `session-basics-error-focus.test.ts` 四例（`takesFocus` 当时不存在，用例在运行时报「Cannot find module」，不是类型检查）。e2e 没在本地跑；同样的步骤在无头 Chromium 加 `window.tenon` 桩（草稿目录，不入仓库）里：旧代码，标题输入框丢焦点并被卸掉，`session.rename` 1 次；侧栏行丢焦点；输入框在消息区里、或焦点在页面上时标题拿焦点（原有行为）。
- 修（2ec95e5）：新增 `lib/error-focus.ts` 的 `takesFocus(active, page)`，`active` 为 null、`body`、`documentElement` 才为真；`ErrorBoundary.tsx` 的 `Heading` 在 effect 里问 `takesFocus(document.activeElement, document)`，整窗那一层传 `always`、照旧无条件拿。判法取「effect 里看 `document.activeElement`」，没有在 `componentDidCatch` 里记：React 提交时先取下旧的消息区节点、再跑 effect，消息区里原有的焦点此时已落到 `body`，与「已落到页面上」是同一条判；`componentDidCatch` 也在提交之后跑，拿不到出错前的焦点，`getDerivedStateFromError` 是静态方法、拿不到实例，要记就得在渲染阶段另写，更绕。新代码在同一个桩里：标题输入框焦点还在、值「改到一半」、`session.rename` 0 次；侧栏行焦点还在；输入框在消息区里、焦点在页面上时标题仍拿到焦点；整窗那一层标题拿焦点、Tab 到按钮、拖动带都在。
- spec：§未读、上翻、错误边界 的那一句加条件，修订记录另加一行（旧行不动）；是收紧，不用 owner 点名。

测试改动：没有改弱任何已有测试，都是新加：apps/desktop/e2e/session-basics-errors.spec.ts（一例）、apps/desktop/test/session-basics-error-focus.test.ts（新文件，四例）。a65ccbc 把单测的变量路径导入改成静态导入，用例与断言没动，只为让 `vitest related` 找得到杀突变的用例。

检查：`pnpm format:check`、`pnpm lint`（含 `i18n:check`、`colors:check`、`copy:check`、`tape:check`）、`pnpm typecheck` 无报错；`apps/desktop/test/session-basics*` 33 个文件 408 例全过（`TENON_SANDBOX_TESTS=skip`）；全量 Vitest 这一轮没重跑（上一轮 6897 过、6 败，都是沙箱里已知的 `stop-tree`、`file-bridge-fs`、`snapshot-git`）；`python3 .sdd/spec-check.py` 只拦评审类（结论「不通过」与「审过之后又改了」），等第 2 轮评审记录与复审。`--mutants` 整个门禁没在本机跑。e2e 没在本地跑，没启动 Electron。

### 突变 M81 · session-basics 验收 29 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/error-focus.ts
原文：
```
  return active === null || active === page.body || active === page.documentElement
```
改成：
```
  return active === null || active === page.documentElement
```

### 突变 M82 · session-basics 验收 29 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/error-focus.ts
原文：
```
  return active === null || active === page.body || active === page.documentElement
```
改成：
```
  return true
```

### 突变 M83 · session-basics 验收 29 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/error-focus.ts
原文：
```
  return active === null || active === page.body || active === page.documentElement
```
改成：
```
  return active === null || active === page.body
```

### 突变 M84 · session-basics 验收 29 · 门禁 test

文件：apps/desktop/src/renderer/src/lib/error-focus.ts
原文：
```
  return active === null || active === page.body || active === page.documentElement
```
改成：
```
  return active === page.body || active === page.documentElement
```

突变（本轮）：登记 M81–M84，都在工作树上实跑过，只跑 `vitest related apps/desktop/src/renderer/src/lib/error-focus.ts` 就变红，恢复后原样：M81 红在「焦点落到页面上，出错界面拿」一例，M82 红在「顶栏标题、侧栏行或框里有焦点，出错界面不拿」与「没有 body」两例，M83 红在「焦点落到页面上」一例，M84 红在「没有焦点，出错界面拿」一例。不登记：`Heading` 问不问 `takesFocus`、整窗那一层传 `always`（要真页面的 effect，只有 e2e 杀得了，e2e 的验收 29 新例与验收 30 守着）。

## 评审 · 2026-12-05 · 审过 1b45153

结论：不通过（实现复审第 2 轮，增量：只看 1003a81..1b45153；阻断 0、主要 1（本轮修复带出的退化）；第 1 轮 2 条主要、8 条建议都已修好）    评审：新上下文子 agent（Opus），只读；读了第 1 轮的发现与处置、修复的 diff、spec §未读、上翻、错误边界 §对 02 的增补 与修订记录最后三行、02 §离开会话、decisions「owner 原话」、log「实现 · 2026-12-05 · 段 4 评审第 1 轮之后」与「更正」；e2e 没在本地跑，看的是 CI（#127，1b45153）：ci、e2e、sandbox-macos 全绿（e2e 19 分 19 秒，含改过的验收 29 与新加的几例）
突变：复审不出新突变；实跑登记的 M75–M80 全部 6 个与 M69、M73，在 3 个文件（50 例）上 8/8 变红，都红在本意那一例；M75、M77、M79 用 `vitest related <被改文件>` 就红；运行后 `git status` 干净
发现：
- [major] 消息区「重新载入」是整窗重载，落到 `session.latest` · 证据：第 1 轮 · 已修 95d80fd，已复审（`openById` 过离开确认后按 id 读尾部、边界 key 带重载计数；「留在这里」原样、「停止任务」先 `chat.stop` 再重开；接缝接住即撤；d54d204 归档 CUR 后两条路都回到 CUR、导航 0 次）
- [major] 验收 29 的 e2e `.last()` 只看第二段文字 · 证据：第 1 轮 · 已修 938dba9，已复审（改看整条 `assistant-message`；CI 见评审行）
- [建议] ③ 失败后滚动不重读没测、表缺「正好一屏」 · 证据：第 1 轮 · 已修 c74b3c6，已复审（M75、M78 红）
- [建议] 打开不满 200 行就是 `start` 没测 · 证据：第 1 轮 · 已修 c74b3c6，已复审（M76 红）
- [建议] 更早一页里的 Agent 调用不读子任务没测 · 证据：第 1 轮 · 已修 c74b3c6，已复审（M77 红）
- [建议] 读在途时又滚动钉哪一条，正文没写 · 证据：第 1 轮 · 已修 7219864，已复审
- [建议] 出错界面出现后焦点落到 body · 证据：第 1 轮 · 已修 06ff1c3，已复审（带出下面那条退化）
- [建议] 整窗出错界面拖不动窗口 · 证据：第 1 轮 · 已修 06ff1c3，已复审（M79、M80 红）
- [建议] 上一条记录 M66 红的三例写错 · 证据：第 1 轮 · 已修 7219864，已复审
- [建议] e2e 29 取 `before` 前没 flush · 证据：第 1 轮 · 已修 938dba9，已复审
- [major] 出错界面一出现就无条件抢焦点（本轮修复带出的退化）：消息区出错由数据触发，用户正在顶栏改标题时，标题拿走焦点，`TitleInput` 失焦即存，打了一半的标题被存下；侧栏行的焦点也被拿走；改名框开着时焦点被陷阱弹回并全选（按 Radix FocusScope 源码推断） · 证据：`ErrorBoundary.tsx` → `Heading` 的 `useEffect(() => heading.current?.focus(), [])` 不看焦点原在哪；顶栏、侧栏在消息区边界外，`AppShell` 只在页开着时给消息区 `inert`；`TopBar.tsx` → `TitleInput` 的 `onBlur={() => finish(true, false)}`；1003a81 上不动焦点，06ff1c3 才加；spec 新句「两种出错界面一出现，键盘焦点落在它们的标题上」没有条件，理由只在焦点原在消息区时成立；定级表没有焦点这一行，按段三第 2 轮同类退化（晚到的删除答复抢焦点）定 · 已修 2ec95e5
- 需要 owner 点名：本轮没有新的（上面那条按收紧改 spec 那句即可；若保留无条件抢焦点才要点名）
- 其余判过的：静态导入没改任何断言、缺导出仍是那一例报错、没有 mock 或模块级状态，隔离不变；7219864 的「读在途时又滚动」「按 id 重开」是澄清，「焦点与拖动带」是收紧（焦点半句要加条件）；③ 单列为改动，owner 原话在问题与选项说明里点了 session-basics（lead 转交，逐字与否无从核对）；旧修订行原地改写、重开后焦点落 body，记以后再说

## 评审 · 2026-12-05 · 审过 b4023a0

结论：通过（实现复审第 3 轮，增量：只看 1b45153..b4023a0；阻断 0、主要 0；第 2 轮的 1 条主要已修好；e2e 以 CI 为准）    评审：新上下文子 agent（Opus），只读；读了第 2 轮的发现与处置、修复的 diff、spec §未读、上翻、错误边界 与修订记录最后一行、log「实现 · 2026-12-05 · 段 4 评审第 2 轮之后」、TopBar 的 `SessionTitle` 与 `TitleInput`、`runtime/session-list.ts` 的行更新、React DOM 提交时的焦点还原；e2e 没在本地跑，看的是 CI（#127）：b4023a0（run 47500464433）评审时待 CI，之后 ci、e2e（19 分 52 秒，含 7e42025 新加的一例）、sandbox-macos 全绿；1b45153（run 47491672246）也全绿
突变：复审不出新突变；实跑登记的 M81–M84 全部 4 个，只跑 `vitest related lib/error-focus.ts` 就 4/4 变红，都红在本意那一例；`Heading` 问不问 `takesFocus`、整窗传 `always` 只有 e2e 杀得了，不登记；运行后 `git status` 干净
发现：
- [major] 出错界面一出现就无条件抢焦点（第 2 轮，06ff1c3 带出的退化） · 证据：第 2 轮 · 已修 2ec95e5，已复审（`Heading` 在 effect 里问 `takesFocus(document.activeElement, document)`，只在 null、body、documentElement 时拿，整窗传 `always`；React 先在 mutation 阶段删掉消息区子树再跑 passive effect，被删元素不在 `restoreSelection` 还原之列，所以原在消息区里的焦点此时已在 body，顶栏、侧栏、模态框、页（inert）里的不动；7e42025 的 e2e 在顶栏改标题时放行文字，断言焦点、值不变、`session.rename` 0 次；`TitleInput` 只在行消失或 `editing` 变化时卸掉，session-list 只合并不清空，不会重挂；验收 29、30 的「标题获得焦点」仍成立）
- 需要 owner 点名：没有（spec 那句加条件，相对 owner 认过的原文是收紧；修订记录另加一行，旧行不动）
- 其余判过的：a65ccbc 只改导入方式，四例断言逐字不变；log.md 本增量只追加（+82/−0）；plan「当前」写「没推送」已过时，记以后再说

## 实现 · 2026-12-06 · 收尾（plan 第 6、7、8 步）

只动文档，没有代码与测试改动。
- 第 6 步 文档同步：`docs/architecture/overview.md`（模块表、数据流「会话列表与删除」、配置与密钥、信任边界「渲染进程」、术语「会话元数据」）与 `docs/ux/components.md`（§1 五行新条目与七处补记、§3 两行、§4 一处补充、§5–7 一行），逐句对过代码；00、01、02 页头的 `Changed by` 共 9 条，与本 spec `Changes` 的 9 项成对。
- 第 7 步 对验收：33 条验收都有测试或标（人工）。验收矩阵改了：13、17、18 的用例名照实际的写（18 原先把两个 e2e 并成了一个名字）；22–25 的层改成「单元、e2e」；27–30 补上段四的用例与突变 M66–M84。登记的突变 52 个（M1–M3、M20、M28、M29、M31、M39、M40、M42–M84），没有撤销的。
- 第 7 步 Open：已定或过时的删掉（页的 Esc 不另登记突变、`--mutants` 的时限、「最近」满 8 行时的焦点）；四条挪进总参考「以后再说」（页的行没有窗口化、点正看着的一行清未读的正文比实现窄、重新载入后焦点落到页面上、改名与标记答的行多读几页）；侧栏行嵌按钮那一条的时机改成待定。
- 第 8 步 清理：#121、#122、#125、#127 四个合并的新增行里没有 `console.log`、`debugger`、`.only`、探针；`test.skip` 3 处与 `it.skipIf` 1 处都有理由；新增的夹具与生成脚本都有测试引用。
- 没做完的：2.5 的 P3 冷热复测与 P2 在 Electron 里复跑，没有记录，仍在 plan Open；全部会话页首次渲染没量；段末走查与验收 32。
- 看到的文字出入，没改 spec：侧栏区头代码里是「对话与任务」，spec 修订记录简写成「对话」；删除确认框在预览答回前「删除」不可点，spec 没写。

## 评审 · 2026-12-06 · 审过 e83f90a

结论：不通过（收尾的文档提交，第 1 轮，全量：e83f90a 相对 dev 43cce7b；阻断 0、主要 2、建议 8）    评审：新上下文子 agent（Opus），只读；读了提交的 diff、spec、plan 与 log，逐句对了 `packages/contracts`、`apps/desktop/src/main` 的 `session.ts` 与 `session-removal.ts`、渲染端的 `runtime/session-list.ts`、`lib/session-list.ts`、`lib/session-menu.ts`、`lib/error-focus.ts`、`App.tsx`、zh-CN 文案；只动文档，没有测试要跑；`spec-check --base 43cce7b` 拦 0 条
突变：只动文档，不出突变；核了验收矩阵的突变列与 log.md 的登记逐号一致（52 个，没有撤销的）
发现：
- [major] overview 数据流「会话列表与删除」第 6 条把消息区错误边界的 key 写成「会话 id」 · 证据：`apps/desktop/src/renderer/src/App.tsx` → `App` 的 key 是「会话 id:重新载入次数」，`openById(..., true)` 靠计数加一换掉出错的边界；components.md 同一处写对了，两份说法不一 · 已修 1bd162b
- [major] 总参考「以后再说」里并进去的 rename、mark 多读几页那一条，改写后意思错了 · 证据：`apps/desktop/src/main/session.ts` → `rowsOf` 从所问会话里最新的 head 往回走，一步 `ROWS_STEP` 50 行，与离列表顶部多远无关；「一页的行数」会被读成 `session.list` 的一页（已是 200）；原文的「一次批量只走一趟」与最坏情况也丢了 · 已修 1bd162b（照原文恢复）
- [建议] overview「作废它的文件夹授权」会被读成撤销「以后都允许」 · 证据：`folder-grants.ts` → `invalidate` 只丢还没答的 token · 已修 1bd162b
- [建议] 清扫的豁免只对 `snapshots/` 成立，原句没分 · 证据：`sweepOrphanFolders` 给 `tool-output/` 传的 `inUse` 是 false · 已修 1bd162b
- [建议] 整窗边界不在 `main.tsx` 最外面，在语言与主题的 provider 里面 · 证据：`main.tsx` · 已修 1bd162b
- [建议] components「会话菜单与单键」归档后的焦点去处少了前提（焦点在行上或菜单开着） · 证据：`App.tsx` → `act` 只在 `held` 时调 `landFocus` · 已修 1bd162b
- [建议] 「回到正看着的会话清任何未读」不该挪进总参考：spec 还是 ready，正文该直接补齐 · 证据：修订记录 2026-12-05 评审第 2 轮那一行的 ② 已记「手动标未读的会话经页回去也会读」，正文只写了一种 · 已修 1bd162b（spec §全部会话页 出口一条补齐，修订记录另加一行；总参考那一项删掉）
- [建议] 验收矩阵 28 行「其余 8 例」数错（那一组是 6 例）、20 行的层漏了单元 · 证据：`session-basics-earlier.test.ts`、`session-basics-page.test.ts` · 已修 1bd162b
- [建议] Open：`snapshots.test.ts` 的偶发失败是 05 的测试，挪进总参考；「修订记录旧行原地改写过」已没有待办，删掉；「拼出来的路径动态导入会让 `--mutants` 退回全量」值得留 · 无证据 · 已修 1bd162b
- [建议] 信任边界那句「会话路由只收会话 id」不严（rename 还收标题、list 收游标），和删连接器「同一级」可以补后果更重 · 证据：`packages/contracts` 的五条路由 · 已修 1bd162b
- 需要 owner 点名：没有（spec 那一句是把正文补到修订记录已记的范围，不放宽）
- 其余判过的：五条路由、列表合并、删除顺序、`secure_delete` 与 WAL、上翻、`takesFocus`、菜单与单键、文案、未读规则都对得上代码；新增文字没有别家产品名与行号；log.md 只追加；00、01、02 的 `Changed by` 与 `Changes` 成对；没有漏同步的现状文档

## 评审 · 2026-12-06 · 审过 0938ce2

结论：通过（收尾的文档提交，第 2 轮，增量：只看 e83f90a..0938ce2；阻断 0、主要 0；第 1 轮 2 条主要、8 条建议都已修好，没有修歪的）    评审：新上下文子 agent（Opus，与第 1 轮同一个），只读；读了修正的 diff，对了 `App.tsx`、`session.ts` → `rowsOf`、`folder-grants.ts` → `invalidate`、`sweepOrphanFolders`、`lib/unread.ts` → `unreadAction`、`session-basics-unread.test.ts`；只动文档，没有测试要跑；`spec-check --base 43cce7b` 拦 0 条
突变：只动文档，不出突变
发现：
- [major] overview 把消息区错误边界的 key 写成「会话 id」 · 证据：第 1 轮 · 已修 1bd162b，已复审
- [major] 总参考里 rename、mark 多读几页那一条改写后意思错了 · 证据：第 1 轮 · 已修 1bd162b，已复审
- [建议] 第 1 轮的 8 条建议 · 证据：第 1 轮 · 已修 1bd162b，已复审（逐条都对上代码）
- [建议] spec 改了一句后全文是 32957 字符，plan 两处还写 32702 · 证据：spec-check 的警告 · 已修（本提交，plan.md）
- 需要 owner 点名：没有。spec §全部会话页 出口一条的补齐判为澄清：批 ready 时页还没有出口；c00ec3d 的正文本来写的是泛指的「它的未读标记随之清掉」，2026-12-05 评审第 2 轮那一行的 ② 也记了手动标的同样会清，79cee78 把正文收窄成一种而没单记；这次只是恢复到已记的范围，实现没动。与 §未读「到下次打开或回到前台才变已读」不冲突：从页回去就是那次「打开」
- 其余判过的：components「会话菜单与单键」里置顶后焦点跟着换组那半句同样只在焦点在行上时发生，没带前提，不是这次改出来的，记以后再说；在页上给正看着的会话标未读，离开页就会清掉，是规则本身的结果，走查时看

## 实现 · 2026-12-06 · 实测（plan 2.5 留下的两件与页的渲染）

只动文档，没有代码与测试改动进仓库。数字与做法在 evidence.md「实测 · 2026-12-06」。
- P3 冷热复测：本机 Node 22.22.0，真的 `sqlite-store.ts`、`listRootSessions`、`childSessionsOf`，5000 个根各 2 个子会话（669 MB），各 5 次取中位数。第一页 200 行热 15.7、冷 151.8 毫秒；读完全部页热 363、冷 2186 毫秒；200 个根找子会话热 290、冷 1907 毫秒。三项六个判据都过，不走投影加列的退路。
- 更正：12-04 的「冷 = 先写一个 5 GB 文件」在这台机器上挤不掉页缓存（照做时冷热一样）；这次用 `msync(MS_INVALIDATE)`，每次用读延迟探测核对。
- P2 在 Electron 里复跑：CI 的 e2e 任务（运行 47564494554 与它前一次，Linux，Electron 44.4.1）。仓库连接上 `secure_delete` 读回 1；发货配置 40 个布局 0 处残留、`-wal` 0 字节；对照组 40 个布局都有残留（357 处）；checkpoint 被挡、v2 升级两例都 0 处残留；真应用经界面删的会话在三个文件里都找不到。Electron 与测试进程加载同一个 better-sqlite3 二进制。
- 全部会话页的渲染：同一批 CI 运行，100、200、500、1000、2000、5000 个根会话。读完之后打开约每行 0.5 毫秒（1000 行 553 毫秒）；5000 行边读边开约 21.7 秒。spec 没有这项预算，等 owner 定要不要修。
- 探针没进仓库：草稿 PR #129（f46bd94、ecf574e），不合并；源码与原始输出在私有笔记。
- plan：2.5 与第 2 步勾上；Open 去掉两条「还没做」，加页慢的一条与 P2 只在 Linux 跑的一条。

## 实现 · 2026-12-06 · 实测记录的更正（评审第 1 轮之后）

- 上一节「12-04 的冷做法在这台机器上挤不掉页缓存」说过头了：这次照做 3 次都没挤掉，只能说这个做法不可靠；12-04 记的冷数字比热的高 3–6 倍，那次挤掉了一部分。这次每轮先把库读热再挤，条件也与 12-04 不同。
- 上一节「200 个根找子会话热 290」取的是 15 次的中位数；按「各 5 次」的口径是 288 毫秒。
- 上一节的对照组是写入时关着 `secure_delete`、只在删除前打开，不是一直关着；「读回 1」来自 Electron 当 Node 跑的那条路，真应用主进程里另开的连接读回 0（驱动默认不开，靠仓库自己设）。
- 5000 行边读边开慢的原因没定位：没量重画次数，行组件是 `memo` 的；只是量级与每到一页整表重画相符。

## 评审 · 2026-12-06 · 审过 2427753

结论：不通过（实测记录的文档提交，第 1 轮，全量：2427753 相对 dev b0ce19e；阻断 0、主要 1、建议 9）    评审：新上下文子 agent（Opus），只读；读了提交的 diff、evidence 与 plan 全文、spec 的资源预算与开放问题、仓库外的两份原始输出与探针源码、`SessionsPage.tsx`、`SessionsPageRow.tsx`、`lib/session-list.ts`；只动文档，没有测试要跑；`spec-check --base b0ce19e` 拦 0 条
突变：只动文档，不出突变
发现：
- [major] 「只写 5 GB 文件挤不掉页缓存」写成了绝对的说法，与同一文件里 12-04 的冷热数字矛盾；log 与 plan 交接里同一句连限定都没带 · 证据：这次 `write5GB` 一组 3 次冷的第一页 21.0、全读 385.0 毫秒，与热的一样；evidence P3 记 12-04 全读热 0.60 秒、冷 1.8–3.9 秒 · 已修 305f1c9（evidence、plan 改措辞，log 另起一节更正）
- [建议] 找子会话的热值 290 取的是 15 次的中位数，与「各 5 次」不一 · 证据：5 次的是 288.2 · 已修 305f1c9
- [建议] 对照组写成「关着 `secure_delete`」，探针实际是写入时关、删除前开 · 证据：探针文件头与输出里 control 的 `readbackBeforeDelete` 是 1 · 已修 305f1c9
- [建议] 「读回 1」与「Electron 主进程」写在一句里，会读成真应用主进程里读到 1 · 证据：读回 1 来自 Electron 当 Node 那条路，真应用里另开的连接读回 0 · 已修 305f1c9
- [建议] 「每到一页整个列表重画一遍」是推断，没量重画次数 · 证据：`SessionsPageRow` 是 `memo` 的，回调有 `useCallback`，`mergePage` 保留已有行对象 · 已修 305f1c9（改成原因没定位，plan Open 的修法选项跟着改）
- [建议] 渲染表说 5000 那档是中位数，格里多数是范围 · 证据：表 · 已修 305f1c9
- [建议] 「CI 的机器比 Mac 慢」没有对比数据 · 证据：没有哪一项两边都量过 · 已修 305f1c9（删掉）
- [建议] #129 还开着，分支删不删没进「需要你」 · 证据：`gh pr view 129` · 已修 305f1c9（进「需要你」；#129 等本 PR 合并后关）
- [建议] Open 的「P2 只在 Linux 跑」不是要办或要定的事 · 无证据 · 已修 305f1c9（删掉，evidence「没覆盖」里有）
- [建议] plan 2.5 的子条重写了一遍数字 · 无证据 · 已修 305f1c9（缩成一句）
- 需要 owner 点名：没有
- 其余判过的：P3 六个数与六个上限、P2 各项、100–2000 五档 30 个渲染数都对得上原始输出；5000 那档与机器型号、库大小没法核（原始输出不在材料里）；log.md 只追加；新增文字没有别家产品名、行号、私有路径

## 评审 · 2026-12-06 · 审过 71187a0

结论：通过（实测记录的文档提交，第 2 轮，增量：只看 2427753..71187a0；阻断 0、主要 0；第 1 轮 1 条主要、9 条建议都已修好，没有修歪的）    评审：新上下文子 agent（Opus，与第 1 轮同一个），只读；读了修正的 diff 与探针源码；只动文档，没有测试要跑；`spec-check --base b0ce19e` 拦 0 条
突变：只动文档，不出突变
发现：
- [major] 「只写 5 GB 文件挤不掉页缓存」说成绝对 · 证据：第 1 轮 · 已修 305f1c9，已复审
- [建议] 第 1 轮的 9 条建议 · 证据：第 1 轮 · 已修 305f1c9，已复审
- [建议] #129 什么时候关，plan 交接与上一条评审记录说法不一 · 证据：plan「记完之后关」，log「等本 PR 合并后关」 · 已修（本提交，plan.md 统一成合并之后关）
- [建议] evidence 写 5000 那档「跑了几次」含糊，探针注释写的是三轮 · 证据：探针源码注释 · 以后再说（审过之后 evidence 不再动；那一档的原始输出在前一次 CI 运行里，次数以它为准）
- 更正上一条评审记录：第 1 轮的第 9、10 条记成了「无证据」，原报告是带证据的（plan Open 节首的收录标准、sdd 核心规则 6）；处置不变
- 需要 owner 点名：没有

## 决定 · 2026-12-06 · 全部会话页行多时慢

owner 看过 evidence.md「实测 · 2026-12-06」的渲染数字后定：不拦 implemented，以后再修（原话「不拦，以后再修」，会话里答的）。spec 不改，不加渲染预算；窗口化仍在总参考「以后再说」。

## 走查 · 2026-12-06（plan 第 9 步，验收 32）

做法：临时的 Playwright 脚本驱动真实应用（owner 的 Mac，当次同意，原话「开始走查」），每一步先断言、再停下给 owner 看；owner 只看不点，逐个场景答对或不对。脚本没有提交；每个场景的录像与 trace 在本机 `.sdd/local/walkthrough/session-basics/`（不进仓库）。正式走之前 lead 在同一台机器上不停顿地排练了一遍（不是 plan 写的 CI 产物或虚拟机）：排练里场景 5、8 各红一处，都是脚本写错（把删除时那一行当成还在；钉位取在失败提示出现之前），改的是脚本，产品没动。

| 场景 | 看了什么 | owner 的话 |
|---|---|---|
| 1 侧栏两组与切换 | 两组与「查看全部」、最近只留 8 行、没任务直接切、有任务先问「停止任务 / 留在这里」、打开能续跑的会话接着跑 | 「对」 |
| 2 行菜单与快捷键 | 菜单三段、U 标未读、P 置顶、R 改名框、D 只开确认框且焦点在「取消」 | 「场景 2 对，继续」 |
| 3 两种改名 | 对话框预填并全选、顶栏原地改名、两处同步、重启后还在、清空回到默认标题 | 「场景 3 对，继续」 |
| 4 归档与取消归档 | 归档没有确认、对话留在屏幕上、取消归档回到「最近」原位 | 「场景 4 对，继续」 |
| 5 删除 | 确认框文案与默认焦点、Esc 不删、删正在看且在跑的会话、后台删除途中关框 | 「场景 5 对，继续」 |
| 6 全部会话页 | 页签、相对时间、未读点、搜标题、多选半选与全选、批量标未读、批量删除的确认框 | 「场景 6 对，继续」 |
| 7 未读 | 没在看时答完出蓝点、打开即消、手动标未读不自己消 | 「场景 7 对，继续」 |
| 8 上翻 | 加载提示、接上 200 条后原来那句不动、读失败与「重试」、翻到第一句 | 「场景 8 对，继续」 |
| 9 两种出错界面 | 消息区出错时侧栏可用、「重新载入」先问再回到同一个会话、整窗出错后重载 | 「场景 9 对」 |

说明与出入：
- 场景 1：owner 问「不是说切过去后当前的继续处吗 现在是只能有一个会话在跑吗」。答：这份 spec 里切走先问是临时做法，后台继续跑是下一份 spec（spec「不做」与 D8=A）；owner 随后答「对」。
- 场景 3 第一遍在 3.3 红、场景 8 第一遍在 8.2 红：两次都是停顿期间窗口里有真实鼠标点击（场景 3 切到了别的会话；场景 8 点了「回到最新」，trace 里那 14 秒脚本没有发输入，画面跳到最底），脚本盯的东西因此不在原位。产品行为与 spec 一致，没有改代码；两个场景各重放一遍全过，owner 的「对」是对重放说的。场景 3 的脚本加了「停顿后回到该会话」的保护。
- 没演到、只由自动测试守的三处：有专用文件夹时确认框多的那句「专用文件夹会保留。」（这台机器上的 Electron 不认测试用的 HOME）；搜索不向后台请求；出错时日志多一行 `renderer.error`。批量删除只看到确认框，点了「取消」，没有真删。
- plan 的 Open 里「删除进行中关框后焦点落到 body，走查时看」一条：场景 5 的第 4 步演了这一刻，owner 没有提出问题，按原定不改，从 Open 删掉。

## 评审 · 2026-12-06 · 审过 f5058a9

独立评审（新上下文，只读，对照 walk.log、走查脚本、spec 验收 32 与 plan）：不通过，major 1、minor 3、建议 3，都改了；改法是下面这一节与 plan，上面「走查 · 2026-12-06」一节不动。核对过没问题的：九个场景、两处变红、28 处停顿与 walk.log 一致；owner 原话逐字一致；log.md 只追加；Status 没动；spec-check 拦 0。评审没能核实的：owner 在会话里的回答、两次变红的原因（见下）、owner 当时实际看到了什么。

| 条 | 级 | 说的是什么 | 处置 |
|---|---|---|---|
| 1 | major | 从 Open 删掉「批量删除途中关框后焦点落 body」的依据不成立：场景 5 第 4 步演的是侧栏单个删除，批量那种没演，焦点在屏幕上也看不出 | 改：这条放回 plan 的 Open，等 owner 说；下面更正 |
| 2 | minor | 场景 8 失败那一遍的录像被重放覆盖；场景 3 失败那一遍的 trace 只在会话的临时目录 | 改：见下面更正第 2 条 |
| 3 | minor | plan 第 9 步勾上了，文字仍写排练在 CI 产物或虚拟机 | 改：plan 那一行补「排练改在本机做，见 log」 |
| 4 | minor | 「owner 只看不点」与「停顿时窗口里有真实鼠标点击」两句打架，没说谁点的 | 改：见下面更正第 3 条 |
| 5 | 建议 | 验收 32 点名的「压暗背景」「细线、悬停底色」没有哪个停顿专门指出 | 改：见下面更正第 4 条 |
| 6 | 建议 | 快捷键 A 没按过；出错界面的「回到列表」只出现、没点 | 改：见下面更正第 4 条 |
| 7 | 建议 | 「搜索不向后台请求」写成只由自动测试守，其实走查脚本当场也数过 | 改：见下面更正第 4 条 |

## 走查 · 2026-12-06 · 走查记录的更正（评审之后）

1. 「删除进行中关框后焦点落到 body」那条 Open 说的是全部会话页的批量删除。走查里场景 5 第 4 步演的是侧栏单个删除途中关框，场景 6 的批量删除只开了确认框就点了「取消」，所以这一刻没演到，焦点在屏幕上也看不出。上一节「按原定不改，从 Open 删掉」不成立，这条已放回 plan 的 Open。
2. 两次变红的依据：场景 3 失败那一遍的 trace 存成本机 `.sdd/local/walkthrough/session-basics/walk-3-failed.zip`。场景 8 失败那一遍的录像与 trace 被重放覆盖了（同名文件）；覆盖之前解出来的那份（动作时间表与截屏帧）存成同一目录的 `walk-8-failed-unpacked.zip`，「那 14 秒脚本没有发输入、红点移到『回到最新』、画面跳到最底」是 lead 当时看这份东西的判断。walk.log 与排练的日志也拷进了同一目录。排练在 owner 说「开始走查」之后做的。
3. 「owner 只看不点」是原定的做法。两次变红时窗口里的点击不是脚本发的；是谁点的没有记录，没有向 owner 求证。
4. 没演到或没专门指出的，补三处：确认框的压暗背景、全部会话页的细线与悬停底色都在屏幕上，但没有哪一步的旁白专门指出；快捷键 A（归档）没按过，场景 4 是从菜单归档的；出错界面的「回到列表」只出现、没有点。另一处写弱了：「搜索不向后台请求」除了自动测试，走查脚本当场也数过请求次数，是 0。

## 评审 · 2026-12-06 · 审过 39e3878

复审第 2 轮（新上下文，只读）：通过。第 1 轮的 7 条都已改，更正与证据对得上（失败那两遍的 trace 里停顿期间都没有脚本动作；场景 5 第 4 步是侧栏单个删除；快捷键 A 没按过；「回到列表」只断言没点）。log.md 只追加，Status 没动，spec-check 拦 0。

| 条 | 级 | 说的是什么 | 处置 |
|---|---|---|---|
| 1 | minor | plan 的「需要你」没算上放回的那条 Open；「交接」没指到评审与更正两节、没提新存的证据 | 改：plan 两处补上 |

评审没能核实的：owner 在会话里的原话与「开始走查」早于排练（排练日志没有时间戳；会话记录里「开始走查」是 05:25，排练日志的文件时间是 05:45）；是谁点的；截屏帧的内容。

## 决定 · 2026-12-06 · 走查之后的三件

走查记录合并（#131）之后，owner 在会话里定了 plan「需要你」里剩下的三件：

- 探针分支 `probe/session-basics-measure`：删。原话「删」。已删，远端与本地都删了（分支头 ecf574e）；探针源码与原始输出在私有笔记，草稿 PR #129 早已关、没合并。
- spec 超字数（32957，上限 25000）：owner 先答「拆或者优化」；lead 看了之后报告每个大节都被代码和测试按节名引用（约 90 个文件），拆或挪节要跟着改引用，在已批 ready 的正文里删四分之一容易削弱要求，建议不拆；owner 改定「不拆，记一笔」。spec 不改；教训记在 plan 的 Open：下一份 spec 从起草就按子阶段分开写。
- 批量删除途中关框后焦点落到 body：原话「先不改」。留在 plan 的 Open。

## 评审 · 2026-12-06 · 审过 f57a7f9

独立评审（新上下文，只读）：通过，minor 1、建议 1。核对过：只动 plan.md、log.md、README.md；log.md 只追加；探针分支远端与本地都没有了，#129 已关未合并；plan 四处说法一致，第 10 步没勾；spec 与 Status 没动；spec-check 拦 0。没能核实：owner 原话，以及 lead 当时对 owner 怎么说的。

| 条 | 级 | 说的是什么 | 处置 |
|---|---|---|---|
| 1 | minor | 「每个大节都被按节名引用（约 90 个文件）」说过了头：90 是提到 session-basics 的全部文件，其中约 60 个只有用例名里的验收号或导入；按节名引用的约 30 个，集中在 §接口 与 §一直要成立的规矩；给你看的一页、外部依据、开放问题、修订记录没人引用 | 改：plan 的 Open 照实数改写；上一节「决定」里那句同样说过了头，以这一行为准；lead 对 owner 也是按 90 说的，回话时更正 |
| 2 | 建议 | Open 开头写「剩下的是要办或要 owner 定的」，这两条已经定了；焦点那条可挪进总参考「以后再说」 | 不改：两条留在 Open 到验收，验收时随 Open 一起清 |

## 验收 · 2026-12-06

owner 原话「session-basics 改 implemented」（对话）。依据是 owner 亲自看过的走查：九个场景逐个答「对」（上面「走查 · 2026-12-06」及其更正），没演到的几处照那两节所记，由自动测试守。验收前 owner 定的事：全部会话页行多时慢不拦（「决定 · 2026-12-06 · 全部会话页行多时慢」）；探针分支删、spec 超字数不拆、批量删除的焦点先不改（「决定 · 2026-12-06 · 走查之后的三件」）。

同一个 PR 里：spec 页头改 Status 并加 `Approved: implemented`，正文没动；总参考阶段表与摘要里这一行改 implemented；plan 的 Open 里四条待办挪进总参考「以后再说」（「session-basics 验收时留下的小项」一行），plan 第 10 步勾上。spec「开放问题」原来写的是「无」加一句说明，按检查的要求改成「（无）」，修订记录记了一行；别的正文没动。

plan 的 Open 里另有两条不是待办、是写法上的教训，不进「以后再说」，留在这里：
- heavy 档的 spec 从起草就按子阶段分开写。session-basics 写到 32957 字符才发现超上限 25000，占字数的几节（§接口 各小节、§一直要成立的规矩）已被约 30 个文件按节名引用，拆或挪都要跟着改引用；owner 定了不拆（原话「不拆，记一笔」）。
- 新加的测试若用拼出来的路径动态导入被改的模块，`vitest related` 找不到它，`--mutants` 会对那个突变退回全量门禁；导入写成静态的（6e86e52、93e1884 的做法）。

## 评审 · 2026-12-06 · 审过 c9f28c1

独立评审（新上下文，只读，对照 AGENTS.md 核心规则、docs/spec-driven-dev.md 与 third-party-licenses 的先例）：不通过，blocker 1、minor 3、建议 2。核对过没问题的：spec 只动了 Status、Approved、开放问题、修订记录四处，原话逐字一致；总参考两处都改了；旧 Open 六条都有去处；plan 第 10 步勾上，验收矩阵抽查 1、7、12、19、30、33 用例都在，32 标人工；log.md 只追加；本地 `trace` 那一条拦完全是本地没有测试报告造成的，CI 的 spec-check 会下载三份报告。没能核实：owner 原话；CI 上报告的实际结果。

| 条 | 级 | 说的是什么 | 处置 |
|---|---|---|---|
| 1 | blocker | 两条教训只记在 log 里，下个会话用不上（细则 6「不要只写在 log」） | 改：测试导入写成静态的，进 AGENTS.md「Development」；heavy 档 spec 起草时按子阶段分开写，进 `docs/spec-driven-dev.md`「待回流 skill」，plan 交接的「下一步」也带上一句 |
| 2 | minor | spec 新加的修订记录行缺第四栏（PR 号）；说结果在「实测 · 2026-12-06」，12-04 的 P2、P3 结果其实在 evidence.md「探针 P2、P3」 | 不改 spec：c9f28c1 之后 Status 已是 implemented，再动正文会被 `frozen` 拦（试过，拦了），也不绕门禁。在这里补记：那一行对应 PR #133；P2、P3 的结果在 evidence.md「探针 P2、P3」，冷热复测在「实测 · 2026-12-06」 |
| 3 | minor | 上一节「验收」里先写「正文没动」、后面又写改了开放问题，前后打架；「按检查的要求」说过了，`later` 只报警 | 改：见下面更正（log 只追加，不回头改上一节） |
| 4 | minor | plan「需要你：无」，交接却写「录像清不清由 owner 说」 | 改：plan 写成这个 PR 合并之后 lead 清掉 |
| 5 | 建议 | evidence.md「全部会话页的渲染」还写「处理：等 owner 定」 | 改：指向 owner 的决定 |
| 6 | 建议 | tamper 的误报也出在 `session-list.db`；检查脚本归 skill 管，根治应记「待回流 skill」，不用改本项目的门禁文件 | 改：从总参考「以后再说」那一行拿掉，记进「待回流 skill」 |

## 验收 · 2026-12-06 · 验收记录的更正（评审之后）

- spec 正文动了一处，不是「没动」：「开放问题」原来写「无」加一句已了结的说明，改成「（无）」，修订记录记了一行。`later` 检查对原来的写法只报警，不是要求；改它是为了不留警告。
- plan 的 Open 六条的去处，以这一条为准：页行多时慢、批量删除的焦点、删除失败提示没有 e2e 三条在总参考「以后再说」（「session-basics 验收时留下的小项」一行）；测试导入写成静态的在 AGENTS.md「Development」；heavy 档 spec 按子阶段分开写、tamper 对二进制夹具的误报两条在 `docs/spec-driven-dev.md`「待回流 skill」；spec 超字数 owner 已定不拆。上一节末尾「留在这里」的两条教训因此不只在 log 里。
- `docs/spec-driven-dev.md`「待回流 skill」原来的占位行「（暂无）」换成了两条，`tamper` 会为这一行报警；没有删改或放宽任何规则。

## 评审 · 2026-12-06 · 审过 4c60361

复审第 2 轮（新上下文，只读）：通过。第 1 轮六条都已按表处置；第 2 条留在 log、不改 spec 正文，按细则 4、6 可以接受；「（暂无）」是占位不是规则，换掉它不需要 owner 批；旧 Open 六条都有去处；log.md 只追加，spec.md 从 c9f28c1 起没动；spec-check 只拦本地没有测试报告的那一条 `trace`。没能核实：CI 上测试报告的结果；owner 原话。

| 条 | 级 | 说的是什么 | 处置 |
|---|---|---|---|
| 1 | minor | AGENTS.md 新加的那条比教训宽：先写测试时模块还没有，变量路径的动态导入是故意的，现有测试里也还有 | 改：限定成「被测模块写出来之后改成静态导入」 |
| 2 | 建议 | log 里写的「探针 P2、P3」在 evidence.md 里不是节名 | 更正：是「探针」一节下面的「P2 · …」「P3 · …」两小节 |

## 修复 · 2026-12-16 · 会话切换时的迟到答复

恢复「对 02 的增补」中「离开会话」和验收 8。基线 `8cc87577` 上两个复现用例均失败。

- `复现：session-basics 验收 8 · 离开会话后迟到的待答查询不能续跑旧会话`（`apps/desktop/test/session-store.test.ts`）。切到乙后，甲的待答查询返回，原来会再对甲发一次 `approval.resume`。`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.open` 在续跑前核对当前订阅，解除订阅的甲不再续跑，同一个会话在 StrictMode 下重新挂载仍只续跑一次。
- `复现：session-basics 验收 8 · 离开会话等待停止时新建对话，迟到的停止答复不能打开旧目标`（`apps/desktop/test/session-basics-switch.test.ts`）。原来停止答复返回后，旧目标覆盖了新对话。`apps/desktop/src/renderer/src/App.tsx` 的 `App` 在发起切换时就记录序号，停止和读取消息返回时都核对。新建、点另一行、从全部会话点回当前行（验收 20）均可使旧切换失效。

本地复测两个用例通过，另覆盖读消息时新建对话。没有改旧断言、续跑条件、授权或 IPC。

复核时补测了「全部会话」的「返回」和 Esc 共用的回调。修前同样会被旧目标覆盖，现由 `App` 的 `closePage` 统一使旧切换失效。四个相关文件共 136 例通过。另有一种先后次序发生在甲仍在屏幕上、乙的消息尚未读回时，按既有问题记入总参考「以后再说」。

## 评审 · 2026-12-16 · 审过 edcedc52

结论：不通过（新上下文，只读，Codex）。真实 React 生产模式与模拟 IPC 复现两条问题。

突变：0 个（本轮不跑，由 CI 的 mutants 跑）。

- [major] 乙完成布局后、甲的普通 effect 清理前，甲的待答查询返回仍会触发续跑。 `apps/desktop/src/renderer/src/runtime/ChatProvider.tsx` 的 `ChatProvider` 改在布局阶段解除旧订阅，复测仅乙续跑一次，保留 StrictMode 断言。处置：已修 c209707f。
- [major] 等待停止答复时点侧栏当前行甲，旧目标乙仍会打开并续跑。 `apps/desktop/src/renderer/src/App.tsx` 的 `App` 在点当前行时使旧切换失效，复测留在甲，不重载、不续跑。处置：已修 c209707f。

## 评审 · 2026-12-16 · 审过 63df9610

结论：通过    评审：#164 第 2 轮，增量：只看 edcedc52..63df9610。对照规格及调用方、会话隔离与生命周期两个视角独立复核，另由新上下文汇总，三者均用 gpt-6.3-astra high。未开自动合并。

突变：本轮新增 0 个，首跑存活 0 个。按增量复审规则只核对上轮两项修复及其影响。

发现：

- [major] 乙完成布局后、甲的普通 effect 清理前，甲的待答查询返回仍会触发续跑。双方均确认修复 · 证据：`apps/desktop/src/renderer/src/runtime/ChatProvider.tsx` 的 `ChatProvider` 在布局阶段管理订阅。`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.attach` 清理时同步中止旧信号、移除旧实例并注销订阅，`SessionStore.open` 在查询返回后检查当前信号。StrictMode 重挂同一实例时读取新信号，`#opened` 防止重复续跑。`apps/desktop/test/session-basics-provider.test.ts` 在乙布局时放行甲的查询，确认甲的普通 effect 尚未清理，最终仅乙续跑一次 · 已修 c209707f
- [major] 等待停止答复时点侧栏当前行甲，旧目标乙仍会打开并续跑。双方均确认修复 · 证据：`apps/desktop/src/renderer/src/App.tsx` 的 `App.openSession` 在重选侧栏当前行时递增 `moves.current` 并清空 `arriving.current`。`apps/desktop/test/session-basics-switch.test.ts` 确认迟到答复后留在甲，仅发出一次停止请求。没有等待中的切换时点当前行不发 IPC，改点第三行只读取最后目标，从全部会话页返回和新建对话的用例也通过 · 已修 c209707f

评审包内 3 个测试文件共 114 项通过，未发现修复引入的退化。同会话出错后重载及焦点行为仅核对调用链。消息区按会话和重载次数重挂，新建实例，旧实例保持失效。窗口焦点监听仍成对注册和移除，仅触发模型刷新。全部会话页返回和切换其他行保留原焦点来源。包内未单列同会话错误重载的执行结果，也未见实际 DOM 焦点断言。

## 实施 · 2026-12-16 · 首屏读取中的刷新

测试改动：apps/desktop/test/session-basics-list-ops.test.ts · 验收 6 的 a re-read is not made · #164 运行 49726158083 和 #167 运行 49727747302 在 M28 的相关及全量门禁均返回「测试进程或钩子异常」。去掉首屏守卫后，重读与首读会等待同一个未释放的应答，先等重读会让用例无法走到次数断言。现在发起刷新立即核对读取次数，放行首读后等待两次操作，再检查失败状态、刷新及调用总数。未改实现、超时或门禁。4 个相关文件的 129 项单测通过，历史重放仅交 CI。

单点核对：a54e580c · 核对 `apps/desktop/test/session-basics-list-ops.test.ts` 验收 6、调用链及对应的 log.md 和 plan.md。刷新发起时 `bridgeOf` 同步记下请求，先断言只读一次，再放行首读并等待两项操作，仍检查失败状态和再次刷新后的总次数。4 个文件 129 项单测通过，M28 重放待新提交 CI 验证 · 通过

## 实施 · 2026-12-16 · 验收 28 的拼页顺序突变

撤销突变 M70：#164 的 CI 运行 49731063132 检出 51 个突变，余下的 M70 找不到原文。`b52e9435` 将 `apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.loadEarlier` 中的拼页操作移至 `apps/desktop/src/renderer/src/runtime/thread-model.ts` 的 `prependRows`。M85 在新位置将较早的一页错放到已有消息之后，保留原意及 test 门禁。

独立评审在 `2ebe3184` 的隔离副本核对，原片段出现 0 次，新片段仅出现 1 次。下列测试文件基线 33 项通过，仅施加 M85 后 8 项断言失败、25 项通过，未发生超时或运行异常。验收 28 的三页拼接用例在重试后首条消息应为 `msg-0050`，实际为 `msg-0250`，跨页工具调用和结果也失去相邻关系。还原后 33 项再次通过。

### 突变 M85 · session-basics 验收 28 · 门禁 test

文件：apps/desktop/src/renderer/src/runtime/thread-model.ts
测试：apps/desktop/test/session-basics-earlier.test.ts
原文：
```
const turns = [...earlier, ...model.turns]
```
改成：
```
const turns = [...model.turns, ...earlier]
```

## 实施 · 2026-12-16 · #165 合流回归

- #165 的 05584630 在 CI 49729290228 第 4 个分片报告验收 16 仍显示旧回复，验收 25 的批量删除未回焦「选择」。已按验收修回，出处与批量回焦复现见 list-and-model-menu 的「合流回归」。
- `session-menu.tsx` 的 useSessionMenu 保留原有回焦回调接口。只有 `ThreadTitleMenu.tsx` 的 ThreadTitleMenu 把回调结果作为布尔值交给菜单，恢复默认回焦判断。归档动作从标题菜单发出后，菜单关闭时尊重已移到输入框的焦点。用真实渲染器与内存桥在无头 Chromium 暂停再释放菜单关闭，修前 3 次 Enter 都落到标题菜单，修后 3 次都从输入框发出 `chat.send`。
- 测试改动：`apps/desktop/e2e/session-basics-archive.spec.ts` · 验收 16 归档后继续发消息（复现） · 控制菜单收起与输入的交错，补输入框焦点和唯一发送调用，保留回复、归档状态与存储断言。
- 构建、格式、lint、类型检查通过。相关 Vitest 11 个文件共 101 项通过。Electron e2e 待 CI。

## 评审 · 2026-12-16 · 审过 92ea9303

结论：通过    评审：#165 第 3 轮（最后一轮），增量：只看 0eaea468..92ea9303 中验收 16、25 的合流回归。规格、用户行为与测试视角（GPT-6），调用链、状态与时序视角（GPT-6），独立汇总（GPT-6）。两视角核至 ae871abd，汇总复核其后合流差异。#164 另审。未开自动合并。
突变：新增 0 个，首跑存活 0 个。增量复审无上轮存活项，历史重放交 CI。

两视角的发现合并如下。「防谁和怎么定级」表里没有对应的焦点问题，按细则 8 普通操作违反验收定为 major。未见跳过确认、误删或越界。

- [major] 验收 16 顶栏归档后按 Enter 仍见旧回复 · 证据：CI 49729290228 的 153191773517 等不到新回复。`session-menu.tsx` 的 useSessionMenu 让原有回焦决定参与渲染，只有 `ThreadTitleMenu.tsx` 的 ThreadTitleMenu 把结果按布尔值传入菜单。归档探针 3 次 Enter 均落在输入框，各发一次 chat.send。桌面用例控制菜单退出和输入的交错，核对焦点、唯一发送、新回复、完成事件、归档、历史消息及待批横幅通过 · 已修 d2b51cfb
- [major] 验收 25 批量删除及部分失败重试成功后未回焦「选择」 · 证据：同次 CI 的 153191773517、153191773621 均在回焦处失败。`SessionsPage.tsx` 的 SessionsPage 按 list-and-model-menu 验收 7 已获批准的一次性标记，等 runBatch 经 afterBatchDelete 提交退出多选后再排帧。提前帧探针 5 次回焦正确，部分失败只重试剩余 1 项，关框后迟到答复保留搜索焦点。桌面用例保留默认取消、确认前零请求、取消保留勾选、精确删除范围、重启及文件夹断言 · 已修 d2b51cfb

菜单修复材料未单列风险清单。复核 SessionRow 和 SessionsPageRow 仍传回调，改名、删除与选择仍等菜单关完只执行一次，弹框期间抑制回焦。验收 16 本次复现覆盖顶栏归档后继续发送，未单独验证从「已归档」列表打开后发送。

CI 49734003001 对应 ae871abd，153208948153 的归档发送、直接删除和迟到答复通过，153208948108 的部分失败重试通过。ae871abd..92ea9303 未改本次回焦代码和对应用例。#164 将旧会话解绑提前到布局阶段，过期切换和续跑会被忽略，#157 的待确认发送未改菜单焦点或删除流程。合流后相关单测 17 个文件 274 项通过，未见新增退化。前置合入 dev 及最新提交完整 CI 仍待核实。

## 整合核对 · 2026-12-16 · session-basics

- #165 验收 16、25 的回归及第 3 轮独立复审已通过。本次 CI 49744069472 的失败在 `apps/desktop/e2e/redraw-groups.spec.ts` 的 `drawn` 与 `apps/desktop/e2e/helpers/steps.ts`，发生在首次绘制的第 4 行，未开始重启对比。这两份文件与 dev 一致。
- 隔离 Linux 上归档与重绘两项在 #165 单独版本连续三次通过。整合版 `29e27f60` 的 24 项中 23 项通过，同一处再次失败。尚不能判断根因。已按重复失败规则暂停并报告，不以重跑代替修复。

## 合流测试 · 2026-12-20 · 步骤重绘

owner 原话（Codex 对话）「两项都批准，继续定位修复 #165，批准 max-effort-notice 增加临时状态，按之前的流程派任务、复审和合并，后台运行」。

- CI 49744069472 和整合版均在第一次绘制时第 4 行未展开。隔离 Linux 记录到按下命中行按钮，获焦时消息区滚动位置由 0 变成 127px，松开和点击落到消息区。单等上一行展开仍会失败，已停止该做法。
- 测试改动：apps/desktop/e2e/redraw-groups.spec.ts · stream-progress 验收 11 · drawn 先把每行滚入视口并聚焦，再按原方式真实点击，展开完成后才继续。保留每行详情可见、答复、回执和重启前后完整结果对比。没有重试、强制点击或固定等待。
- `e0f9b337` 的测试文件在隔离 Linux 连续 5 次通过，相关单测 139 项通过。只核对静止后两次绘制一致，未更改快速点击动画中行的产品行为。

单点核对：e0f9b337 · `apps/desktop/e2e/redraw-groups.spec.ts` 的 drawn 先将行滚入视口并聚焦，仍由 answeredLine 点击展开、断言详情可见，等展开动画结束再读授权行。分组、小结、行句、回执、授权行及重启前后完整比对均保留。隔离 Linux 连续 5 次通过 · 通过

## 合入核对 · 2026-12-20 · #165

- `dd7ea275` 的完整检查 50557551460 共 12 项通过，原失败的 Linux 分片 92 项通过，包含逐行展开与重启对比。独立评审核对后合入 dev，合并提交 `b393ee7c`。
