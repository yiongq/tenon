# fix-broken-config · plan

## 当前 / 需要你

当前：第 2 步。挑刺评审复核通过，可测性试译的 31 处已处置，等 owner 批准。
需要你：读 spec 的「给你看的一页」，定 D1，回「fix-broken-config 改 ready，D1 按推荐」。

## 步骤

- [x] 1. 核对现有代码和条款，跑探针 P1，写草稿、决策卡和依据。
- [ ] 2. 挑刺评审和可测性试译，处理发现。owner 定 D1 并点名改 ready。
- [ ] 3. 依赖 2。先写验收 1、2 的失败用例，名字带「复现」。
- [ ] 4. 依赖 3。改 `apps/desktop/src/main/host/profile.ts` 和 `fs.ts` 的 `replaceFile`，完成验收 1–9、11–14。`config-read-failure.test.ts` 里「a file that does not parse is read as the defaults and saved over」改成新行为，在 log.md 记「测试改动」。
- [ ] 5. 依赖 4。写验收 10 的恢复用例。同步 `readConfigHeld`、`replaceFile` 的注释，核对 custom-vendors 和 00 的回链。
- [ ] 6. 跑项目检查。规格、安全、突变三个视角分别独立评审，再由新上下文汇总。
- [ ] 7. 准备走查：核对每条验收的证据。
- [ ] 8. owner 验收 → 改 Status

## 交接

2026-12-24 · 分支 `fix/broken-config`，从 `fix/empty-failed-result` 的 e392909c 开出，只有文档。下一步：owner 定 D1 并点名改 ready，然后第 3 步。#178 合并后先同步 dev。代码没有动，owner 批准 ready 前不动。

## Open

（无）

## 验收矩阵

每行一条验收，说明最低在哪一层测、由哪个门禁拦、被哪个突变盯着。突变编号等评审登记后补。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 |
|---|---|---|---|---|
| 1 | 集成 | 复现：fix-broken-config 验收 1 | test | — |
| 2 | 集成 | 复现：fix-broken-config 验收 2 | test | — |
| 3 | 集成 | fix-broken-config 验收 3 | test | — |
| 4 | 集成 | fix-broken-config 验收 4 | test | — |
| 5 | 集成 | fix-broken-config 验收 5 | test | — |
| 6 | 集成 | fix-broken-config 验收 6 | test | — |
| 7 | 集成 | fix-broken-config 验收 7 | test | — |
| 8 | 集成 | fix-broken-config 验收 8 | test | — |
| 9 | 集成 | fix-broken-config 验收 9 | test | — |
| 10 | 集成 | fix-broken-config 验收 10 | test | — |
| 11 | 集成 | fix-broken-config 验收 11 | test | — |
| 12 | 单元 | fix-broken-config 验收 12 | test | — |
| 13 | 集成 | fix-broken-config 验收 13 | test | — |
| 14 | 集成 | fix-broken-config 验收 14 | test | — |
