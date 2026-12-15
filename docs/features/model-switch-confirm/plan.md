# model-switch-confirm · plan

## 当前 / 需要你

当前：2026-12-15 · 规格为 draft。两处修复已实施，未提交，待验证与独立评审。接口增补已有 owner 授权，原话见 [log.md](./log.md)。
需要你：目前无。协调者另派评审，完成挑刺和可测性试译后再请 owner 点名批准 ready。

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
| 3 | 单元 | claude-5-5-models 验收 16、model-switch-confirm 验收 3: selection intent is optional, validated, and separate from the kernel choice | test | macOS、Linux | — |

## 交接

2026-12-15 · 从第 3 步接手。分支 `test/live-defect-repro`，基于 `8cc87577`。原暂存区只有两条早期复现，评审要看全部工作树差异和新规格文件。本次无提交，远端 PR 与 CI 未核实。Vitest、Electron 和真实模型均未运行。用假数据现场走查，未获授权不启动本机 Electron。

## Open

无。
