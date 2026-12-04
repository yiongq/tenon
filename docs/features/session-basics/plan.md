# session-basics · plan

## 当前 / 需要你

当前：spec 是 draft，还没开工。决策卡都选了（2026-12-04，D9 同日重选）；探针 P2、P3 跑完（evidence.md）；三轮挑刺评审与可测性试译都已处置（log.md，第 3 轮是终轮）；等 owner。
需要你：点名同意 9 处改动和增补；逐张点名 D5、D6；知道三件事（点开能续跑的会话会直接续跑、老库 VACUUM 失败不重试、P3 判据看过数据后放宽）；然后批 ready。逐条如下：
1. 点名同意 9 处改动和增补，其中 3 处改已有行为：02 §主进程与 kernel 的循环接口（`deleteSession` 改为连子会话级联删除）、02 §大响应落盘（删目录失败改为清扫孤儿目录）、02 §启动恢复与发送防护（「最近一个会话」跳过已归档的）；其余 6 处是增补：00 §本地持久化布局、01 §存储端口、01 §删除语义、01 §SQLite 实现约束、02 §离开会话、02 §界面范围。比如回「session-basics 同意 9 处改动，含 deleteSession 改为级联」。
2. D5、D6 你说的是一句「都按推荐」；这两张选错难退，decisions 的规矩要逐张点名，批 ready 时请补一句，比如「session-basics D5=C、D6=A」。
3. 请留意一条现有规矩：从列表点开能续跑的会话会直接接着跑（发请求、跑工具），要改得改 02。
4. 知情：老库升级那次的 `VACUUM` 失败（剩余空间不够，最多要两个库大小）只记一行、不重试。升级前写入的旧副本只有它抹得掉，失败后再删这些老会话仍会在库文件里留残留；要每次打开都重试得另加机制，这一份不做。
5. 知情：P3 的判据是 agent 看过实测后改的冷热两档，全读冷启动从 1 秒放宽到 3 秒，第一页冷 ≤ 300 毫秒；在 decisions 的自定里，你可以推翻（推翻就走投影加列）。
6. 以上都回了，再请你回一句「session-basics 改 ready」。

## 分段

| 段 | 状态 | 这一段做完你能看到什么 | 守哪些验收 | 等 owner 做什么 |
|---|---|---|---|---|
| 一 · 底层 | 未开工，draft | 看不到界面；元数据表、列表与删除路由、删干净与清扫都有测试守着 | 1–5、13、17 | 点名 9 处改动和增补与 D5、D6；批 ready |
| 二 · 侧栏与三种操作 | 未开工 | 侧栏两组、行菜单与快捷键、两种改名、归档、删除确认、未读圆点 | 6–12、14–16、18、19、26、31、33 | 段末走查 |
| 三 · 全部会话页 | 未开工 | 两个页签、相对时间、空状态、搜标题、多选批量 | 20–25、31 | 段末走查 |
| 四 · 上翻与不白屏 | 未开工 | 长会话翻到第一句；消息区或整窗出错都有出路 | 27–30、31 | 段末走查；最后整份走查（32） |

## 步骤

- [ ] 1. 改 ready 之前
  - [x] 1.1 探针 P2、P3（2026-12-04）：结果与处理写进 evidence.md，原始输出在私有笔记。P2 结果是「还找得到」，owner 重选 D9；P3 原判据不分冷热，换成冷热两档、不加投影列。P1 已撤（D7=A）。Electron 里复跑与冷热复测挪到 2.5。
  - [x] 1.2 第 1 轮挑刺评审（2026-12-04，审过 408537a）：阻断 0、主要 9、次要 17，逐条处置记在 log.md，修在同一天的提交里。
  - [x] 1.3 第 2 轮复审（2026-12-04，审过 f4a43d7）：已修 24、修歪了 1、回归 5，逐条处置记在 log.md。
  - [x] 1.4 可测性试译（2026-12-04，审过 6cbff88，没参与起草的子 agent 只读 spec）：交回 50 条：改 spec 38 条，部分改 2 条，不改并写理由 10 条，记在 log.md。
  - [x] 1.5 第 3 轮复审（终轮，2026-12-04，审过 6539ecb）：要判的 9 条全部已修；次要 8 条全部收紧或改正，记在 log.md。之后不再评审。
  - [x] 1.6 owner 选 D5=C、D6=A（原话「都按推荐」）、D7=A、D8=A、D9=A（重选为「平时就一直开着」），都在 2026-12-04。
  - [ ] 1.7 owner 点名同意 9 处改动和增补，逐张点名 D5、D6；跑 `python3 .sdd/spec-check.py` 与 `--index`；请 owner 读一页、批 ready。
- [ ] 2. 段一 · 底层（守验收 1–5、13、17）
  - [ ] 2.1 测试作者（新上下文，只读 spec 与本 plan，不看实现）先写用例并单独提交，名字照验收矩阵；单测在现有代码上要红；log.md 记一行「测试作者提交：<提交号>」。
  - [ ] 2.2 kernel：`TapeStore` 的 `readSessionMeta`、`writeSessionMeta`（内存与 SQLite）；迁移 3 与 Postgres 那份，`scripts/check-tape-schema.mjs` 登记；`listRootSessions`、`rootSessionIds`、`childSessionsOf`，`rootSessionOf` 改读 2 行；`deleteSession` 级联；SQLite 打开连接设 `secure_delete = ON`、老库升 3 时跑一次 `VACUUM`、删会话提交后 `busy_timeout` 设 0 截断 WAL、打开时也截一次。
    - 测试改动：`packages/kernel/test/loop/subagent-run.test.ts` · `closes the child card its tree waits on when the root is cleared or deleted (%s)` 的 delete 一例 · 级联之后子会话的 Tape 跟根一起删，原断言「删根后还能从子会话 Tape 读到 `tool/approval_resolved`、之后对子卡片 `answer` 回 `already-resolved`」不再成立，改为断言子会话 Tape 为空、`answer` 回会话不存在的那一种；reset 一例不变。做时在 log.md 照记一行。
  - [ ] 2.3 contracts：五条路由与常量，登记进 `ipcRoutes`。
  - [ ] 2.4 主进程：`registerSessionRoutes` 接五条路由与 `normalizeTitle`；`session.latest` 跳过已归档的；`DesktopQueue.dropRoot`；本次运行删过的 id 并进 `refuseWhileRemoving`；`sweepOrphanFolders` 接在删除后与启动时（启动那次等快照宿主 `ready`，快照目录经 `host.snapshots.removeSession`）；`index.ts` 接线。
  - [ ] 2.5 段收尾：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm tape:check`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`；在 P3 的夹具上复测 spec 资源预算里的冷热判据（超了停下，按 evidence P3 的退路改 spec、请 owner 点名）；P2 的 `secure_delete` 读回与字节扫描在 Electron 里复跑一次（CI 或虚拟机）；多视角评审（对照 spec、安全、突变），汇总评审把突变块追加进 log.md，作者补矩阵的突变列。
- [ ] 3. 段二 · 侧栏与三种操作（守验收 6–12、14–16、18、19、26、31、33）
  - [ ] 3.1 测试作者先写用例并单独提交（同 2.1；多会话数据用事先写好的 `sessions.db` 夹具，不靠真发消息）。
  - [ ] 3.2 渲染端数据与纯函数：`runtime/session-list.ts`；`lib/` 的 `session-list.ts`（含 `mergePage`）、`session-menu.ts`、`unread.ts`。
  - [ ] 3.3 界面：`Sidebar` 两组与行；行菜单与快捷键；改名对话框与顶栏原地改名（顶栏默认标题取列表行）；删除确认框（可关）；未读的标记时机。`renderer-sidebar-chats.test.ts` 与断言「有会话后侧栏这一节不出字」的 e2e 要改，各在 log.md 记一行「测试改动」。
  - [ ] 3.4 文案进 `apps/desktop/src/i18n/locales/{en,zh-CN}`，过 `pnpm i18n:check` 与 `copy:check`。
  - [ ] 3.5 段收尾（同 2.5；e2e 以 CI 为准）。
- [ ] 4. 段三 · 全部会话页（守验收 20–25、31）
  - [ ] 4.1 测试作者先写用例并单独提交（同 3.1）。
  - [ ] 4.2 页面、页签、时间（复用 `relativeTime`）、空状态、搜索、多选（`lib/session-select.ts`）与批量分批。
  - [ ] 4.3 段收尾（同 3.5）。
- [ ] 5. 段四 · 上翻与不白屏（守验收 27–30、31）
  - [ ] 5.1 测试作者先写用例并单独提交（450 条消息的会话用夹具；29、30 用 `TENON_E2E_RENDER_THROW` 接缝，29 配扣住不放的假回复）。
  - [ ] 5.2 `SessionStore.loadEarlier` 与快照的 `earlier`；`Thread` 顶部的触发与视口钉住。
  - [ ] 5.3 `ErrorBoundary` 两层、出错文案、`createRoot` 的 `onCaughtError`、测试接缝。
  - [ ] 5.4 段收尾（同 3.5）。
- [ ] 6. 文档同步（同一个 PR）：overview 的模块与数据流加 `session_meta`、五条路由、孤儿目录清扫；`docs/ux/components.md` 加侧栏两组、行菜单、改名与删除对话框、全部会话页、出错界面，文末「## 修订」记一行；00、01、02 页头的 `Changed by` 已在起草的提交里加，核对与本 spec 的 `Changes` 成对。
- [ ] 7. 对照验收逐条核对；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」；总参考阶段表这一行的状态跟着改。
- [ ] 8. 清理：临时文件、探针与调试输出不留在仓库里（夹具和生成它的脚本留着）。
- [ ] 9. 准备走查：场景是侧栏两组与切换（含有任务在跑时、打开能续跑的会话）、行菜单与快捷键、两种改名后重启、归档与取消归档、删除（单个、批量、正在看的、有专用文件夹的、关框后台删）、全部会话页的搜索与多选、未读、上翻、两种出错界面（验收 32）；每个场景都有自动测试守着；lead 先在 CI 产物或虚拟机里录着走一遍；带你走查时在你的 Mac 上起应用，要你当次同意。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-04（第 3 轮，终轮）：三轮评审与可测性试译都处置完，之后不再评审（记录在 log.md）。第 3 轮要判的 9 条全部已修；次要 8 条都按收紧、澄清、改正处理，没加新机制：验收 3 写明已删子会话的目录被清扫是预期；验收 4 对照组改成写时关、删时开；`VACUUM` 失败的后果写准，剩余空间写最多两个库大小；对 02 的改动条补上认根读 2 行；批量删除开头就把整批根记进现有的删除中计数，`childSessionsOf` 的游标写明；「需要你」那一行加了摘要；P3 判据的出处改正；验收 23 统一成先筛已读到的。没有代码改动。下一步：等 owner 回「需要你」的 6 条，批 ready 后开段一（步骤 2）。

## Open

（无。）

## 验收矩阵

每行一条验收：最低在哪一层测、由哪个门禁拦、被哪个突变盯着（评审出了再填，先写 `—`）。层从下到上：单元、集成、e2e、live。「平台」照本项目补充第 4 条：e2e 在 CI 里只在 Linux 上全量跑。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 单元 | session-basics 验收 1: listRootSessions lists roots with messages, pages across equal timestamps and cuts firstText on a code point; rootSessionIds and childSessionsOf are bounded | test | — | 任意 |
| 2 | 单元 | session-basics 验收 2: session_meta writes leave the tape head alone, stay per tenant, cap reads at 1000 and migrate from v2 | test、lint | — | 任意 |
| 3 | 集成 | session-basics 验收 3: deleting a root cascades to every child found by one scan, clears queue and metadata, keeps both folders and refuses later sends | test | — | 任意 |
| 4 | 集成 | session-basics 验收 4: edited and retracted sentinels are gone from the db and wal after delete, a blocked checkpoint returns at once, an old db vacuums once, and orphans go through the snapshot host | test | — | 任意 |
| 5 | 单元 | session-basics 验收 5: the five session routes are registered and refuse malformed requests | test | — | 任意 |
| 6 | 单元 | session-basics 验收 6: sidebar groups split pinned and the eight most recent and show the view-all, empty, loading and failed states | test | — | 任意 |
| 7 | e2e | session-basics 验收 7: sidebar rows truncate, mark the current and unread rows, reveal the menu button and collapse | test:e2e | — | Linux |
| 8 | e2e | session-basics 验收 8: clicking another row switches, asking first while a run is live, and resumes a resumable session | test:e2e | — | Linux |
| 9 | 单元 | session-basics 验收 9: the three menus list their items, sections and keys | test | — | 任意 |
| 10 | e2e | session-basics 验收 10: single-key shortcuts act on the focused row and D only opens the confirmation | test:e2e | — | Linux |
| 11 | e2e | session-basics 验收 11: renaming from the menu dialog saves, cancels, persists and falls back to the default title | test:e2e | — | Linux |
| 12 | e2e | session-basics 验收 12: the top bar title renames in place and matches the sidebar row | test:e2e | — | Linux |
| 13 | 单元 | session-basics 验收 13: normalizeTitle collapses whitespace and non-root ids are refused | test | — | 任意 |
| 14 | e2e | session-basics 验收 14: archiving acts at once, unpins, keeps messages and leaves the open session running | test:e2e | — | Linux |
| 15 | e2e | session-basics 验收 15: unarchiving returns the row at its old activity position, unpinned | test:e2e | — | Linux |
| 16 | e2e | session-basics 验收 16: an archived session can be opened and sent to and stays archived | test:e2e | — | Linux |
| 17 | 单元 | session-basics 验收 17: session.latest skips archived sessions and list and delete wait for recovery | test | — | 任意 |
| 18 | e2e | session-basics 验收 18: the delete confirmation shows its copy, defaults to cancel, can close while deleting and deletes for good | test:e2e | — | Linux |
| 19 | e2e | session-basics 验收 19: deleting the open session stops its run once without chat.stop and opens a blank session | test:e2e | — | Linux |
| 20 | e2e | session-basics 验收 20: the all-sessions page lists rows with times and dots, switches and returns to the open session | test:e2e | — | Linux |
| 21 | 单元 | session-basics 验收 21: relativeTime covers the list bands in both locales | test | — | 任意 |
| 22 | 单元 | session-basics 验收 22: empty tabs say so and hide Select | test | — | 任意 |
| 23 | e2e | session-basics 验收 23: search filters the current tab by title without IPC<br>session-basics 验收 23: matchTitle ignores case and covers default titles | test、test:e2e | — | 任意、Linux |
| 24 | e2e | session-basics 验收 24: select mode checks rows, has a tri-state header and sets batch actions<br>session-basics 验收 24: the selection state clears on tab or query change and batches split at 200 | test、test:e2e | — | 任意、Linux |
| 25 | e2e | session-basics 验收 25: batch delete confirms N sessions and reports the ones left<br>session-basics 验收 25: batch deletes over 200 ids are split | test、test:e2e | — | 任意、Linux |
| 26 | 单元 | session-basics 验收 26: unread is set when a run ends unseen and cleared on open or focus | test | — | 任意 |
| 27 | e2e | session-basics 验收 27: scrolling up loads earlier pages down to the first message without a jump | test:e2e | — | Linux |
| 28 | 单元 | session-basics 验收 28: pages stitched in three reads match one read, and a failed page retries | test | — | 任意 |
| 29 | e2e | session-basics 验收 29: a message-area error during a held run keeps the sidebar, asks before reload, goes back to the list and logs one line | test:e2e | — | Linux |
| 30 | e2e | session-basics 验收 30: a window-wide error warns that reload stops the task, reloads once and does not throw again | test:e2e | — | Linux |
| 31 | 单元 | session-basics 验收 31: new copy exists in both locales | test、lint | — | 任意 |
| 32 | 你用 | （人工） | — | — | macOS |
| 33 | 单元 | session-basics 验收 33: mergePage never brings back a deleted or deleting row and keeps newer local edits | test | — | 任意 |
