# 会话与基础可用 · 先核实

这里放这份 spec 依赖的事实（E）和批 ready 之前要跑的探针（P）。事实都读自仓库源码与已冻结的 spec，核实日期 2026-12-04，基于 dev 153f092。界面行为的参照来自 owner 指定的实看，原始记录在仓库外的私有笔记里，这里不转述。

## 事实

### E1 · 01 已定的只追加范围与删除语义
- 结论：会话存储那份把只追加限定在一个 incarnation 之内：删单条消息是追加一条撤回，物理删除只能整段——清空会话是删全部事实再换新 incarnation，删会话是删事实与 `session_head`。两条物理删除都过数据库的维护闸（触发器强制，闸的 `mode` 是 `reset` 或 `delete`），裸 `DELETE` 报错。
- 一手来源：`docs/architecture/01-provider-and-tape/spec.md` 的「开工前裁决」（append-only 下的删除那一行）、§删除语义、§验收标准 第 9 条；`packages/kernel/src/tape/store.ts` → `TapeStore.deleteSession`。
- 什么时候重核：开工前；01 有新的 Changed by 指到 §删除语义 时。

### E2 · 现有的删除流程和它漏掉的
- 结论：`apps/desktop/src/main/session-removal.ts` → `createSessionRemoval` 的 `delete`：同步标记「删除中」并调 `onRemoval`（`index.ts` 接到文件夹授权作废）→ 以 `user-stop` 停根会话的 Run 并等租约 → 读 `session/parent_link` 列出子会话的落盘目录 → `SessionService.deleteSession` → `removeSnapshots`（`index.ts` 接 `host.snapshots.removeSession`，即 `<profileDir>/snapshots/<sessionId>/`）→ 删根与子会话的 `tool-output/<id>/`；删除中 `refuseWhileRemoving` 拒发送类路由。store 抛错时什么都不删；目录删不掉只记日志。
- 结论（漏掉的）：`SessionService.deleteSession` 只删根会话这一个 id（`loop.removalTurn` 里调 `tape.deleteSession(sessionId)`），文件头注释也写子会话的 Tape 比根活得久，所以今天删根会留下子会话的事实。入口只有开发构建里的 e2e 接口 `exposeSessionRemoval`。kernel 的 `removalTurn` 注释同样按「子会话比根活得久」写，`ofLiveTree` 把这种孤儿子会话的待批与可续跑项藏起来；`childOutputFolders` 只读当前 incarnation 的 `session/parent_link`，清空前留下的子会话不在其中。
- 结论（还漏的）：02 §大响应落盘 写明「删目录失败不在启动时清扫」，删不掉的目录永远留着。`DesktopQueue`（`apps/desktop/src/main/queue.ts`）没有按根会话清空的成员，删除后排队与 held 还在主进程内存里。`SessionService.send` 的注释写明不存在的会话由第一次发送建起，删过的 id 会被重建。
- 一手来源：上述文件；`apps/desktop/src/main/index.ts`（`createSessionRemoval` 的接线）；`packages/kernel/src/session/service.ts` → `deleteSession`、`send`；`packages/kernel/src/loop/mailbox.ts` → `removalTurn`、`ofLiveTree`；02 §大响应落盘「删除是 host 的义务」。
- 什么时候重核：开工前（代码会变）。

### E3 · 专用文件夹在哪、02 怎么说的
- 结论：路径是 `<home>/Tenon/workspaces/<userId>/<tenantId>/<sessionId>/`，在 profile 之外，第一次写入或起进程时才建（`apps/desktop/src/main/workspace.ts` → `dedicatedFolderFor`）。02 写明删会话不删它，确认文案写明保留，「一起删 / 移到废纸篓」由阶段 6 的 spec 作为用户勾选的选项来定（开放问题 24）。删除流程注释写明不碰用户选的和专用的文件夹。
- 一手来源：上述文件；`docs/architecture/02-agent-loop/spec.md` 工作区「来源」那一条与「以后再说」里阶段 6 的一行。
- 什么时候重核：开工前。

### E4 · 列表要用的现成数据
- 结论：`TapeStore.listSessions` 按 `updatedAt` 倒序、同时刻按会话 id 升序（`sqlite-store.ts` 的 `ORDER BY updated_at DESC, session_id ASC`），游标 `updatedBefore` 是「严格小于」，返回的也有子会话；端口读取一律 `limit` ≤ `MAX_READ_LIMIT`（1000），超了抛 `TapeReadLimitError`（01 §不变量 第 16 条）；根会话由 `session/profile_set` 的 `subagentOf` 认（`SessionService` 内部的 `rootSessionOf`）。`session_projection.title` 有列、没有写入方；投影能随时从事实重建。`listMessages` 不带游标或带 `beforeOrderSeq` 取尾部，带 `afterOrderSeq` 取游标之后的开头。
- 一手来源：`packages/kernel/src/tape/store.ts`、`packages/kernel/src/tape/projection.ts` → `project`、`packages/kernel/src/session/service.ts` → `latestSession`。
- 什么时候重核：开工前。

### E5 · 迁移与 `tape:check`
- 结论：SQLite 迁移是只往前的编号梯子（`apps/desktop/src/main/tape/sqlite-store.ts` → `MIGRATIONS`，记在 `schema_version` 表），打开比程序新的库时只读一眼就拒开、不动文件。`scripts/check-tape-schema.mjs` 按编号把每条迁移和 `apps/server/sql/` 里的 Postgres 那份配对，并锚到某份 spec 里建 `anchorTable` 的 sql 块：迁移 1 锚 01（`tape_entry`），迁移 2 锚 02（`pending_approval_projection`）。所以迁移 3 可以锚在本 spec。
- 一手来源：上述两个文件；`apps/desktop/src/main/tape/sql/tape.sqlite.002.sql` 文件头。
- 什么时候重核：开工前；有别的 spec 先占了迁移 3 时。

### E6 · 窗口
- 结论：主进程同一时刻只有一个 `BrowserWindow`（没有窗口时才开新的，`index.ts` → `newChat`、`activate`），最小高 520（`apps/desktop/src/main/window-theme.ts` → `MIN_WINDOW_HEIGHT`）。所以「没在看着」只有两种：窗口没有焦点，或窗口显示的是别的会话；渲染端自己就知道。
- 一手来源：`apps/desktop/src/main/index.ts`、上述文件。
- 什么时候重核：加第二个窗口的那份 spec 开工前。

### E7 · 日志
- 结论：应用日志按大小轮转（`apps/desktop/src/main/log/app-log.ts`，默认 5 MB 一份，留若干份），删除流程的失败行带会话 id；界面报错经 `apps/desktop/src/main/log/watch.ts` → `watchRendererConsole` 记成 `renderer.error`。
- 一手来源：上述文件；`session-removal.ts` 的日志行。
- 什么时候重核：开工前。

### E8 · 渲染端测试的条件
- 结论：渲染端单测跑在 node 环境、没有 jsdom，组件按函数调用、走元素树断言；悬停、键盘焦点、省略号、视口位置只能在 Electron e2e 里测，e2e 只在 CI 跑。所以菜单项、快捷键映射、时间分档、多选状态、未读判定都写成 `lib/` 里的纯函数单测，交互另由 e2e 守。
- 一手来源：`apps/desktop/test/renderer-sidebar-chats.test.ts` 等现有渲染端测试；AGENTS.md「Development」。
- 什么时候重核：渲染端测试换环境时。

### E9 · React 19 的错误边界与日志
- 结论：错误边界只在客户端渲染时接住子组件抛的错；`renderToStaticMarkup` 里不接，抛错直接冒出（第 1 轮评审在 React 19.3.0 下用探针脚本实测，输出 `threw: boom`）。接住之后 React 默认的 `defaultOnCaughtError` 自己会调一次 `console.error`；`createRoot` 的选项 `onCaughtError` 能接管它。`main.tsx` 现在用的是不带选项的 `createRoot(container)`。
- 一手来源：`apps/desktop/node_modules/react-dom/cjs/react-dom-client.production.js`（`onCaughtError`、`defaultOnCaughtError`）；`apps/desktop/src/renderer/src/main.tsx`；评审原文在私有笔记。
- 什么时候重核：升 React 大版本时。

### E10 · 能复用的现成件
- 结论：`apps/desktop/src/renderer/src/lib/relative-time.ts` → `relativeTime` 已按「刚刚 / 分钟 / 小时 / 天（7 天内）/ 月日（跨年加年份）」分档，用 `Intl.RelativeTimeFormat` 的 `numeric: 'auto'`，所以 1 天、2 天在 `zh-CN` 是「昨天」「前天」，`en` 是 yesterday。主进程已经用 `webPreferences.additionalArguments` 给渲染端递开关（`index.ts` 里的 `--tenon-locale` 与新对话参数），测试接缝照这个做。
- 一手来源：上述两个文件。
- 什么时候重核：开工前。

## 探针

### P1 · `shell.trashItem` 移专用文件夹（撤）
- 目的：原为「同时移到废纸篓」的勾选项核实两平台行为。
- 结果是 X 就改什么：不再适用。
- 实际结果：不跑。D7 定了 A（2026-12-04，专用文件夹总是留着），本 spec 不用废纸篓。

### P2 · 删除之后库文件里还找不找得到被删的内容
- 目的：D9 定了「删时抹干净」；确认开 `secure_delete` 删、提交后 `wal_checkpoint(TRUNCATE)`，就够让「会永久删除」名副其实。
- 怎么跑：在 SQLite 夹具里建一个消息带哨兵文字的会话，再写几十个别的会话、改几次元数据让页挪动，然后按 spec 删掉它，扫 `sessions.db`、`-wal`、`-shm` 的字节找哨兵。
- 结果是找不到就改：不改，验收 4 就是这个用例。
- 结果是还找得到就改：删除之后再跑一次 `VACUUM`（写进代价：每次删除重写整个库，库大时要几秒），spec §对 01 的增补 与验收 4 跟着改。
- 实际结果：未跑（批 ready 前跑）。已知的一半：2026-12-04 在 `apps/desktop` 下用 Node 加载 better-sqlite3 13.0.3，`:memory:` 库上 `PRAGMA secure_delete` 返回 0，`sqlite_version()` 为 3.53.4，`sqlite-store.ts` 里没有设这个 PRAGMA，即默认不抹；Electron 里用的是同一个包的预编译件，开工时在 Electron 里复跑一次。

### P3 · 几千个会话时开窗读全列表多久
- 目的：`listRootSessions` 每个会话要读一次 `profile_set` 认根、读一次首条消息，全部页读进渲染端；确认几千个会话时不拖慢开窗。
- 结果是 5000 个根会话（各带 2 个子会话）从发第一页到读完全部 ≤ 1 秒就改：不改。
- 结果是超过 1 秒就改：给 `session_projection` 加两列投影（「是不是根」、首条文字的开头），由事实推出，升 `PROJECTION_VERSION` 重建；`listRootSessions` 改成直接查投影。`session_meta` 不放它们（它不由事实推出）。spec §kernel、对 01 的增补与验收 1 跟着改。
- 实际结果：未跑（批 ready 前在 SQLite 夹具上跑）。
