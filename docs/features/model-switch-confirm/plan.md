# model-switch-confirm · plan

## 当前 / 需要你

当前：2026-12-16 · ready。PR #157 的 `ccd479f8` 已通过 CI 和 `ci-ok`，第 5 步已逐项核对测试断言与 CI 报告。第 4 步的新突变与 StrykerJS 报告已实跑，独立核对已登记 5 个 Vitest 变体，待对应提交的 CI 重放。
需要你：无。第 4 步完成后进入第 6 步，现场走查仍须另获 owner 授权。

## 步骤

- [x] 1. 写两处复现，修复显式选择与专用目录校验，保留原确认界面。
- [x] 2. 整理增补、授权与实施记录，给原用例补验收号，同步 02 页头、总览、阶段表与索引。
- [x] 3. 协调者安排独立挑刺，核对首发与点选的先后顺序、数据去向和测试能否检出回归。处理发现后另做可测性试译，再请 owner 点名批准 ready。
- [ ] 4. 跑相关单测和菜单端到端测试。三轮评审已用完，协调者仅对修复提交做单点核对，登记结论并回填突变编号。仅对改动文件跑 StrykerJS 报告。
- [x] 5. 对照验收逐条核对，含补确认菜单、另开空会话和专用目录回归。
- [ ] 6. 清理，核对预算、测试报告和门禁，准备现场走查。
- [ ] 7. owner 验收 → 改 Status

## 验收矩阵

| 验收号 | 层 | 测试用例名 | 门禁命令 | 平台 | 突变 |
|---|---|---|---|---|---|
| 1 | 集成 | 复现：本机首发预建中切到公网，下一轮未经确认携带首轮原文（02-agent-loop 验收 34、model-switch-confirm 验收 1） | test | macOS、Linux | M1（本机） |
| 2 | 集成 | 02 验收 34、model-switch-confirm 验收 2: private history requires confirmation of the exact public host, once | test | macOS、Linux | M2 |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 确认 A 后同一厂商改址 B，旧确认仍能换模型和发送历史 | test | macOS、Linux | M2、适配 M4（本机） |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 默认模型装配期间改址，次轮把本机历史发往 B | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 放出待发消息时%s期间改址，确认 A 却发往 B（取队列、装配） | test | macOS、Linux | — |
| 1、2 | 端到端 | model-switch-confirm 验收 1、2: needs-confirm reopens the menu, rechecks a moved host and allows cancelling and choosing again | test:e2e | macOS、Linux | — |
| 2 | 端到端 | 复现：model-switch-confirm 验收 2 迟到的改档预判覆盖已打开的待发确认 | test:e2e | macOS、Linux | — |
| 2 | 单元 | model-switch-confirm 验收 2 预建失败保留确认，成功发送用掉一次，清空会话作废 | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 确认后%s，未再点选就发送也要重新确认（直接改址、改回原址、同主机换端口） | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 客户端已为 A 创建，装配返回前改址 B 要重问 B | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 同主机换模型或厂商也不能沿用旧确认 | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 重启后旧选择不能恢复未使用的确认 | test | macOS、Linux | — |
| 2 | 集成 | model-switch-confirm 验收 2 清空会话后，同一会话号的新历史不能沿用旧确认 | test | macOS、Linux | — |
| 2 | 集成 | model-switch-confirm 验收 2 同模型重选可发送，只有本会话能使用确认 | test | macOS、Linux | — |
| 2 | 端到端 | 复现：model-switch-confirm 验收 2 待发刷新中发起的选择迟到返回 needs-confirm，覆盖已显示的待发确认 | test:e2e | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 提问续跑%s不能把历史发往未确认地址（02 验收 34） | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 排队中的确认不能授权点击后才改出的端口（%s） | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 待发刷新期间的旧选择不能提交或关闭新确认页（%s） | test | macOS、Linux | — |
| 2 | 单元 | model-switch-confirm 验收 2 续跑复核期间停止不等装配，不写回答或发送（02 验收 34） | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 · 02 验收 34 删除提问暂停中的本机厂商，续跑失败后切公网仍须确认 | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 · 02 验收 34 旧记录的无效端点 %s 不能覆盖本机历史或免除确认 | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 · 02 验收 34 续跑装配地址无法解析时禁止请求并保留原端点 | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 · 02 验收 34 普通轮次的无效装配地址不能覆盖历史 | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 长回答被拦后只在确认通过时落盘一次（%s） | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 恢复后发送被拦，确认先续跑再按序插入新消息 | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 子任务审批单独确认，根确认不可借用也不被消耗（%s） | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 子会话获准后父会话另问，确认后只交接一次 | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 待发确认标明子任务和主机，只提交给该子会话 | test | macOS、Linux | M7 |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 子任务待批时根会话的新消息仍由根会话确认 | test | macOS、Linux | M7 |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 根消息待发与下一次同主机审批待发区分 | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 另开会话的旧操作不得关闭新确认或跳走（%s） | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 另开会话后切换会话，旧成功回包不能跳走（%s） | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 父会话等待交接确认时新消息排队，确认先交接再按序插入 | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 撤回恢复队列的待发项后确认只清待发，零请求 | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 子任务待批时切回根会话，重新挂载后仍确认根消息 | test | macOS、Linux | M7 |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 切回后才收到根消息待发回包，只标记原待发（%s） | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 已有同主机待发时，根消息迟到回包不能覆盖新子任务确认（%s，%s） | test | macOS、Linux | — |
| 2 | 单元 | 复现：model-switch-confirm 验收 2 交接期间撤回最后一条消息后仍推送并回放交接确认 | test | macOS、Linux | — |
| 3 | 单元 | claude-5-5-models 验收 16、model-switch-confirm 验收 3: selection intent is optional, validated, and separate from the kernel choice | test | macOS、Linux | M3 |
| 02 验收 32 | 单元 | 复现：移除最后一个所选目录时，专用目录上级的链接让工作区改道（02 验收 32） | test | macOS、Linux | M5 |
| 02 验收 32 | 单元 | 02 验收 32: an existing real dedicated directory is accepted only at the expected path | test | macOS、Linux | M6 |

## 交接

2026-12-16 · `test/live-defect-repro` 基于 `ccd479f8`。验收证据对照 CI 运行 49722861137。原建议的 6 个变体及菜单按钮变体均有断言失败，StrykerJS 重点范围报告为 36 个检出、1 个存活。结果见 log「验收核对」「新突变验证」「StrykerJS 报告」。保留「审过 2073b27c」的独立核对记录。M2、M3、M5、M6、M7 已登记，M1 和适配 M4 因整文件测试有超时仅保留本机证据，见 log「突变登记单点核对」。协调者核对登记后提交的 CI，再进第 6 步。

## Open

- 子任务在 A 等确认时改址到 B 再发根消息，确认菜单误选子任务（不外发，再点「立即发送」可恢复）。后续区分本次发送产生的新待发与过期回包（`SessionStore` 的 `holdReplaced`）。来源：log「评审 · 2026-12-16 · 审过 19979256」。
- 本 PR 后续核对若有新发现，不会把历史发往未确认主机、不丢数据且用户能自行恢复的，记入 Open 以后再做，不挡合并。会外发或丢数据的仍先修（owner 2026-12-16「按建议」）。
- 无审批卡的子任务恢复项保持拦截、零请求。需要时另写小 spec 给待发事件加可选目标子会话号（owner 2026-12-16 选 A）。
- 验收时核对规格「不防什么」的两项安全边界。
