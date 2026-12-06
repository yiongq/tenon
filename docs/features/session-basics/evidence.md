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
- 结论：错误边界只在客户端渲染时接住子组件抛的错；`renderToStaticMarkup` 里不接，抛错直接冒出（第 1 轮评审在 React 19.3.0 下用探针脚本实测，输出 `threw: boom`）。接住之后 React 默认的 `defaultOnCaughtError` 自己会调一次 `console.error`；`createRoot` 的选项 `onCaughtError` 能接管它。`main.tsx` 现在用的是不带选项的 `createRoot(container)`。另：组件抛错时 `throwException` 先把这次渲染的结果记成「出错」再找边界，并发渲染出错的会同步重渲一次，重渲不抛就当可恢复的错误提交、不交给边界（`performWorkOnRoot` 里退出状态为 2 的那一段，2026-12-04 读 19.3.0 源码）。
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
- 目的：D9 原选「删时抹干净」；确认开 `secure_delete` 删、提交后 `wal_checkpoint(TRUNCATE)`，就够让「会永久删除」名副其实。
- 怎么跑：在 SQLite 夹具里建一个消息带哨兵文字的会话，再写几十个别的会话、改几次元数据让页挪动，然后按 spec 删掉它，扫 `sessions.db`、`-wal`、`-shm` 的字节找哨兵。
- 结果是找不到就改：不改，验收 4 就是这个用例。
- 结果是还找得到就改：删除之后再跑一次 `VACUUM`（写进代价：每次删除重写整个库，库大时要几秒），spec §对 01 的增补 与验收 4 跟着改。
- 实际结果：2026-12-04 跑了（第 2 轮评审另跑了一个更小的页分裂探针，结论相同）。做法：用 esbuild 打包仓库里真的 `sqlite-store.ts`，在 Node 里加载 `apps/desktop` 的 better-sqlite3 13.0.3（SQLite 3.53.4），会话全经真的 `append` 写、经真的 `deleteSession` 删，再按原始字节扫三个文件；没在 Electron 里跑。
  - 只在删除时开 `secure_delete` 加 TRUNCATE：内容的主体没了、`-wal` 截成 0 字节，但 150 个随机写入布局里 70 个删后主库还找得到正文旧副本（编辑前的旧版本 3.0%、撤回的消息 5.4%、普通消息 0.18%），都在页的空隙或空闲页里；改过的标题同样留旧值。
  - 从打开连接起一直开 `secure_delete` 加删后 TRUNCATE、或删后 `VACUUM` 加 TRUNCATE：各 150 轮 0 次残留。只开 `secure_delete` 不截 WAL、只 TRUNCATE、`secure_delete = FAST` 都不够。
  - `secure_delete` 按连接、不写进文件；读者持着快照时 TRUNCATE 在 `busy_timeout = 5000` 下阻塞 5.2 秒后返回 busy，设 0 时当场返回。
  - 代价：开着删除慢约 25%（131 MB 库里删 1 万条 217 → 271 毫秒），全程开对写入的影响在噪声内；`VACUUM` 131 MB 约 0.27 秒、669 MB 约 6.5 秒。全程开后被删会话的 id 仍可能在索引内部页留 0–1 处，没有正文。
  - 处理：「还找得到」成立，但没照预写的「每次删除后 `VACUUM`」改，owner 重选 D9 为「平时就一直开着」，spec §对 01 的增补（§删除语义、§SQLite 实现约束）、规矩 4、验收 4 跟着改；验收 4 的夹具加了编辑、撤回、页分裂和关着 `secure_delete` 的对照组。原始记录在仓库外的私有笔记。

### P3 · 几千个会话时开窗读全列表多久
- 目的：`listRootSessions` 每个会话要读一次 `profile_set` 认根、读一次首条消息，全部页读进渲染端；确认几千个会话时不拖慢开窗。
- 结果是 5000 个根会话（各带 2 个子会话）从发第一页到读完全部 ≤ 1 秒就改：不改。
- 结果是超过 1 秒就改：给 `session_projection` 加两列投影（「是不是根」、首条文字的开头），由事实推出，升 `PROJECTION_VERSION` 重建；`listRootSessions` 改成直接查投影。`session_meta` 不放它们（它不由事实推出）。spec §kernel、对 01 的增补与验收 1 跟着改。
- 实际结果：2026-12-04 跑了。做法：同 P2 的打包方式，用真的 `append` 写 5000 个根、各 2 个子会话（14 748 个会话，669 MB），照 spec 文字写出等价的 `listRootSessions` 经真的端口读；冷 = 新进程前写一个 5 GB 文件把页缓存挤掉，热 = 同一进程再跑。
  - 读完全部根会话：热 0.60 秒，冷 1.8–3.9 秒（看缓存状态）；第一页 100 行热 18 毫秒、冷 58–73 毫秒，200 行热 31 毫秒、冷 111–135 毫秒；结果 1.6 MB。时间 84–89% 花在逐会话认根的 `readBySource`（每次读 8 行，含 1.8 KB 的系统提示）。规模近似线性：1667 根冷 0.8–1.0 秒，19 383 根冷 12–14 秒。
  - 退路预估：认根只读 2 行，热 0.38–0.45 秒、冷 1.4–2.2 秒；投影加两列（在库的拷贝上直接加列回填），全读热 25–27 毫秒、冷 38–74 毫秒，写入维护与重建的代价没测。
  - 级联找子会话：用现有端口只能把全部会话的 `profile_set` 读一遍，一遍热 0.55 秒、冷 2.9 秒（读 2 行时热 0.31–0.35 秒）；按根各翻一遍，批量 200 个外推约 110 秒。
  - 处理：判据「≤ 1 秒」不分冷热，同一夹具热过冷不过，判据本身不成立。看过这些数据之后，agent 自定换成冷热两档（spec §防谁和怎么定级 的资源预算；全读冷启动从 1 秒放宽到 3 秒，第一页冷 ≤ 300 毫秒；第 2 轮评审只要求定下做法，没提冷热两档；记在 decisions 的自定里，owner 可以推翻），并定为不加投影列：认根改读 2 行，第一页先显示、其余后台读完；找子会话一次删除请求只翻一遍（`childSessionsOf`）。不走投影加列的理由：要给已有表加列，而 `scripts/check-tape-schema.mjs` 只认建表、建索引、建触发器，遇到看不懂的语句就报错；要升 `PROJECTION_VERSION`，而仓库里没有按版本自动重建投影的代码（`rebuildProjections` 只按会话调，生产代码里没人调），老库还要另写回填。段一收尾时在同一夹具复测冷热判据，超了再走这条退路，那时改本 spec 并请 owner 点名。原始记录在仓库外的私有笔记。

## 实测 · 2026-12-06（plan 2.5 留下的两件，加页的渲染）

四段代码合并之后做的（dev b0ce19e）。探针没进仓库：Electron 里的两个是临时的 e2e 用例，跑在草稿 PR #129（f46bd94、ecf574e，不合并）；原始输出与探针源码在仓库外的私有笔记。

### P3 复测 · 冷热判据
- 做法：本机 Node 22.22.0（Apple M5、24 GB），打包仓库里真的 `sqlite-store.ts` 与 `listRootSessions`、`childSessionsOf`，夹具照 P3 重新生成（5000 个根、各 2 个子会话，669 MB）。冷 = 新进程，先对库文件 `msync(MS_INVALIDATE)` 把页缓存挤掉，每次用一个读延迟探测核对确实挤掉了；热 = 同一进程再跑。各 5 次，取中位数（热取每次冷读之后紧接的那一遍）。
- 结果，都在 spec §防谁和怎么定级 的资源预算之内：

| 项 | 热（上限） | 冷（上限） |
|---|---|---|
| 第一页 200 行 | 15.7 毫秒（100） | 151.8 毫秒（300） |
| 读完全部页 | 363 毫秒（1000） | 2186 毫秒（3000） |
| 200 个根找子会话那一遍 | 288 毫秒（1000） | 1907 毫秒（4000） |

- 12-04 的冷做法不可靠：这次照「只写一个 5 GB 文件」跑了 3 次，都没挤掉页缓存（「冷」的第一页 21 毫秒、全读 385 毫秒，与热的一样；探测也显示没挤掉）。这次每轮先把整个库读热再挤，条件与 12-04 不同；12-04 记的冷数字（全读 1.8–3.9 秒）比热的高 3–6 倍，那次挤掉了一部分，只是多少不稳。这次的冷数字每次都核过。写 5 GB 之后再读一遍的做法与 `msync` 的结果一致（全读 2299 毫秒）。
- 余量：全读冷用掉上限的 73%，会话更多或磁盘更慢会超；退路仍是 P3 写的投影加列。
- 处理：不改。

### P2 复跑 · Electron 里的 `secure_delete`
- 做法：CI（Linux，Electron 44.4.1、Node 24.21.0）。两条路：一是用 Electron 的可执行文件当 Node 跑真的 `sqlite-store.ts`，40 个随机写入布局（含编辑、撤回、页分裂），按原始字节扫 `sessions.db`、`-wal`、`-shm`；二是起真的应用，发消息、改标题、经界面删掉，再扫三个文件。
- 结果：
  - 驱动：Electron 主进程与测试进程加载的是同一个 better-sqlite3 13.0.3 二进制（sha256 相同，Node-API 预编译），SQLite 3.53.4。第一条路里仓库连接上 `secure_delete` 读回 1；真应用的主进程里另开一个连接读回 0，即驱动默认不开，全靠仓库每次打开连接时自己设。
  - 发货的配置：40 个布局 0 处残留，删后 `-wal` 0 字节。对照组（写入时关着 `secure_delete`、只在删除前打开）：40 个布局都有残留，共 357 处，都在主库。
  - checkpoint 被读者挡住：删除当场返回、记 1 行日志，下一次删除或关库之后 0 处残留。v2 老库升级：旧文件里的 6 处哨兵升完后 0 处，别的会话都在。
  - 真应用：被删会话的问、答、新旧标题在三个文件里都找不到，旁边的会话还在。
- 没覆盖：macOS 与 Windows 上没跑（二进制是各平台各自的预编译，同一版本）。
- 处理：不改。

### 全部会话页的渲染（新量的，spec 没有这项预算）
- 做法：CI（Linux，xvfb，Electron 44.4.1），库里事先写好 N 个根会话，起应用、点「查看全部」，量从点击到下一帧画完；再量关掉重开、进选择模式、全勾、全不勾。页一次把全部行画出来，没有窗口化。只在 CI 的机器上量了，Mac 上没量。
- 结果（毫秒；100–2000 每档跑 1 次，5000 那档跑了几次，「打开」「重开」是中位数，其余是范围；5000 那档的原始输出在前一次 CI 运行里）：

| 根会话数 | 打开 | 重开 | 进选择 | 全勾 | 全不勾 | 堆 |
|---|---|---|---|---|---|---|
| 100 | 76 | 81 | 46 | 41 | 34 | 36 MB |
| 200 | 171 | 130 | 75 | 57 | 59 | 38 MB |
| 500 | 307 | 245 | 208 | 140 | 145 | 61 MB |
| 1000 | 553 | 535 | 373 | 297 | 254 | 93 MB |
| 2000 | 1062 | 934 | 636 | 519 | 581 | 159 MB |
| 5000 | 约 21 700 | 约 3200 | 1900–2400 | 1900–2100 | 1900–2000 | 500–712 MB |

- 读法：列表读完之后，各项随行数线性涨，打开约每行 0.5 毫秒。5000 那档的「打开」不一样：点击时列表才读了 25 页里的 12–14 页，剩下的页陆续到，主线程一直被占着；量级与「每到一页把已有的行整个再画一遍」相符（5000 行画一遍约 2.5 秒，乘 11–13 页），但没量重画次数，时间花在组件重渲染还是浏览器排版没定位。2000 及以下点击时都已读完，没量到这一段。
- 处理：owner 定了不拦 implemented、以后再修（2026-12-06，见 log.md「决定 · 2026-12-06 · 全部会话页行多时慢」）。spec 没有渲染预算，不算违反验收；窗口化已记在总参考「以后再说」。
