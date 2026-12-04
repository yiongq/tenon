# 会话与基础可用

Status: draft
Tier: heavy — 删除会话是真删、找不回，还在 Tape 的库里加一张会话元数据表（D4）
Changes: 00 §本地持久化布局（增补：sessions.db 另放会话元数据表）；01 §存储端口（增补：TapeStore 只增 readSessionMeta、writeSessionMeta）；01 §删除语义（增补：删会话在同一事务里删它的元数据行）；02 §主进程与 kernel 的循环接口（增补：SessionService 只增 listRootSessions，deleteSession 连子会话一起删）；02 §离开会话（增补：列表点选等新入口，删除正在看的会话由删除确认代替离开确认）；02 §启动恢复与发送防护（增补：「最近一个会话」跳过已归档的）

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
删除 ─► 「删除这个会话？永久删除，不能撤销。」─► 对话、快照、落盘输出全删
                                               专用文件夹留着（可勾选移到废纸篓）
```

例子：你上周和 Tenon 写过一份周报，今天又开了几个新对话。侧栏「最近」列着最新 8 个，周报不在里面。点「查看全部」、点搜索图标打「周报」，只剩一行；点它，消息区换成那次对话，往上滚一直接到你说的第一句。点顶栏的标题改成「十二月周报」、回车；在侧栏它那一行按 P，它进了「置顶」。另有两个试手的会话：在全部会话页点「选择」勾上它俩、点删除，确认框说永久删除、不能撤销，点「删除」，它们连同快照一起没了。

不做：分享页签（没有分享功能）；加入项目、分区、分组排序筛选的视图菜单（没有项目，下一轮再看）；定时任务和产物的行图标（功能还没有）；按对象类型的全局搜索弹窗（只有会话一种对象，先做页内搜）；切走后任务在后台接着跑（要改「同一时刻只一个会话在跑」）；搜正文；让模型起标题；归档的撤销提示条；Shift 连选；长会话的虚拟列表。

代价和已知限制：删除找不回。专用文件夹默认留着；已发给模型服务商的内容、备份里的副本、日志里的会话编号都管不到；库里被删的数据页在被覆盖前，用取证工具可能还读得出。界面层若被恶意内容攻破，能不经确认框删会话，和它今天能代你点批准同一级，这一份不加防护。装回旧版本会拒开会话库（文件不动）。

还有：自动变未读今天很少见，同一时刻只一个会话在跑、跑着不能切走，只有窗口不在前台时回复结束才会，蓝点主要来自手动标记。归档不停任务；已归档的照样能打开、发消息，发了也不自动取消归档。开窗把全部会话的标题读进内存。两组的折叠重启后复原。翻到头的长会话会变慢。

要你定的：2 张卡，都属选错难退。D6 删除怎么和「Tape 只追加」相容（推荐沿用会话存储那份已定的整会话物理删除，不另开例外）；D5 置顶、未读、归档、改名存哪（推荐 Tape 同库里一张可改的表）。另要你点名同意 6 处增补：地基那份的数据目录说明一句；会话存储那份的存储接口、删除规则；agent 循环那份的循环接口、离开会话、启动恢复。范围、去掉会话、搜索三张旧卡已被你 2026-12-04 的话取代；agent 自定 47 项你不推翻就算认了。

怎么算做完：
1. 侧栏两组、当前高亮、未读圆点、悬停出「…」；点另一个会话换过去，有任务在跑先问（验收 6、7、8）
2. 行菜单三段、每项单键；已归档的行和顶栏的菜单各自变短（验收 9、10）
3. 改名两种：菜单出小对话框，点顶栏标题原地改；重启还在（验收 11、12、13）
4. 归档立刻生效、不问；取消归档按原时间放回；启动时跳过已归档的（验收 14、15、16、17）
5. 删除先确认、找不回，对话、元数据、快照、落盘输出全删，专用文件夹可勾选移到废纸篓；删了正在看的就开空会话（验收 3、4、18、19）
6. 全部会话页：两个页签、相对时间、空状态、搜标题、多选批量（验收 20、21、22、23、24、25）
7. 没看着时回复结束或等批准就变未读，打开变已读，能手动标（验收 26）
8. 长会话翻到第一句；消息区或整窗出错都有出路（验收 27、28、29、30）
9. 列表、存盘、合约、文案有测试守；你走查观感（验收 1、2、5、31、32）

## 外部依据

- 界面结构和行为对齐 owner 2026-12-04 指定的参照，细节逐条写在 §渲染端；文案、颜色、字体是 Tenon 自己的。
- Electron `shell.trashItem`：声明写 macOS 进废纸篓、Linux 进桌面环境的位置，出错时 Promise 拒绝，没写无桌面环境的 Linux（05 P9）；先跑 P1。
- SQLite 默认不开 `secure_delete`，被删行所在的页在复用前还在文件里；better-sqlite3 13.0.3 自带的 3.53.4 实测为 0（P2）。仓库事实见 evidence.md E1–E8。

## 接口

现状（dev 153f092）：读会话只有 `session.latest`、`session.messages`；`session_projection.title` 没人写；侧栏（`apps/desktop/src/renderer/src/components/shell/Sidebar.tsx` → `Sidebar`）只有「新对话」；开窗只读尾部 200 条（`runtime/restore.ts` → `RESTORE_LIMIT`）；没有错误边界。删会话的主进程流程已有（`apps/desktop/src/main/session-removal.ts` → `createSessionRemoval`），只有 e2e 够得着，子会话的 Tape 不跟着删（E2）。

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
  PRIMARY KEY (tenant_id, session_id)
) STRICT;
```

- 迁移 3：`apps/desktop/src/main/tape/sql/tape.sqlite.003.sql` 与 `apps/server/sql/tape.postgres.003.sql`，`scripts/check-tape-schema.mjs` 登记第 3 条、锚在这一块（anchorTable `session_meta`）。只建表。
- 它不是 Tape 也不是投影：不进哈希链、不由事实推出、可以就地改，重建投影不碰它。
- 写之前在同一事务里查 `session_head`，会话不存在就不写、回 null。归档的那次写同时清空 `pinned_at`。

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
session.mark          { sessionIds; pinned?; unread?; archived? }（至少一项）→ { items }
session.deletePreview { sessionIds } → { withFolder: int; running: boolean }
session.delete        { sessionIds; trashFolders: boolean } → { deleted: id[]; failed: id[] }
```

- `session.list`：有消息的根会话（含已归档），按 `activeAt` 倒序；和 `session.delete` 一样等启动恢复的闸。
- `session.mark` 与 `session.rename` 只认已有的根会话，其余 id 不出现在 `items` 里。

### kernel

`packages/kernel/src/tape/store.ts` 的 `TapeStore` 只增（内存与 SQLite 两个 store 都实现）：

```ts
export interface SessionMetaRow { readonly sessionId: string; readonly title: string | null
  readonly pinnedAt: number | null; readonly archivedAt: number | null; readonly unread: boolean }
export type SessionMetaPatch = Partial<Omit<SessionMetaRow, 'sessionId'>>
readSessionMeta(sessionIds: readonly string[]): Promise<ReadonlyMap<string, SessionMetaRow>> // 没有行的不在结果里
writeSessionMeta(sessionId: string, patch: SessionMetaPatch, now: number): Promise<SessionMetaRow | null>
```

`packages/kernel/src/session/service.ts` 的 `SessionService`：

```ts
export interface SessionListCursor { readonly activeAt: number; readonly sessionId: string }
export interface RootSessionRow { readonly sessionId: string; readonly activeAt: number; readonly firstText: string | null }
listRootSessions(q: { limit: number; after?: SessionListCursor }):
  Promise<{ items: readonly RootSessionRow[]; next: SessionListCursor | null }>
```

- `listRootSessions`：只出根会话（`session/profile_set` 不带 `subagentOf`，没有它的 01 时期会话也算）且 `lastMessageAt` 不为 null 的；次序同 `TapeStore.listSessions`，同一 `updatedAt` 跨页不漏不重。`firstText`：第一条消息行是 user 时，text 块用 `\n` 连起来截到 200 个 UTF-16 单位，否则 null；kernel 另写一份 200，测试守两边相等。
- `deleteSession`：先删 `session/parent_link` 记着的子会话，再删根，各自开闸；子会话已不在算成功；中途失败时根还在，再删一次补完。

### 主进程

`apps/desktop/src/main/session.ts` → `registerSessionRoutes` 接五条路由：

- `session.list`：`listRootSessions` 的一页并上 `readSessionMeta`。`session.latest`：kernel 选中的会话已归档时，取最近一个没归档的、读它的尾部；都归档了回 null。
- `session.rename`：先 `normalizeTitle`（新，同文件：控制字符换空格、去首尾空白、连续空白并成一个）。
- `session.delete`：每个 id 先确认是已有根会话，否则进 `failed`；再走 `SessionRemoval.delete`（停 Run、等租约、`deleteSession`、删快照与根和子会话的落盘目录、作废文件夹授权，E2）；勾了 `trashFolders` 再调 `apps/desktop/src/main/workspace.ts` → `trashDedicatedFolder`（新）。移废纸篓失败只记一行，会话照样算删了。
- `trashDedicatedFolder`：路径只由 `dedicatedFolderFor` 算；`realpath` 后仍在 `<home>/Tenon/workspaces/<userId>/<tenantId>/` 下、是真目录才调 `shell.trashItem`，否则不动、记一行。

### 渲染端

数据：新的 `runtime/session-list.ts` 开窗时把 `session.list` 全部页读进内存，第一页先显示；自己的操作就地改；收到 user-message、done、error 事件和窗口回到前台时重读第一页并合并。纯函数在 `lib/`：`session-list.ts`（`rowTitle`、`sidebarGroups`、`tabRows`、`matchTitle`）、`session-menu.ts`（`menuItems`、`shortcutAction`）、`session-time.ts`（`listTime`）、`session-select.ts`、`unread.ts`。显示的标题：改过的标题，否则 `firstText` 的第一句（同 `lib/session-title.ts`），都没有写「未命名对话」。

#### 侧栏

- 「新对话」下两组，点组名折叠（▾ / ▸），重启复原为展开。「置顶」：置顶且没归档的，按置顶时刻倒序，没有就不出。「最近」：没置顶没归档的最新 8 个，按最近活动倒序。有任何会话就出「查看全部」；一个都没有只写「还没有对话」。
- 加载中「正在加载…」；读失败「会话列表没读出来」和「重试」。
- 行：标题单行省略、悬停出全名；当前行高亮（`aria-current="page"`）；未读在右侧一个强调色圆点；悬停或键盘焦点在行上时右侧换成「…」。正在看的会话不在两组里时不另加行。侧栏没有筛选框。

#### 行菜单与快捷键

| 哪里 | 菜单（｜ 分段） |
|---|---|
| 没归档的行 | 标为未读 U（未读时「标为已读」）｜ 置顶 P（已置顶「取消置顶」）· 改名 R ｜ 归档 A · 删除 D（危险色） |
| 已归档的行 | 标为未读 U ｜ 改名 R ｜ 取消归档 A · 删除 D |
| 顶栏 ▾ | 置顶 P · 改名 R ｜ 归档 A · 删除 D；已归档时：改名 R ｜ 取消归档 A · 删除 D；没有标未读 |

- 全部会话页的行菜单在第一段后多一段「选择」（没有快捷键），点了进多选并勾上这一行。
- 单键在焦点在行上、或这一行菜单开着时生效；带 Cmd、Ctrl、Alt，或在输入框里打字时不算。D 只开删除确认框。

#### 改名、归档、删除

- 改名，从行菜单或 R：居中小对话框「改名」，输入框预填当前标题并全选，「保存」或回车存，「取消」或 Esc 放弃。点顶栏标题（或 ▾ 里「改名」）：原地变输入框并全选，回车或失焦存，Esc 还原。规整后为空 = 回到默认标题；没改不发请求。发出第一句之前，标题不能点、没有 ▾。
- 归档：立刻生效，不问、没有撤销提示；行离开侧栏两组和「进行中」，进「已归档」，置顶一并取消。归档正在看的会话，它留在屏幕上、任务照跑。已归档的能打开、能发消息，发了仍在「已归档」。
- 取消归档：立刻回到「进行中」和侧栏，按原最近活动时间排、不顶到最上，不恢复置顶。
- 删除确认框居中、背景压暗：标题「删除这个会话？」（批量「删除 N 个会话？」），正文「会永久删除，不能撤销。」，左「取消」、右「删除」（危险色），焦点在「取消」，Esc 等于取消。`deletePreview` 有专用文件夹时多一句「专用文件夹会保留。」和默认不勾的「同时把专用文件夹移到废纸篓」（批量写个数）；有正在跑的多一句「正在跑的任务会先停下。」
- 点「删除」后按钮写「正在删除…」，完了关框、行消失；有没删掉的留在框里写「有 N 个没删掉」，可再点。删掉的是正在看的会话：窗口开空白新会话。

#### 全部会话页

- 「查看全部」打开，盖在消息区上；正在看的会话照旧挂着、任务照跑，点它那一行回到消息区（不问离开）。
- 大标题「全部会话」；页签「进行中」「已归档」；右侧搜索图标、「选择」、主按钮「新对话」。
- 行：左标题（单行省略），右时间，行间细线；悬停整行底色、时间换成「…」；未读在时间前出圆点；点行 = 换到那个会话（过离开确认）。
- 时间按界面语言（`Intl`）：一分钟内「刚刚」，一小时内「N 分钟前」，一天内「N 小时前」，7 天内「N 天前」，更早「11月18日」，不是今年「2025年11月18日」。
- 空状态居中一句：进行中「还没有对话」，已归档「还没有归档的会话」；页签空时不出「选择」。
- 搜索：点图标，页签下展开一行输入框（占位「搜索标题…」、右侧 ×），边打边筛当前页签，只比显示的标题、不分大小写；切页签保留搜索词；没有匹配写「没有标题含“…”的会话」；× 或 Esc 清空并收起。
- 多选：点「选择」，页签行换成「☐ N 项已选」、一排图标按钮和 ×，每行左侧出复选框，点行只勾选。表头复选框：没勾 → 全勾可见行，部分勾显示半选，全勾 → 全不勾。「进行中」的按钮：置顶、标为未读、归档、删除；「已归档」：标为未读、取消归档、删除；0 项时不可点。× 或 Esc 退出；切页签、改搜索词清空勾选；批量操作成功后退出多选；超过 200 个分批发。

#### 未读、上翻、错误边界

- 未读：根会话的 Run 结束（done、error）或停下等批准时，窗口没有焦点、或显示的不是它 → 标未读。在有焦点的窗口里打开它，或窗口回到前台时正显示它 → 标已读；手动标未读的正在看的会话，到下次打开或回到前台才变已读。
- 上翻：`SessionStore` 只增 `loadEarlier(): Promise<void>` 和快照字段 `earlier: 'idle' | 'loading' | 'failed' | 'start'`；离顶部不到一屏时用 `session.messages` 的 `beforeOrderSeq` 读前 200 条，不满一页是 `start`；视口钉在原来最上面那条。
- 错误边界：新组件 `components/shell/ErrorBoundary.tsx` 两层。消息区一层（以会话 id 为 key）：「这个会话显示出错了」「重新载入」「回到列表」，后者打开全部会话页。整窗一层：「界面出错了」「重新载入」。接住的错误 `console.error` 一行，由已有的界面报错日志记成 `renderer.error`。

## 一直要成立的规矩

1. 改名、置顶、标未读、归档只写 `session_meta`，不往 Tape 写事实：前后 `head()` 的 `lastEntryId`、`lastHash` 不变（由测试守）。
2. `session_meta` 每行带 `tenant_id`，store 只读写自己租户的行；别的租户的 id 读回空、写回 null（由测试守）。
3. 元数据只写给 Tape 里存在的会话，查 head 与写在同一事务（由测试守）。
4. 删会话后，根与它记着的子会话在 `tape_entry`、`session_head`、投影、游标、`session_meta` 里没有一行，`snapshots/<id>/` 与各自的 `tool-output/<id>/` 不在（由测试守）。
5. 专用文件夹只在勾选后移进废纸篓，路径只由主进程算、真实路径在本租户 workspaces 目录下才动；用户选的文件夹不碰（由测试守）。
6. 删除只在确认框点「删除」之后发生；菜单和 D 只开确认框（由测试守）。
7. 列表只出根会话；归档、取消归档不改消息，也不改最近活动时间（由测试守）。
8. 同一时刻最多一个顶层会话有进行中的 Run：列表点选、页内「新对话」、出错界面的「重新载入」先过离开确认；归档不停任务（由测试守）。
9. 搜索只在渲染端内存里做，不发 IPC（由测试守）。
10. 新路由都经 `defineRoute`、`registerRoute`，没有裸 `ipcMain.handle`（没自动化，靠评审）；renderer 不碰 Node（由 lint 守）；新文字走 i18n 两份（由 i18n:check 守）。

## 防谁和怎么定级

- 保护什么：会话不被误删、删错（怕找不回）；删了就删干净（怕留在盘上被读到）；用户自己的文件夹不被删。
- 边界：渲染端（显示模型输出，按不可信算）→ 主进程，经 contracts 校验；渲染端只给 id，是不是根会话、属不属于本租户、动哪个路径都由主进程按自己的数据定。
- 防谁：
  - 手滑的用户：能点任何按钮、按任何键；拿不到一步删除，都要过确认框，焦点默认在「取消」。
  - 带坏参数的请求（渲染端的 bug、被内容带偏的界面）：能发合约允许的任何请求；拿不到 profile 与本租户 workspaces 以外的路径（id 必须是 canonical UUID，路径主进程算），拿不到别的租户（store 绑租户，01 验收 4）。
- 不防什么：
  - 被攻破的渲染端不经确认框直接调 `session.delete`：它今天已能调 `approval.respond` 代用户批准，同一级；靠 renderer 沙箱与内容消毒（00、02）。
  - 已发给模型服务商的内容、备份软件里的副本：不在本机掌控内。
  - 库里被删页的残留（取证级恢复）：不开 `secure_delete`（P2），开了每次写都多抹页；靠磁盘加密。
  - 日志里的会话 id 与诊断行：按日志大小轮转过期，删会话不改日志（E7）。
- 资源预算：批量一次最多 200 个 id，超了合约拒收、渲染端分批；标题与搜索词最多 200 字；列表一页最多 200 行；删除逐个串行，每个先等进行中的 Run 停下，不理停止的连接器调用照 02 的停止规矩拖住它。
- 定级表：
  - blocker：删了没点名的会话；不经确认框能删；动了专用文件夹以外的路径；读到或删到别的租户的数据。
  - major：删完后 Tape、元数据、快照、落盘输出任何一处还留着这个会话；没勾选却动了专用文件夹；改名、置顶、标未读、归档改了 Tape 或消息。
  - 建议：日志与被删页的残留（已写进不防什么）；删除失败的文案不清楚。

## 对 00 的增补

§本地持久化布局：`sessions.db` 除了 Tape，另放会话元数据表 `session_meta`（改过的标题、置顶、归档、未读，见本 spec §存盘）。它不由 Tape 推出，删掉 `sessions.db` 这些也一起没了。

## 对 01 的增补

- §存储端口：`TapeStore` 只增 `readSessionMeta`、`writeSessionMeta`（签名见本 spec §kernel），表见 §存盘（迁移 3，DDL 锚在本 spec）。它不是 Tape 也不是投影：不进哈希链、不由事实推出，可以就地改，重建投影不碰它。
- §删除语义：「删会话」一行在同一事务里另删它的 `session_meta` 行；「清空会话」不动它。

## 对 02 的增补

- §主进程与 kernel 的循环接口：`SessionService` 只增 `listRootSessions`；`deleteSession` 先删子会话再删根，规则见本 spec §kernel。
- §离开会话：第 1 条的入口多三个：侧栏或全部会话页里点另一个会话、全部会话页的「新对话」、消息区出错时的「重新载入」，之后按第 4 条切换。归档正在看的会话不算离开。删除正在看的会话不另问离开：确认框写明任务会先停下，点「删除」即同意，删完开空白新会话。§界面范围 里 `LeaveRunDialog` 一行的「入口四个」照此读。
- §启动恢复与发送防护：desktop 的 `session.latest` 选中的根会话已归档时，改取最近一个没归档、有消息的根会话，都归档了回 null；kernel 的 `latestSession` 不变。

## 验收标准

（单测）跑 Vitest；（集成）是主进程加真 SQLite 的 Vitest；（e2e）是 Electron e2e，只在 CI 跑，多会话与长会话用事先写好的 `sessions.db` 夹具。用例名带 `session-basics 验收 N`。

1. `listRootSessions`（单测，内存与 SQLite）：子 agent 会话、没有消息行的不出；按 `updatedAt` 倒序；`limit: 2` 分页读 5 个（3 个同一时刻），每个正好出一次；`firstText` 取首条用户消息、超 200 截断，首条不是 user 时为 null。
2. 元数据存法（单测，内存与 SQLite）：写了读得回；归档同时清掉置顶；写前写后 `lastEntryId`、`lastHash` 不变；不存在的会话回 null、没有行；别的租户读回空、写回 null；重建投影后行还在；迁移 2 的库跑迁移 3，会话一个不少、新表为空；`pnpm tape:check` 通过。
3. 删除清单（集成）：删一个带两个子会话、有快照、有落盘输出、在等批准、有专用文件夹和用户选的文件夹的根会话后，根与子会话在 `tape_entry`、`session_head`、投影、游标、`session_meta` 里都没有行，快照目录和三个 `tool-output/` 目录不在，待批列表里没有它，两个文件夹都在；有进行中的 Run 时先以 `user-stop` 停一次；再删一次不报错；子会话删完、根那步失败时根仍可列出，再删一次补完；store 抛错时盘上什么都不删。
4. 废纸篓（单测，主进程）：`trashFolders: true` 时对存在的专用文件夹恰好调一次 `trashItem`，路径等于 `dedicatedFolderFor`；它是指向别处的链接或不在本租户 workspaces 下时不调、记一行；`false` 时不调；`trashItem` 失败时会话仍算删了；`deletePreview` 的两个数对。
5. 合约（单测）：五条路由在 `ipcRoutes` 里；多余字段、非 canonical 的 id、标题超 200、`limit` 或 id 数超 200、空 id 列表、`session.mark` 一项都不带，都被拒。
6. 侧栏分组（单测）：「置顶」只有置顶且没归档的、按置顶时刻倒序，没有就不出；「最近」是没置顶没归档的最新 8 个；有会话就出「查看全部」，一个都没有只写「还没有对话」；加载中与读失败两种文案，「重试」再读一次。
7. 侧栏行（e2e）：长标题单行省略、悬停出全名；当前行带 `aria-current="page"`；未读行有圆点；悬停或键盘焦点在行上出「…」；新会话发出第一句后出现在「最近」最上面并高亮；组名能折叠、展开。
8. 切换（e2e）：点另一行，消息流换成那个会话的尾部，高亮跟过去；有进行中的 Run 先弹「停止任务 / 留在这里」，「留在这里」不切换、`chat.stop` 0 次，「停止任务」恰好 1 次后切换；暂停或空闲时直接切换。
9. 菜单内容（单测）：三种菜单的项、分段、快捷键与 §行菜单与快捷键 的表一致；未读、置顶时换成「标为已读」「取消置顶」；全部会话页的行多「选择」。
10. 快捷键（e2e）：焦点在行上时 U 切未读、P 切置顶、R 开改名框、A 归档或取消归档，D 开确认框且 `session.delete` 0 次；菜单开着时同样；带 Cmd、Ctrl、Alt 或在输入框里打这几个字母，什么都不发生。
11. 菜单改名（e2e）：改名框预填当前标题并全选；回车或「保存」后行与顶栏都是新标题，重启后还在；Esc 或「取消」不变；清空后保存回到默认标题；没改就保存时 `session.rename` 0 次。
12. 顶栏改名（e2e）：点标题原地出输入框并全选，回车或失焦保存，Esc 还原；▾ 里「改名」同样；发出第一句之前标题不能点、没有 ▾。
13. 改名规整（单测，主进程）：`normalizeTitle` 去首尾空白，连续空白与控制字符并成一个空格；不存在或不是根会话的 id 回 `unknown-session`。
14. 归档（e2e）：点「归档」不出任何框，行离开侧栏与「进行中」、出现在「已归档」；置顶的归档后不再置顶；前后读回的消息行相同；重启后仍在「已归档」；归档正在看且在跑的会话，它留在屏幕上、`chat.stop` 0 次。
15. 取消归档（e2e）：回到「进行中」和侧栏，位置按原最近活动时间、不在最上（夹具里它比另两个旧），不是置顶。
16. 已归档的会话（e2e）：从「已归档」点开能接着发消息，发完仍在「已归档」；它在等批准时照样出现在待批横幅里。
17. 启动恢复（单测，主进程）：最近的会话已归档时，`session.latest` 回最近一个没归档、有消息的根会话和它的尾部；都归档了回 null；没有归档的时和 kernel `latestSession` 一样。
18. 删除确认（e2e）：菜单「删除」或 D 打开确认框，标题、正文、按钮与焦点如 §改名、归档、删除；Esc 或「取消」后 `session.delete` 0 次；点「删除」后行消失、重启后也没有；有专用文件夹时多出保留那一句和默认不勾的复选框；有正在跑的任务时多出停下那一句。
19. 删正在看的会话（e2e）：它在跑时，确认后 `chat.stop` 恰好 1 次、不弹离开确认，窗口显示空白新会话；待批横幅里不再有它。
20. 全部会话页（e2e）：「查看全部」打开，有大标题、两个页签、搜索图标、「选择」与「新对话」；行左标题右时间，悬停时时间换成「…」；点另一行切换（过离开确认）；点正在看的那一行回到消息区、不弹框；页面开着时任务不停。
21. 时间（单测）：按 §全部会话页 的分档，59 秒、59 分、23 小时、6 天 23 小时、7 天各测一次，跨年带年份；`zh-CN` 与 `en` 各一组。
22. 空状态（单测）：两个页签各自的空文案；页签空时没有「选择」。
23. 搜索（单测 + e2e）：点图标出输入框与 ×；边打边筛当前页签，改过的与默认标题都算、不分大小写；切页签保留搜索词；没有匹配的文案；× 或 Esc 清空收起；筛选期间 IPC 0 次；侧栏没有筛选框。
24. 多选（单测 + e2e）：点「选择」后页签行变「N 项已选」、每行出复选框，点行只勾选；表头复选框三态；两个页签各自的按钮组，0 项不可点；× 或 Esc 退出并清空；切页签或改搜索词清空勾选；批量置顶、标未读、归档成功后退出多选，结果与逐个做一样。
25. 批量删除（单测 + e2e）：标题「删除 N 个会话？」，复选框写有专用文件夹的个数；确认后 N 行都消失；选 450 个时分 3 次发、每次不超 200（单测）；删不掉的留着，框里写「有 N 个没删掉」。
26. 未读（单测）：Run 结束或停下等批准时，窗口没焦点或显示的不是它 → 调一次标未读；有焦点且正显示它 → 不调；打开未读会话、或回到前台时正显示它 → 标已读；手动标未读的正在看的会话，下次打开或回到前台前保持未读。
27. 上翻（e2e）：打开 450 条消息的会话先显示最后 200 条；滚到顶部附近读前 200 条接上，原来最上面那条在视口里差 ≤ 2px；再翻一次读到 50 条，之后不再请求；读时顶部写「正在加载更早的消息…」。
28. 拼接（单测）：同一组行分三页读进来拼出的消息流与一次读出的一样，含工具调用和结果分在两页的情形；`loadEarlier` 失败时顶部写「更早的消息没读出来」和「重试」，点了再读同一页。
29. 消息区出错（单测）：消息区组件抛错时只有消息区换成出错界面；「回到列表」打开全部会话页、`chat.stop` 0 次；换一个会话 id 后恢复；有进行中的 Run 时「重新载入」先过离开确认；`console.error` 一次、一行。
30. 整窗出错（单测）：消息区以外抛错时整窗换成「界面出错了」和「重新载入」，点了调一次窗口重新载入。
31. 文案（单测）：本 spec 新加的界面文字 `zh-CN` 与 `en` 都有，过 `pnpm i18n:check` 与 `copy:check`。
32. 走查（人工）：你看一遍侧栏两组、行菜单、两种改名、归档与取消归档、删除确认（危险色、压暗背景）、全部会话页（细线、悬停底色）、搜索、多选、未读圆点、上翻和两种出错界面的观感与文案。

## 开放问题

1. 存哪（D5）：按推荐的 C 写。选 A：§存盘、§kernel 的两项、对 00 与 01 的增补和验收 2 重写，00 的增补改成 profile 多一个文件、不再增补 01；选 B：另增补 01 的保留命名空间与投影、02 的名字总表。
2. 删除与只追加（D6）：按推荐的 A 写；选 B 要加擦除标记、校验器改读与带闸的改写触发器，另增补 01 §哈希链。
3. P1、P3 在批 ready 前跑完，按 evidence.md 写好的改法处理。

## 修订记录

从 ready 起每次改动记一行：日期 · 哪一节 · 为什么 · 相关的提交号或 PR 号。
