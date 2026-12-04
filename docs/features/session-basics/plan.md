# session-basics · plan

## 当前 / 需要你

当前：spec 是 draft，2026-12-04 按 owner 改的范围重写成 heavy，还没开工；D5、D6 在等 owner，探针 P1、P3 没跑。
需要你：定 D6（删除怎么和「Tape 只追加」相容，推荐 A）和 D5（置顶、未读、归档、改名存哪，推荐 C），比如回「session-basics D5=C D6=A」；读 spec 的「给你看的一页」，确认「怎么算做完」写对了；点名同意 6 处增补（00 §本地持久化布局；01 §存储端口、§删除语义；02 §主进程与 kernel 的循环接口、§离开会话、§启动恢复与发送防护）。探针、挑刺评审和可测性试译都处置完后，再请你回一句「session-basics 改 ready」。决策记录里 47 项 agent 自定你不推翻就算认了，最可能想推翻的是「归档正在看的会话留在屏幕上」和「专用文件夹只给移到废纸篓」。

## 分段

| 段 | 状态 | 这一段做完你能看到什么 | 守哪些验收 | 等 owner 做什么 |
|---|---|---|---|---|
| 一 · 底层 | 未开工，draft | 看不到界面；元数据表、列表与删除路由、删干净都有测试守着 | 1–5、13、17 | 定 D5、D6；点名 6 处增补；批 ready |
| 二 · 侧栏与三种操作 | 未开工 | 侧栏两组、行菜单与快捷键、两种改名、归档、删除确认、未读圆点 | 6–12、14–16、18、19、26、31 | 段末走查 |
| 三 · 全部会话页 | 未开工 | 两个页签、相对时间、空状态、搜标题、多选批量 | 20–25、31 | 段末走查 |
| 四 · 上翻与不白屏 | 未开工 | 长会话翻到第一句；消息区或整窗出错都有出路 | 27–30、31 | 段末走查；最后整份走查（32） |

## 步骤

- [ ] 1. 改 ready 之前
  - [ ] 1.1 探针：P1 在 CI 的 Linux 上跑（草稿 PR），macOS 那次要 owner 当次同意起应用；P3 在 SQLite 夹具上跑；P2 在 Electron 里复跑一次。结果写进 evidence.md，照「结果是 X 就改什么」改 spec，原始输出放私有笔记。
  - [ ] 1.2 挑刺评审（新上下文，Opus）：角度至少有删除的先后与中途失败（配能跑的小程序，放本文件夹 `research/`）、未读与多选的状态来回、测试视角（验收能不能测、会不会测空）、范围对照（对照 owner 原话与「不做」）。结论记 log.md「## 挑刺评审 · 日期 · 审过 <提交号>」，原文放私有笔记；发现修进 spec。
  - [ ] 1.3 可测性试译（新上下文、没参与起草的子 agent，只读 spec）：「翻不下去、要靠猜」的清单逐条处置，记 log.md「## 可测性试译 · 日期 · 审过 <提交号>」。
  - [ ] 1.4 owner 定 D5、D6，点名同意 6 处增补。选的不是推荐项：按 spec 开放问题 1、2 重写受影响的节，回到 1.2。
  - [ ] 1.5 跑 `python3 .sdd/spec-check.py` 与 `--index`；请 owner 读一页、批 ready。
- [ ] 2. 段一 · 底层（守验收 1–5、13、17）
  - [ ] 2.1 测试作者（新上下文，只读 spec 与本 plan，不看实现）先写用例并单独提交，名字照验收矩阵；单测在现有代码上要红；log.md 记一行「测试作者提交：<提交号>」。
  - [ ] 2.2 kernel：`TapeStore` 的 `readSessionMeta`、`writeSessionMeta`（内存与 SQLite）；迁移 3 与 Postgres 那份，`scripts/check-tape-schema.mjs` 登记；`listRootSessions`；`deleteSession` 先删子会话。
  - [ ] 2.3 contracts：五条路由与常量，登记进 `ipcRoutes`。
  - [ ] 2.4 主进程：`registerSessionRoutes` 接五条路由与 `normalizeTitle`；`session.latest` 跳过已归档的；`workspace.ts` → `trashDedicatedFolder`；`index.ts` 接线。
  - [ ] 2.5 段收尾：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm tape:check`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`；多视角评审（对照 spec、安全、突变），汇总评审把突变块追加进 log.md，作者补矩阵的突变列。
- [ ] 3. 段二 · 侧栏与三种操作（守验收 6–12、14–16、18、19、26、31）
  - [ ] 3.1 测试作者先写用例并单独提交（同 2.1；多会话数据用事先写好的 `sessions.db` 夹具，不靠真发消息）。
  - [ ] 3.2 渲染端数据与纯函数：`runtime/session-list.ts`；`lib/` 的 `session-list.ts`、`session-menu.ts`、`unread.ts`。
  - [ ] 3.3 界面：`Sidebar` 两组与行；行菜单与快捷键；改名对话框与顶栏原地改名；删除确认框；未读的标记时机。`renderer-sidebar-chats.test.ts` 与断言「有会话后侧栏这一节不出字」的 e2e 要改，各在 log.md 记一行「测试改动」。
  - [ ] 3.4 文案进 `apps/desktop/src/i18n/locales/{en,zh-CN}`，过 `pnpm i18n:check` 与 `copy:check`。
  - [ ] 3.5 段收尾（同 2.5；e2e 以 CI 为准）。
- [ ] 4. 段三 · 全部会话页（守验收 20–25、31）
  - [ ] 4.1 测试作者先写用例并单独提交（同 3.1）。
  - [ ] 4.2 页面、页签、时间（`lib/session-time.ts`）、空状态、搜索、多选（`lib/session-select.ts`）与批量分批。
  - [ ] 4.3 段收尾（同 3.5）。
- [ ] 5. 段四 · 上翻与不白屏（守验收 27–30、31）
  - [ ] 5.1 测试作者先写用例并单独提交（450 条消息的会话用夹具）。
  - [ ] 5.2 `SessionStore.loadEarlier` 与快照的 `earlier`；`Thread` 顶部的触发与视口钉住。
  - [ ] 5.3 `ErrorBoundary` 两层与出错文案。
  - [ ] 5.4 段收尾（同 3.5）。
- [ ] 6. 文档同步（同一个 PR）：overview 的模块与数据流加 `session_meta` 与五条路由；`docs/ux/components.md` 加侧栏两组、行菜单、改名与删除对话框、全部会话页、出错界面，文末「## 修订」记一行；00、01、02 页头的 `Changed by` 已在起草的提交里加，核对与本 spec 的 `Changes` 成对。
- [ ] 7. 对照验收逐条核对；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」；总参考阶段表这一行的状态跟着改。
- [ ] 8. 清理：临时文件、探针与调试输出不留在仓库里（夹具和生成它的脚本留着）。
- [ ] 9. 准备走查：场景是侧栏两组与切换（含有任务在跑时）、行菜单与快捷键、两种改名后重启、归档与取消归档、删除（单个、批量、正在看的、有专用文件夹的）、全部会话页的搜索与多选、未读、上翻、两种出错界面（验收 32）；每个场景都有自动测试守着；lead 先在 CI 产物或虚拟机里录着走一遍；带你走查时在你的 Mac 上起应用，要你当次同意。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-04：按 owner 改的范围（对齐指定的参照、细节做到位）重写了 spec、decisions，新建 evidence；档位改 heavy；D1–D3 记为被取代，D5 重评、D6 新出。01 页头加了 `Changed by`；00、02 页头上一版加的行照旧，和新的 `Changes` 成对（00 的增补改成「`sessions.db` 另放会话元数据表」）。P2 已跑（不开 `secure_delete`）。没有代码改动。下一步：跑 P1、P3，做挑刺评审（1.1、1.2）。

## Open

（无；D5、D6 与两个探针见 spec 开放问题。）

## 验收矩阵

每行一条验收：最低在哪一层测、由哪个门禁拦、被哪个突变盯着（评审出了再填，先写 `—`）。层从下到上：单元、集成、e2e、live。「平台」照本项目补充第 4 条：e2e 在 CI 里只在 Linux 上全量跑。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 单元 | session-basics 验收 1: listRootSessions lists roots with messages, pages across equal timestamps and cuts firstText | test | — | 任意 |
| 2 | 单元 | session-basics 验收 2: session_meta writes leave the tape head alone, stay per tenant, survive a projection rebuild and migrate from v2 | test、lint | — | 任意 |
| 3 | 集成 | session-basics 验收 3: deleting a root removes its children, metadata, snapshots and tool output and keeps both folders | test | — | 任意 |
| 4 | 单元 | session-basics 验收 4: only the dedicated folder under this tenant goes to the trash, and only when asked | test | — | 任意 |
| 5 | 单元 | session-basics 验收 5: the five session routes are registered and refuse malformed requests | test | — | 任意 |
| 6 | 单元 | session-basics 验收 6: sidebar groups split pinned and the eight most recent and show the view-all, empty, loading and failed states | test | — | 任意 |
| 7 | e2e | session-basics 验收 7: sidebar rows truncate, mark the current and unread rows, reveal the menu button and collapse | test:e2e | — | Linux |
| 8 | e2e | session-basics 验收 8: clicking another row switches, asking first while a run is live | test:e2e | — | Linux |
| 9 | 单元 | session-basics 验收 9: the three menus list their items, sections and keys | test | — | 任意 |
| 10 | e2e | session-basics 验收 10: single-key shortcuts act on the focused row and D only opens the confirmation | test:e2e | — | Linux |
| 11 | e2e | session-basics 验收 11: renaming from the menu dialog saves, cancels, persists and falls back to the default title | test:e2e | — | Linux |
| 12 | e2e | session-basics 验收 12: the top bar title renames in place | test:e2e | — | Linux |
| 13 | 单元 | session-basics 验收 13: normalizeTitle collapses whitespace and unknown sessions are refused | test | — | 任意 |
| 14 | e2e | session-basics 验收 14: archiving acts at once, unpins, keeps messages and leaves the open session running | test:e2e | — | Linux |
| 15 | e2e | session-basics 验收 15: unarchiving returns the row at its old activity position, unpinned | test:e2e | — | Linux |
| 16 | e2e | session-basics 验收 16: an archived session can be opened and sent to and stays archived | test:e2e | — | Linux |
| 17 | 单元 | session-basics 验收 17: session.latest skips archived sessions | test | — | 任意 |
| 18 | e2e | session-basics 验收 18: the delete confirmation shows its copy, defaults to cancel and deletes for good | test:e2e | — | Linux |
| 19 | e2e | session-basics 验收 19: deleting the open running session stops it once and opens a blank session | test:e2e | — | Linux |
| 20 | e2e | session-basics 验收 20: the all-sessions page lists rows with times, switches and returns to the open session | test:e2e | — | Linux |
| 21 | 单元 | session-basics 验收 21: list times are relative within a week and dates after, in both locales | test | — | 任意 |
| 22 | 单元 | session-basics 验收 22: empty tabs say so and hide Select | test | — | 任意 |
| 23 | e2e | session-basics 验收 23: search filters the current tab by title without IPC<br>session-basics 验收 23: matchTitle ignores case and covers default titles | test、test:e2e | — | 任意、Linux |
| 24 | e2e | session-basics 验收 24: select mode checks rows, has a tri-state header and runs batch actions<br>session-basics 验收 24: the selection state clears on tab or query change | test、test:e2e | — | 任意、Linux |
| 25 | e2e | session-basics 验收 25: batch delete confirms N sessions and reports the ones left<br>session-basics 验收 25: batches over 200 ids are split | test、test:e2e | — | 任意、Linux |
| 26 | 单元 | session-basics 验收 26: unread is set when a run ends unseen and cleared on open or focus | test | — | 任意 |
| 27 | e2e | session-basics 验收 27: scrolling up loads earlier pages down to the first message without a jump | test:e2e | — | Linux |
| 28 | 单元 | session-basics 验收 28: pages stitched in three reads match one read, and a failed page retries | test | — | 任意 |
| 29 | 单元 | session-basics 验收 29: a message-area error offers reload and back to list | test | — | 任意 |
| 30 | 单元 | session-basics 验收 30: a window-wide error offers reload | test | — | 任意 |
| 31 | 单元 | session-basics 验收 31: new copy exists in both locales | test、lint | — | 任意 |
| 32 | 你用 | （人工） | — | — | macOS |
