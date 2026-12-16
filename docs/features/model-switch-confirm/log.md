# 切换公网模型前确认历史去向 · 记录

## 实施 · 2026-12-15

- 执行授权。owner 在当日对话中要求「先修漏洞」。基于 `8cc87577` 先写两条复现，再实施修复。两条复现的 lint 问题分别通过指定错误消息、无条件检查菜单判断并发起选择解决。未在本机验证修复前后的 Vitest 结果。
- 接口授权。2026-12-15，对话，协调者问「你可以这样回复：『批准 02 session.selectModel 增补确认主机和 needs-confirm』。批准吗？」，owner 答「批准」。仅记录接口增补授权，未批准规格状态或验收结果。
- 模型选择。恢复 02「模型选择」验收 34。`packages/kernel/src/loop/mailbox.ts` 的 `selectModelTurn` 在写入前以最新历史端点调用 `apps/desktop/src/main/run-assembly.ts` 的 `createRunConnector` 提供的 `confirmationHost`。缺确认时主进程跳过默认值写入，菜单用原确认页补问。确认主机不进 Tape，另开会话仍使用新会话号。
- 专用工作区。恢复 02「工作区」验收 32。`packages/kernel/src/loop/mailbox.ts` 的 `dedicatedWorkspace` 在首次选择和回落时逐级检查已有目录项，拒绝链接和真实位置不符的路径。缺失目录仍延迟创建，用户挑选目录的解析规则不变。
- 自查要点。02 的接口条款已冻结，本次用独立增补与页头回链记录请求和结果。写选择前拒绝，故 `chat.sendNow`、排队自动发送与失败重试都读不到被拒的选择。三条路径按共用写入点核对，未分别跑测。
- 自查要点。上级链接用例还检查了遇链接后不再向下查，工作区与 Tape 保持原状。现有 `apps/desktop/e2e/model-menu.spec.ts` 覆盖常规确认与另开空会话，首发竞态下菜单收到后台拒绝后重新显示的交互仍待现场走查。未执行突变，独立评审由协调者另派。
- 测试复用已有会话和内存网络夹具，避免重复装配。实现阶段格式化、lint 与强制类型检查通过。未运行 Electron，未调用真实模型。

测试改动：apps/desktop/test/model-selection.test.ts · 首发预建期间切公网、确认待发消息 · 未确认时精确断言需要确认，确认后仍断言成功，保留原文和请求数检查。待发消息的确认传入实际显示的主机，保留默认值与请求断言。

测试改动：apps/desktop/test/custom-vendor-runtime.test.ts · 本机实例切到公网实例 · 模拟确认时传入所见主机，仍检查确认前后请求和选择结果。

测试改动：packages/contracts/test/model-choice-types.test.ts · 模型选择请求 · 单独检查可选确认主机的类型和校验，原有选择字段仍与 kernel 双向一致。

- 整理记录时只补充了三条测试的验收号和文件头说明，断言不变。按配置检查的 12 个 TypeScript 文件格式通过，Markdown 由仓库配置忽略。lint 通过，模型选择和工作区两份测试的体量提醒留给评审。规格检查唯一拦截为缺少新规格的正式独立评审记录。

## 实施 · 2026-12-15

- 先写复现再改代码。只读核对 dev `8cc87577`，默认模型先按本机地址解析，装配时若保存了 B，`apps/desktop/src/main/provider.ts` 的 `readSettledInputs` 会重读并以 B 创建客户端，原预建未复核就放行。放出待发消息后也走同一条路径。未在旧提交执行测试。
- `packages/kernel/src/loop/mailbox.ts` 的 `selectModelTurn` 不允许显式提交的旧主机被同厂商豁免。`releaseHeld` 经 `autoSend` 传递本次核准的主机。`prebuild` 在写入新一轮之前核对客户端固定地址，若需补问则沿用待发流程。普通显式发送仍只能看见预建开始时的地址，跨请求改址尚未解决。
- 另一个规格提到的竞态成立。`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `commit` 读取事实时，立即发送可先打开新待发确认。现在按已有的 `heldSeq` 丢弃过期的预判、写入回包和待发刷新结果。
- 用例名先以文本检查确认缺号，补号后与规格标题逐字核对。未运行 Vitest、Electron 或突变，未提交。

测试改动：apps/desktop/test/model-selection.test.ts · 确认 A 后改址 B、默认装配改址、放出待发消息时取队列和装配改址 · 新增复现，核对首轮独有原文、主机、请求数、选择和队列，保留已有断言。

测试改动：apps/desktop/e2e/model-menu.spec.ts · 后台补问后重新打开菜单、迟到的改档预判覆盖待发确认 · 新增受控时序，核对重问、取消、重选、最终档位与请求数，已有用例不变。

测试改动：packages/kernel/test/session/workspace.test.ts · 复现：预存链接把未授权目录变成专用工作区（02 验收 32、§工作区、§内置工具的默认档位） · 只补验收号，与规格同步，未改断言。

## 评审 · 2026-12-15 · 审过 42fc53c5

评审者：另一个只读 Codex 会话，第一轮。
结论：不通过
突变：提出 6 个，未执行。另有 1 个 E2E 建议，未执行。

- [blocker] 确认 A 主机后，历史仍能发往未经确认的 B 主机 · 证据：`apps/desktop/src/main/run-assembly.ts` 的 `confirmationHost`、`resolveChoice`、`assemble` 和 `packages/kernel/src/loop/mailbox.ts` 的 `selectModelTurn`。只读内存复现中，本机首发后确认 Ollama 公网主机 A，再修改地址为 B，仍携带 A 的确认发起选择，返回成功，B 收到了首轮原文。新检查把厂商当前主机当成此前确认过的主机，违反验收 2，符合「普通操作使历史未经确认发往公网」的定级 · 将确认绑定到实际确认过的主机，发送前复核最终装配地址，涉及新增状态的方案交 owner 批准。 · 交 owner：显式带错主机已拒绝，放出待发消息时只传本次核准的主机。分两次调用时仍无从核实旧确认，需要 owner 决定是否允许会话内存保留已确认主机。未修完，挡合并。
- [blocker] 专用目录新增复现用例缺少验收号 · 证据：`packages/kernel/test/session/workspace.test.ts` 的「复现：预存链接把未授权目录变成专用工作区」只写了节名，违反 `docs/spec-driven-dev.md` 第 7 条「standard 起，测试用例名带『spec 编号或名字 + 验收号』」，第 8 条规定违反成文规则按 blocker 报 · 补上「02 验收 32」，同步规格中的用例名称。 · 已修，待协调者提交
- [建议] 后台要求补确认的菜单分支缺少自动化覆盖 · 证据：`apps/desktop/test/model-selection.test.ts` 验收 1 直接调用路由，`apps/desktop/e2e/model-menu.spec.ts` 现有测试由菜单预判或待发事件触发确认，未覆盖 `ModelMenu.choose` 收到 `needs-confirm` 后重新打开菜单的分支 · 补测后台拒绝、目标变化后重问、取消和再次选择。 · 已修，待协调者提交
- [建议] heavy 规格的批准前检查尚未完成 · 证据：`docs/features/model-switch-confirm/plan.md` 第 3 步尚未完成，`log.md` 缺少挑刺评审和可测性试译记录 · 保持 draft，在请 owner 批准 ready 前补齐时序验证和两项记录。 · 不修：本轮为代码评审，保持 draft。独立挑刺、时序验证和可测性试译按计划第 3 步在请批 ready 前另做。

**既有问题，不计入本轮结论**

- [blocker] 默认模型和待发消息在装配期间改址，仍会向新主机发送历史 · 证据：`packages/kernel/src/loop/mailbox.ts` 的 `prebuild`、`releaseHeld` 和 `apps/desktop/src/main/provider.ts` 的 `readSettledInputs`。只读复现中，暂停装配读取配置，保存公网地址 B 后恢复，默认发送和已确认 A 的待发消息均把首轮原文发给 B。基线已有相同的检查与装配分离逻辑 · 将最终地址复核覆盖普通发送和自动发送，列入 owner 安全事项。 · 已修，待协调者提交

**已核实的安全边界**

- [建议] `confirmedHost` 无法证明真人确认 · 证据：`apps/desktop/src/main/model-routes.ts` 的 `registerModelRoutes` 和 `packages/kernel/src/loop/mailbox.ts` 的 `selectModelTurn`。内存复现中直接提交匹配的主机字符串即可成功，规格「不防什么」已明确接受此限制 · 请 owner 验收时明确知悉该限制。 · 不修：沿用已批准的主机字符串，无法验证真人操作。已在规格「不防什么」和计划「需要你」列明。
- [建议] 专用目录延迟创建期间仍可被链接抢占 · 证据：`packages/kernel/src/tools/builtin/bash.ts` 的 `bashExecutor` 在沙箱包装前调用 `mkdirp`。内存复现中，选用后插入上级链接，首次创建就在链接目标下生成了目录。预存链接已正确拒绝，选用后的替换属于规格明列的限制 · 记录后续由宿主在实际创建时复核目录身份的需求。 · 不修：协调者要求本轮只记录。已在规格和总参考「以后再说」登记，交 owner 知悉。

**建议突变（仅提出，未执行）**

| 编号 | 验收 | 文件与函数 | 突变内容 |
|---|---|---|---|
| M1 | model-switch-confirm 1 | `mailbox.ts` · `selectModelTurn` | 将传入 `confirmationHost` 的 `previousOriginOf(facts)` 改为 `null` |
| M2 | model-switch-confirm 2 | `mailbox.ts` · `selectModelTurn` | 将 `host !== q.confirmedHost` 改为 `!q.confirmedHost` |
| M3 | model-switch-confirm 3 | `session.ts` · `sessionSelectModel` | 将 `confirmedHost` 的 `z.string().min(1).optional()` 改为 `z.string().optional()` |
| M4 | model-switch-confirm 2 | `run-assembly.ts` · `confirmationHost` | 保留 `chosen !== null`，删除同主机相等判断 |
| M5 | 02 验收 32 | `mailbox.ts` · `dedicatedWorkspace` | 遇到非目录时将抛错改为 `break` |
| M6 | 02 验收 32 | `mailbox.ts` · `dedicatedWorkspace` | 将 `real !== dedicated` 改为 `real === null` |

以上六项建议使用 `test` 门禁。另建议在 E2E 层删除 `ModelMenu` 确认按钮传入的 `view.host`，验证能否检出反复要求确认的问题。

## 实施 · 2026-12-16

owner 回复：确认 A 主机后，历史仍能发往未经确认的 B 主机 · 「#157 批准会话内存记住已确认主机」（2026-12-16，对话）。仅批准会话内存方案，规格状态仍为 draft。

- 第一轮评审的跨请求主机绑定已修 50841aae，待复审。基于 `8a876a0a`，先补改址、换模型、换厂商、重启和菜单迟到回包复现。原「确认 A 后同一厂商改址 B」用例与该提交逐字相同。
- `packages/kernel/src/loop/mailbox.ts` 的 `selectModelTurn` 在选择写入成功后只在本租户的根会话内存保留一次确认。`prebuild` 复核厂商、模型、主机和厂商设置变更计数，实际客户端地址必须匹配。新一轮或「继续」成功开出后用掉，预建失败保留，清空和删除时清除。未新增存储键、IPC 字段或落盘数据。
- `apps/desktop/src/main/run-assembly.ts` 的 `createRunConnector` 复用 `apps/desktop/src/main/host/profile.ts` 的 `providerSettingsGeneration`，改址后再改回也不能借用旧确认。该厂商其他设置改变计数时也会重问。客户端已按 A 建好、返回前改成 B 的内存复现原先得到 `not-sent`，调整判定顺序后得到 `held` 和 B，只有首轮本机请求。
- 菜单时序自查。待发序号递增后，刷新模型仍要等待。此时旧列表发起选择，回包与新待发确认的序号相同。`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `showConfirmation` 用当前显示的确认和发起操作时的视图比较，保留后来显示的待发确认。已补端到端用例，未运行 Electron。
- 独立于 Vitest，用当前工作树的内存宿主、真实选择路由和假网络做了模拟。带 A 或省略确认均被拒，Tape 不变。确认 B 前对 B 零请求，确认后一次且有首轮原文。直接改址、改回原址、换端口、重建服务、换模型或厂商、同模型重选、跨会话、清空、取队列及装配期间改址、预建失败和一次性使用均通过。未调用真实模型。Vitest 和菜单端到端测试由协调者运行。

测试改动：apps/desktop/test/model-selection.test.ts · 改址后直接发送、装配返回前改址、同主机换模型或厂商、重启、清空、同模型重选与会话隔离 · 补足跨请求绑定和失效场景，已有用例与断言未改。

测试改动：packages/kernel/test/session/model-choice.test.ts · 预建失败保留确认，成功发送用掉一次，清空会话作废 · 让测试宿主持续要求确认，单独验证确认只用一次，已有断言未改。

测试改动：apps/desktop/e2e/model-menu.spec.ts · 待发刷新中发起的选择迟到返回 needs-confirm，覆盖已显示的待发确认 · 先暂停模型刷新，再延迟真实拒绝回包，断言确认主机和最终请求去向，已有断言未改。

- 收尾自查。oxfmt、lint、强制类型检查和 `git diff --check` 通过。spec-check 的 21 条拦截均属 review，第一轮结论不通过 1 条、待回填修复提交号 3 条、审后提交及本轮工作树改动 17 条。另有 15 条提醒。未提交、未推送。
- 补记：上文第一轮评审三条处置里的「已修，待协调者提交」都指提交 `8a876a0a`（专用目录复现补验收号、菜单 needs-confirm 分支的 e2e、装配期间改址复核）。

## 实施 · 2026-12-16 · PR #157 菜单 Esc

- `49ef9773` 的 Linux CI 在第一次 Esc 后菜单仍可见。`apps/desktop/e2e/model-menu.spec.ts` 的验收 1、2 重开用例始于 `8a876a0a`。此时 `apps/desktop/e2e/helpers/sessions.ts` 的 `holdRoute` 仍暂停选择，`ModelMenu.choose` 尚未收到 `needs-confirm`。高亮行的主机提示由高亮状态控制，Base UI 默认截住 Esc，菜单收不到关闭事件。`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `ModelRowItem` 仅对提示的 `escape-key` 允许继续传播。未改测试。用 Node 模拟高亮行，调用实际的 Base UI `useDismiss`，修前事件停在提示，修后同一次 Esc 触发菜单关闭。相关 Vitest 4 个文件共 191 条、oxfmt、lint 和强制类型检查通过。本地未启动 Electron，待 CI 复验。

## 评审 · 2026-12-16 · 审过 a841e964

评审者：第 2 轮，新上下文，只读，Codex。
结论：不通过
突变：0 个（本轮未跑，由 CI 的 mutants 跑）

- [blocker] 提问续跑把本机历史发往未经确认的 B · 证据：本机提问暂停后确认 A 再改为 B，直接回答、审批答复和重启恢复后回答均能绕过预建复核。修复：`packages/kernel/src/loop/mailbox.ts` 的 `openResumed` 与 `prebuild` 共用去向检查，先核对冻结模型，再在会话队列外装配，核对通过才同批写入答复和实际去向。否则保留暂停，通过 `queue-held` 补问。 · 已修 67909ce7
- [blocker] 排队中的确认授权了点击之后才改出的新端口 · 证据：同主机换端口后原确认仍能写选择并放出队列。修复：`apps/desktop/src/main/model-routes.ts` 的 `registerModelRoutes` 在首次等待前读取厂商设置变更计数，`packages/kernel/src/loop/mailbox.ts` 的 `selectModelTurn` 出队时核对。计数缺失或过期均重问，不写选择、不放行。 · 已修 67909ce7
- [major] 待发刷新期间发起的旧选择仍能关闭新确认页 · 证据：新确认显示后旧预判仍提交，迟到的成功或失败回包仍关菜单。修复：`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `commit` 和 `choose` 在预判后、提交前和处理任一回包前核对发起视图与待发序号。取消确认返回列表也使先前操作失效。 · 已修 67909ce7

## 实施 · 2026-12-16 · 第 2 轮处置

- 仅收紧和澄清 draft 的接口说明、对 02 的增补与验收 2。主进程接收时的计数只在进程内传递。受去向检查的续跑把装配提前到写答复之前，仍在会话队列外，首次发请求才取 provider。打字回答保留为待发项，确认后继续原提问。卡片答复保持待答，确认后重答。未新增 IPC 字段、持久化或界面。
- 在 `a841e964` 上先写复现并观察失败。续跑未拦截，排队换端口仍成功，旧选择在预判后多提交一次，迟到的成功、unknown-provider 和 IPC 失败回包关闭确认页。原 needs-confirm 分支通过。补查取消后回到列表时也复现了旧提交。修复后相关 Vitest 17 个文件共 457 条通过，oxfmt、lint、强制类型检查和差异空白检查通过。本地未启动 Electron。

测试改动：apps/desktop/test/model-selection.test.ts · 提问续跑直接回答、审批答复、重启恢复、装配中改址、同主机换端口 · 用本机提问和真实选择路由核对目标零请求、暂停与 Tape 不变、补确认后仅发一次。

测试改动：apps/desktop/test/model-selection.test.ts · 排队中的确认不能授权点击后才改出的端口 · 分别暂停启动恢复与会话出队，核对计数失效时保留队列、重新确认才发往新端口。

测试改动：packages/kernel/test/session/model-choice.test.ts · 预建失败保留确认，成功发送用掉一次，清空会话作废 · 正常确认带主进程计数，补充缺少计数必须重问的断言，原有断言保留。

测试改动：packages/kernel/test/loop/question.test.ts · 续跑复核期间停止不等装配 · 确保等待装配时仍可停止，不写答复或新去向，租约释放后下一条命令能执行。

测试改动：apps/desktop/test/renderer-model-menu-race.test.ts · 待发刷新期间的旧选择不能提交或关闭新确认页 · 控制预判和回包顺序，覆盖提交前、取消后、成功、unknown-provider、needs-confirm 和 IPC 失败，原菜单端到端断言不变。

## 评审 · 2026-12-16 · 审过 8e97a2a3

评审者：第 3 轮（最后一轮），新上下文，只读，Codex。
结论：不通过
突变：0 个（本轮未跑，由 CI 跑）

- [blocker] 删除暂停中的本机厂商后，历史可未经确认发往公网 · 证据：`packages/kernel/src/loop/mailbox.ts` 的 `openResumed`、`previousOriginOf`。本机提问暂停后删除厂商，再回答，续跑零请求失败却把历史端点写成字符串 `"null"`，随后未确认选择公网厂商成功，请求包含首轮原文。违反验收 2 和 02 验收 34。保留最后有效端点，去向未知时切公网仍须确认。 · 已修 e7a2b984
- [major] 长回答被拦后，重新确认导致正文丢失 · 证据：`packages/kernel/src/loop/mailbox.ts` 的 `answerQuestion`、`openResumed` 和 `packages/kernel/src/loop/spill.ts` 的 `spillChecked`。4 万字符回答在确认前已生成文件，确认后同名写入失败，Tape 只剩 2000 字符预览，队列已清空。 · 交 owner：建议现在修，首次落盘推迟到去向复核通过后。
- [major] 重启恢复后的可续跑会话会吞掉新消息 · 证据：`packages/kernel/src/loop/mailbox.ts` 的 `sendTurn`、`resumeFirst`、`releaseHeld`。本机审批暂停，重启时策略收紧形成可续跑项，改公网后发送返回 `not-sent/config-missing`，队列为空，确认续跑后请求和 Tape 均无新消息。 · 交 owner：建议现在修，拦截时保留新消息，确认后按原续跑顺序放行。
- [major] 「用新模型开新会话」的迟到回包仍能关闭新确认页 · 证据：`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `newSessionWith`。A 的新会话选择延迟到 B 的确认页显示后返回 IPC 失败，B 的确认页随即关闭。 · 交 owner：建议现在修，核对发起视图和待发序号，补新会话分支交错测试。
- [major] 子会话审批陷入重复确认 · 证据：`packages/kernel/src/loop/mailbox.ts` 的 `holdResume`、`openResumed`、`confirmedHostFor`。子任务等待审批期间改公网，根会话两次确认均成功，重新审批仍返回 `refused`。 · 交 owner：需 owner 定子会话独立确认的授权方式，保持禁止借用根会话确认的约束。

## 实施 · 2026-12-16 · 第 3 轮 blocker

- 在 `8e97a2a3` 先跑复现，续跑写入 `"null"`，未经确认的下一轮返回 `started`，假网络收到公网请求。修复后原本机端点保留，选择返回 `needs-confirm`，确认前对公网零请求，确认后仅一次且含首轮原文。
- `packages/kernel/src/session/facts.ts` 的 `sessionFactsOf` 在当前会话代次保留最后有效端点，不改旧 Tape。`packages/kernel/src/loop/mailbox.ts` 的 `openResumed` 在装配地址无效时沿用有效历史，`previousOriginOf` 与 `apps/desktop/src/main/run-assembly.ts` 的 `publicSwitchHost` 区分没有历史和去向未知。
- 同类写入核对。普通轮次、继续和子会话开局共用 `runHead`。预建与续跑首次取客户端共用 `checkedProvider`，无效地址不能发请求。停止或拒绝时 `resumeHead` 收到空选择，不写去向。4 条 major 仅登记。
- 相关 Vitest 16 个文件、402 条通过。oxfmt、lint、强制类型检查通过。未提交、未推送。

测试改动：apps/desktop/test/custom-vendor-runtime.test.ts · 删除提问暂停中的本机厂商、旧记录无效端点、续跑装配地址无法解析 · 核对零请求失败不改变历史去向，缺乏可用历史端点也须确认，确认后只发送一次。

测试改动：packages/kernel/test/session/model-choice.test.ts · 普通轮次的无效装配地址不能覆盖历史 · 核对装配失败时无新请求，不追加无效去向。

## owner 决定 · 2026-12-16 · 第 3 轮 4 条 major

- 原话（对话）：「都按建议修」。回答的是协调者「4 条都按建议现在修，第 3 条按『子会话自己确认、只放行它自己』来做吗？」。
- 裁决：长回答确认后丢正文、重启恢复吞新消息、新会话迟到回包关确认页三条现在修；子会话遇到公网新主机时自己弹确认，写明是哪个子任务、哪个主机，确认只放行这个子会话一次，不借用也不消耗主会话的确认。

## 实施 · 2026-12-16 · 第 3 轮 major

owner 回复：长回答被拦后，重新确认导致正文丢失 · 「都按建议修」（2026-12-16，对话）。
owner 回复：重启恢复后的可续跑会话会吞掉新消息 · 「都按建议修」（2026-12-16，对话）。
owner 回复：子会话审批陷入重复确认 · 「都按建议修」（2026-12-16，对话）。
owner 回复：「用新模型开新会话」的迟到回包仍能关闭新确认页 · 「都按建议修」（2026-12-16，对话）。

在 `7b98f100` 上先跑四条复现。规格保持 draft，按上述裁决补充子会话的独立确认和失效条件，收紧验收 2。未修改 contracts、IPC 字段、Tape 格式和评审记录。

1. 长回答在被拦前已写入一次，重答时同名文件不可覆盖。`packages/kernel/src/loop/mailbox.ts` 的 `answerQuestion` 将 `questionAnswerFacts` 推迟到 `openResumed` 核对去向后。打字和立即发送保留原文，卡片沿用重答流程。测试核对被拦时零次落盘、放行后完整文件和回答结果各一份。
2. 重启后策略收紧，首条新消息返回 `not-sent`，队列为空。同文件的 `resumeFirst` 将待确认对象交回 `sendTurn`，入队或复用原项后通知菜单。`releaseHeld` 先开续跑，原批次处理完再按序插入。测试核对两条消息、立即发送、未确认重试和最终请求。
3. 子任务审批在确认后仍为 `refused`。同文件的 `holdResume`、`selectModelTurn`、`confirmedHostFor`、`openResumed` 按审批所属会话核对冻结模型，分别暂存、消耗父子确认。`releaseHeld` 在父会话另行确认后接收已生成的交接。`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `ModelMenu` 从审批卡取子会话号，用中英文文案标明任务和主机。测试覆盖允许、拒绝、变更计数、重启、停止、根消息与审批交错和父会话单独确认。
4. 新会话选择成功回包会跳走，失败回包会关闭新确认页。`ModelMenu.tsx` 的 `newSessionWith` 在提交前、回包后核对视图和待发序号，菜单项等当前操作返回再关闭。测试覆盖过期点击、成功、需要确认、全部写入错误、IPC 失败和正常跳转。

同类路径核对：重启后策略收紧可能把子任务审批改成无卡可续跑项。此时 `approval.current` 返回空，`approval.list` 与 `chat.queue` 都只带根会话号。未用根会话代替子会话确认，未扩展字段含义，桌面无卡确认待另定。

测试改动：packages/kernel/test/loop/question.test.ts · 长回答被拦后只在确认通过时落盘一次 · 以 4 万字符覆盖打字、队列立即发送和卡片重答。

测试改动：packages/kernel/test/loop/recovery.test.ts · 恢复后发送被拦，确认先续跑再按序插入新消息 · 核对保留、去重、顺序和请求正文。

测试改动：packages/kernel/test/loop/subagent-run.test.ts · 子任务审批单独确认、父会话另问、重启和停止 · 核对父子隔离、确认失效、交接次数和子会话无选择写入。

测试改动：apps/desktop/test/renderer-model-menu-race.test.ts · 另开会话回包、子任务待发确认和根消息 · 核对跳转、任务名、主机变更和提交的会话号。

测试改动：apps/desktop/test/session-store.test.ts · 根消息待发与下一次同主机审批待发区分 · 防止根消息借用当前子任务卡的会话号。

测试改动：packages/kernel/test/loop/subagent-run.test.ts · 子任务确认后换模型或厂商须重问，清空后旧页失效 · 检查失效后的零请求及旧子会话号被拒。

核对结果：相关 Vitest 23 个文件、613 条通过。oxfmt、lint、强制类型检查和 `git diff --check` 通过。排队锁在工作树外，以只读描述符打开原锁并由原脚本独占排队。未跑 Electron，远端 PR 和 CI 未核实。保留最后一轮评审原结论，待协调者单点核对。

## 评审 · 2026-12-16 · 审过 1b63cbf8

结论：不通过（单点核对第 3 轮各条的修复，不计轮数；新上下文，只读，Codex）。blocker 和 3 条 major 修好了；无审批卡的子任务恢复项保持拦截、零请求。

突变：0 个（本轮未跑）。

- [major] 「用新模型开新会话」迟到回包：同一菜单实例内已修，但切换会话卸载旧菜单后，旧成功回包仍调用 `startSession` · 证据：`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `newSessionWith`（`stillCurrent` 只查旧实例） · 交 owner，建议现在修：回包时同时核对旧菜单是否仍挂载、仍是当前会话。
- [major] 父会话等待交接确认时发新消息，`newRound` 覆盖 `box.held`，交接结果丢失 · 证据：`packages/kernel/src/loop/mailbox.ts` 的 `newRound` · 交 owner，建议现在修：保留待交接内容，新消息入队，确认后先交接再插入。
- [major] 撤回恢复队列里的待发消息后，确认模型仍按旧待发项续跑 · 证据：`packages/kernel/src/loop/mailbox.ts` 的 `releaseHeld`（`resumables.has(root)` 分支未核对 `queuedId`） · 交 owner，建议现在修：续跑前核对待发项仍在，已撤回只清待发状态。
- [major] 子任务待批时发根消息被拦，切走再切回后确认请求带上子会话号，kernel 拒绝 · 证据：`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `heldForSend` · 交 owner，建议现在修：会话切换期间保留待发对象，覆盖重新挂载。

## 实施 · 2026-12-16 · 补修迟到回包

- 复现：在 `0883e03c` 调用实际菜单的「用新模型开新会话」回调，保持旧视图和待发序号不变，切换会话并卸载旧菜单，再返回成功。旧回包调用了 1 次 `startSession`。复用菜单切换会话时也调用了 1 次。
- 修法：`apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 `newSessionWith` 记录发起请求时挂载的会话。卸载或会话变更时由 `useLayoutEffect` 同步清除旧标记。处理回包前核对同一次挂载、视图和待发序号，过期回包直接丢弃。
- 结果：两条复现的 `startSession` 调用均降为 0 次，当前确认页正常成功仍只跳转一次。相关 Vitest 4 个文件、139 条通过，oxfmt、lint 和强制类型检查通过。
- 处置：已修 011d56fb。

测试改动：apps/desktop/test/renderer-model-menu-race.test.ts · 复现：model-switch-confirm 验收 2 另开会话后切换会话，旧成功回包不能跳走（%s） · 分别模拟卸载旧菜单和复用菜单，验证旧实例的视图与序号即使没变也不能跳转。保留原断言。

## owner 决定 · 2026-12-16 · 单点核对新发现与无卡子任务恢复

owner 原话「都按建议」（2026-12-16 Claude Code 对话，答「新发现的 3 条一起修，子任务那个罕见情况选 A」）。
- 单点核对（审过 1b63cbf8）的 3 条新发现现在修：`newRound` 覆盖待交接内容、`releaseHeld` 未核对已撤回的待发项、`heldForSend` 切回会话后丢失。修完只做单点核对。
- 重启后策略收紧形成的无审批卡子任务恢复项：选 A，保持拦截、零请求，不扩展 IPC；记入以后再做，需要时另写小 spec。

## 实施 · 2026-12-16 · 修单点核对新发现

owner 回复：父会话等待交接确认时发新消息，交接结果丢失 · 「都按建议」（2026-12-16，Claude Code 对话）。
owner 回复：撤回恢复队列里的待发消息后，确认模型仍按旧待发项续跑 · 「都按建议」（2026-12-16，Claude Code 对话）。
owner 回复：子任务待批时发根消息被拦，切走再切回后确认请求带上子会话号 · 「都按建议」（2026-12-16，Claude Code 对话）。

在 `c72282e4` 先跑复现，三条均失败。原评审记录保留。

- 父会话等待交接确认时再发两条消息，确认后父会话的 `tool/result` 为 0 条。`packages/kernel/src/loop/mailbox.ts` 的 `send` 跳过新轮预建，`sendTurn` 保留原交接并将新消息入队，立即发送复用原队列项。确认后先写一次子任务结果，再按序插入两条消息。处置：已修 916c2bc5。
- 重启恢复后发送两条消息，撤回第二条再确认，仍产生 1 次请求。`packages/kernel/src/loop/mailbox.ts` 的 `releaseHeld` 在恢复续跑前检查原 `queuedId`。已撤回时只清待发，保留第一条消息和可续跑项，确认后零请求，显式续跑仍有效。处置：已修 916c2bc5。
- 子任务待批时根消息被拦，重新挂载后菜单提交了子会话号。`apps/desktop/src/renderer/src/runtime/queue-state.ts` 的 `markHeldForSend` 在窗口内按根会话保留当前待发对象，编辑时保留，解除或换主机时清除。`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore` 重建时读回标记，`#heldSend` 按待发序号核对迟到回包并通知已挂载实例。菜单确认带根会话号。未增加 IPC 字段，确认主机不写盘、不进 Tape。处置：已修 916c2bc5。

测试改动：packages/kernel/test/loop/subagent-run.test.ts · 复现：model-switch-confirm 验收 2 父会话等待交接确认时新消息排队，确认先交接再按序插入 · 核对交接内容、写入次序、立即发送不重复入队及请求次数。

测试改动：packages/kernel/test/loop/recovery.test.ts · 复现：model-switch-confirm 验收 2 撤回恢复队列的待发项后确认只清待发，零请求 · 队列仍有其他消息时也必须核对目标项，并保留显式续跑能力。

测试改动：apps/desktop/test/renderer-model-menu-race.test.ts · 复现：model-switch-confirm 验收 2 子任务待批时切回根会话，重新挂载后仍确认根消息 · 重建会话状态，调用实际菜单回调核对请求中的会话号。

测试改动：apps/desktop/test/session-store.test.ts · 复现：model-switch-confirm 验收 2 切回后才收到根消息待发回包，只标记原待发（%s） · 覆盖旧实例收到回包时新实例已挂载和同主机出现下一次待发两种时序。

核对结果：相关 Vitest 24 个文件、649 条通过。oxfmt、lint、强制类型检查和 `git diff --check` 通过。规格检查 10 拦、20 警，拦截均为原评审不通过及审后代码、测试变动，待协调者提交后单点核对。未跑 Electron，远端 CI 未核实。

## 评审 · 2026-12-16 · 审过 95548f53

结论：不通过（第二次单点核对，只看审过 1b63cbf8 之后的修复，不计轮数；新上下文，只读，Codex）。上次 1 条没修好和 3 条新发现都修好了；无审批卡子任务恢复项仍拦截、零请求；无新 IPC 字段，确认不写盘、不进 Tape。

突变：0 个（本轮未跑）。

- [major] 已有同主机待发时，迟到的根消息回包把新的子任务确认标成根消息，确认后子审批仍被拒 · 证据：`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.#heldSend`（只比对 `heldSeq`） · 交 owner，建议现在修：绑定原待发对象，区分同主机连续待发与清除后重新产生的待发。
- [major] 交接期间撤回最后一条排队消息，切回会话后交接确认入口丢失，需手动重选模型 · 证据：`apps/desktop/src/renderer/src/runtime/queue.ts` 的 `store`（队列清空时删除 `held`，kernel 仍保留交接） · 交 owner，建议现在修：撤回时保留不依赖队列项的交接待发。

## owner 决定 · 2026-12-16 · 第二次单点核对与收口规则

owner 原话「按建议」（2026-12-16 Claude Code 对话，答「这 2 条现在修，以后不外发也能恢复的问题记进「以后再做」」）。
- 审过 95548f53 的 2 条 major 现在修；修完的单点核对只看这 2 条及其改动。
- 本 PR 之后的核对若再有新发现：不会把历史发往未确认主机、也不丢数据、用户自己能恢复的，记入 plan 的 Open（以后再做），不挡合并；会外发或丢数据的照旧先修。

## 实施 · 2026-12-16 · 修第二次单点核对

owner 回复：已有同主机待发时，迟到的根消息回包把新的子任务确认标成根消息 · 「按建议」（2026-12-16，Claude Code 对话）。
owner 回复：交接期间撤回最后一条排队消息，切回会话后交接确认入口丢失 · 「按建议」（2026-12-16，Claude Code 对话）。

- 在 `bc3a6329` 已有同主机待发时，发送或立即发送的回包迟到，清除重建后的子任务确认均被标为根消息，待发序号从 2 变成 3。`apps/desktop/src/renderer/src/runtime/queue-state.ts` 的 `listenForQueue` 和同目录 `session-store.ts` 的 `SessionStore.#onQueue` 在连续推送时复用同一个待发对象，清除或换主机后重新建立。`#heldSend` 同时核对发起时的会话快照和窗口队列中的对象身份与序号。连续待发仍能确认根消息，清除重建后旧回包不改确认对象或序号。处置：已修 19ffe319。
- 在 `bc3a6329` 交接期间撤回最后一条消息，主进程推送只剩空队列，缺少交接确认。`packages/kernel/src/loop/mailbox.ts` 的 `holdResume` 在进程内的 `queue-held` 事件标明交接，主进程通过 `createRunEvents` 和 `createDesktopLoop` 传给 `apps/desktop/src/main/queue.ts` 的 `setHeld`。`store` 在队列清空时保留独立交接，`heldItem` 不将其绑定到消息。撤回后仍推送并回放原主机，kernel 清除后入口消失。普通待发和自动发送仍按原规则清理。未新增 IPC 字段，确认不写盘、不进 Tape。处置：已修 19ffe319。

测试改动：apps/desktop/test/session-store.test.ts · 复现：model-switch-confirm 验收 2 已有同主机待发时，根消息迟到回包不能覆盖新子任务确认（%s，%s） · 发送和立即发送均核对连续待发、清除重建及重新挂载后的归属。

测试改动：apps/desktop/test/run-loop.test.ts · 复现：model-switch-confirm 验收 2 交接期间撤回最后一条消息后仍推送并回放交接确认 · 核对主进程队列推送和回放的完整内容，以及显式清除后的空队列。

测试改动：packages/kernel/test/loop/subagent-run.test.ts · 复现：model-switch-confirm 验收 2 父会话等待交接确认时新消息排队，确认先交接再按序插入 · 增加交接重新待发时的进程内事件断言，保留原有请求次数、交接内容和顺序断言。

核对结果：相关 Vitest 28 个文件、702 条通过。oxfmt、lint 和强制类型检查通过。未运行 Electron，远端 CI 未核实。协调者提交后仅单点核对这两条及其改动。

## 评审 · 2026-12-16 · 审过 19979256

结论：通过（第三次单点核对，只看审过 db6d1e1f 之后的修复，不计轮数；新上下文，只读，Codex）。第二次核对的 2 条 major 都修好了；`queue-held` 的 `handoff` 标记只在进程内传递，不进 IPC、renderer、磁盘或 Tape，旧调用方不传时行为不变。

突变：0 个（本轮未跑）。

- [建议] 子任务在 A 等确认时改址到 B 再发根消息，确认菜单误选子任务；子任务确认被拒、零新增请求，再点「立即发送」可正确确认根消息 · 证据：`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `holdReplaced` · 不修：按 owner 收口规则（不外发、不丢数据、用户可恢复）记入 plan 的 Open。

## owner 决定 · 2026-12-16 · 接口增补 queue-held.handoff

owner 原话「批准」（2026-12-16 Claude Code 对话，答「批准在 model-switch-confirm 里给「消息被拦下」事件加这个可选的交接标记吗？」）。spec 的「接口」与「修订记录」已补；实现见 19ffe319。

## 评审 · 2026-12-16 · 审过 2073b27c

结论：通过（单点核对 spec 补的 `queue-held.handoff` 接口行和修订记录，不计轮数；新上下文，只读，Codex）。接口行与 `events.ts`、`mailbox.ts`、`run-events.ts`、`queue.ts` 的实现一致；修订记录与 owner 决定一致。

突变：0 个（本轮未跑）。

## 验收核对 · 2026-12-16 · PR #157

- 版本为 `ccd479f8`，目标 `dev`，PR 已退出 draft。CI 运行 49722861137 的 `ci-ok` 通过，Linux Vitest 报告 7,390 条通过、0 条失败，其中包括点名本规格的用例及 02 专用目录回归共 77 条。Linux E2E 五个分片均通过。macOS 沙箱单测 384 条通过，macOS 桌面冒烟 16 条通过。菜单用例在 Linux 分片 2，以下菜单结论取自该分片逐条结果。
- 验收 1 通过。`model-selection.test.ts` 的首发预建复现让菜单在历史端点仍为空时点选，恢复后检查 `needs-confirm`、目标主机、原会话选择和原默认、确认前目标零请求、确认后实际请求携带首轮正文。
- 验收 2 · 切换与发送通过。`model-selection.test.ts` 的私网用例检查错主机和仅传意图的拒绝、会话与配置保持原值、正向确认和同模型改档且不发请求。移动端点用例核对直接发送、再选、待发出队、装配、改回原址、只换端口和排队中的配置变更，使用实际请求次数、主机、端口、首轮正文、队列和 Tape 断言。会话隔离、清空、重启与同主机换模型或厂商用例核对旧确认失效，重启用例另查 Tape 和配置内容。
- 验收 2 · 提问、恢复与交接通过。`model-selection.test.ts` 的续跑用例覆盖直接回答、审批答复、重启恢复、装配中改址和换端口。`question.test.ts` 查装配期间可停止，三种长回答都在确认前无文件、无回答结果，确认后正文完整且只落盘、写答复一次。`recovery.test.ts` 查确认前零请求、队列不重入，确认后先续跑再按原序插入，撤回后只清已失效的待发。`subagent-run.test.ts` 查允许与拒绝都须独立确认、父子不借用、重启与停止失效、父会话另问并只交接一次。`run-loop.test.ts` 查撤回最后一条消息后仍推送并回放交接确认。
- 验收 2 · 菜单及另开会话通过。`model-menu.spec.ts` 的三条规格用例都首次通过，覆盖后台补问、改址后重问、取消重选，以及迟到的改档预判和 `needs-confirm` 回包。`renderer-model-menu-race.test.ts` 查提交前和回包时的过期操作、切会话或卸载后的迟到回包、原确认页只跳转一次、改址后的子任务与主机以及根消息的确认对象。`session-store.test.ts` 查连续待发、清除重建和切回后的回包归属。另开空会话及运行中离开原会话的两个既有 E2E 用例均首次通过。
- 验收 3 通过。`model-choice-types.test.ts` 直接校验 IPC 契约，断言省略主机兼容、非空主机保留、空串拒绝及意图取值。
- 顺带修复 · 02 验收 32 通过。`workspace.test.ts` 的三条用例核对已有末级和上级链接、真实路径偏离时拒绝、真实目录可用。移除最后一个已选目录的用例还检查停止下探、不解析专用路径、原工作区与 Tape 保持原样。
- 规格「不防什么」的两个已知边界仍列在第 6、7 步的现场走查和 owner 验收范围。上述证据取自该提交的自动化测试报告与断言。

## 新突变验证 · 2026-12-16 · PR #157

在冻结到 `ccd479f8` 的隔离副本中逐个修改并还原。未改代码时，4 个相关 Vitest 文件的 149 条用例通过。每个结果均由相关用例的实际断言支持。CI 运行 49722861137 的 `mutants` 作业因没有登记而跳过，这次使用的是本机新增突变的报告。

| 原建议 | 实际变体与结果 |
|---|---|
| M1 · 验收 1 | `selectModelTurn` 把历史端点传为 `null`。首发预建用例收到成功而不是 `needs-confirm`，会话和默认模型的断言也失败。单独重跑这条用例，断言失败且无超时。 |
| M2 · 验收 2 | `selectModelTurn` 只检查确认值是否存在。错主机用例收到成功，A 改址到 B 的用例测到确认前第二次请求。相关文件有 2 条断言失败。 |
| M3 · 验收 3 | `sessionSelectModel` 取消主机的最短长度校验。原请求仍可解析，空主机用例断言失败。 |
| M4 · 验收 2 | 原建议所在的 `confirmationHost` 已移除 `chosen` 参数和同主机比较。适配为在 `selectModelTurn` 持有显式选择时跳过核对，即重现已有选择免问。直接回答、审批答复、重启恢复、只换端口和同主机换模型等用例都在应补问时收到成功。A 改 B 的用例在拒绝与 Tape 断言失败后也出现超时。 |
| M5 · 02 验收 32 | `dedicatedWorkspace` 遇非目录时停止循环并继续解析。移除最后一个所选目录的用例发现仍解析了专用路径。 |
| M6 · 02 验收 32 | `dedicatedWorkspace` 只拒绝空的解析结果。现存真实目录解析到非预期路径的用例发现原本应拒绝的操作返回成功。 |
| 菜单确认按钮 · 验收 2 | `ModelMenu` 的确认按钮省去确认主机参数。renderer 的 3 条用例均发现请求丢失显示的主机，覆盖子任务、切回根会话和根消息。该变体仅在 Vitest 核实，原 Electron E2E 取 CI 分片 2。 |

以上为实施核对记录。M2、M3、M5、M6 可交独立评审核对登记。M1 和适配后的 M4 在整份相关测试中也触发超时，CI 重放会把该报告判为异常，适合作为手工验证证据。

## StrykerJS 报告 · 2026-12-16 · PR #157

- 在 `ccd479f8` 的隔离副本用 StrykerJS 10.1.1、Vitest 5.0.1，以并发 1 运行。选用 5 个相关测试文件，初始运行 169 条通过。
- 扫描 4 个改动文件中的 5 处重点范围，即 `selectModelTurn` 的选择确认、`dedicatedWorkspace` 的逐级检查及实际路径、`sessionSelectModel` 的主机契约、`createRunConnector.confirmationHost` 的返回和 `ModelMenu` 的确认按钮。报告为 37 个变体中 36 个检出、1 个存活，得分 97.30%，无超时、无未覆盖项、无运行错误。用时 17 秒。已核对 JSON 汇总和源文件还原。
- 存活项来自 `createRunConnector.confirmationHost`。把 `destination === null` 替换成常量 `false` 后，原应返回 `null` 的路径改为返回以 `null` 为主机的元组。Stryker 本次只运行相关 Vitest，元组的主机违反 `RunConnector.confirmationHost` 声明的字符串类型。报告保留为范围内存活。

## 突变登记单点核对 · 2026-12-16 · PR #157

独立核对 `ccd479f8` 的实际条件、测试断言和原始报告。隔离副本的 4 个测试文件基线为 149 条通过，退出码 0。逐个替换并恢复，每次只跑登记的 Vitest 文件，5 次退出码均为 1。失败用例与原报告一致，均无超时、导入或钩子错误。这 8 条用例在 CI 运行 49722861137 的 Linux 未突变报告中也全部通过。以下登记块的原文各只匹配一处。

- 错主机和改址两条用例在应重问时收到成功，后者还测到多发一次请求。空主机用例测到空串能通过契约校验（M2、M3）。
- 移除最后一个目录时，上级链接仍触发专用目录解析。真实路径偏离时，原本应拒绝的操作成功。两条用例各检出一个变体（02 验收 32，M5、M6）。
- 确认按钮漏传主机时，子任务、切回根会话及根消息三条用例均检出请求缺少 `confirmedHost`。只登记 Vitest 变体，未运行 Electron 突变（M7）。

首发预建与已有选择免问两项保留本机验证记录。完整文件报告分别含 5 条和 3 条超时，无法作为可靠的整文件重放证据，不登记（M1、适配 M4）。

### 突变 M2 · model-switch-confirm 验收 2 · 门禁 test
文件：packages/kernel/src/loop/mailbox.ts
测试：apps/desktop/test/model-selection.test.ts
原文：
```ts
host !== accepted ||
```
改成：
```ts
!accepted ||
```

### 突变 M3 · model-switch-confirm 验收 3 · 门禁 test
文件：packages/contracts/src/ipc/session.ts
测试：packages/contracts/test/model-choice-types.test.ts
原文：
```ts
confirmedHost: z.string().min(1).optional(),
```
改成：
```ts
confirmedHost: z.string().optional(),
```

### 突变 M5 · 02 验收 32 · 门禁 test
文件：packages/kernel/src/loop/mailbox.ts
测试：packages/kernel/test/session/workspace.test.ts
原文：
```ts
if (entry.kind !== 'dir') throw new Error('Invalid dedicated workspace path')
```
改成：
```ts
if (entry.kind !== 'dir') break
```

### 突变 M6 · 02 验收 32 · 门禁 test
文件：packages/kernel/src/loop/mailbox.ts
测试：packages/kernel/test/session/workspace.test.ts
原文：
```ts
if (real !== dedicated) throw new Error('Invalid dedicated workspace location')
```
改成：
```ts
if (real === null) throw new Error('Invalid dedicated workspace location')
```

### 突变 M7 · model-switch-confirm 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx
测试：apps/desktop/test/renderer-model-menu-race.test.ts
原文：
```ts
choose(view.choice, view.intent, view.host, view.child)
```
改成：
```ts
choose(view.choice, view.intent, undefined, view.child)
```

## 整合 · 2026-12-16 · PR #157

- 独立评审核对 7f40a4b7 的运行 49730961442，12 项检查全部通过，含旧版复现、桌面测试及 ci-ok。任务 153196728942 检出 M2、M3、M5、M6、M7。M1 和适配 M4 仍只计本机结果。合并提交为 4cd45cef。
- 对照规格「资源预算」复核，确认信息仅按原有根会话和活跃子会话分别保留一份，路径检查按层级提前停止。相关断言、StrykerJS 检出与存活项见前文。统一走查仍须核对两项已知边界。
