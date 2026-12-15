# folder-control · 依据

2026-12-15 离线核对，仓库基点 `61670135`。K、C、D 以下分别相对 `packages/kernel/src/`、`packages/contracts/src/`、`apps/desktop/src/`。事实描述现状，拟改的接口见 spec。

### E1 · 新建与旧会话必须分开判断

K/session/draft.ts 的 `SessionDraft`、`createDraftStore` 最多暂存 16 份。K/loop/mailbox.ts 的 `createLoop` 和 `selectModelTurn` 有无草稿回落对话的路径。K/session/facts.ts 的 `creationEntries` 写形态及适用的工作区、模型、档位，`sessionFactsOf` 对已建立但没有形态事实的会话仍读作对话，`carryEntries` 处理清空。不能全局改缺省值。

K/tape/entry.ts 的 `ProfileSetPayload`、`WorkspaceSetPayload` 与 K/tape/provenance.ts 的 `profileSetKey` 表明形态有代内唯一键，工作区有有序路径与来源。K/session/listing.ts 的 `parentOf` 还靠开头的事实认子会话。

什么时候重核：改建立批次、草稿淘汰、根子识别或开始旧对话升级前。

### E2 · 事实与删除的边界

D/main/tape/sqlite-store.ts 的 `SESSIONS_DB_FILE` 和 D/main/tape/sql/tape.sqlite.sql 的 `tape_entry`、`session_head` 用租户与会话隔离事实、去重和进度。D/main/session-removal.ts 的 `createSessionDeletion`、`createSessionRemoval`、`sweepOrphanFolders` 覆盖删除及孤儿清扫。已建出的专用目录留给用户。参见 session-basics §主进程、验收 3、4、18。

什么时候重核：改变删除入口、目录划分或数据库键之前。

### E3 · 目录与命令

D/main/workspace.ts 的 `dedicatedFolderFor` 按用户、租户、会话计算位置。K/tools/builtin/bash.ts 的 `bashExecutor` 取首根为工作目录，专用目录按需创建。D/main/host/sandbox-config.ts 的 `protectionList`、`sandboxPreset` 区分保护项和预设。04 §档位到 srt 配置、§已知限制没有把其他所有位置列为拒读。

K/loop/mailbox.ts 的 `WorkspaceChange` 只有增删。`setWorkspaceTurn` 拒子会话，`nextWorkspace` 保序去重，`acceptedFolder` 重新解析并核验目录与父项设备号，允许专用目录尚不存在。现有新增分支没有用主进程确认值约束最后一次解析。

什么时候重核：工作区入口、沙箱配置或主目录来源变化时。

### E4 · 授权令牌、预填与早拍快照

C/ipc/session.ts 的 `workspacePick`、`workspaceUsePrefill`、`pendingGrantSchema`、`workspaceGrant` 限制新增来源及应答。D/main/folder-grants.ts 的 `createFolderGrants` 按会话保存一次令牌。D/main/workspace.ts 的 `registerWorkspaceRoutes` 中，`select` 确认全部命中长期授权时直接加入，`keepAccess` 只保存实际加入的交集，`change` 成功后即通知快照。D/main/index.ts 的 `main` 接收通知。授权后的两次解析之间仍能换链，见 06 §已知限制与代价。

D/renderer/src/components/settings/GrantDialog.tsx 的 `FolderGrantDialog` 现有三钮。D/renderer/src/lib/folder-grant.ts 的 `answerFolderGrant` 取消时不回主进程。C/ipc/config.ts 的 `configSchema` 把上次整组和持久访问分开，无多次使用历史。D/main/host/profile.ts 的 `configPath`、`withConfigLock`、`writeConfigHeld` 给出存放与并发写边界。

什么时候重核：重做令牌、配置写入、快照启动或恢复接线前。

### E5 · 工具可用性与审批独立

K/tools/registry.ts 的 `PRODUCT_BUILTINS` 有 11 个内置工具，`builtinCandidates` 按形态筛选。K/loop/batch.ts 的 `placeFor`、`judgeCall` 决定给 K/permission/decide.ts 的 `decide` 哪种位置。对话的特殊读拒绝与命令未入表发生在不同环节。

K/permission/grants.ts 的 `sessionGrants` 按历史变更删去被移除根下的文件授权，首根改变则作废命令授权。K/permission/session-view.ts 的 `buildSessionView`、`privateRead` 把已派发命令及自身落盘例外之外的读取、内容搜索算本地私密来源，仅任务形态有此分支。连接器结果另算，列名字不等于读内容。

什么时候重核：工具表、权限层输入、父子继承或来源统计变更时。

### E6 · 默认值和已有会话

D/main/approval-mode-routes.ts 的 `trackApprovalModeDefault` 追踪默认档。K/session/facts.ts 的 `approvalModeEntry`、`creationEntries` 区分用户选择和自动默认。C/ipc/config.ts 的 `configSchema` 现无统一入口的迁移答复。

D/main/run-assembly.ts 的 `createRunConnector` 读取形态默认再退到共用值。D/main/model-routes.ts 的 `registerModelRoutes` 写相应形态和共用键。D/main/provider-routes.ts 的 `registerProviderRoutes` 处理设置保存。D/main/custom-vendors/store.ts 的 `firstKeyDefaults` 区分能否发工具，`deleteCustomVendorHeld` 清除已删实例的引用。实际模型沿用条件见模型目录规格 §会话不换。

什么时候重核：配置 schema、首把密钥条件、模型解析或能力探测变更时。

### E7 · 消息小签有历史依据

K/tape/replay.ts 的 `effectiveMessages` 按首次写入的序号保序。K/loop/mailbox.ts 的 `createLoop` 在用户消息落盘后发带消息号的事件，排队插入与复用消息号需要分开。K/session/service.ts 的 `withCalls`、D/main/session.ts 的 `projectedRow`、C/ipc/session.ts 的 `messageRowSchema` 与 C/ipc/chat.ts 的 `chatEventSchema` 还没有用户消息工作区视图。K/tape/entry.ts 的 `UserMessagePayload` 不含目录。故可按同代事实顺序推导，不能从当前选择倒填。

什么时候重核：重排消息、改重试或分页投影时。

### E8 · 提示与历史

K/prompts/index.ts 的 `SYSTEM_PROMPTS` 按形态区分，`systemPrompt` 拼入语言，`PROMPT_LAYER_VERSION` 为 13，`PROMPT_LAYER_HASH` 独立校验。K/loop/run.ts 的 `assembleRequest` 取首次组装或冻结内容。K/loop/environment.ts 的 `environmentNow` 现在按形态取工作区，`environmentText` 对路径逐行转义。改为统一入口后还需考虑本次是否实际发工具。

什么时候重核：合入其他提示改动、改变工具禁发或压缩规则时。

### E9 · 评测覆盖

`apps/desktop/evals/models.ts` 的 `BASELINE_COLUMN` 对应 ADR-005 §决策的 flash 列。`apps/desktop/evals/runner.ts` 的 `runTask` 按题的旧标签选形态，`apps/desktop/evals/format.ts` 的 `gateProblems` 查比较集两种覆盖。离线清点 `docs/evals/tasks/` 有 20 题，其中 09、10、18、20 为普通对话。须保留两类场景与同列可比性。

什么时候重核：升版前按届时基线、题库和门禁重数。

### E10 · 界面依据

原型画面 2.1、2.3、15.1、15.3 支持单入口、最近项和专用目录。原型画面 3.1 有完整路径与记住选项，15.2 另问改动，13.3 有撤销。整窗里两次同意分开，取消与 Esc 后果不同。这里只取访问确认，改动沿用审批档。原型画面 3.2、5.1 带签，2.4、8.2 无签。15.4 展示继续后的反馈，不能证明路径失效应自动发送。交互基准见设计系统 §Dialog、§Menu、§UserMessage、§Composer。

什么时候重核：补图、更新导出或 owner 改定文字方案时。

## 主流同类产品的行为依据

以下是截至 2026-12-15 已有核实的结论。官指官方说明，核指静态核对，测指已有实测，推断指证据尚不足。资料用公开章节、帮助编号和核实编号定位，逐项比对及原始材料另记。没有联网复测。

### E11 · 目录与动作可以分开

官，高。帮助 15520349、16761823 和权限说明 §Workspace trust、§Permission modes 支持区分工作位置、访问与动作审批。测，旧版高。仓库评测说明 §已知差异清单及 2026-10-01 同题对比 §不可比的地方表明，先授权文件夹会影响后续询问次数。推断，低。由旧版直接推出新版的每种写、删、命令都免问，依据不足。Tenon 保留逐操作判定。

什么时候重核：重定手动档文件写入范围前。

### E12 · 主目录、追加与放弃切换

官，高。权限说明 §Working directories、项目帮助 §Use local projects for folders and codebases、命令帮助 §Developer commands 支持主目录与附加目录并存及变更时确认。核，高。变更记录 #49160、#46328 佐证工作位置与持久信任相互独立，拒绝可以保留原位置。交叉核实 G02-14 至 G02-16 只支持已有本地访问边界。最近项上限、桌面取消后是否发消息、历史签频次和弹窗位置均无通用结论。

什么时候重核：再次调整切换时点、最近列表或持久信任范围时。

### E13 · 统一入口与能力

官＋核，高。工具参考 §Tools reference、沙箱说明 §Configure defaults、引擎核实 D4-01、D4-09、D5-01、D6-10、D6-15 支持在同一循环内按能力提供工具，另判调用许可。官，高。权限档说明 §Permission modes 有尊重旧设置、一次选择新默认的先例。推断，中。不能由菜单可见推导仅文字模型能执行工具，Tenon 以实际能力和探测结果为准。

什么时候重核：调整模型能力来源、自动默认或提示行为前。

### E14 · 真实路径保护的限度

官，高。权限说明 §Symlinks 和错误说明 §Errors 支持授权后复查真实目标。核，中。交叉核实 G02-14、G02-17 和平台沙箱实现核实只能证明部分环节检查。推断，低。路径字符串相同不能证明磁盘实体始终未变，不能承诺绝无竞态。

什么时候重核：变更目录身份判据或沙箱挂载方式时。
