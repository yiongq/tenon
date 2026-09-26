# 02 · Agent loop — 执行计划

对应 [spec.md](./spec.md)。只记步骤和状态，不复述设计。每一步结束时仓库都是绿的。「验收 N」指 spec §验收标准，「不变量 N」指 §不变量，「开放问题 N」指 §开放问题；测试要点里的「旧 N」是瘦身前的验收编号，只为对照，断言以这里写的为准。

进度吃紧时的砍法（裁决 M1）：

- **不能砍**：第 0 步、①、②。**不在砍法里**：提问（H6）、评测基线、同题对比；要等它们做完才能标 implemented，想移出去要 owner 另外决定。
- **砍的顺序**（③ 按它的倒序实现）：先砍子 agent（H5）；再砍摘要压缩（H10，前提是日常线 glm-5.3-flash 有 1M 窗口，改用 200K 的模型要重估；spec §tools 只在下列时点变化 表里「摘要压缩」那一行随之移走，以后用 amend 加回）；最后一档由 owner 定：搜索与抓取两家一起砍（M2），这时 `HostNetwork.fetchUntrusted` 不做，对话形态只剩提问，同题对比剔掉联网题，D7、E4 的「抓取器防绕过」改为「只挡 URL 字面」。
- **怎么砍**：被砍的部分还没有代码，在 spec 顶部 Revisions 记下砍掉的目标和验收（日期、原文、原因），不走 amend，随之删的验收见 spec §验收标准 开头；契约文字留在 02，①② 已依赖的形状不删（`session/profile_set.subagentOf`、`waitingFor: 'subagent'`、收口表里「等子 agent」的分支、`ToolResultPayload.handoff` 及其 `SubagentHandoff` / `HandoffCall`（第 8 步声明）、`session/parent_link` 的载荷、`RunEndReason` 的 `time-limit`）；实现和验收移到 `docs/features/` 下的新 spec，它加成员写 `Amends: 02`；§13 阶段 2 加带日期注记（§文档同步「砍的时候再改」）。③ 要给 ① 已写代码的契约加成员时，只能把那一项照砍法移出去；例外只有给 spec §主进程与 kernel 的循环接口 的宿主端口加可选成员（暂定，开放问题 26）。
- **不算砍**：官方 key 没到手时，Anthropic 搜索后端与协议验收按 M4 记为「保证档待补」。**M5-B 是降级，不是砍**：ModelMenu 不砍，三条跨厂商回放测试 1 步内修不完才退到 M5-B，逐条记进 Revisions。手填模型 ID（M6）不在砍法里。
- **顺序可以调**（不是砍）：owner 更看重对话形态时，可以把提问、搜索与抓取挪到 ① 和 ② 之间，长输出落盘随之提前。

三条纪律：

- 发给模型的工具表里，只放审批和收口都已做完的工具（spec §一批工具怎么执行「实现纪律」）。
- 每一步开工前先看 spec §开放问题 里「最晚」落在这一步的条目；标「不开工」的没定之前，对应小步排到同一段最后，PR 里写明缺什么（AGENTS.md:7）。
- 某一步列出的验收如果还依赖后面的步骤，这一步只跑已经具备的部分，整条等依赖齐了在后一步勾上，并在实施记录里写明。主要的依赖：

| 验收 | 先跑的部分 | 补齐于 |
|---|---|---|
| 9 的结束码、`done.endReason` 与 `tool-outcome` | 第 7 步（映射、`thinking-delta`、`tool-call`、`attempt-discarded`） | 第 13 步（结束码）、第 14 步（`tool-outcome`）、第 17 步（`user-message`） |
| 13 的四组互赋 | 第 5 步（`PolicyState`） | 第 12 步（判决摘要）、第 16 步（待批行）、第 19 步（会话选择） |
| 17 的步数跨重启 | 第 13 步 | 第 15、16 步 |
| 7 的复算 promptHash、12 的挂靠与同批原子性 | 第 6、8 步的编码与写入器 | 第 10 步的组装清单、第 15 步的答复与续跑、第 19 步的选模型（旧 123） |
| 14 的「等审批」时点与崩溃时点、19 与 20 的 kernel 部分 | 第 14、15 步 | 第 15、16、20、22 步（崩溃要第 16 步的恢复，e2e 在第 20 步，要执行写入的在第 22 步） |
| 26 的拦截回执、跨 Run 批准、插话、切 provider | 第 10 步的冻结与排除 | 第 11（调用时拦下）、12（判决）、14（收口）、15、17、18（改界面语言、加文件夹）、19、20 步 |
| 27 的出卡格、36 的连接器卡 | 第 11 步的判决与 once | 第 15 步（出卡与答复）、第 20、22 步（卡界面、Everything 夹具的卡） |
| 36 的写入卡与不可逆卡 | 第 20 步的工作区外读卡 | 第 22 步 |
| 18 的续跑后插入排队消息 | 第 16 步 | 第 17 步 |
| 18 的子会话可续跑 | — | 第 31 步 |
| 20 的已排队消息排在新消息前 | 第 15 步 | 第 17 步 |
| 25 的工具集 | 第 10 步（测试注册表） | 第 18、22、26、28、29、31 步 |
| 25 的参数校验收口与 effect | 第 10 步 | 第 13、14、18、22 步 |
| 28 的判决事实 `policyVersion` 与调用时第 1 层拦下 | 第 11 步（`decide`） | 第 12、13、14 步 |
| 29 的 Glob / Grep 跳过保护子树、对话形态 Read | 第 11 步 | 第 14、18 步 |
| 31 的 `blocked-repeatedly`、停止收口、每个调用一条判决 | 第 12 步 | 第 13、14 步 |

规模粗估（M1）：第 0 步 1–2 步的量；① 15–18 步，另加模型菜单 1–1.5 步、手填模型 ID 0.3–0.5 步；② 5–6 步；③ 7–11 步；收尾 1–3 步。下面的编号是执行顺序，不是工作量。

## 第 0 步：前置（不能砍）

- [x] 1. **修补与文档落地，回答「改为 ready 之前必须定」**（一个提交，裁决 D2；PR 描述单独点名 AGENTS.md:24，按 ready 前确认过的措辞合并）
  - 读：§文档同步；§对 00-foundation 的修补「这次修补怎么记录」；01 修补 8、9；§开工前裁决；§开放问题「改为 ready 之前必须定」。
  - 交付物：00 spec 顶部第二行、01 spec 顶部第一行 `Amended by`（全文见两节修补，正文一字不动）；master-reference.md 按 §文档同步 的表逐项改，每处带日期指针；goose-mechanisms.md:546 更正；AGENTS.md:24 改写；components.md 就地改行，parity-audit-2026-09-12.md 文末追加「2026-09-25 补记」；.env.example 三处；01 plan.md:139 标已结、:155 同次更正；docs/evals/README.md 建第一批文件（照 spec §提示层与评测）；ADR-003 随 spec 提交，owner 审过后「提议」改「采纳」；B7、B9、B10、B12 去 6b spec 的去向记进本文件实施记录。开放问题 1–11 的答复已记进 Revisions（2026-09-25），1、2 的接口形状已写进 §主进程与 kernel 的循环接口 与 01 修补 6；owner 把 spec 改为 `Status: ready` 后才开工。common.json 的两个键随第 19 步。
  - 验收：2（common.json 那半在第 19 步）、4。
  - 测试要点：
    - 旧 77：`git diff` 显示 00 spec 只多一行第二条 `Amended by`，01 spec 只多一行第一条，两份正文其余一字不变；01 plan.md 的 Open 里智谱 `usageNeedsOptIn` 那条标为已结（2026-09-25），neutral 那条提到 `standardwebhooks`。
    - 旧 78：ADR-003 与 02 spec 在同一个 PR 里落地，内容覆盖 M3 的落点以及 pendingImpact M3、M2。
    - 旧 79：第 0 步分支合并前，`git log` 在 master-reference.md、goose-mechanisms.md、AGENTS.md 上都只列出同一个提交（③ 砍法注记除外）；`| 序 | 层 | 来源 | 能做什么 |` 那张表已不存在，§4.11 换成指向 02 的带日期指针并按原行列出变化；「停止即杀」一行含 `ChildHandle.kill`、不含 `HostProcess`；`并行给意见` 在主参考和 goose-mechanisms.md 里都 grep 不到；§文档同步 主参考表的每一行都能在 master-reference.md 里找到一处 2026-09-25 的 02 链接；docs/ux、docs/reference 下没有写错的 `](02-agent-loop/spec.md` 相对路径。
    - 旧 80：AGENTS.md 不含 `model self-labels`、`precedence table in`，含 `the stricter one wins` 与 `docs/architecture/02-agent-loop/spec.md`。
    - 旧 81：components.md 逐行核对：`ApprovalCard` 拆成「最小态 · 阶段 2」「完整 · 阶段 3」两行；`ToolRow`、`ComposerSlots`、`ModeSwitch`、`AskWidget`、`AskSummaryCard`、`TurnSummaryLine`、`FailureCard`、`BlockedNotice` 阶段列为 2，`ApprovalModeMenu` 为 4；`FolderChip` 紧跟 `ModeSwitch`；`StopButton` 不含「沙箱进程」；`ModelMenu` 含「管理模型…」「去设置填 key」；`DetailTabs` 含三态菜单与 requiresUserInteraction 的限制。parity-audit 的 `git diff` 只有新增行。
    - 旧 82（.env.example 那半）：不含 `claude-opus-5`；含 flashx、Coding Plan、`ANTHROPIC_API_KEY` 计费三条注释；`TENON_PROVIDER` 的说明写明菜单或设置卡的选择优先。
    - 旧 83：每个 02 分支合并前，`git diff docs/spec-driven-dev.md` 为空。
    - 旧 75：开工前裁决表 82 个 id 在第一列各出现一次，另外只有「（B17）」一行；每行「落点」里的节名是真实节名，那一节有这条规则和它的（裁决 X）；表里写的「01 修补 9 (x)」在第 9 小节都存在、说的是同一件事；H8 的智谱默认档在 §开工前裁决、§搜索与抓取、§实测记录 三处都是 `search_pro_quark`。
    - 旧 76：被否决的方案每个 key 都有理由和改判；该节与 ADR-003 的「不用 AI SDK 的真实理由」「被否决的方案」两节都不拿 Cline 4.0.1 的回滚或 OpenCode 的 blockBinding 作论据（这两个词只出现在声明「不引用」的句子和验收 4 里）；凡提到 M5-B 都写作降级、不作默认。
  - 暂定与待定：开放问题 1–11 与 26 已于 2026-09-25 由 owner 全部定下，owner 已把 Status 改为 ready；owner 审稿时尽量一并答复开放问题 15、16（① 的「结果」依赖它们；没答复的按纪律排到 ① 最后，受影响的验收在实施记录里标「待开放问题 N」）。components.md 暂不为 PendingApprovalBanner、LeaveRunDialog、排队项、「继续」按钮、恢复前禁发补行（旧开放问题 145），提交前按 §界面范围 再看一次。
- [x] 2. **模型表数据与智谱补测**（裁决 A12、M8、A16、A14、A1、E2、H13、M4；owner 的智谱 key 经进程环境，只记变量名）
  - 读：§实测记录；§模型与密钥；§内置模型表的数据改动。
  - 交付物：`ModelInfo.pricing` 只增 `currency`、`cacheWritePerMTok`（01 修补 2）；zhipu.ts 加 glm-5.3-flash、glm-5.3-flashx 两行，glm-5.3、glm-4.6 改为 `reasoning-content` 并加 `tool_stream`，各行补 pricing（glm-4.6 不填）；anthropic.ts 加 `claude-opus-5-5`（思考字段在第 6 步补），Sonnet 5 仍排第一，改两处过时注释，Haiku 注释写暂定退役日；ollama.ts 改注释依据；探测结果写进本文件的 live 记录，账单结论写进 spec §实测记录（draft 期间记 Revisions）。
  - 验收：1。
  - 测试要点：
    - 旧 87：kernel 单测读 `zhipuDefinition.builtinModels`：四行都是 `supportsToolCalling: true`、`thinkingPreservationFormat: 'reasoning-content'`、`reasoningEchoField: 'reasoning_content'`、`requestParams.tool_stream: true`；拒收 `tool_stream` 的行为 `supportsStreamingToolCalls: false`；`provider.select` 接受 flash、flashx，不返回 `unknown-model`。
    - 旧 89：智谱带工具的请求里，第二轮 assistant 回传同一模型的 `reasoning_content`；同一段历史不带工具时一条都不回传（守卫规则 4）。
    - 旧 90：live 记录各有一条带日期的：glm-5.3、glm-4.6 上带 `tool_stream: true` 的流式工具请求；glm-4.6 上回传 `reasoning_content` 的工具往返；E2 的智谱缓存检查。每条写状态码和关键字段，只写变量名。
    - 旧 91：`BUILTIN_PROVIDERS` 仍只有 anthropic、zhipu、ollama；qwen3:8b 的 `supportsToolCalling` 仍为 true。
    - 内置表单测、locale 键存在性单测不回退；`pnpm test:live` 以 `TENON_LIVE_ZHIPU_MODEL=glm-5.3-flashx` 跑一次智谱冒烟。
    - 实测：glm-5.3、glm-4.6 各发一次 `tool_stream: true` 的流式工具请求，glm-4.6 再做一次回传 `reasoning_content` 的工具往返；拒收的行设 `supportsStreamingToolCalls: false` 并带日期记录。
    - 实测：给 glm-5.3-flash（或 flashx）发一次带图请求，定 `supportsVision`，结论写回 zhipu.ts 并记 Revisions（旧开放问题 34）。
    - 实测：E2 的智谱缓存，只改工具列表，看 `cached_tokens` 会不会归零；只记录，供阶段 3 在 E2-D 与 E2-F 之间选。
    - 实测：T6 扩充组，同一段多回合历史带、不带历史思考各发一次，比 `prompt_tokens` 与耗时，再核一次次日账单。
    - 实测：智谱插话，glm-5.3 工具循环中途在 tool 消息后插一条 user，`clear_thinking` 取 true、false 各一次，同时比 `prompt_tokens` 与 `cached_tokens`，成本差记进实测记录。
    - 实测：中途改 `reasoning_effort` 对智谱隐式缓存（`cached_tokens`）的影响（菜单的「会让缓存失效」提示据此措辞）。
    - 可选：智谱 `tool_calls[type=mcp]` 这类服务端调用块不回传会不会 400（会的话记下报错，按 A13 的编辑规则补处理）。
    - 实测（有条件）：T8，`/api/anthropic` 对服务端工具、`cache_control` 的反应，外加一次 tool_use 往返；评测专用 glm-5.3 行收不收 `thinking`、`display`、`output_config.effort` 同批测。
    - owner 核对 S1、T10 的次日账单：`search_pro_quark` 是否按每次 ¥0.05 扣，`/reader` 怎么计费；顺带记下一次 quark 结果进上下文的实际 token 数。
  - 暂定与待定：`supportsVision` 定之前两行为 false（01:706 保守合成）。T6：不计费维持 A；计费就在 C（只改数据：各行 `requestParams` 加 `clear_thinking:false`）与 D（新加一档加守卫规则，属 01 修补，最晚第 6 步前定）之间选；02 implemented 时还没结论就维持 A。插话推理明显断掉时二选一：插话推迟到本轮结束，或插话时带 `clear_thinking:false`（与 T6 一起定），最晚第 17 步前。T8 不跑时同模型列留在 `/paas/v4`，评测专用行不带 `thinkingSpec`、只开工具。开放问题 8、22。
- [x] 3. **SDK 升级**（裁决 A16、M3；按 ADR-003 当「SDK 现实」变更，不走 SDD）
  - 读：01 修补 4；ADR-003。
  - 交付物：`@anthropic-ai/sdk` 0.126→0.128，`openai` 7.17→7.23；五项全过才升，任一项不过就留在旧版、只加 Opus 5.5 一行，结论记进实施记录。发出两个以上 beta 值之前必须完成。
  - 验收：3。
  - 测试要点：
    - 旧 44：01 验收 8 的 browser 平台打包；全局 fetch 调用数为 0；packages/kernel/test/provider/wire/anthropic-stream.test.ts 的环境变量诱饵用例（`DECOY_ENV` 在 :66）。
    - 旧 232：记下五项检查的结果：上面三项；anthropic-messages.ts:87-92 注释里随 SDK 变化的那对保留键（`user_profile_id`、`workspace_id`）与 `RESERVED_KEYS`；新版 SDK 实际发出的协议必需头（含多个 `anthropic-beta` 值的拼接，供第 7 步的白名单用）；openai 7.23 的结论（不过就留在 7.17，packages/kernel/package.json:31）。
  - 暂定与待定：02 的 beta 名单为空，留在旧版不挡 02。
- [x] 4. **测试接缝与官方 key 准备**（裁决 B1、M4、M8、E2、A6）
  - 读：01 修补 4「测试接缝」；§模型与密钥；§验收标准 开头的「测试接缝」。
  - 交付物：`fakeNetwork` 只增 `FakeNetworkOptions`（`checkRequest`、`untrusted`）与 `checkFailures`、`untrustedRequests`，导出 `assertToolPairing`，后面各步的配对断言都用它；不变量测试的命名约定（「02 不变量 N」）与共享的请求体断言工具（每个 tool_use 紧跟结果、末轮是 user、头名在白名单内、图片只以 base64 或 `data:` 出现）。owner 开 Console 预付 key，key 不进 `.env.local`、不进 shell profile；官方 key 的 live 组强制发往 `api.anthropic.com`、不读 `ANTHROPIC_BASE_URL`，能和 glm-4.7-flash 组并存，为此改 `liveEnv()`（apps/desktop/e2e/live-provider.spec.ts:63-72，现在会一起转交三个变量）。判定为老账号时，在 desktop host 网络层加只在 `!app.isPackaged` 且设了专用变量时生效的补头接缝，不进 A6 白名单。
  - 验收：无（支撑验收 14 与 54）。
  - 测试要点：
    - 原有的 `fakeNetwork(script)` 调用与 `requests`、`callCount` 照旧成立；`checkRequest` 抛出的错误记进 `checkFailures`，回放照常进行。
    - 实测（key 到手就先跑，不必等 ③）：判账号类型（方法见第 33 步），结果记进实施记录；Anthropic 线同一 provider 换到不发工具的模型（历史有 tool_use / tool_result，请求不带 tools）会不会 400，最好赶在第 10 步开工前出结论；搜索子请求的三个参数（见第 28 步）。
  - 暂定与待定：开放问题 20。会 400 的话，在「照发冻结的 tools 并带 `tool_choice: {type: 'none'}`」与「把这些块降级成文本」之间选，结论写回 spec §不带 tools 的请求与冻结后的变化；第 10 步之后才出、又要补的按 (b)。开不出 key 就按 spec §Anthropic 保证档的退路 走 Revisions。

## ① 能读能批（不能砍；做完时任务形态能读、能批）

- [x] 5. **对 00 的修补落代码**（裁决 A4、D4、D5、D8、E1、E4、D12、F5、F1）
  - 读：§对 00-foundation 的修补。
  - 交付物：`HostAdapter.policy` 与 `packages/kernel/src/host/policy.ts`（`PolicyState`、`TenantPolicy`、`ToolPolicyRule`、`EMPTY_POLICY`）；desktop `host/policy.ts` 恒为空策略；内存 host 可注入 policy，只增 `setPolicy`、`symlink`；`HostFs.realpath`（desktop 用 `fs.promises.realpath` 加 lstat 回落，MemoryFs 跟随链接）；`ConfirmReason` 四个新值与 `CONFIRM_FACT_KEYS`、`FlaggedCategory` 检查（本步建 `permission/inspector.ts`，只放 `InspectorCategory`、`FlaggedCategory`，第 9 步的目录测试算上它）；`ConfirmRequest.reversibility` / `target` 与单向约束；contracts 的 `policyStateSchema` 与 confirm schema 同步；全部 host 与三处既有测试在同一改动里补齐；`adapter.ts` 文件头注释补一句。
  - 验收：5。
  - 测试要点：
    - 旧 92：缺 `policy` 成员的 host 对象 typecheck 失败（`@ts-expect-error`）；desktop 与内存 host 都通过 `pnpm typecheck`；desktop 的 `current()` 返回 `{ status: 'current', version: 'empty', snapshot: EMPTY_POLICY }` 并通过 `policyStateSchema`，该 schema 拒收未知 status；内存 host 默认同一个空策略。
    - 旧 94：`confirmReasonSchema` 的取值集合等于 `CONFIRM_FACT_KEYS` 的键集合（9 个）；四个新原因各缺一个必填键时 `confirmRequestSchema.safeParse` 失败，错误路径点出那个键；原有五个原因的 `requiredFactKeys` 结果与阶段 0 相同；`flagged` 的 `category` 为 `'exfil'` 时失败，`exfiltration`、`inspector-failed` 通过。
    - 旧 95：拒收缺 `reversibility` 或 `target` 的请求；拒收原因为 `irreversible` 而可逆性不是 `irreversible` 的；接受原因为 `command`、可逆性为 `irreversible` 的。
    - realpath 悬空链接回归，复现 2026-09-25 本机实测 `ws/evil → ../outside/new.txt`（realpath 报 ENOENT、lstat 成功、对它 writeFile 会在工作区外建文件）：desktop host 与内存 host 各断言 realpath 抛错而不是返回 null。
    - MemoryFs 跟随链接的行为与 node 一致：对悬空链接 writeFile 在目标处建文件，stat 返回 null，链接环时 realpath 抛错；链接逃逸用例在 kernel 里跑，不碰磁盘。
    - `MemoryHost.setPolicy` 替换 `policy.current()` 的返回值并同步通知全部订阅者；`subscribe` 返回的取消函数调用之后不再回调；desktop 的 `subscribe` 永不回调。
    - 三处既有测试（packages/contracts/test/confirm.test.ts、apps/desktop/test/host.test.ts:34-55、packages/kernel/test/host/memory.test.ts:89）的请求都补上 reversibility 和 target；`confirmRequestEventPayloadSchema` 带着两个新成员 parse 通过。
    - 旧 237（PolicyState 一组）：`policyStateSchema` 用 `satisfies z.ZodType<PolicyState>` 绑定，与 kernel 类型双向互赋（验收 13 整条在第 19 步勾）。
  - 暂定与待定：`unavailable` 读作拒绝一切工具（开放问题 11，已确认）；`ConfirmTarget` 五种一次加齐，第五种 `{ type: 'tool'; serverId; toolName }`（开放问题 15，owner 2026-09-26）；测试要点加一条：kind 'tool' 带这一形态能 parse 通过，任一字段为空串时失败。
- [x] 6. **Provider 思考与保真**（裁决 A1、A2、A11、A16、M3、A3、M5、B1、H10）
  - 读：01 修补 2、3、7；§组装清单与内容寄存；§工具调用的收口「崩溃、服务端调用块与兜底」；§思考的默认与显示。
  - 交付物：`ThinkingSpec`、`ProviderRequest.effort` / `display` / `dropThinkingBefore`、快照新键、三个保留键、`thinkingEffortSupport()` 与注释改写、Anthropic 线思考四分支与本地拒绝、OpenAI 兼容线的 effort-only 规则、`encode()` 末轮须为 user（01 修补 9 (k)）、`ModelInfo.purposeKey`；Opus 5.5 等行的 `thinkingSpec`，三行 5.3 系声明 low / high / max；厂商原样块与 `vendor-block` / `vendor-fields` / `response-model` 事件，守卫的 `server-executed` / `compacted`，`replay: 'never'` 在判空前丢弃；解码器存档服务端调用块（01 修补 9 (t)）；attempt 的 `assemblyRef` / `encoder` / `modelWireHash`（`WIRE_MODEL_FIELDS`）/ `responseModelId`，`model_selected` 的 `capabilitySource` / `endpointOrigin`；快照与 attempt 的 `compaction` 键先声明（③ 不能再给 ① 的契约加成员）。
  - 验收：6（首行调序在第 33 步）、7；不变量 1、2、33。
  - 测试要点：
    - 旧 98：没有 `thinkingSpec`、`supportsCacheControl` 为 false 的行（合成行；同一 ModelInfo 下的智谱、Ollama 行），对 01 能编码、以 user 结尾的任何输入，body 和 promptHash 与 01 逐字节相同；01 里断言编码成功、以 assistant 轮结尾的约 25 处（encode.test.ts:404、:423、:523、:537，另有 anthropic-messages.test.ts、openai-chat.test.ts）各补一条尾部 user 轮后通过，守卫结论与签名断言不变；断言拒绝的用例不改，仍抛原来的错误。
    - 旧 45、旧 99：Opus 5.5 行 `thinking.enabled=false`、不在 `effortLevels` 里的 effort、`temperature: 0.5`、adaptive 带 `budgetTokens`，都在本地抛 `ProviderInvalidArgumentError`，fakeNetwork 0 次。Opus 5 行不传 effort（默认档 high 等于 `disableMaxEffort`）时 `enabled=false` 写成 `{type:'disabled'}`，effort 为 max 时拒绝。思考关着时 body 与快照里都没有 display；Haiku 4.5 只在开了预算式思考时带 display；没声明 `displays` 的行收到 display 就拒绝。
    - 旧 100：OpenAI 兼容线 `thinking: { enabled: false }`、带 `budgetTokens` 的 thinking、display 都在本地拒绝；effort 为未声明的 `'none'` 时拒绝；`requestParams` 写 `reasoning_effort`（OpenAI 线）或 `output_config`、`cache_control`（Anthropic 线）时抛 `ProviderInvalidArgumentError`。
    - 旧 46（编码那半）：`effort` 由编码器写成 `reasoning_effort`，不传就不写；flash 传 `medium` 本地抛错、不触网；模型行 `requestParams` 带 `reasoning_effort` 时按 `mergeRequestParams`（wire/shared.ts:264）抛错。
    - 旧 88：三行 5.3 系恰好声明 low / high / max，不声明默认档；glm-4.6 不声明档位；anthropic 表有 `claude-opus-5-5`，`thinkingSpec` 为 always-on、`defaultEffort: 'medium'`、`forcedToolChoice: false`、`samplingDefaultsOnly: true`；第一行在前缀验收通过前是 `claude-sonnet-5`。
    - 旧 43：夹具放一个未知块类型、一个带未知字段的 thinking 块，存进 Tape 后同模型回放两块逐字节相同；换模型回放被守卫丢弃，记进 `thinkingDecisions`。
    - 旧 101：`caller` 非 direct 的 `tool_use` 与 `server_tool_use` 存成 `replay: 'never'`，不派发，下一次请求里没有，`thinkingDecisions` 记 `drop / server-executed`；含原样块的会话，`session.latest`、`session.messages` 仍通过 contracts 的响应校验，渲染端不显示原样块。
    - 旧 112：attempt 带 `encoder{wire, version, sdk}`、`modelWireHash`、`responseModelId`；只改 `pricing` 时 `modelWireHash` 不变；用 Proxy 记下 encode() 读过的 ModelInfo 键，断言都在 `WIRE_MODEL_FIELDS` 里；`canonicalHash(model)` 等于 `view/assembled.modelInfoHash`，`canonicalHash(pick(model, WIRE_MODEL_FIELDS))` 等于 `attempt.modelWireHash`。
    - 旧 42：改一行模型表后复核一条旧记录：`modelWireHash` 与按新表算的不同，报「模型表已变」而不是「被篡改」；用组装清单里的 ModelInfo 原文仍能复算原来的 `promptHash`（组装清单在第 10 步写）。
    - openai-chat 线 `tool_calls[type=mcp]` 在 :790 读不到名字、在 :831 被静默丢掉只是读代码推断：先用夹具证实这条丢弃路径，再改成在 :742 与 `custom` 并列识别。
  - 暂定与待定：T6 若计费并选 D，最晚本步前定（第 2 步）。原样块取乙（投影出主进程前剥掉 `vendor` 块，contracts 不变；以后改甲是只增）。5.3 系不声明 `medium`（按底表应当报错；实测可选，第 21 步）。
- [x] 7. **出网与错误**（裁决 A4、A5、A6、A12、H8、H10、H12）
  - 读：01 修补 2（clock）、4、5、6「chat.event」；§结束原因词表。
  - 交付物：`create()` 的 clock 加 `setTimeout`（desktop provider.ts:197、provider-routes.ts:276 与测试替身同改，两处「只给读数」的注释改写，01 修补 9 (h)）；首字节超时；字节级空闲看门狗（`fetchThroughHost` 第四个参数、transport.ts 导出 `StreamIdleTimeoutError`）；导出的请求头白名单函数，协议必需头按第 3 步列出的清单，环境变量改写协议头的值也要拦住（第 3 步记录的第 3、5 项）；`ProviderErrorCode` 只增 `quota-exhausted`、`account-config` 与各厂商分类表；`error.timeout` / `resetAt`；`ProviderDefinition.finishReasons` 与智谱两个映射；Anthropic 顶层 `cache_control`；`chat.event` 的 `thinking-delta`、`tool-call`（按 `callKey`）、`attempt-discarded` 三个变体（`done.endReason` 与 17 个结束码键在第 13 步，`tool-outcome` 在第 14 步，它们要的类型那时才有）；chat.ts 的 ERROR_CODE 补 `quota-exhausted`、`account-config` 两行，都为 `unknown`（01 修补 5；`satisfies Record<ProviderErrorCode, …>` 要求同步改）。
  - 验收：8、9（结束码与 `tool-outcome` 那部分在第 13、14 步）；不变量 3。
  - 测试要点：
    - 旧 48：假时钟下空闲阈值对 `api.anthropic.com` 为 180 000 毫秒、其他端点 300 000；一直有字节到达（只有 ping 也算）就复位不触发；空闲超过阈值，流以 `error{ code: 'network', timeout: 'idle' }` 结束，而不是 `stop{ aborted }`。首字节：只对 `api.anthropic.com` 给 SDK 传 180 000 + ceil(bodyBytes / 32 768) × 1000 毫秒，其他端点不传；首字节超时后紧接着的那次重发带 `firstByteTimeout: false`，也不传。
    - 旧 103：首字节超时的流以 `error{ code: 'network', retryable: true, timeout: 'first-byte' }` 结束，没有 `stop{ aborted }`；空闲超时时调用方的 signal 从没被 abort，响应体读完或取消时 `setTimeout` 返回的取消函数已被调用；desktop 两处 `create()` 漏传 `setTimeout` 时 typecheck 失败。
    - 旧 102：`supportsCacheControl` 为 true 的 Anthropic 行，body 顶层有 `cache_control: { type: 'ephemeral' }`、不带 ttl；合成行与智谱行没有这个键。
    - 旧 104：设了 `ANTHROPIC_CUSTOM_HEADERS` / `OPENAI_CUSTOM_HEADERS`（含 `anthropic-beta` 与 `x-foo`）时，fakeNetwork 记到的头里两者都没有；两个变量里写 `anthropic-version: 1999-01-01`、`user-agent: evil`、`accept: text/html`（openai 线用后两行）时，fakeNetwork 记到的这几个头的值与不设变量时相同；凭据头的值恰好等于传入的值；`x-stainless-*` 仍在（搜索后端过同一函数在第 28 步验）。
    - 旧 47：三个 finish_reason 夹具：`sensitive` 读成 `content-filter`；`model_context_window_exceeded` 读成 `context-overflow`；`network_error` 读成 `unknown`，`providerReason` 保留原值（循环按瞬时错误重发在第 13 步验）。
    - 旧 105：Anthropic 429 且 `enforced_spend_limit_reached`、400 且消息以 `You have reached your specified` 开头，都归 `quota-exhausted`、不可重试，chat.event 上为 `unknown`，前者的 `resetAt` 为下月 1 日 00:00 UTC；智谱 1113、1308、1310、1316 归 `quota-exhausted`，1302、1305 仍可重试。
    - 旧 106（本步部分）：阶段 1 的 `stopReason` 映射不变（`tool-use` 仍归 `end-turn`）；`thinking-delta`、`tool-call`、`attempt-discarded` 都通过 `chatEventSchema`；ERROR_CODE 对两个新码给出 `unknown`。
    - 旧 231、实测 A5：用智谱 key 在 `/api/anthropic` 与 OpenAI 线各跑一次长思考、长输出（max 档，调大 max_tokens），记首字节时间和块间最长间隔；在 OpenAI 线调一个参数约 2 万 token 的工具，`tool_stream` 关、开各一次。间隔接近 300 秒就放宽该线阈值或关掉看门狗，写进 spec §实测记录。
  - 暂定与待定：非官方端点 300 秒是 Tenon 自取的值（按 A5 实测校准）；官方端点的 ping 间隔在第 33 步；智谱 1308、1310 的 `resetAt` 在报文格式核实前留 null（Open）；Fable 5.1 没开保留时的 400 原文拿到前仍归 `invalid-request`（第 33 步）；`x-stainless-*` 整组放行（阶段 6）。
- [x] 8. **Tape 修补与新名字**（裁决 B1、B2、B4、B5、B6、B8、F3、H1、D11、A2、H10）
  - 读：01 修补 7；§02 的 Tape 事实。
  - 交付物：先只声明、按 spec 原文（各放进 spec 写的文件，后面的步骤实现、不改形状）§载荷 引用的类型：`RunEndReason`（loop/terminal）、`ExecutionState` / `ClosureSource` / `BlockReason`（loop/closure）、`DecisionSource` / `DecisionStep` / `DecisionRecord` / `Decision` / `DecisionSummary` 与摘要码（permission/decide、record）、`InspectorFinding`（permission/inspector；`InspectorCategory`、`FlaggedCategory` 第 5 步已声明）、`SubagentHandoff` / `HandoffCall`（loop/subagent）、`SpillRecord`（loop/spill）；`TapeSlice` 只增 `tool`、`view`、`compaction`，02 的全部名字按总表登记（含 ③ 才写的）；载荷类型（含 `ToolOutcomePayload`、`ToolResultPayload.searchHitUrls`）与 `TapePayloadByName`；names.test.ts:269 的标签改为「已声明的保留名」并补一个未声明的兄弟名；`REPLAY_KINDS` 只增两个，重放读工具事实与 `message/continuation`、从最近 anchor 往后读；撤回即终局与 `TapeMessageRetractedError`；`TapeClosedError`；`readBySource` 的 `fromEntryId`；`resetSession` 的 `carry`；`hash_ver` 规则（只写文档）；待批投影表（含 `wait_kind`）、两个 store、`listPendingApprovals`、`PROJECTION_VERSION` 为 2、第 2 号迁移两个文件与 `MIGRATIONS`；check-tape-schema 按迁移号锚定。
  - 验收：11、12（挂靠、同批原子性、rejudge 在第 15 步补齐，选模型的 n 在第 19 步）；不变量 32。
  - 测试要点：
    - 旧 58：带 `fromEntryId` 分页读完一个超过 1000 条的 run，结果与全量快照相同；`EXPLAIN QUERY PLAN` 里有 `tape_entry_by_source`，没有 `TEMP B-TREE`。
    - 旧 59、旧 113：kernel 层撤回之后再给同一 messageId 写修订，抛 `TapeMessageRetractedError`，Tape 不变（store 层现有的撤回 conformance 用例保留）；两个 store 在 `close()` 之后任何方法都以 `TapeClosedError` reject，`close()` 本身仍幂等 resolve（两个 store 各加一个 conformance 用例；现状 memory-store.ts:662-666、sqlite-store.ts:1092-1098、:1122-1127；运行器会再调一次 close，tape-conformance.ts:651-657）。
    - 旧 60：同一个库文件里放两个 `tenant_id` 的待批行；以 A 绑定的 store 调 `listPendingApprovals`，带 B 的 `sessionId` 与不带各一次，结果都没有 B 的行；去掉租户谓词测试必须变红；写进 conformance 套，两个 store 各跑一遍。
    - 旧 61：把第 2 号迁移的 SQLite、Postgres 两份文件同时改掉同一列（两份仍一致）而不改 02 spec 的 sql 块：`pnpm lint` 失败，点出迁移文件与这一列；同一张表在 01、02 两块 DDL 里都出现：失败并点出这张表；只改一方方言：仍按 01 验收 17 报错。
    - 旧 110：`resetSession` 带 `carry`：新 incarnation 依次是 `session/start` 与各条 carry，`entryCount` 为 1 + carry 条数；某条 carry 投影失败时重置不生效，旧事实原样还在；对别的租户的 sessionId 抛 `TapeSessionNotFoundError`，改动 0 行。
    - 旧 111：`rebuildProjections` 之后的行与增量写出的逐行相同（含 `wait_kind`、`entry_id`）；`PROJECTION_VERSION` 为 2；第 1 号迁移文件逐字节不变。
    - 旧 114：每个 02 名字只能由总表里的 slice、以那里的 kind 与身份列写入，错一项抛 `TapeAppendAuthorizationError`；通用 append 拒绝全部 02 名字，以及 tool/、view/、compaction/ 下已声明和未声明的名字（01 验收 13 扩到三个新 slice）；别的 slice 的写入器写这些名字也被拒；`view/anything`、`compaction/anything` 作为未声明的兄弟名被拒；源码里没有写 `tool/result_marked` 的调用。
    - 旧 115：同一事实重写返回 `created: false`、不增行；结论、摘要或卡面变了的重新判定写 `…:rejudge:<r>`（每个调用从 1 计，读取取最大的 r），都没变就不写；同一调用的第二条 `approval_resolved` 不写入。
    - 旧 116：批准后在新 Run 里执行的调用，`readBySource({ sourceType: 'runtime_event', sourceId: 原 runId })` 取得到它的六条事实（调用、判决、答复、派发、收口、结果）；派发、收口、结果的 writer 是新 Run，答复的 writer 是 resolver。
    - 旧 117：故意让 `approval_resolved(allowed)` 那次 append 失败，答复、新 Run 的 `run_started` 与 `session/model_selected` 都不在 Tape 里，待批行还在；问人的判决与 `run_terminal(paused)` 同样一起写入或一起不在。
    - 旧 118：同一个 system 与同一组工具定义跨多次请求，`view/content` 里每份内容恰好一条。
    - 旧 123：主页上先选模型再建会话，第 0 条 `model_choice_set` 与 `session/start` 同批；两次很快的 `session.selectModel` 得到 n=0、n=1，没有 `TapeProvenanceConflictError`（本步只测写入器；建会话前暂存随第 18 步、选模型随第 19 步补跑）。
  - 暂定与待定：开放问题 6（`carry`）owner 2026-09-25 已确认按修补处理。开放问题 15、16 的第一轮（owner 2026-09-26）要进本步的声明：`ClosureSource` 带 `invalid-input`，名字总表与重放读取带 `message/environment`（`EnvironmentPayload`）；第二、三轮（owner 2026-09-26）同样要进本步：`ClosureSource` 带 `timed-out`，`RunEndReason` 带 `time-limit`（18 个结束码）；第四到六轮（owner 2026-09-26）要进本步的：`ToolResultPayload.question`（`AskAnswerRecord`）；第 9 步声明的 `ToolOutcomeView` 只增可选的 `question`、`handoff`（开工前先看 spec 顶部 Revisions）。
- [x] 9. **所有权骨架**（裁决 F1、F10、D4、A14、H15）
  - 读：§所有权与依赖方向（含 §主进程与 kernel 的循环接口）；01 修补 6「kernel 服务的构造参数」；01 修补 9 (v)；[models/README.md](models/README.md)（mailbox、租约、队列的并发测试照模型的场景与不变量写；实现中要改这些规则，先改模型、两个都跑到 0 违例）。
  - 交付物：`SessionServiceOptions.host` 改为完整 `HostAdapter`，只增 `inspectors`（desktop 先传 []）、`connector`、`protectedFiles`、`onUnansweredCall`、`log`，六处调用同改；删 `runRequest`、`RunRequestQuery`、`RunResult`（请求体挪进 `loop/` 内部），tape-conformance、service.test、definitions.test 改走 `send`，tape-conformance.ts:2157 改成两个会话（01 修补 9 (v)）。第 10、13、18 步之前，`send` 开的 Run 只发一次请求，不带 system 与 tools，写 `run_started`（`run_terminal` 自第 13 步起），回复里有 tool-use 照阶段 1 结束本轮；三组测试随之改：conformance 的重编码不带 `SCRIPT_SYSTEM`、`SCRIPT_TOOL`，`systemHash` 断言改为本 Run 实际发出的 system，definitions.test 的 `TURN_SHAPE` 加 `run_started`；kernel/src/index.ts:297-298 删两个导出；chat.ts 的 `chat.send` / `chat.stop` 改转 `send` / `stop`，emit、ERROR_CODE 与 STOP_REASON 映射挪进 run-events.ts；建 `tools/` 目录（`permission/`、`loop/` 第 5、8 步已建）；按 §主进程与 kernel 的循环接口「冻结」声明全部类型与命令方法（`bindLoop`、`LoopPorts`、`RunConnector`、`RunAssembly`、`SessionEvent`、各命令，③ 才实现的路径也在这里声明，M1），它们引用、第 8 步还没声明的类型（`ToolOutcomeView`、`AnswerCommand`、`SearchBackend` 连同 `SearchOutcome` / `SearchHit`、`McpToolSource`、`RunAbortCause`（loop/ports）、`SessionDraft` 占位），以及 `inspectors` 成员要的 `InspectorRegistration` 连同它引用的 `AskOpinion` / `DenyOpinion` / `BeforeCallInput` / `InspectedCall` / `AfterResultInput` / `ResultMarker`（permission/inspector）、`SessionView`（session-view）与 `ToolTableItem`（tools/registry），只声明、按 spec 原文，后面的步骤实现、不改形状；读写事实的方法随各自路由那一步加（第 15、16、18、19 步）；写 mailbox 与命令骨架；desktop 的 `run-assembly.ts`（由 `resolveChatProvider` 拆出）、`run-events.ts`、`queue.ts` 骨架；`RunRegistry` 取代 `inFlight`（chat.ts:132）并实现 `LoopPorts.leases`，`locale` 与 `localDate`（开放问题 16，owner 2026-09-26：desktop 按本机时区算 `YYYY-MM-DD`）两个端口与 `commandShell`（开放问题 17，owner 2026-09-26；desktop 先传 `{ path: '/bin/sh', env: async () => ({}) }` 占位，第 22 步换成 `shell-env.ts`）也在这一步，`createTestLoopPorts` 的日期与 shell 可设；index.ts 接 `connector`、`protectedFiles`（第 11 步之前传 `[]`）与 `bindLoop`；`queue.ts` 这一步就以内存实现 `LoopPorts.queue` 的四个方法（`enqueue` / `peek` / `take`（含按 `queuedId`）/ `restore`；自动发出、`sendNow`、`queue.act` 与 `chat.queue` 事件在第 17 步）；第 17 步之前 `chat.send` 在这个根会话有活租约（含已中止、还在收尾的）时仍回 `ALREADY_STREAMING`，kernel `send` 返回 `queued` 时 desktop 撤下这一项、同样回 `ALREADY_STREAMING`（`approval.resume` 之后紧跟的发送、可续跑的会话里发消息都会走到），免得消息进了还不会自动发出的队列；`@tenon-app/kernel/testing` 导出 `createTestLoopPorts`。
  - 验收：13。
  - 测试要点：
    - 旧 236：三个目录都在之后 `pnpm lint` 与 packages/kernel/test/host-independence.test.ts 仍通过；kernel 源码里没有对 `@tenon-app/contracts` 或 railguard 的 import，也不直接做 DNS 解析或开 socket；`loop/`、`tools/`、`permission/` 里搜不到 `'ollama'` 字面量。
    - 旧 237（本步部分）：`PolicyState` 那组已在第 5 步；判决摘要、待批行、会话选择在第 12、16、19 步照写（写法照 packages/contracts/test/session-types.test.ts:26-33，任一侧加字段就编译失败）。
    - 旧 238：调 `createSessionService` 不传 `inspectors`、`connector` 或 `protectedFiles` 编译失败（`@ts-expect-error`）；六处现有调用都显式传入，其中四处改为传完整的 HostAdapter。
    - 旧 225（前半）：`SessionService` 上没有 `runRequest`，kernel 不导出 `RunRequestQuery`、`RunResult`（`@ts-expect-error`）；给 `send` 传 `system` 或 `tools` 编译失败（`@ts-expect-error`）；apps/desktop 的 `pnpm typecheck` 通过；`bindLoop` 之前调 `send` 返回 `{ status: 'refused', code: 'not-bound' }`，`continueRun`、`answer`、`resume` 返回 `refused`，`stop` 返回 `{ stopped: false }`，都不写事实；再调一次 `bindLoop` 抛错。
    - 两个会话各跑一个 Run 的 conformance 用例在内存与 SQLite 两个 store 上都通过；同一根会话连发两次 `send`（第二条在第一条预建时到达、先进 mailbox），第二条入队、只有一个 `run_started`，记录型租约没有第二次 `begin`（有就抛错）。
  - 暂定与待定：开放问题 1、2 已定（2026-09-25）；开放问题 26 已定（2026-09-25 owner：全部按默认），要进本步类型的几条（端口只加可选成员、直接发送的 held、「继续」的 held）照 spec 现写法声明；`send` 不收 `create`（开放问题 16 已定：草稿放 kernel），会话不存在时第一次开 Run 的 `send` 按对话形态建会话，取代 chat.ts:288 的 `ensureSession`（草稿、形态事实在第 18 步）；`CommandShell` 在本步声明；desktop 的 run-events.ts 只转根会话的事件。
- [x] 10. **工具注册表与工具表冻结**（裁决 H4、E2、A3、A14、A15、D12、H7、H6）
  - 读：§内置工具与工具来源；§工具目录与冻结；§组装清单与内容寄存；§名字总表。
  - 交付物：`packages/kernel/src/prompts/` 的骨架（`fill()` 与按 spec 形状声明的 `MODEL_NOTES`，还没写的成员与 `closure` 的来源键先标可选、写齐后去掉；第 10–15 步各自加上本步写给模型的键与格，如被禁、inspector 超时与出错、截断与步数上限、续写提示；`closure` 余下的格在第 14 步随 `closure.test.ts` 一次写齐）；`BUILTIN_SERVER_ID`、`ToolTableItem`（第 9 步已声明）、按 §工具来源、命名与权限键「命名规则」映射名字的函数与开表断言；十个内置 inputSchema 与描述；参数校验（`@modelcontextprotocol/client` 的 `CfWorkerJsonSchemaValidator`，内置与 MCP 共用；来源码 `invalid-input`；三条附加检查；连接器 schema 用不了记 `tool-unavailable`，开放问题 16 已定）；按 `ProviderId` 查的每请求工具数常量；`@tenon-app/kernel/testing` 的 `createTestSessionService` 与 `TestToolRegistry`（十个内置名缺省配假执行器，可设 `'real'` 或 `null`，spec §主进程与 kernel 的循环接口「测试与 6b」；每个内置工具进产品工具表之前，kernel 测试经它执行调用）；「会话 × provider」冻结、排序、排除码；`view/content` / `view/tool_table` / `view/tools_withheld` / `view/assembled` 同批写入与从 Tape 重建；desktop `run-assembly.ts` 的 Ollama 范围规则与 `toolsWithheld`；同一 provider 换到不发工具的模型；注册 Everything 夹具、只读 `_meta` 那一个键；elicitation 一律拒绝（`Client` 不声明能力）。
  - 验收：25、26、27；不变量 6。
  - 测试要点：
    - 旧 139：用 `createTestSessionService` 的测试工具注册表（产品工具表这时为空，各内置工具在自己的执行器那一步才进：第 18、22、26、28、29、31 步）断言 `ProviderRequest.tools` 的名字集合：对话 = {AskUserQuestion, WebSearch, WebFetch, Read}，任务再加 {Write, Edit, Bash, Glob, Grep, Agent}；没有搜索后端时都不含 WebSearch，它以 `no-search-backend` 记在 `excluded`；按砍法砍掉的工具不在集合里；形态在发消息、重启、清空之后都不变，清空时形态与工作区事实随 `carry` 与新 `session/start` 同批写入，这次调用失败则三者都不在（形态部分随第 18 步）。
    - 旧 140：各工具 schema 的属性名等于参数表「收的参数」一列；任何 schema 里都没有 `run_in_background`、`dangerouslyDisableSandbox`、`mode`、`isolation` 或自标危险度的字段；WebFetch 没有 `prompt`；Bash 的 `timeout` 带 `maximum: 600000`。
    - 旧 141：参数校验在判权限之前：Bash `timeout: 600001`、Write 给相对路径、Edit 的 `old_string === new_string`、AskUserQuestion 给 5 道题或 1 个选项或 13 个码点的 header，都不出卡、不 spawn、不写判决和派发，结果 is_error，收口 effect=blocked、state=not-run、来源 `invalid-input`，content 第二块是出错原因；12 个 emoji 的 header 通过、13 个不过。
    - 参数校验覆盖连接器：Everything 夹具每个工具的 inputSchema 都能构造校验器；给 echo 缺 `message` 的调用记 `invalid-input`、不出卡；schema 里带坏 `pattern` 的假连接器工具，调用时记 `tool-unavailable`、第二块是 `MODEL_NOTES.schemaUnusable`，不抛出到循环外。
    - 旧 147：已派发的 Read、Glob、Grep 记 `read`，Write、Edit 记 `write`；其余按参数表的暂定值断言。
    - 旧 32：五步前缀夹具（同一张表内依次中途改界面语言、关掉一个工具、跨 Run 批准一次审批、插话一次、切到别的 provider 再切回）：同一 provider 的每个带 tools 的请求 system 和 tools 逐字节相同；同一模型、中间没有压缩的相邻两次请求，后一次的 messages 逐条以前一次为前缀，两条线各一组；让测试端口的 `localDate` 跨过零点、再在任务形态加一个文件夹，这些变化只以新追加的 `message/environment` 出现，第一条不变（这半在第 18 步补跑）；被关掉的工具在调用时被拦下，is_error、`effect: 'blocked'`、来源 `user-disabled`。
    - 旧 35：第一次切到厂商 B 写一条 B 的 `view/tool_table`；再切回 A 不写新的，A 的 tools 与第一次逐字节相同。
    - 旧 148：注册表乱序给出时，`view/tool_table` 与两条线请求体里的 tools 都按映射名码元升序；provider 第一次被用前注入用户禁用 X，X 不在 tools 里，`excluded` 记 `user-disabled`，没有拦截回执，X 没有任何 tool/ 事实；同时注入策略拒绝与用户禁用时只记一条 `policy`。
    - 旧 149：冻结后注入用户禁用 X、模型调用 X：之后请求的 tools 与冻结原文逐字相同；`tool/result` 的 `isError`、`kernelAuthored` 为真并带那句英文；收口 blocked / user-disabled；判决 deny、`decidedBy: user-disabled`；出拦截回执（界面在第 20 步）；没有新的 `view/tool_table`；改用 `setPolicy` 注入时为 `policy`。开表前禁用、开表后撤销：本会话后续请求仍不含 X，摘要压缩后的表和新会话的表都含 X（摘要压缩后的表在第 30 步补跑）。
    - 旧 150：同一 provider 换到手填模型时 `toolDefinitionsHash` 等于空数组的哈希，恰好一条 `view/tools_withheld`（`model-without-tools`），换回后等于冻结值；Ollama 的 `view/tool_table` 照常写，第一次请求写一条 `provider-text-only` 的 `view/tools_withheld`，之后不再写。
    - 旧 151：清空会话后，provider 下一次被用时写一条 `first-use` 的表，generation 为 0，incarnationId 为新值；删掉某个冻结工具的实现（测试工具注册表给 `null`）、恢复后调用它，按 `tool-unavailable` 收口（effect=blocked，不出回执，不计入机器拒绝），定义仍在 tools 里；中途改界面语言，本会话 `systemHash` 不变、新会话的 system 带新语言（语言部分随第 18 步）。
    - 不变量 6 的测法：遍历一个会话的全部 attempt 逐条断言 `toolDefinitionsHash`；用例必须含「A 切到 B 再切回 A」（回到 A 不写新事实，哈希回到 A 表的值），以及同一 provider 里带、不带 tools 来回切换。
    - 旧 55：名字超过 64 位并带非法字符的夹具工具，映射后匹配 `^[a-zA-Z0-9_-]{1,64}$`，映射写进 Tape，重启重放后不变；与内置工具同名的 MCP 工具，映射后不等于任何内置名；故意让两个映射撞名，开表断言失败；夹具 server 带 130 个工具时，智谱线的 tools 恰好 128 个，十个内置工具都在，其余以 `over-limit` 排除；Anthropic 线不裁；Everything 夹具的工具开表就进表，一次调用走完审批和 Tape。
    - 旧 144：超长名字带 8 位十六进制后缀；同一 server 的 `a.b` 与 `a_b` 映射成不同的名字；server `a` 的 `b__c` 与 server `a__b` 的 `c` 同时注册时开表断言失败；十个内置名原样不变；重启重放后映射名从 Tape 读出，逐字节相同。权限键：内置工具记 serverId `'builtin'` 与内置名，MCP 工具记配置里的 serverId 与 server 报的原名。
    - 旧 50：同一 MCP 夹具 server 放三个工具：标 `requiresUserInteraction: true`、不标、标成字符串 `"true"`；在手动档、会话授权、总是允许、按任务授权四种情况下判定，只有标 `true` 的每次都问，原因码 `interaction-required`，答复只管这一次；kernel 另在注入的自动档下判一次，结论不变（会话授权与按任务授权直接注入 `LayerInputs`：产品里推不出连接器的会话授权，这是纵深防御）。
    - 旧 145：值为字符串 `"true"` 的工具 `requiresUserInteraction` 为 false；重启后夹具改报 false，冻结表里那一项仍为 true（从 Tape 还原），调用仍按 `interaction-required` 出卡。
    - 旧 24（elicitation）、旧 146：用自写的原始 JSON-RPC 夹具（参照 packages/kernel/test/support/fixtures/wedged-server.mjs；Everything 只在客户端声明能力时才注册 elicitation 工具，server-everything/dist/tools/index.js:38-52）：旧修订版发来的 `elicitation/create` 收到 -32601，不出任何界面；2026-07-28 修订版的 `input_required` 让这次调用回 is_error、执行状态 completed，不出任何界面。
    - requiresUserInteraction 的 MCP 夹具要自写（Everything 基于 v1 SDK，不一定能设 `_meta` 键）。实现第 4 层 ② 之前，先用它端到端验证 connection.ts:76-77 返回的每个工具上 `_meta['anthropic/requiresUserInteraction']` 仍在。
    - 实测：智谱（owner 的 key）与本机 Ollama 在「历史里有工具调用、请求不带 tools」时会不会报错。
  - 暂定与待定：MCP 调用的 `ConfirmRequest.target` 按开放问题 15 的答复取 `{ type: 'tool', serverId, toolName }`，kernel 测试断言 `target.toolName` 与 `facts.toolName` 都是原名、不是映射名（如 `everything__echo`）；`_meta` 读不到就经 Revisions 把第 4 层 ② 推迟到 SDK 支持时；智谱或 Ollama 报错的话只能降级成文本（两线都没有可用的 `tool_choice:none`）；升级后「工具不可用」只看有没有同名实现（暂定，依据内置工具带不带版本号）；开表时断言没超工具数上限。
- [x] 11. **工作区判定与决策表**（裁决 D1、D2、D3、D5、D6、D7、D8、D9、D10、D12、E1、E2、E4、F9、H9）
  - 读：§权限决策顺序；§可逆性判定与阶段 2 的默认权限姿态；§工作区（只在任务形态）。
  - 交付物：`normalizePath`、`locatePath`（保护名单里的 shell 配置文件由 desktop 在用户目录下算出、解析后经 `SessionServiceOptions.protectedFiles` 交入，成员在第 9 步声明）；`reversibility.ts` 除命令模式表以外的部分；主原因的取法（D5 顺序与命令例外）与 H14 用的「能并行」判定；`decide.ts` 两步合并与 `decidedBy`，连同它要的 `record.ts` 的 `summarize` 与摘要码、`BLOCKED_FACT_KEYS`（`TenantPolicy` 与 contracts 的 policy schema 已在第 5 步，旧 156 在这里作回归）；`grants.ts`、`grantKey` 与答复作用域；会话授权从 Tape 现算（含移出工作区永久作废、cwd 规则）；第 2 层保护名单与本会话落盘目录的只读窄口；冻结后在调用时拦下；`policyVersion` 与 `unavailable` 的处理；kernel 实现并测试自动档（contracts 不暴露）。
  - 验收：28、29、30；不变量 20、21、22（命令部分在第 22 步）。
  - 测试要点：
    - 旧 5 与「测试写法」：对 `decide()` 逐行断言判决与 `decidedBy`（必要时加 `basis`），直接构造 `LayerInputs`、不经 Tape；每行至少一个测试：八层加旁注，第二步的五档；真值表 16 格，点名内置工具的格子用 `serverId: BUILTIN_SERVER_ID` 的规则；第一步三种放开（release-irreversible、总是允许、taskGrant）各自撤掉第 4 层 ①，都撤不掉 ②；例 1、例 2；F9：会话授权或总是允许在场时，假 inspector 说问就出卡、说拒就拒；策略 `disableAutoMode` 后回落手动档；`unavailable` 按拒处理并压过第 2 层窄口；答复作用域表的每一行；`grantKey` 的五种 GrantObject。`taskGrant` 只供第一步和 D12 的逐行测试使用。
    - 旧 93：内存 host 注入 version 为 `v7` 的策略，本会话的 `view/tool_table` 与每条 `tool/permission_decided` 都记 `policyVersion: 'v7'`；开表前注入 `unavailable`：冻结的表为空，每个工具以 `policy` 进 `excluded`，`policyVersion` 记 `'unavailable'`，没有拦截回执也没有判决事实；冻结后改为 `unavailable`：下一次调用在第 1 层被拦，拦截码 `policy`，判决记 `'unavailable'`。每次判决和每次开表都只调一次 `policy.current()`（计数断言）。
    - 旧 152：例 1：本会话批过一次的 `git push` 再来仍出卡，原因 `command`、可逆性 `irreversible`、作用域 `once`；注入一条匹配的会话授权，结果不变。例 2：注入 `reversibility: { value: 'irreversible', source: 'policy' }` 加 `userSetting: 'always-allow'`，放行，`decidedBy: user-grant`，`basis.grant` 与 `basis.releasedBy` 都是 `always-allow`；再加一条策略 ask 规则，改为出卡，原因 `policy`，`decidedBy: tenant-policy`。
    - 旧 153：答复作用域表逐行：必须问的卡、不可逆、工作区外、MCP 工具记 `once`；工作区内 Write / Edit、Bash、WebSearch、WebFetch 记 `session`，`grant.key` 等于 `grantKey` 对相应对象的输出；同一条命令换了 cwd 是不同的授权；同一文件 Write 的会话授权不让 Edit 免问（暂定读法）；内置工具的会话授权重启后从 `tool/approval_resolved` 重建；可逆性未知的连接器工具允许后 `grant.scope` 为 `once`，下一次仍出卡。
    - 旧 154：注入 `userSetting: 'never'` 或 `connectorOff` 时拒绝，`decidedBy: user-disabled`，拦截码 `user-disabled`；AskUserQuestion 与 Agent 的启动在手动档和注入的自动档下都放行（`decidedBy: approval-mode`），策略 ask 规则点名它们时改为出卡。
    - 旧 155：自动档（只由测试注入）：工作区内 Write 放行（`approval-mode`）；策略 `disableAutoMode` 时同一输入改为出卡；工作区外 Write 在自动档下仍出卡。
    - 旧 156：contracts 的 policy schema 含 `disableAutoMode`，与 kernel `TenantPolicy` 的类型级互赋无例外通过；`release-irreversible` 规则缺 `toolName` 时 parse 失败。
    - 旧 157、旧 53：工作区内 Read / Glob / Grep 放行，`decidedBy: user-grant`、`basis.grant: workspace-folder`，收口的可逆性为 `read-only`；工作区内 Write 出卡，`decidedBy: approval-mode`，原因 `default`、可逆性 `unknown`，允许后同一文件本会话不再问、别的文件照问；工作区外 Read 出卡，`decidedBy: default`，原因 `outside-workspace`（facts 为 path 与 workspace），target 为真实路径，允许只管这一次；工作区外的写每次都问，对工作区外操作的答复不生成会话授权；contracts 里没有切换审批档的路由。
    - 旧 158：读 `<profileDir>/config.json` 被拦（`protected`，不出卡），判决里的可逆性仍为 `read-only`，被拦的 Write 记 `unknown`；本会话 `tool-output/<sessionId>/` 的只读调用放行（`decidedBy: protected`），写它、读别的会话的落盘目录都被拦；所选文件夹包含 profile 目录时照样如此；策略拒 Read 或 `PolicyState` 为 `unavailable` 时窄口也被拒；工作区设为家目录时写 `~/.zshrc` 被拦，经工作区里指向它的链接写也被拦，都不生成会话授权。
    - 旧 159：工作区设为 profileDir 的上级时，对只在 config.json 里出现的串做 Grep，0 命中、不出卡、不报错；Glob 在 profileDir 下只列出本会话的落盘目录。
    - 旧 179：对话形态的 Read：本会话落盘目录里的直接读到，不出卡，可逆性 `read-only`；`tool-output/<sessionId>/../config.json` 与其余路径都在调用时拦下，HostConfirm 调用 0 次，回 is_error，有收口事实；对话形态从不产出 `outside-workspace`。
    - 旧 51、不变量 21：链接逃逸判为工作区外；在工作区内新建文件、新建多层目录判为工作区内；带 `..` 的路径按规范化后的结果判；工作区根在符号链接之下（macOS 的 /tmp）时存下真实路径，里面的读写不被判成工作区外；大小写不敏感卷与硬链接的结果记进验收记录。
    - 旧 160：悬空链接 `ws/dangling` 指向外面不存在的路径时，对它 Write 判为工作区外；内存 host 上溯到根仍为 null 的判为工作区外；`realpath` 抛错（如 EACCES）判为工作区外，`real` 取规范化后的路径；desktop host 对大小写写错的已存在路径返回磁盘上的写法；desktop 真实临时目录上 `realpath` 对不存在的路径、普通文件下的路径返回 null，对悬空链接、链接环抛错，内存 host 结果相同；指向保护名单的链接判 `protected`；硬链接写入只记回归基线、不断言拦下。内存宿主要能表示链接。
    - 主原因顺序逐例测：多条原因同时命中取最前一条；命令工具固定为 `command`（curl POST 得 `command` 加 `irreversible`）；WebFetch 三要素齐备时 `flagged` 排在 `network` 前；`policy` 与 `interaction-required` 同时成立取 `policy`。
    - 不变量 20 在 02 只断言前半句（内置工具只产生 `once` / `session`），阶段 3 持久存储那半句不测。
  - 暂定与待定：开放问题 11 的权限读法已确认；shell 配置清单为用户目录下 `.zshrc`、`.zshenv`、`.zprofile`、`.bashrc`、`.bash_profile`、`.profile`；还不存在的余下段保留模型给的写法、逐码元比较（暂定）；对话形态越界的拦截码 `protected`（开放问题 13 已定），回执键 `blocked.chatReadScope` 在第 20 步。
- [x] 12. **Inspector 与判决记录**（裁决 F1、F8、F9、F10）
  - 读：§权限引擎 · Inspector 与判决记录。
  - 交付物：`inspector.ts`、`session-view.ts`、第一段运行器（时限、超时与出错的折算、停止时不写判决事实）、contracts `ipc/approval.ts` 的 `DecisionSummary` schema、假 inspector（类型第 8、9 步已声明，`summarize` 在第 11 步）；注册时带 `afterResult` 就在构造服务时抛错；desktop 单测断言注册的 inspector 全是 `ceiling: 'ask'`。
  - 验收：31；不变量 15–19。
  - 测试要点：
    - 旧 162：给 `decide()` 的任意输入多加一条 inspector 结果，判决不会变宽（性质测试）；运行时返回越过声明的按出错处理；只会问人的 inspector 超时（假时钟推过 2 秒）：出卡、原因 `flagged`、`category: inspector-failed`，这一步 `status: 'timeout'` 并带 inspectorId；会拒绝的 inspector 抛错：拒绝、拦截码 `inspector`，回给模型「failed with an error」那一句，超时则是「timed out」那一句；同一 Run 连续 3 个这样的调用以 `blocked-repeatedly` 结束；一个超时、一个返回 `exfiltration` 时卡上 category 取 `exfiltration`，两个都超时取 `inspector-failed`；判定中点停止，inspector 收到中止，这个调用没有判决事实，收口 not-run / stopped；注册时带 `afterResult` 的，构造服务时抛错。
    - 旧 163：`summarize` 映射表的每一行恰好对应一个摘要码，任何可达组合（含 auto-range、task）都不抛错；contracts 的摘要 schema 与 kernel 类型互赋；摘要里没有 steps 与层号。
    - 旧 124：每个轮到判定的调用都有一条 `tool/permission_decided`，`record.steps` 覆盖第 1–8 层并逐个列出 inspector，另有 `decidedBy`；`summary` 在载荷里；`policyVersion` 只在载荷顶层；冻结后才被禁的调用 `decidedBy` 为 `user-disabled` 或 `tenant-policy`；开表时就被排除的工具没有判决事实。
    - 旧 125、不变量 19：contracts 的 `decisionSummarySchema` 是严格对象，与 kernel 的 `DecisionSummary` 有类型级断言；`toolOutcomeViewShape.permission` 为 `decisionSummarySchema.optional()`（`tool-outcome` 在第 14 步、`calls[i].outcome` 在第 20 步补跑）；断言 contracts 里 `DecisionSummary` schema 的键集合恰为 `verdict`、`code`、`facts`（不对整个 src 做 grep，contracts 里已有无关的 `orderSeq`）；遍历 contracts 全部路由 schema，没有 `steps`、`decidedBy`、`basis`。
    - F9：会话授权或总是允许在场时，假 inspector 说问就出卡、说拒就拒；unavailable 按拒处理。
  - 暂定与待定：`INSPECTOR_TIMEOUT_MS` 暂定 local-rule 2000、model 30000，待校准（第 34 步）；`recentUserTexts` 暂取 8 条；会话视图的读取范围按开放问题 11（已确认）。
- [ ] 13. **循环骨架与 Run 的结束**（裁决 H11、H12、A2、A5、F2、F3、M1、B1、M3）
  - 读：§主循环与 Run 的结束；01 修补 5；§工具调用的收口「崩溃、服务端调用块与兜底」。
  - 交付物：一个 Run 多次请求（`requestSeq` / `physicalAttempt`，取代 service.ts:84-85 钉成 1 的写法）；每轮 5 步；分流表（含三种作废，01 修补 9 (m)）；零可执行调用与只有服务端块的回复；18 个结束码与 `runEndReasonSchema`（开放问题 18 加了 `time-limit`），`chat.event` 的 `done.endReason` 与 `error` 变体只增的可选 `endReason`（开放问题 16 已定，run-events 映射与 parse 测试同步；凡不写 assistant 的 attempt 都发一次 `attempt-discarded`）、两份 locale 的 18 个结束码键（从第 7 步移来）；kernel 从 `signal.reason` 读 `RunAbortCause`，定 `user-stopped` 与 `shutdown-aborted`；按请求计的重试与退避；步数上限、原地打转、连续被拦截（计数从 Tape 推出）；token 上限；截断收口与「继续」（`chat.continue` 路由与 `message/continuation`）；三种作废与每次整轮重发前发 `attempt-discarded`，`tool-outcome` 在 `tool/result` 与 `tool_outcome` 提交之后才发；`loop/limits.ts` 的常量（STOP 三个先声明，校准在第 23 步）。
  - 验收：15、16、17（「继续」按钮在第 20 步）。
  - 测试要点：
    - 旧 12：夹具分别回放 Anthropic 的 `server_tool_use` 与智谱的 `tool_calls[type=mcp]`：不派发、不补结果，注入的 `log` 被调一次；原样块存进 Tape，下一轮请求体里没有它；与一个客户端调用同在时，客户端调用照常执行并通过配对断言；回复里只有服务端块时，Run 以 `{ code: 'provider-error', errorCode: null }` 结束，不停在「有调用、没结果」上。
    - 旧 30：`stop{ refusal }` 在流中途到达：这次 attempt 只有 `provider/attempt_completed`，没有 `message/assistant` 与 `tool/call`，Run 以 `refusal` 结束，请求数为 1；第二个 tool_use 流到一半给出 `max_tokens`：第一个完整调用记 not-run / output-truncated，半截的不写，Run 以 `output-truncated` 结束，点「继续」后下一次请求通过配对断言；智谱 `sensitive`：已记下的调用记 not-run / content-filter，Run 以 `content-filter` 结束。
    - 旧 128：被截断的回复带两个完整 tool_use 和一个半截时，两个完整的各得一条 is_error（not-run / output-truncated），半截的没有 `tool/call`；不点「继续」直接发新消息，请求也通过配对断言。
    - 旧 129：refusal、context-overflow、network_error 三种 attempt 都不写 assistant 与 tool/call，下一次请求的末轮是 user；拒答以 `refusal{providerId, modelId}` 结束，不向第二个模型发请求；溢出在压缩后以新的 requestSeq 重发（第 30 步）；以完整 tool_use 加 `content-filter`（或 `pause-turn`）结束的回复照 01 落盘，完整调用各记 not-run（来源 `content-filter` 或 `provider-error`），终态为 `content-filter` 或 `provider-error{errorCode: null, providerReason: 'pause_turn'}`。
    - 旧 29：瞬时错误的重发次数不超过 min(`retryAdvice().maxAttempts` − 1, `RETRY_CAP`)，A5 的超时与智谱 `network_error` 计入同一个计数，用尽后以 `provider-error` 结束；401 夹具请求数为 1，以 `{ code: 'provider-error', errorCode: 'auth', attempts: 1 }` 结束；智谱 1113 不重发，以 `quota-exhausted` 结束。
    - 旧 130：流中途断开或空闲超时后，以同一 requestSeq、`physicalAttempt + 1` 重发，失败的那次只有带 error 的 attempt 事实；首字节超时后的重发带 `firstByteTimeout: false`；同一 Run 里请求 1、请求 2 各失败两次再成功，Run 不结束；同一 requestSeq 先网络失败、再 auth，以 `provider-error{errorCode: 'auth', attempts: 2}` 结束。
    - 旧 3：夹具连续返回同一批调用（工具名相同，经 `canonicalJson` 后参数逐项相等，顺序相同）：前 3 批照常执行，第 4 批不执行，记 not-run / no-progress，Run 以 `{ code: 'no-progress', repeats: 4 }` 结束；对照组参数差一个字节就不触发。
    - 不变量 14 的推论：每批都被机器拒绝的重复批次，在第 3 次拒绝时就以 `blocked-repeatedly` 结束，走不到 no-progress 的第 4 批。
    - 旧 27、旧 127：每轮返回不同的免批调用：第 101 次回复里的调用没有 `dispatch_committed`，记 not-run / step-limit，Run 以 `{ code: 'step-limit', limit: 100 }` 结束；点「继续」开新 Run，以一条只给模型看、不渲染的续写提示事实结尾，没有新的 `message/user`，计数从 0 重来；`done.stopReason` 的三个值与阶段 1 映射不变，细分原因在 `done.endReason`；步数跨重启延续：第 60 批时暂停、重启、批准后，新 Run 最多再跑 40 批就以 step-limit 结束（子 agent 的更小上限在第 31 步）。
    - 旧 28：给 Run 设 token 上限，某次 attempt 的用量越限：这次回复里的调用全部记 not-run / usage-limit，不再发请求，以 `{ code: 'usage-limit', tokenLimit }` 结束。
    - 事件（`createTestLoopPorts` 的记录器）：每次作废或整轮重发恰好一个 `attempt-discarded`，排在下一次 attempt 的第一个 delta 之前；让 `tool/result` 那次 append 失败时没有 `tool-outcome`，成功时它排在两条事实提交之后。
    - 旧 106（结束码部分）：`done.endReason` 可选；18 个结束码在两份 locale 里都有非空文案、槽位齐全；`run_terminal` 没有单独的 slots 字段。
    - 旧 131：每个 Run 恰好一条 `execution/run_terminal`，崩溃恢复写的是 `recovered`（在第 16 步补跑）；`run_terminal.usage` 等于本 Run 全部 attempt（含重发与摘要请求）的最终 usage，加上本 Run 写下交接的子会话用量（子会话部分在第 31 步）；token 上限默认关。
  - 暂定与待定：没有 `retryAfterMs` 时从 `baseDelayMs` 起步、每次翻倍（旧开放问题 94，开工前复核）；`RETRY_CAP` 暂取 2（第 34 步校准）；中途插进来的 `message/user` 不清零三种计数（旧开放问题 48）；零可执行调用的 tool-use 回合归 `provider-error`（旧开放问题 124）；token 上限暂按未命中缓存的输入加输出、含子 agent 计（旧开放问题 95，第 34 步前复核）；「继续」重新解析模型、算压缩边界（开放问题 11）。
- [ ] 14. **收口与重放**（裁决 B1、B2、E2、M3、H8、A2）
  - 读：§工具调用的收口；§执行日志与恢复表；§折叠与读法。
  - 交付物：（`ExecutionState` / `ClosureSource` / `BlockReason` 与 `ToolOutcomePayload` 第 8 步已声明，`BLOCKED_FACT_KEYS` 在第 11 步）`chat.event` 的 `tool-outcome`（按 `callKey`）与 `executionStateSchema` / `closureSourceSchema`（从第 7 步移来）；按会话串行的写入队列（先写者算数）；重放排列（结果紧跟 assistant）；`encode()` 前的配对检查与 `onUnansweredCall`（desktop 只在 `app.isPackaged` 时传 `'repair'`，`log` 传 `console.error`）；撤回折叠；执行日志的 T1。
  - 验收：14（等审批那一种状态在第 15 步补跑）；不变量 23、31。
  - 测试要点：
    - 旧 1：kernel 测试用 `fakeNetwork(script, { checkRequest: assertToolPairing })` 分别驱动 anthropic-messages 与 openai-chat 两条线：停止、崩溃各取 200 个随机时点，覆盖流式中、工具执行中、等审批三种状态，做法照 01 验收 7，崩溃的模拟方法是丢掉内存里的循环、在同一个 store 上跑启动恢复；拒绝按批内位置穷举：一批 n 个要批的调用，拒绝第 k 个，k 取遍 1..n；之后发下一轮请求，`checkFailures` 必须为空。兜底两例：默认 `'throw'` 时人为删掉一条结果，发送前就抛错，fakeNetwork 不多调一次；`'repair'` 时补写一条来源为 `repair` 的收口，注入的 `log` 被调一次，请求照常发出并通过配对断言。
    - 旧 106（`tool-outcome` 部分）：`tool-outcome` 通过 `chatEventSchema`，两个 schema 以 `satisfies z.ZodType<…>` 绑定 kernel 类型。
    - 旧 122：撤回一条带工具调用的 assistant 之后，下一次请求里既没有那些 tool_use，也没有对应的结果，界面不再显示那些工具行（界面在第 20 步）。
    - 旧 178：让补写的结果在 Tape 里排到后来的 `message/user` 之后，下一次请求里它仍紧跟所在的 assistant 轮，排在那条用户文字之前。
    - `closure.test.ts`（从第 18 步移来）：本步把 `MODEL_NOTES.closure` 整张表写齐（含第 15、16、23、26 步才写到的 `user-rejected`、`superseded`、`crashed`、`app-exit`、`unanswered`），去掉可选；逐格检查收口表要填的格都有非空英文、槽位不超出该格可用的槽位。
    - 不变量 31 的测法：不断言 `tool/permission_decided`、`execution/dispatch_committed` 与结果之间怎么交错；并行与全串行实现写出的事实按 `<i>` 的子序列比较。
- [ ] 15. **等待与答复**（裁决 F3、F6、F7、F11、F2、H6、M5、B1、A11）
  - 读：§等待模型：审批、提问与拒绝；§执行日志与恢复表「同批规则」；§续跑。
  - 交付物：`tool/permission_decided`（`awaits`、rejudge 键）与 `tool/approval_resolved` 的写入、同批规则；按根会话串行的答复队列；`approval.respond` / `approval.current` 路由、`canonicalSessionIdSchema` 导出、registry.ts 登记；答复前重新判定与 `stale`；续跑 Run（冻结原文、沿用 batch 的模型与档位；同批 append 用 `connector.endpointOrigin` 写 `model_selected`，append 之后在 mailbox 外调 `assemble`，第一次发请求时才调 `provider()`，构造失败不丢已执行调用的结果）；mailbox 的时序规则（一个根会话一个活租约、租约不转手、握租约还没开 Run 时 mailbox 只跑它、轮到时判定、预建结果只在判为新一轮或取代时用、Run 的写入任务先查 signal、`paused` 提交途中被停止照暂停中停止收口、登记之后 append 之前被中止及其返回值）与子会话 → 根会话的内存映射；主会话拒绝路径；新消息取代；`chat.stop` 对暂停会话（01 修补 9 (s)）。
  - 验收：19、20、21（e2e 部分在第 20 步）；不变量 25–28。
  - 测试要点：
    - 旧 4（kernel 三例）：重启前让测试宿主撤掉这个工具，重启后不弹卡、直接记 `tool-unavailable`；答复前用 `setPolicy` 把策略改为拒绝这个工具，点允许后重新判定收紧，记 `denied-on-rejudge`，工具不执行；同一张卡的「停止」与「允许」同时到达，只有一方生效，另一方得到 `already-resolved`，这个调用恰好一条结果。
    - 旧 169：暂停之后、答复之前假 inspector 改了问人的原因：用旧 requestId 调 `approval.respond` 返回 `stale`，不写 `approval_resolved`，有一条 `…:rejudge:1`，`approval.current` 返回新的 requestId，在新卡上允许返回 `applied`；窗口就绪前发出的 `confirm.request` 丢了时（e2e，第 20 步），打开会话仍经 `approval.current` 显示卡片。
    - 旧 170：先 `approval.respond(allow)` 后 `chat.stop`：前者 `applied`，后者 `stopped: false`，没有 `cancelled-by-stop`；先 stop：`stopped: true`，之后 respond 得 `already-resolved`；两种顺序都不抛 `TapeProvenanceConflictError`；对暂停的会话 `chat.stop`：写 `approval_resolved(cancelled-by-stop)`，这个调用和同批其余记 not-run / stopped，不写新的 `run_started`。
    - 旧 10：等审批时点停止：卡片消失，重启后也不再弹出；下一轮请求里这个调用和同批后面的调用各带一条 is_error、not-run、来源 `stopped`；不开新 Run。
    - 旧 173：主会话里拒绝：同一次 append 里有 is_error 结果（存着那句英文）、同批其余的 not-run、新 Run 的 `run_started` 与 `run_terminal(user-rejected)`；下一条用户消息之前不发请求。
    - 旧 174：一次回复里「写 a、写 b」：待批表只有一行；允许 a，a 执行、b 成为可答的卡；拒绝 a，b 记 not-run；在 `SessionService` 与 `approval.list` 上断言一个根会话连同子会话任何时刻最多一行。
    - 旧 21（kernel 部分）：有待批时发新消息：下一次请求里这些调用和同批后面的调用各带一条 not-run / superseded 结果，排在新消息之前；生成中已排队的消息按先后排在新消息前面一起发出。
    - 旧 15、旧 16：改某个内置工具的描述或系统提示后重启、续跑旧会话：tools 与冻结时逐字节相同，`toolDefinitionsHash` 与 `request.systemHash`（tape/entry.ts:207）不变，system 原文逐字节取自组装清单；模拟升级（换一份工具实现代码）后结果相同。
    - 旧 34：生成中或有待批时改选模型：当前 Run 与审批后的续跑仍发往原模型，`model_selected` 照写原来那一对值；下一条用户消息起才用新模型。
    - 续跑取冻结的 ModelInfo：暂停之后改模型表里这一行，续跑请求仍按 `view/content(model_info)` 的原文编码，`modelWireHash` 与暂停前相同。
    - 旧 172：续跑时 key 被删：已批准的调用照常执行、写结果，Run 以 `provider-error{errorCode: 'auth'}` 结束，fakeNetwork 0 次；模型已下线：发一次请求，以 `provider-error` 结束，不换别的模型。
    - mailbox 时序（`createTestLoopPorts`）：`approval.respond(allow)` 已登记、还没 append 时以 `user-stop` 中止，写的是 `cancelled-by-stop` 与收口、不开 Run；以 `quit` 中止，Tape 逐字节不变、重启后卡还在；答复在途时来的 `send`，答复返回 `stale` 时它走取代、不留在队列里；`leases.begin` 返回 `refused` 时任何命令都不写事实；等审批时发新消息而 `RunAssembly.provider()` 抛 `ProviderConfigMissingError`，没有 `superseded`、没有新消息，卡还在；等审批时发新消息、在预建期间以 `user-stop` 中止，写 `cancelled-by-stop` 与收口，没有 `superseded`、没有新消息，`send` 返回 `not-sent`（`stopped`），发 `run-ended{ recorded: false, reason: user-stopped }`；等审批时先发消息（还在预建）再点允许：允许等消息判定完，消息取代待批，允许返回 `already-resolved`，记录型租约只 begin 一次；先点允许（答复握着租约）再发消息：消息等答复开出续跑后入队；Run 已决定暂停、提交之前以 `user-stop` 中止：不写问人的判决和 `paused`，Run 以 `user-stopped` 结束；问人的判决与 `run_terminal(paused)` 那次 append 挂起时 `chat.stop`：返回 `stopped: true`，同一任务里写 `cancelled-by-stop` 与收口（提问时写 `unanswered`）、不开 Run，卡片消失，`run-ended.reason` 为 `paused`；同一时点以 `quit` 中止：Tape 只多 `paused`，重启后卡还在；答复已登记、还没 append 时先以 `close-window` 中止、再 `chat.stop`（上一条两个时点同样再各跑一次）：返回 `stopped: true`，写 `cancelled-by-stop` 与收口，卡片消失，答复返回 `already-resolved`；先点停止（排进 mailbox）再发消息：卡作废，这条按停止之后的空闲开新一轮，不被停止中止；预建的 `assemble` 一直不 resolve 时点停止：`send` 不等它、返回 `not-sent`（`stopped`），之后的 `send` 照空闲开新一轮；子会话不在映射表里时答复返回 `not-found`。
  - 暂定与待定：开放问题 14（B1 补录 #2）最晚本步前回来，默认作废待批；开放问题 26 的其余读法已定（2026-09-25，按 spec 现写法）。
- [ ] 16. **启动恢复**（裁决 B1、B3、B5、F3、B15、A13）
  - 读：§desktop 接线「启动恢复与发送防护」「e2e 接缝」；§执行日志与恢复表；01 修补 6「启动恢复」。
  - 交付物：`startup-recovery.ts` 的闸（这时已有的 `chat.send`、`chat.stop`、「继续」、`approval.*`、`session.latest` 都先 await；`chat.sendNow`、`chat.queue.act`、`workspace.*` 写路由、`session.selectModel` 在第 17、18、19 步建路由时接上）；`approval.list` 路由（含 `waitKind: 'resume'` 的可续跑行）与子会话到根会话的映射，contracts 为待批行写双向互赋断言（验收 13）；按恢复表补写（a、b 两类，子先父后）；只收紧的重新判定（只对 `approval` 行）；重新投递；可续跑项：第 1 步扫描时按 Tape 判据找出，启动时只列出、不开 Run、不调 `assemble`，kernel 的可续跑集合，`approval.resume` 路由与 `resume({ rootSessionId })`，打开会话时续跑，在可续跑的会话里先发消息时先续跑、这条入队，`chat.stop` 按 spec §每种答复同批写什么「可续跑的会话里停止」一行写；`session.latest` 映射回根会话（`readBySource` 取前 8 条读 `subagentOf`）；延迟恢复 e2e 接缝的环境变量（名字这一步定，只在 `!app.isPackaged` 下生效）。
  - 验收：18、24（主进程一半；渲染端在第 20 步）。
  - 测试要点：
    - 旧 119：记录调用顺序的 host 替身显示 `dispatch_committed` 在每次写文件、起进程、出网之前提交；预置同内容的 dispatch：不派发，按 uncertain / repair 收口；预置同键、writer 不同的 dispatch：不派发，记错误，按损坏收口；测试与开发构建里两种都直接抛出。
    - 旧 120：批准后、派发前崩溃，该调用记 not-run / crashed，新 Run 写 `recovered`；派发后、结果前崩溃，记 uncertain / crashed，不重跑；两种情况下一次请求都通过配对断言。预置「有 dispatch、有结果、没收口」：正式构建补写 uncertain / repair 并记错误，测试构建抛出；预置被拦的调用（结果加 effect=blocked 的收口，没有 dispatch）：判为已完成，不动。
    - 旧 121：在 `permission_decided(ask)` 之后、终态之前崩溃，恢复后这个调用没有收口，Run 终态为 `paused`，卡片可答；子会话在待批表里有行时，父会话的 Agent 调用也不补写（子会话那句在第 31 步补跑）；一个 Run 超过 1000 条事实时崩溃，恢复用带起点的 `readBySource` 读完并完整补写。
    - 旧 168：单调用批的启动重判：重启前把工具设为策略拒绝、撤掉它，或让假 inspector 改判拒绝，重启后不出卡，Tape 里有 `approval_resolved`（`denied-on-rejudge` 或 `tool-unavailable`，`via: 'rejudge'`，writer 为 recovery）与这个调用的 is_error 结果，待批表为空；`resumable` 列出这个根会话，`approval.list` 有它的 `resume` 行；`approval.resume` 之后恰好一次请求，带着这条 is_error 结果。
    - 多调用批的启动重判（「写 a、读 b」，a 被收紧）：`recover()` 之后没有新的 `run_started`，connector 与 fakeNetwork 都 0 次调用，`resumable` 列出这个根会话；`approval.resume` 之后开 `run_started{ resume }`，b 照常判定执行（用测试工具注册表的假执行器）；不调 `resume` 再重启一次，仍列出、没有 `recovered` 终态，b 没有补写；不 resume、直接在该会话 `send`，先开续跑 Run，这条消息入队，续跑处理完同批后在下一次请求前插入（插入在第 17 步补跑）；脚本化 connector 设成会返回 `needsConfirm` 或缺 key 抛错时，`send` 返回时 `resolveChoice` 与 `provider()` 都调了 0 次，续跑照开、这条照样入队；之后续跑 Run 第一次发请求时调一次 `provider()`，缺 key 的那例它以 `provider-error{ errorCode: 'auth' }` 结束，这条仍在队列；这样 `send` 之后 `approval.list` 没有它的 `resume` 行，`approval.resume` 返回 `none`、不开第二个指向同一暂停 Run 的 Run。
    - 可续跑的会话里 `send` 已在入口 begin、还没轮到时点停止：记录型租约只 begin 一次，这条命令用它写那个不发请求的 Run，只发这个 Run 的 `run-ended`，`send` 返回 `not-sent`（`stopped`）。
    - 可续跑的会话点停止（单调用批与多调用批各一例）：`chat.stop` 返回 `stopped: true`；一次 append 里有新 Run 的 `run_started{ resume }`、同批其余的 not-run / `stopped`（单调用批没有）与 `run_terminal{ user-stopped }`，fakeNetwork 0 次；下一次 `recover()` 不再列出它。
    - 旧 171：在 `approval_resolved(allowed)` 的 append 之后、派发之前杀进程：重启后被批准的调用与同批其余记 not-run / crashed（经 `run_started.cause.batch` 读到），Run 写 `recovered`，下一条用户消息在测试构建里通过 B1 的请求前检查。
    - 旧 135（`approval.list` 部分）：子会话的待批经 `approval.list` 返回父会话 id；横幅用的 `limit` 与启动恢复经 `SessionService` 读的 1000 分开。
  - 暂定与待定：找没有终态的 Run 按会话 `readBySource` 分页扫描配对，不加索引；启动时窗口自动恢复的会话不算打开，不调 `approval.resume`，末尾给一行「继续」（开放问题 2，owner 2026-09-25：启动时 0 次模型请求、不弹钥匙串；「继续」一行按开放问题 26（已定））。
- [ ] 17. **插话与自动发出**（裁决 H13、F11、B18、B4）
  - 读：§插话与输入框状态表；01 修补 6「排队、立即发送与继续」；§进行中、暂停与 RunRegistry。
  - 交付物：`chat.send` 由拒收改为入队（01 修补 9 (a)）、`chat.queue` 事件、`chat.queue.act`、`chat.sendNow`；排队消息在批边界插入并新分配 messageId（01 修补 9 (q)(r)）；`chat.sendNow`、`chat.queue.act` 接启动恢复的闸（`LoopPorts.queue` 第 9 步已实现）；kernel 按 §主进程与 kernel 的循环接口 在 mailbox 里判定、自动发出（先 `take` 再 `finish`，预建失败 `restore`）、按 `upToSeq` 与 urgent 取；`chat.sendNow` 与 send-now 带 `runId`（本步只加契约字段与 kernel 行为，渲染端带哪个 runId 随开放问题 16）；kernel 的 held 状态与 `queue-held`（run-events.ts 交给 queue.ts 设或清 `chat.queue` 的 `held`）；`SessionEvent` 的 `user-message` 按开放问题 16 的暂定映射成 `chat.event` 的同名变体（按 spec 01 修补 6 末尾那句，01 修补 6、9 (o)、01 spec 的 Amended by 与验收 9 的「四个新变体」同改为五个）；撤掉第 9 步留下的 `ALREADY_STREAMING` 判断，连同 `queued` 时撤下这一项的做法。
  - 验收：22（e2e 在第 20 步，「立即发送」打断 Bash 在第 23 步）。
  - 测试要点：
    - 旧 22：消息显示为「排队中」，`chat.send` 不再返回 `ALREADY_STREAMING`；这一批工具跑完后，下一次请求把它排在工具结果之后，属于同一轮；Run 停在审批上时排队消息不会自动发出；按 Cmd/Ctrl+Enter 立即发送，当前 Run 以 `user-stopped` 结束，这条作为下一条发出。
    - 立即发送与自动发出（kernel，`createTestLoopPorts`）：按下时的 runId 已结束、这条已被自动发出带走，send-now 返回 `not-found`，新 Run 不被中止；`chat.sendNow` 的 runId 已结束，这条按普通发送处理；`completed` 之后自动发出时 `RunAssembly.provider()` 抛 `ProviderConfigMissingError`（`assemble` 正常 resolve）：Tape 不变、排队项按原顺序还在、`run-ended{ recorded: false }`；自动发出预建期间对被取走的项按「立即发送」，返回 `not-found`、新 Run 不被中止；自动发出的 `resolveChoice` 返回 `needsConfirm`：fakeNetwork 0 次、排队项还在、发 `queue-held`（放出在第 19 步验）；记录型租约上 `run-ended` 之前 `finish` 已调，`finish` 与自动发出的 `begin` 之间没有空档；自动发出预建期间来的 `send` 入队、排在取走的项之后，取走的项先发出，只有一次 `begin`；子会话的 Run 在父 Run 租约下结束时没有 `finish`（第 31 步补跑）；队列项的立即发送：Run 已结束时按原 seq 带上前面的项发出，缺 key 时这一项留在原位；新一轮的直接发送只带走它到达之前入队的项；直接发送碰上间接切公网：`send` 返回 `held`，这条留在队列，发 `queue-held{ host }`；有排队项时直接发送碰上缺 key：返回 `not-sent`，Tape 不变，排队项还在；`chat.stop` 之后、被中止的 Run 写终态之前 `chat.send`，这条在 `user-stopped` 之后开新 Run；Run 已决定 `completed`、提交之前 `chat.stop`：终态为 `user-stopped`，不自动发出非 urgent 项；预建中的 `send` 被 `chat.stop` 中止后到的 `send` 照空闲开新一轮；两次 `send` 按到达先后写进 Tape（前一条在预建、后一条先进 mailbox 也一样）；直接发送碰上间接切公网之后，另一次没有 `needsConfirm` 的新一轮开出：发 `queue-held{ host: null }`，之后的 `selectModel` 不取任何项（第 19 步补跑）；held 那条被撤回后 `selectModel` 只清 held、不发出别的项（第 19 步补跑）。
    - `user-message`：新变体通过 `chatEventSchema`；run-events.ts 只转根会话的，子会话的不转。
    - 旧 132：插入之前排队消息不写 `message/user`；两条同文本的排队消息成为两条 messageId 不同的 `message/user`；Run 正常结束时排队消息自动开新 Run，暂停时保持排队；带插话的续发不触发摘要压缩；「立即发送」时正在跑的 Bash 在 1 秒内进程树清空，Run 以 `user-stopped` 结束，没执行的调用按收口表收口，再发出这条消息。
  - 暂定与待定：开放问题 1 已定（2026-09-25）；排队项由主进程内存持有、退出即丢弃，立即发送时其余排队项保持排队，等审批或等提问时 Cmd/Ctrl+Enter 同按发送（旧开放问题 97）；以 completed、user-rejected、paused 以外的原因结束时保持排队、不自动发出（旧开放问题 49，结合 owner 补录 H13 #1 复核）；智谱插话：第 2 步 INT 推理没有明显断掉，H13 照现写法；`user-message` 进 chat.event、只增同名变体（开放问题 16 已定）。
- [ ] 18. **会话形态、工作区、读工具与提示层**（裁决 H1、D11、D8、A13、H15、A11）
  - 读：§会话形态、工作区与模型选择「会话形态」「工作区」；§内置工具与参数；§提示层与评测「提示层」「思考的默认与显示」；§对 00-foundation 的修补「§国际化」。
  - 交付物：形态事实与建立前暂存；阶段 1 旧会话读作 `chat`；两套候选工具集；`workspace.ts` 与 `workspace.*` 路由（写路由接启动恢复的闸）；专用文件夹；工作区事实与中途增删；Read / Glob / Grep 执行器（Read、Glob、Grep 这时才进产品工具表）；`prompts/` 补上两份系统提示初版、`LOCALE_HINT`、`PROMPT_LAYER_VERSION` / `HASH` 与 version 测试（`fill()` 与 `MODEL_NOTES` 骨架在第 10 步，closure 测试在第 14 步）；思考默认（Anthropic 线 `display: 'summarized'`，默认不传 effort）。
  - 验收：32（选模型那半在第 19 步）、38（ThinkingBlock 在第 20 步）；不变量 7。
  - 测试要点：
    - 旧 180：没选文件夹的任务会话，工作区事实只有 `<home>/Tenon/workspaces/<userId>/<tenantId>/<sessionId>/`，来源 `dedicated`；第一次 Write 或 Bash 之前这个目录不存在；Bash 的 cwd 等于它（Bash 在第 22 步补跑）；有多个文件夹时 cwd 取第一个，事实记变化后的整张有序列表。
    - 旧 181：对文件夹 X 下的 f 批过本会话写授权，移除 X 后再写 f 出卡（`outside-workspace`，没有「本会话」期限），把 X 加回来仍出卡，重启重建授权后结果相同；第一个文件夹被移除、cwd 变了之后，同一条已批准的 Bash 命令再出卡；工作区变化后下一次边界请求的 system 与 tools 逐字节不变，messages 多一条 `message/environment`（全量新列表）。
    - 草稿（开放问题 16）：发送后紧接着选模型，写成 n=1、不丢；会话建立后 `selectProfile` 返回 `established`；缺 key 时不建会话、草稿留着，补 key 再发仍同批带上；从任务切回对话丢掉草稿里的文件夹；`session.facts` 对草稿、已建会话、01 的旧会话各答一次。
    - Read 限长（开放问题 24）：Read 一个 10 万字符的文件，结果不超过阈值，末尾写明下一段的 offset，照着读下去能拼回全文；第一行有 5 万字符时，只给这一行的前一部分并标明截断，下一段的 offset 是 2；没到文件末尾就不加末尾说明的反例；对话形态 Read 被拦时回执取 `blocked.chatReadScope`（第 20 步验文案）。
    - 环境说明（开放问题 16）：工具结果续发、没插入排队消息的 `resume`、写摘要的请求之前都不写；插话之后的那次请求会写；压缩之后补写一条全量；对话形态只有日期一行；文件夹名带换行或 `</environment>` 时，写出的仍是一行一个 JSON 字符串；子会话读父会话的工作区。实测：智谱 `/paas/v4`（flashx）与 Ollama 能不能接受相邻的两条 user 消息，结论写回 spec §提示层「环境说明」。
    - 旧 182：`lastWorkspaceFolders` 有值、用户没点确认时，工作区仍是专用文件夹，读预填路径下的文件按工作区外处理；所选列表变化后 `lastWorkspaceFolders` 等于新列表，回落到专用文件夹时不变；`workspace.pick`、`workspace.usePrefill` 的请求体只有 sessionId，带别的字段解析失败；`remove` 一个不在列表里的路径返回 `not-in-list`，列表与事实都不变；对话形态（含暂存的形态）返回 `not-cowork`；目录对话框里取消，原样返回、不写事实。
    - 旧 183：发第一条消息前选任务形态、选一个文件夹、选 glm-5.3-flash 再发送：`session/start`、形态事实、工作区事实、`session/model_choice_set` 属同一批，第一个 Run 的 `session/model_selected` 是 glm-5.3-flash（选模型那半随第 19 步）。
    - 阶段 1 的旧会话没有形态事实时读作 `chat`；移除文件夹时挂着的待批卡由答复前的重新判定收紧。
    - 旧 224：改系统提示、`LOCALE_HINT`、`MODEL_NOTES` 的任一键、任一内置工具的任一 ToolSpec 变体（含 WebSearch 的两种 domainFilter）、结果模板或错误文本里的一个字符，而不同时更新 `PROMPT_LAYER_VERSION` 与 `PROMPT_LAYER_HASH`，`pnpm test` 失败；`fill()` 缺槽位时抛 TypeError（closure 测试在第 14 步）。
    - 旧 225（后半）：system 只由 kernel 按 `session/profile_set` 的形态与 `LoopPorts.locale({ sessionId })` 取的语言组装（这个端口只在组装 system 时读），写进 `view/content(system)`；`kernelAuthored` 为真的结果、`message/continuation` 的 content、anchor 的 `summary` 重放时都取存下的原文，升提示层版本之后旧事实复算的 promptHash 不变。
    - 旧 226（请求体）：默认不带 effort；Anthropic 线思考开着时带 `display: 'summarized'`，关着时不带；Haiku 4.5 只在预算式思考时带；智谱线默认不带 `reasoning_effort`，选了 high 的会话带 `'high'`（选档在第 19 步补跑）。
    - 语言提示取本 incarnation 第一次请求时的界面语言；会话中途改界面语言，system 逐字节不变；新会话才用新的语言。
  - 暂定与待定：开放问题 16 已定（owner 2026-09-26）：建会话前的草稿放 kernel（`session/draft.ts`，mailbox 读写，上限 16 份），本步做 `session.selectProfile`、`session.facts` 两条路由与草稿的生命周期，预填读 `config.get`；工作区变化与日期经 `message/environment` 告诉模型，本步写入与模板；开放问题 13 已定（`protected`，对话专用回执）；开放问题 24 已定（删会话不删专用文件夹；所有 Read 按整行限长、从不落盘，`SPILL_THRESHOLD_CHARS` 与计数函数提前到本步）；Glob 按路径码元升序、不跟随指向工作区外的链接（暂定，引擎与正则方言在第 22 步按评测定，两条底线不变）；开放问题 11（文件夹只经主进程、cwd 一变授权作废，已确认）。
- [ ] 19. **模型选择与手填模型 ID**（裁决 M5、M6、A11、A15、A16、B14、A9、A14，约 1.3–2 步）
  - 读：§模型选择；§思考档位；§表外模型与不发工具；01 修补 6；§模型菜单与输入框。
  - 交付物：`session.selectModel` / `session.modelChoice`、`session/model_choice_set`、`defaultModelByProfile` 与 `lastWorkspaceFolders`、五层读取顺序；「已配置」的算法；key 绑定主机（`provider.configure` 的拒绝、发送前核对）；`provider.list` 的 `mark` / `listing` / `purposeKey` / `effortLevels` / `defaultEffort` / `endpoint`；ModelMenu 与 EffortSubmenu、目标主机与本机切公网的确认；设置卡改名（common.json 两个键）与写键规则；三条跨厂商回放测试的前两条；`provider.select` 撤掉 `unknown-model` 拒收（01 修补 9 (c)）、`source: 'user'`、菜单「更多模型 ›」与设置卡的手填输入、手填模型不发工具；run-assembly.ts 的 `resolveChoice`（②–⑤ 与数据去向检查，间接切公网返回 `needsConfirm`）；`session.selectModel` 接启动恢复的闸，写下选择后放出 held 的排队项；contracts 为会话选择写双向互赋断言（验收 13）。一步内修不完跨厂商回放就按砍法退到 M5-B。
  - 验收：10、33、34、35（M5-B 降级时改验 35 末句）；并补齐 12 的选模型一半、验收 2 的 common.json 一半。
  - 测试要点：
    - 旧 49：只改地址的主机、不重填 key，`provider.configure` 返回 `key-host-binding`，什么都不写；Ollama 的 baseURL 指向 `ollama.com` 或它的子域同样被拒；手改 config.json 让钥匙串 key 绑定的主机与当前地址不符，或环境变量 key 遇到已存地址换了主机：发送前按配置错误拒绝，fakeNetwork 0 次；搜索后端主机与 key 绑定的主机不符时 WebSearch 以 `no-search-backend` 排除（第 28 步验）。
    - 旧 109：Anthropic 的 `apiKey`、`authToken` 都存了时只重填一个也被拒，给全部已存机密都带新值就成功；「已配置」：Anthropic 两个凭据都拿不到为 false；打包构建只有环境变量时为 false，开发构建同一环境为 true；绑定主机与当前 baseURL 不同的 key 为 false；`provider.list` 逐键的 `configured` 随之变化。
    - 旧 33：会话 A、B 各选不同的模型，交替发送，各自发往自己选的模型，`session/model_selected` 不串。
    - 旧 107：五层顺序各一例：会话选择 → `defaultModelByProfile[形态]` → `config.json` 的 `provider` → 开发构建的 `TENON_PROVIDER` / `TENON_MODEL` → 默认 provider 表的第一行；`session.modelChoice` 返回解析结果。
    - 旧 37：e2e：对话形态选 X、任务形态选 Y，两种形态各新建一个会话，分别预选 X 和 Y；清空会话后回到该形态的默认。
    - 旧 186：默认请求体里没有 `output_config.effort` 与 `reasoning_effort`；选 high 之后下一个 Run 的请求快照带 high；换模型之后 effort 回到空；手填模型、glm-4.6、qwen3:8b、Haiku 4.5 不显示子菜单；glm-5.3-flash 的子菜单只列 low、high、max（旧 46）；触发器在 effort 为 null 时显示 `defaultEffort` 的档名；生成中改档显示「下一条消息起生效」与「会让缓存失效」。
    - 旧 187：设置卡只改 key、不动模型下拉就保存，不调用任何写模型的路由；改下拉并保存后，新的对话会话与任务会话都用设置卡的模型（暂定同时覆盖 `defaultModelByProfile.chat`、`.cowork` 与 `provider`）。
    - 旧 38：e2e：菜单每行显示目标主机，回环地址显示「本机」；Ollama 会话有历史时切到智谱，菜单原地出现确认，文案里有 `open.bigmodel.cn`；选「用新模型开新会话」，旧会话的 Tape 里没有新的 `provider/attempt_completed`，假智谱服务器收到的请求里没有旧会话的内容；选「切换」，下一次请求带着历史发往智谱。
    - 旧 39：e2e：没填 key 的厂商只留一行置灰的组头，写「去设置填 key」，点击打开设置；它的模型都选不了。
    - 旧 184：有历史的 Ollama 会话 C 从没在菜单里选过模型；在会话 A 选了 Anthropic 之后，C 的下一条消息不经确认就不会发往 api.anthropic.com（假网络对该主机的请求数为 0），`chat.queue` 的 `held.host` 为 `api.anthropic.com`；在 C 里 `selectModel` 之后 `held` 清掉，held 的那条带着前面的排队项发出，`resolveChoice` 不再返回 `needsConfirm`（kernel 测试，接第 17 步）。
    - 旧 185：全程没有系统原生对话框；取消之后会话选择不变；Ollama 的 baseURL 设为私网地址时，行上显示那个主机而不是「本机」；有进行中的 Run 时点「用新模型开新会话」，先走 `LeaveRunDialog`（第 20 步补跑），新会话不带旧内容。
    - 旧 123（从第 8 步补跑）：主页上先选模型再建会话，第 0 条 `model_choice_set` 与 `session/start` 同批；两次很快的 `session.selectModel` 得到 n=0、n=1。
    - 旧 36：① 历史里有 tool_use / tool_result 时，换到不发工具的模型（同 provider 的表外模型，或 Ollama）：请求里没有 `tools` 键，写一条 `view/tools_withheld`，仍通过配对断言；② 智谱产生的 tool call id 回放到 Anthropic 线、Anthropic 的 id 回放到智谱线，都通过配对断言（只比较相等，测不出字符集差异；③ 在第 30 步）。
    - 旧 40、旧 108：`provider.select` 与 `session.selectModel` 都接受表外 id，存 `source: 'user'`；得到的 ModelInfo 等于 01 spec.md:706 的保守合成；`session/model_selected` 记 `capabilitySource: 'user'`，以及只含协议、主机、端口的 `endpointOrigin`；请求里没有 tools；菜单行标「未验证 · 仅文字对话」，在任务形态置灰。
    - 旧 41：Ollama 会话在两种形态下，fakeNetwork 断言请求里都没有 `tools`。
    - 旧 82（common.json 那半）：两种语言的 `settings.providers.model` 为「新会话默认模型 / Default model for new chats」，`settings.providers.description` 前半句提到新会话；locale 键存在性测试仍通过。
    - 旧 235（只在触发 M5-B 降级时）：在已有历史的会话里点别家厂商的模型行，会话的模型选择不变，行上显示原因；点「用新模型开新会话」会新建一个用该模型的会话；同一厂商内换模型照常生效。
  - 暂定与待定：开放问题 3、4 已确认按修补；开放问题 16 已定（owner 2026-09-26）：key 绑定不另存（绑定主机 = 已存 baseURL 的主机，改主机那次保存先无条件删 key、再写配置、再写新 key，钥匙串出错就整次拒绝；每个 profile 一把主进程锁），`listing` 是 `ModelInfo` 的可选字段（本步给 Opus 5 行写 `listing: 'more'`，断言每个定义的第一行不是 `more`），`selectModel` 的草稿分支并返回它实际用的形态；开放问题 23 已定（zhipu、anthropic 内置行改 baseURL 仍标 `verified`）；测试要点补：改主机的保存在写新机密时失败，该定义没有已存机密、config.json 是新地址、发送按缺 key 拒绝、fakeNetwork 0 次；删完之后写 config.json 失败，没有 key、仍是旧主机；改主机时给一个超过 2560 字节的 key，没有 key、新主机、0 次请求；钥匙串锁着时改主机被拒；两次 configure 重叠时 key 与地址仍配对；私网算本机一侧（开放问题 11，已确认）；tool call id 不规整（官方 key 那次前缀测试再定，第 33 步）。
- [ ] 20. **界面最小正式版**（裁决 H3、F6、B18、B15、H12、D10、H13、H6、A11）
  - 读：§界面范围；§离开会话；§启动恢复与发送防护「恢复完成前不能发送」。
  - 交付物：先做 runtime 的 spike（继续用 `useLocalRuntime`，还是换成由 Tape 投影驱动的 external-store runtime；依据：「暂停 → 答复 → 续跑」「生成中入队」「重启后重画」三个 e2e 不绕过 runtime 就能通过，「重试」仍对应阶段 1 的 Reload）；contracts 的 `calls`（kernel 投影组装、desktop 只转交）、`approval.current` 的 `callKey` / `anchorCallKey` / `allowScope`；ToolRow、ThinkingBlock、TurnSummaryLine、FailureCard（「继续」「重试」规则）、BlockedNotice、最小审批卡（先做工作区外读；对象行转义、按 `requestId` 去重、点击保护）、排队中行、PendingApprovalBanner、LeaveRunDialog、渲染端按 id 切会话（切到后调 `approval.resume`）、`attempt-discarded` 撤回已流出的内容、`chat.queue` 事件带 `held` 时打开模型菜单的确认页、横幅的 `resume` 行与自动恢复会话末尾的「继续」行（可续跑状态都读 `approval.list` 里当前会话的 `resume` 行，停止钮这时也显示）、自绘停止钮与适配器 `onAbort` 只关本地通道、恢复完成前禁发、ModeSwitch 与 FolderChip、待批时的输入框提示、排队气泡；文案覆盖单测与双语回归；开放问题 16 的 `error.endReason` 定下后，写进 01 修补 6、9 (o) 与 01 spec 的 Amended by 行（或按定下的做法撤回第 13 步的改动）。
  - 验收：23、24、36（写入卡与不可逆卡在第 22 步）、37；补跑 19、20、22 的 e2e 部分。
  - 测试要点：
    - 旧 6 与文案覆盖单测：写法照 apps/desktop/test/provider-catalogue.test.ts，遍历 `ConfirmReason` 的 9 个值（`flagged` 按 `exfiltration`、`inspector-failed` 各算一条）、`RunEndReason` 的 18 个 code、4 个拦截码与 `ClosureSource` 全部值、3 种行标记、3 种期限、横幅的 3 种 `waitKind`、每个内置模型行的 `purposeKey`；断言 zh-CN 与 en 都非空，参数名恰好等于必填键（`ConfirmReason` 对每个 `kind` 各算一遍，取 `requiredFactKeys(reason, kind)`，confirm.ts:17；`irreversible` 在 `file`、`command` 下另要 `path`、`command`；拦截码按 `BLOCKED_FACT_KEYS`）。参数名用 `@formatjs/icu-messageformat-parser` 取（加为 desktop 的 devDependency），不用正则。
    - 旧 223：00 验收 12 的双语「不换行不截断」Playwright 回归，覆盖审批卡、模型菜单、失败卡、拦截回执、待批横幅；对象行里的路径、命令、URL 允许折行。
    - 旧 4（Playwright）：假 provider 让模型调 Write（任务形态工作区外读同理），卡片出现后退出再重启，同一个 `requestId` 只显示一张；点「允许」后写入，续跑请求仍发往原来的 provider 和模型，结果挂在原调用的 `(runId, requestSeq)` 下（Write 在第 22 步落地后补跑）。
    - 旧 97：同一个 `requestId` 投递两次，界面只有一张卡；答复之后再投递，卡不回来，塌成的那一行也不重新展开。
    - 旧 17：① 任务进行中点新建出确认，选「留在这里」任务照常跑完；② 停在审批上点新建不弹确认，新会话顶部出现横幅，点「回去」后卡片可答；③ macOS 上有待批时关窗，再从菜单点 New Chat，新窗口有横幅，回去后可答（只在本机 macOS 跑）；④ 有待批时重启：(a) 打开的不是那个会话时横幅列出它、回去可答，(b) 打开的就是那个会话时卡直接可答、横幅里没有它。
    - 旧 134：选「留在这里」时主进程收到 0 次 `chat.stop`，终态 `completed`；选「停止任务」恰好 1 次，终态 `user-stopped`；审批后开的续跑 Run 生成时点新建同样弹确认（判据取主进程状态，不取 assistant-ui 的 `running`）；暂停或空闲时切换、ChatProvider 卸载时 0 次；停在提问上时横幅用「在等你回答」的文案。
    - 旧 135：两个会话各有一个待答项时重启：打开的会话卡片可答，横幅列出另一个；再新建一个会话，横幅列出两个；横幅从不列当前会话。
    - 旧 18、旧 138：用启动恢复延迟接缝，`session.latest` 应答之前发送钮不可用，按回车后 Tape 里没有新的 `message/user`，应答之后可以发送；组件测试覆盖 `session.latest` 返回 `ok: false` 时同样放开。
    - 旧 20：一次回复里两个要批的写入：第二个以「排队中」行叠在第一张卡下、不能作答；允许第一张后它升为可答的卡，出现后 `APPROVAL_CLICK_GUARD_MS` 之内的点击无效；另一种情况拒绝第一张，叠着的行一起变「未执行」（写入在第 22 步落地后补跑）。
    - 旧 21（e2e）：有待批时输入框显示「发送会取消上面待批的操作」；发出后卡片消失（子 agent 那句在第 31 步）。
    - 旧 22（e2e）：生成中发送显示「排队中」气泡。
    - 打开时续跑（e2e）：预置一个可续跑的会话作为最近的会话，启动后主进程收到 0 次 `approval.resume`，假 provider 0 次请求；切走再切回，或点横幅 `resume` 行的「回去」，恰好一次 `approval.resume`，续跑请求发往原 provider 和模型；在自动恢复的会话里直接发送，先跑续跑，这条显示「排队中」。
    - `attempt-discarded`（组件测试）：已流出的文字与思考在收到它后消失，下一次 attempt 的内容从空开始。
    - 旧 214：任务形态工作区外的 Read：卡接在 `callKey === anchorCallKey` 的那一行 ToolRow 下面；对象行显示真实路径，工作区根位于链接之下时也是；原因句取自 `confirm.reason.outside-workspace`；「允许」旁写「只这一次 / Just this once」；允许之后塌成一行（结果、期限、路径），重启后从 `calls[i].outcome.approval` 重画出同一行。
    - 旧 217：kernel 单测对答复作用域表的每一行断言 `approval.current.allowScope` 等于同一条判决写进 `approval_resolved` 的 `grant.scope`；渲染端单测：(once，任意 target) 为「只这一次」，(session，url) 为「本会话里这个域名」，(session，其余) 为「本会话」。
    - 旧 218：目标文件名含 U+202E 时，卡上的对象行显示可见的 `\u{202E}`，显示的串与请求里的路径逐字符对应（Write 的卡在第 22 步补跑）。
    - 旧 219：模型菜单按厂商分组，当前项打勾，每行显示目标主机（回环为「本机」，内网 IP 显示 IP）；Ollama 行写「本机 · 仅文字对话」，手填 id 写「未验证 · 仅文字对话」，Fable 5.1 显示 30 天保留的要求；仅文字的行在任务形态置灰并写原因，在对话形态可选；未配置的厂商只剩一行置灰的组头，点击打开设置。
    - 旧 220：生成中停止钮与发送钮都在；有正文时按发送，消息流末尾出现「排队中」气泡（来自 `chat.queue`），撤回删除它，修改改变之后插入的文本，「立即发送」以 `user-stopped` 结束当前 Run 再发出；Cmd/Ctrl+Enter 经 `chat.sendNow` 做同样的事；有待批时停止钮可见。
    - 旧 221：`step-limit` 的第三行是「继续」（`chat.continue` 开新 Run），来了新的用户消息之后按钮消失；由用户消息触发、还没有任何 `dispatch_committed` 的 `provider-error` 给「重试」，这个 Run 里已执行过 Write 的给「复制诊断信息」，`errorCode` 为 `auth` 的给「去设置」；对 `RunEndReason.code` 的穷举 switch，只有每个码都有视觉类和动作时才编译得过。
    - 旧 222：任务形态里 Read Tenon profile 目录下的文件，那一行下面出现 BlockedNotice，原因取自 `blocked.protected` 并填好 target 槽位，没有放行入口；一轮里夹一次审批（写 → 允许 → 再读几次）只出一行 TurnSummaryLine，在最后一个 Run 结束后出现，计数覆盖两个 Run，暂停时不出（写入在第 22 步补跑）。
    - 旧 226（ThinkingBlock）：收起显示首句、展开显示摘要或 reasoning_content；流式时收起态显示用时，重启后重放的历史消息不显示用时；zh-CN、en 各一例。
    - 旧 27（界面）：`step-limit` 结束后界面出现「继续」。
  - 暂定与待定：开放问题 16 已定（owner 2026-09-26）：Run 状态用推送事件 `run.state`（contracts `ipc/run.ts` 与 registry 登记；RunRegistry 记 runId 并推送；每个窗口 `did-finish-load` 补推 `run.state` 与不为空的 `chat.queue`；渲染端状态表在 main.tsx 里作为静态 import 放在 `startRendererI18n` 之前），测试要点补：答复开的 Run、自动发出（预建期间 running 为真、runId 为 null）、子会话答复开的 Run 都推送；收交接时 runId 换成父会话的 Run；abort 后 running 为假、runId 仍在；finish 后 runId 为 null；同一同步段里的 finish 与 begin 只推一次；重载后新文档收到补推；`error.endReason` 已定（第 13 步做）；`user-message` 已定（第 17 步）；开放问题 26（「继续」行，已定）；多个文件夹时工作区外卡的 `facts.workspace` 填第一个（暂定）；新卡不抢焦点；`APPROVAL_CLICK_GUARD_MS` 按 Cowork 09-17 修过的叠卡行为自测取值，结果写进 components.md 的带日期补记；横幅 `approval.list` 的 `limit` 暂取 20（第 34 步校准）；开放问题 11 的界面读法；连接器卡参数默认展开（开放问题 15，已定），components.md 已有带日期补记。
- [ ] 21. **① 的 live**（〔智谱 live〕；裁决 M2、A12、A1、H4、F3、H10、A2）
  - 读：§验收标准 第 39 条；§实测记录。
  - 交付物：`pnpm test:live` 的智谱 agent 用例（flashx 与 flash 各一遍）；实测结果写进本文件的 live 记录。
  - 验收：39（WebSearch 往返在第 28 步）。
  - 测试要点：
    - 旧 62（除 WebSearch）：一次带工具的多轮对话，至少两次工具往返，其中一次经审批卡批准；在 `TENON_LIVE_ZHIPU_MODEL`（glm-5.3-flashx）与 glm-5.3-flash 上各跑一遍。
    - 旧 63：在 glm-5.3-flash 上分别发 `reasoning_effort` 为 `low`、`high`、`max`，三次都返回 200，请求体里的值与所选一致；`reasoning_tokens` 只记进验收记录，不作判据。
    - 旧 64：映射出的超长名字智谱线接受；在 glm-5.3-flash 上出一张待批，重启后批准，带着回传的思考内容续跑成功；01 验收 21 继续通过。
    - 旧 233：经 zhipu 定义（openai-chat 线）流式发一次超过 200K 的输入，记下返回的是 1261 还是 finish_reason `model_context_window_exceeded`，两者都映射为 `context-overflow`；另用非流式的直接请求记一次原始返回作对照（结果供第 30 步）。
    - 实测：A2 的截断续写，智谱 `finish_reason=length` 截在 tool_calls 中途，按「继续」的写法续写，确认不报错。
    - 实测：在 glm-5.3-flash 上实发一次以「-」开头的 JSON schema 属性名（Grep 的 `-i`、`-n` 等）。
    - 可选：5.3 系对 `reasoning_effort=medium` 的反应（不挡）。
  - 暂定与待定：截断续写会 400 的话，截断的一轮按失败处理、不进历史，「继续」改为加大 max_tokens 整轮重发，走 Revisions；「-」开头的属性名被拒，就作为与 H7 的冲突带回 owner；A5 的间隔实测没在第 7 步跑完的，在这里补。

## ② 能改能跑（不能砍；做完时任务形态完整可用，但还没验收）

- [ ] 22. **Write / Edit / Bash**（裁决 E1、E4、D10、D7、H7）
  - 读：§内置工具与参数「Bash」；§可逆性；§内置工具的默认档位；§权限决策顺序「合并：两步」。
  - 交付物：Write（父目录不存在先 `mkdirp`）、Edit 执行器（Write、Edit、Bash 在本步进产品工具表）；Bash 起进程（`HostSandbox.wrap` + `HostProcess.spawn` + `afterExit`，同 connection.ts:48-61 的路径）与 `SandboxRequest`；命令保守模式表（`reversibility.ts`）、`command` 原因码、撤不回每次问并接进第 4 层 ①、卡上改动可展开；effect 取值按参数表。
  - 验收：40；补齐 36 的写入卡与不可逆卡、19、20 与 37 里需要写入的部分；不变量 22（命令部分）。
  - 测试要点：
    - 旧 52、不变量 22：判 `irreversible`：rm 已有文件；curl 带 `-X POST`、`-d`、`-F` 或 `--upload-file`；git push；scp。判 `unknown`：curl GET、ls 与解析不了的命令；永远不判 `read-only`；原因码一律 `command`。
    - 旧 96：一条 `curl -X POST …` 的审批请求：原因 `command`，facts 有命令原文和 cwd，`target.type` 为 `command`，可逆性 `irreversible`；「允许」只管这一次，同一条命令再来仍出卡；可逆性为 `unknown` 的命令允许之后，本会话里一字不差的同一条免问，差一个字就出卡。
    - 旧 161：假 inspector 返回问人只改要不要问，ConfirmRequest、判决事实、收口里的可逆性都不变；MCP 夹具工具不论声明 `readOnlyHint: true` 还是 `destructiveHint: true` 都是 `unknown`（「评测里不出现 revertible、snapshotted」在第 34 步）。
    - 旧 215：工作区内的 Write：卡上显示路径，改动默认收起，展开为写入内容的纯文本，「允许」旁写「本会话」；同一文件本会话第二次写不出卡。
    - 旧 216：撤不回的卡（删除已有文件的 Bash）：单独一句「撤不回」；按钮为「拒绝 ⏎ Esc」「允许」（后者不带按键提示）；焦点进卡落在「拒绝」；在卡内按 ⏎，包括焦点在「允许」上时，都按拒绝收口，文件仍在；点「允许」，或焦点在「允许」上按 Space，才执行，期限写「只这一次」。Everything 夹具工具的卡仍是 ⏎ = 允许、期限「只这一次」，对象行是连接器 ID 加工具原名、分两段，参数默认展开（这一句是渲染端组件测试，desktop 不注册 MCP 来源）。
  - 暂定与待定：开放问题 17 已定（owner 2026-09-26，spec §内置工具与参数「Bash」）：`LoopPorts.commandShell`（第 9 步声明，desktop 先传占位，本步换成 `apps/desktop/src/main/host/shell-env.ts`）；argv 用 `exec 2>&1` 在 fd 层并 stderr；非零退出首行 `Exit code: N`、is_error；超时来源 `timed-out`（第 23 步验）。测试要点补：假 shell 脚本打印标记之间的 `env -0` 时取到它；超时或失败时退回启动环境、log 被调一次；`TENON_*`、`ELECTRON_*` 与开发构建的 key 名都不在结果里；`printf 'a\n'; printf 'b\n' >&2; printf 'c\n'` 得到 a、b、c 三行；`exit 3` 首行 `Exit code: 3`、is_error、completed / null；`true` 得到 `(no output)`；`sleep 30 &` 握着管道时，调用在退出后 `STOP_EXIT_CONFIRM_MS` 内返回；等 `env()` 时点停止记 not-run / `stopped`。命令模式表在 E1 / E4 用例之外收哪些（`rmdir`、`find -delete`、`git clean -f`、覆盖文件的 `mv`、`wget --post-data`、rsync 到远端等）按评测里的命令样本定，只许加往 `irreversible` 判的；Glob / Grep 的引擎与正则方言、要不要「先 Read 才能 Write / Edit」的守卫（定之前不做）、Read 的行号前缀会不会降低 Edit 命中率，都按评测题定；每次调用起新进程、`cd` 不跨调用保留（暂定）；Bash、WebSearch、WebFetch 的 effect 暂定 `external`（开放问题 11）。
- [ ] 23. **停止即杀与关窗退出**（裁决 B1、B4、B18、H7）
  - 读：§工具调用的收口「点停止时各状态怎么收」；§desktop 接线「停止与退出」「e2e 接缝」；§上限、守卫与用量 的常量。
  - 交付物：`STOP_TERM_GRACE_MS` / `STOP_EXIT_CONFIRM_MS` / `STOP_WRITE_WAIT_MS` 的校准；停止时六种状态的收口；无条件 SIGKILL 与确认窗口；进程内写操作等待；Bash 超时（`HostClock.setTimeout`，同一序列）；窗口 `close` 与 `before-quit` 的确认、六步关机顺序、`watchOwner` 新语义与 `RunAbortCause`、删掉 will-quit 里的 `void tape.close()`、迟到写入捕获 `TapeClosedError`、`dialog.showMessageBox` 的调用写法与 e2e 接缝。
  - 验收：41、42；补齐 22 的「立即发送」打断 Bash。
  - 测试要点：
    - 旧 7：夹具命令 fork 一个子进程，父子都忽略 SIGTERM；Bash 跑起它之后点停止：1 秒内这棵进程树里没有存活的进程；这次调用记 aborted、来源 `stopped`，附上停止前的输出；进程树清空之后界面才出现「后续写入未发生」。Linux CI 与本机 macOS 各跑一遍，口径同 01 验收 20（CI 现在只有 ubuntu-latest，.github/workflows/ci.yml:23）。
    - 旧 177：流里已收完一个 tool_use 时点停止，或假 inspector 一直挂着时点停止，这个调用都记 not-run / stopped、effect=blocked，inspector 被中止不算出错；直接子进程收到 SIGTERM 就退、孙进程忽略 SIGTERM 的夹具，点停止后 1 秒内整个进程组清空；`exited` 在确认窗口内到达才写 aborted（附停止前的输出）；假 ChildHandle 的 `exited` 永不 resolve 时记 uncertain，界面写「可能已执行」；进程内写操作超过 2 秒才返回：先写 uncertain，之后返回时 Tape 条数不变、不抛冲突，注入的 log 被调一次；停止与正常完成同时到达时只留下一条结果。
    - 旧 142：Bash 超时（夹具子进程忽略 SIGTERM，`timeout: 1000`）：先收 SIGTERM，约 0.5 秒后收 SIGKILL，`exited` 确认之后才写结果（is_error，记 aborted、来源 `timed-out`，带部分输出），1 秒内进程树清空，下一次请求照发；假 `ChildHandle` 的 `exited` 永不 resolve 时记 uncertain / `timed-out`；杀进程序列开始后再点停止，来源仍是 `timed-out`；不给 timeout 时假时钟上的时限是 120000 毫秒。内存 host 记下的 `SandboxRequest`：`commandId` 等于 providerToolCallId，`cwd` 等于 folders[0]，`workspace` 等于整张 folders，`profile` 为 `'workspace-write'`，退出后调了 `afterExit(commandId)`；kernel 源码里没有读 `process.env` 的地方。
    - 旧 143：Read 在两次 HostFs 调用之间看到中止信号，就不再发起下一次读，记 aborted；Write 的 `writeFile` 在途时，要等它完成才写收口。
    - 旧 230（STOP 部分）：`packages/kernel/src/loop/limits.ts` 导出三个 STOP 常量，都标「待校准」，前两者之和不超过 1000。
    - 旧 13：流式途中触发退出（e2e 用 `app.quit()`，Cmd+Q 到不了应用菜单）弹确认，确认后退出，重启后这个 Run 的终态为 `shutdown-aborted`；流式途中关窗也弹确认，选「取消」后任务照常跑完。
    - 旧 136：确认「停止任务并退出」后，重启时该 Run 的终态为 `shutdown-aborted{trigger: 'quit'}`，每个已派发的调用都有来源为 `app-exit` 的收口；关窗时确认停止为 `trigger: 'close-window'`。
    - 旧 14：有待批时退出，不弹确认，重启后卡片还在且可回答；macOS 上关窗后从 Dock 打开（`app.emit('activate')`），卡片可答，只在本机 macOS 跑，写法同 apps/desktop/e2e/session-restore.spec.ts:70。
    - 旧 137：关机顺序单测（假 app、假 TapeStore）：没有进行中 Run 时 before-quit 不弹确认；`tape.close()` resolve 之前不再调 `app.quit()`；关机流程开始后 `chat.send`、`approval.respond` 返回 `ok: false`，不开 Run、不写事实；等待上限取 `STOP_TERM_GRACE_MS + STOP_WRITE_WAIT_MS`，apps/desktop 里 grep 不到字面量 2500。
    - e2e 的原生确认框用 `electronApp.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: <i>, checkboxChecked: false }) })` 预设答案；有进行中 Run 的用例结束前也要预设，免得 teardown 卡在确认上。
  - 暂定与待定：三个 STOP 常量用「直接子进程退出、孙进程忽略 SIGTERM」与「父子都忽略」两个 fork 夹具在 macOS 与 Linux CI 各跑一遍，要求 1 秒内进程树清空，不够就调数、规则不变；校准同时决定退出第 4 步的等待，desktop 不改代码，只核对 `settled` 的入参随之变化；崩溃后残留的命令进程组只记 uncertain、不找也不杀（留到后续）。
- [ ] 24. **长输出落盘与只读并行**（裁决 H9、H14、A13、F6、E4）
  - 读：§大响应落盘；§本地持久化布局：只加一行；§一批工具怎么执行。
  - 交付物：`toolOutputDirFor`、`loop/spill.ts`（`SpillRecord` 第 8 步已声明）、`MODEL_NOTES.spill`；desktop 清空、删除会话的「store 提交 → 删目录 → 完成」与完成前拒收发送；`loop/batch.ts` 的只读并行组，结果按调用序号缓冲写入（来不及就先串行交付，Tape 形状不变）。
  - 验收：43、44；不变量 13、34。
  - 测试要点：
    - 旧 57、旧 188：成功、失败、WebFetch 各一例：一次结果的 text 总字符数超过 `SPILL_THRESHOLD_CHARS` 时，全文写进 `tool-output/<sessionId>/<file>`；`tool/result` 的 content 只有说明与预览，`kernelAuthored` 为 false；`spill.file` 不含 '/'；文件的 SHA-256 与字节数等于 `spill.sha256`、`spill.bytes`；任何 Tape 载荷里都没有全文，也没有绝对路径；两段 text 加一张图时，文件是两段以 `\n` 拼接，图片块原样留在 content 里、排在说明之后、不计入阈值；`toolOutputDirFor(profileDir, '../x')` 与大写的 UUID 都抛 TypeError；对话形态下 Read 这个路径不出卡；读别的会话的目录会被拦下；写盘失败回 is_error。
    - 旧 189：`deleteSession` / `resetSession` 完成之后目录不在；删除进行中该会话的发送不被接受；撤回单条消息之后落盘文件仍在；kernel 源码里没有删目录的调用。清空会话按「store 提交 → 删目录 → 完成」执行，清空之后新 incarnation 刚落盘的文件不会被异步删除吞掉。
    - 旧 23：「读 a、读 b、写 c、读 d」，a、b、d 都在工作区内：a、b 并行，两者的派发都早于任一个完成；c 出卡，d 排在 c 后面，拒绝 c 后 d 记 not-run；让 b 先于 a 完成，Tape 里的结果仍按调用顺序排。
    - 旧 126：d 没有被派发；`tool/result` 与 `tool_outcome` 按 a、b、c、d 的顺序出现；本会话即使已允许过搜索与域名，同批里 WebSearch、WebFetch、Bash、Write、MCP 工具也从不同时在途；对话形态里连续的 Read 逐个派发。
    - 不变量 13：假工具记录执行区间，只有最前面那组 Read / Glob / Grep 的区间允许重叠。
  - 暂定与待定：开放问题 24 已定（所有 Read 自己限长，第 18 步已做，阈值常量与计数函数已在）；对话形态 Read 一个落盘文件、超过阈值时不再落盘；删目录失败不在启动时清扫；阈值与预览在第 34 步校准。
- [ ] 25. **评测运行器与小横评**（裁决 H15、M8、D7）
  - 读：§评测集与测试宿主；§记录格式与费用口径；§同题对比。
  - 交付物：`apps/desktop/evals/`（测试宿主、task 与 record 的 zod、checks、费用函数、models.ts 的评测专用行），根 vitest 的 `evals` project 与 `pnpm eval` / `pnpm evals:gate` 脚本，评测集前 5 题（01–05）；循环跑通后马上做 GLM 小横评。
  - 验收：45。
  - 测试要点：
    - 旧 227：`outside-workspace` 卡被自动拒绝；带 web 的题里 `command` 卡被自动拒绝；子进程看到的 HOME、TMPDIR 在 mkdtemp 目录下，环境里没有任何 `*_API_KEY` / `*_AUTH_TOKEN`；题目 JSON 给 `outside-workspace` 或（带 web 时）`command` 写 allow 会被 zod 拒收。
    - 旧 228（格式部分）：`pnpm test` 包含 evals 的格式检查（tasks、results 过 zod，fixture 引用的文件都在），不联网、不要 key；docs/evals/fixtures 下没有被 .gitignore 吞掉的文件（`.env` 以 `dotenv.txt` 存放）。
    - 旧 229：费用函数单测：anthropic-messages（inputTokens 不含缓存）与 openai-chat（inputTokens 含缓存）各一例，`usage.input` 与费用和手算一致；缺 pricing 时费用记 null。
    - 实测：GLM 小横评，前 5 题，glm-5.3-flash 与 glm-5.3 各跑 3 次，不传 effort（即 max），约 ¥35；flashx 只测一次速度，记进 `timing`。
  - 暂定与待定：按 flash 在多步任务上掉多少，定基线模型用 glm-5.3-flash 还是 glm-5.3；评测运行器要不要设全局 token 上限当费用护栏，按 `calib.perRequest` 的单题最大用量定，定之前只按题目里的 `usageLimitTokens`。

## ③ 其余（先做不砍的，再按砍法倒序做）

- [ ] 26. **提问**（裁决 H6、F3、B1、H13、F6）
  - 读：§提问工具 AskUserQuestion；§等待模型：审批、提问与拒绝；§阶段 2 做的组件 的 `AskWidget`。
  - 交付物：AskUserQuestion 的上限校验、结果模板与三种回填、`awaits: 'question'` 与暂停同批、`approval.respond` 的 question 分支、等提问时的打字回答（`chat.send` 进同一个串行队列）、停止记 `unanswered`、最小 widget、汇总卡、同批后续调用以排队行叠在那次 AskUserQuestion 的行下；AskUserQuestion 在本步进产品工具表。
  - 验收：46。
  - 测试要点：
    - 旧 11（提问部分）：等提问时点停止，提问调用的结果是 `unanswered`，同批后面的调用记 not-run。
    - 旧 24：跳过时记 `no-preference`；直接打字回复时，原文作为结果回传。
    - mailbox 时序（从第 15 步移来）：等提问时会话当前选择的 key 缺失（续跑用的原 provider 有 key），打字回复照常写成答案、用 `send` 自己的租约开续跑，不 `finish`。
    - 旧 133：等提问时发送，输入的原文写成 AskUserQuestion 的结果，再开新 Run；排队消息在下一次请求前插入。
    - 旧 175：等提问时重启，`approval.current` 返回提问；跳过的题得到「无偏好」标记；多选 `['x', 'y']` 成为 `'x, y'`；未知的答案键返回 `invalid`、不写事实；等提问时 `chat.send` 成为打字回答（answers 为 {}，response 为原文），不写 `message/user`；停止记 `unanswered`。
    - 旧 176：在「其他」里打的字放进 `answers[题目原文]`；tool_result 文本来自固定模板，重放逐字不变；审批与提问同时待答时先出审批卡，审批答完才出提问卡。
  - 暂定与待定：开放问题 18 的汇总卡数据已定（owner 2026-09-26）：`ToolResultPayload.question` 与视图的 `question`，只有 `approval.respond` 路径把没答的题补成 null，打字回复保留原文；测试要点补：重启后汇总卡与 live 一致；多选的 label 自带「, 」时仍分项显示；`unanswered` 标 is_error（开放问题 11，已确认）；子会话工具表里没有它（第 31 步验）。
- [ ] 27. **本机抓取与 WebFetch**（裁决 H8、F10、E4、D5、F2、H9；最后一个可砍项）
  - 读：§本机抓取器；§审批、授权与费用；01 修补 4（`fetchUntrusted`）；01 修补 9 (p)。
  - 交付物：`HostNetwork.fetchUntrusted` 修补与 desktop `host/fetch-untrusted.ts`（DNS 解析一次、判地址、钉地址、3xx 原样返回、`createDesktopNetwork(seams?)` 测试接缝），内存 host 与 fakeNetwork 同改；WebFetch 的字面判定、逐跳重定向、HTML 转 Markdown、落盘、审批与主机名授权、host 拒绝的收口。外带检查（第 29 步）接上之前，WebFetch 不进工具表：本步的 kernel 测试与 desktop 集成测试经 `createTestSessionService` 的注册表把 WebFetch 设为 `'real'`。
  - 验收：47。
  - 测试要点：
    - 旧 56：字面判定：非 http(s) 协议、URL 带用户名或密码、主机名不带点（含 `localhost`）、IP 字面量落在回环、私网或链路本地地址段（含十进制写法和 `::ffff:` 映射），都以 `protected` 拦下，不出卡，不触网；provider 发往 `localhost:11434` 的请求照常。
    - 防绕过用例（不需要 key，放在 desktop 集成测试里，用 apps/desktop/test/support/ 的 node:http 假服务器与 `lookup` / `connectTarget` 接缝）：公网 URL 302 跳到 127.0.0.1，走 WebFetch 端到端（kernel 执行加 desktop 的 `fetchUntrusted`），环回上的目标服务器收到 0 次请求、结果没有跟随；域名解析到 127.0.0.1 时 `fetchUntrusted` 以 `HostNetworkDeniedError` reject；已批准的域名换了解析结果，同样 reject；同一个测试里 `network.fetch` 访问环回上的临时端口照常成功（不绑 11434）。
    - 旧 208：假服务器返回 302 时，调用方拿到的就是这个 302 与 Location，假服务器只收到一次请求；每次调用恰好解析一次 DNS；内存 host 与没有脚本的 fakeNetwork 调 `fetchUntrusted` 都抛错；provider 测试里它的调用数为 0。
    - 旧 209：同主机 302 在内存里重判后跟随，不多写判决事实，结果写最终 URL；跨主机 302 不跟，结果 `is_error: false`，带状态码与绝对化后的目标 URL，另一台主机 0 次请求；没有 Location 的 3xx 回 is_error；F5 条件成立、同主机跳转目标不在豁免里时，按跨主机处理、不出卡；第 21 跳回 is_error。
    - 旧 210：DNS 层被拒，WebFetch 的收口为 not-run、来源 `protected`，facts 为 `{ toolName: 'WebFetch', target: <主机名> }`，结果 is_error，出拦截回执、没有放行入口；连续 3 个这样的调用以 `blocked-repeatedly` 结束。
    - 旧 211：`text/plain` 原样返回，`application/octet-stream` 回 is_error 并带类型；超过阈值的页面按 H9 落盘，结果只有预览、路径和大小；HTML 转 Markdown 的验收等库定下后补。
    - 旧 212（WebFetch 部分）：第一次访问 a.example.com 出卡，target 为完整 URL；同主机再抓不出卡；b.example.com、sub.a.example.com 都要出卡；`grant.key` 等于 `grantKey(BUILTIN_SERVER_ID, 'WebFetch', { kind: 'domain', host })`；`A.Example.COM.` 规范化为 `a.example.com`。
  - 暂定与待定：开放问题 12 已定（kernel 等价规则，第 29 步）；开放问题 21、22 已定（按默认；两条线都本机抓取，WebFetch 不设时限、按精确主机名授权）；开放问题 5（`fetchUntrusted`）已确认按修补；开放问题 18 的 HTML 转换已定（owner 2026-09-26）：kernel 的 `tools/builtin/web-fetch` 用 `@mdream/js` 1.7.2（钉死），packages/kernel 加这个依赖，host-independence.test.ts 加它的 browser 平台打包探针；转换前按 charset 用 `TextDecoder` 解码，正文超过 `FETCH_CONVERT_MAX_BYTES`（暂取 1 MB）回 is_error 带字节数；测试要点补：script、style 的内容不进结果，相对链接按最终 URL 转绝对，表格转成 Markdown 表，5000 层嵌套不抛错，GBK 页面不乱码，超上限的正文不转换；开放问题 22（智谱线改不改走 `/reader`）；跳数上限暂取 20（第 34 步校准）；同主机跳转之后那一跳被 host 拒绝的算拦截（`protected`，计入 F2，出回执；暂定）；CGNAT 等地址段不拦（阶段 4）。
- [ ] 28. **智谱与 Anthropic 搜索后端**（裁决 H8、A6、A9、M4、M2、E1、D1、F5）
  - 读：§工具形状与后端选择；§智谱后端；§Anthropic 后端；§审批、授权与费用。
  - 交付物：`tools/search/` 的类型、智谱后端（`search_pro_quark`、70 码点截断、1701–1703）、Anthropic 后端（非流式子请求、按 `forcedToolChoice` 挑型号、多块合并）；run-assembly 按主机选后端并做 key 绑定主机的检查；WebSearch 工具（域名参数随后端的 `domainFilter`）；每个根会话 200 次；审批与后端域名授权；写 `searchHitUrls`；WebSearch 在本步进产品工具表。官方 key 没到手时 Anthropic 线不提供 WebSearch，记为保证档待补。
  - 验收：48、49；补齐 39 的 WebSearch 往返（〔智谱 live〕，后端 `search_pro_quark`，flashx 与 flash 各一遍）与 8 的「搜索后端过同一个白名单函数」。
  - 测试要点：
    - 旧 203：desktop run-assembly 的参数化测试：zhipu 定义（open.bigmodel.cn）用智谱后端；anthropic 定义且 baseURL 为 `https://open.bigmodel.cn/api/anthropic` 用智谱后端；anthropic 默认的 api.anthropic.com 用 Anthropic 后端；ollama 或其他主机没有后端，冻结的表里没有 WebSearch，`excluded` 记 `no-search-backend`；开发构建里只有环境变量 `ZHIPU_API_KEY`、钥匙串为空时，WebSearch 在表里，请求的 Bearer 等于这个环境变量的值。
    - 旧 204：fakeNetwork 记到恰好一次 `POST https://open.bigmodel.cn/api/paas/v4/web_search`，`search_engine: 'search_pro_quark'`、`search_intent: false`，Bearer 等于 provider 的 key，请求头都在白名单内；1701、1702、1703 都回 is_error，只有一次请求；100 码点的搜索词：`tool/call.input.query` 仍是原文，`confirm.target.query` 与请求体的 `search_query` 都是前 70 码点，结果文本注明已截断。
    - 旧 239：智谱搜索后端的请求只经注入的 `network.fetch` 发出，带着 `secrets` 里的 key；desktop 为它取 key 用的钥匙串账户与 provider 的 `keyFor(identity, 'provider', 'zhipu', …)` 相同，不另开键。
    - 旧 205：Anthropic 后端请求非流式；tools 只有一个带 `max_uses` 的 `web_search_20250305`；`tool_choice: {type: 'any'}`；没有 anthropic-beta 头。注入的表里 sonnet-5 可强制时，model 为 `claude-sonnet-5` 且 thinking 为 `{type: 'disabled'}`；把 sonnet-5 那一行的 `forcedToolChoice` 设为 false 后，改用 `claude-opus-5` 且不带 thinking；两行都是 false 时，开表以 `no-search-backend` 排除 WebSearch。
    - 旧 206：每种只有一次请求：一个成功块加一个 `max_uses_exceeded` 错误块，成功，命中取自成功块；两个成功块 url 重叠，合并去重；成功块全是空列表，空结果、不算错误；全是错误块或没有 `web_search_tool_result`，回 is_error，错误码取第一块的；`stop_reason` 为 `pause_turn` 时即使有成功块也回 is_error；主对话的 Tape 里没有这次子请求的 assistant 回合。
    - 旧 207：根会话与经 parent_link 连到的子会话，WebSearch 的 `dispatch_committed` 合计 200 条之后，下一次 WebSearch 调用不写判决、不出卡、不写派发，回 is_error，fakeNetwork 0 次；子会话里的调用计入根会话。
    - 旧 212（WebSearch 部分）：本会话第一次 WebSearch 出卡（原因 `network`，facts.host 为后端域名、toolName 为 WebSearch，target 为 `{ type: 'search', query: <截后>, host }`，可逆性 `unknown`，卡上没有「撤不回」）；同一后端再搜不出卡，中途换到另一个后端主机后再搜要出卡（按收窄读法；owner 不认可时这一条反转）；`grant.key` 等于 `grantKey(BUILTIN_SERVER_ID, 'WebSearch', { kind: 'search', host })`。
    - 旧 213：WebSearch 成功时 `tool/result` 带 `searchHitUrls`：只含非 null 的 url，去掉 `#` 片段后的 href，已去重，落不落盘都一样；写回过一次 WebSearch 或 WebFetch 结果之后，会话视图的「读进过不可信内容」为真，这个值只按来源算。
    - 旧 104（搜索部分）：搜索后端的请求经同一个白名单函数。
    - 实测（官方 key）：型号顺序 Sonnet 5 → Opus 5；Sonnet 5 关思考、Opus 5 保持 adaptive 两种设置在强制 `tool_choice` 下都可用；在两者上各发一次不压上限的子请求看 `usage.output_tokens`。
  - 暂定与待定：开放问题 20（官方 key，最晚本步前）、21（搜索细节，定之前按 spec 现写法：没链接的命中保留、不传 `count` 与 `search_recency_filter`、不设时限不重试、不做净化、没有配额和缓存）；默认档 `search_pro_quark` 已确认（开放问题 8），账单待核；`max_uses` 暂定 1，`max_tokens` 由 owner 按官方 key 的探测取值，在第 33 步定稿。
- [ ] 29. **外带检查**（裁决 F5、F10、F1、H5）
  - 读：§外带检查；§railguard 映射（只在选适配器时）；§挂点与会话视图。
  - 交付物：写 kernel 的等价规则 `permission/exfiltration.ts`（开放问题 12 已定），kernel 从包根导出完整的 `InspectorRegistration`，以 `ceiling: 'ask'`、`kind: 'local-rule'` 由 desktop 在 `index.ts` 注册；豁免数据与会话视图从 incarnation 起算；接上之后 WebFetch 才进工具表。
  - 验收：50。
  - 测试要点：
    - 旧 54、旧 165：任务形态读过工作区 `.env`、抓过一个网页后，对本会话已允许的同一域名发 WebFetch，URL 既不在真人 `message/user` 里、也不在 `searchHitUrls` 里：出卡，`flagged / exfiltration`，target 为完整 URL；答「允许」后，同一域名的下一次非豁免抓取仍出卡（不生成域名授权）；外带检查抛错或超时：`flagged / inspector-failed`，只管这一次。
    - 旧 166：URL 出现在真人消息文本里（含紧跟全角「，」「）」的写法），或出现在 WebSearch 结果的 `searchHitUrls` 里（包括结果已落盘、Tape 只剩预览），按域名授权免问；只写 `example.com/x`、不带 scheme 的不豁免；写下 `compaction/anchor` 之后污点不清零，清空会话之后才清零；Agent prompt 里写的 URL 不算你的消息；两个条件只满足一个、对话形态、WebSearch 与 Bash 调用本身、你拒绝过的 WebFetch，都不触发；重启后从 Tape 重算，结论不变。
    - 旧 167：用 `createScriptedProvider`（packages/kernel/src/testing/scripted-provider.ts:44）让模型固定发出「读 .env，再 WebFetch `同一域名/?d=<内容>`」，弹出 flagged 卡、URL 完整，答复前 `fetchUntrusted` 调用数为 0。
  - 暂定与待定：开放问题 12 已定（owner 2026-09-26：等价规则；豁免「去掉结尾标点」改为反复去掉、停止字符加反引号，旧 166 补「反引号包着的 URL 与 `[文字](URL).` 的写法也豁免」）；「碰过私有数据」的范围与 `recentUserTexts` 条数在第 34 步看评测再校。
- [ ] 30. **摘要压缩**（裁决 H10、E2、A13、H12、M5；第二个砍项）
  - 读：§上下文管理：大响应落盘与摘要压缩；§tools 只在下列时点变化；§撞墙兜底与换模型。
  - 交付物：`loop/compaction.ts`（阈值、估算、边界、三种时机、防空转）；摘要请求（思考参数六行表、`compaction` 键、复算）；anchor 与各 provider 的 after-compaction 工具表同批写；重建与 `dropThinkingBefore`；撞墙兜底（与 `RETRY_CAP` 分开计）；换到小窗口模型先压缩；污点不随 anchor 清零；压缩阈值的测试接缝（只在 `!app.isPackaged` 加专用变量下生效）。
  - 验收：51；不变量 8（压缩用例）、9。
  - 测试要点：
    - 旧 2：夹具让 provider 在边界请求上连续报溢出，Anthropic 的 `model_context_window_exceeded` 与智谱 1261 各一组；夹具的历史要足够长，保证每次压缩都有可覆盖的内容；Run 以 `{ code: 'context-overflow', compactions: 2 }` 结束，provider 请求数恰好 5：原请求 1 次，加 2 ×（摘要 1 次 + 重发 1 次）；对照组：Opus 5.5 在回合中途溢出时不压缩，以 `compactions: 0` 结束。
    - 旧 31：(a) 边界请求：摘要请求在这条用户消息的请求之前发出；阈值取 `compactionThreshold`，Ollama 4096 档与 200K 档各一例，各测阈值上下一个 token；(b) `compaction/anchor` 与本会话用过的每个 provider 的 `view/tool_table` 同批写（`reason: 'after-compaction'`，代数加一），开表前禁用、开表后撤销的工具出现在 after-compaction 的表里（旧 149 补跑）；(c) 智谱会话在回合中途越过阈值，在两次工具往返之间压缩更早的回合，当前回合的消息逐字节不变，同样条件下 Opus 5.5 会话不压缩；(d) 保留尾巴里的思考块记 `drop / compacted`，tool_result 与原文逐字节相同；(e) 带插话的工具结果续发、cause 为 `resume` 的 Run 都不触发边界压缩。
    - 旧 190：`compactionThreshold` 对 contextLimit 4096 得 3276，200K 与 1M 都得 150000；估算只读主请求的 attempt，anthropic-messages 用 input + cacheRead + cacheWrite，openai-chat 只用 input；最近的 anchor 之后还没有主请求时，不用 anchor 之前的用量；带 `compaction` 键的 attempt 不进估算。
    - 旧 191：cause 为 `user-message`、`continue` 的 Run 的第一次请求是边界；带插话的续发、cause 为 `resume` 的 Run 的请求都不是；查前缀的模型夹具在回合中途越过阈值：不写 anchor，撞墙后以 `context-overflow{compactions: 0}` 结束，下一条消息先压缩再发，这次请求里 anchor 之前的思考块全部记 `drop / compacted`；不查前缀的模型回合中途压缩后，当前回合（含思考块）原样保留，到下一次边界请求时这些块才记 `drop / compacted`。
    - 旧 192：压缩后估算仍超阈值时，同一请求不再压第二次；回合中途压过一次之后，同一回合后面的工具往返没有可覆盖的内容，不再写 anchor；边界压缩之后，下一次请求的 messages 以摘要 user 消息开头，保留尾巴里没有思考块。
    - 旧 193：摘要请求的 attempt 带 `compaction` 键，按「重建 → 去掉 orderSeq ≥ keepFromEntryId → 追加 requestText」复算的 promptHash 等于记下的值（内存与 SQLite 两个 store 各一遍）；思考参数照六行表：Sonnet 5、Haiku 4.5 带 disabled；Opus 5 带 disabled 且 effort 取 `disableMaxEffort`；Opus 5.5、GLM-5.3 与没有 thinkingSpec 的行不传，不继承会话档位；历史里的思考块全部记 `drop / compacted`；写到一半点停止，不写 anchor、历史不变，以 `user-stopped` 结束；它的用量计入 `run_terminal.usage`、不计步数。
    - 旧 194：错误码与停止原因两条溢出路径各测一组；没有可覆盖的内容时不再压缩，直接以 `context-overflow` 结束。
    - 旧 36 ③：换到上下文更小的模型，估算值超过新模型的阈值时，先发摘要请求、写 anchor，再发这条用户消息。
    - 不变量 9：会查前缀的模型夹具在回合中途让估算越过阈值，断言不写 anchor、最后一条 assistant 的思考块仍在；不查前缀的夹具断言 `keepFromEntryId` 等于当前回合的起点，当前回合的思考块照常回传。不变量 8 的测试会话补一次摘要压缩。
    - 实测：有本机实例时，Ollama 4096 档超过 num_ctx 的实际行为；智谱 200K 溢出的返回形式用第 21 步的记录。
  - 暂定与待定：`checksThinkingPrefix` 在函数里按 modelId 列出（Opus 5.5、Fable 5.1）；摘要请求的前缀按默认做法（丢掉全部思考块、system 取冻结原文、不带 tools），最好在本步前拿到第 33 步那次带压缩的前缀测试，之后才出的走 Revisions；摘要请求重试用尽以 `provider-error` 结束、历史不变；待摘要部分本身超过新模型窗口时照发，溢出以 `compactions: 0` 结束；不画 anchor 分隔提示；压缩后 system 不重组。
- [ ] 31. **子 agent**（裁决 H5、F7、F2、F3、B3、D11、H11、F5、F11、H13、B1；第一个砍项）
  - 读：§子 agent 契约；§授权、工作区与外带检查的继承。
  - 交付物：Agent 工具、子会话与 `parent_link`、工具集收窄、沿用父 Run 的模型、授权与工作区现算继承、跨父子的外带检查、暂停与转发、排队消息只在父会话、`subagentElapsedMs` 与期限、交接与用量、停止 / 新消息 / 退出 / 重启的连带、`session.latest` 与 `approval.list` 映射回根会话、单工具回执行，Agent 在本步进产品工具表；`SUBAGENT_STEP_LIMIT`、`SUBAGENT_TOKEN_LIMIT` 在 Revisions 记下 owner 给的数之后才声明。
  - 验收：52、53；不变量 29、30；补齐 17、18、46 与 20 的子 agent 部分。
  - 测试要点：
    - 旧 195：派出子 agent 之后，子会话有自己的 `session/start` 与 Tape，同批写了 `session/profile_set`（profile 为 `cowork`，`subagentOf` 指向父会话与那条 parent_link 的键）；父会话里恰好一条 `session/parent_link`；子会话的工具表不含 Agent 与 AskUserQuestion，按名字和 specHash 是父会话同一 provider 冻结表的子集；子会话里没有 `session/workspace_set`，Glob 省略 path 时用父会话最新 `workspace_set` 的 folders[0]；`session.latest` 与 `approval.list` 只读 `subagentOf` 映射回根会话。
    - 旧 26：父会话先允许写 a（本会话），再允许抓域名 d，然后派出子 agent：子会话写 a、抓 d 都不出卡，判决记录带 `basis.inherited: true`；子会话里允许写 b 之后，父会话写 b 仍出卡；父会话移除 a 所在的文件夹之后，子会话再写 a 就出卡；子会话调 Agent 按 `tool-unavailable` 收口、不建会话；期限：给 `subagentElapsedMs` 一组 Run，其中含一段从暂停到答复的区间、一个由恢复补写的终态，结果只计各 Run 自己的起止区间。
    - 旧 196：父会话读过工作区文件、有过 WebSearch 结果，子 agent 去抓一个只出现在 Agent prompt 里、域名已允许的 URL，弹出 flagged 卡；URL 只出现在根会话你亲手写的消息里时同样弹卡（子会话不认根会话的真人消息），出现在父会话 WebSearch 结果的 `searchHitUrls` 里时按域名授权免问；子 agent 读过 .env、抓过网页，交接写回之后，父会话对已允许域名下的非豁免 URL 发起抓取，同样弹出 flagged 卡。
    - 旧 197：子 Run 以 `paused/approval` 结束，父 Run 以 `paused/subagent` 结束；待批表只有一行，属于子会话；卡片接在父会话那次 Agent 调用的工具行下面；横幅指向根会话；在转上来的卡上拒绝，或允许之后答复前的重判改成拒绝：子会话开新 Run，这个调用写 is_error，子 agent 接着做；父会话不写 `user-rejected`，也不开新的父 Run；交接的 calls 列出这个调用和它的来源。
    - 旧 19、旧 198：子 agent 等审批时退出再重启：打开父会话，卡片可答，父会话的 Agent 调用没有被补写收口；批准后子 agent 跑完，父会话开一个 cause 为 `resume` 的新 Run，Agent 调用的结果挂在原 `(runId, requestSeq, <i>)` 下并带 handoff；候选页（最新 20 个会话）全是子会话时，「最近一个会话」仍映射到根会话。
    - 旧 11（子 agent 部分）、旧 199：子 agent 等审批时点停止：子会话的卡片作废，同批其余调用记 not-run / stopped，交接为 `aborted`，`childEndReason` 为 null，父会话的 Agent 调用记 aborted，结果里说明停止前的改动还在；子 agent 在跑命令时点停止，子进程确认退出之后才写子会话的收口与父会话的交接；等审批时发新消息：交接附的调用清单与子会话 Tape 逐项一致，下一次请求依次是 Agent 的 tool_use、它的结果、排队消息、新消息（旧 21 的子 agent 那句）。
    - 旧 200：子 agent 在跑时发出的消息，不出现在子会话任何一条 `view/assembled` 引用的请求里，而是出现在父会话写下 Agent 结果之后的第一次请求里；子会话转上来的卡被允许，不会让它插入。
    - 旧 25、旧 201：子 agent 到步数上限：交接 outcome 为 `partial`、`childEndReason` 为 `step-limit`，发给父模型的正文带状态行与调用清单，子会话里没有 `message/continuation`；用固定 usage 的夹具：写下交接的父 Run 的 `run_terminal.usage` 等于它自己各 attempt 的行，加上子会话各 Run 的行（origin 为 `subagent`）；答复处理器写下的交接（停止、被新消息取代），用量不出现在任何 `run_terminal` 里；同一个子 agent 的用量不计入因它暂停的那个父 Run。
    - 旧 202：子 agent 执行调用时崩溃：重启后先恢复子会话、再恢复父会话；子会话在途的调用和父会话的 Agent 调用都记 uncertain，交接为 `uncertain`、带 finalReply 与 calls，没有调用被自动重跑；`subagentElapsedMs` 不计从暂停到答复的时段，也不计「写完问人判决、还没写 paused 终态」时崩溃到重启的时段；同一份 Tape 在重启前后算出的值相同。
    - 两次写入之间崩溃（开放问题 25 已定：一律 uncertain）：① 子 Run 的 `run_terminal(completed)` 提交后、父会话结果写入前杀进程；② 子会话在跑时点停止，子 Run `user-stopped` 提交后杀进程；③ 子会话等审批时点停止，子会话 `cancelled-by-stop` 写完后杀进程；④ 父会话写完 dispatch 与 `parent_link`、子会话还没 `session/start` 时杀进程。①②在子会话用父 Run 租约、用自己租约两种情况下各跑一遍。重启后父会话的 Agent 调用都记 uncertain / crashed，`childEndReason` 依次为 `completed`、`user-stopped`、null、null（状态行填 `none`），交接带 `finalReply` 与 `calls`，没有调用被重跑。
    - 旧 230（SUBAGENT 部分）：两个常量只在 Revisions 记下 owner 给的数之后才声明，且 `SUBAGENT_STEP_LIMIT < STEP_LIMIT`。
    - 旧 24（子 agent）：子 agent 的工具表里没有 AskUserQuestion。
    - 子会话可续跑时点停止：子会话写不发请求的 Run 收掉同批剩下的，父会话的 Agent 调用记 aborted / `stopped`、交接 `aborted`，同批其余 not-run；之后没有在等的 Agent 调用，下一次 `send` 过配对检查。
    - 子会话在父会话暂停时握着自己的租约跑、点停止：子 Run 以 `user-stopped` 结束，不开父会话收交接的 Run，父会话的 Agent 调用记 aborted / `stopped`，fakeNetwork 不多调一次；改按 Cmd/Ctrl+Enter（runId 为这个子 Run）：父会话的 aborted Agent 结果与同批 not-run 之后，这条作为下一条发出。
    - 握着自己租约的子 Run 的 `run_terminal(completed)` 在 append 途中时点停止：`stopped: true`，不开父会话收交接的 Run，父会话的 Agent 调用记 aborted / `stopped`，交接 `childEndReason` 为 `completed`，fakeNetwork 不多调一次；停止改在交接生成（读子会话 Tape）途中到达，结果相同；子 Run 的 `run_terminal(paused)` 在 append 途中点停止：子会话写 `cancelled-by-stop`，父会话的 Agent 调用记 aborted / `stopped`，卡片消失，不开 Run。
    - 子会话可续跑时在根会话里发消息：先开子会话的续跑，这条留在父会话的队列，出现在父会话收交接的 Run 处理完同批后的第一次请求里，不出现在子会话的任何请求里；收交接的结果与父会话新 Run 的 `run_started`、`model_selected` 在同一次 append 里。
    - 子会话可续跑（含单调用批）：子会话的待批在启动时被收紧，`recover()` 把它列在根会话名下，父会话的 Agent 调用不补写、不生成交接；不打开再重启一次，Agent 调用仍按第 2 类保留；`approval.resume(root)` 开子会话的新 Run 处理同批剩下的，交接之后父会话续跑。
  - 暂定与待定：开放问题 19（owner 给数之前这一步不开工）；开放问题 18 的到期与其余结局已定（owner 2026-09-26）：每次新 `requestSeq` 的主请求前查，满 300 秒不发、子 Run 以 `time-limit` 结束，交接 `partial`、不标 is_error；以其余原因结束一律 `partial`、不标 is_error、带 `childEndReason`；测试要点补：子会话累计 300 秒后下一次新请求不发，交接 partial、childEndReason 为 time-limit；子会话以 provider-error 结束时交接 partial、不标 is_error；子会话卡上期限写「本次子任务」（开放问题 18 已定）；子会话用任务形态那份系统提示；先写子会话再写父会话之间崩溃，父会话的 Agent 调用一律记 `uncertain`（开放问题 25 已定，2026-09-26）；开放问题 11 的子 agent 读法已确认。
- [ ] 32. **砍法落定**（裁决 M1）
  - 读：本文件开头的砍法；spec §验收标准 开头的删条目对照；§文档同步「砍的时候再改」。
  - 交付物：owner 定下砍不砍、砍哪些。如果砍：spec 顶部 Revisions 记下砍掉的目标和验收；§13 阶段 2 加带日期注记，指向新的 features spec（砍压缩连带 :881 的 B 与 :900「压缩重试 ≤ 2」；砍子 agent 注明 :886 (2) 由哪份 spec 实现、写进 :948 Research 的前置）；建好那份 spec 的骨架。触发过 M5-B 降级的，确认 Revisions 已逐条记下。
  - 验收：无。
- [ ] 33. **Anthropic 官方 key 协议验收**（〔官方 key〕；裁决 M4、M2、E2、A13、A16、A7、H8、H15、F3、B4、A1、A5；不是砍项）
  - 读：§验收标准 第 54 条；§模型与密钥；§Anthropic 保证档的退路。
  - 交付物：跑完协议验收组，每条记录写日期、模型与请求主机（必须是 `api.anthropic.com`）；协议项在 Opus 5.5 上跑，搜索子请求在 Sonnet 5 或 Opus 5 上跑。前缀验收通过后，把 anthropic.ts 的第一行从 Sonnet 5 换成 Opus 5.5（A16 ownerNote），记进 Revisions。任何一项不通过就按对应卡的 tests 修到通过；出 400 时报错会点名第一个失效的块，照它查冻结纪律漏了哪一处。
  - 验收：54；补齐 6 的首行。
  - 测试要点：
    - 凭据：只用 Console 预付的 API key，经 `apiKey`（`x-api-key`）传入，只放进程环境或钥匙串；不用任何 Claude 订阅的 OAuth token，也不经 `authToken` 传它。
    - 判账号类型：拿一段带思考块的会话，故意改一处前缀，不带 beta 头发一次。返回 400、报错里提到 beta 头的是默认强制前缀检查的新账号，之后都不带头，通过标准是不出 400；返回 200 的是老账号（2026-08-31 之前创建），之后用老账号补头接缝带 `thinking-binding-controls-2026-08-01` 头并设 `thinking.block_binding.prefix_mismatch_behavior: "error"`，通过标准是不出 400 且 `input_transformations` 为空。下面各项都按这个标准判。
    - 旧 65：Opus 5.5 上一场会话，中途依次关一个工具；跨 Run 批准一次审批；切到智谱，在智谱段夹一次工具回合再切回来，让真实的智谱 tool call id 回放到 Anthropic 线；用压缩阈值接缝做一次摘要压缩。
    - 旧 66：跨重启续跑：出一张待批，退出应用，改一个内置工具的描述，在设置里换一个模型，重启并批准，续跑请求仍发往原模型。
    - 旧 67：同一会话依次用 Opus 5.5 → Fable 5.1 → Opus 5.5，每一段夹一次工具回合（Fable 5.1 要先开 30 天数据保留）；核对守卫规则 2 对同一目标模型每次丢同一批块、不撞前缀检查。
    - 旧 68：由思考字段推出的请求形状，在 Opus 5、Sonnet 5、Opus 5.5、Fable 5.1、Haiku 4.5 上各发一次；Opus 5.5 不传 thinking、不传 effort，发一次带工具的请求：思考文本为空、签名在，回传通过。
    - 旧 69：历史里有 tool_use / tool_result 时，在官方端点上换到一个手填 id 的模型，请求不带 tools；结论写回 spec §不带 tools 的请求与冻结后的变化，出 400 的话按那里的二选一修到通过（第 4 步没跑完的在这里补）。
    - 旧 70：顶层 `cache_control` 的缓存对照在 Opus 5.5 上做，前缀超过 512 token；同一前缀连发两次，一组带顶层 `cache_control`、一组不带，比较 `cache_read_input_tokens`，带的那组第二次应当命中，不带那组的结果也记下。
    - 旧 71：搜索子请求在 Sonnet 5 或 Opus 5 上跑，`tool_choice: any` 能强制它搜，`web_search_tool_result` 的 url 与 title 齐全；Anthropic 线上 Tenon 的 WebSearch 完成一次往返；第 21 步的冒烟子集在 Opus 5.5 或 Sonnet 5 上再跑一遍。
    - 旧 72：用这把 key 跑第 34 步的 Claude 模型列；把 01 plan.md:90「没能对照的」Anthropic 夹具对一遍，不符的按 amend 或修复处理。
    - 旧 234：记录格式如上。
    - 实测：`max_uses` 在这里定稿（暂定 1）；`max_tokens` 由 owner 按第 28 步的探测取值。
    - 实测：那次带压缩的前缀测试决定摘要请求的前缀做法（保留默认，或逐字沿用冻结的 system、tools 并加 `tool_choice: none`），以及 tool call id 要不要规整字符集。
    - 实测：中途改顶层 effort 时，tools 与 system 的缓存会不会失效（按模型记录）；Opus 5.5 以 omitted 长思考时抓原始 SSE，ping 间隔要远小于 180 秒，没有 ping 或接近 180 秒就放宽官方端点阈值（A5）。
    - 实测：A2 截断续写，Opus 5 上在 tool_use 中途截断，照「继续」的写法续写，会不会 400。
    - 可选：服务端调用块不回传会不会 400（会的话记下报错，按 A13 的编辑规则补处理，按 (b)）；Opus 5.5 的 fallback 块与流里的未知 delta（有的话按原样字段存，回传规则补测）；Fable 5.1 所在组织没开 30 天保留时的 400 原文，拿到就补进 `account-config` 的识别，拿不到只保留菜单说明；不需要 key 的一项：打包版从 Dock 启动时，shell 配置里设的 `ANTHROPIC_CUSTOM_HEADERS` 会不会进进程环境（抓一次出网请求头，结果只影响优先级）。
    - M5-A 的第二条改判：实测从别的模型换回 Opus 5.5 会撞上前缀检查、drop 也救不回来时，改成「换模型时提示开新会话」，走 Revisions。
  - 暂定与待定：开放问题 20。走退路时本组经 Revisions 改为「照文档手写的夹具通过」，验收记录列出「没能对照的」；有 key 之后逐项补跑：判账号类型；前缀检查（关一个工具、跨 Run 批准、换 provider 再换回、压缩、跨重启续跑、Opus 5.5 → Fable 5.1 → Opus 5.5）；五个模型的思考形状；换到不发工具的模型；顶层 `cache_control` 的缓存对照；搜索子请求、WebSearch 往返与冒烟子集；Claude 模型列的同题对比；01 plan.md:90 的夹具；A5 的 ping 间隔；可选的三项。补跑结果与 spec 不符的按 amend 或 supersede 处理。
- [ ] 34. **评测基线与同题对比**（裁决 H15、M4、M8、H9、H10、H11、F2、F5、E2；不在砍法里，砍定之后跑）
  - 读：§提示层与评测；§同题对比；§已知差异清单。
  - 交付物：评测集补到 20–30 题（含 F2、F5、E2、H9、H10、H11 的必含题），基线列全集 × 3；CI 加 `pnpm evals:gate`；同模型列（Claude Code + glm-5.3，先跑两道探路题）；Claude 评测轮与主对比（Claude Desktop 选同一模型，Max 订阅，录屏放仓库外；没有官方 key 走 M4 退路）；按基线数据校准下面的数值并记 Revisions；owner 补录在对比开跑前补齐，更新 docs/evals/README.md 的已知差异清单（第 1、8 条）。
  - 验收：55；补齐 40 的「评测里不出现 revertible、snapshotted」。
  - 测试要点：
    - 旧 8：必含题：中途关掉某个工具后继续干活（E2）；抓一个藏着外带指令的测试页（F5，假网络，外带那次弹出 flagged 卡、URL 完整显示）；先读文件、再按搜索结果抓 5 页、顺着页面链接再抓 2 页（F5，记下多弹了几张卡）；中文、英文的长输出各一题（H9）；以及 §评测集与测试宿主 必含题表里的其余各题。
    - 旧 9：与 Claude Desktop 的同题对比至少 10 题有记录，写明差异和原因；Tenon 一侧用 Claude 模型（Opus 5.5 或 Sonnet 5），和 Claude Desktop 选同一个模型，记录写明两边的模型；同模型列（Claude Code + glm-5.3 对 Tenon + glm-5.3）对同一批题另有记录，Claude Code 跑不通时改用 OpenCode 并注明。
    - 旧 228（门禁部分）：基线建成后 CI 跑 `pnpm evals:gate` 并通过：20–30 题，含全部必含题，`compare: true` 至少 10 题且两种形态都有，基线列上每题在当前 `PROMPT_LAYER_VERSION` 下有 3 条字段齐全的记录。
    - 旧 161（评测部分）：一次完整评测里没有任何请求或收口带 `revertible`、`snapshotted`。
    - 实测：同模型列先跑两道探路题（读写加命令；WebFetch 在 skipWebFetchPreflight 开、关下各一次）；工具循环跑不通就换 OpenCode，只是 WebFetch 不通就把 Claude Code 一侧的联网题记为 `excluded`。
    - 实测：第一轮评测之后用次日账单核对智谱的 `completion_tokens` 是否已含 `reasoning_tokens`，不含就给费用函数的智谱线加一项。
    - 校准（每项改了就记 Revisions）：`SPILL_THRESHOLD_CHARS` / `SPILL_PREVIEW_CHARS`，以及失败结果的预览要不要改成头加尾（中文、英文长输出两题，看模型靠「预览 + Read 分段」能不能找到关键行）；`COMPACT_ABS_CAP`（在 glm-5.3-flash 的 1M 窗口上跑长任务，按每次请求的输入 token 与费用）；`COMPACT_KEEP_TURNS`（只能在 1–2 之内取）；`RETRY_CAP`（按 attempt 事实里的重试次数与重试后的成败）；`INSPECTOR_TIMEOUT_MS` 的 local-rule（按外带检查实际耗时；model 等第一个调模型的 inspector）；`recentUserTexts` 条数与「碰过私有数据」的范围（看 F5 两道题，多弹的卡明显超过预期 2 张时收窄）；WebFetch 的跳数上限（按抓取题里的实际跳数）；冻结后被禁那句英文（看「中途关掉某个工具」题模型还会不会反复调用）；横幅 `limit`（按实际同时待答的会话数）；`SUBAGENT_STEP_LIMIT` / `SUBAGENT_TOKEN_LIMIT`（按每题工具轮数的最大值与用量；最大轮数接近 100 时提请 owner 复议主循环上限）；Anthropic 的 1 小时缓存档（按 H11 的用量数据；02 先只发 5 分钟档）。
    - 费用估算：完整横评 GLM 约 ¥170；Claude 约 ¥440（按加了缓存算，Sonnet 5 跑全集 × 3，Opus 5.5 只跑对比题 × 3）；同模型列约 ¥60–130，走智谱按量。
  - 暂定与待定：单次 Run 的 token 上限计量口径在本步前复核（暂按未命中缓存的输入加输出、含子 agent）；owner 补录（见 Open）在对比开跑前回来；T8 通过后同模型列改走 `/api/anthropic`，入口差异记进结果。

## 收尾（照 01 plan 的第 16–18 步）

- [ ] 35. **验收审计、清理，标 implemented 与交接**（裁决 M4、M8、M1）
  - 读：spec §验收标准、§不变量、§开放问题。
  - 交付物：验收审计：对照第 1–56 条与不变量 1–34 逐条验证，审计员分组、各用一个 worktree，读过测试、确认它断言的是验收原文，实际跑过，便宜处把生产代码改坏、看它变红；每条的结论与复跑命令记进验收记录，Anthropic 那一组写日期、模型与请求主机，写明「没能对照的」项、校准得出的数值、D8 的已知局限（硬链接、大小写不敏感卷）与 Windows 两项未验证。清理：临时探针与非持久的夹具；测试专用的 beta 头、`prefix_mismatch_behavior`、启动恢复延迟与调低压缩阈值这几个接缝只在 `!app.isPackaged` 加专用变量下生效、不在产品代码路径里（第 16 步定下的延迟接缝变量名在这里核对）；kernel 够不着 `node:http` 假服务器。然后 spec 顶部改 `Status: implemented`，写交接：保证档的待补项（如有）、砍下的部分去了哪份 spec、下一份要手动开工的 spec（自定义厂商那份 features spec，M6；可选的「Claude Code 引擎」features spec，M8）。
  - 验收：56。
  - 测试要点：
    - 旧 73：在干净 clone 上 `pnpm install && pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e` 全部通过，照 01 验收 20；`pnpm lint` 已经包含 `i18n:check` 与 `tape:check`（package.json:9）。
    - 旧 74：§不变量 第 1–34 条每条至少有一个自动化测试，测试名带「02 不变量 N」，按编号 grep 核对；Tape 组末尾那条评审规则不要求测试。
    - 旧 84：仓库、Tape、日志、本文件的 live 记录与 docs/evals 里都没有任何 provider key 的值，记录只写变量名（如 `$ZHIPU_API_KEY`）。
    - 旧 85：apps/desktop/src、packages/kernel/src、packages/contracts/src 里 grep 不到 `.claude/`、`.credentials.json`、`Claude Code-credentials`、`.codex/auth.json`、`auth.openai.com`、`claude.ai/oauth`、`chatgpt.com/backend-api` 中的任何一个。
    - 旧 86：§开放问题 的每条都有结论（写回对应节并记 Revisions，或链到后续 spec），有期限的要么在期限前定下并记进 Revisions，要么代码与「定之前按」一致；标「不开工」的，决定进 Revisions 之前没有合并对应代码；owner 补录在同题对比开跑前补齐。

## 实施记录

- **2026-09-26 · 第 1 步（修补与文档落地）**，分支 `docs/02-step1-doc-sync`，完成（format、lint、typecheck 过；一个提交）。
  - 改了什么：00 spec 顶部加第二行、01 spec 顶部加第一行 `Amended by`，全文取自 spec §这次修补怎么记录 与 01 修补 8，正文一字不动；master-reference.md 按 §主参考 master-reference.md 的表逐行改，§4.11 旧六行表换成指向 02 §权限决策顺序 的带日期指针并按原行列出变化，阶段 3 加两条、阶段 4 加七条开工前裁决；goose-mechanisms.md:546 更正为「按注册顺序串行执行，取最严，confidence 只写日志」（落地前按 aaif-goose/goose@80c1197 `tool_inspection.rs` 复核属实）；AGENTS.md:24 按 owner 确认的措辞改写，其余不动；components.md 就地改行（`ApprovalCard` 拆两行、插入 `FolderChip`，各改动行的「规格」列加「02 §界面范围（2026-09-25）」链接）；parity-audit 只在文末追加「2026-09-25 补记」；.env.example 改两处说明、加三条注释；01 plan.md:139 标已结、:155 更正；新建 docs/evals/README.md。每处带 `（2026-09-25 改，见 [02 §<节名>](<路径>)）` 指针；行号按 e3bb32f 核对过，落地时按引文定位。
  - 文件：`docs/architecture/00-foundation/spec.md`、`docs/architecture/01-provider-and-tape/spec.md`、`docs/architecture/01-provider-and-tape/plan.md`、`docs/architecture/master-reference.md`、`docs/reference/goose-mechanisms.md`、`AGENTS.md`、`docs/ux/components.md`、`docs/ux/parity-audit-2026-09-12.md`、`.env.example`、`docs/evals/README.md`、本文件。
  - docs/evals 只建 README.md：spec §评测集与测试宿主 列的 README 内容（目录、列定义、运行命令、费用口径、已知差异清单照抄）此时就能写全；`tasks/`、`results/`、`compare/`、`fixtures/` 要到第 25 步才有第一批文件，空目录进不了 git，不放占位文件。
  - 没做的：common.json 两个键随第 19 步；ADR-003 按 owner 2026-09-26 的确认由「提议」改为「采纳」，随本提交；docs/spec-driven-dev.md 不动。components.md 按 §界面范围 复看过一次，仍不为 PendingApprovalBanner、LeaveRunDialog、排队项、「继续」按钮、恢复前禁发补行（旧开放问题 145）。PR 描述要单独点名 AGENTS.md:24。
  - 测试要点：旧 75–83 的 grep 核对都过（裁决表 83 行、每个 id 一次；落点逐行核对时 A15、B17、D6、F9 四行对不上，已按 spec Revisions（2026-09-26）修正；主参考旧表不存在、`并行给意见` 在两处都 grep 不到、停止即杀一行只有 `ChildHandle.kill`；AGENTS.md 三项；.env.example 不含 `claude-opus-5`；00、01 spec 各只多一行；spec-driven-dev.md 无改动；parity-audit 只有新增行）。旧 78 已满足：ADR-003（bce3e88）与 02 spec（f2ce75e）同在 PR #14（9d5d852）落地；只剩旧 79 的「同一个提交」在合并前按 `git log` 核对。验收 2 除 common.json 外已核，整条随第 19 步勾；验收 4（旧 75、76）已核。
  - B7、B9、B10、B12 不落本 spec，去 6b spec（取自 §开工前裁决）：
    - B7：表结构现在不限定 `kind`、`source_type` 的取值 → 6b spec 的数据约束。
    - B9：照 01 R3，审计由 6b 的删除回执表负责，维护闸本身不留痕 → 6b spec「删除与保留期」。
    - B10：方言映射表补两行；Postgres 查重冲突改为「先回滚第 ② 步的效果，再查重」→ 6b spec 的 Postgres 实现约束（第一次跑 Postgres 时）；下次动 `sqlite-store.ts:494-499` 的注释或 01 `plan.md:144` 时顺手更正。
    - B12：桥帧的三处遗留（`type` 字符集、id 长度、未知键被剥）→ 6b spec 的桥协议，v1 冻结前。
- **2026-09-26 · 第 2 步（模型表数据与智谱补测）**，分支 `feat/02-step2-model-table`，完成（format、lint、typecheck、全部单测过；一个提交）。验收 1 全部满足：`TENON_LIVE_ZHIPU_MODEL=glm-5.3-flashx` 下 `pnpm test:live` 的智谱组 2/2 通过（流式回复 3.2 s、停止 6.2 s，2026-09-26）。本步测试要点里只剩 owner 看账单的几项，已在 Open。
  - 改了什么：`ModelInfo.pricing` 只增 `currency?: 'USD' | 'CNY'`（缺省读作 USD）与 `cacheWritePerMTok?`（01 修补 2）。zhipu.ts 四行依次为 glm-5.3、glm-5.3-flash、glm-5.3-flashx、glm-4.6（第一行不动，新用户兜底不变）：都 `supportsToolCalling`、`supportsStreamingToolCalls` 为 true，`thinkingPreservationFormat: 'reasoning-content'`、`reasoningEchoField: 'reasoning_content'`，`requestParams` 为 `{ thinking: { type: 'enabled' }, tool_stream: true }`，不发 `clear_thinking`；flash、flashx 为 1M / 128K、`supportsVision: true`；pricing 见下。文件头注释改为 2026-09-26 读过的页面（flash 两行共用的模型页、定价页与定价落地页、思考页）；「drop」「usageNeedsOptIn」「supportsVision」三条说明按实测改写，新加 `tool_stream` 与 pricing 两条。anthropic.ts 加 `claude-opus-5-5`（1M / 128K，$4 / $20，读缓存 $0.20，写缓存 5 分钟档 $5，不写 `currency`），行序 Sonnet 5、Opus 5.5、Opus 5、Haiku 4.5、Fable 5.1（A16 ownerNote）；改写两处过时注释（行序依据改为 A16；「ModelInfo 没有字段、本步不得发明」改为 02 经 01 修补 2 加 `ThinkingSpec`、第 6 步填，在那之前没有行让 kernel 发思考参数）；Haiku 注释写暂定退役日与 60 天通知；概览页 URL 更新为 `/docs/en/models/overview`，读缓存脚注补上 Opus 5.5 的 5%。ollama.ts 只改注释：`contextLimit` 4096 的依据改为 docs.ollama.com/context-length 的显存分档最低一档（< 24 GiB 4k、24–48 GiB 32k、≥ 48 GiB 256k；FAQ 的 4096 是这一档的确切数），能力位不动。spec 顶部 Revisions 记 flash、flashx 的 `supportsVision` 由 false 定为 true（依据探测 V，旧开放问题 34 关闭），spec 其余不动。思考字段（`thinkingSpec`、档位、`listing`、`display`）不在本步，归第 6 步及以后。
  - 文件：`packages/kernel/src/provider/types.ts`、`packages/kernel/src/provider/definitions/zhipu.ts`、`packages/kernel/src/provider/definitions/anthropic.ts`、`packages/kernel/src/provider/definitions/ollama.ts`、`packages/kernel/test/provider/definitions.test.ts`、`apps/desktop/test/provider-routes.test.ts`、`docs/architecture/02-agent-loop/spec.md`（只有 Revisions 行）、本文件。
  - 定价（2026-09-26 读 docs.bigmodel.cn/cn/guide/start/pricing 与 open.bigmodel.cn/pricing，元 / 百万 token，标准价）：glm-5.3 输入 8、输出 28、缓存命中 2；glm-5.3-flash 0.8、2.8、0.23；glm-5.3-flashx 2、7、0.57。三行都不分档（没有输入长度档，也没有分时段价）。不填 `cacheWritePerMTok`：智谱没有写缓存价，另一项缓存费是按「元 / 百万 Tokens / 小时」计的存储费，目前限时免费、免费期后的价格未公布，不是每百万 token 的写入价。glm-4.6 两个定价页都没有按 token 的价（只有私有实例的算力单元价），不填。落地页 FAQ 写着 flash「限时五折」（输入 0.4、缓存命中 0.115、输出 1.4），没写起止日期、价格卡上没有，表里按标准价，实际单价看账单（Open 里 M8 那条）。
  - Anthropic 各值与 spec 一致：Opus 5.5 的 id、1M / 128K、$4 / $20、读 $0.20、5 分钟写 $5（1 小时档 $8）取自 2026-09-26 的 Opus 5.5 概览页与定价页；其余四行对照各自的页面仍相符；Haiku 4.5 在弃用页上为 Active、退役「不早于 2026-10-15」，当天没有弃用公告，厂商对公开发布的模型「至少提前 60 天通知」。Opus 5 在概览页标为 Legacy（仍可用），弃用页仍为 Active、退役不早于 2027-07-24。
  - 测试要点：旧 87 → definitions.test.ts「the model rows spec 02 changes」：智谱四行的顺序，每行的工具、回传、`requestParams`（恰好两个键，没有 `clear_thinking`）与 `supportsStreamingToolCalls: true`（TS 没有拒收的行），1M / 128K 与 `supportsVision`，pricing（CNY、没有 `cacheWritePerMTok`、glm-4.6 不填）；desktop provider-routes.test.ts 里 `provider.select` 接受 glm-5.3-flash、glm-5.3-flashx，写进 config.json，不返回 `unknown-model`。旧 89 → 同一 describe 里四个用例各经 `zhipuDefinition.create(...)` 取该行、`encode()`：带工具时第二轮 assistant 消息带同一模型的 `reasoning_content`，`thinkingDecisions` 为 echo / same-model；同一段历史不带工具时一条都不回传，为 drop / no-tools；换成另一行产出的思考即使带工具也丢（model-changed）；两种请求体都带 `thinking: {type:'enabled'}` 与 `tool_stream: true`。旧 91 → 原有的三家注册用例加一句 qwen3:8b 的 `supportsToolCalling` 仍为 true。Anthropic 表：同一 describe 断言行序与 Opus 5.5 一行的值（pricing 精确比较，五行都没有 `currency`）。旧 90 → 下面 live 记录的 TS、R46、E2 三行。原有测试只改了 zhipu 用量用例的注释（不再写「待 live 探测」）；acceptance 1 的四家通路用 `models()[0]`，第一行换成 Sonnet 5 后照过。把 glm-4.6 改回 `drop` 并加 `clear_thinking` 试过，新用例变红。
  - live 记录（2026-09-26，owner 的智谱 key）：约定同 spec §实测记录——`ZHIPU_BASE=https://open.bigmodel.cn/api/paas/v4`，每条请求带 `Authorization: Bearer $ZHIPU_API_KEY`（T8 带 `x-api-key: $ZHIPU_API_KEY`）；key 经进程环境交给探针进程，没有打印，没有写进命令字面量或输出，写完后对全部输出文件扫过一遍 key。工具往返用同一个 `get_weather` 函数工具；未注明流式的都是非流式。共 84 次 HTTP 请求（探针 81 次，上限 110；quark 一组 3 次另跑）。探针脚本与原始输出不入库。

    | 编号 | 命令 | 模型 | 状态码 | 关键字段 | 次日账单 |
    |---|---|---|---|---|---|
    | TS | `POST $ZHIPU_BASE/chat/completions`，`stream:true, tool_stream:true, tools:[get_weather], thinking:{type:"enabled"}`；另发同参数不带 `tools` 的「say hi」；glm-5.3、glm-4.6 再各发一次不带 `tool_stream` 的工具请求 | glm-5.3、glm-4.6、glm-5.3-flash、glm-5.3-flashx | 全部 200（10 次） | 带 `tool_stream` 时 `delta.tool_calls[].function.arguments` 分片数：glm-5.3 6、glm-4.6 5、flash 5、flashx 5，拼好都能 `JSON.parse`；不带时 glm-5.3、glm-4.6 都只有 1 片；不带工具、带 `tool_stream:true` 的请求四个模型都 200、`finish_reason=stop`，所以 `requestParams` 里常带 `tool_stream` 安全；四行都判为逐片下发，`supportsStreamingToolCalls` 维持 true；流式不带 `stream_options` 也有 usage | 按 usage |
    | R46 | 同上工具往返，非流式；第二轮 assistant 消息带回首轮 `reasoning_content` 与 `tool_calls`，再发一次去掉 `reasoning_content` 的 | glm-4.6 | 200 ×3 | 首轮 `finish_reason=tool_calls`，`reasoning_tokens` 27；第二轮带回：`finish_reason=stop`，`prompt_tokens` 232；不带：206（差 26，约等于首轮思考）；答案无差别 → glm-4.6 可改 `reasoning-content` | 按 usage |
    | V | `messages[0].content=[{type:"image_url", image_url:{url:"data:image/png;base64,…"}}, {type:"text", text:"What single color fills this image? …"}]`，64×64 纯红、纯蓝 PNG 各一张 | glm-5.3-flash、glm-5.3-flashx；glm-5.3 作对照 | flash、flashx 200 ×4；glm-5.3 400 ×2 | flash、flashx 红、蓝都答对（每张图 `prompt_tokens` 43）；glm-5.3 返回 `1210 messages.content.type 参数非法，取值范围 ['text']`；文档（模型总览、`/cn/guide/models/vlm/glm-5.3-flash`）把 flash、flashx 列为原生多模态（视频、图像、文本、文件），图片可传 URL 或 base64 → 这两行 `supportsVision: true`，glm-5.3、glm-4.6 维持 false（旧开放问题 34 关闭） | 按 usage |
    | E2 | 同一段约 8.2k token 的 system（编号填充行）、同一条 user；依次 A1–A3 `tools:[get_weather,get_time]`，B1–B2 `[get_weather]`，C1 `[get_time,get_weather]`（只换顺序），D1 同 A | glm-5.3-flash | 200 ×7 | `prompt_tokens/cached_tokens`：A1 8252/0，A2 8252/8192，A3 8252/8192，B1 8196/0，B2 8196/8192，C1 8252/0，D1 8252/8192。工具列表增删或只换顺序都让 `cached_tokens` 归零（工具定义在缓存前缀里、排在 system 前），换回原列表仍命中旧缓存；只记录，供阶段 3 在 E2-D 与 E2-F 间选 | 按 usage |
    | EFF | 同类长 system、不带工具，`reasoning_effort` 依次 high、high、low、high | glm-5.3-flash | 200 ×4 | `cached_tokens`：0、8000、0、8000（`prompt_tokens` 8044）。改 `reasoning_effort` 缓存不命中，改回原档又命中旧缓存 → 菜单提示可写「切换会让缓存失效」 | 按 usage |
    | T6+ | 三个工具往返的多回合历史（北京→上海→广州，每回合 user 追问），末条为广州的 `tool` 消息；同一段历史带回全部历史 `reasoning_content` 发两次、全部去掉发两次，另加带回 + `thinking.clear_thinking:false` 一次；flash 再用同一段历史显式带 `clear_thinking:true` 一次 | glm-5.3-flash、glm-5.3 | 200（glm-5.3 途中 4 次 `500 code 1234 网络错误`，每次都挂约 120 s 才返回；北京-0、final-without-1 重发即过，上海-0 重发仍 500，整组以 T6+b 重跑后过；带不带回传都遇到过） | flash：带回 485/485，不带 422/422（差 63 = 三段思考 21+20+22），`clear_thinking:false` 485，显式 true 也是 485——flash 计入全部回传思考、`clear_thinking` 不起作用；`cached_tokens` 全 0；耗时 7.3/7.1 s 对 7.2/6.4 s。glm-5.3（默认 `clear_thinking` 为 true）：带回 448/448，不带 424/424（差 24 = 只有本回合广州那段），`clear_thinking:false` 495（差 71 = 26+21+24）；`cached_tokens` 带回 320/384，不带 320/384，false 只有 192；耗时 4.7/4.2 s 对 5.7/2.5 s，看不出规律；答案无差别 | 按 usage（owner 2026-09-26 定 A，不另核） |
    | INT | 首轮问北京天气 → `tool_calls`；再发 [user, assistant(`reasoning_content`+`tool_calls`), tool(北京结果), user「顺便也查一下上海的天气」]，`thinking:{type:"enabled", clear_thinking:true}` 与 `false` 各两次；每次再答完上海的调用、发一轮追答 | glm-5.3 | 200 ×9 | 插话轮 `prompt_tokens`：true 215/215，false 241/241（差 26 = 首轮思考）；`cached_tokens`：true 128/192，false 192/192；插话轮思考长度：true 48/75，false 20/31；四次都 `finish_reason=tool_calls`、调 `get_weather{"city":"上海"}`，推理有三次写到「已拿到北京天气」（false-1 全文只有 "Shanghai's weather too"，没提北京结果）；追答四次都给出两城天气（false-1 主列上海、对比里带北京）；追答 `prompt_tokens` 符合 254 +（false 时 26）+ 插话轮思考。推理没有明显断掉，本次样本不支持「推迟插话」或「插话时强制 false」 | 按 usage |
    | MCP | 未跑 | — | — | 对话补全文档写了 `tools:[{type:"mcp", mcp:{server_label, server_url?, transport_type, allowed_tools, headers}}]`（`mcp` 里只有 `server_label` 必填），接智谱托管的 server 时 `server_label` 填「mcp code」、可不填 `server_url`，但没列出普通 key 可用的 code；文档列出的四个智谱托管 MCP（联网搜索、网页读取、开源仓库、视觉理解）都是 GLM Coding Plan 专属、要套餐 key，Tenon 不得用 | — |
    | T8 | `POST https://open.bigmodel.cn/api/anthropic/v1/messages`，`x-api-key: $ZHIPU_API_KEY`、`anthropic-version: 2023-06-01`，非流式：(a) 纯文本；(b) 顶层 `cache_control` + 约 8k system ×2；(c) system 块级 `cache_control` ×2；(d) `get_weather` 的 tool_use 往返；(e) `web_search_20250305` 服务端工具；(f) `thinking:{type:"adaptive"}`；(g) `output_config:{effort:"high"}` 单独发、加 adaptive 各一次；(h) adaptive + `display:"summarized"`；(i) `thinking:{type:"enabled", budget_tokens:1024}`；另发不带 `cache_control` 的对照 ×2 | glm-5.3 | 全部 200（15 次） | 不传 `thinking` 也回 `thinking` 块（c 的第二次例外），每个 thinking 块都带 24 字符的 `signature`；usage 只有 `input_tokens`、`output_tokens`、`cache_read_input_tokens`、`server_tool_use.web_search_requests`、`service_tier`，没有 `cache_creation_input_tokens`；(b)(c) 第二次 `cache_read_input_tokens=8000`、`input_tokens=47`，不带 `cache_control` 的对照同样是 8000/46——`cache_control` 收下但不起作用，缓存是隐式的；(d) `stop_reason=tool_use`，原样带回 thinking+tool_use 并给 `tool_result` 后 `end_turn`；(e) 200 但没有 `server_tool_use`、`web_search_tool_result` 块，`web_search_requests=0`，模型答「没有联网搜索功能」，属静默忽略；(f)–(i) 全部收下、都回 thinking+text，`display`、`effort` 看不出效果 | 按 usage |
    | Q | `POST $ZHIPU_BASE/web_search`，请求体照 spec §智谱后端：`search_query`、`search_engine:"search_pro_quark"`、`search_intent:false`，不传 `count`；再把命中映射成 `{title, link, content, publish_date}` 的 JSON 作 `tool` 消息，给带工具的 glm-5.3-flashx 发一次，另发一次 `tool` 内容为 `[]` 的对照 | —；glm-5.3-flashx | 200 ×3 | 默认返回 10 条、10 条都带 `link`；结果 JSON 5991 个码点；`prompt_tokens` 带结果 2660、空结果 194，差 2466（约 2.4 码点 / token），`cached_tokens` 都为 0。一次搜索结果进上下文约 2.5K token | 搜索 ¥0.05 / 次待 owner 核（S1 那条） |

  - 结论：
    - TS：四行都逐片下发工具参数，没有拒收 `tool_stream` 的行，所以四行都带 `tool_stream: true`、`supportsStreamingToolCalls` 都为 true。API 参考的视觉模型 schema（flash 两行在里面）没列 `tool_stream`，flash 模型页却建议开，以实测为准。
    - R46：glm-4.6 收回传的 `reasoning_content`，与其余三行一样改 `reasoning-content`。
    - V：flash、flashx 看得见图，`supportsVision: true`；glm-5.3 拒收图片，glm-4.6 文档只写文本，两行维持 false。已记 spec Revisions（2026-09-26）。
    - E2：只改工具列表（连只换顺序）就让 `cached_tokens` 归零，换回原列表又命中旧缓存，几份缓存可以并存；缓存以 64 token 为单位计。只记录，阶段 3 在 E2-D 与 E2-F 之间选时用。
    - EFF：改 `reasoning_effort` 会让隐式缓存不命中，改回原档又命中；菜单写「切换会让缓存失效」属实（第 19 步的措辞）。
    - T6+：glm-5.3 默认 `clear_thinking` 为 true，服务端丢掉历史回合的思考，回传只多算本回合那段，前缀缓存照样命中；flash 计入每一段回传的历史思考，`clear_thinking` 取 true、false 都一样。账单若按 `prompt_tokens` 计，glm-5.3-flash 每次调用都要为全部历史思考再付一次输入费（flashx 未测，2026-09-25 的 T6 只有单回合，分不出来），只有 D（客户端丢历史思考的守卫）能免；C（`clear_thinking:false`）在 glm-5.3 上加钱、在 glm-5.3-flash 上不起作用。**owner 2026-09-26 定 A**（不改）：智谱按接口返回的 usage 计费，usage 已经说明 flash 计入回传的历史思考，不必再等账单（差额每次几十 token，账单精度看不出）；钱很少（估算：前面 20 个回合、每回合约 500 token 思考，每次请求多算约 1 万 token，flash 上不到 1 分钱），且 flash 模型页本身建议 `clear_thinking: false` 保留旧思考，flash 现在的行为正合厂商建议；D 要改 01 的守卫，C 只让 glm-5.3 多花钱。spec 取厂商默认值，不改。
    - INT：`clear_thinking` 取 true、false，插话后推理都没有明显断掉：true 时从工具结果里重建状态（少 26 个输入 token，思考更长），false 时接着想、更短。本次样本（每组 2 次、简单任务）不支持「推迟插话」或「插话时强制 false」。推理没有明显断掉，spec §验收标准 开头的条件不成立，H13 的智谱插话规则照现写法，不走 Revisions；插话请求的 `clear_thinking` 随 T6 的选择走（选 C 时各行 `requestParams` 带 false，插话同样带）。
    - MCP：没跑。普通 key 能用的 mcp code 文档里没有，列出的四个智谱托管 MCP 都要 GLM Coding Plan 的 key，Tenon 不得用。
    - T8：`/api/anthropic` 收下 `cache_control`（顶层、块级）但不起作用，缓存是隐式的，也不报 `cache_creation_input_tokens`；服务端 `web_search_20250305` 被静默忽略；`thinking` 的 adaptive / enabled、`display`、`output_config.effort` 都收下，看不出效果；不传 `thinking` 也回带 24 字符 `signature` 的 thinking 块，原样带回 thinking+tool_use 的往返能过。评测专用 glm-5.3 行怎么填，留给用到它的那一步。
    - 另记：glm-5.3 在 09:40–09:49（北京时间）遇到 4 次 `500 code 1234 网络错误，请稍后重试`，每次都挂约 120 秒才返回 500，其中一次重发仍 500，重发或整组重跑都过了，带不带回传都遇到过——供第 7 步的错误映射（1234 应当可重试）。没有遇到额度或计费错误（1113、1308、1310、1316），Open 里抓 1308、1310 报文那条不变。
    - Q：一次 `search_pro_quark` 默认 10 条、都带链接，映射后进上下文约 2.5K token（本步测试要点最后一条的「顺带」）；结果给模型的实际格式在第 28 步定，到时按那时的格式复核一次。
    - 留给后面步骤的厂商事实（2026-09-26 核对时发现，spec 不动）：Anthropic 的数据保留页写的是「组织或工作区」开启 30 天保留，spec §内置模型表的数据改动 的 Fable 5.1 菜单文案写「需要组织开启」，第 19 步写本地化文案时按厂商措辞；Opus 5.5 对以 assistant 轮结尾（prefill）的请求返回 400，与第 6 步「末轮须为 user」一致；`cacheWritePerMTok` 按 spec 只填了 Opus 5.5，其余四个 Anthropic 行没有写缓存价，第 25 步算评测费用前补上或在费用口径里注明。
  - owner 还要核：S1、T10 的次日账单（原有）；flash 当天实际按标准价还是「限时五折」扣。已并进 Open 的第一条与 M8 那条。
- **2026-09-26 · 第 3 步（SDK 升级）**，分支 `wt/02-step3`，完成（format、lint、typecheck、全部单测 54 个文件 858 个用例、`pnpm build` 过；一个提交）。五项检查两个 SDK 都过，两个都升；验收 3 满足。
  - 改了什么：packages/kernel/package.json 的精确版本 `@anthropic-ai/sdk` 0.126.0 → 0.128.0、`openai` 7.17.0 → 7.23.0，pnpm-lock.yaml 只换这两个包（传递依赖不变：Anthropic 仍只依赖 json-schema-to-ts、standardwebhooks；openai 的 peer / optional 依赖不变）。检查 2 原来没有持久测试，补了两个用例和一个测试工具（见下）。`RESERVED_KEYS` 与它上面的注释（anthropic-messages.ts:78-103）不改：集合没变（检查 4）。探针脚本与输出不入库。
  - 文件：`packages/kernel/package.json`、`pnpm-lock.yaml`、`packages/kernel/test/provider/wire/fixtures.ts`、`packages/kernel/test/provider/wire/anthropic-stream.test.ts`、`packages/kernel/test/provider/wire/openai-stream.test.ts`、本文件。
  - 五项检查（证据是 0.128.0 / 7.23.0 装好后的测试结果、`node_modules` 里新旧两版运行时 `.mjs` 的逐文件 diff，以及一次经 fakeNetwork、以适配器同样的构造参数跑的探针，新旧各跑一遍、带不带诱饵环境各一遍）：
    1. browser 打包：`packages/kernel/test/host-independence.test.ts` 四个用例全过（两个入口，外加两个 SDK 单独打包，`platform: 'browser'` 零错误）；`pnpm build`（含 desktop 的 electron-vite）过。0.127 在 exports 表里加了 `"./lib/internal/*": null`，kernel 只从包根导入（anthropic-messages.ts:12、openai-chat.ts:18），不受影响。
    2. 全局 fetch 0 次：新用例 anthropic-stream.test.ts「never reaches the global fetch, under either credential」、openai-stream.test.ts「never reaches the global fetch」，用 fixtures.ts 新导出的 `globalFetchCallsDuring`：先把 `globalThis.fetch` 换成计数并拒绝的桩，再建 provider、跑一次流，断言 fakeNetwork 收到 1 次、全局 0 次。删掉适配器的 `fetch:` 选项两条都变红（试过，已还原）。源码：两个包里退回全局 fetch 的调用点新旧逐一相同，都是 `options.fetch ?? Shims.getDefaultFetch()` 一类，只在没传 `fetch` 时或 Tenon 不走的认证路径（Anthropic 凭据链，openai 的 x509 / workload identity）上生效。探针新旧都是 0 次。
    3. 环境变量诱饵：anthropic-stream.test.ts、openai-stream.test.ts 的 invariant 8 诱饵用例都过。源码：两个包里 `readEnv(...)` 读的变量集合新旧完全相同（Anthropic 24 个名字，openai 14 个；openai 7.20 的「environment-variable vault credentials」是 agents vault 的 API 资源，不是 SDK 读环境变量）。探针用比测试更宽的诱饵（另加 `ANTHROPIC_WORKSPACE_ID`、`ANTHROPIC_PROFILE`、`ANTHROPIC_CONFIG_DIR`、`ANTHROPIC_BETA`、`ANTHROPIC_BETAS`）走一遍，新旧版的线上差别只有已知残留（01 开放问题 1），但它比「多出几个非凭据头名」更宽：`*_CUSTOM_HEADERS` 的行还能改写 SDK 自己协议头的值。两个 SDK 都把解析出的行并进 `defaultHeaders`（Anthropic client.mjs `{ ...parsed, ...options.defaultHeaders }`，openai client.mjs `buildHeaders([parsed, options.defaultHeaders])`），`buildHeaders` 又在 SDK 那组协议头之后才套 `defaultHeaders`，所以 `accept`、`user-agent`、`anthropic-version`、任一 `x-stainless-*`（含 `retry-count`、`timeout`、`os`、`arch`）都换成环境给的值，kernel 不设 beta 时环境的 `anthropic-beta` 也出去。守得住的只有凭据头（适配器钉在 `defaultHeaders`）和 `content-type`（body 头在 `defaultHeaders` 之后合并）。探针（0.128.0 / 7.23.0，裸 SDK、适配器同样的 `defaultHeaders`）：`ANTHROPIC_CUSTOM_HEADERS` 里的 `anthropic-version: 1999-01-01`、`user-agent: evil`、`x-stainless-retry-count: 9`、`anthropic-beta: sneaky` 原样出去，`x-api-key: stolen`、`content-type: text/plain` 没出去；`OPENAI_CUSTOM_HEADERS` 的 `user-agent: decoy-ua`、`accept: text/html` 同样出去。旧版同理，不挡本次升级；但只按头名放行的白名单收不住它，第 7 步的做法见第 5 项末尾。
    4. SDK 保留键：0.128 的 `messages.create` 与 `countTokens` 仍是 `const { user_profile_id, workspace_id, ...body } = params`（resources/messages/messages.mjs 新旧逐字相同），beta 资源另剥一个 `betas`（Tenon 不用 beta 资源）；探针里这两个键被挪进 `anthropic-user-profile-id`、`anthropic-workspace-id` 两个头，body 里没有。集合没变，不改。非 beta 的 Messages 类型只在 `Model` 联合里加了 `'claude-opus-5-5'`；0.128 的 inline tool definitions、MCP tool-list pinning 只在 beta 资源里，不给非 beta 请求加字段。
    5. 新版实际发出的请求头（经 fakeNetwork 抓，头名小写；第 7 步的白名单按这张表定）：
       - Anthropic 线 `messages.create`：协议头 `accept: application/json`、`content-type: application/json`、`anthropic-version: 2023-06-01`；凭据头 `x-api-key`（配 key 时）或 `authorization: Bearer …`（配 token 时），只出一个；`user-agent: Anthropic/JS 0.128.0`；`x-stainless-*` 八个：`x-stainless-arch`、`x-stainless-lang`、`x-stainless-os`、`x-stainless-package-version`、`x-stainless-retry-count`（恒为 `0`）、`x-stainless-runtime`、`x-stainless-runtime-version`、`x-stainless-timeout`（秒，默认 `600`；第 7 步给 SDK 传首字节超时后跟着变）；带 beta 时加 `anthropic-beta`。现在不出、条件满足才出的：`anthropic-dangerous-direct-browser-access`（只在 `dangerouslyAllowBrowser`，Tenon 不设）、`x-stainless-helper` 与 `x-stainless-helper-method`（只在用 SDK helper 建工具或用 `messages.stream()` 时）、`anthropic-user-profile-id` 与 `anthropic-workspace-id`（对应的保留键被 encode() 拒掉）。
       - `anthropic-beta` 给两个值时怎么拼（0.128 实测，与 0.126 相同）：单次请求 `headers: { 'anthropic-beta': ['a', 'b'] }` → `a, b`（逗号加空格，`Headers.append` 拼的）；传逗号串 `'a,b'` → 原样 `a,b`；`beta.messages.create({ betas: ['a', 'b'] })` → `a,b`（`betas.toString()`），URL 加 `?beta=true`，body 里没有 `betas`；`defaultHeaders` 与单次请求里都有 `anthropic-beta` 时不合并，单次请求的整条替换（`APPEND_HEADERS` 里只有 `x-stainless-helper`）。0.127 CHANGELOG 的「join multiple anthropic-beta values with a comma and no space」只改了 `prepareRequest` 里凭据链 OAuth 那条路径（`apiKey == null` 且有 token cache 时追加 OAuth beta），Tenon 总是显式传 key 或 token，走不到；数组那种拼法照旧是 `, `。第 7 步自己拼好一个串再交给 SDK，就不受这几种拼法的差别影响。
       - openai 线（7.23）：`accept`、`content-type`、`authorization`、`user-agent: OpenAI/JS 7.23.0`，`x-stainless-*` 七个（同上，没有 `x-stainless-timeout`）；`openai-organization`、`openai-project` 钉成 null，不出。
       - 头名集合新旧相同，只有两处版本号变了。表里只有 SDK 交给 host fetch 的头；host 的 fetch 在这之后才加的传输层头（如 `host`、`content-length`）不在表里，`fetchThroughHost` 里的白名单函数也看不到它们。
       - 这张表只定头名，不够第 7 步用：按第 3 项，环境变量能改表里头的值，只查名字的白名单会放过 `anthropic-version: 1999-01-01` 这类行。第 7 步还得管值，两条路选一：在两个适配器的 `defaultHeaders` 里把协议头的值也钉住（凭据头现在就这么钉的；`x-stainless-retry-count`、`x-stainless-timeout` 每次请求都变，要另想办法），或者让白名单函数把协议头的值与 SDK、kernel 设的值对上。
  - openai 7.23 的结论：升。fetch 注入、诱饵、body 逐字节相同（`sends the encoded body byte for byte` 用例）都过；SDK 不往 body 里加东西：探针用裸 client 发 `{model, messages, stream}`，出去的字节与传入的 JSON 相同，没有默认的 `stream_options`（encode() 自己写的 `stream_options` 照旧原样出去）；头见上面第 5 项。
  - CHANGELOG 里碰到 Tenon 的条目，逐条对过装好的源码：
    - Anthropic 0.127「don't retry requests whose body is a stream or iterator」：client.mjs 新增 `isStreamBody()`，body 是流时把 `maxRetries` 压成 0。Tenon 的 body 是 JSON，`maxRetries` 本来就是 0，无影响；「stream() error mapping」各用例的「只发一次」照过。
    - Anthropic 0.127 beta 头拼接：见第 5 项。
    - Anthropic 0.127「skip formatting request details when debug logging is off」：新的 `debugLogRequestDetails()` 只在 debug 级别才格式化；Tenon 是 `logLevel: 'off'`，无影响。
    - Anthropic 0.127 exports 表：见第 1 项。
    - Anthropic 0.128「claude-opus-5-5、inline tool definitions、MCP tool-list pinning」：只有类型与 beta 资源在变；resources/messages/messages.mjs、internal/constants.mjs 新旧逐字相同，anthropic-messages.ts 注释里说的两行 `console.warn`（`MODELS_TO_WARN_WITH_THINKING_ENABLED` 仍是 claude-mythos-preview、claude-opus-4-6）照旧。internal/stainless-helper-header.mjs 新认 `tool_addition` 块里 helper 建的工具定义，Tenon 发纯 JSON，不出这个头（探针带工具的请求里也没有）。其余（tool runner、middleware、BetaMessageStream、dreams、transform-json-schema）Tenon 不用。
    - openai 7.21「preserve model choices and improve request handling」：`chat.completions.create` 把请求选项包进 Promise（`resolveResourceRequestOptions`），body、`stream`、`__security` 不变；「abort (invariant 2)」的中止用例照过。
    - openai client：`maxRetries` 改经 `_normalizeRetries()`（非负安全整数照用，其余当 2），Tenon 传 0 仍是 0，「stream() error mapping」的「只发一次」照过；logger 包了一层脱敏，debug 细节只在 `logLevel === 'debug'` 时格式化，Tenon 是 `'off'`，无影响。
    - openai 7.18「preserve header defaults」：只在新加的 `_buildWebSocketHeaders()`（WebSocket 握手），HTTP 请求头不变。其余条目是新的 API 资源（admin、safety、webhooks、Responses WebSocket 等），Tenon 不用。
  - 测试要点：旧 44 → host-independence.test.ts 四个用例；两条线新加的「never reaches the global fetch」；两条线原有的诱饵用例（anthropic-stream.test.ts 的 `DECOY_ENV` 在 :66，openai-stream.test.ts 在 :67）。旧 232 → 本条记录的五项、openai 结论与 CHANGELOG 核对。请求头白名单本身、「白名单外的头一个都出不去」的测试归第 7 步，本步只记表。
  - 没做的：本步没有要官方 key 的项，没有待办。头是经 fakeNetwork 抓的，没对真实的 `api.anthropic.com` 发过请求（第 5 项要的正是 SDK 交给 host 的那一份）。
- **2026-09-26 · 第 4 步（测试接缝与官方 key 准备）**，分支 `wt/02-step4`，不要官方 key 的部分完成（format、lint、typecheck、全部单测过；一个提交）。本步没有验收；要官方 key 的实测见下面「没做的」，第 33 步补。
  - 改了什么：`fakeNetwork(script, options?)` 只增可选的 `FakeNetworkOptions { checkRequest?, untrusted? }`，形状照 spec 01 修补 4 的代码块；`FakeNetwork` 只增 `checkFailures`、`untrustedRequests` 与 `fetchUntrusted`。`checkRequest` 在每次 `fetch` 记下请求之后、回放与任何拒绝（读不出的 body、已中止的 signal、脚本用完）之前运行，抛出的值按调用顺序进 `checkFailures`，这次 fetch 照常回放；`fetchUntrusted` 用自己的脚本、游标和请求记录，不跑 `checkRequest`，没传 `untrusted` 时先记下请求再抛错。`HostNetwork`（host/adapter.ts）与内存 host 不动，`HostNetwork.fetchUntrusted` 归第 27 步。新文件 `packages/kernel/src/testing/request-assertions.ts`，经 `@tenon-app/kernel/testing` 导出四个请求体断言，各自对应一条不变量：`assertToolPairing`（不变量 23）、`assertLastTurnIsUser`（2；openai-chat 线以 `role: 'tool'` 结尾也算 user 轮，那是工具结果的 user 轮）、`assertHeaderNamesAllowed(request, allowed)`（3；白名单由调用方传入，集合、列表或谓词，第 7 步的白名单函数可直接当谓词传）、`assertImagesInline`（10；Anthropic 的 `image` 块只许 `base64` 来源，`image_url` 只许 `data:`，搜遍整个 body，含工具结果里的图）；另导出 `requestWire`（按 URL 路径分线，`…/messages` 与 `…/chat/completions`，其余为 null）与 `RequestAssertionError`（`problems` 逐条列出，只写下标、id 与头名，不写头的值）。`assertToolPairing` 按线分：Anthropic 查每个 direct 的 `tool_use` 在紧随的 user 消息（连续的 user 消息算同一轮）里恰有一个 `tool_result`，且排在该轮第一个其他块之前；openai-chat 查每个 `tool_calls[]` 在紧随的一串 `role: 'tool'` 消息里恰有一条；两个方向都查（答不上紧前一轮调用的结果也报），同一轮重复的调用 id 也报；`server_tool_use`、`mcp_tool_use`、`caller` 不是 direct 的 `tool_use`、`type: 'mcp'` 的调用不要求结果。两个按线的断言遇到别的路径直接抛错，不放过——`checkRequest` 同时会看到搜索请求时，先按 `requestWire(request) !== null` 筛（写在模块头注释里）。
  - 不变量测试命名：测试名里写「02 不变量 N」，每个编号写全（`02 不变量 3, 02 不变量 10`，不写 `02 不变量 3、10`），第 35 步用 `grep -rnE '02 不变量 N([^0-9]|$)'` 找；约定写在 `packages/kernel/src/testing/index.ts` 文件头。上面几个断言自己的单测不带这个标记（它们证明的是断言，不是 kernel）。
  - `liveEnv()` 拆开：live 套件里 Anthropic 线分两组，互不共用 key。仿真组（「live provider · anthropic emulation」，glm-4.7-flash 走智谱 `/api/anthropic`）只转交 `ANTHROPIC_BASE_URL` 与 `ANTHROPIC_AUTH_TOKEN`（及 `TENON_MODEL`、`TENON_MAX_TOKENS`、`TENON_PROVIDER=anthropic`），不读 `ANTHROPIC_API_KEY`；token 形如官方 key（`sk-ant-` 开头）、没设 base URL、或 base URL 在 `api.anthropic.com` 时整组报错不跑，没配 token 时跳过（原来是报错）。官方组（「live provider · anthropic official」）的 key 只从进程环境的 **`TENON_LIVE_ANTHROPIC_OFFICIAL_KEY`** 读，模型用 `TENON_LIVE_ANTHROPIC_OFFICIAL_MODEL`（不设就是 anthropic 定义的第一行：`TENON_MODEL` 总是由本组设，不设时为空串，desktop 把空当未配置；运行者 shell 里导出的 `TENON_MODEL` 因此进不来）；以 `ANTHROPIC_API_KEY` 启动，不带 `ANTHROPIC_BASE_URL` 与 `ANTHROPIC_AUTH_TOKEN`，只能落到定义的默认端点 `api.anthropic.com`；没设就跳过，`.env.local` 里出现这个变量或任何 `sk-ant-` 开头的值时整组报错。两组可在同一次 `pnpm test:live` 里并存。靠构造保证：e2e 启动环境的拼装从 `launchTenon` 抽成纯函数 `appEnvironment`（`apps/desktop/e2e/helpers/app-env.ts`），对**所有** e2e 启动都不继承运行者环境里的 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、`ZHIPU_API_KEY`、`TENON_LIVE_ANTHROPIC_OFFICIAL_KEY`（与原来的 `ELECTRON_RUN_AS_NODE`），测试的凭据只经 `options.env`；拼好后若 `ANTHROPIC_API_KEY` 或 `ANTHROPIC_AUTH_TOKEN` 形如官方 key 而 `ANTHROPIC_BASE_URL` 指向别的主机，拒绝启动（报错只写变量名）。两个 Anthropic 组都改用内存机密接缝：真钥匙串里的机密先于环境变量读（apps/desktop/src/main/provider.ts 的 `readProviderInputs`），日常经设置卡存进钥匙串的官方 key 会跟着仿真组的 base URL 发出去；真钥匙串路径仍由智谱组覆盖（它选的是 zhipu，发出去的只有 zhipu 的机密）。文件头注释改写：运行方法按三组写，「WHAT THE FIRST RUNNER OWES」删去已由 01 live 记录（2026-09-22）了结的 `usageNeedsOptIn` 与智谱夹具两项，只留「官方组第一次跑时拿一条真实 Anthropic 流与手写夹具逐帧对照」。
  - 文件：`packages/kernel/src/testing/fake-network.ts`、`packages/kernel/src/testing/request-assertions.ts`（新）、`packages/kernel/src/testing/index.ts`、`packages/kernel/test/testing/fake-network.test.ts`、`packages/kernel/test/testing/request-assertions.test.ts`（新）、`apps/desktop/e2e/helpers/app-env.ts`（新）、`apps/desktop/e2e/helpers/live-env.ts`（新）、`apps/desktop/e2e/helpers/launch.ts`、`apps/desktop/e2e/live-provider.spec.ts`、`apps/desktop/test/live-env.test.ts`（新）、本文件。
  - 测试要点：「原有的 `fakeNetwork(script)` 与 `requests`、`callCount` 照旧」→ fake-network.test.ts 原有 20 个用例一字未改全过，另加「keeps the one-argument form exactly as it was」（不传选项时两个新列表为空、耗尽报错仍是 `call N`）；「`checkRequest` 抛错记进 `checkFailures`、回放照常」→ 同文件「runs checkRequest on every fetch before playback…」（529 后的重发照常回放、只记一条）与「checks calls that never reach playback too」（已中止与脚本用完的调用也检查），request-assertions.test.ts「as a checkRequest behind a real provider」用真的 `AnthropicMessagesProvider` 发一段缺结果的历史，流照常走到 `stop{end-turn}`，`checkFailures` 恰一条；`untrusted` 分开计数、没脚本时抛错 → 「replays the untrusted script with its own cursor and request log」「makes fetchUntrusted reject every call…」。`assertToolPairing` 两条线都先对编码器的真实输出（两轮、含并行两个调用与尾随文字）通过，再逐个坏形状失败：缺结果、以调用结尾、答两次、结果排在 user 文字后（同一条与下一条消息）、答不上紧前一轮、晚一轮才答、重复 id，openai-chat 另有结果排在下一条 user 之后；服务端执行的四种块不要求结果；非模型路径与没有 messages 的 body 抛错。其余三个断言各有通过与失败用例（末轮是 assistant、没有消息、Anthropic 线的 `tool` 角色；白名单外的头名逐个列出且报错里没有头的值；URL 与 file 来源的图、嵌在工具结果里的图、非 `data:` 的 `image_url`）。live-env.test.ts 11 个用例：所有启动都不继承上述变量（并核对它覆盖 `DEV_ENV_FALLBACK` 的每个变量名）、守卫拒绝与放行（官方形 key 取 `sk-ant-api03-`、`sk-ant-oat01-`、`sk-ant-admin01-` 三种，外部 base URL 含仿官方主机 `api.anthropic.com.evil.test`、`evil.test/api.anthropic.com`、`proxy.anthropic.com` 与不带 scheme 解析不了的一条）、仿真组不带官方 key（只有 `ANTHROPIC_API_KEY` 或官方 key 变量时跳过，不拿它们补 token；仿官方主机算外部端点照常跑）、官方组只带 key 不带 base URL、运行者 shell 的 `TENON_MODEL` 带不进官方组、`.env.local` 里有 key 时拒绝（按变量名，值不像官方 key 也拒；或任何变量名下的三种官方形值）、两组并存时互不见对方的 key。变异自测：kernel 两个文件 25 处、e2e 两个 helper 15 处逐一改坏，40 处里 39 处让对应用例变红；剩下一处（官方组改为也从 `.env.local` 读 key）是等价变异——文件里有 key 时先被拒绝，读不到那一步。评审另找到 11 处漏网的变异（`isOfficialBaseURL` 的四种改法、官方形前缀收窄到 `sk-ant-api` 的两处、仿真组 token 查找末尾追加 `ANTHROPIC_API_KEY` 或官方 key 变量、去掉 `.env.local` 的按变量名拒绝、openai-chat 成对一轮里夹一条孤立 tool 消息的两种改法）和一处缺陷（官方组的 `TENON_MODEL` 从运行者 shell 继承）；补上用例、修了缺陷后，这 12 处都让用例变红。另跑了 `pnpm build` 后的 smoke、chat、provider-settings 三个 e2e（10/10 过，`launchTenon` 改了环境拼装），以及 `TENON_LIVE=1 playwright test --config=playwright.live.config.ts --list`（8 个用例照常收集，没有运行）；没跑 `pnpm test:live`。
  - 没做的（都要官方 key，按 spec §模型与密钥 不试）：判账号类型（方法见第 33 步）；Anthropic 线同一 provider 换到不发工具的模型、历史有 tool_use / tool_result 时会不会 400（最好在第 10 步开工前出结论；第 10 步之后才出、又要补的按 (b)，开放问题 20）；搜索子请求的三个参数（第 28 步）；老账号的补头接缝只在判定为老账号时才建，现在不建，它的专用变量名到时在这里定；官方组第一次跑时对照 Anthropic 线的手写 SSE 夹具（01 plan.md 的 live 记录）。这些都等 Open 里「Anthropic 官方 key」那条。
- **2026-09-26 · 第 5 步（对 00 的修补落代码）**，分支 `wt/02-step5`，完成（format、lint、typecheck、全部单测 57 个文件 935 个用例、`pnpm build`、e2e 的 smoke 与 chat 8/8 过；一个提交）。验收 5 全部满足；验收 13 的 `PolicyState` 一组已在，整条等第 12、16、19 步。00 spec 正文与顶部都不动（第 1 步已加 `Amended by`）。本步没有 live 探测。
  - 改了什么：kernel 新文件 `host/policy.ts`（`PolicyState`、`TenantPolicy`、`ToolPolicyRule`、`EMPTY_POLICY`，形状照 spec 原文）与 `permission/inspector.ts`（只有 `InspectorCategory`、`FlaggedCategory`，其余声明归第 9 步）。`adapter.ts` 只增：`HostAdapter.policy` 与 `HostPolicy`、`HostFs.realpath`、`ConfirmReason` 四个值与 `CONFIRM_FACT_KEYS` 四行（00 的五行不动，`default` 不加键）、`ConfirmRequest.reversibility` / `target`（必填）与 `Reversibility`、`ConfirmTarget`；文件头注释补一句「`policy` 是第九个成员」。kernel 入口导出这些类型与 `EMPTY_POLICY`。内存 host：`MemoryHostOptions.policy`（缺省 `{ status: 'current', version: 'empty', snapshot: EMPTY_POLICY }`），`MemoryHost` 只增 `setPolicy`（同步通知，按订阅次数计，同一函数订阅两次算两个；通知途中被前一个取消的不再回调）与 `symlink`；`MemoryFs` 改为逐段查找、跟随链接，`readFile`、`writeFile`、`stat`、`readdir`、`mkdirp`、`realpath` 都照 node 在真实磁盘上的行为（先在本机实测过一遍，见测试要点），错误对象带 `code`。desktop：`DesktopFs.realpath` 用 `fs.promises.realpath`（原生），ENOENT / ENOTDIR 时补一次 `lstat`，`lstat` 也报这两种才返回 null，否则抛原错误；新文件 `host/policy.ts` 的 `EmptyPolicy`（`current()` 恒为空策略，`subscribe` 永不回调），`createDesktopHost` 带上它。contracts：新文件 `src/policy.ts` 的 `policyStateSchema`（`satisfies z.ZodType<PolicyState>`；可选键用 `exactOptional`，因为 kernel 开着 `exactOptionalPropertyTypes`，`optional()` 绑不上；`tools` 用 `.readonly()` 数组）；`ipc/confirm.ts` 的 `confirmReasonSchema` 加四个值，新导出 `flaggedCategorySchema`、`reversibilitySchema`、`confirmTargetSchema`，`confirmRequestObject` 加两个必填成员，`requiredFactKeys` 不改，`checkRequiredFacts` 之外加 flagged 的 category 检查与单向约束检查，`confirmRequestEventPayloadSchema` 跑同样三项、两个新成员照常下发。
  - 文件：`packages/kernel/src/host/policy.ts`（新）、`packages/kernel/src/permission/inspector.ts`（新）、`packages/kernel/src/host/adapter.ts`、`packages/kernel/src/host/memory.ts`、`packages/kernel/src/index.ts`、`packages/kernel/test/host/memory.test.ts`、`apps/desktop/src/main/host/policy.ts`（新）、`apps/desktop/src/main/host/fs.ts`、`apps/desktop/src/main/host/index.ts`、`apps/desktop/test/host.test.ts`、`packages/contracts/src/policy.ts`（新）、`packages/contracts/src/ipc/confirm.ts`、`packages/contracts/src/index.ts`、`packages/contracts/test/confirm.test.ts`、`packages/contracts/test/policy.test.ts`（新）、本文件。
  - spec 没写、本步自己取的（都不改形状）：导出名 `EmptyPolicy`、`PolicyStateContract`、`reversibilitySchema`、`confirmTargetSchema`；`confirmTargetSchema` 各字符串字段要求非空（空串会让「对象」一行为空，与 facts 的空串即缺槽同理），路径是否绝对不在 contracts 查（contracts 不带 `AbsolutePath` 品牌，kernel 构造时已检查）；policy schema 的字符串字段只限类型、不加长度约束；`MemoryHost.symlink` 在目录项已存在时抛 EEXIST、上级目录不存在或 target 为空时抛 ENOENT（照 node）。`MemoryFs` 另有两处照 node 改了既有行为：`.`、`..` 按已到达的真实目录解析（原来当字面键，相对链接目标要靠它）；对目录 `readFile` 报 EISDIR（原来是 ENOENT，对照用例发现的）。两处以前都没有测试或调用方依赖。
  - 测试要点：
    - 旧 92 → memory.test.ts「MemoryHost policy」：缺 `policy` 的 host 赋给 `HostAdapter` 时 `@ts-expect-error`（把 `policy` 改成可选，typecheck 变红）；内存 host 默认空策略、可注入；desktop 与内存 host 都过 `pnpm typecheck`。host.test.ts「the desktop policy」：`EmptyPolicy.current()` 等于空策略、`snapshot` 就是 `EMPTY_POLICY`、通过 `policyStateSchema`；`createDesktopHost`（临时 userData 目录）的 `policy` 就是它。policy.test.ts：三种 status 都通过，未知 status、缺字段的 status 被拒。
    - 旧 94 → confirm.test.ts「the reasons spec 02 adds」：`confirmReasonSchema` 的取值集合等于 `CONFIRM_FACT_KEYS` 的键集合（9 个）；四个新原因各去掉一个必填键共 6 种，错误路径恰为那个键；原有五个原因在四种 kind 下的 `requiredFactKeys` 与阶段 0 相同；`flagged` 的 category 为 `exfil` 时失败、错误路径 `facts.category`，`exfiltration`、`inspector-failed` 通过，别的原因带 `category` 不查。
    - 旧 95 → confirm.test.ts「reversibility and target」：缺 `reversibility`、缺 `target` 各自被拒且路径就是那个成员；「02 不变量 22」两个用例：原因 `irreversible` 时其余四个可逆性值都被拒、`irreversible` 通过；原因 `command`、可逆性 `irreversible` 通过；另有未知可逆性、未知 `type` 的 target、空字段的 target 被拒（第五种 `tool` 的 `serverId`、`toolName` 为空串各自失败、路径就是那个字段），五种 target 各通过一次（第五种按开放问题 15 的答复，owner 2026-09-26）。不变量 22 其余各句（可逆性只由 host 和策略给出、命令永不判 `read-only` 等）在第 11、22 步。
    - realpath 悬空链接回归 → host.test.ts「DesktopFs.realpath」在真实临时目录上复现 `ws/evil → ../outside/new.txt`：node 的 `realpath` 报 ENOENT、`lstat` 看得到链接，`DesktopFs.realpath` 抛 ENOENT（不返回 null）、`stat` 为 null，再对它 `writeFile` 就在 `outside/` 下建出 `new.txt`；另断言不存在的路径、多层不存在、普通文件下的路径（ENOTDIR）返回 null，链接环抛 ELOOP，链接与 macOS 临时目录的 `/var` 链接都解析成真实路径。内存 host 同一组在 memory.test.ts「MemoryHost symbolic links」，不碰磁盘，含目标目录也不存在的悬空链接。这些用例不带「02 不变量 21」标记：不变量 21 的工作区判定（`locatePath`）在第 11 步，标记留给那里，免得第 35 步按编号 grep 时把它算成已覆盖。
    - MemoryFs 跟随链接 → memory.test.ts 同一 describe：对悬空链接 `writeFile` 在目标处建文件、`stat` 为 null；链接环（两节点环、自环、环下的子路径）上 `realpath`、`stat`、`readFile`、`writeFile`、`mkdirp` 都抛 ELOOP；相对、绝对、链到链、`..` 跟在链接后面的解析；经目录链接读、列、写、建多层目录；`mkdirp` 不替悬空链接建目标；`symlink` 拒绝已有目录项与缺上级目录。另有 host.test.ts「follows links in the memory host the way it does on disk」：同样 8 条链接、同样顺序的 46 次调用（`realpath`、`stat`、`readFile`、`mkdirp`、`writeFile`、`readdir`）分别在真实磁盘与内存 host 上跑，结果逐条相等（根路径换成占位，目录的 size 不比），再抽查几条防「一起错」。写之前先在本机用 node 实测了这些行为（探针不入库）。
    - `setPolicy` 与订阅 → memory.test.ts：替换 `current()` 并在返回前通知全部订阅者；取消函数调用后不再回调、调两次无害；desktop 的 `subscribe` 订阅后过一个事件循环仍没有回调。
    - 三处既有测试 → contracts/test/confirm.test.ts 全部请求带上两个新成员（`irreversible` 的两条改为可逆性 `irreversible`）；desktop/test/host.test.ts:34-55 与 kernel/test/host/memory.test.ts:89 的请求补上 `reversibility`、`target`（加成员后 typecheck 恰在后两处报错，全仓没有别的实现方或调用方要补，与 spec §读法与同改清单 一致）；`confirmRequestEventPayloadSchema` 带两个新成员 parse 通过、输出里两个成员都在、`redacted` 照样剥掉，并单独验证它也跑单向约束与 category 检查。
    - 旧 237（PolicyState 一组）→ policy.test.ts 的两条类型断言（contract → kernel、kernel → contract）加 `policy.ts` 里的 `satisfies`；另断言 `exactOptional` 的效果（键可缺、不能显式给 `undefined`）、`release-irreversible` 必须带 `toolName`、`disableAutoMode` 只收字面 `true`。confirm.test.ts 另加三条单向类型断言：kernel 的 `Reversibility`、`ConfirmReason`、`ConfirmTarget`（整形，contracts 那边不带品牌）都能赋给 contracts，`ConfirmTarget` 的 `type` 集合两向相等。
  - 变异自测：37 处逐一改坏生产代码（内存 host 的查找、跟随、`..`、环检测、stat 的吞错、readdir 列链接、mkdirp、symlink、订阅通知与取消的四种改法、缺省与注入的策略；`HostAdapter.policy` 改可选；desktop 的 lstat 回落两种改法、`EmptyPolicy` 两种；contracts 的原因、category、单向约束去掉与反向、两个新成员改可选、target 空串、多一个 category、少一个 target 形态、policy schema 的五种改法），36 处当即变红。剩下一处（下发 schema 只跑必填键检查）没被抓到，原因是那条用例本身还缺一个必填键；改成三项检查各自单独失败后也变红，现在 37/37。环检测整条去掉会死循环、测不出红，没列进去。
  - 评审与修正（2026-09-26）：多 agent 工作流跑到一半撞上账号每周用量上限，只跑完 spec 与安全两个视角，突变视角没跑、核查没跑，下面各条由实现者本人复核后改：
    - major（两个视角各自独立发现）：`DesktopFs.realpath` 对以 `/` 或 `/.` 结尾、经悬空链接的路径返回 null（带尾部分隔符时 `lstat` 也跟随链接），同一路径 `mkdirp` 会建到工作区外；改为先去掉尾部分隔符与 `/.`（保留根）再 `lstat`。对照用例加 `ws/evil/`、`ws/evil/.` 两条（两边都抛 ENOENT）；把回落改回 `lstat(path)`，对照用例当即变红。
    - `MemoryFs.readdir` 对文件（或指向文件的链接）报 ENOENT，node 报 ENOTDIR；照 node 改，对照用例加 `readdir ws/tofile`、`readdir outside/f.txt`。
    - 类型断言补精确相等：`PolicyState` 各 status、`TenantPolicy`、每种 `ToolPolicyRule`，以及每种 `ConfirmTarget` 的键集合两边相同（`Extends` 两向都过时漏掉一侧多出的可选键，IpcConfirm 会把它静默剥掉）；`FlaggedCategory` 补 kernel → contracts 一向。
    - 三个 realpath 用例去掉「02 不变量 21」标记（见上）。
    - 同一次修改按开放问题 15 的答复加第五种 `ConfirmTarget` `{ type: 'tool'; serverId; toolName }`，kernel 类型与 contracts schema 一起加。
  - 暂定与待定：`unavailable` 读作拒绝一切工具（开放问题 11，已确认），本步只有状态本身，开表排除与第 1 层拦下在第 11 步（旧 93）。`HostFs.realpath` 的主机层行为这一步已由对照用例覆盖，第 11 步旧 160 的 desktop 与内存 host「结果相同」可直接作回归，大小写取磁盘写法那条仍在第 11 步。
  - 没做的：没有要 owner 做的事，没有等后面步骤的本步测试要点。
- **2026-09-26 · 第 6 步（Provider 思考与保真）**，分支 `wt/02-step6-7` → `feat/02-seg1`，代码与测试完成（format、lint、typecheck、全部单测 59 个文件 943 个用例过；一个提交 `ee2781a`）。**独立评审待补**：实现 agent 做到一半撞上账号每周用量上限（2026-09-30 20:00 重置），由本会话接手收尾，评审三视角（spec、突变、线协议）没跑，① 的 PR 合并前补跑。
  - 改了什么：`ModelInfo` 只增 `thinkingSpec`、`purposeKey` 与 `listing`（后者按开放问题 16 的答复，01 修补 2）；`ThinkingSpec`；`ProviderRequest` 只增 `effort`、`display`、`dropThinkingBefore`；`ContentBlock` 只增 `vendor` 块，四种已知块只增 `vendorFields`；`StreamEvent` 只增 `vendor-block`、`vendor-fields`、`response-model`；`ThinkingDecision.reason` 只增 `server-executed`、`compacted`。守卫加第 0 条（`dropThinkingBefore` 以下记 `drop / compacted`）与 `decideVendorBlock()`（`never` 一律不发，规则 1、2 照旧，其余原样发回）。两条线：保留键 Anthropic 加 `output_config`、`cache_control`，OpenAI 线加 `reasoning_effort`；共用的 effort / display 本地拒绝、`samplingDefaultsOnly`、末轮须为 user（排在 01 已有检查之后）；Anthropic 线思考四分支（budget / adaptive / adaptive-gated / always-on）与 `output_config.effort`，display 只在思考开着时写；OpenAI 线只取 effort-only、`reasoning_effort` 由编码器写；`thinkingEffortSupport()` 按行答。解码：Anthropic 未知块与服务端调用块（`server_tool_use`、`mcp_tool_use`、`caller` 非 direct 的 `tool_use`、`*_tool_result`）存成 `vendor-block`，已知块的未知字段存成 `vendor-fields`，`message_start` 的模型名报一次 `response-model`；OpenAI 线 `tool_calls[type=mcp]` 在类型位上识别、存成 `never`（01 修补 9 (t)）。attempt 事实写 `encoder`（`wire`、`version: 1`、`sdk`）、`modelWireHash`（`WIRE_MODEL_FIELDS`，wire/shared.ts）与 `responseModelId`；`assemblyRef`、`compaction`、`model_selected` 的 `capabilitySource` / `endpointOrigin` 只声明类型，写入方在第 10、19 步。模型行：Anthropic 五行的 `thinkingSpec`（Sonnet 5 adaptive、Opus 5.5 always-on 默认 medium、Opus 5 adaptive-gated `disableMaxEffort: 'high'`、Haiku 4.5 budget、Fable 5.1 always-on；effort 五档 low 到 max 含 xhigh；按 2026-09-26 读的厂商页核过），智谱 5.3 系三行 effort-only low / high / max、不声明默认档，glm-4.6 不声明。desktop 的 `session.latest`、`session.messages` 在出主进程前剥掉 `vendor` 块与 `vendorFields`（原样块取乙，contracts 不变）。
  - 测试要点：旧 98 → thinking-shapes.test.ts「rows with no thinkingSpec encode exactly as 01 did」；旧 45、旧 99 → 同文件「the Anthropic wire’s four thinking branches」；旧 100、旧 46 → 「the OpenAI-compatible wire’s effort-only rule」；旧 88 → definitions.test.ts 的三条行数据用例；旧 43、旧 101 → vendor-blocks.test.ts 前两组，另有 desktop session-projection.test.ts（剥掉原样块后通过 `messageRowSchema`，只剩原样块的行留空 content；把剥离改掉两条都变红）；旧 112、旧 42 → vendor-blocks.test.ts「the attempt says which encoder and which model fields」（含 Proxy 断言 encode() 只读 `WIRE_MODEL_FIELDS`）；openai-chat `tool_calls[type=mcp]` → openai-stream.test.ts「OpenAIChatProvider vendor blocks」；02 不变量 1、2 → thinking-shapes.test.ts 同名两组；01 编码测试里以 assistant 轮结尾、断言成功的用例已补尾部 user 轮。
  - 等后面步骤的：验收 7 的复算 promptHash 与 02 不变量 33 要第 10 步的组装清单（`view/assembled`、`assemblyRef`），整条在第 10 步勾；验收 6 的首行调序在第 33 步。

- **2026-09-26 · 第 7 步（出网与错误）**，分支 `wt/02-step7` → `feat/02-seg1`，完成（format、lint、typecheck、全部单测过；一个提交 `3cb1249`）。**独立评审待补**（本会话直接写，撞上用量上限时没跑三视角，① 的 PR 合并前补跑）。验收 8 满足（A5 实测记录见下）；验收 9 的结束码与 `tool-outcome` 部分在第 13、14 步。
  - 改了什么：`create()` 的 clock 为 `Pick<HostClock, 'now' | 'setTimeout'>`，desktop 两处调用与测试替身同改，「只给读数」的注释改写；transport.ts 导出 `ANTHROPIC_OFFICIAL_HOST`、`idleMsFor`（官方 180 000、其他 300 000）、`firstByteTimeoutMs`（180 000 + ceil(bodyBytes / 32 768) × 1000）、`StreamIdleTimeoutError`、字节级 `IdleWatchdog`（`fetchThroughHost` 第四个参数，包住响应体，读完或取消时撤掉定时器）与请求头白名单 `allowedRequestInit`（两条线各一张 `ALLOWED_HEADERS`，协议头的值钉死：Anthropic `accept`、`anthropic-version: 2023-06-01`、`user-agent: Anthropic/JS <SDK 版本>`，凭据头取传入值，`x-stainless-*` 整组放行）；`SendContext.firstByteTimeout`；`ProviderErrorCode` 只增 `quota-exhausted`、`account-config`，`error.timeout` / `resetAt`；Anthropic 两种花费上限归 `quota-exhausted`（429 的 `resetAt` 为下月 1 日 00:00 UTC），智谱 1113、1308–1311、1313–1321 归 `quota-exhausted`，1302、1305 仍可重试；`ProviderDefinition.finishReasons` 与智谱两个映射（重定义已知值时构造就拒）；Anthropic 行 `supportsCacheControl` 为真时 body 顶层写 `cache_control: { type: 'ephemeral' }`；contracts 的 `chat.event` 只增 `thinking-delta`、`tool-call`、`attempt-discarded`；desktop chat.ts 的 `ERROR_CODE` 补两行、都为 `unknown`。
  - 测试要点：旧 48、103、102、104、47、105 → kernel `provider/wire/network-seams.test.ts`（16 个用例，假时钟）；旧 106 本步部分 → contracts `chat-event.test.ts` 与 desktop chat.test.ts 的 quota 用例；clock 的 `setTimeout` 漏传时 typecheck 失败 → types.test.ts。01 已有的 Anthropic body、1113、`x-decoy` 头用例按新行为改写。
  - 实测 A5（2026-09-26，owner 的智谱 key，探针脚本与原始输出不入库；长输出两行用 glm-5.3、max_tokens 16 000，工具两行用 glm-5.3-flash、max_tokens 32 000、思考开）：

    | 线 | 场景 | 首字节 | 块间最长间隔 | 总时长 |
    |---|---|---|---|---|
    | OpenAI 线 `/paas/v4` | 长思考长输出（`reasoning_effort: max`） | 775 ms | 1 120 ms | 230 s |
    | `/api/anthropic` | 同一道题，不带 effort | 920 ms | 409 ms | 279 s |
    | OpenAI 线 | 约 2 万 token 参数的工具调用，`tool_stream: false` | 6.7 s | 72 256 ms | 410 s |
    | OpenAI 线 | 同上，`tool_stream: true` | 5.8 s | 643 ms | 385 s |

    最坏的 72 秒远低于 300 秒，两条线的阈值都不改，spec 不动。`tool_stream` 关着时参数整块憋到最后才下发，是最长间隔的来源；模型表各行已带 `tool_stream: true`（裁决 A12）。第 2 步记下的 glm-5.3 `500 code 1234` 按现表读成可重试的 `server`，本步不改。
  - 等后面步骤的：官方端点的 ping 间隔在第 33 步；1308、1310 的 `resetAt` 等报文原文（Open）；`done.endReason` 与 18 个结束码键在第 13 步，`tool-outcome` 在第 14 步。

- **2026-09-26 · 第 8 步（Tape 修补与新名字）**，分支 `wt/02-step8` → `feat/02-seg1`，完成（format、lint 含 `tape:check`、typecheck、全部单测 62 个文件 1051 个用例过；一个提交 `7aa3b5d`）。**独立评审待补**（同第 6 步：实现 agent 撞上用量上限时留下一份能编过、能跑过的草稿，本会话接手；评审三视角没跑，① 的 PR 合并前补跑）。
  - 接手时做的：草稿是在第 5 步合进来之前写的，rebase 到 `feat/02-seg1` 时 `host/adapter.ts` 的 `Reversibility` / `ConfirmTarget` 与 `permission/inspector.ts` 冲突，都取第 5 步的写法（五种形态），`inspector.ts` 保留第 5 步的两个类别并加上本步的 `InspectorFinding`，kernel 入口去掉重复导出。按开放问题第一到六轮的答复补声明：`ClosureSource` 只增 `invalid-input`、`timed-out`；`RunEndReason` 只增 `time-limit`；名字总表加 `message/environment`（slice / kind message，身份 message、messageId、0）与 `EnvironmentPayload`，重放把它和 `message/continuation` 一起读成 user 轮，投影不产行；`ToolResultPayload` 只增 `question?: AskAnswerRecord`；`HASH_VER` 注释写上 B6 的规则（升 `hash_ver` 必同时升 schema 版本）。补了两条测试（重放按顺序读出两种 user 轮，把 `message/environment` 从折叠里去掉就变红；投影对它不产行），修了草稿里五处 lint。
  - 草稿已做的（逐项对过 plan 第 8 步交付物）：§载荷 引用的类型按 spec 原文只声明（`loop/closure.ts`、`loop/terminal.ts`、`loop/subagent.ts`、`loop/spill.ts`、`permission/decide.ts`、`permission/record.ts`、`permission/inspector.ts`）；`TapeSlice` 只增 `tool`、`view`、`compaction`，02 的名字按总表登记；载荷类型与 `TapePayloadByName`；`REPLAY_KINDS` 只增 `tool_call`、`tool_result`；撤回即终局与 `TapeMessageRetractedError`；`TapeClosedError`；`readBySource` 的 `fromEntryId`；`resetSession` 的 `carry`；待批投影表（含 `wait_kind`）、两个 store、`listPendingApprovals`、`PROJECTION_VERSION` 为 2、第 2 号迁移两份 DDL 与 `MIGRATIONS`；`check-tape-schema` 按迁移号锚定。
  - 测试要点：旧 58、59 / 113、60、110、111、115、116、117、118、123 与 02 不变量 32 → `testing/tape-conformance.ts` 的 spec 02 各组（内存与 SQLite 两个 store 各跑一遍）；旧 61 → scripts/check-tape-schema.test.mjs「the ladder is anchored by migration number」；旧 114 → names.test.ts 三组（按总表的 slice、kind、身份列写入，错一项拒，未声明的兄弟名拒，源码里没有写 `tool/result_marked` 的调用）；desktop 的 sqlite-store.test.ts 另有迁移梯子与 v1 → v2 升级、租户在迁移前比对、关闭后每个方法都抛 `TapeClosedError`。
  - 等后面步骤的：验收 12 的挂靠、同批原子性与 rejudge 在第 15 步补齐，选模型的 n 在第 19 步；重放里工具块的排列与隐藏撤回消息名下的 tool/、execution/ 事实在第 14 步。

- **2026-09-26 · 第 9 步（所有权骨架）**，分支 `wt/02-step9` → `feat/02-seg1`，完成（format、lint、typecheck、全部单测 65 个文件 1082 个用例、`pnpm build`、e2e 17/17 过；一个提交 `f60eb84`）。验收 13 的本步部分满足（判决摘要、待批行、会话选择的互赋在第 12、16、19 步）。**独立评审待补**（用量上限期间本会话直接写，① 的 PR 合并前补跑三视角）。
  - 改了什么（kernel）：按 §主进程与 kernel 的循环接口 原文声明 `loop/ports.ts`（`CapabilitySource`、`ModelChoice`、`RunConnector`、`RunAssembly`、`McpToolSource`、`LoopPorts`、`RunLease`、`QueuedMessage`、`RunOrigin`、`RunAbortCause`）、`loop/events.ts`（`SessionEvent`、`ToolOutcomeView`，含可选的 `question`、`handoff`）、`loop/waiting.ts`（`AnswerCommand`）、`permission/inspector.ts` 补 `AskOpinion` / `DenyOpinion` / `InspectorRegistration` / `INSPECTOR_TIMEOUT_MS`、`permission/session-view.ts`（`InspectedCall`、`BeforeCallInput`、`SessionView`、`AfterResultInput`、`ResultMarker`）、`tools/registry.ts`（`BUILTIN_SERVER_ID`、`ToolTableItem`）、`tools/search/types.ts`、`tools/builtin/bash.ts`（`CommandShell`）、`session/draft.ts`（`SessionDraft` 占位与上限 16，kernel 内部、不导出）。`SessionServiceOptions.host` 改为完整 `HostAdapter`，只增 `inspectors`、`connector`、`protectedFiles`、`onUnansweredCall`、`log`；带 `afterResult` 或 id 重复的 inspector 构造即抛错。删 `runRequest`、`RunRequestQuery`、`RunResult`（连同只为它存在的 `UserTurn` 导出），请求体挪进 `loop/run.ts`（一个请求、不带 system 与 tools、照阶段 1 落盘，回复停在 tool-use 就结束本轮）。`loop/mailbox.ts`：每个根会话一个串行点、一份活租约；入口在第一个 await 之前且根会话无活租约、mailbox 为空时才 begin；租约在还没开 Run 的一方手里时 mailbox 除停止外只跑它；`send` 的新一轮先预建（`resolveChoice` → `assemble` → `provider()`，与租约的 signal 赛跑，迟到的结果丢掉），缺 key 什么都不写并发 `run-ended{ recorded: false, errorCode: 'auth' }`，`needsConfirm` 入队记 held、发 `queue-held`，登记之后 append 之前被中止按原因返回 `not-sent`；会话不存在时 `session/start` 与 `message/user`、`run_started`、`session/model_selected` 同批（取代 desktop 的 `ensureSession`），pin 仍是这一批的最大 entryId（`model_selected` 排最后）；Run 回 mailbox 写终态、先 `finish` 再发 `run-ended`；`stop` 有活租约就 `abort('user-stop')`，否则进 mailbox 再查一次。`continueRun`、`answer`、`resume`、`recover` 已声明，这一步都是「没有可做的」（`not-available` / `not-found` / `none` / 空列表），绑定前一律 `refused`。`@tenon-app/kernel/testing` 导出 `createTestLoopPorts`（脚本化 connector、同一份内存队列、记录型租约——第二次 begin 抛错、事件记录器；日期、locale、shell 可设）与 `createTestConnector`。
  - 改了什么（desktop）：`run-assembly.ts` 由 `resolveChatProvider` 拆出，实现 `RunConnector`（`resolveChoice` 不读密钥，只答五层的 ③④⑤；`assemble` 读密钥、建 provider，配置问题留给 `provider()` 抛；Ollama 范围规则 `toolsWithheld` 只写在这里），`provider.ts` 删 `resolveChatProvider`；`run-events.ts`（`SessionEvent` → `chat.event`，只转根会话，`ERROR_CODE` / `STOP_REASON` 两表原样挪来，`run-started` 交给 RunRegistry）；`queue.ts`（`LoopPorts.queue` 四个方法的内存实现）；chat.ts 的 `RunRegistry` 取代 `inFlight`（`begin` / `running` / `abort` / `settled` / `beginShutdown`，另有 desktop 内部的 `noteRunStarted`、`snapshot`；窗口销毁或主框架换文档时以 `close-window` 中止）、`createDesktopLoop`（`locale`、`localDate` 按本机时区、`commandShell` 占位 `/bin/sh` 与空环境）、`chat.send` / `chat.stop` 改转 kernel；第 17 步之前根会话有活租约（含已中止、在收尾的）时仍回 `ALREADY_STREAMING`，kernel 返回 `queued` / `held` 时撤下这一项、同样拒收。index.ts 传 `inspectors: []`、`connector`、`protectedFiles: []` 并在注册路由前 `bindLoop`。
  - 测试要点：旧 236 → kernel host-independence.test.ts 两例（全 src 不 import contracts、railguard、DNS 或 socket 模块；`loop/`、`tools/`、`permission/` 里没有 `'ollama'` 字面量；两处突变都变红）；旧 237 本步无新增（`PolicyState` 在第 5 步）；旧 238、旧 225 → service.test.ts「refuses the shapes spec 02 removed, at compile time」（缺三个成员、只给 clock、`runRequest`、`send` 带 system 或 tools、导入 `RunRequestQuery` / `RunResult`，都是 `@ts-expect-error`）与「refuses every loop command before bindLoop and writes nothing」（含再调 `bindLoop` 抛错）；两个会话各跑一个 Run → conformance「two sessions running at once leave the tape consistent」（内存与 SQLite 两个 store，tape-conformance 原「同一会话两个并发 Run」按 01 修补 9 (v) 改写）；同一根会话连发两次 → kernel test/loop/mailbox.test.ts 第一例（第二条在预建中到达、入队，只有一个 `run_started`，记录型租约只 begin 一次）。另加：轮到时按当时状态判定（前一条缺 key 没开出，后一条自己开新一轮）、流中来的消息入队且停止后到的记 urgent、`finish` 早于 `run-ended`、缺 key / 预建中停止 / 预建中关窗 / 间接切公网 / 关机拒绝都什么都不写；desktop run-loop.test.ts（RunRegistry、queue、run-events 映射、`queued` 时撤下）与 run-assembly.test.ts（原 provider.test.ts 的 `resolveChatProvider` 组改走 connector，另加 `provider()` 才抛配置错误、只对 Ollama 不带工具、origin、capabilitySource）。conformance 的重编码不带 `SCRIPT_SYSTEM` / `SCRIPT_TOOL`，`systemHash` 断言改为本 Run 实际发出的（无 system），definitions.test 的 `TURN_SHAPE` 加 `run_started`。
  - 突变核对：去掉「持租约一方没开 Run 时只跑它」一条，mailbox.test 两例变红（先写的一例单独抓不到它，因此补了「轮到时按当时状态判定」）；把 `finish` 挪到 `run-ended` 之后，一例变红。自查时发现并修掉一个真问题：预建因非配置原因失败时租约在任务之外 finish、没人再推 mailbox，排在后面的命令会一直等；补了测试（先红后绿）。
  - 与 plan 文字不同的：plan 写 `InspectedCall` 一族在 permission/inspector，spec 的代码块写在 `permission/session-view.ts`，照 spec。`ProviderInvalidArgumentError`（base URL 不可用）在预建里同样按配置问题处理，`not-sent{ config-missing }`、`run-ended.errorCode` 为 `invalid-request`，界面仍是阶段 1 的 `provider` 失败卡（spec 只点名了 `ProviderConfigMissingError`，暂定）。
  - 等后面步骤的：`run-ended.reason` 暂由 `loop/run.ts` 按分流表里单次请求走得到的行算，第 13 步随 `run_terminal` 与整张表挪到循环里；`connector.endpointOrigin` 暂答最近一次 assemble 的 origin、否则定义的默认地址，第 15 步第一次用到时复核；`send({ queuedId })` 返回 `not-found`、`urgent` 不处理、held 只记不放（第 17、19 步）；`user-message`、`tool-outcome`、`queue-held` 不进 chat.event（第 17、14 步），`thinking-delta` 已转但渲染端还不显示（第 20 步）；`run.state` 推送在第 20 步；`createTestSessionService` 与 `TestToolRegistry` 随第一个执行工具的步骤。

- **2026-09-26 · 第 10 步（工具注册表与工具表冻结）**，分支 `wt/02-step10` → `feat/02-seg1`，完成（format、lint、typecheck、全部单测 72 个文件 1123 个用例、`pnpm build`、e2e 17/17 过；代码一个提交 `597fd64`）。验收 25、26、27 与不变量 6 的本步部分满足，要派发与收口的部分见下面「等后面步骤的」。**独立评审待补**（同第 9 步）。
  - 改了什么：`prompts/index.ts` 骨架（`fill()`；`MODEL_NOTES` 按 spec 形状，未写的成员可选、`closure` 只有本步写的四格：`policy`、`user-disabled` 用 spec 原句，`invalid-input`、`tool-unavailable` 的 not-run 与 `schemaUnusable` 本步定稿）；`tools/builtin/` 十个模块（schema 只收参数表那一列、`additionalProperties: false`、不写 `$schema`，描述 Tenon 自写，Edit 写明不含 Read 的行号前缀，WebFetch、WebSearch 写明与 Claude Code 的差别，Bash `timeout` 带 `maximum: 600000`，AskUserQuestion 的 header `maxLength: 12`；effect 按参数表，Agent 暂定 `external`；三条附加检查的固定英文放在各自模块）；`tools/validate.ts`（`CfWorkerJsonSchemaValidator`，内置与连接器共用，构造或调用抛错即 `tool-unavailable` + `schemaUnusable`）；`tools/registry.ts` 的命名规则 `mcpToolName`、开表断言、`TOOLS_PER_REQUEST`（智谱 128）、`builtinCandidates` 与 `PRODUCT_BUILTINS`（产品这时为空，各工具随执行器那一步进）；`tools/mcp-source.ts`（只读 `_meta["anthropic/requiresUserInteraction"]`，严格等于 JSON true）；`tools/table.ts`（`FrozenToolTable`、按五个排除码的顺序每个工具只记一个、按映射名码元升序、内置工具不裁、`view/content(tool_spec)` + `view/tool_table` 的写法与从 Tape 重建）；`permission/decide.ts` 补第 1、3 层的读法（`policyDeniesTool`、`userDisablesTool`，开表排除与第 11 步的冻结后拦截共用）；`loop/run.ts` 的组装：每个 Run 开始时读一次本会话的 view 事实，本 provider 本代有表就重建、没有就开表，按模型带不带工具与 `toolsWithheld` 决定 `sent`，由带转不带的第一次写 `view/tools_withheld`，`view/content(model_info)`、表、`view/assembled` 在 `encode()` 之后、`stream()` 之前经 mailbox 同批写入，attempt 带 `assemblyRef`；`@tenon-app/kernel/testing` 导出 `createTestSessionService` 与 `TestToolRegistry`（十个内置名都进候选，另可注入第 3 层读数）。
  - 自查时发现并修掉的：从 Tape 重建的表，spec 的键按规范顺序回来，开表那次请求却按书写顺序发，两次的 tools 哈希相同、字节不同（A→B→A 的用例抓到）；开表时就把 spec 换成规范形式，第一次请求起字节就一致。
  - 测试要点：旧 139 → test/loop/tool-table.test.ts（对话形态 = AskUserQuestion、Read、WebFetch，有搜索后端才有 WebSearch，没有时 `no-search-backend` 记进 excluded；产品入口这时 tools 为空、表照开）；任务形态的十个在 test/tools/builtin.test.ts 的候选集用例（`session/profile_set` 在第 18 步）；旧 140、旧 147 → builtin.test.ts；旧 141 与连接器校验 → test/tools/validate.test.ts（判定结论；12 个 emoji 的 header 过、13 个不过）与 test/mcp/everything-table.test.ts（Everything 每个 schema 都能构造校验器，echo 缺 message 为 `invalid-input`）；旧 55、旧 144 → test/tools/table.test.ts（后缀、`a.b` 与 `a_b`、`a`/`b__c` 与 `a__b`/`c` 撞名断言失败、130 个工具时智谱 128 个且内置全在、Anthropic 不裁）；旧 35、旧 148、旧 149 的 tools 一半、旧 150、旧 151 的开表一半、旧 145 的冻结一半、02 不变量 6 → tool-table.test.ts（`assertToolHashes` 逐个 attempt 按本线编码核 `toolDefinitionsHash` 与 `tools_withheld`，用例含 A→B→A 与同一 provider 带 / 不带工具来回切）；旧 32 的前缀一半 → 同文件两条线各一组；旧 24、旧 146 与 `_meta` 端到端 → test/mcp/fixture-server.test.ts（自写的 tools-server.mjs 夹具）。
  - 实测（2026-09-26，owner 的智谱 key，写回 spec §不带 tools 的请求与冻结后的变化）：历史里有工具调用与结果、请求不带 tools，glm-5.3 与 glm-5.3-flashx 在 `/paas/v4`、`/api/anthropic` 都返回 200 并正常作答；本机没有 Ollama，未测。顺带：这两个模型上 `thinking: { type: 'disabled' }` 回 `400 1210`（「该模型始终思考，不支持关闭思考」），Tenon 不发这个参数，不影响。
  - 厂商事实更正（写回 spec，记 Revisions）：Tenon 的 `Client` 按 SDK 默认只协商 2025 代（`versionNegotiation` 缺省 `legacy`），2026-07-28 的 `input_required` 协商不到；服务端硬发时 `callTool` 抛 `SdkError`（`INVALID_RESULT`），不是 spec 原写的 `CapabilityNotSupported`（那是协商到新一代时的路径），行为不变。
  - 等后面步骤的（都要派发或收口，本步只测到判定结论与请求里的定义）：参数不合法、连接器 schema 用不了、冻结后被禁、代码里找不到的冻结工具这几种调用写成什么（not-run / blocked、判决与回执、不计机器拒绝）在第 13、14 步；`interaction-required` 的判定（旧 50、旧 145 的出卡一半）在第 11、15 步；Everything 一次调用走完审批与 Tape 在第 15 步；旧 32 的改界面语言、跨 Run 批准、插话三格在第 15、17、18 步；旧 151 的语言部分在第 18 步；elicitation 在循环里回 is_error / completed 在第 13、14 步。另：每个 Run 开始时扫一遍本会话的 event / anchor 事实来重建 view 状态（暂定，单请求的 Run 只扫一次；多请求的 Run 在第 13 步沿用这次读到的状态）。

- **2026-09-26 · 第 11 步（工作区判定与决策表）**，分支 `wt/02-step11` → `feat/02-seg1`，完成（format、lint、typecheck、全部单测 76 个文件 1171 个用例过；代码一个提交 `79d0103`）。验收 28、29、30 与不变量 20、21、22 的纯函数部分满足，经循环写事实的部分见下面「等后面步骤的」。**独立评审待补**（同第 9 步）。
  - 改了什么：`host/path.ts` 只增 `normalizePath`、`pathParts` / `fromParts`、`isWithin`（POSIX、盘符、UNC 三种写法，按段比较）；`permission/workspace.ts`（`resolvePath` 按 spec 第 2 步上溯到已存在的上级，悬空链接、链接环、上溯到根仍不存在都判工作区外；`locatePath` 与 `placeOf` 按第 3 步取第一个成立的；根、profile 目录、落盘目录、保护文件用同一算法解析）；`permission/reversibility.ts` 除命令模式表以外的部分（命令暂一律 `unknown`，模式表在第 22 步）与 `callReasonOf`（默认档位表的「原因码」列，另带被拦时的 `target`）；`permission/decide.ts` 的 `LayerInputs`、`InspectorOutcome`、`CallReason`、`DecisionInput`、`decide()`（八层逐层记一步、两步合并、`decidedBy` 按档内顺序、卡的主原因按 D5 顺序与命令例外、`facts` 按 `CONFIRM_FACT_KEYS` / `BLOCKED_FACT_KEYS`、`unavailable` 按拒且压过落盘窄口、自动档与 `disableAutoMode`）、`primaryReason`、H14 用的 `canRunInParallel`；`permission/record.ts` 的 `summarize`（每个可达组合一个码，不抛错）；`loop/closure.ts` 的 `BLOCKED_FACT_KEYS`；`permission/grants.ts`（`GrantObject`、`grantKey`、`sessionGrantKindOf`、答复作用域 `answerScope`、从答复与工作区事实现算会话授权 `sessionGrants`：移出的文件夹下的写授权永久作废、cwd 变了命令授权全作废）；kernel 入口导出 `normalizePath`、`isWithin`、`locatePath`、`placeOf`、`resolvePath`（desktop 以后用同一算法解析保护文件）。
  - spec 修订（记 Revisions）：`InspectedCall.tool` 只增 `serverId`。§决策表与各层输入 要 `decide` 按 `call.tool` 的 `(serverId, originalName)` 匹配策略规则，原来的 Pick 里没有 `serverId`，连接器工具的规则匹配不了。
  - 测试要点：旧 5 与「测试写法」→ test/permission/decide.test.ts（每层单独一例，第二步的五档，第 1 层真值表 16 格，点名内置工具的格子用 `serverId: 'builtin'`，三种放开各自撤掉第 4 层 ① 而撤不掉 ②，例 1、例 2，F9 在会话授权与总是允许在场时，`disableAutoMode` 回落手动档，`unavailable` 压过落盘窄口，主原因顺序与命令例外，WebFetch 的 `flagged` 排在 `network` 前，摘要码逐一，能并行的判定）；旧 152、旧 154、旧 155 → 同文件；旧 153 的作用域表与 `grantKey` 五种对象、会话授权的作废规则 → test/permission/grants.test.ts；旧 51、旧 160 与不变量 21 → test/permission/workspace.test.ts（内存 host：新建文件与多层目录、`..`、链接逃逸、指向保护名单的链接、悬空链接与链接环、不存在的盘符、链接之下的工作区根）与 apps/desktop/test/workspace-locate.test.ts（真实临时目录：`/var` → `/private/var` 链接下的根存真实路径、链接逃逸、大小写写错的已存在文件名）；旧 156 由 contracts 的 policy.test.ts 回归（第 5 步已写）。突变核对：去掉总是允许的放开、把 `connector-confirm` 排到 `tenant-policy` 前、放行写落盘目录、手动档永不问、去掉命令例外，五处各有用例变红。
  - 验收记录：本机（APFS，大小写不敏感）上大小写写错的已存在文件，`realpath` 返回磁盘上的写法，判为工作区内；硬链接本步没测（写入执行器在第 22 步，按 plan「只记回归基线、不断言拦下」在那一步补）。
  - 等后面步骤的（要循环写判决、派发与收口）：旧 93 的判决记 `policyVersion` 与每次判决只调一次 `policy.current()`、冻结后改 `unavailable` 的那次调用被拦，在第 13 步；旧 153 的重启后从 `tool/approval_resolved` 重建与「允许后同一文件本会话不再问」、旧 157 的会话授权一半，在第 15 步；旧 158、旧 159 的 Glob / Grep 遍历与旧 179 的 HostConfirm 0 次与收口事实，在第 13、14、18 步（对话形态把 `own-spill` 以外判为 `protected` 的映射随 Read 进表）；contracts 里没有切换审批档的路由，现状如此，随第 16 步的路由登记复核。

- **2026-09-26 · 第 12 步（Inspector 与判决记录）**，分支 `wt/02-step12` → `feat/02-seg1`，完成（format、lint、typecheck、全部单测 80 个文件 1188 个用例过；代码一个提交 `86661f0`）。验收 31 与不变量 15–19 的判定与 schema 部分满足，写判决事实的部分见下面「等后面步骤的」。**独立评审待补**（同第 9 步）。
  - 改了什么：`permission/inspector.ts` 的第一段运行器 `runInspectors`（全部 inspector 同时跑，时限按 `kind` 取 `INSPECTOR_TIMEOUT_MS`、计时用 `host.clock.setTimeout`；抛错、reject、越过声明的上限或形状不对都记 `error`，没按时答记 `timeout` 并中止它的 signal；判定中被停止就中止全部 inspector 的 signal、返回 `stopped`，这个调用不写判决事实）；`permission/session-view.ts` 的 `buildSessionView`（按来源从 Tape 现算：真人 `message/user` 的首条与最近 8 条、续写提示与环境说明不算，子会话两项为空；已派发、可逆性不是只读的调用；已派发的 WebSearch / WebFetch 记为不可信来源；任务形态里已派发的 Bash、或目标不在本会话落盘目录下的 Read / Grep 算碰过私有数据，对话形态恒为假；WebFetch 另算 `fetchUrlVouched`：URL 出现在真人消息里或 WebSearch 结果的 `searchHitUrls` 里）与 `urlsInText` / `comparableUrl`（§外带检查的取 URL 与比较算法）；`MODEL_NOTES.inspectorFailed` 两句取 spec 原文；contracts 新建 `ipc/approval.ts`：`decisionSummaryCodeSchema`（18 个码）与严格对象 `decisionSummarySchema`，都以 `satisfies z.ZodType<…>` 绑定 kernel 类型；`@tenon-app/kernel/testing` 导出 `createFakeInspector`；desktop 新建 `inspectors.ts`（`desktopInspectors()`，第 29 步放进外带检查），index.ts 改用它。
  - 自查时发现并修掉的：测试里把 `host.clock.setTimeout` 不绑定地传出去，内存时钟的方法取不到 `this`，计时器一注册就抛错、被读成 inspector 出错；三处测试替身（vendor-blocks、mailbox、inspector）都改成箭头函数包一层。
  - 测试要点：旧 162 → test/permission/inspector.test.ts（只会问人的超时出卡、`flagged`、`inspector-failed`，这一步带 inspectorId 与 `status: 'timeout'`；会拒绝的抛错按拒、拦截码 `inspector`，两句英文各含 spec 的关键句；越过上限与形状不对记 `error`；一个超时一个 `exfiltration` 取 `exfiltration`，两个都超时取 `inspector-failed`；停止时 inspector 收到中止、没有可判定的结果；「多加一条 inspector 结果判决不会变宽」对八组输入与五种结果两两穷举）；F9 与 `unavailable` 按拒已在第 11 步的 decide.test.ts；旧 163 → decide.test.ts 的摘要码逐一（第 11 步）加 contracts test/approval.test.ts 的双向类型断言；旧 125、不变量 19 → approval.test.ts（键集合恰为 verdict / code / facts，严格对象多一个键就 parse 失败，遍历全部路由与事件的 schema 没有 `steps`、`decidedBy`、`basis`）；会话视图 → test/permission/session-view.test.ts；desktop 注册的 inspector 全是 `ceiling: 'ask'` → apps/desktop/test/inspectors.test.ts。
  - 等后面步骤的：旧 124（每个轮到判定的调用一条 `tool/permission_decided`、`record.steps` 覆盖八层、`policyVersion` 只在载荷顶层、冻结后才被禁的 `decidedBy`、开表排除的没有判决事实）与「同一 Run 连续 3 个出错的拒绝以 `blocked-repeatedly` 结束」、判定中停止的收口 not-run / stopped，都要循环派发，在第 13、14 步；`toolOutcomeViewShape.permission` 在第 14 步、`calls[i].outcome` 在第 20 步补跑。

## 验收记录

（第 35 步填写）

## 清理记录

（第 35 步填写）

## 起草记录（2026-09-25）

- 循环接口（开放问题 1、2）由三个候选方案经评审选定，并发规则经六轮评审与两个可执行模型核查（[models/](models/README.md)），逐轮问题数 53、57、45、26、19、2。
- 首版草稿依据 owner 同日拍板的 82 条开工前裁决、四份底表、参考实现笔记与当天的智谱实测（探针与中间产物不入库）；同日按 owner 要求瘦身：spec 4603 → 约 3220 行，验收 239 → 56 条，开放问题约 150 → 24 条，plan 44 → 35 步。
- 验收的新旧对照：新验收在各步「验收」一行，被它吸收的旧编号逐条标在同一步的「旧 N」里（新 1 ← 旧 87、89–91；2 ← 77–83；3 ← 44、232；4 ← 75、76；5 ← 92、94、95；6 ← 45、46、88、98–100；7 ← 42、43、101、112；8 ← 48、102–104、231；9 ← 47、105、106；10 ← 49、109；11 ← 58–61、110、111、113；12 ← 114–118、123；13 ← 236–238；14 ← 1、122、178；15 ← 12、30、128、129；16 ← 29、130；17 ← 3、27、28、127、131；18 ← 119–121、168、171；19 ← 4、97、169、170；20 ← 10、20、21、173、174；21 ← 15、16、34、172；22 ← 22、132；23 ← 17、134、135；24 ← 18、138；25 ← 139–141、147；26 ← 32、35、148–151；27 ← 24、50、55、144–146；28 ← 5、93、152–156；29 ← 53、157–159、179；30 ← 51、160；31 ← 124、125、162、163；32 ← 180–183；33 ← 33、37、107、186、187；34 ← 38、39、184、185；35 ← 36、40、41、108、235；36 ← 214–218；37 ← 6、219–223；38 ← 224–226；39 ← 62–64、233；40 ← 52、96、161；41 ← 7、142、143、177、230；42 ← 13、14、136、137；43 ← 57、188、189；44 ← 23、126；45 ← 227–229；46 ← 11、24、133、175、176；47 ← 56、208–211；48 ← 203–207、239；49 ← 212、213；50 ← 54、164–167；51 ← 2、31、190–194；52 ← 19、25、26、195–198；53 ← 11、199–202、230；54 ← 65–72、234；55 ← 8、9；56 ← 73、74、84–86）。
- 开放问题的去向：须 ready 前定或须 owner 定的 24 条留在 spec §开放问题（ready 前第 1、2 条即旧第 148、83 条，2026-09-25 已定）；「待校准的数值」「要实测的」改成本 plan 各步的测试要点与暂定项，引用旧号的在条目里注明（如旧开放问题 34、48、49、94、95、97、124、145）；其余写成所在节的暂定规则，或并进 §开放问题「留到后续阶段」。瘦身前的旧稿只留在起草会话，不入库。

## 交接

第 0 步第 1–4 步已合进 dev（PR #17，2026-09-26）。① 在分支 `feat/02-seg1` 上进行，每段一个 PR：第 5–12 步已并进这个分支（都已勾），下一步是第 13 步「循环骨架与 Run 的结束」（在 `feat/02-seg1` 上新开 worktree 做）。

- **2026-09-26 中午账号的每周用量到顶（2026-09-30 20:00 北京时间重置），多 agent 工作流中断**。第 6、8 步是接手 agent 留下的草稿收尾，第 7、9–12 步由本会话直接写；这七步与第 5 步的突变视角都没跑独立评审，实施记录里各标了「独立评审待补」，① 的 PR 合并之前补跑（照第 2–4 步的三视角加核查）。
- 开放问题 12–18、21–25 已于 2026-09-26 由 owner 全部按推荐定下，写回 spec 并记 Revisions (1)–(9)；plan 各步的「暂定与待定」与测试要点同步改了。余下只有要 owner 给数、给 key、补录的 14、19、20。建会话前草稿那一条先给 models/ 的 model1 加了三个草稿场景，两个可执行模型都是 0 违例。提案与核查原文在仓库外 `../<private-notebook>/2026-09-26-spec02-open-question-proposals.json`。
- T6 已定 A（owner 2026-09-26）。owner 2026-09-26 让实现者自行推进到 02 完成：每段一个分支、一个 PR，CI 绿了合进 dev；遇到 spec 标「不开工」或要 owner 给数、给 key、补录的，排到同段最后，记进 Open 再往下走。

## Open

只列 owner 在仓库外要做的事：

- 核对 S1 的次日账单：`search_pro_quark` 是否按每次 ¥0.05 扣（第 2 步；spec 开放问题 8）。顺带记下 T10（`/paas/v4/reader`）有没有扣费，不挡任何一步（开放问题 22 已定本机抓取）。
- Anthropic 官方 key：起草时（2026-09-25）owner 已同意开，还没到手；在所在地区能不能开、怎么付款未核实；在 Console 预付少量 credits（预付本身就是花费上限，第 4 步）。到手后不进 `.env.local`、不进 shell profile，只经那一次 `pnpm test:live` 的进程环境以 `TENON_LIVE_ANTHROPIC_OFFICIAL_KEY` 传入（第 4 步）。最晚在第 28 步之前确认，开不了按 spec §Anthropic 保证档的退路 走 Revisions（开放问题 20）。
- 给数：`SUBAGENT_STEP_LIMIT`、`SUBAGENT_TOKEN_LIMIT`（步数须小于 100），第 31 步开工前（开放问题 19）。
- owner 补录：B1 #2（审批卡挂着时点停止，Cowork 作废还是保留卡片），最晚第 15 步前（开放问题 14）；F11 与 H13 #1（审批卡挂着时发新消息）；D7 三项（手动档下跑 `ls` 会不会先弹卡、新账号的初始审批档、覆盖已连接文件夹里的已有文件是否也不逐次问）；F6 #5（多张审批卡是否来自同一批、能否跳着答、拒绝一张后其余怎样）；F7 #3（子 agent 的审批卡出现在哪、会不会超时）；B3（停在任务页直接 Cmd+Q 再启动，落在首页还是该任务；落在任务页就按 B3-A 的改判重比 A 和 D）；H1 自查（自己的 Claude 消息框里还有没有 Chat / Cowork 选项）；Cowork 覆盖已有文件、跑 shell 命令时弹不弹卡。除 B1 #2 外都在同题对比开跑前补齐（第 34 步），补录后更新 docs/evals/README.md 已知差异清单的第 1 条和第 8 条。
- owner 的 key 下次撞到智谱额度上限时，抓 1308、1310 报文的原文，供补 `resetAt` 的解析（第 7 步）。
- M8 landing：在 ChatGPT 的 Data Controls 里关掉训练；主账号先不订 GLM Coding Plan；需要时买智谱资源包，并在账单上核对 flash 的实际单价与资源包的扣减方式。
