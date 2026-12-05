# 会话与基础可用

Status: ready
Approved: ready · 2026-12-04 · 「session-basics 同意 9 处改动，含 deleteSession 改为级联；D5=C、D6=A；session-basics 改 ready」 · 对话
Tier: heavy — 删除会话是真删、找不回，还在 Tape 的库里加一张会话元数据表（D4）
Changes: 00 §本地持久化布局（增补：sessions.db 另放会话元数据表；删会话时没删掉的快照与落盘目录由之后的清扫补删，快照目录经快照宿主删）；01 §存储端口（增补：TapeStore 只增 readSessionMeta、writeSessionMeta，读有上限）；01 §删除语义（增补：删会话同一事务删元数据行，提交后截断 WAL，被读者挡住时当场返回、之后补做）；01 §SQLite 实现约束（增补：打开连接时多设 secure_delete = ON；老库升到迁移 3 的那次打开跑一次 VACUUM）；02 §主进程与 kernel 的循环接口（改动：deleteSession 改为连子会话级联删除；增补：listRootSessions、rootSessionIds、childSessionsOf）；02 §大响应落盘（改动：删目录失败改为删除后与启动时清扫孤儿目录）；02 §离开会话（增补：列表点选等新入口，删除正在看的会话由删除确认代替离开确认，整窗出错先写明会停任务）；02 §界面范围（增补：LeaveRunDialog 的入口不止四个）；02 §启动恢复与发送防护（改动：「最近一个会话」跳过已归档的；认根读法从 8 行改为 2 行）

## 给你看的一页

做什么：把会话管理做到位。侧栏分「置顶」「最近」两组，「查看全部」进全部会话页（进行中 / 已归档、搜标题、多选批量）；每个会话能改名、置顶、标未读、归档、真删除；长会话能一直翻到第一句；界面出错不白屏。

```
侧栏                              全部会话页（侧栏「查看全部」）
 + 新对话                          全部会话            [搜索] [选择] [新对话]
 置顶 ▾                            进行中 | 已归档
   部署清单                          十二月周报                     3 天前
 最近 ▾                              帮我看看这个文件夹          •  11月18日
 ▌十二月周报       ← 当前，高亮       ……           悬停时时间换成「…」
   帮我看看这个…  • ← 未读          点「选择」：☐ 2 项已选  置顶 标未读 归档 删除  ×
   …（最多 8 行）
 查看全部
行的「…」  标为未读 U ｜ 置顶 P · 改名 R ｜ 归档 A · 删除 D（红）
归档 ─► 立刻收进「已归档」，不问；「取消归档」按原来的时间放回
删除 ─► 「删除这个会话？会永久删除，不能撤销。」─► 对话、元数据、快照、落盘输出全删，
                                                  库文件里也抹掉；专用文件夹总是留着
```

例子：你上周和 Tenon 写过一份周报，今天又开了几个新对话。侧栏「最近」列着最新 8 个，周报不在里面。点「查看全部」、点搜索图标打「周报」，只剩一行；点它，消息区换成那次对话，往上滚一直接到你说的第一句。点顶栏的标题改成「十二月周报」、回车；在侧栏它那一行按 P，它进了「置顶」。另有两个试手的会话：在全部会话页点「选择」勾上它俩、点删除，确认框说永久删除、不能撤销，点「删除」，它们连同快照一起没了。

不做：切走后任务在后台接着跑（下一份「后台运行」紧接着做；这一份里切走仍先问「停止任务 / 留在这里」，是临时的）；删会话时动专用文件夹（总是留着）；分享页签（没有分享功能）；加入项目、分区、分组排序筛选的视图菜单（没有项目，下一轮再看）；定时任务和产物的行图标（功能还没有）；按对象类型的全局搜索弹窗（只有会话一种对象，先做页内搜）；搜正文；让模型起标题；归档的撤销提示条；Shift 连选；长会话的虚拟列表。

代价和已知限制：删除找不回。专用文件夹总是留着，里面的文件要删得自己去删。已发给模型服务商的内容、备份里的副本、日志里的会话编号都管不到；库的索引页里可能还留着被删会话的编号（没有内容）。为了删得干净，会话库平时就把释放的空间清零，升级后第一次打开要把整个库重写一遍（669 MB 约 6.5 秒），磁盘不够时这步失败、不再试，升级前的旧残留就留着。界面层若被恶意内容攻破，能不经确认框删会话，和它今天能直接删连接器、自定义厂商同一级，这一份不加防护。装回旧版本会拒开会话库（文件不动）。

还有：点开一个上次没跑完、能续跑的会话（已归档的也一样），会直接接着跑、发请求、跑工具，这是现有规矩，列表只是多了入口。整窗出错时「重新载入」会停下正在跑的任务，出错界面先写明、不另弹框。连接器调用不理停止时删除会卡住，框可以关、删除在后台接着做。自动变未读今天很少见，蓝点主要来自手动标记。归档不停任务；已归档的照样能打开、发消息，发了也不自动取消归档。开窗把全部会话的标题读进内存，会话上千时置顶组和全部会话页要等后台读完才全（几千个会话冷启动约 1–3 秒）；两组的折叠重启后回到展开；翻到头的长会话会变慢。

要你定的：卡都选了（2026-12-04）。D5、D6 你说的是「都按推荐」（D5=C、D6=A），这两张选错难退，批 ready 时请逐张点名一句；D7=A；后台运行另开一份即 D8=A；D9 重选为「平时就一直开着」即 A。还要你点名同意 9 处改动和增补，其中 3 处改已有行为：删会话改为连子会话一起删、删目录失败改为清扫孤儿目录、「最近一个会话」跳过已归档的；其余 6 处是增补（地基那份的数据目录；会话存储那份的存储接口、删除规则、SQLite 约束；agent 循环那份的离开会话、界面范围）。agent 自定 67 项你不推翻就算认了，其中列表加载的判据是看过实测后放宽的（见 plan「需要你」）。

怎么算做完：
1. 侧栏两组、当前高亮、未读圆点、悬停出「…」；点另一个会话换过去，有任务在跑先问；列表跟着变、删过的不回来（验收 6、7、8、33）
2. 行菜单三段、每项单键；已归档的行和顶栏的菜单各自变短（验收 9、10）
3. 改名两种：菜单出小对话框，点顶栏标题原地改；重启还在（验收 11、12、13）
4. 归档立刻生效、不问；取消归档按原时间放回；启动时跳过已归档的（验收 14、15、16、17）
5. 删除先确认、找不回：对话、元数据、快照、落盘输出全删，库文件里也抹掉，删不干净的下次启动补删；专用文件夹总是留着；删了正在看的就开空会话（验收 3、4、18、19）
6. 全部会话页：两个页签、相对时间、空状态、搜标题、多选批量（验收 20、21、22、23、24、25）
7. 没看着时回复结束或等批准就变未读，打开变已读，能手动标（验收 26）
8. 长会话翻到第一句；消息区或整窗出错都有出路（验收 27、28、29、30）
9. 列表、存盘、合约、文案有测试守；你走查观感（验收 1、2、5、31、32）

## 外部依据

- 界面结构和行为对齐 owner 2026-12-04 指定的参照，细节逐条写在 §渲染端；文案、颜色、字体是 Tenon 自己的。
- SQLite：`secure_delete` 按连接设、不写进文件，开着时释放的空间用零覆盖，better-sqlite3 13.0.3 自带的 3.53.4 默认不开；只在删除时开，抹不掉之前编辑、撤回、页分裂留下的旧副本，从打开起一直开才抹得掉；WAL 模式下旧页映像留在 `-wal` 里，`wal_checkpoint(TRUNCATE)` 写回主文件并把 WAL 截成 0 字节，有读者持着快照时它会等满 `busy_timeout` 再返回 busy（P2 实测）。
- React 19：错误边界只在客户端渲染时接错，`renderToStaticMarkup` 里不接；并发渲染里抛错，React 先同步重渲一次，重渲不抛就不交给边界；`createRoot` 的 `onCaughtError` 接管接住的错误的默认日志（E9）。仓库事实见 evidence.md E1–E10。

## 接口

现状（dev 153f092）：读会话只有 `session.latest`、`session.messages`；`session_projection.title` 没人写；侧栏（`apps/desktop/src/renderer/src/components/shell/Sidebar.tsx` → `Sidebar`）只有「新对话」；开窗只读尾部 200 条（`runtime/restore.ts` → `RESTORE_LIMIT`）；没有错误边界。删会话的主进程流程已有（`apps/desktop/src/main/session-removal.ts` → `createSessionRemoval`），只有 e2e 够得着；子会话的 Tape 不跟着删，删目录失败不补删（E2）。

### 存盘：`session_meta`

```sql
CREATE TABLE session_meta (
  tenant_id   TEXT    NOT NULL,
  session_id  TEXT    NOT NULL,  -- 根会话
  title       TEXT,              -- 改过的标题；NULL = 默认标题
  pinned_at   INTEGER,           -- 置顶时刻（毫秒）；NULL = 没置顶
  archived_at INTEGER,           -- 归档时刻（毫秒）；NULL = 没归档
  unread      INTEGER NOT NULL DEFAULT 0 CHECK (unread IN (0, 1)),
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, session_id),
  CHECK (archived_at IS NULL OR pinned_at IS NULL)  -- 已归档的不能置顶
) STRICT;
```

- 迁移 3：`apps/desktop/src/main/tape/sql/tape.sqlite.003.sql` 与 `apps/server/sql/tape.postgres.003.sql`，`scripts/check-tape-schema.mjs` 登记第 3 条、锚在这一块（anchorTable `session_meta`）。只建表；老库那次 `VACUUM` 在 store 代码里跑，不进迁移文件（§对 01 的增补）。投影表不加列，`PROJECTION_VERSION` 不变。
- 它不是 Tape 也不是投影：不进哈希链、不由事实推出、可以就地改，重建投影不碰它。
- 写之前在同一事务里查 `session_head`，会话不存在就不写、回 null。归档的那次写同时清空 `pinned_at`；给已归档的行置顶，store 抛错。

### 合约

`packages/contracts/src/ipc/session.ts` 只增，五条登记进 `registry.ts` 的 `ipcRoutes`；请求都 `.strict()`，会话 id 都是 `canonicalSessionIdSchema`。

```ts
export const SESSION_TITLE_MAX = 200
export const SESSION_FIRST_TEXT_MAX = 200
export const SESSION_BATCH_MAX = 200 // 列表一页、批量一次的上限；sessionIds 为 1..200 个
sessionListItemSchema: { sessionId; title: string(1..200) | null /* 改过的标题 */;
  firstText: string(..200) | null /* 首条用户消息的文字开头 */; activeAt: int /* 投影 updatedAt */;
  pinnedAt: int | null; archived: boolean; unread: boolean }
session.list          { limit: 1..200; after?: { activeAt; sessionId } } → { items; next: cursor | null }
session.rename        { sessionId; title: string(..200) } → { ok: true; item } | { ok: false; code: 'unknown-session' }
session.mark          { sessionIds; pinned?; unread?; archived? } → { items }
session.deletePreview { sessionIds } → { withFolder: int; running: boolean }
session.delete        { sessionIds } → { deleted: id[]; failed: id[] }
```

- `session.list`：有消息的根会话（含已归档），按 `activeAt` 倒序；和 `session.delete` 一样等启动恢复的闸。
- `session.mark`：至少带一项；`pinned: true` 与 `archived: true` 同时出现拒收。它和 `session.rename` 只认已有的根会话，其余 id 不出现在 `items` 里。
- `session.delete`：已经不存在的 id 算 `deleted`（照样清一次它的目录）；不是根会话的、删除抛错的进 `failed`。
- `session.deletePreview`：只看给的 id 里的根会话；`withFolder` 是其中专用文件夹已建出来的个数，`running` 是其中有没有还没收尾的 Run（停下等批准的 Run 已以 paused 收尾，不算）。
- 长度一律按 UTF-16 单位（即 `String.length`；zod 的 `max` 数的是码点，合约里用 `refine` 数），标题按规整前的原文算。

### kernel

`packages/kernel/src/tape/store.ts` 的 `TapeStore` 只增（内存与 SQLite 两个 store 都实现）：

```ts
export interface SessionMetaRow { readonly sessionId: string; readonly title: string | null
  readonly pinnedAt: number | null; readonly archivedAt: number | null; readonly unread: boolean }
export type SessionMetaPatch = Partial<Omit<SessionMetaRow, 'sessionId'>>
/** 1..MAX_READ_LIMIT 个 id，超了抛 TapeReadLimitError；没有行的不在结果里 */
readSessionMeta(sessionIds: readonly string[]): Promise<ReadonlyMap<string, SessionMetaRow>>
/** 会话不存在回 null、不写 */
writeSessionMeta(sessionId: string, patch: SessionMetaPatch, now: number): Promise<SessionMetaRow | null>
```

`packages/kernel/src/session/service.ts` 的 `SessionService`：

```ts
export interface SessionListCursor { readonly activeAt: number; readonly sessionId: string }
export interface RootSessionRow { readonly sessionId: string; readonly activeAt: number; readonly firstText: string | null }
listRootSessions(q: { limit: number; after?: SessionListCursor }):
  Promise<{ items: readonly RootSessionRow[]; next: SessionListCursor | null }>
/** 给的 id 里哪些是已有的根会话；1..MAX_READ_LIMIT 个，超了抛 TapeReadLimitError */
rootSessionIds(sessionIds: readonly string[]): Promise<ReadonlySet<string>>
/** 把全部会话翻一遍，回「根 → subagentOf 指向它的会话」；1..MAX_READ_LIMIT 个根，同上 */
childSessionsOf(rootIds: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>>
deleteSession(rootId: string, children?: readonly string[]): Promise<void> // 已有，改为级联
```

- 认根只用 02 的那条规则：`session/profile_set` 不带 `subagentOf`，没有它的 01 时期会话也算根（`rootSessionOf` 的同一读法）。只读会话自己来源的前 2 行：子会话开头那一批固定是 `session/start`、`session/profile_set`（`packages/kernel/src/loop/mailbox.ts` 里起子会话的 `opening`），`rootSessionOf` 一并从 8 行改成 2 行（P3：认根占全读时间的 84–89%，大头是每次多读的 6 行）。
- `listRootSessions`：只出根会话且 `lastMessageAt` 不为 null 的，次序同 `TapeStore.listSessions`（`updatedAt` 倒序、同时刻按会话 id 升序）。游标：用 `updatedBefore: activeAt + 1` 读，跳过同一 `activeAt` 里 id 不大于游标的行；一页被跳过的行占满就接着读。同一毫秒超过 1000 个会话翻不过去，不防。`firstText`：第一条消息行是 user 且有 text 块时，text 块用 `\n` 连起来截到 200 个 UTF-16 单位，第 200 个是代理对前半时退一位（得 199，照 02 §大响应落盘 的切法），否则 null；kernel 在 `session/service.ts` 另导出 `FIRST_TEXT_MAX = 200`，测试守它与合约的 `SESSION_FIRST_TEXT_MAX` 相等。
- `childSessionsOf`：`listSessions` 分页把全部会话（含子会话）翻一遍（游标同 `listRootSessions`），每个读前 2 行认 `subagentOf`，只回给的根的子会话（含之前各 incarnation 留下的）。端口没有按父会话查的索引，所以一次 `session.delete` 请求只调它一次，不按根各翻一遍。
- `deleteSession(rootId, children?)` 改为级联，在根会话的同一个 `removalTurn` 里依次：照旧先收口根会话等着的子 agent 卡片；要删的子会话 = `children`（传了就用，空数组也算；不传才自己调一次 `childSessionsOf([rootId])`）并上根当前 incarnation 的 `session/parent_link` 列出的（补上翻表之后、停 Run 之前新起的），逐个删；最后删根。每个是一个开闸事务。中途失败时根还在、列得出来，再删一次补完；已删掉的子会话按「Tape 为空」显示。`ofLiveTree` 不动：清空会话仍留着子会话。

### 主进程

`apps/desktop/src/main/session.ts` → `registerSessionRoutes` 接五条路由：

- `session.list`：`listRootSessions` 的一页并上 `readSessionMeta`。`session.latest`：kernel 选中的会话已归档时，取最近一个没归档的、读它的尾部；都归档了回 null。
- `session.rename`、`session.mark`：先用 `rootSessionIds` 筛；`normalizeTitle`（新，同文件）把控制字符换空格、去首尾空白、连续空白并成一个。
- `session.delete`：用 `rootSessionIds` 分出根会话、已不存在的和其余；先把这批根一起记进 `createSessionRemoval` 现有的「删除中」计数（各自删完或失败才减，期间发送与新 Run 都被拒，翻表后新起的子会话只能来自已在跑的 Run，都在 `parent_link` 里），再调一次 `childSessionsOf`；根会话逐个走 `SessionRemoval.delete`（停 Run、等租约、`deleteSession(root, 它的子会话)`、删快照与根和各子会话的落盘目录、作废文件夹授权，E2），再清掉它在 `apps/desktop/src/main/queue.ts` 里的排队与 held（`DesktopQueue` 只增 `dropRoot(root)`），把 id 记进本次运行的「已删除」集合；最后清扫一次孤儿目录。
- 「已删除」集合并进 `refuseWhileRemoving` 的判断：发往删过的 id 的发送类请求拒收，不让第一次发送把它重建（E2）。
- 孤儿目录清扫（`session-removal.ts` → `sweepOrphanFolders`，新）：列出 `snapshots/` 与 `tool-output/` 下名字是 canonical UUID 的目录，逐个用 store 的 `head` 查，本租户没有 head 的算孤儿，起草中的新对话除外（下一条）。`snapshots/` 下的交快照宿主删：调 `host.snapshots.removeSession(id)`（`apps/desktop/src/main/host/snapshots.ts` → `DesktopSnapshots.removeSession`：先等宿主 `ready`，中止并等完进行中的拷贝，删目录，清掉内存里记着的这个会话；没见过的 id 只删目录），清扫自己不碰这个目录；`tool-output/` 下的直接删。每次 `session.delete` 之后跑一次；每次启动在快照宿主 `ready` 之后跑一次（宿主的 `initialize` 先把已有目录认完，清扫再删，两者不交错），不挡启动恢复的闸（孤儿没有 head、也没有会话在用它，列表和路由都碰不到它）。失败只记一行，下次再扫。
- 清扫认得起草中的新对话：选了文件夹、还没发第一句的新对话，宿主已为它建出 `snapshots/<id>/`，store 里却没有 head，它正在用，不是孤儿。清扫先问宿主（`apps/desktop/src/main/host/snapshots.ts` → `DesktopSnapshots.isConfigured`，新）：本次运行里配过工作区的会话不扫；宿主启动时从盘上认出来、本次运行没人配过工作区的目录，仍算孤儿。
- 专用文件夹与用户选的文件夹，删除时一概不碰；`deletePreview` 的 `withFolder` 只用来在确认框里写明它们保留。

### 渲染端

数据：新的 `runtime/session-list.ts` 开窗时把 `session.list` 全部页读进内存，第一页先显示、其余页接着在后台读；读完之前，置顶组、全部会话页和搜索只含已读到的行，全部会话页列表末尾写「正在加载…」；自己的操作就地改；收到 user-message、done、error 事件和窗口回到前台时重读第一页，按 `lib/session-list.ts` → `mergePage(rows, page, { startedAt, deleting, deleted })` 合并（行带本地改动时刻，即用户操作就地改的那一刻）：本窗口删过和正在删的 id 不再并回；某行在这次重读开始之后有本地改动的，保留本地的标题、置顶、归档、未读，只取页里的 `activeAt` 与 `firstText`；不在这一页的行留着；次序按 `activeAt`。

纯函数在 `lib/`：`session-list.ts`（`rowTitle`、`sidebarGroups`、`tabRows`、`matchTitle`、`mergePage`）、`session-menu.ts`（`menuItems`、`shortcutAction`）、`session-select.ts`、`unread.ts`；时间用现有的 `lib/relative-time.ts` → `relativeTime`。显示的标题：改过的标题，否则 `firstText` 的第一句（同 `lib/session-title.ts`），都没有写「未命名对话」；顶栏：用户改过名的取列表这一行的标题（改名后立刻变）；没改过名的用已载入消息算出的整句，不用 `firstText`（它只有前 200 个 UTF-16 单位，而顶栏整句不截，见 docs/ux/components.md「顶栏标题」），已载入的是另一句时（450 条消息的会话只载了尾部）才用这一行的默认标题；还不在列表里的新会话同样用已载入的消息算。

#### 侧栏

- 「新对话」下两组，点组名折叠（▾ / ▸），重启复原为展开。「置顶」：置顶且没归档的，按置顶时刻倒序，没有就不出。「最近」：没置顶没归档的最新 8 个，按最近活动倒序。有任何会话就出「查看全部」（只剩已归档的：两组都不出，只有它）；一个都没有只写「还没有对话」。「查看全部」随全部会话页（段三）一起画，页面没有之前不画（点了没反应的入口不画，docs/ux/components.md）：`sidebarGroups` 的 `viewAll` 照常算；段三之前一个会话都没有写「还没有对话」，只剩已归档的就只留「对话」这个标题、什么也不写（会话是有的，写没有就不实）。
- 加载中「正在加载…」；第一页读失败「会话列表没读出来」和「重试」（重读第一页）；后面某页读失败，已显示的照旧，全部会话页末尾写这两样，「重试」从失败那页接着读。
- 行：标题单行省略、悬停出全名；当前行高亮（`aria-current="page"`）；未读在右侧一个强调色圆点；悬停或键盘焦点在行上时右侧换成「…」。正在看的会话不在两组里时不另加行。侧栏没有筛选框。

#### 行菜单与快捷键

| 哪里 | 菜单（｜ 分段） |
|---|---|
| 没归档的行 | 标为未读 U（未读时「标为已读」）｜ 置顶 P（已置顶「取消置顶」）· 改名 R ｜ 归档 A · 删除 D（危险色） |
| 已归档的行 | 标为未读 U ｜ 改名 R ｜ 取消归档 A · 删除 D |
| 顶栏 ▾ | 置顶 P · 改名 R ｜ 归档 A · 删除 D；已归档时：改名 R ｜ 取消归档 A · 删除 D；没有标未读 |

- 「标为未读 / 标为已读」「置顶 / 取消置顶」的换法三种菜单一样。全部会话页的行菜单在第一段后多一段「选择」（没有快捷键），点了进多选并勾上这一行。
- 单键在焦点在行上、或这一行（或顶栏）菜单开着时生效，大小写、带不带 Shift 一样；带 Cmd、Ctrl、Alt，在输入框里打字，或在多选模式里，不算；菜单里没有的项（如已归档行的 P）按了什么都不做；按住不放只做一次，自动重复的 keydown 不算。D 只开删除确认框。
- 焦点去处：点另一行切换会话后侧栏整个重画，新的当前行取得键盘焦点；焦点在行上（或这一行的菜单开着）时归档，焦点落到它下面一行，没有就上面一行，再没有就落在第一个组名上，连组名也没有（可见的行一个不剩）就落在「新对话」上；置顶、取消置顶后行换了一组，焦点跟着这一行；顶栏标题原地改名，回车或 Esc 收尾后焦点回到标题，失焦保存不拉回。行的无障碍名只是标题，未读是它的描述，行与菜单项带 `aria-keyshortcuts`。

#### 改名、归档、删除

- 改名，从行菜单或 R：居中小对话框「改名」，输入框预填当前标题并全选，「保存」或回车存，「取消」或 Esc 放弃。点顶栏标题（或 ▾ 里「改名」）：原地变输入框并全选，回车或失焦存，Esc 还原。预填的是显示出来的标题（含默认标题）。规整后为空 = 回到默认标题；规整后的结果与现在显示的标题相同（或本来就是默认标题、结果为空）算没改，不发请求。发出第一句之前，标题不能点、没有 ▾。
- 归档：立刻生效，不问、没有撤销提示；行离开侧栏两组和「进行中」，进「已归档」，置顶一并取消。归档正在看的会话，它留在屏幕上、任务照跑。已归档的能打开、能发消息，发了仍在「已归档」。
- 取消归档：立刻回到「进行中」和侧栏，按原最近活动时间排、不顶到最上，不恢复置顶。
- 删除确认框居中、背景压暗：标题「删除这个会话？」（批量「删除 N 个会话？」），正文「会永久删除，不能撤销。」，左「取消」、右「删除」（危险色），焦点在「取消」，Esc 等于取消；没有勾选项。`deletePreview` 有专用文件夹时多一句「专用文件夹会保留。」（02 §工作区 要求写明）；有正在跑的多一句「正在跑的任务会先停下。」
- 点「删除」后按钮写「正在删除…」，「取消」换成「关闭」：关了删除在后台接着做。删完的行消失；有没删掉的：框还开着就写「有 N 个没删掉」；框已被关掉的不再弹框（弹出的模态框会叠在用户正开着的菜单或框上、拿走正在打字的焦点），行回到列表，侧栏底部写同一句「有 N 个没删掉」和一个「关闭」，不抢焦点；按钮回到「删除」，再点只删没删掉的（多选里只勾着它们）。超过 200 个时预览也分批，`withFolder` 相加、`running` 取或。删掉的是正在看的会话：窗口开空白新会话。
- 框不叠：改名框、删除确认、离开确认任一开着时，行菜单与顶栏 ▾ 不打开，已开着的跟着关掉（不把焦点还给触发钮），菜单栏的「新对话」（Cmd+N）不接，不另叠一层；框只由用户自己的操作打开，晚到的答复不弹。

#### 全部会话页

- 「查看全部」打开，盖在消息区上；正在看的会话照旧挂着、任务照跑，点它那一行回到消息区（不问离开）。页内「新对话」过离开确认。
- 大标题「全部会话」；页签「进行中」「已归档」；右侧搜索图标、「选择」、主按钮「新对话」。
- 行：左标题（单行省略），右时间，行间细线；悬停整行底色、时间换成「…」；未读在时间前出圆点；点行 = 换到那个会话（过离开确认）。
- 时间用 `relativeTime`：一分钟内「刚刚」，之后按界面语言的「N 分钟前」「N 小时前」，1 天「昨天」、2 天「前天」（`en` 为 yesterday、2 days ago），7 天内「N 天前」，更早写月日，不是今年加年份。
- 空状态居中一句：进行中「还没有对话」，已归档「还没有归档的会话」；页签里没有会话时（不看搜索词）不出「选择」。
- 搜索：点图标，页签下展开一行输入框（占位「搜索标题…」、右侧 ×），边打边筛当前页签，只比显示的标题、不分大小写；切页签保留搜索词；没有匹配写「没有标题含“…”的会话」；× 或 Esc 清空并收起。
- 多选：点「选择」，页签行换成「☐ N 项已选」、一排图标按钮和 ×，每行左侧出复选框，点行只勾选。表头复选框只管可见行（已读到且合搜索词的）：没勾或半选时点 → 全勾，全勾时点 → 全不勾。「进行中」的按钮：置顶、标为未读、归档、删除；「已归档」：标为未读、取消归档、删除；0 项时不可点。批量是「设为」，不是来回切。× 或 Esc 退出；切页签、改搜索词清空勾选；批量操作成功后退出多选；超过 200 个分批发。

#### 未读、上翻、错误边界

- 未读：根会话的 Run 结束（done、error；停下等批准是 `endReason` 为 paused 的 done；用户自己点「停止任务」停下的不算，`endReason` 为 `user-stopped`）时，窗口没有焦点、显示的不是它、或全部会话页开着 → 标未读。在有焦点的窗口里打开它，或窗口回到前台时消息区正显示它 → 标已读；手动标未读的正在看的会话，到下次打开或回到前台才变已读；本来就是已读的不重复发。
- 上翻：`SessionStore` 只增 `loadEarlier(): Promise<void>` 和快照字段 `earlier: 'idle' | 'loading' | 'failed' | 'start'`；离顶部不到一屏时用 `session.messages` 的 `beforeOrderSeq` 读前 200 条，不满一页是 `start`；视口钉在读之前视口里最上面那条消息。
- 错误边界：新组件 `components/shell/ErrorBoundary.tsx` 两层。消息区一层（以会话 id 为 key）：「这个会话显示出错了」「重新载入」「回到列表」，「重新载入」先过离开确认，「回到列表」打开全部会话页、不停任务。整窗一层：「界面出错了」，一句「重新载入会停下正在跑的任务。」和「重新载入」，不另弹框（离开确认框也在出错的界面里）。
- 日志：`main.tsx` 的 `createRoot` 设 `onCaughtError`，接住的错误只记一行，由已有的界面报错日志记成 `renderer.error`；两层边界自己不再打。
- 测试接缝：非安装版在 `TENON_E2E_RENDER_THROW=message` 或 `window` 时，主进程经 `additionalArguments` 加 `--tenon-render-throw=<值>`（同已有的 `--tenon-locale`，按 `isPackaged` 关），preload 读 `process.argv`，在 `window.tenon` 上多暴露一个字段 `e2eRenderThrow: 'message' | 'window' | null`。`window`：页面载入后顶层组件一渲染就抛；`message`：窗口收到某个 Run 的第一条助手文字增量之后，消息区一渲染就抛，所以抛的时候那个 Run 正在跑。触发后每次渲染都抛（React 并发渲染出错会同步重试一次，抛一次就撤会被重试吞掉），直到对应那层边界接住（`componentDidCatch`）才撤，同时往 `sessionStorage` 记一个键；同一窗口里重载后读到这个键就不再触发，所以只抛一轮。

## 一直要成立的规矩

1. 改名、置顶、标未读、归档只写 `session_meta`，不往 Tape 写事实：前后 `head()` 的 `lastEntryId`、`lastHash` 不变（由测试守）。
2. `session_meta` 每行带 `tenant_id`，store 只读写自己租户的行；别的租户的 id 读回空、写回 null（由测试守）。
3. 元数据只写给 Tape 里存在的会话，查 head 与写在同一事务；已归档的行没有置顶（由测试守）。
4. 删会话后，根与 `subagentOf` 指向它的会话在 `tape_entry`、`session_head`、三张投影表、`projection_cursor`、`session_meta` 里没有一行（提交即成立）；库文件和 `-wal` 里找不到它写进库的文字（消息、工具参数与结果、改过的标题），含之前编辑、撤回留下的旧版本：删除后那次 `wal_checkpoint(TRUNCATE)` 成功就当场成立，被读者挡住时最迟在之后某次删除或下次打开 store 的 checkpoint 成功后成立；会话 id 可能还留在索引内部页里，不算；`snapshots/<id>/` 与各自的 `tool-output/<id>/` 最迟在下次启动后不在（由测试守）。
5. 删会话不碰任何工作区文件夹，专用的和用户选的都不碰：目录和里面的文件都在、内容不变；作废文件夹授权是授权记录，不算碰（由测试守）。
6. 删除只在确认框点「删除」之后发生；菜单和 D 只开确认框（由测试守）。
7. 列表只出根会话；归档、取消归档不改消息，也不改最近活动时间（由测试守）。
8. 同一时刻最多一个顶层会话有进行中的 Run（还没收尾的；停下等批准、暂停的已以 paused 收尾，不算）：列表点选、页内「新对话」、消息区出错的「重新载入」先过离开确认；整窗出错的界面先写明会停任务；归档不停任务（由测试守）。
9. 本窗口删过的 id 不再并回列表；主进程本次运行删成功的 id，`refuseWhileRemoving` 现在拦的那些发送类路由一律拒收，拒法同删除进行中（由测试守）。
10. 搜索只在渲染端内存里做，不发 IPC（由测试守）。
11. 新路由都经 `defineRoute`、`registerRoute`，没有裸 `ipcMain.handle`（没自动化，靠评审）；renderer 不碰 Node（由 lint 守）；新文字走 i18n 两份（由 i18n:check 守）。

## 防谁和怎么定级

- 保护什么：会话不被误删、删错（怕找不回）；删了就删干净（怕留在盘上被读到）；用户的文件夹不被删。
- 边界：渲染端（显示模型输出，按不可信算）→ 主进程，经 contracts 校验；渲染端只给 id，是不是根会话、属不属于本租户、清扫哪个目录都由主进程按自己的数据定。
- 防谁：
  - 手滑的用户：能点任何按钮、按任何键；拿不到一步删除，都要过确认框，焦点默认在「取消」。
  - 带坏参数的请求（渲染端的 bug、被内容带偏的界面）：能发合约允许的任何请求；拿不到 profile 以外的路径（id 必须是 canonical UUID，清扫只动 profile 下两个目录里名字是 UUID、没有 head、宿主也没为它配过工作区的），拿不到别的租户（store 绑租户，01 验收 4）。
- 不防什么：
  - 被攻破的渲染端不经确认框直接调 `session.delete`：它今天已能直接调 `mcp.delete`、`customVendor.delete` 删配置，同一级；靠 renderer 沙箱与内容消毒（00、02）。要更严就改走主进程原生确认框，另开一份。
  - 已发给模型服务商的内容、备份软件里的副本、文件系统层的副本（系统快照、SSD 磨损均衡）：不在本机程序掌控内。
  - 日志里的会话 id 与诊断行：按日志大小轮转过期，删会话不改日志（E7）。
  - 库里索引内部页的分隔键：被删会话的 id 与租户串可能还在，没有消息文字（P2 实测全程开 `secure_delete` 后 0–1 处）。
  - 升到迁移 3 那次的 `VACUUM` 失败（比如剩余空间不够，最多要两个库大小）：记一行、不重试。升级前写入的旧副本只有它抹得掉，失败后删这些老会话仍会留残留；升级后写入的不受影响。
- 资源预算：批量一次最多 200 个 id，超了合约拒收、渲染端分批；`readSessionMeta`、`rootSessionIds`、`childSessionsOf` 一次最多 1000 个；标题与搜索词最多 200 字；列表一页最多 200 行，第一页先显示、其余后台读完；删除逐个串行，每个先等进行中的 Run 停下，不理停止的连接器调用照 02 的停止规矩拖住它，确认框可关。冷热判据（P3 夹具：5000 个根、各带 2 个子会话，共 14 748 个会话；冷 = 新进程且页缓存先被挤掉，热 = 同一进程再跑一次）：第一页 200 行热 ≤ 100 毫秒、冷 ≤ 300 毫秒；读完全部页热 ≤ 1 秒、冷 ≤ 3 秒；一次批量删 200 个根，找子会话那一遍热 ≤ 1 秒、冷 ≤ 4 秒，之后逐个删（典型小会话含 checkpoint 中位 1.4–1.7 毫秒），扫描随会话总数线性增长。
- 定级表：
  - blocker：删了没点名的会话；不经确认框能删；动了任何工作区文件夹；读到或删到别的租户的数据。
  - major：删完后 Tape 或元数据里还有它的行；checkpoint 成功之后库文件或 `-wal` 里还留着它的消息文字或改过的标题；下次启动后目录还在；清扫绕过快照宿主删快照目录；改名、置顶、标未读、归档改了 Tape 或消息；删过的会话被重建。
  - 建议：日志里的残留（已写进不防什么）；删除失败的文案不清楚。

## 对 00 的增补

§本地持久化布局：`sessions.db` 除了 Tape，另放会话元数据表 `session_meta`（改过的标题、置顶、归档、未读，见本 spec §存盘）。它不由 Tape 推出，删掉 `sessions.db` 这些也一起没了。`snapshots/<sessionId>/`（05 的增补）与 `tool-output/<sessionId>/`（02 的增补）删会话时没删掉的，由之后的孤儿目录清扫补删：前者仍经快照宿主的 `removeSession` 删，后者由主进程直接删（规则见本 spec §主进程）。

## 对 01 的增补

- §存储端口：`TapeStore` 只增 `readSessionMeta`（一次 1..1000 个 id，守 §不变量 第 16 条）、`writeSessionMeta`，签名见本 spec §kernel；表见 §存盘（迁移 3，DDL 锚在本 spec）。它不是 Tape 也不是投影：不进哈希链、不由事实推出，可以就地改，重建投影不碰它。
- §删除语义：「删会话」一行在同一事务里另删它的 `session_meta` 行。SQLite 实现在每个删会话事务提交后跑一次 `PRAGMA wal_checkpoint(TRUNCATE)`，这一句前把 `busy_timeout` 临时设 0、跑完设回配置的值（5000）：有读者持着快照时当场返回 busy，不让主进程卡满 5 秒；返回 busy 就记一行，等之后某次删除或下次打开 store 时再做（每次打开 store 也跑一次）。被释放的空间清零靠 §SQLite 实现约束 的 `secure_delete`。「记一行」经 `SqliteTapeStoreOptions` 只增的可选 `log`，`apps/desktop/src/main/tape/open.ts` 接到应用日志。「清空会话」不动元数据。Postgres 那份到云端那一阶段再定。
- §SQLite 实现约束：「每次打开连接依次执行」的五条之后加 `secure_delete = ON`（按连接、不写进文件，所以每次打开都设）：此后每次写释放的空间都清零，编辑、撤回、页分裂留下的旧副本不再留到删会话之后（P2：只在删除时开，150 个随机布局里 70 个删后还找得到旧副本；从打开起一直开为 0）。打开前版本低于 3 的库（有数据的老库），迁移梯子跑完、store 交出去之前跑一次 `VACUUM` 再 `wal_checkpoint(TRUNCATE)`，清掉升级之前留下的旧副本；失败记一行、不重试（见 §防谁和怎么定级 的不防什么）。新建的库不跑。代价：删除慢约 25%，写入在测量噪声内；升级后第一次打开要重写整个库（669 MB 约 6.5 秒，最多要两个库大小的剩余空间）。

## 对 02 的增补

- §主进程与 kernel 的循环接口（改动）：`deleteSession` 从「只删这一个 id」改为级联，多一个可选参数 `children`，规则见本 spec §kernel。`removalTurn` 注释里「子会话的 Tape 比根活得久」只对清空会话还成立；多事务中途失败时根还在、可重删。增补：`SessionService` 只增 `listRootSessions`、`rootSessionIds`、`childSessionsOf`。
- §大响应落盘（改动）：「删目录失败不在启动时清扫」改为：每次删除之后和每次启动时，清扫没有 head 的会话留下的 `tool-output/` 目录，`snapshots/` 下的同样清扫、经快照宿主删，规则见本 spec §主进程。
- §离开会话：第 1 条的入口多三个：侧栏或全部会话页里点另一个会话、全部会话页的「新对话」、消息区出错时的「重新载入」，之后按第 4 条切换（打开能续跑的会话照第 4 条续跑）。归档正在看的会话不算离开。删除正在看的会话不另问离开：确认框写明任务会先停下，点「删除」即同意，删完开空白新会话。整窗出错时界面先写明「重新载入会停下正在跑的任务」，不另弹框。
- §界面范围：`LeaveRunDialog` 一行的「入口四个」按上一条读。
- §启动恢复与发送防护（改动，02 已留给阶段 6 重定）：desktop 的 `session.latest` 选中的根会话已归档时，改取最近一个没归档、有消息的根会话，都归档了回 null；kernel 的 `latestSession` 不变。认根「读法」里的 `limit: 8` 改为 `limit: 2`，`approval.list` 往根会话映射跟着改（理由见本 spec §kernel）。

## 验收标准

（单测）跑 Vitest；（集成）是主进程加真 SQLite 的 Vitest；（e2e）是 Electron e2e，只在 CI 跑，多会话与长会话用事先写好的 `sessions.db` 夹具。用例名带 `session-basics 验收 N`。

1. `listRootSessions`（单测，内存与 SQLite）：子 agent 会话、没有消息行的不出；按 `updatedAt` 倒序；`limit: 2` 分页读 5 个（3 个同一时刻），每个正好出一次；同一时刻的会话比一页多时也翻得过去；`firstText` 取首条用户消息、超 200 截断且不拆代理对，首条不是 user 时为 null；两处 200 相等。`rootSessionIds` 只回已有的根会话（子会话、不存在的 id 不回）；`childSessionsOf` 回每个根的子会话，含根 `resetSession` 之前起的、不含别的根的；两者给 1001 个 id 都抛 `TapeReadLimitError`。
2. 元数据存法（单测，内存与 SQLite）：写了读得回；归档同时清掉置顶，给已归档的置顶抛错；写前写后 `lastEntryId`、`lastHash` 不变；不存在的会话回 null、没有行；`readSessionMeta` 给 1001 个 id 抛 `TapeReadLimitError`；别的租户读回空、写回 null；`rebuildProjections` 之后行还在；迁移 2 的库跑迁移 3，会话一个不少、新表为空；`pnpm tape:check` 通过。
3. 删除清单（集成）：删一个根会话，它有两个现在的子会话和一个清空前留下的子会话、有快照、有落盘输出、在等批准、排着一条消息、有专用文件夹和用户选的文件夹。删完：这些会话在 `tape_entry`、`session_head`、投影、游标、`session_meta` 里都没有行，快照目录与各 `tool-output/` 目录不在，`listPendingRoots` 与 `DesktopQueue` 的排队、held 里都没有它，两个文件夹都在；有进行中的 Run 时停 Run 的调用恰好一次、原因是 `user-stop`；再发往这个 id 的 `chat.send` 被拒；再删一次算 `deleted`。子会话删完、根那步失败时，根仍可列出、子会话 id 读消息为空，再删一次补完；store 抛错时，根和还有 head 的子会话的快照与落盘目录不动，已删掉的子会话的落盘目录由随后的清扫删掉（预期）。一次 `session.delete` 删 3 个根，`childSessionsOf` 只调 1 次（用例数调用）；翻表之后、停 Run 之前根又起了一个子会话，它也被删掉；批里排在后面的根，轮到它之前发 `chat.send` 也被拒。
4. 抹除与清扫（集成，真 SQLite 文件）：
   - 夹具：哨兵是互不相同的令牌串，按整串扫字节。目标会话写几条各带哨兵的消息（含一条约 5 KB 的），接着改写几条（追加新修订，旧版本带哨兵）、撤回几条（追加 `message/retracted`），再写足量的别的会话（至少 40 条、每条约 300 字节，让哨兵所在的页分裂）；改两次它的标题（旧标题也是哨兵）。
   - 对照：同一夹具写的时候关着 `secure_delete`、删的时候打开（测试包住驱动拿到连接，打开后设回 OFF，删前再设 ON），删完 checkpoint 后主库里还找得到至少一段哨兵（只有编辑、撤回、页分裂留下的旧副本才会这样残留，证明夹具造得出它们；找不到这条用例就算无效）。
   - 正式：store 打开后 `PRAGMA secure_delete` 读回 1；删目标会话后，连接开着时和关掉之后，`sessions.db` 与 `-wal` 的字节里都找不到任何一段哨兵。
   - checkpoint 被挡：另一个连接持着读事务时删会话，`deleteSession` 1 秒内 resolve（不卡满 5 秒），注入的 `log` 收到一行；读者结束后再删一个会话或重开 store，之后扫不到。
   - 老库：夹具是迁移 2 时期的 store 写好的库文件（写、删过一个带哨兵的会话，删后还扫得到），连同生成脚本留在仓库里；重开后迁移 3 跑完扫不到，`VACUUM` 只跑这一次（包住驱动数，再重开不跑）。
   - 清扫：`snapshots/` 与 `tool-output/` 下没有 head 的 UUID 目录在启动时和删除后被删，有 head 的、名字不是 UUID 的不动；`snapshots/` 下的经 `removeSession(id)` 删（用例数调用，清扫自己不删这个目录），启动那次在快照宿主 `ready` 之后才列目录；删目录抛错时记一行、下次启动删掉；起草中的新对话（真 `DesktopSnapshots` 上 `setWorkspace` 过、store 里没有 head）的 `snapshots/<id>/` 在删别的会话后仍在、宿主仍认得它，而宿主启动时从盘上认出来、没人配过工作区的 UUID 目录照样被清扫；`deletePreview` 的两个数照 §合约 的定义。
5. 合约（单测）：五条路由在 `ipcRoutes` 里；多余字段、非 canonical 的 id、标题超 200、`limit` 或 id 数超 200、空 id 列表、`session.mark` 一项都不带、`pinned` 与 `archived` 同为 true，都被拒。
6. 侧栏分组（单测）：「置顶」只有置顶且没归档的、按置顶时刻倒序，没有就不出；「最近」是没置顶没归档的最新 8 个；有会话就出「查看全部」，一个都没有只写「还没有对话」；加载中与第一页读失败两种文案，「重试」再读一次；后面某页读失败时已显示的照旧，「重试」从那页接着读；只剩已归档的只出「查看全部」（段三之前它不画，只留「对话」标题，不写「还没有对话」）；两组初始都展开；只读到第一页时，置顶组只出已读到的置顶行，后面的页读到后补进来。
7. 侧栏行（e2e）：长标题单行省略、悬停出全名；当前行带 `aria-current="page"`；未读行有圆点；悬停或键盘焦点在行上出「…」；新会话发出第一句后出现在「最近」最上面并高亮；组名能折叠、展开。
8. 切换（e2e）：点另一行，消息流换成那个会话的尾部，高亮跟过去；有进行中的 Run 先弹「停止任务 / 留在这里」，「留在这里」不切换、`chat.stop` 0 次，「停止任务」恰好 1 次后切换；暂停或空闲时直接切换；点开一个能续跑的会话，`approval.resume` 恰好 1 次。
9. 菜单内容（单测）：三种菜单的项、分段、快捷键与 §行菜单与快捷键 的表一致；未读、置顶时换成「标为已读」「取消置顶」；全部会话页的行多「选择」。
10. 快捷键（e2e）：焦点在行上时 U 切未读、P 切置顶、R 开改名框、A 归档或取消归档，D 开确认框且 `session.delete` 0 次；菜单开着时同样；带 Cmd、Ctrl、Alt，在输入框里，或在多选模式里打这几个字母，什么都不发生；大写同效；已归档行按 P 什么都不发生。
11. 菜单改名（e2e）：改名框预填当前标题并全选；回车或「保存」后行与顶栏都是新标题，重启后还在；Esc 或「取消」不变；清空后保存回到默认标题；没改就保存时 `session.rename` 0 次。
12. 顶栏改名（e2e）：点标题原地出输入框并全选，回车或失焦保存，Esc 还原；▾ 里「改名」同样；发出第一句之前标题不能点、没有 ▾；450 条消息的会话，顶栏默认标题和侧栏那一行一样。
13. 改名规整（单测，主进程）：`normalizeTitle` 去首尾空白，连续空白（JS 正则 `\s`）与控制字符（Unicode Cc 类）并成一个空格；不存在或不是根会话的 id，`session.rename` 回 `unknown-session`，`session.mark` 不回它。
14. 归档（e2e）：点「归档」不出任何框，行离开侧栏与「进行中」、出现在「已归档」；置顶的归档后不再置顶（`session.list` 里 `pinnedAt` 为 null）；前后读回的消息行相同；重启后仍在「已归档」；归档正在看且在跑的会话，它留在屏幕上、`chat.stop` 0 次。
15. 取消归档（e2e）：回到「进行中」和侧栏，位置按原最近活动时间、不在最上（夹具里它比另两个旧），不是置顶。
16. 已归档的会话（e2e）：从「已归档」点开能接着发消息，发完仍在「已归档」；它在等批准时照样出现在待批横幅里。
17. 启动恢复（单测，主进程）：最近的会话已归档时，`session.latest` 回最近一个没归档、有消息的根会话和它的尾部；都归档了回 null；没有归档的时和 kernel `latestSession` 一样；闸放开前 `session.list`、`session.delete` 不应答。
18. 删除确认（e2e）：菜单「删除」或 D 打开确认框，标题、正文、按钮与焦点如 §改名、归档、删除，没有勾选项；Esc 或「取消」后 `session.delete` 0 次；点「删除」后按钮写「正在删除…」，行消失、重启后也没有；有专用文件夹时多出保留那一句；有正在跑的任务时多出停下那一句；删除进行中点「关闭」，框关掉，删完行照样消失。
19. 删正在看的会话（e2e）：它在跑时，确认后窗口收到那个 Run 恰好一条 `user-stopped` 收尾，`chat.stop` 0 次、不弹离开确认，窗口显示空白新会话，待批横幅里没有它；它空闲时，删完同样显示空白新会话。
20. 全部会话页（e2e）：「查看全部」打开，有大标题、两个页签、搜索图标、「选择」与「新对话」；行左标题右时间，未读行有圆点，悬停时时间换成「…」；点另一行或页内「新对话」，有任务在跑时先过离开确认；点正在看的那一行回到消息区、不弹框；页面开着时任务不停。
21. 时间（单测）：`relativeTime` 按经过的毫秒向下取整，在 59 秒、59 分、23 小时、1 天、2 天、6 天 23 小时（「6 天前」）、7 天整（写月日）各测一次，1 天、2 天在 `zh-CN` 为「昨天」「前天」、`en` 为 yesterday、2 days ago，跨年带年份。
22. 空状态（单测）：两个页签各自的空文案；页签空时没有「选择」。
23. 搜索（单测 + e2e）：点图标出输入框与 ×；边打边筛当前页签，改过的与默认标题都算、不分大小写；切页签保留搜索词；没有匹配的文案；× 或 Esc 清空收起；列表没读完时只筛已读到的；打字筛选本身 IPC 0 次（后台读页的不算）；侧栏没有筛选框。
24. 多选（单测 + e2e）：点「选择」后页签行变「N 项已选」、每行出复选框，点行只勾选；表头复选框三态；两个页签各自的按钮组，0 项不可点；× 或 Esc 退出并清空；切页签或改搜索词清空勾选；批量置顶后选中的全部置顶，批量标未读、归档同理，成功后退出多选；选 450 个时置顶、归档各分 3 次发（单测）。
25. 批量删除（单测 + e2e）：标题「删除 N 个会话？」；确认后 N 行都消失；选 450 个时分 3 次发、每次不超 200（单测）；删不掉的留着，框里写「有 N 个没删掉」、按钮回到「删除」，再点只删它们；框已被关掉的不重开，侧栏底部写同一句（单测）。
26. 未读（单测）：Run 结束或停下等批准时（用户自己点「停止任务」停下的不算），窗口没焦点、显示的不是它、或全部会话页开着 → 调一次标未读；有焦点且消息区正显示它 → 不调；打开未读会话、或回到前台时正显示它 → 标已读；手动标未读的正在看的会话，下次打开或回到前台前保持未读。
27. 上翻（e2e）：打开 450 条消息（`session.messages` 的行）的会话先显示最后 200 条；滚到顶部附近读前 200 条接上，原来最上面那条在视口里差 ≤ 2px；再翻一次读到 50 条，之后不再请求；读时顶部写「正在加载更早的消息…」。
28. 拼接（单测）：同一组行分三页读进来拼出的消息流与一次读出的一样，含工具调用和结果分在两页的情形；`loadEarlier` 失败时顶部写「更早的消息没读出来」和「重试」，点了再读同一页。
29. 消息区出错（e2e，`TENON_E2E_RENDER_THROW=message`）：假的模型端点先流一段文字、其余扣住不放（`apps/desktop/test/support/fake-anthropic.ts` 的 `ScriptedReply` 带扣住的步骤，同 `apps/desktop/e2e/navigation.spec.ts` → `heldReply`），发一句话，收到第一段文字后只有消息区换成出错界面，侧栏照常能点，应用日志里 `renderer.error` 比触发前只多一行；点「重新载入」弹离开确认，选「留在这里」不重载、`chat.stop` 0 次；点「回到列表」打开全部会话页、`chat.stop` 0 次；放开扣住的回复，Run 正常结束；再点侧栏里另一个会话，消息区恢复、不再出错。
30. 整窗出错（e2e，`TENON_E2E_RENDER_THROW=window`）：载入后整窗换成「界面出错了」、停任务那一句和「重新载入」；点了窗口重载一次，重载后是正常界面、不再出错（只抛一轮）。
31. 文案（单测）：本 spec 新加的界面文字 `zh-CN` 与 `en` 都有，过 `pnpm i18n:check` 与 `copy:check`。
32. 走查（人工）：你看一遍侧栏两组、行菜单、两种改名、归档与取消归档、删除确认（危险色、压暗背景）、全部会话页（细线、悬停底色）、搜索、多选、未读圆点、上翻、两种出错界面的观感与文案，并点开一个能续跑的会话看它接着跑。
33. 列表合并（单测）：重读第一页在删除前发出、删除后才回来，删掉的行不回来；删除还没回、重读的页里有它，也不并回；重读开始后本地改了名的行保留新名、取页里的 `activeAt`；不在这一页的行留着。

## 开放问题

（无。P2、P3 已在 2026-12-04 跑完，结果与处理见 evidence.md；冷热判据在段一收尾时于同一夹具复测，见 plan。）

## 修订记录

从 ready 起每次改动记一行：日期 · 哪一节 · 为什么 · 相关的提交号或 PR 号。

- 2026-12-04 · §主进程「孤儿目录清扫」、§攻击面里清扫那一句、验收 4 的清扫一条 · 新增接口 `DesktopSnapshots.isConfigured`（及清扫所用 `OrphanSnapshotHost` 的可选成员 `isConfigured`），owner 2026-12-04 对话里经提问点名同意，原话「同意 session-basics 加 isConfigured（推荐）」；效果上只少删、不放宽规矩 4：起草中的新对话有 `snapshots/<id>/` 而没有 head，照「没有 head 就是孤儿」会在删别的会话时被扫掉，孤儿改为没有 head 且本次运行里快照宿主没为它配过工作区，原「列表和路由都碰不到它」一句随之改写 · eb1d895（修复）、6a35f2b（复现）
- 2026-12-04 · §合约 长度一行 · 澄清：「按 UTF-16 单位」是原意，括号里「zod 的 `max`」与它不符（zod 4.6.5 的 `max` 数码点，101 个表情会放过），合约一直用 `refine` 数 UTF-16 单位，括号改成照实写 · 4ede74e（合约）、142d3d3（响应一侧的用例）
- 2026-12-04 · §给你看的一页 数据一段（顶栏标题）· 澄清：「顶栏也取列表这一行的」与已实现、有 e2e 守着的 components.md「整句不截」相冲（`firstText` 截到 200 个 UTF-16 单位，410 字的首句顶栏只剩 199 字）；原意是用户改的名字取这一行的，没改过名的仍是整句，改名后顶栏立刻跟着变 · 8e66a3f（修复）、b3e0b1a（复现）
- 2026-12-04 · §未读 与验收 26 · 放宽（不是只收紧）：用户自己点「停止任务」停下的 Run 不标未读，停是用户刚按的；原文「窗口没焦点、显示的不是它」字面上会在停下后切走时标，这让验收 26 要求标未读的情形变少。先改后问：改动 2026-12-04 先做了，owner 2026-12-05 对话里经提问点名同意，选项原文「session-basics 验收 26：自己停的不亮蓝点（推荐）」 · 1ebe240（实现）、08c73c6（已未读的不再标那一例）
- 2026-12-04 · §改名、归档、删除 删除一段 · 新增（owner 2026-12-05 对话里经提问点名同意）：原文只写了框还开着的情形；框已被关掉时，删不掉的行回到列表，用户要知道有几个没删掉。1ebe240 原写「重新打开框」，评审 2 轮发现框是模态的，会叠在用户正开着的菜单或框上、并拿走正在打字的焦点，改为不弹框，侧栏底部写同一句「有 N 个没删掉」加「关闭」，不抢焦点。这是新增，不是澄清：多了新的界面元素和状态（`notice`、`dismissNotice`、常驻的 `<output>` 区，下一次点「删除」清掉），没有新路由、新接口。问题「session-basics：删除失败时（确认框已经关了），要不要在侧栏底部显示一句「有 N 个没删掉」加一个「关闭」？」，选项原文「同意 session-basics 加删除失败提示（推荐）」 · 1ebe240（原写法）、3dcf2e6（改写法）、f5aac75（测试）
- 2026-12-04 · §侧栏 · 澄清：「查看全部」随全部会话页（段三）一起画，页面没有之前不画；原先画成禁用按钮，与 components.md「点了没反应，先不画」相冲 · fccc2ce（修复）、cdb01ea（e2e 断言）
- 2026-12-04 · §行菜单与快捷键 · 澄清（只收紧）：按住不放只做一次；焦点去处（切换、归档、置顶、顶栏改名收尾）与行的无障碍名、`aria-keyshortcuts` 写明，原文没写、实现里三处焦点掉到页面上 · 1daa334、845363a（修复）、f104c2d、6a2dcfe（测试）
- 2026-12-05 · §侧栏、验收 6 · 澄清：段三之前只剩已归档的会话时，侧栏只留「对话」标题、不写「还没有对话」；原先写这句，话不实，也和验收 6「一个都没有才只写『还没有对话』」对不上 · 5a80552（修复）、b86bf90（复现）
- 2026-12-05 · §行菜单与快捷键 焦点去处 · 澄清（只收紧）：归档最后一个可见的行时没有组名，焦点掉到页面上，补「再没有就落在『新对话』上」 · ccc457b（修复）、9a9289c（e2e）
- 2026-12-05 · §改名、归档、删除 新增一条「框不叠」 · 澄清（只收紧）：改名框、删除确认、离开确认任一开着时，菜单不开、已开着的关掉、Cmd+N 不接，不叠第二层；原文没写，评审 2 轮发现这三条路会叠两层模态、留下遮罩或抢焦点。没有新路由、新接口，只用已有的 `boxOpen`，并上离开确认 · 3dcf2e6（修复）、f5aac75、9a9289c（测试）
- 2026-12-05 · §全部会话页 · 澄清（只收紧，没有新路由与接口；lead 在段三实现派活时给出）：有任务在跑时，页里点别的会话的行或「新对话」弹离开确认，选「留在这里」页面原样开着、什么也没变；点行换会话后页面关掉、回到消息区；选择模式里搜索照用；焦点在搜索框里按 Esc 先收起搜索，不在才退出选择模式；后面几页还在读时不下「空」的结论（写读取中，读完且一行都没有才写空状态）；批量标记没成功时回到选择模式、勾选保留、失败的行回滚；批量删除的确认框点取消仍在选择模式、勾选保留；没有标题也没有首句的行，搜索比的是显示出来的「未命名对话」；切页签清空勾选 · ac60a92
