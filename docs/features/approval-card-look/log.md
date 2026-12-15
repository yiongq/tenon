# approval-card-look · 记录

## 评审 · 2026-12-15 · 审过 00ce59e9

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

标题一项按 owner 指定的第一种方案处理，保留原中英文标题及①②③原文，不替换 command-undo-copy。以下处置只指草稿修订，尚未复审。

发现：

- [blocker] 连接器参数缩短预览后，关键信息不可见仍能直接批准 · 证据：`docs/features/approval-card-look/spec.md` §对象和说明、验收 7、10；`docs/architecture/02-agent-loop/spec.md` §最小审批卡⑤、验收 36 要求参数默认展开。用九行参数推演，收件人位于 120px，原 240px 预览可见，新 100px 预览隐藏，但 `lib/approval-card.ts` 的默认焦点和回车判定均为允许 · 保留完整参数的默认展示，若坚持折叠后仍可批准，须将知情审批风险单独交 owner 裁决。 · 已修 8363f709
- [blocker] 新审批标题违反另一份已冻结规格的逐字约束 · 证据：`docs/features/command-undo-copy/spec.md` §一直要成立的规矩要求审批标题及①②③与改动前逐字相同；`docs/features/approval-card-look/spec.md` §对 02 §最小审批卡的替换与增补修改了普通标题，但页头只列 `Related`，旧稿也没有对应回链 · 补齐双向替换声明，仅放宽可拆分的呈现条款，保留原有权限语义。 · 已修 8363f709
- [major] 重跑命令与沙箱不可用的授权期限缺少对照验收 · 证据：`docs/features/approval-card-look/spec.md` §对象和说明、验收 4；`docs/architecture/04-sandbox/spec.md` §不变量第 18 条允许沙箱不可用时复用同条件下的会话授权，实际调用 `grants.ts` 的 `answerScope` 得到 `elevated → once`、普通 `command + unavailable → session` · 分开写明两种卡的风险句和期限，分别断言按钮文字与真实授权范围。 · 已修 8363f709
- [major] heavy 验收矩阵遗漏单元测试门禁 · 证据：`docs/features/approval-card-look/plan.md` §验收矩阵将验收 4、6、8–11、13 全列为 `test:e2e`，但 `spec.md` §验收标准明确引用渲染端单测，尤其验收 10 的不可逆连接器组合只能通过构造渲染输入验证 · 补列对应的 `test` 门禁和用例名，区分可由 CI 重放的单元突变与手跑桌面突变。 · 已修 8363f709

## 评审 · 2026-12-15 · 审过 adf34bcb

结论：不通过。评审者为另一个只读的 Codex 会话，第二轮。

突变：0 个。spec 阶段不跑突变

发现：

- [blocker] 长命令重新判定换卡后，新增风险警告可能留在视口外 · 证据：`docs/features/approval-card-look/spec.md` §外壳与折叠、§命令风险与期限、验收 11；`ComposerSlots.tsx` 的 `CardSlot` 只给内层卡设置请求键，外层滚动容器复用，长命令滚到底后若重判为沙箱不可用，新卡顶部的警告可能不可见，400ms 后仍可批准 · 要求换请求时滚动位置归顶，补测旧卡滚到底、重判新增警告、换卡后警告可见且防误点重新生效。 · 已修 ce664002

## 评审 · 2026-12-15 · 审过 cfb27958

结论：通过。评审者为另一个只读 Codex 会话，第三轮，也是本 spec 的最后一轮；第二轮 blocker 复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。
