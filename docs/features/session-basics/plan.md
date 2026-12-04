# session-basics · plan

## 当前 / 需要你

当前：spec 是 draft（2026-12-04 起草），还没开工；改名和归档存哪（D5）在等 owner。
需要你：定 D5（推荐 A，单独一个小文件；选 B、C 要升 heavy），比如回「session-basics D5=A」；读 spec 的「给你看的一页」，确认「怎么算做完」写对了；点名同意四处增补（00 §本地持久化布局；02 §主进程与 kernel 的循环接口、§离开会话、§启动恢复与发送防护）。可测性试译处置完后，再请你回一句「session-basics 改 ready」。决策记录里 27 项 agent 自定你不推翻就算认了，最可能想推翻的是「切走后任务不在后台接着跑」。

## 分段

| 段 | 状态 | 这一段做完你能看到什么 | 守哪些验收 | 等 owner 做什么 |
|---|---|---|---|---|
| 一 · 会话列表 | 未开工，draft | 侧栏列出会话，点了能回去；改名、归档与恢复、按标题筛；启动不回到已归档的 | 1–11、16、17 | 定 D5；点名四处增补；批 ready；段末走查 |
| 二 · 上翻与不白屏 | 未开工 | 长会话一直翻到第一句；消息区或整窗出错都有出路 | 12–15 | 段末走查 |

## 步骤

- [ ] 1. 改 ready 之前
  - [ ] 1.1 owner 定 D5。选 B 或 C：页头 Tier 改 heavy，按 spec 开放问题 1 重写受影响的节，补 evidence、挑刺评审与验收矩阵，再往下走。
  - [ ] 1.2 可测性试译（新上下文、非 fork 的子 agent，只读 spec）：清单逐条处置，建 log.md 记下。
  - [ ] 1.3 跑 `python3 .sdd/spec-check.py` 与 `--index`；owner 点名四处增补、批 ready。
- [ ] 2. 段一 · 会话列表（守验收 1–11、16、17）
  - [ ] 2.1 测试作者（新上下文，只读 spec 与本 plan，不看实现）先写用例并单独提交，名字带 `session-basics 验收 N`；单测在现有代码上要红；e2e 的多会话数据用事先写好的 `sessions.db` 夹具，不靠真发消息；log.md 记一行「测试作者提交：<提交号>」。
  - [ ] 2.2 kernel：`SessionService.listRootSessions`，内存与 SQLite 两个 store 都过。
  - [ ] 2.3 contracts：三条路由与常量，登记进 `ipcRoutes`。
  - [ ] 2.4 主进程：`session-meta.ts`；`registerSessionRoutes` 接三条路由，`session.latest` 跳过已归档的；`index.ts` 打开 meta 并传进去。
  - [ ] 2.5 渲染端：`SessionList`、列表的 store、`lib/session-list.ts`；`Sidebar` 接列表；顶栏用改过的标题；点选走 `switchTo`，归档屏幕上的会话走 `leave`。`renderer-sidebar-chats.test.ts` 与断言「有会话后侧栏这一节不出字」的 e2e 要改，各在 log.md 记一行「测试改动」。
  - [ ] 2.6 文案进 `apps/desktop/src/i18n/locales/{en,zh-CN}`，过 `pnpm i18n:check` 与 `copy:check`。
  - [ ] 2.7 段一收尾：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`；e2e 以 CI 为准；新上下文独立评审，带证据的问题按细则 8 处置，记 log.md。
- [ ] 3. 段二 · 上翻与不白屏（守验收 12–15）
  - [ ] 3.1 测试作者先写用例并单独提交（同 2.1；450 条消息的会话用夹具）。
  - [ ] 3.2 `SessionStore.loadEarlier` 与快照的 `earlier`；`Thread` 顶部的触发与视口钉住。
  - [ ] 3.3 `ErrorBoundary` 两层与出错文案。
  - [ ] 3.4 段二收尾（同 2.7）。
- [ ] 4. 文档同步（同一个 PR）：overview 的模块与数据流加 `session-meta.json` 与三条路由；`docs/ux/components.md` 加会话列表与出错界面两行，文末「## 修订」记一行；00、02 页头的 `Changed by` 已在起草的提交里加，核对与本 spec 的 `Changes` 成对。
- [ ] 5. 对照验收逐条核对；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」；总参考阶段表这一行的状态跟着改。
- [ ] 6. 清理：临时文件、探针与调试输出不留在仓库里（夹具和生成它的脚本留着）。
- [ ] 7. 准备走查：场景是列表、切换（含有任务在跑时）、改名后重启、归档与恢复、筛选、上翻、两种出错界面（验收 18）；每个场景都有自动测试守着；lead 先在 CI 产物或虚拟机里录着走一遍；带你走查时在你的 Mac 上起应用，要你当次同意。
- [ ] 8. owner 验收 → 改 Status

## 交接

2026-12-04：起草了 spec、plan、decisions，没有代码改动。总参考阶段表「6（原 4d）」一行与阶段 6「任务模式界面」一条原地换成本 spec，「以后再说」里错误边界、会话列表两行合成一行指向本 spec；00、02 页头加了 `Changed by`。下一步：owner 定 D5 之后做 1.2 可测性试译，清单处置完再请 owner 点名增补、批 ready（1.3）。

## Open

（无；D5 见 spec 开放问题 1。）
