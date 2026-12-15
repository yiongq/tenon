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
