# folder-control · plan

## 当前 / 需要你

当前：第 2 步。三轮独立评审用完（2+7 → 1+5 → 1+2），第三轮仍有 1 个 blocker（首发预建中切公网模型可能未经确认发送历史），两条 major 交 owner。协调者停在这里，不自行开第四轮；等 owner 定：只对 blocker 修复做一次窄复审，还是把草稿与首发生命周期拆成独立 spec、缩小主份后重审。
需要你：逐项点名决策卡、旧条款及适用方式。第二轮新增取舍见下，原有未决项仍保留。未画交互、评测执行与预算、验收和状态批准分别确认。

- 验收 3、8 要求「不读写目标、不拍照、不派发」。绑定目录身份要增加宿主存储和原位操作，旧无凭据目录要另选。只看路径会接管被预占的位置。
- 验收 7 要求「拒绝且草稿仍空，事实、最近、预填、记住均零新增」。新号、令牌和提交锁会使淘汰后必须重选。不改则迟到授权能恢复草稿，且发送可能丢失手动档。
- 验收 9 要求「返回版本和仅下标 1、B 原路径」。要增加失败响应和重选请求字段，否则无法识别或原位替换 B。

- 验收 7 要求「旧批均拒绝，零新增」。推荐撤销和实际加入同锁，撤销可能等正在提交的操作。仅在事后合并配置会让已撤销路径加入新会话。
- 验收 8 要求「父级链接持续存在仍获受阻草稿」。须允许没有工作区的草稿及空态响应，才能安全另选。验收 1 的令牌及严格失败联合涉及旧 IPC 契约，沿用原形状无法区分过期与首次进入。
- 验收 21 要求「首轮 A，首批后第一条选择 B」。需入队时登记选择，重验成本增加，否则可能丢选择或接受旧请求。验收 22 仍要求重启后依据现状决定还原入口，需受限只读预览，否则会误报。
- 验收 16 要求「旧卡缺期限仅换号一次」。推荐在判决事实增加可选期限，需兼容旧数据，否则同内容卡无法辨别新旧。

## 步骤

K、C、D、R 分别相对 `packages/kernel/src/`、`packages/contracts/src/`、`apps/desktop/src/`、`apps/desktop/src/renderer/src/`。单测放在各包 test，桌面用例放在 `apps/desktop/e2e/`。每步先补矩阵里的测试，伪对象注明复现的真实行为，变弱的断言按项目规则记入 log.md。以下 e2e 表示需交付用例，由获准的环境执行。

- [x] 1. 离线核对设计、旧条款、代码事实与选择记录。起草 spec.md、decisions.md、evidence.md、plan.md，覆盖验收 1–27，无 e2e。
- [ ] 2. 依赖 1。协调者依 spec §开放问题、§文档同步处理旧规格点名、页头配对、总参考和索引。核对未画处的补图或文字选择。核查授权、发送、切换、淘汰和关窗竞态，复查前两轮处置，修订提交后由新上下文作第三轮最终复审和可测性试译。遗留 major 交 owner 并记录建议，blocker 仍挡，按流程记 evidence.md、log.md。通过检查后取得 owner 对本份的点名 ready 及实施授权。覆盖 1–27，无 e2e。
- [ ] 3. 依赖 2。先定 C/ipc/session.ts 的 session.newDraft、草稿令牌、workspace、Repair 和消息 schema，C/ipc/chat.ts 的 chatSend、chatEventSchema、C/ipc/config.ts 的 configSchema 与 configSetRequestSchema、C/registry.ts 的 ipcRoutes 和 C/index.ts 导出。同步 K/loop/mailbox.ts 的 WorkspaceChange、K/session/service.ts 的 SessionService、K/host/adapter.ts 的 HostFs 专用目录操作。区分未建、已建、失效，区分 invalid-workspace、stale-draft 和缺密钥，核对版本和下标。
  - 逐路由双向验严格解码，覆盖 newDraft 全锁或登记失败、受阻草稿空态、facts、modelChoice、selectModel、setApprovalMode、options、forgetRecent、两种工作区结果与 chat.send 的鉴别字段。校验令牌格式后按实际会话状态判断必填或禁传，不能信任界面自报的建立状态。保留旧配置及主进程专写限制。验收 1、3、4、7–10、13、18、21、23，无 e2e。
- [ ] 4. 依赖 3。K/session/draft.ts 的 createDraftStore、K/session/facts.ts 的 creationEntries 与 carryEntries、K/loop/mailbox.ts 的 createLoop、acceptedFolder、nextWorkspace、setWorkspaceTurn 统一新建和变更。先复现专用目录被占和换链，再暂停 nextWorkspace，另建 16 份淘汰后恢复，验证令牌、版本和批次在 kernel 提交点同步比对。prebuild 和 appendOpening 覆盖淘汰与提交错开、提交锁定、全满拒绝和失败释放。K/permission/grants.ts 的 answerScope、sessionGrants 核对移除、换主和子授权。覆盖根子、准备与发送顺序、重启、两种 Tape 宿主投影。验收 1–3、5、7、8、10–12、18、21，无 e2e。
  - K/loop/mailbox.ts 的 selectModel、selectModelTurn、setApprovalMode 仅准已登记项跨首批。给预建设置暂停点，在首批前连续选择 B、C 和档位，首轮仍用 A，成功后按序各记一次，下一轮 C。失败未建则选择写入仍活草稿。另验中止、淘汰、关窗、删除清空、重启和成功后持旧令牌再投，检查默认键未误写。
- [ ] 5. 依赖 4。核对 K/tools/registry.ts 的 builtinCandidates、K/loop/batch.ts 的 placeFor 与 judgeCall、K/permission/decide.ts 的 decide、K/permission/session-view.ts 的 buildSessionView、K/tools/builtin/bash.ts 的 bashExecutor。保留八层顺序与外带检查。不可用授权重建须关联原判决，核对一次期限、旧待批重判及父子传播。K/loop/restore.ts 的 createSnapshotRestorer 分离无历史查询、历史只读预览与显式还原。K/tape/replay.ts 的 effectiveMessages、K/session/service.ts 的 withCalls 和 K/loop/mailbox.ts 的 openRound、resendOf 和用户事件共用历史工作区判据，先复现 A 失败后换 B 同文重试。验收 3、5、11–17、19、20、22、23，无 e2e。
  - K/tape/entry.ts 的 PermissionDecidedPayload、K/loop/batch.ts 的 decisionEntry、K/loop/answer.ts 的 cardChanged、rejudgeWaiting、answerTarget、rejudgeDecisionOf、K/loop/recovery.ts 的 rejudgeAtStartup 及 K/loop/mailbox.ts 的 allowCard 共用期限判据。对照无字段旧卡、一次新卡、其他原因卡，覆盖启动和允许前两条重判路径。重判落盘后投递前退出，重启复用最新号。重复、旧号、并发答复不得重复派发，拒绝和工具失效优先。
- [ ] 6. 依赖 5。D/main/workspace.ts 的 registerWorkspaceRoutes、D/main/folder-grants.ts 的 createFolderGrants、D/main/host/profile.ts 的 withConfigLock 串起来源、批次、失效成员重选、持久授权和最近列表。D/main/host/fs.ts 的 DesktopFs 与 D/main/workspace.ts 的 dedicatedFolderFor 实现原位绑定和排他创建。联验 K/tools/builtin/write.ts 的 writeExecutor、K/tools/builtin/bash.ts 的 bashExecutor 和沙箱派发，覆盖绑定丢失与换链。验收 1–13、16、18、20、22、23，无 e2e。
  - 在主进程将配置锁内提交操作接入根队列，kernel 不直接读配置。D/main/workspace.ts 的 select、change、keepAccess 与撤销统一调用 D/main/host/profile.ts 的 withConfigLock、writeConfigHeld。解析、弹窗和排队不持锁。撤销成功即使同一路径重新记住，先前批次仍作废。测试系统、预填、最近、重选的全免问和混选，覆盖解析中、答复后取锁前、取锁后提交中、切会话再返回、写配置失败，分别断言事实、配置、令牌和快照，限制等待时间以发现锁顺序反转。
  - D/main/chat.ts 的 registerChatRoutes、D/main/index.ts 的 main、D/main/session-removal.ts 的 createSessionRemoval、D/main/snapshot-routes.ts 的 registerSnapshotRoutes 协调首用、删除和快照。D/main/host/snapshots.ts 的 DesktopSnapshots.status、configure、setWorkspace、preview、prepare 分开只读和首拍，取消旧任务，阻止重解析改根。用真宿主联验 isConfigured、清扫及纯文字重启。同步 D/main/session.ts 的 projectedRow 及关机拒收清单。
  - 专用父级链接不移走，受阻草稿先取消、再授权独立目录，未选择时检查 facts 为空、待批或取消保留空态、无根发送失败。首发后也不得接管异物。D/main/host/snapshot-restore.ts 的 planRestore 配合同一份存活快照和 Tape，分别在重启前还原或保留差异，检查 canRestore、跳过项与零预热。另在预览中换根、删根、清理快照，禁止旧结果覆盖新版本或继续读取失效路径。
- [ ] 7. 依赖 6。D/main/approval-mode-routes.ts 的 trackApprovalModeDefault、D/main/config.ts 的 registerConfigRoutes 实现迁移与策略约束。D/main/run-assembly.ts 的 createRunConnector、D/main/model-routes.ts 的 registerModelRoutes、D/main/provider-routes.ts 的 registerProviderRoutes 和 D/main/custom-vendors/store.ts 的 firstKeyDefaults 统一解析与写回。模型选择进入根队列后再异步校验实例，避免等待配置锁时错过建立边界。核对删除、暂扣、缺密钥与历史保留，失效选择不能写默认。验收 1、2、14、18、20、21，无 e2e。
- [ ] 8. 依赖 7。提示层与评测单独实施，需 owner 授权。K/prompts/index.ts 的 SYSTEM_PROMPTS、PROMPT_LAYER_VERSION、PROMPT_LAYER_HASH，K/loop/environment.ts 的 environmentNow，K/loop/run.ts 的 assembleRequest 处理首用和冻结。改 `apps/desktop/evals/runner.ts` 的 runTask、同目录 format.ts 的 gateProblems，保留题库两类覆盖与旧记录。先离线测 14、20、25，无 e2e。另核执行和预算上限后才跑验收 26，按 spec §模型与提示层逐题对照、核补测和门禁，结果进 `docs/evals/results/`，费用记 log.md。
- [ ] 9. 依赖 6、7、8 的离线实现和批准的界面依据。R/App.tsx 的 freshConversation 和 R/runtime/session-store.ts 的 SessionStore 等主进程签发，绑定选择和首发，处理淘汰、带版本重选和保留输入。受阻草稿仍可打开系统框。R/components/thread/Composer.tsx 的 Composer、R/components/composer/ 下 ComposerLead.tsx、FolderToggle.tsx、FolderChip.tsx 的同名组件移除开关并接入菜单。R/lib/folder-grant.ts 的 answerFolderGrant、R/components/settings/GrantDialog.tsx 的 FolderGrantDialog 和 FolderAccessSection.tsx 的 FolderAccessSection 接授权、撤销、焦点、取消与续发。验收 1–13、18、24、27，含 e2e。
- [ ] 10. 依赖 9。R/components/composer/ 下 ModelMenu.tsx、ApprovalModeMenu.tsx、ComposerBanner.tsx 与 R/components/settings/ApprovalDefaultSection.tsx 的同名组件接迁移和文字模型。R/runtime/thread-model.ts 的 userMessage、R/components/thread/Message.tsx 的 UserMessage 接小签及历史，联验换根重试、不可用卡期限和还原说明。R/runtime/snapshot-refresh.ts 的 SnapshotRefresh.event 及重新挂载查询不得触发首拍。9、10 同步 D/i18n/locales/{zh-CN,en}/common.json。验收 14–24、27，含 e2e。
- [ ] 11. 依赖 8–10。按 spec §文档同步更新现行文档。执行格式、lint、类型、最小相关测试与 spec-check，核对两平台沙箱和 e2e、评测门禁、突变和改动体量。新上下文独立评审，按证据修复、重验并记录，核实对应提交的 CI。验收 1–27，含 e2e。
- [ ] 12. 依赖 11。准备走查，对照矩阵逐条核对自动结果、授权与证据。现场演示 1–27，尤其路径授权、真实选择框、迁移及取消。live 展示已批准的结果，重跑另核。逐项记录 owner 验收，按需复验 e2e。
- [ ] 13. 依赖 12。清理探针临时材料和假数据，核对索引、回链、费用与后续事项，重跑 spec-check。无新增 e2e。
- [ ] 14. owner 验收 → 改 Status

测试基准待点名。第 5 步核对 `packages/kernel/test/loop/sandbox-bash.test.ts` 的 `04 不变量 18 (unavailable)`，原会话许可和第二次免问改为只准一次和再次出卡。第 6 步保留 session-basics 验收 4 的真宿主在用豁免，另测新草稿零配置。第 10 步仅按 stream-progress 验收 23 的两处拟议例外更新断言。实施时据实际改动逐条记测试改动，其他回归保留。

同文件冲突：第 3–5 步顺写 mailbox.ts 和 service.ts，第 6–8 步共用发送、配置和模型装配入口，第 9–10 步共用会话状态及双语键。输入框规格须基于本份已定的行为再改 Composer、FolderChip、ModelMenu 与档位布局。旧对话小份碰同一批会话事实、冻结提示与工具表，按文件夹授权碰同一权限判定、弹窗和设置，均待主份接口稳定后再接。回复规格只联验气泡和操作栏，不能顺带改其验收基准。

## 交接

2026-12-15 · `docs/folder-control`，HEAD `2be076c1`。第一轮九条已绑定 `3a43a536`。第二轮原文和待提交处置已追加到 log.md。协调者提交后按追加规则记录修复号，第三轮是最后一轮，重点复跑第二轮六项和反向时序。仍为 draft。仅改本目录文档，按任务离线，未核远端 PR、CI，未跑产品、桌面或评测。

## Open

- 第二轮待点名的契约及取舍见决策卡 D1、D2、D5、D8、D11、D16 和依据 E20–E24。

- 首轮新增选择见决策卡 D1、D5、D6、D8、D9、D13、D15、D16。两平台须先验证宿主能在目录使用时维持原身份，做不到就拒绝，不退回只比较字符串。

- ready 前按讨论记录逐卡确认尚未点名的选择，尤其重开路径复核、空闲限制、配置写回与数量/时间预算，旧条款由 owner 指定适用办法。
- 实施前依 owner 补图或明确接受的文字，核准授权时机、文件夹管理、发送退路及默认档迁移框。
- 评测前按实际版本和题数核准费用、执行与补测。现场走查前核对真实窗口授权。

## 验收矩阵

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 集成 | folder-control 验收 1 首发时序与各路由失效联合解码 | test | — | macOS、Linux |
| 2 | 集成 | folder-control 验收 2 旧根兼容与清空删除 | test | — | macOS、Linux |
| 3 | 集成 | folder-control 验收 3 专用目录排他创建与绑定丢失拒绝 | test | — | macOS、Linux |
| 4 | e2e | folder-control 验收 4 主动选择与预填的确认时点 | test:e2e | — | macOS、Linux |
| 5 | 集成 | folder-control 验收 5 首用前零读取零配置和清扫边界 | test | — | macOS、Linux |
| 6 | e2e | folder-control 验收 6 混选整批授权与逐项撤销 | test:e2e | — | macOS、Linux |
| 7 | 集成 | folder-control 验收 7 撤销与加入同锁及淘汰后迟到批次零写入 | test | — | macOS、Linux |
| 8 | 集成 | folder-control 验收 8 四路换链与专用目录受阻后另选 | test | — | macOS、Linux |
| 9 | e2e | folder-control 验收 9 失效下标及版本复核和退专用续发 | test:e2e | — | macOS、Linux |
| 10 | e2e | folder-control 验收 10 多根顺序与命令位置 | test:e2e | — | macOS、Linux |
| 11 | 集成 | folder-control 验收 11 忙时拒绝和切回同值拒旧批 | test | — | macOS、Linux |
| 12 | 集成 | folder-control 验收 12 父子授权失效及待批重判 | test | — | macOS、Linux |
| 13 | 集成 | folder-control 验收 13 最近五项和预填授权互不替代 | test | — | macOS、Linux |
| 14 | 单元 | folder-control 验收 14 候选裁剪与冻结 | test | — | macOS、Linux |
| 15 | 集成 | folder-control 验收 15 手动逐操作判定与路径保护 | test | — | macOS、Linux |
| 16 | 集成 | folder-control 验收 16 沙箱根网络与不可用卡换号和重启 | test、test:macos | — | macOS、Linux |
| 17 | 单元 | folder-control 验收 17 私密来源合并与机器只收紧 | test | — | macOS、Linux |
| 18 | e2e | folder-control 验收 18 旧自动迁移与手动草稿淘汰 | test:e2e | — | macOS、Linux |
| 19 | 集成 | folder-control 验收 19 自动条件与两种降档 | test | — | macOS、Linux |
| 20 | 集成 | folder-control 验收 20 文字模型不发工具路径且历史查询不预热 | test | — | macOS、Linux |
| 21 | 集成 | folder-control 验收 21 首发预建中选模型及默认与公网确认 | test | — | macOS、Linux |
| 22 | 集成 | folder-control 验收 22 重启按现状还原与换根废弃迟到预览 | test | — | macOS、Linux |
| 23 | e2e | folder-control 验收 23 换根重试小签与实际执行位置一致 | test:e2e | — | macOS、Linux |
| 24 | e2e | folder-control 验收 24 双语焦点和审批卡逐字回归 | test:e2e | — | macOS、Linux |
| 25 | 单元 | folder-control 验收 25 提示哈希和两类题覆盖 | test | — | macOS、Linux |
| 26 | live | folder-control 验收 26 同列全集逐题对照 | pnpm evals:gate | — | macOS（获准执行）、Linux（门禁） |
| 27 | 你用 | （人工）folder-control 验收 27 原生选择框与授权意图现场核对 | — | — | macOS、Linux |
