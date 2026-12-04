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
