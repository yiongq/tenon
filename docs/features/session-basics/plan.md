# session-basics · plan

## 当前 / 需要你

当前：四段代码都已合并（#121、#122、#125、#127）。收尾的第 6、7、8 步做完（文档同步、对验收、清理，记在 log.md「实现 · 2026-12-06 · 收尾」）。2.5 留下的两件实测做完（2026-12-06）：P3 冷热复测都在预算内，P2 在 Electron 里复跑 0 处残留，记在 evidence.md「实测 · 2026-12-06」。全部会话页的渲染也量了：1000 行以内半秒上下，5000 行很慢。还没做的：第 9 步走查。
需要你：全部会话页在行很多时慢，要不要在改 implemented 之前修，由你定，见 Open 第一条。走查（验收 32）要在你的 Mac 上起应用，要你当次同意。spec 全文 32957 字符，超 heavy 档上限 25000，四段已合并，拆不拆由你定，见 Open。

## 分段

| 段 | 状态 | 这一段做完你能看到什么 | 守哪些验收 | 等 owner 做什么 |
|---|---|---|---|---|
| 一 · 底层 | 完成，已合并（#121）；冷热复测与 Electron 里复跑 P2 在 2026-12-06 做完 | 看不到界面；元数据表、列表与删除路由、删干净与清扫都有测试守着 | 1–5、13、17 | 点名 9 处改动和增补与 D5、D6；批 ready |
| 二 · 侧栏与三种操作 | 完成，已合并（#122） | 侧栏两组、行菜单与快捷键、两种改名、归档、删除确认、未读圆点 | 6–12、14–16、18、19、26、31、33 | 段末走查 |
| 三 · 全部会话页 | 完成，已合并（#125） | 两个页签、相对时间、空状态、搜标题、多选批量，有「返回」和 Esc 两个出口 | 20–25、31 | 段末走查 |
| 四 · 上翻与不白屏 | 完成，已合并（#127） | 长会话翻到第一句；消息区或整窗出错都有出路 | 27–30、31 | 段末走查；最后整份走查（32） |

## 步骤

- [x] 1. 改 ready 之前
  - [x] 1.1 探针 P2、P3（2026-12-04）：结果与处理写进 evidence.md，原始输出在私有笔记。P2 结果是「还找得到」，owner 重选 D9；P3 原判据不分冷热，换成冷热两档、不加投影列。P1 已撤（D7=A）。Electron 里复跑与冷热复测挪到 2.5。
  - [x] 1.2 第 1 轮挑刺评审（2026-12-04，审过 408537a）：阻断 0、主要 9、次要 17，逐条处置记在 log.md，修在同一天的提交里。
  - [x] 1.3 第 2 轮复审（2026-12-04，审过 f4a43d7）：已修 24、修歪了 1、回归 5，逐条处置记在 log.md。
  - [x] 1.4 可测性试译（2026-12-04，审过 6cbff88，没参与起草的子 agent 只读 spec）：交回 50 条：改 spec 38 条，部分改 2 条，不改并写理由 10 条，记在 log.md。
  - [x] 1.5 第 3 轮复审（终轮，2026-12-04，审过 6539ecb）：要判的 9 条全部已修；次要 8 条全部收紧或改正，记在 log.md。之后不再评审。
  - [x] 1.6 owner 选 D5=C、D6=A（原话「都按推荐」）、D7=A、D8=A、D9=A（重选为「平时就一直开着」），都在 2026-12-04。
  - [x] 1.7 owner 点名同意 9 处改动和增补，逐张点名 D5、D6；跑 `python3 .sdd/spec-check.py` 与 `--index`；请 owner 读一页、批 ready。做完（2026-12-04，cc19e4c，原话在 spec 页头 `Approved:`）。
- [x] 2. 段一 · 底层（守验收 1–5、13、17）
  - [x] 2.1 测试作者（新上下文，只读 spec 与本 plan，不看实现）先写用例并单独提交，名字照验收矩阵；单测在现有代码上要红；log.md 记一行「测试作者提交：<提交号>」。
  - [x] 2.2 kernel：`TapeStore` 的 `readSessionMeta`、`writeSessionMeta`（内存与 SQLite）；迁移 3 与 Postgres 那份，`scripts/check-tape-schema.mjs` 登记；`listRootSessions`、`rootSessionIds`、`childSessionsOf`，`rootSessionOf` 改读 2 行；`deleteSession` 级联；SQLite 打开连接设 `secure_delete = ON`、老库升 3 时跑一次 `VACUUM`、删会话提交后 `busy_timeout` 设 0 截断 WAL、打开时也截一次。
    - 测试改动：`packages/kernel/test/loop/subagent-run.test.ts` · `closes the child card its tree waits on when the root is cleared or deleted (%s)` 的 delete 一例 · 级联之后子会话的 Tape 跟根一起删，原断言「删根后还能从子会话 Tape 读到 `tool/approval_resolved`、之后对子卡片 `answer` 回 `already-resolved`」不再成立，改为断言子会话 Tape 为空、`answer` 回会话不存在的那一种；reset 一例不变。做时在 log.md 照记一行。
  - [x] 2.3 contracts：五条路由与常量，登记进 `ipcRoutes`。
  - [x] 2.4 主进程：`registerSessionRoutes` 接五条路由与 `normalizeTitle`；`session.latest` 跳过已归档的；`DesktopQueue.dropRoot`；本次运行删过的 id 并进 `refuseWhileRemoving`；`sweepOrphanFolders` 接在删除后与启动时（启动那次等快照宿主 `ready`，快照目录经 `host.snapshots.removeSession`）；`index.ts` 接线。
  - [x] 2.5 段收尾：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm tape:check`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`；在 P3 的夹具上复测 spec 资源预算里的冷热判据（超了停下，按 evidence P3 的退路改 spec、请 owner 点名）；P2 的 `secure_delete` 读回与字节扫描在 Electron 里复跑一次（CI 或虚拟机）；多视角评审（对照 spec、安全、突变），汇总评审把突变块追加进 log.md，作者补矩阵的突变列。
    - 实现 agent 已跑（2026-12-04，3c2a560 之上）：`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm tape:check` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6592 过、6 败（`stop-tree`、`file-bridge-fs`、`snapshot-git` 三个文件，都是沙箱里 `ps` 与子进程被拒，同三个文件在沙箱外 48 过 6 跳过）；`python3 .sdd/spec-check.py` 拦 1 条真的（没有新增评审记录，等评审）、1 条误报（见 log.md 末行）。
    - 留给 lead：P3 夹具上的冷热复测；P2 的 `secure_delete` 读回与字节扫描在 Electron 里复跑；多视角评审与突变。
    - 2026-12-06 核对：评审与突变做完了（段一实现评审三轮，审过 72e2b0c 通过，M1–M3 登记，记在 log.md；做法是新上下文的全量对抗评审，没有按视角分开记）；冷热复测与 Electron 里的复跑还没做，所以这一步不勾。
    - 2026-12-06 实测：冷热复测（本机 Node，真的实现）三项都在预算内，全读冷 2186 毫秒，用掉 3 秒上限的 73%；P2 在 CI 的 Electron 44.4.1 里复跑，发货配置 40 个布局 0 处残留，真应用里经界面删的会话三个文件都找不到。数字与做法在 evidence.md「实测 · 2026-12-06」，这一步勾上。
- [x] 3. 段二 · 侧栏与三种操作（守验收 6–12、14–16、18、19、26、31、33）
  - [x] 3.1 测试作者先写用例并单独提交（同 2.1；多会话数据用事先写好的 `sessions.db` 夹具，不靠真发消息）。
  - [x] 3.2 渲染端数据与纯函数：`runtime/session-list.ts`；`lib/` 的 `session-list.ts`（含 `mergePage`）、`session-menu.ts`、`unread.ts`。
  - [x] 3.3 界面：`Sidebar` 两组与行；行菜单与快捷键；改名对话框与顶栏原地改名（顶栏默认标题取列表行）；删除确认框（可关）；未读的标记时机。`renderer-sidebar-chats.test.ts` 与断言「有会话后侧栏这一节不出字」的 e2e 要改，各在 log.md 记一行「测试改动」。
    - 做完（2026-12-04）：`renderer-sidebar-chats.test.ts` 随 `hasChats` 删掉，记在 log.md；`ux-craft`、`session-restore` 两处 e2e 断言与 `renderer-restore-components` 的源码检查读过，不用改，理由也在 log.md。
  - [x] 3.4 文案进 `apps/desktop/src/i18n/locales/{en,zh-CN}`，过 `pnpm i18n:check` 与 `copy:check`。
  - [x] 3.5 段收尾（同 2.5；e2e 以 CI 为准）：第 3 轮评审通过（2026-12-05，审过 c897d33），CI 在 e9d7629 上全绿。
    - 实现 agent 已跑（2026-12-04，1ebe240 之上）：`pnpm format:check`、`pnpm lint`（含 `i18n:check`、`colors:check`、`copy:check`、`tape:check`）、`pnpm typecheck` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6722 过、6 败（`stop-tree`、`file-bridge-fs`、`snapshot-git` 三个文件，沙箱里 `ps` 与子进程被拒，同段一）；`python3 .sdd/spec-check.py` 拦 3 条：两条 tamper（删掉的测试文件、二进制夹具 `session-list.db` 误报）理由已写进 log.md，一条没有新增评审记录（等评审）。
    - 留给 lead：多视角评审与突变；CI 上的 e2e；`docs/README.md` 入口页重新生成（spec-check 警）。
    - 评审第 1 轮之后（2026-12-04，845363a 之上）：`pnpm format:check`、`pnpm lint`、`pnpm typecheck` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6738 过、6 败（还是沙箱里 `ps` 被拒的 `stop-tree`、`file-bridge-fs`、`snapshot-git` 那 3 个文件）；`python3 .sdd/spec-check.py` 拦 0；`--mutants`（沙箱外，2844326 上）共 9 个（段一 3 个、本轮 6 个）全部变红、存活 0。
    - 评审第 2 轮之后（2026-12-05，ccc457b 之上）：`pnpm format:check`、`pnpm lint`（含 `i18n:check`、`colors:check`、`copy:check`、`tape:check`）、`pnpm typecheck` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6751 过、6 败（还是沙箱里 `ps` 被拒的 `stop-tree`、`file-bridge-fs`、`snapshot-git` 那 3 个文件）；`--mutants`（沙箱外）共 15 个（先前 9 个、本轮 6 个）全部变红、存活 0；`python3 .sdd/spec-check.py` 只剩「审过 8e8a000 之后又改了…」的拦与「评审结论是不通过」，等第 3 轮记录绑到新 head 才会消。
- [x] 4. 段三 · 全部会话页（守验收 20–25、31）
  - [x] 4.1 测试作者先写用例并单独提交（同 3.1）：b866980（2026-12-05）。纯函数接口是测试作者定的，写在 `apps/desktop/test/support/session-basics-page.ts` 文件头：`lib/session-list.ts` 加 `tabRows`、`matchTitle`、`pageView`、`PageTab`；新模块 `lib/session-select.ts` 有 `startSelect`、`stopSelect`、`toggleRow`、`headerCheck`、`toggleHeader`、`clearPicks`、`batchButtons`、`batchPatch`、`afterBatchDelete`。e2e 的元素名在 `e2e/helpers/sessions.ts` 文件头（`sessions-*`、`sidebar-view-all`）。
  - [x] 4.2 页面、页签、时间（复用 `relativeTime`）、空状态、搜索、多选（`lib/session-select.ts`）与批量分批。做完（2026-12-05，ac60a92）：`lib/session-list.ts` 加 `tabRows`、`matchTitle`、`pageView`，新模块 `lib/session-select.ts`，组件 `SessionsPage`、`SessionsPageRow`、`SessionsSelectBar`，`AppShell` 加 `overlay`，行菜单加「选择」，侧栏「查看全部」打开页；批量分批发在 `runtime/session-list.ts` 里本来就有，页上直接用 `mark` 与 `remove`。
  - [x] 4.3 评审第 1 轮（2026-12-05，审过 248829f）：不通过，主要 3、建议 10、另有 1 条新增（页的出口，owner 已点名）；逐条处置、测试改动与登记的突变 M48–M64 在 log.md。修在 2e5418b、2008b7b、19e3a06、faf582b、160271a、c00ec3d。
  - [x] 4.3b 评审第 2 轮（2026-12-05，审过 648ec5e）：不通过，1 条 major 退化（框已关时晚到的批量删除答复抢焦点）加「返回」与 Esc 不标已读的一致性小修；修在 8ce47b3（测试）、45100e6（修）、6f0b4d7、3117eb4、8c7628c、c60a692；另把「以后再说」两条判了一遍（一条修了，一条走不到）。逐条与突变 M65 在 log.md「实现 · 2026-12-05 · 段 3 评审第 2 轮之后」，评审记录由 lead 写。
  - [x] 4.4 复审（新上下文，只读）：第 3 轮（终轮）通过（2026-12-05，审过 e447aab），记在 log.md；CI 上的 e2e、`--mutants` 与段末走查随段四走。
- [ ] 5. 段四 · 上翻与不白屏（守验收 27–30、31；代码已合并（#127），5.4 只差段末走查）
  - [x] 5.1 测试作者先写用例并单独提交（450 条消息的会话用夹具；29、30 用 `TENON_E2E_RENDER_THROW` 接缝，29 配扣住不放的假回复）：70185ee（单测）、01f64f8（e2e）、11ff552（说明），2026-12-05。
  - [x] 5.2 `SessionStore.loadEarlier` 与快照的 `earlier`；`Thread` 顶部的触发与视口钉住。做完（2026-12-05，031f226）。
  - [x] 5.3 `ErrorBoundary` 两层、出错文案、`createRoot` 的 `onCaughtError`、测试接缝。做完（2026-12-05，69f0df3；729ff59 是假桥补字段）。
  - [ ] 5.4 段收尾（同 3.5）：新上下文评审、CI 上的 e2e、`--mutants`（M66–M80 登记在 log.md）、段末走查。
    - 评审第 1 轮（审过 1003a81）不通过；处置做完（2026-12-05，938dba9…93e1884 加文档提交）。复审第 2 轮（审过 1b45153）不通过，一条 major（出错界面无条件抢焦点），处置做完（2026-12-05，7e42025、2ec95e5、a65ccbc 加文档提交）。复审第 3 轮（审过 b4023a0）通过；CI 在 63355bd 上全绿，`--mutants` 52 个全部变红、存活 0，都由相关测试杀死，约 16 分钟；#127 于 2026-12-05 合并（43cce7b）。段末走查没做。
    - 实现 agent 已跑（2026-12-05，93e1884 之上）：`pnpm format:check`、`pnpm lint`、`pnpm typecheck` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6897 过、6 败（还是沙箱里的 `stop-tree`、`file-bridge-fs`、`snapshot-git`）；已登记的突变（M1–M3、M20、M28–M84，共 52 个）里，第 2 轮新加的 M81–M84 与第 1 轮核过的 M1–M80 逐个打上，只跑 `vitest related` 就都变红，恢复后原样；e2e 没在本地跑。
- [x] 6. 文档同步（2026-12-06，收尾的 PR）：overview 的模块与数据流加 `session_meta`、五条路由、孤儿目录清扫；`docs/ux/components.md` 加侧栏两组、行菜单、改名与删除对话框、全部会话页、出错界面，文末「## 修订」记一行；00、01、02 页头的 `Changed by` 已在起草的提交里加，核对与本 spec 的 `Changes` 成对。
- [x] 7. 对照验收逐条核对（2026-12-06：33 条都有测试或标人工；矩阵改了三处用例名、四行的层、27–30 的用例与突变；阶段表状态等 owner 验收时改）；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」；总参考阶段表这一行的状态跟着改。
- [x] 8. 清理（2026-12-06：四个合并的差异里没有调试输出、探针或没人引用的夹具）：临时文件、探针与调试输出不留在仓库里（夹具和生成它的脚本留着）。
- [ ] 9. 准备走查：场景是侧栏两组与切换（含有任务在跑时、打开能续跑的会话）、行菜单与快捷键、两种改名后重启、归档与取消归档、删除（单个、批量、正在看的、有专用文件夹的、关框后台删）、全部会话页的搜索与多选、未读、上翻、两种出错界面（验收 32）；每个场景都有自动测试守着；lead 先在 CI 产物或虚拟机里录着走一遍；带你走查时在你的 Mac 上起应用，要你当次同意。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-06（实测，lead）：只动文档。
- 2.5 留下的两件实测与页的渲染测量做完，记在 evidence.md「实测 · 2026-12-06」与 log.md 同日一节。探针是临时的 e2e 用例，在草稿 PR #129（分支 `probe/session-basics-measure`，不合并），源码与原始输出另存私有笔记；记完之后 #129 关掉，分支删不删等 owner 说。
- 12-04 那次 P3 的「冷」做法（只写 5 GB 文件）在这台机器上挤不掉页缓存，这次改用 `msync(MS_INVALIDATE)` 并逐次核对。
- spec「开放问题」里「段一收尾时复测」那件就是这次做的，结果是不走退路。
- 收尾时看到的两处文字出入仍没改 spec：侧栏区头代码里是「对话与任务」，spec 修订记录简写成「对话」；删除确认框在 `session.deletePreview` 答回之前「删除」不可点，spec 没写，不矛盾。
- 下一步：owner 定页的渲染要不要先修；然后第 9 步走查。

2026-12-05（段四复审第 2 轮之后，agent）：1 条 major 处置了，没推送；先提交只含测试的提交、再提交修复。逐条在 log.md「实现 · 2026-12-05 · 段 4 评审第 2 轮之后」。
- 出错界面抢焦点（7e42025 测试、2ec95e5 修）：消息区的 `Heading` 只在 `document.activeElement` 是 null、`body`、`documentElement` 时才聚焦（`lib/error-focus.ts` 的 `takesFocus`），整窗那一层传 `always`、照旧无条件拿。消息区里原有的焦点在 React 提交取下旧节点之后落到 `body`，所以与「已落到页面上」是同一条判。顶栏标题改到一半（失焦即存）、侧栏行、开着的框里的焦点不动。e2e 一例（回复在第一段文字前扣住、点开标题填字、放行；断言焦点与值还在、`session.rename` 0 次）。
- spec：§未读、上翻、错误边界 的焦点那句加条件，修订记录另加一行（旧行不动）；a65ccbc 把单测改静态导入，`vitest related` 找得到；突变 M81–M84 登记在 log.md。
- 可能在 CI 上红的 e2e：新例里 `field.fill` 之后、放行之前，Run 在等；若真 Electron 里点标题时 Run 的事件让侧栏或顶栏重画、输入框被重挂，`toBeFocused` 会红，先看 `SessionTitle` 的 `editing` 状态有没有被重置。
- 没做：复审「以后再说」的两条（修订记录原地改写旧行；点「重新载入」后焦点落 body）；段末走查、整份走查（验收 32）。

2026-12-05（段四评审第 1 轮之后，agent）：2 major、8 条建议都处置了，没推送；每处先提交只含测试的提交、再提交修复。逐条、测试改动与 N7 的判断在 log.md「实现 · 2026-12-05 · 段 4 评审第 1 轮之后」，更正（M66 的红例、「澄清」的数目、related 的说法）在其后「更正」一节。
- 重新载入（d54d204 e2e、95d80fd 修）：`App.tsx` 的 `openById(sessionId, again)` 合并了 `switchTo` 与整窗重载，过 `leave(...)` 之后按 id 读尾部再 `show`；`again` 时 `reloads` 加一，消息区边界的 key 是「会话 id:计数」。不再 `window.location.reload()`，所以出错的不是最新的、是已归档的、或窗口是为新对话开的，都回到同一个会话；`sessionStorage` 的键让接缝一轮用完，不重抛。e2e 两例：先归档 CUR，再让它出错、点「重新载入」。
- 验收 29 第一例（938dba9）：断言看整条 `assistant-message`，`before` 取在刷日志之后。
- 上翻的空档（c74b3c6）：失败后滚动不读、恰好一屏不读、开窗不满 200 行是 `start`、上翻回来的页上有 Agent 调用就读子任务（N7：presentation-r1 §结算行与不变量 5 要求，不是新行为）。
- 出错界面的焦点与拖动带（61e3f3e 测试、06ff1c3 修、8f4dab7 收紧）：标题 `tabIndex=-1`、出现时聚焦，一次 Tab 到按钮；`WindowError` 顶上一条 `app-drag` 带，按钮在带外。拖动只有 macOS 上才有效，只有单测守（找 `app-drag` 且其中没有 `<button`）。
- 测试的静态导入（6e86e52、93e1884）：支持文件与 `session-basics-boxes.test.ts` 的变量路径动态导入改成静态，`vitest related` 现在找得到每个已登记突变的测试；`--mutants` 的 `related_gates` 因此先跑相关测试、变红就杀死，不必为这些文件退回全量。
- 文档：spec 正文（读在途时的钉位、重新载入按 id、焦点与拖动带）与修订记录（五处澄清、一条「改动」、评审第 1 轮的澄清）；decisions.md 三条自定加 owner 原话；突变 M75–M80 登记在 log.md。
- 可能在 CI 上红的 e2e，先看这几处：①归档 CUR 之后 `session.latest` 跳过已归档的会话（`leave-stop`、`chat.stop` 的次数要在 Run 真在跑时才是 1）；②「停止任务」之后 `endCodes` 应只含 `completed` 一类，若多出别的，查 `reloadReopensTheSession` 里的断言；③焦点的时机：标题在 `useEffect` 里聚焦，真 Electron 里 React 提交与 `toBeFocused` 的重试窗口若错开，才会红；④拖动带只有 macOS 上才有（`.app-drag` 在别的平台没有规则），e2e 看不到。
- 没做：段末走查、整份走查（验收 32）；`docs/ux/components.md` 与 overview 的同步在步骤 6。

## Open

2026-12-06 收尾时逐条过了一遍：已定或过时的删掉，不归这份 spec 的挪进总参考「以后再说」，剩下的是做完之前要办或要 owner 定的。

- 全部会话页在行很多时慢（CI 的 Linux 机器上量的，evidence.md「实测 · 2026-12-06」）：读完之后打开约每行 0.5 毫秒，1000 行 0.55 秒、2000 行 1.1 秒；5000 行边读边开约 22 秒（每到一页整个列表重画），进选择、全勾各约 2 秒。spec 没有渲染预算，不算违反验收。要不要在改 implemented 之前修（窗口化，或先只修「每到一页整表重画」），等 owner 定；加预算或新机制要 owner 点名这份 spec。
- P2 的复跑只在 Linux 上做了，macOS 与 Windows 上的 better-sqlite3 是同一版本的各平台预编译，没单独跑。
- 在删除进行中关掉确认框（点「关闭」）后焦点落到 body，不在批量「删除」钮上：框被整个卸掉，旧行为，spec 没写这一刻的焦点去处。走查时看，没看出问题就不改。
- spec 全文 32957 字符，超 heavy 档上限 25000（spec-check 的警告）。多出的部分在 §接口 的合约与主进程，压掉要丢信息；四段都已合并，拆不拆由 owner 定。
- `spec-check` 的 tamper 把二进制夹具 `sessions-v2.db` 当成「被删」误报，现在靠 log.md 里那一行理由过；要根治得改检查脚本（门禁文件，owner 才能动）。
- 新加的测试若用拼出来的路径动态导入被改的模块，`vitest related` 找不到它，`--mutants` 会对那个突变退回全量门禁；导入写成静态的（6e86e52、93e1884 的做法）。
- 删除失败的侧栏提示没有 e2e：要主进程回「没删掉」，现在没有注入口；行为由 `session-basics-boxes.test.ts` 的 `afterDelete` 用例守。

## 验收矩阵

每行一条验收：最低在哪一层测、由哪个门禁拦、被哪个突变盯着（评审出了再填，先写 `—`）。层从下到上：单元、集成、e2e、live。「平台」照本项目补充第 4 条：e2e 在 CI 里只在 Linux 上全量跑。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 单元 | session-basics 验收 1: listRootSessions lists roots with messages, pages across equal timestamps and cuts firstText on a code point; rootSessionIds and childSessionsOf are bounded | test | M1 | 任意 |
| 2 | 单元 | session-basics 验收 2: session_meta writes leave the tape head alone, stay per tenant, cap reads at 1000 and migrate from v2 | test、lint | — | 任意 |
| 3 | 集成 | session-basics 验收 3: deleting a root cascades to every child found by one scan, clears queue and metadata, keeps both folders and refuses later sends | test | M2、M3 | 任意 |
| 4 | 集成 | session-basics 验收 4: edited and retracted sentinels are gone from the db and wal after delete, a blocked checkpoint returns at once, an old db vacuums once, and orphans go through the snapshot host | test | — | 任意 |
| 5 | 单元 | session-basics 验收 5: the five session routes are registered and refuse malformed requests | test | — | 任意 |
| 6 | 单元 | session-basics 验收 6: sidebar groups split pinned and the eight most recent and show the view-all, empty, loading and failed states | test | M28、M45 | 任意 |
| 7 | e2e | session-basics 验收 7: sidebar rows truncate, mark the current and unread rows, reveal the menu button and collapse | test:e2e | — | Linux |
| 8 | e2e | session-basics 验收 8: clicking another row switches, asking first while a run is live, and resumes a resumable session | test:e2e | — | Linux |
| 9 | 单元 | session-basics 验收 9: the three menus list their items, sections and keys | test | — | 任意 |
| 10 | e2e | session-basics 验收 10: single-key shortcuts act on the focused row and D only opens the confirmation<br>session-basics 验收 10: single keys on a row of the page act outside select mode and do nothing inside it | test:e2e | M47 | Linux |
| 11 | e2e | session-basics 验收 11: renaming from the menu dialog saves, cancels, persists and falls back to the default title | test:e2e | — | Linux |
| 12 | e2e | session-basics 验收 12: the top bar title renames in place and matches the sidebar row | test:e2e | M42、M43、M44 | Linux |
| 13 | 单元 | session-basics 验收 13: rename normalisation and which ids the routes accept | test | — | 任意 |
| 14 | e2e | session-basics 验收 14: archiving acts at once, unpins, keeps messages and leaves the open session running | test:e2e | — | Linux |
| 15 | e2e | session-basics 验收 15: unarchiving returns the row at its old activity position, unpinned | test:e2e | — | Linux |
| 16 | e2e | session-basics 验收 16: an archived session can be opened and sent to and stays archived | test:e2e | — | Linux |
| 17 | 单元 | session-basics 验收 17: startup recovery skips archived sessions and holds the list and delete routes behind the gate | test | — | 任意 |
| 18 | e2e | session-basics 验收 18: the delete confirmation shows its copy, defaults to cancel and can be dismissed<br>session-basics 验收 18: the delete button shows the work under way, the box can be closed meanwhile, and the session is gone for good | test:e2e | — | Linux |
| 19 | e2e | session-basics 验收 19: deleting the open session stops its run once without chat.stop and opens a blank session | test:e2e | — | Linux |
| 20 | 单元、e2e | session-basics 验收 20: the all-sessions page lists rows with times and dots, switches and returns to the open session<br>session-basics 验收 20: with a task running the page asks before a row of another session or 「新对话」 moves the window, and the open session’s own row only returns to it<br>session-basics 验收 20: a task keeps running while the page is open<br>session-basics 验收 20: a tab of the all-sessions page holds its own rows, newest first<br>session-basics 验收 20: a session the sidebar does not list, switched to from the page, leaves the focus on 「查看全部」<br>session-basics 验收 20: with the page open, what is done on a row of the sidebar keeps its focus in the sidebar<br>session-basics 验收 20: the page has a way out: 「返回」 and Esc go back to the open session, its draft kept, Esc taking search and select mode first<br>session-basics 验收 20: Esc in the search box puts the search away, select mode or not<br>session-basics 验收 20: Esc outside the search box leaves select mode, and with it off closes the page<br>session-basics 验收 20: a press on the row of the session on screen returns to it and reads it; another row moves the window<br>session-basics 验收 20: the focus goes back to the sidebar’s row of the session on screen, else 「查看全部」, else the message box<br>session-basics 验收 20: a tooltip on a batch button takes the Esc: it closes, select mode and the page stay<br>session-basics 验收 20: a tooltip or menu the page’s own button opened takes the Esc, and the page does nothing | test、test:e2e | M48、M58、M62、M63 | 任意、Linux |
| 21 | 单元 | session-basics 验收 21: relativeTime covers the list bands in both locales | test | — | 任意 |
| 22 | 单元、e2e | session-basics 验收 22: empty tabs say so and hide Select<br>session-basics 验收 22: both empty tabs say so on screen and hide Select<br>session-basics 验收 22: with every page read, a tab without a row says its own sentence<br>session-basics 验收 22: while the first or a later page is being read, nothing is said to be empty; the list says it is loading<br>session-basics 验收 22: a page that failed to read says so and does not say the tab is empty | test、test:e2e | M49、M59 | 任意、Linux |
| 23 | 单元、e2e | session-basics 验收 23: search filters the current tab by title without IPC<br>session-basics 验收 23: matchTitle ignores case and covers default titles<br>session-basics 验收 23: the search filters the current tab by title<br>session-basics 验收 23: while the list is still being read the search covers the rows read so far<br>session-basics 验收 23: no match among the rows read so far is said at once, loading or not | test、test:e2e | M50 | 任意、Linux |
| 24 | 单元、e2e | session-basics 验收 24: select mode checks rows, has a tri-state header and sets batch actions<br>session-basics 验收 24: the batch actions set the mark on every ticked row and leave select mode<br>session-basics 验收 24: the state machine of select mode ticks rows, has a tri-state header and sets batch actions<br>session-basics 验收 24: a batch of 450 is sent in three requests of at most 200<br>session-basics 验收 24: the ticked rows are asked for, in the order ticked, with the value the button sets; select mode ends at once<br>session-basics 验收 24: a batch that main did not take puts select mode back with the same rows ticked<br>session-basics 验收 24: select mode the user turned on again meanwhile is not overwritten by a late failure<br>session-basics 验收 24: nothing ticked asks for nothing<br>session-basics 验收 24: 450 ticked rows are all handed to the store, which sends 200, 200 and 50<br>session-basics 验收 24: a press on the header with every row drawn ticked unticks those and keeps a tick on a row not drawn<br>session-basics 验收 24: 「选择」 of a row’s menu turns select mode on with that row ticked<br>session-basics 验收 24: 「选择」 of a row’s menu in select mode adds that row and keeps the ticks already made<br>session-basics 验收 24: after a batch mark that went through, nothing changes; the late answer never undoes a select mode the user has on | test、test:e2e | M51、M52、M54、M57、M60、M61、M64 | 任意、Linux |
| 25 | 单元、e2e | session-basics 验收 25: batch delete confirms N sessions, deletes them in one request and keeps the folder<br>session-basics 验收 25: a batch delete that left some sessions keeps only those ticked<br>session-basics 验收 25: 450 ids are asked of main in three batches of at most 200<br>session-basics 验收 25: what main did not delete comes back to the list, and the box only if it is still open<br>session-basics 验收 25: the box that asks again about the ones left still reports to whoever asked, and still knows where it was opened from<br>session-basics 验收 25: 「删除」 opens the confirmation for the ticked rows and sets no mark; select mode stays until main answers<br>session-basics 验收 25: every answer to the box changes select mode: only the rows not deleted stay ticked, then none<br>session-basics 验收 25: an answer finds its box open only while it is the same box and not closed<br>session-basics 验收 25: an answer that finds the box open puts the focus on 「选择」, wherever the focus was<br>session-basics 验收 25: an answer after the user closed the box does not take the focus from where they are, unless it was lost with the bar<br>session-basics 验收 25: when some were not deleted select mode stays and the focus is not moved<br>session-basics 验收 25: a batch delete answered after the user closed its box leaves the focus where the user is | test、test:e2e | M39、M40、M46、M53、M55、M56、M65 | 任意、Linux |
| 26 | 单元、e2e | session-basics 验收 26: unread is set when a run ends unseen and cleared on open or focus<br>session-basics 验收 26: a Run that ended behind the page is read once 「返回」 or Esc takes the user back to it | test、test:e2e | M20 | 任意、Linux |
| 27 | 单元、e2e | session-basics 验收 27: scrolling up loads earlier pages down to the first message without a jump<br>session-basics 验收 27: a window reads the 200 rows before the oldest it shows, until the start（这一组 5 例） | test、test:e2e | M66、M67、M68、M76、M78 | 任意、Linux |
| 28 | 单元、e2e | session-basics 验收 28: pages stitched in three reads match one read, and a failed page retries<br>session-basics 验收 28: the pages of a long conversation stitch together（这一组其余 6 例，另有 2 例带参数的写在验收 27 那一组里）<br>session-basics 验收 28: a failed read of the earlier page says so at the top and 「重试」 reads the same page again | test、test:e2e | M69、M70、M71、M72、M75、M77 | 任意、Linux |
| 29 | 单元、e2e | session-basics 验收 29: a message-area error during a held run keeps the sidebar, asks before reload, goes back to the list and logs one line<br>session-basics 验收 29: 「重新载入」 while the task runs asks, stops it and opens the same session again<br>session-basics 验收 29: 「重新载入」 after the task ended asks nothing and opens the same session again<br>session-basics 验收 29: an error that comes while the top bar title is being edited leaves the focus, the typed words and the name alone<br>session-basics 验收 29: the render-throw switch of the e2e cases（这一组 3 例）<br>session-basics 验收 29: the message area error view takes the keyboard only from what it replaced（这一组 4 例） | test、test:e2e | M73、M81、M82、M83、M84 | 任意、Linux |
| 30 | 单元、e2e | session-basics 验收 30: a window-wide error warns that reload stops the task, reloads once and does not throw again<br>session-basics 验收 30: an installed build does not read the variable at all<br>session-basics 验收 30: the window error view can drag the window | test、test:e2e | M74、M79、M80 | 任意、Linux |
| 31 | 单元 | session-basics 验收 31: new copy exists in both locales | test、lint | — | 任意 |
| 32 | 你用 | （人工） | — | — | macOS |
| 33 | 单元 | session-basics 验收 33: mergePage never brings back a deleted or deleting row and keeps newer local edits | test | M29、M31 | 任意 |
