# folder-control · plan

## 当前 / 需要你

当前：主份四份文档已起草，仍是 draft。下一步由协调者核对第 2 步的未决项并组织评审。未改代码、原型、旧规格或总参考。
需要你：确认待点名卡、旧规格每项改动与适用方式，裁定未画交互和拟议边界。提示评测的执行、费用上限和真实凭据另行授权。验收和状态批准分别记录。

## 步骤

K、C、D、R 分别相对 `packages/kernel/src/`、`packages/contracts/src/`、`apps/desktop/src/`、`apps/desktop/src/renderer/src/`。单测放在各包 test，桌面用例放在 `apps/desktop/e2e/`。每步先补矩阵里的测试，伪对象注明复现的真实行为，变弱的断言按项目规则记入 log.md。以下 e2e 表示需交付用例，由获准的环境执行。

- [x] 1. 离线核对设计、旧条款、代码事实与选择记录。起草 spec.md、decisions.md、evidence.md、plan.md，覆盖验收 1–27，无 e2e。
- [ ] 2. 依赖 1。协调者依 spec §开放问题、§文档同步处理旧规格点名、页头配对、总参考和索引。核对未画处的补图或文字选择。核查授权、发送、切换、淘汰和关窗竞态，做 heavy 探针和含安全、可测性视角的独立挑刺评审，处置后由新上下文作可测性试译，按流程记 evidence.md、log.md。通过检查后取得 owner 对本份的点名 ready 及实施授权。覆盖 1–27，无 e2e。
- [ ] 3. 依赖 2。先定 C/ipc/session.ts 的 workspace 与消息 schema、C/ipc/chat.ts 的 chatEventSchema、C/ipc/config.ts 的 configSchema 与 configSetRequestSchema、C/registry.ts 的 ipcRoutes 和 C/index.ts 导出。同步 K/loop/mailbox.ts 的 WorkspaceChange、K/session/service.ts 的 SessionService 接口。验严格解码、旧配置、过期分支与主进程专写限制。验收 1、4、7、8、10、13、18、21、23，无 e2e。
- [ ] 4. 依赖 3。K/session/draft.ts 的 createDraftStore、K/session/facts.ts 的 creationEntries 与 carryEntries、K/loop/mailbox.ts 的 createLoop、acceptedFolder、nextWorkspace、setWorkspaceTurn 统一新建和变更。先复现换链缺口。K/permission/grants.ts 的 sessionGrants 核对移除、换主和子授权。覆盖根子、准备与发送顺序、重启、两种 Tape 宿主投影。验收 1–3、5、7、8、10–12、18，无 e2e。
- [ ] 5. 依赖 4。核对 K/tools/registry.ts 的 builtinCandidates、K/loop/batch.ts 的 placeFor 与 judgeCall、K/permission/decide.ts 的 decide、K/permission/session-view.ts 的 buildSessionView、K/tools/builtin/bash.ts 的 bashExecutor。保留八层顺序与外带检查，回归沙箱、快照与自动档。K/tape/replay.ts 的 effectiveMessages、K/session/service.ts 的 withCalls 和 K/loop/mailbox.ts 的用户事件共用历史签判据。验收 3、11–17、19、22、23，无 e2e。
- [ ] 6. 依赖 5。D/main/workspace.ts 的 registerWorkspaceRoutes、D/main/folder-grants.ts 的 createFolderGrants、D/main/host/profile.ts 的 withConfigLock 串起来源、令牌、持久授权和最近列表。D/main/chat.ts 的 registerChatRoutes、D/main/index.ts 的 main、D/main/session-removal.ts 的 createSessionRemoval、D/main/snapshot-routes.ts 的 registerSnapshotRoutes 协调首用、删除和快照。同步 D/main/session.ts 的 projectedRow 及关机拒收清单。验收 1–13、16、22、23，无 e2e。
- [ ] 7. 依赖 6。D/main/approval-mode-routes.ts 的 trackApprovalModeDefault、D/main/config.ts 的 registerConfigRoutes 实现迁移与策略约束。D/main/run-assembly.ts 的 createRunConnector、D/main/model-routes.ts 的 registerModelRoutes、D/main/provider-routes.ts 的 registerProviderRoutes 和 D/main/custom-vendors/store.ts 的 firstKeyDefaults 统一解析与写回，核对删除、暂扣、缺密钥与历史保留。验收 1、2、14、18、20、21，无 e2e。
- [ ] 8. 依赖 7。提示层与评测单独实施，需 owner 授权。K/prompts/index.ts 的 SYSTEM_PROMPTS、PROMPT_LAYER_VERSION、PROMPT_LAYER_HASH，K/loop/environment.ts 的 environmentNow，K/loop/run.ts 的 assembleRequest 处理首用和冻结。改 `apps/desktop/evals/runner.ts` 的 runTask、同目录 format.ts 的 gateProblems，保留题库两类覆盖与旧记录。先离线测 14、20、25，无 e2e。另核执行和预算上限后才跑验收 26，按 spec §模型与提示层逐题对照、核补测和门禁，结果进 `docs/evals/results/`，费用记 log.md。
- [ ] 9. 依赖 6、7、8 的离线实现和批准的界面依据。R/runtime/session-store.ts 的 SessionStore、R/components/thread/Composer.tsx 的 Composer、R/components/composer/ 下 ComposerLead.tsx、FolderToggle.tsx、FolderChip.tsx 的同名组件移除开关并接入菜单。R/lib/folder-grant.ts 的 answerFolderGrant、R/components/settings/GrantDialog.tsx 的 FolderGrantDialog 和 FolderAccessSection.tsx 的 FolderAccessSection 接授权、撤销、焦点、取消与续发。验收 1–13、24、27，含 e2e。
- [ ] 10. 依赖 9。R/components/composer/ 下 ModelMenu.tsx、ApprovalModeMenu.tsx、ComposerBanner.tsx 与 R/components/settings/ApprovalDefaultSection.tsx 的同名组件接迁移和文字模型。R/runtime/thread-model.ts 的 userMessage、R/components/thread/Message.tsx 的 UserMessage 接小签及历史，核对命令回执与还原说明。9、10 同步 D/i18n/locales/{zh-CN,en}/common.json。验收 14–24、27，含 e2e。
- [ ] 11. 依赖 8–10。按 spec §文档同步更新现行文档。执行格式、lint、类型、最小相关测试与 spec-check，核对两平台沙箱和 e2e、评测门禁、突变和改动体量。新上下文独立评审，按证据修复、重验并记录，核实对应提交的 CI。验收 1–27，含 e2e。
- [ ] 12. 依赖 11。准备走查，对照矩阵逐条核对自动结果、授权与证据。现场演示 1–27，尤其路径授权、真实选择框、迁移及取消。live 展示已批准的结果，重跑另核。逐项记录 owner 验收，按需复验 e2e。
- [ ] 13. 依赖 12。清理探针临时材料和假数据，核对索引、回链、费用与后续事项，重跑 spec-check。无新增 e2e。
- [ ] 14. owner 验收 → 改 Status

同文件冲突：第 3–5 步顺写 mailbox.ts 和 service.ts，第 6–8 步共用发送、配置和模型装配入口，第 9–10 步共用会话状态及双语键。输入框规格须基于本份已定的行为再改 Composer、FolderChip、ModelMenu 与档位布局。旧对话小份碰同一批会话事实、冻结提示与工具表，按文件夹授权碰同一权限判定、弹窗和设置，均待主份接口稳定后再接。回复规格只联验气泡和操作栏，不能顺带改其验收基准。

## 交接

2026-12-15 · 本地分支 `docs/folder-control`，基点 `61670135`。只新增本目录四份草稿，尚未提交。按任务离线，远端 PR、CI 未核实。未运行产品测试或评测。下一步是第 2 步，尚无本份的独立评审、可测性试译或状态批准。

## Open

- ready 前按讨论记录逐卡确认尚未点名的选择，尤其重开路径复核、空闲限制、配置写回与数量/时间预算，旧条款由 owner 指定适用办法。
- 实施前依 owner 补图或明确接受的文字，核准授权时机、文件夹管理、发送退路及默认档迁移框。
- 评测前按实际版本和题数核准费用、执行与补测。现场走查前核对真实窗口授权。

## 验收矩阵

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 集成 | folder-control 验收 1 新建四路同批且预建失败无残留 | test | — | macOS、Linux |
| 2 | 集成 | folder-control 验收 2 旧根兼容与清空删除 | test | — | macOS、Linux |
| 3 | 集成 | folder-control 验收 3 专用目录延迟创建与隔离 | test | — | macOS、Linux |
| 4 | e2e | folder-control 验收 4 主动选择与预填的确认时点 | test:e2e | — | macOS、Linux |
| 5 | 集成 | folder-control 验收 5 首次实际使用前零内容读取和快照 | test | — | macOS、Linux |
| 6 | e2e | folder-control 验收 6 混选整批授权与逐项撤销 | test:e2e | — | macOS、Linux |
| 7 | 集成 | folder-control 验收 7 令牌失效隔离与配置失败 | test | — | macOS、Linux |
| 8 | 集成 | folder-control 验收 8 四路换链复现与资源拒绝 | test | — | macOS、Linux |
| 9 | e2e | folder-control 验收 9 取消失效与专用目录续发 | test:e2e | — | macOS、Linux |
| 10 | e2e | folder-control 验收 10 多根顺序与命令位置 | test:e2e | — | macOS、Linux |
| 11 | 集成 | folder-control 验收 11 忙时拒绝与空闲提交 | test | — | macOS、Linux |
| 12 | 集成 | folder-control 验收 12 父子授权失效及待批重判 | test | — | macOS、Linux |
| 13 | 集成 | folder-control 验收 13 最近五项和预填授权互不替代 | test | — | macOS、Linux |
| 14 | 单元 | folder-control 验收 14 候选裁剪与冻结 | test | — | macOS、Linux |
| 15 | 集成 | folder-control 验收 15 手动逐操作判定与路径保护 | test | — | macOS、Linux |
| 16 | 集成 | folder-control 验收 16 沙箱写根网络和命令平台差异 | test、test:macos | — | macOS、Linux |
| 17 | 单元 | folder-control 验收 17 私密来源合并与机器只收紧 | test | — | macOS、Linux |
| 18 | e2e | folder-control 验收 18 旧自动一次选择和会话优先 | test:e2e | — | macOS、Linux |
| 19 | 集成 | folder-control 验收 19 自动条件与两种降档 | test | — | macOS、Linux |
| 20 | 集成 | folder-control 验收 20 文字模型禁工具且不新增路径 | test | — | macOS、Linux |
| 21 | 集成 | folder-control 验收 21 默认兼容和跨公网确认 | test | — | macOS、Linux |
| 22 | 集成 | folder-control 验收 22 快照还原与历史结算 | test | — | macOS、Linux |
| 23 | e2e | folder-control 验收 23 按消息历史标目录变化 | test:e2e | — | macOS、Linux |
| 24 | e2e | folder-control 验收 24 双语状态与键盘焦点 | test:e2e | — | macOS、Linux |
| 25 | 单元 | folder-control 验收 25 提示哈希和两类题覆盖 | test | — | macOS、Linux |
| 26 | live | folder-control 验收 26 同列全集逐题对照 | pnpm evals:gate | — | macOS（获准执行）、Linux（门禁） |
| 27 | 你用 | （人工）folder-control 验收 27 原生选择框与授权意图现场核对 | — | — | macOS、Linux |
