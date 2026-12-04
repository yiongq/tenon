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
