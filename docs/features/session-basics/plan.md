# session-basics · plan

## 当前 / 需要你

当前：段四的实现（5.2、5.3）做完，没推送：031f226 上翻、69f0df3 错误边界与测试接缝、729ff59 假桥补字段，之后是文档提交（spec 六处只收紧的澄清、log.md「实现 · 2026-12-05 · 段 4」、本 plan）；测试作者的 70185ee、01f64f8、11ff552 在先。接着是 5.4：新上下文评审、CI 上的 e2e（`session-basics-history.spec.ts`、`session-basics-errors.spec.ts`，本地没跑）、`--mutants`（登记到 M74）、段末走查。段三第 3 轮复审已通过（审过 e447aab）。单测、format、lint、typecheck 全绿，全量 Vitest 只有沙箱里已知的 6 例败。
需要你：段末走查要在你的 Mac 上起应用，要你当次同意；整份走查（验收 32）在段四之后。段四的六处澄清都是只收紧，不用点名，写在 spec 修订记录最后一条；段三评审 1、2 轮的澄清与页面出口（「返回」和 Esc，你 2026-12-05 点名）也都在修订记录里。spec 全文超 heavy 档 25000 字符的警告还在，要不要拆子阶段由你定，见 Open。

## 分段

| 段 | 状态 | 这一段做完你能看到什么 | 守哪些验收 | 等 owner 做什么 |
|---|---|---|---|---|
| 一 · 底层 | 代码做完，待 2.5 收尾 | 看不到界面；元数据表、列表与删除路由、删干净与清扫都有测试守着 | 1–5、13、17 | 点名 9 处改动和增补与 D5、D6；批 ready |
| 二 · 侧栏与三种操作 | 完成，已合并（#122） | 侧栏两组、行菜单与快捷键、两种改名、归档、删除确认、未读圆点 | 6–12、14–16、18、19、26、31、33 | 段末走查 |
| 三 · 全部会话页 | 复审第 3 轮通过（审过 e447aab），待 CI 与段末走查 | 两个页签、相对时间、空状态、搜标题、多选批量，有「返回」和 Esc 两个出口 | 20–25、31 | 段末走查 |
| 四 · 上翻与不白屏 | 实现做完，待评审、CI 与段末走查 | 长会话翻到第一句；消息区或整窗出错都有出路 | 27–30、31 | 段末走查；最后整份走查（32） |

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
  - [x] 2.1 测试作者（新上下文，只读 spec 与本 plan，不看实现）先写用例并单独提交，名字照验收矩阵；单测在现有代码上要红；log.md 记一行「测试作者提交：<提交号>」。
  - [x] 2.2 kernel：`TapeStore` 的 `readSessionMeta`、`writeSessionMeta`（内存与 SQLite）；迁移 3 与 Postgres 那份，`scripts/check-tape-schema.mjs` 登记；`listRootSessions`、`rootSessionIds`、`childSessionsOf`，`rootSessionOf` 改读 2 行；`deleteSession` 级联；SQLite 打开连接设 `secure_delete = ON`、老库升 3 时跑一次 `VACUUM`、删会话提交后 `busy_timeout` 设 0 截断 WAL、打开时也截一次。
    - 测试改动：`packages/kernel/test/loop/subagent-run.test.ts` · `closes the child card its tree waits on when the root is cleared or deleted (%s)` 的 delete 一例 · 级联之后子会话的 Tape 跟根一起删，原断言「删根后还能从子会话 Tape 读到 `tool/approval_resolved`、之后对子卡片 `answer` 回 `already-resolved`」不再成立，改为断言子会话 Tape 为空、`answer` 回会话不存在的那一种；reset 一例不变。做时在 log.md 照记一行。
  - [x] 2.3 contracts：五条路由与常量，登记进 `ipcRoutes`。
  - [x] 2.4 主进程：`registerSessionRoutes` 接五条路由与 `normalizeTitle`；`session.latest` 跳过已归档的；`DesktopQueue.dropRoot`；本次运行删过的 id 并进 `refuseWhileRemoving`；`sweepOrphanFolders` 接在删除后与启动时（启动那次等快照宿主 `ready`，快照目录经 `host.snapshots.removeSession`）；`index.ts` 接线。
  - [ ] 2.5 段收尾：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm tape:check`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`；在 P3 的夹具上复测 spec 资源预算里的冷热判据（超了停下，按 evidence P3 的退路改 spec、请 owner 点名）；P2 的 `secure_delete` 读回与字节扫描在 Electron 里复跑一次（CI 或虚拟机）；多视角评审（对照 spec、安全、突变），汇总评审把突变块追加进 log.md，作者补矩阵的突变列。
    - 实现 agent 已跑（2026-12-04，3c2a560 之上）：`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm tape:check` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6592 过、6 败（`stop-tree`、`file-bridge-fs`、`snapshot-git` 三个文件，都是沙箱里 `ps` 与子进程被拒，同三个文件在沙箱外 48 过 6 跳过）；`python3 .sdd/spec-check.py` 拦 1 条真的（没有新增评审记录，等评审）、1 条误报（见 log.md 末行）。
    - 留给 lead：P3 夹具上的冷热复测；P2 的 `secure_delete` 读回与字节扫描在 Electron 里复跑；多视角评审与突变。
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
- [ ] 5. 段四 · 上翻与不白屏（守验收 27–30、31；5.1–5.3 做完，5.4 在做）
  - [x] 5.1 测试作者先写用例并单独提交（450 条消息的会话用夹具；29、30 用 `TENON_E2E_RENDER_THROW` 接缝，29 配扣住不放的假回复）：70185ee（单测）、01f64f8（e2e）、11ff552（说明），2026-12-05。
  - [x] 5.2 `SessionStore.loadEarlier` 与快照的 `earlier`；`Thread` 顶部的触发与视口钉住。做完（2026-12-05，031f226）。
  - [x] 5.3 `ErrorBoundary` 两层、出错文案、`createRoot` 的 `onCaughtError`、测试接缝。做完（2026-12-05，69f0df3；729ff59 是假桥补字段）。
  - [ ] 5.4 段收尾（同 3.5）：新上下文评审、CI 上的 e2e、`--mutants`（M66–M74 登记在 log.md）、段末走查。
    - 实现 agent 已跑（2026-12-05，729ff59 之上）：`pnpm format:check`、`pnpm lint`、`pnpm typecheck` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6886 过、6 败（还是沙箱里的 `stop-tree`、`file-bridge-fs`、`snapshot-git`）；九个突变实跑都变红，恢复后原样；e2e 没在本地跑。
- [ ] 6. 文档同步（同一个 PR）：overview 的模块与数据流加 `session_meta`、五条路由、孤儿目录清扫；`docs/ux/components.md` 加侧栏两组、行菜单、改名与删除对话框、全部会话页、出错界面，文末「## 修订」记一行；00、01、02 页头的 `Changed by` 已在起草的提交里加，核对与本 spec 的 `Changes` 成对。
- [ ] 7. 对照验收逐条核对；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」；总参考阶段表这一行的状态跟着改。
- [ ] 8. 清理：临时文件、探针与调试输出不留在仓库里（夹具和生成它的脚本留着）。
- [ ] 9. 准备走查：场景是侧栏两组与切换（含有任务在跑时、打开能续跑的会话）、行菜单与快捷键、两种改名后重启、归档与取消归档、删除（单个、批量、正在看的、有专用文件夹的、关框后台删）、全部会话页的搜索与多选、未读、上翻、两种出错界面（验收 32）；每个场景都有自动测试守着；lead 先在 CI 产物或虚拟机里录着走一遍；带你走查时在你的 Mac 上起应用，要你当次同意。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-05（段四实现，agent）：5.2、5.3 做完，没推送。测试作者的 70185ee、01f64f8、11ff552 在先；我的提交：031f226（上翻）、69f0df3（错误边界与测试接缝）、729ff59（测试：假桥补字段，单独一个提交），之后是文档提交。逐条与测试改动在 log.md「实现 · 2026-12-05 · 段 4」。
- 上翻：`lib/earlier.ts`（`wantsEarlier`、`earlierNote`）；`SessionStore.loadEarlier` 与快照的 `earlier`（游标 `#oldest` 是显示着的存储最旧一行的 `orderSeq`；`loading`、`start` 时不读；开窗或一页满 200 行是 `idle`，不满是 `start`；读到的一页整块接在 `turns` 前面）；组件 `thread/EarlierTop.tsx`（读之前记下视口里最上面那条消息的位置，页接上后补 `scrollTop`；触发延到下一帧，让 assistant-ui 的自动滚动先处理这次滚动；`joining` 挡住「`earlier` 已回 `idle`、DOM 还没换」那一刻的第三次读）。
- 错误边界：`components/shell/ErrorBoundary.tsx`（`ErrorBoundary`、`MessageAreaError`、`WindowError`）；`App` 里消息区一层以会话 id 为 key，「重新载入」走 `leave(...)`，「回到列表」走 `openPage`；`main.tsx` 整窗一层，`createRoot` 的 `onCaughtError` 是 `console.error(error)`，两层边界自己不打日志。接缝：`main/render-throw-seam.ts` 的 `renderThrowArguments`、preload 的 `e2eRenderThrow`、`runtime/render-throw.ts`（`startRenderThrow`、`RenderThrow`、`renderThrowCaught`）。
- 文档：spec 上翻、错误边界两条与验收 30 各加一句，修订记录一行（六处澄清，只收紧）；突变 M66–M74 登记在 log.md，实跑变红后恢复。
- 检查：`pnpm format:check`、`pnpm lint`、`pnpm typecheck` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6886 过、6 败（沙箱里的 `stop-tree`、`file-bridge-fs`、`snapshot-git`）；`python3 .sdd/spec-check.py` 见本次文档提交之后的输出。`--mutants` 整个门禁没在本机跑；Electron 与 e2e 没在本地跑，桩里（无头 Chromium、`window.tenon` 桩）按两个新 e2e 的步骤走通。
- 可能在 CI 上红的 e2e，先看这几处：①触发延到下一帧（`requestAnimationFrame`）：若 e2e 滚完立刻数请求，真 Electron 里帧的节奏与桩不同；②2px 钉位：桩里量到 ≤ 2px，真 Electron 的滚动锚定与 assistant-ui 的跟底逻辑若多挪一次，会超；③`joining`：e2e 数「读了几次」，桩里快滑再滚只读两次，真机若多一次，查 `EarlierTop` 里 `joining` 与 `pending` 的清法；④`window.location.reload()` 与 `sessionStorage`：重载后不再抛，靠 `tenon.e2e.renderThrown` 这个键在 Electron 里活过重载；⑤`renderer.error` 刚好一行：靠 `onCaughtError` 接管了 React 的默认日志，若 Electron 的控制台多出一行（例如开发构建的警告），验收 29、30 数行数会红；⑥「回到列表」：出错界面里打开全部会话页后消息区还是错的，页的 `inert` 与焦点在真应用里的表现没验。
- 没做：段末走查、整份走查（验收 32）；`docs/ux/components.md` 与 overview 的同步在步骤 6（spec-check 的 docs-sync 警：preload 改了，overview 没动）。

2026-12-05（段三评审第 2 轮之后，agent）：一条 major 退化和一条一致性小修处置了，另判了「以后再说」两条；每处先提交只含测试的提交（单测与 e2e），再提交修复，都没推送。逐条与测试改动在 log.md「实现 · 2026-12-05 · 段 3 评审第 2 轮之后」。
- 晚到的批量删除成功答复抢焦点（8ce47b3 测试、45100e6 修）：`DeleteFlow.onAnswer` 多一个 `boxOpen`，`App` 的 `confirmDelete` 在改框之前按 `boxStillOpen` 算；页按 `lib/session-page.ts` 的 `deleteFocus` 决定（没删全不动；框开着，或焦点在选择条的钮上、已在 body，才落「选择」；否则不动）。`runtime/session-ui.ts` 加 `focusAtRisk`。
- 「返回」与 Esc 不标已读（6f0b4d7 e2e、3117eb4 修）：判为澄清，不改要求；`App` 的 `closePage` 关页并按「打开」标已读，行、「返回」、Esc 共用。边角：手动标未读的正看着的会话经页回去也会读，同点行。
- 「以后再说」（8c7628c 测试、c60a692 修）：`defaultPrevented` 没用（弹层的处理在 document 上、晚于页根，且不看它）；真能触发的是提示开着时键盘在批量钮上按 Esc 会连多选一起退，页的 Esc 现在先看 `[data-popup-open]`，有就让给弹层。菜单开着而焦点在触发钮上走不到（桩里焦点都进了菜单），同一个守卫兜着，没另写用例。
- 文档：spec §全部会话页、验收 20、25、26 与修订记录最后一条、decisions 三条自定、components.md 的页那一行与修订；突变 M65 登记在 log.md，实跑变红后恢复。
- 检查：`pnpm format:check`、`pnpm lint`、`pnpm typecheck` 全绿；全量 `pnpm vitest run --maxWorkers=2` 6835 过、6 败（还是沙箱里的 `stop-tree`、`file-bridge-fs`、`snapshot-git`）；`python3 .sdd/spec-check.py` 的拦只剩评审结论与「审过之后又改了」，要等复审。`--mutants` 整个门禁没在本机跑。
- 可能在 CI 上红的 e2e：新加三例（晚到答复不抢搜索框焦点、「返回」与 Esc 各标一次已读、提示开着按 Esc 只收提示）。三例都靠 `holdRoute` 扣住 `session.delete` 或 `session.mark` 再放行；若红，先看 `afterFrames` 等的两帧够不够（焦点靠 `requestAnimationFrame` 落）、`[data-popup-open]` 在真 Electron 里 Base UI 的版本是否照标。
- 没做：spec 字数没压下来（又加了几句，见 Open）；页的 Esc 让给弹层没有对「行菜单」另写用例。

## Open

- 在删除进行中关掉确认框（点「关闭」）后焦点落到 body，不在批量「删除」钮上：框被整个卸掉，旧行为；评审 2 轮的 `focusAtRisk` 把它算作答复到时要落「选择」的情形，spec 没写这一刻的焦点去处。要不要给框关闭时一个去处（回到触发它的钮），走查时看，没看出问题就不改。
- 评审第 2 轮没为「页的 Esc 让给提示」单独登记突变（试过去掉 `popupOpen` 判断，单测与 e2e 都红，没登记以免 `--mutants` 再涨）；若复审要登记，原文是 `lib/session-page.ts` `escStep` 里 `if (on.popupOpen === true) return 'popup'`，改成删掉这一行。
- spec 全文 31324 字符（段四的六处澄清加了约一千三百字），超 heavy 档上限 25000（spec-check 的警告，评审前 28535）。多出的部分在 §接口 的合约与主进程，压掉要丢信息；按警告的意思是拆子阶段，段四开工时没有定，仍由 owner 定拆不拆。
- `apps/desktop/test/snapshots.test.ts` 的「05 验收 14、45: a later published capture…」2026-12-05 在 CI 上败过一次（ENOENT），重跑就过，原因没查；再红再查。
- 段四登记的 M66–M74 里，M66、M72（`lib/earlier.ts`）与 M73、M74（`main/render-throw-seam.ts`）的测试支持文件用拼出来的路径动态导入它们，`vitest related` 找不到测试（实测 No test files found），`--mutants` 对这四个退回全量门禁，一个要多花一轮全量测试的时间；登记的突变共 42 个（含这 9 个），CI 的 120 分钟上限够不够要看实跑。
- 页的首次渲染没量：勾选改 `Set`、行 `memo` 之后，用 P3 夹具（5000 行）在 CI 或虚拟机量一次页的首次渲染与全勾一次，走查前做；虚拟化 spec 没要求，量出慢再议。
- 全部会话页的行没有虚拟化：行数到几千时每行一个菜单根，渲染会慢；spec 的资源预算只管读与删，不管画。要不要加窗口化，段三评审或走查后再议。
- 删除失败的侧栏提示没有 e2e：要主进程回「没删掉」，现在没有注入口；只在无头 Chromium 桩里验过，行为由 `session-basics-boxes.test.ts` 的 `afterDelete` 用例守。
- 「最近」满 8 行时归档最后一行，焦点落在按归档前顺序算的下一行，不是补进原位置的第 9 行：spec 写的是「下一行，没有则上一行」，不矛盾，没修。
- P3 夹具上的冷热复测、P2 的 `secure_delete` 读回与字节扫描在 Electron 里复跑（CI 或虚拟机），见 2.5，还没做。
- `--mutants` 每个突变重跑全量测试，登记到 15 个时撞上 CI 的 30 分钟上限，已改到 60（11cc006，owner 点名），实跑 51 分钟后再改到 120（489d969）；段三、段四再加突变还会涨，根治要让突变只跑相关测试，得改检查脚本（sdd 工具的事）。
- `spec-check` 的 tamper 把二进制夹具 `sessions-v2.db` 当成「被删」误报，要改检查脚本（门禁文件，owner 才能动）或接受 log.md 里那一行理由。
- `session.rename`、`session.mark` 答的行现在走列表的取数路径，目标行离 head 时间远时要多读几页（一页 50 行）；一次批量只走一趟。最坏的一批横跨整张表，约等于读完整张列表再加约 4 倍的摘要行读；常见的改名与标记刚看过的会话，走一步就找到。spec 没给这两条路由定预算。段二渲染端若发现慢，先试把 `ROWS_STEP` 提到 200，再议是不是要给端口加按 id 的读，那要 owner 点名。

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
| 13 | 单元 | session-basics 验收 13: normalizeTitle collapses whitespace and non-root ids are refused | test | — | 任意 |
| 14 | e2e | session-basics 验收 14: archiving acts at once, unpins, keeps messages and leaves the open session running | test:e2e | — | Linux |
| 15 | e2e | session-basics 验收 15: unarchiving returns the row at its old activity position, unpinned | test:e2e | — | Linux |
| 16 | e2e | session-basics 验收 16: an archived session can be opened and sent to and stays archived | test:e2e | — | Linux |
| 17 | 单元 | session-basics 验收 17: session.latest skips archived sessions and list and delete wait for recovery | test | — | 任意 |
| 18 | e2e | session-basics 验收 18: the delete confirmation shows its copy, defaults to cancel, can close while deleting and deletes for good | test:e2e | — | Linux |
| 19 | e2e | session-basics 验收 19: deleting the open session stops its run once without chat.stop and opens a blank session | test:e2e | — | Linux |
| 20 | e2e | session-basics 验收 20: the all-sessions page lists rows with times and dots, switches and returns to the open session<br>session-basics 验收 20: with a task running the page asks before a row of another session or 「新对话」 moves the window, and the open session’s own row only returns to it<br>session-basics 验收 20: a task keeps running while the page is open<br>session-basics 验收 20: a tab of the all-sessions page holds its own rows, newest first<br>session-basics 验收 20: a session the sidebar does not list, switched to from the page, leaves the focus on 「查看全部」<br>session-basics 验收 20: with the page open, what is done on a row of the sidebar keeps its focus in the sidebar<br>session-basics 验收 20: the page has a way out: 「返回」 and Esc go back to the open session, its draft kept, Esc taking search and select mode first<br>session-basics 验收 20: Esc in the search box puts the search away, select mode or not<br>session-basics 验收 20: Esc outside the search box leaves select mode, and with it off closes the page<br>session-basics 验收 20: a press on the row of the session on screen returns to it and reads it; another row moves the window<br>session-basics 验收 20: the focus goes back to the sidebar’s row of the session on screen, else 「查看全部」, else the message box<br>session-basics 验收 20: a tooltip on a batch button takes the Esc: it closes, select mode and the page stay<br>session-basics 验收 20: a tooltip or menu the page’s own button opened takes the Esc, and the page does nothing | test、test:e2e | M48、M58、M62、M63 | 任意、Linux |
| 21 | 单元 | session-basics 验收 21: relativeTime covers the list bands in both locales | test | — | 任意 |
| 22 | 单元 | session-basics 验收 22: empty tabs say so and hide Select<br>session-basics 验收 22: both empty tabs say so on screen and hide Select<br>session-basics 验收 22: with every page read, a tab without a row says its own sentence<br>session-basics 验收 22: while the first or a later page is being read, nothing is said to be empty; the list says it is loading<br>session-basics 验收 22: a page that failed to read says so and does not say the tab is empty | test、test:e2e | M49、M59 | 任意、Linux |
| 23 | e2e | session-basics 验收 23: search filters the current tab by title without IPC<br>session-basics 验收 23: matchTitle ignores case and covers default titles<br>session-basics 验收 23: the search filters the current tab by title<br>session-basics 验收 23: while the list is still being read the search covers the rows read so far<br>session-basics 验收 23: no match among the rows read so far is said at once, loading or not | test、test:e2e | M50 | 任意、Linux |
| 24 | e2e | session-basics 验收 24: select mode checks rows, has a tri-state header and sets batch actions<br>session-basics 验收 24: the batch actions set the mark on every ticked row and leave select mode<br>session-basics 验收 24: the state machine of select mode ticks rows, has a tri-state header and sets batch actions<br>session-basics 验收 24: a batch of 450 is sent in three requests of at most 200<br>session-basics 验收 24: the ticked rows are asked for, in the order ticked, with the value the button sets; select mode ends at once<br>session-basics 验收 24: a batch that main did not take puts select mode back with the same rows ticked<br>session-basics 验收 24: select mode the user turned on again meanwhile is not overwritten by a late failure<br>session-basics 验收 24: nothing ticked asks for nothing<br>session-basics 验收 24: 450 ticked rows are all handed to the store, which sends 200, 200 and 50<br>session-basics 验收 24: a press on the header with every row drawn ticked unticks those and keeps a tick on a row not drawn<br>session-basics 验收 24: 「选择」 of a row’s menu turns select mode on with that row ticked<br>session-basics 验收 24: 「选择」 of a row’s menu in select mode adds that row and keeps the ticks already made<br>session-basics 验收 24: after a batch mark that went through, nothing changes; the late answer never undoes a select mode the user has on | test、test:e2e | M51、M52、M54、M57、M60、M61、M64 | 任意、Linux |
| 25 | e2e | session-basics 验收 25: batch delete confirms N sessions, deletes them in one request and keeps the folder<br>session-basics 验收 25: a batch delete that left some sessions keeps only those ticked<br>session-basics 验收 25: 450 ids are asked of main in three batches of at most 200<br>session-basics 验收 25: what main did not delete comes back to the list, and the box only if it is still open<br>session-basics 验收 25: the box that asks again about the ones left still reports to whoever asked, and still knows where it was opened from<br>session-basics 验收 25: 「删除」 opens the confirmation for the ticked rows and sets no mark; select mode stays until main answers<br>session-basics 验收 25: every answer to the box changes select mode: only the rows not deleted stay ticked, then none<br>session-basics 验收 25: an answer finds its box open only while it is the same box and not closed<br>session-basics 验收 25: an answer that finds the box open puts the focus on 「选择」, wherever the focus was<br>session-basics 验收 25: an answer after the user closed the box does not take the focus from where they are, unless it was lost with the bar<br>session-basics 验收 25: when some were not deleted select mode stays and the focus is not moved<br>session-basics 验收 25: a batch delete answered after the user closed its box leaves the focus where the user is | test、test:e2e | M39、M40、M46、M53、M55、M56、M65 | 任意、Linux |
| 26 | 单元、e2e | session-basics 验收 26: unread is set when a run ends unseen and cleared on open or focus<br>session-basics 验收 26: a Run that ended behind the page is read once 「返回」 or Esc takes the user back to it | test、test:e2e | M20 | 任意、Linux |
| 27 | e2e | session-basics 验收 27: scrolling up loads earlier pages down to the first message without a jump | test:e2e | — | Linux |
| 28 | 单元 | session-basics 验收 28: pages stitched in three reads match one read, and a failed page retries | test | — | 任意 |
| 29 | e2e | session-basics 验收 29: a message-area error during a held run keeps the sidebar, asks before reload, goes back to the list and logs one line | test:e2e | — | Linux |
| 30 | e2e | session-basics 验收 30: a window-wide error warns that reload stops the task, reloads once and does not throw again | test:e2e | — | Linux |
| 31 | 单元 | session-basics 验收 31: new copy exists in both locales | test、lint | — | 任意 |
| 32 | 你用 | （人工） | — | — | macOS |
| 33 | 单元 | session-basics 验收 33: mergePage never brings back a deleted or deleting row and keeps newer local edits | test | M29、M31 | 任意 |
