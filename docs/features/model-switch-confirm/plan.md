# model-switch-confirm · plan

## 当前 / 需要你

当前：2026-12-15 · draft。PR #157 第一轮独立代码评审不通过。已修用例名、装配期间改址和菜单竞态，新增后台补问测试，尚未提交或跑测。跨请求的主机绑定仍挡合并。
需要你：验收 2 要求「给对主机后可切换，随后同主机改档无需再确认」。请 owner 决定是否只在会话内存保留已核准的 `confirmedHost`。重启后未使用的确认需重问。不保留就无法区分确认 A 后改址 B 和已确认 B，历史可能误发。另请知悉既有装配改址漏洞待回归、主机字符串不能证明真人确认、专用目录在延迟创建前仍可被链接抢占。

## 步骤

- [x] 1. 写两处复现，修复显式选择与专用目录校验，保留原确认界面。
- [x] 2. 整理增补、授权与实施记录，给原用例补验收号，同步 02 页头、总览、阶段表与索引。
- [ ] 3. 解决跨请求主机绑定，协调者安排独立挑刺，核对首发与点选的先后顺序、数据去向和测试能否检出回归。处理发现后另做可测性试译，再请 owner 点名批准 ready。
- [ ] 4. 跑相关单测和菜单端到端测试。协调者另派独立评审，按规格、安全和突变核对实际提交，登记结论并回填突变编号。仅对改动文件跑 StrykerJS 报告。
- [ ] 5. 对照验收逐条核对，含补确认菜单、另开空会话和专用目录回归。
- [ ] 6. 清理，核对预算、测试报告和门禁，准备现场走查。
- [ ] 7. owner 验收 → 改 Status

## 验收矩阵

| 验收号 | 层 | 测试用例名 | 门禁命令 | 平台 | 突变 |
|---|---|---|---|---|---|
| 1 | 集成 | 复现：本机首发预建中切到公网，下一轮未经确认携带首轮原文（02-agent-loop 验收 34、model-switch-confirm 验收 1） | test | macOS、Linux | — |
| 2 | 集成 | 02 验收 34、model-switch-confirm 验收 2: private history requires confirmation of the exact public host, once | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 确认 A 后同一厂商改址 B，旧确认仍能换模型和发送历史 | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 默认模型装配期间改址，次轮把本机历史发往 B | test | macOS、Linux | — |
| 2 | 集成 | 复现：model-switch-confirm 验收 2 放出待发消息时%s期间改址，确认 A 却发往 B（取队列、装配） | test | macOS、Linux | — |
| 1、2 | 端到端 | model-switch-confirm 验收 1、2: needs-confirm reopens the menu, rechecks a moved host and allows cancelling and choosing again | test:e2e | macOS、Linux | — |
| 2 | 端到端 | 复现：model-switch-confirm 验收 2 迟到的改档预判覆盖已打开的待发确认 | test:e2e | macOS、Linux | — |
| 3 | 单元 | claude-5-5-models 验收 16、model-switch-confirm 验收 3: selection intent is optional, validated, and separate from the kernel choice | test | macOS、Linux | — |

## 交接

2026-12-15 · 第 3 步。分支 `test/live-defect-repro`，PR #157 审过 `42fc53c5`，CI 未核实。工作树未提交。先处理跨请求确认，当前确认 A 后改址 B 的测试预计仍红。协调者跑单测、在 CI 或虚拟机跑菜单端到端测试，并在提交后安排复审。仅只读推演 dev `8cc87577` 的装配竞态，旧代码验证交 CI。尚未执行突变、规格挑刺或可测性试译。

## Open

- 待 owner 决定跨请求主机绑定。验收时核对规格「不防什么」的两项安全边界。
