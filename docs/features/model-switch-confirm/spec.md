# 切换公网模型前确认历史去向

Status: draft
Tier: heavy — 确认决定本机或私网的会话历史能否发往公网，涉及安全边界和 Tape 选择事实的写入条件。按「本项目补充」第 2、3 条升档。
Changes: 02 §6 desktop 与 contracts 接线（增补）；02 §主进程与 kernel 的循环接口（增补）；02 §模型选择（增补）；02 §模型菜单与输入框（增补）

## 给你看的一页

做什么：即使在本机模型准备第一条请求时切到公网模型，也要在历史发出前确认目标主机。

你会看到：如果点选时菜单还不知道历史去向，后台会让菜单补问一次。仍可切换、取消或另开空会话。

不做：不换确认界面，不改默认模型的写入规则，不改历史记录格式。

代价和已知限制：选择可能要等首发准备结束。确认来自菜单，已被控制的界面仍能伪造点击。专用目录路径含链接会被拒绝，本次只检查选用时的位置，不能锁住之后的文件系统变化。

要你定的：一张涉及已合入接口、难回退的决策卡，已按推荐获批。自定一项复核时点。规格状态和现场验收另定。

怎么算做完：首发期间点选也能拦住未确认的公网请求（验收 1）。确认只认目标主机，同一主机改档不重复问（验收 2）。原请求仍能解析，空主机被拒（验收 3）。

范围对照：没有多做。专用目录只记录已有要求的修复。

## 外部依据

无外部依赖，未调研。原有行为见 [02](../../architecture/02-agent-loop/spec.md)「模型选择」的「数据去向」和[模型目录](../claude-5-5-models/spec.md)「跟随最新」的「谁写指针」。仓库内的复现依据见 [evidence.md](./evidence.md)。

## 接口

只列增量。进程间消息（IPC）由 contracts 校验，kernel 的选择结果由主进程转换。

- `session.selectModel` 请求增加 `confirmedHost?: string`，给出时至少一个字符。响应为 `ProviderWriteResult | { ok: false, code: 'needs-confirm', host: string }`，其中 `host` 非空。
- `SelectModelQuery` 增加 `readonly confirmedHost?: string`，与 `choice` 同级。`SessionService.selectModel(q: SelectModelQuery): Promise<SelectModelResult>`，结果为 `{ readonly profile: Profile } | { readonly needsConfirm: { readonly host: string } }`。
- `RunConnector` 增加同步可选方法 `confirmationHost?(previousOrigin: string | null, target: ProviderId, chosen: ProviderId | null): string | null`。桌面宿主提供此方法，返回应确认的主机或 `null`。

## 对 02 的增补

1. **6 desktop 与 contracts 接线 · 给会话选模型**。沿用现有请求、成功和写入错误分支。只有在确认页点「切换」时才把页面显示的主机作为 `confirmedHost` 传给主进程。原操作的 `intent` 保留，点行或缺省照常更新默认，只改档和确认待发轮次保留默认。`intent` 本身不能证明确认过主机。
2. **主进程与 kernel 的循环接口**。菜单读事实时，排在前面的首发可能还没记下本机端点。以往显式选择一旦写入，下一轮就信任它。现在 kernel 在根会话串行队列轮到该选择时，先读最新会话事实。已建会话用最近一次模型实际使用的端点，旧记录缺端点时沿用该厂商当前端点的回退规则。把它、目标厂商和已有显式选择的厂商交给桌面宿主，以当前配置判定。新会话草稿仍按原规则处理。
3. **模型选择 · 数据去向**。历史在回环或私网、目标为公网时须确认。当前会话已有显式选择且其厂商当前主机与目标相同，沿用同主机免问规则。否则，缺少确认或主机不完全相等时，kernel 返回 `{ needsConfirm: { host } }`。主进程返回 `{ ok: false, code: 'needs-confirm', host }`。本次不写选择或默认，不释放待发消息。匹配后按原规则写选择、释放待发消息并返回实际形态。确认主机不进入会话追加日志（Tape）、草稿选择或默认配置。
4. **模型菜单与输入框**。收到 `needs-confirm` 就在原菜单展示返回的主机，保留原选择和操作。点「切换」重试时仍要复核，目标变了就重问。取消保留原选择。「用新模型开新会话」沿用原离开流程和新会话号，不带旧内容或旧确认。

实现位置：packages/contracts/src/ipc/session.ts → sessionSelectModel
实现位置：packages/kernel/src/loop/mailbox.ts → selectModelTurn
实现位置：apps/desktop/src/main/run-assembly.ts → createRunConnector
实现位置：apps/desktop/src/main/model-routes.ts → registerModelRoutes
实现位置：apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx → ModelMenu

## 顺带修复的已实施缺陷

仅恢复 02「工作区」验收 32，不增补该节或变更接口。

- 复现与根因。首次选用专用目录，或移除最后一个所选目录时，预存的末级或上级链接曾被解析为其他真实目录，再被当作专用工作区。
- 修法。`packages/kernel/src/loop/mailbox.ts` 的 `dedicatedWorkspace` 通过宿主逐级检查已有目录项，遇链接或非目录立即报错，不继续向下查。解析结果必须等于宿主给出的预期路径，否则报错。失败保留原工作区与 Tape，缺失目录仍延迟创建。
- 测试。`packages/kernel/test/session/workspace.test.ts` 的「复现：预存链接把未授权目录变成专用工作区」「复现：移除最后一个所选目录时，专用目录上级的链接让工作区改道」及「02 验收 32: an existing real dedicated directory is accepted only at the expected path」。

## 一直要成立的规矩

- 需要确认时，确认前对目标主机零次请求。立即发送、排队自动发送和失败重试都不能读到被拒的选择。
- `confirmedHost` 不进入 `session/model_choice_set`，已在进行中的轮次和续跑仍用原模型。
- 另开会话不重放旧历史，原会话的选择不变。

## 防谁和怎么定级

- 保护什么：会话历史不得静默外发，专用工作区不得指向未经选择的目录。
- 边界：渲染端数据可能过时。主进程校验请求与目标地址，kernel 核对历史和选择。文件系统由宿主检查。见架构总览「信任边界」。
- 防谁：正常用户可在首发等待时操作菜单，无需额外权限。能预置链接的本机进程还可能改变目录解析结果。
- 不防什么：已控制渲染端的进程能伪造相符的主机，字符串无法证明真人点击，仍依赖窗口隔离。选用后并发替换目录超出本次预存链接检查，实际读写仍由文件工具和沙箱守卫。
- 资源预算：每次请求至多带一个确认主机，空串或类型错误由契约拒收。该字段没有单独的长度上限或超时，只与主进程算出的主机同步比较一次，不用它解析地址或查询网络。专用路径最多逐级查到首个缺失或无效项。
- 定级：普通操作使历史未经确认发往公网，泄漏无法收回，属 blocker。需本机预置链接才能改变工作区，或选择被误拒、重选可恢复，属 major。只影响表述且不影响确认对象和结果的属建议。

## 验收标准

1. 暂停本机首发预建，菜单尚未读到端点时选公网模型。首发恢复后返回 `needs-confirm` 和目标主机，会话与默认模型未切换。再发一轮，目标主机仍为零次请求。确认该主机再发送，目标请求含首轮原文。
2. 私网历史转公网，给错主机或只给 `intent: 'confirm'` 都返回实际待确认主机，配置和会话选择不变。给对主机后可切换，随后同主机改档无需再确认，选择操作本身不额外发请求。
3. 原选择请求省略确认主机仍能解析。非空主机按原值传递，空串被拒。确认主机和操作意图独立于模型选择字段。

## 开放问题

无。

## 修订记录
