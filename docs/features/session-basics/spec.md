# 会话与基础可用

Status: draft
Tier: standard — 新增存盘的会话元数据（改过的标题、归档标记）和三条 IPC 合约；不碰 Tape、安全、权限和找不回的数据（D4；D5 不选 A 就碰 Tape，要升 heavy）
Changes: 00 §本地持久化布局（增补：profile 目录只加 session-meta.json）；02 §主进程与 kernel 的循环接口（增补：SessionService 只增 listRootSessions）；02 §离开会话（增补：会话列表的点选是第五个入口）；02 §启动恢复与发送防护（增补：「最近一个会话」跳过已归档的）

## 给你看的一页

做什么：侧栏列出你的会话，点一下就回去；能改名、归档、按标题筛；长会话能一直往上翻到第一句；界面出错不再整窗白屏。

```
侧栏                                      消息区
 + 新对话                                  ┌────────────────────────────┐
 [ 按标题筛选          ]  ← 只筛标题        │ 正在加载更早的消息…         │ ← 滚到顶再读 200 条，
 ▌十二月周报        …     ← 当前会话高亮    │ ……                          │   直到第一条
  帮我看看这个文件夹       ← 最近活动在上    │ ……打开时是最后 200 条       │
  …                       「…」= 改名 · 归档 └────────────────────────────┘
 已归档                    ← 点开看已归档的，「恢复」放回列表
点另一行 ─► 当前会话有任务在跑？─ 是 ─► 「停止任务 / 留在这里」
                              └ 否 ─► 换成那个会话
消息区出错 ─► 只有消息区换成「这个会话显示出错了 · 重新载入 · 回到列表」，侧栏照常能点
```

例子：你上周和 Tenon 写过一份周报，今天又开了三个新对话。打开 Tenon，侧栏列着四行，最上面是刚才那个、高亮着。在筛选框打「周报」，只剩一行；点它，消息区换成那次对话的末尾，往上滚，更早的消息一页页接上来，直到你说的第一句。在这一行的「…」里点「改名」，写「十二月周报」、回车，顶栏也跟着变，重启后还是这个名字。再点「归档」，它挪进最底下的「已归档」，内容一个字不动；在那里点「恢复」就回来。

不做：置顶、未读、多选、项目归组；真删除；搜消息正文；切走后让任务在后台接着跑（仍要先停掉）；列表行上的状态点；冷启动进首页；让模型起标题；长会话的虚拟列表。

代价和已知限制：开窗时把全部会话的标题读进内存，第一页先出，几千个也只是几百 KB。默认标题是首条消息的第一句，现算不存。改名和归档存在 Tape 之外的一个小文件里：不进会话历史，以后上云要另搬；文件坏了只丢标题和归档标记（坏文件挪到一边留着），对话不受影响。翻到头的长会话整段都在页面里，会变慢。同一时刻仍只能有一个会话在跑任务。出错界面的「重新载入」会停掉这个窗口正在跑的任务，所以先问。启动时最近的会话已归档，就打开最近一个没归档的。别的窗口改了名，这个窗口要等它回到前台才更新。

要你定的：5 张卡。范围、去掉会话、搜索、档位 4 张你 2026-12-04 都选了推荐项（D1–D4）；还剩「改名和归档存哪」1 张（D5，推荐单独一个小文件；另两项碰 Tape，要升 heavy），属存盘格式、选错较难退。另要你点名同意给两份已完成的 spec 加四处增补：地基的数据目录多一个文件；agent 循环里多一个读会话列表的接口、列表点选也算「离开会话」、启动时跳过已归档的。agent 自定 27 项写在决策记录里，你不推翻就算认了。

怎么算做完：
1. 开窗 → 侧栏按最近活动列出会话，当前的高亮，子任务会话不出；新会话发出第一句后出现在最上面（验收 1、2）
2. 还在读、没有会话、读失败 → 各有一句话，读失败能重试（验收 3）
3. 点另一行 → 换过去；有任务在跑先问「停止任务 / 留在这里」（验收 4）
4. 改名 → 行和顶栏都变，重启还在；清空回到默认标题（验收 5、6）
5. 归档 → 挪进「已归档」，能恢复，消息一条不少；已归档的照样能打开；启动时跳过已归档的（验收 7、8、9、10）
6. 筛选框 → 只留标题含这段字的行（验收 11）
7. 打开长会话往上滚 → 一页页接上，直到第一句，位置不跳（验收 12、13）
8. 消息区或整窗出错 → 不白屏，有「重新载入」，消息区那层还有「回到列表」（验收 14、15）
9. 新文字中英两份都有，三条新路由守着合约；你看一遍观感和文案（验收 16、17、18）

## 外部依据

无外部依赖，未调研。

## 接口

现状（dev 153f092）：会话只在 Tape 里；读会话的路由只有 `session.latest`、`session.messages`，没有列表路由；`session_projection.title` 留了列、没人写；侧栏（`apps/desktop/src/renderer/src/components/shell/Sidebar.tsx` → `Sidebar`）只有「新对话」；开窗只读尾部（`apps/desktop/src/renderer/src/runtime/restore.ts` → `RESTORE_LIMIT`，200），消息流不往上翻；renderer 没有错误边界。

### 存盘

```
<userData>/profiles/<userId>/<tenantId>/session-meta.json
{ "version": 1, "tenantId": "<tenantId>",
  "sessions": { "<sessionId>": { "title"?: "<改过的标题>", "archivedAt"?: <毫秒时间戳> } } }
```

- 只由主进程读写：启动读一次进内存，每次改动整份替换（同 config.json 的写法，`apps/desktop/src/main/host/fs.ts` → `replaceFile`），写入串行。
- 两样都没有的条目删掉。会话从 Tape 删了，它的条目留着无害：列表只按 Tape 里的会话出行。
- 读不出、`version` 不认识或 `tenantId` 和这个 profile 不同：挪成同目录的 `session-meta.corrupt.json`（覆盖上一份），按空的开，日志记一行；之后照常写新文件。

迁移和回退：只加一个文件，Tape 和 `sessions.db` 一个字不动。旧版本不读它，改过的标题和归档标记在旧版本里看不到，回到新版本又都在。没有回不去的点。

### 合约

`packages/contracts/src/ipc/session.ts`，只增；三条都登记进 `packages/contracts/src/registry.ts` 的 `ipcRoutes`。

```ts
export const SESSION_TITLE_MAX = 200
export const SESSION_FIRST_TEXT_MAX = 200
export const SESSION_LIST_PAGE_MAX = 200
const listCursorSchema = z
  .object({ activeAt: z.number().int(), sessionId: canonicalSessionIdSchema })
  .strict()
export const sessionListItemSchema = z.object({
  sessionId: canonicalSessionIdSchema,
  title: z.string().min(1).max(SESSION_TITLE_MAX).nullable(), // 改过的标题；没改过是 null
  firstText: z.string().max(SESSION_FIRST_TEXT_MAX).nullable(), // 首条用户消息的文字开头；没有是 null
  archived: z.boolean(),
  activeAt: z.number().int(), // 最近活动：会话投影的 updatedAt
})
/** 根会话、有消息的，按 activeAt 倒序；next 为 null = 没有更多。和 session.latest 一样等启动恢复的闸 */
export const sessionList = defineRoute('session.list', {
  request: z
    .object({
      limit: z.number().int().min(1).max(SESSION_LIST_PAGE_MAX),
      after: listCursorSchema.optional(),
    })
    .strict(),
  response: z.object({ items: z.array(sessionListItemSchema), next: listCursorSchema.nullable() }),
})
/** title 先规整（normalizeTitle）；规整后为空 = 回到默认标题，回 null */
export const sessionRename = defineRoute('session.rename', {
  request: z
    .object({ sessionId: canonicalSessionIdSchema, title: z.string().max(SESSION_TITLE_MAX) })
    .strict(),
  response: z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), title: z.string().min(1).max(SESSION_TITLE_MAX).nullable() }),
    z.object({ ok: z.literal(false), code: z.literal('unknown-session') }),
  ]),
})
export const sessionSetArchived = defineRoute('session.setArchived', {
  request: z.object({ sessionId: canonicalSessionIdSchema, archived: z.boolean() }).strict(),
  response: z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), archived: z.boolean() }),
    z.object({ ok: z.literal(false), code: z.literal('unknown-session') }),
  ]),
})
```

`unknown-session`：这个 id 在 Tape 里不是已建立的会话。

### kernel

`packages/kernel/src/session/service.ts`，`SessionService` 只增：

```ts
export interface SessionListCursor { readonly activeAt: number; readonly sessionId: string }
export interface RootSessionRow {
  readonly sessionId: string
  readonly activeAt: number
  readonly firstText: string | null
}
listRootSessions(q: { limit: number; after?: SessionListCursor }):
  Promise<{ items: readonly RootSessionRow[]; next: SessionListCursor | null }>
```

- 只出根会话（`session/profile_set` 不带 `subagentOf`；没有 `profile_set` 的 01 时期会话也算根）且 `lastMessageAt` 不为 null 的。次序就是 `TapeStore.listSessions` 的（`updatedAt` 倒序，同一时刻按它的次序）；`after` 之后的严格接着出，同一 `updatedAt` 跨页不漏不重。`limit` 不超过 `MAX_READ_LIMIT`。
- `firstText`：会话第一条消息行（`listMessages` 带 `afterOrderSeq: 0`、`limit: 1`）是 user 时，它的 text 块用 `\n` 连起来、截到 200 个 UTF-16 单位；否则 null。kernel 不 import contracts，200 在 kernel 里另写一份，由测试守两边相等。

### 主进程

新文件 `apps/desktop/src/main/session-meta.ts`：

```ts
export const SESSION_META_FILE = 'session-meta.json'
export interface SessionMeta { readonly title?: string; readonly archivedAt?: number }
export interface SessionMetaStore {
  get(sessionId: string): SessionMeta
  setTitle(sessionId: string, title: string | null): Promise<void>
  setArchived(sessionId: string, archived: boolean, now: number): Promise<void>
}
export function openSessionMeta(o: {
  profileDir: AbsolutePath
  tenantId: string
  log: AppLog
}): Promise<SessionMetaStore>
/** 控制字符换成空格，去首尾空白，连续空白并成一个空格 */
export function normalizeTitle(raw: string): string
```

实现位置：apps/desktop/src/main/session-meta.ts → openSessionMeta

`apps/desktop/src/main/session.ts` → `registerSessionRoutes` 接三条新路由：`session.list` 是 `listRootSessions` 的一页，每行并上 `SessionMetaStore.get`。`session.latest`：kernel `latestSession` 选中的会话已归档时，顺着 `listRootSessions` 找最近一个没归档的、读它的尾部；都归档了回 null；没有归档的会话时和现在一样。

### 渲染端

- 列表：新组件 `components/shell/SessionList.tsx` 挂在 `Sidebar` 的「对话与任务」一节；数据在新的 `runtime/session-list.ts`；行标题和筛选是纯函数 `lib/session-list.ts` → `rowTitle`、`visibleRows`，默认标题和顶栏同一条第一句规则（`lib/session-title.ts`）。
- 点选走 `App.tsx` 里现成的 `switchTo`（横幅「回去」那条路）；归档屏幕上的会话走 `leave`。
- 上翻：`SessionStore` 只增 `loadEarlier(): Promise<void>` 和快照字段 `earlier: 'idle' | 'loading' | 'failed' | 'start'`；每页 `RESTORE_LIMIT` 条，用 `session.messages` 的 `beforeOrderSeq`，不满一页就是 `start`。
- 错误边界：新组件 `components/shell/ErrorBoundary.tsx`，两层：一层包住整个 `App`；一层包住消息区（`ChatProvider` 与 `Thread`），以会话 id 为 key。接住的错误 `console.error` 一行，由已有的界面报错日志记成 `renderer.error`。

## 一直要成立的规矩

1. 改名、归档、恢复不往 Tape 写事实，也不改 `sessions.db`：前后 `head()` 的 `lastEntryId` 与 `lastHash` 不变（由测试守）。
2. `session-meta.json` 只由主进程读写，带 `tenantId`，对不上就不用它（由测试守）；renderer 不碰 Node（由 lint 守）。
3. 三条新路由都经 `defineRoute` 与 `registerRoute`，没有裸 `ipcMain.handle`（没自动化，靠评审）。
4. 列表只出根会话；归档不删、不改任何消息（由测试守）。
5. 筛选只在渲染端内存里做，不发 IPC、不建索引（由测试守）。
6. 同一时刻最多一个顶层会话有进行中的 Run：列表点选、归档屏幕上的会话、消息区出错时的「重新载入」「回到列表」都先过离开会话的确认（由测试守；02 §离开会话 第 6 条）。
7. 新加的界面文字都走 i18n，`zh-CN` 与 `en` 两份（由 i18n:check 守）。

## 对 00 的增补

§本地持久化布局：profile 目录多一个文件 `session-meta.json`，放会话改过的标题和归档标记，格式见本 spec §存盘。host 删会话、清空会话时可以不删它的条目。

## 对 02 的增补

- §主进程与 kernel 的循环接口：`SessionService` 只增 `listRootSessions`，签名与规则见本 spec §kernel。
- §离开会话：第 1 条的入口多一个，侧栏会话列表里点另一个会话，之后按第 4 条切换。归档屏幕上的会话、消息区出错时的「重新载入」「回到列表」同样先过第 1 条。§界面范围 里 `LeaveRunDialog` 一行的「入口四个」照此读。
- §启动恢复与发送防护：「最近一个会话」在 desktop 的 `session.latest` 里再加一步：选中的根会话已归档时，改取最近一个没归档、有消息的根会话；都归档了回 null。kernel 的 `latestSession` 不变。

## 验收标准

（单测）跑在 Vitest；（e2e）是 Electron e2e，只在 CI 跑。用例名带 `session-basics 验收 N`。e2e 的多会话和长会话数据用事先写好的 `sessions.db` 夹具。

1. `listRootSessions`（单测，内存与 SQLite 两个 store）：只出根会话和有消息的会话，子 agent 会话、没有消息行的会话不出；按 `updatedAt` 倒序；`limit: 2` 分页读 5 个会话（其中 3 个 `updatedAt` 相同），每个正好出一次；`firstText` 取首条用户消息、超过 200 截断，首条不是 user 时为 null。
2. 列表行（单测 + e2e）：标题 = 改过的标题，否则 `firstText` 的第一句，都没有时写「未命名对话」；当前会话那一行带 `aria-current="page"`；e2e：新会话发出第一句后，它出现在列表最上面并高亮。
3. 三种状态（单测）：第一页没回来时列表区写「正在加载…」；一个会话都没有时写「还没有对话」；读失败写「会话列表没读出来」和「重试」，点「重试」再读一次。
4. 切换（e2e）：点另一行，消息流换成那个会话的尾部，高亮跟过去；当前会话有进行中的 Run 时先弹「停止任务 / 留在这里」，选「留在这里」不切换、`chat.stop` 0 次，选「停止任务」恰好 1 次后切换；暂停或空闲时直接切换，不弹框、`chat.stop` 0 次。
5. 改名（e2e）：行菜单「改名」出行内输入框，回车保存、Esc 放弃；保存后行与顶栏都是新标题，重启后还在；清空后保存，行与顶栏回到默认标题。
6. 存法（单测，主进程）：改名、归档写进 `session-meta.json`，文件带 `tenantId`；`normalizeTitle` 去掉首尾空白，连续空白与控制字符并成一个空格；Tape 的 `lastEntryId`、`lastHash` 前后不变；文件读不出、`version` 不认识或 `tenantId` 不对时挪成 `session-meta.corrupt.json`，列表照常出（默认标题、都不算归档），日志一行；不存在的会话回 `unknown-session`。
7. 归档与恢复（e2e）：行菜单「归档」后它从列表消失、出现在「已归档」里；在那里点「恢复」后回到列表，按活动时间排回原处；前后读回的消息行完全相同；重启后归档状态还在；「已归档」里没有会话时写「没有已归档的会话」。
8. 归档屏幕上的会话（单测）：它有进行中的 Run 时先弹同一个确认框，选「留在这里」不归档；没有时归档，窗口开空白新会话。
9. 已归档的会话（e2e）：在「已归档」里点它能打开、能接着发消息，发完它仍在「已归档」里；它在等批准时照样出现在待批横幅里。
10. 启动恢复（单测，主进程）：最近的会话已归档时，`session.latest` 回最近一个没归档、有消息的根会话和它的尾部；都归档了回 null；没有归档的会话时，回的和 kernel `latestSession` 一样。
11. 筛选（单测 + e2e）：输入后只留标题含这段字的行，不分大小写，改过的标题与默认标题都算；在「已归档」里筛的是已归档的；没有匹配时写「没有匹配的会话」；按 Esc 或清空回到全部；筛选期间 IPC 调用 0 次。
12. 上翻（e2e）：打开有 450 条消息的会话先显示最后 200 条；滚到顶部附近读前 200 条接在上面，原来最上面那条消息在视口里的位置不变（差 ≤ 2px）；再翻一次读到 50 条，之后不再请求；读的时候顶部写「正在加载更早的消息…」。
13. 拼接（单测）：同一组行分三页读进来拼出的消息流，与一次读出画出来的一样，含一次工具调用和它的结果分在两页的情形；`loadEarlier` 失败时顶部写「更早的消息没读出来」和「重试」，点「重试」再读同一页。
14. 消息区出错（单测）：消息区的组件抛错时，只有消息区换成「这个会话显示出错了」和「重新载入」「回到列表」；「回到列表」开空白新会话并展开侧栏；换一个会话 id 后消息区恢复；当前会话有进行中的 Run 时两个按钮都先过离开会话的确认；`console.error` 调一次，内容一行。
15. 整窗出错（单测）：消息区以外抛错时整窗换成「界面出错了」和「重新载入」，点了调一次窗口重新载入。
16. 文案（单测）：本 spec 新加的界面文字在 `zh-CN` 与 `en` 两份目录里都有，过 `pnpm i18n:check` 与 `copy:check`。
17. 合约（单测）：三条新路由在 `ipcRoutes` 里；请求带多余字段、`sessionId` 不是 canonical UUID、标题超过 200、`limit` 超过 200 都被拒。
18. 走查（人工）：你看一遍列表、切换、改名、归档与恢复、筛选、上翻和两种出错界面的观感与文案。

## 开放问题

1. 改名和归档存哪（D5）：本 spec 按推荐的 A（profile 目录里单独一个 `session-meta.json`）写。owner 批 ready 之前定；选 B 或 C 就碰 Tape，按本项目补充第 2 条升 heavy，§存盘、§主进程、§对 00 的增补与验收 6 重写，另加对 01 的增补。

## 修订记录

从 ready 起每次改动记一行：日期 · 哪一节 · 为什么 · 相关的提交号或 PR 号。
