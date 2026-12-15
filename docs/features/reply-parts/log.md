# reply-parts · 记录

## 评审 · 2026-12-15 · 审过 a3cda22d

结论：不通过（原结论「改完再批」）。评审者为另一个只读 Codex 会话，核对该提交相对 `origin/dev` 的八份文档、七个原型画面、设计系统、旧规格与代码。

突变：0 个。本轮只审规格，未运行实现突变。

以下编号沿用评审原文。修订指本轮草稿，尚待协调者提交及复核，不代表复审通过。

| 编号 | 级别 | 证据与处置 |
|---|---|---|
| B1 | blocker | 原稿 23 条验收含文件访问和不可恢复的反馈覆盖、删除。owner 决定拆三份。本份缩为四块、15 条，文件操作另归 heavy。反馈档位交 owner，见下文。 |
| B2 | blocker | 原定位通道与架构总览「信任边界」冲突。已从本份接口和计划移除，验收 8 禁止传路径、探测存在性。用户操作、受保护位置和存在性泄露交 file-actions 审查。 |
| B3 | blocker | 核验后至系统定位前仍可换目标。已移除定位流程，身份复核、变化拒绝、竞态测试和残余风险取舍归 file-actions，见总参考「以后再说」。 |
| B4 | blocker | 原答复未写卡号。撤销批量已定标记，交 owner 按两份规格分别点名，难退项须逐卡独立作答。见 decisions.md「owner 原话」。 |
| M1 | major | `apps/desktop/src/renderer/src/runtime/thread-model.ts` → `userMessage` 可忽略另一窗口的用户消息。转 reply-feedback，用两窗连续发送复现，核实持久轮次前禁交，不能让第二轮覆盖首轮。 |
| M2 | major | `packages/contracts/src/ipc/session.ts` → `messageRowSchema` 只要求非空。转 reply-feedback，提交、批查和响应须共用单号格式及上限，覆盖旧号与超长输入。 |
| M3 | major | `packages/contracts/src/route.ts` → `registerRoute` 透传异常，`apps/desktop/src/main/log/watch.ts` → `logRouteFailures` 可记录原文。反馈转 reply-feedback，定位转 file-actions。各自在路由内捕获异常，用路径和说明哨兵核对响应及日志。 |
| M4 | major | 写入延迟时 Esc 含义不明。转 reply-feedback，需明确提交中关框、焦点、失败保留草稿及迟到结果，补延迟写入用例。 |
| M5 | major | 原验收同时要求不改外链框和限制焦点。已在「链接与文件名」、验收 7、14 分开，外链焦点只记录，弹框内循环和主动归位仅属反馈。 |
| M6 | major | 原验收只核对两处左缘相同。已按设计系统「对话里怎么对齐」和画面 3.5、8.4 在验收 1、3 加入相对输入框的 DOM 测量、最大宽度及 32 + 8 的首行位置。 |
| M7 | major | `apps/desktop/src/renderer/src/runtime/session-store.ts` → `readCurrent` 原先混同失败和空值。本份计划先做待答状态，分支编写用例，合并后跑 e2e。反馈接入依赖本份的操作栏基线、反馈契约、主进程路由及表单，须在其计划另列。 |
| m1 | minor | 画面 8.7 收起下拉后可见本机说明前的电脑图标。转 reply-feedback，核对图标 14px、间距 6px 和收起状态。 |
| m2 | minor | 原交接与被审提交不符。已在 plan「交接」分开写被审提交、本轮工作区、待复核和未核实事项。 |

owner 回复：2026-12-15 · 「拆成三份」 · 对话。文件动作归 file-actions，赞踩和本机保存归 reply-feedback。原「都照推荐」不充作逐卡确认。

反馈选档仍需确认。独立建库解决了与 Tape 耦合的问题，但原稿「本机反馈与回退」和验收 17、23 仍规定空表覆盖旧说明、随会话永久删除及中断补清。按 SDD「选档」取最高档，保留两项行为应升 heavy。待确认后再建稿并配对两处增补。

编号兼容性线索：`apps/desktop/src/main/index.ts` 的 `createSessionService` 装配自 `24b01f91` 即传入 `randomUUID`，`packages/kernel/src/loop/mailbox.ts` 在 `9cc62a15` 已用 `ids.uuid()` 产生新号，重发可复用旧号。现有读取契约不能保证所有历史编号符合 UUID，需为不兼容编号规定只读降级，不能误绑或改写历史。

### 处置更新 · 2026-12-15

owner 回复：2026-12-15 · 「reply-parts D1–D9 按推荐」 · 对话。B4 已取得点名原话，覆盖拆分后的九张卡，均容易退。单项文件菜单为 agent 自定，owner 未否决。规格仍为 draft。

owner 回复：2026-12-15 · 「按推荐」 · 对话。协调者明确推荐 C，owner 选择本轮只做 reply-parts。B1 的反馈选档不再阻塞本轮，不建反馈规格，不挂存储和删除回链。若重启时保留不可恢复的覆盖与删除，按 heavy 处理。

M1–M4、m1 随赞、踩、反馈框和本机保存一起登记到[总参考「以后再说」](../../architecture/master-reference.md#以后再说)。重启时一并核对双窗口归属、编号格式与上限、异常脱敏、提交中关闭规则和本机说明图标。M3 的文件操作部分仍归 file-actions。

本轮修订尚未复审。协调者会另开只读会话复审，以上处置不改变对 `a3cda22d` 的原评审结论。
