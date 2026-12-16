# model-switch-confirm · plan

## 当前 / 需要你

当前：2026-12-16 · draft。PR #157 第 3 轮（最后一轮）评审不通过。仅修复删除暂停中的本机厂商后历史端点失效的 blocker，待协调者提交和核验。4 条 major 均未改动。
需要你：请裁决 4 条 major。建议现在修长回答重试丢正文、恢复续跑吞新消息和另开会话的迟到回包关闭新确认页。子会话审批重复确认需 owner 定独立授权方式，保持禁止借用根会话确认。

## 步骤

- [x] 1. 写两处复现，修复显式选择与专用目录校验，保留原确认界面。
- [x] 2. 整理增补、授权与实施记录，给原用例补验收号，同步 02 页头、总览、阶段表与索引。
- [ ] 3. 协调者安排独立挑刺，核对首发与点选的先后顺序、数据去向和测试能否检出回归。处理发现后另做可测性试译，再请 owner 点名批准 ready。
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
| 3 | 单元 | claude-5-5-models 验收 16、model-switch-confirm 验收 3: selection intent is optional, validated, and separate from the kernel choice | test | macOS、Linux | — |

## 交接

2026-12-16 · 第 4 步。分支 `test/live-defect-repro`，最后一轮审过 `8e97a2a3`。本轮修复未提交、未推送。协调者提交后回填 blocker 的处置提交号，核对该提交的 CI 和 mutants。评审结论仍为不通过，不能合并。待 owner 裁决 4 条 major，独立挑刺与可测性试译仍待执行。

## Open

- 验收时核对规格「不防什么」的两项安全边界。
