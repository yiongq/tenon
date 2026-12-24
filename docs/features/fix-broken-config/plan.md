# fix-broken-config · plan

## 当前 / 需要你

当前：已完成。代码已合并（yiongq/tenon#179，c8b6954c），走查 6 个场景 owner 都判为对，owner 2026-12-24 批准合并后改 implemented。
需要你：没有。

## 步骤

- [x] 1. 核对现有代码和条款，跑探针 P1，写草稿、决策卡和依据。
- [x] 2. 挑刺评审和可测性试译，处理发现。owner 定 D1 并点名改 ready。
- [x] 3. 依赖 2。先写验收 1、2 的失败用例，名字带「复现」。
- [x] 4. 依赖 3。改 `apps/desktop/src/main/host/profile.ts` 和 `fs.ts` 的 `replaceFile`，完成验收 1–9、11–14。`config-read-failure.test.ts` 里「a file that does not parse is read as the defaults and saved over」改成新行为，在 log.md 记「测试改动」。
- [x] 5. 依赖 4。写验收 10 的恢复用例。同步 `readConfigHeld`、`replaceFile` 的注释，核对 custom-vendors 和 00 的回链。
- [x] 6. 跑项目检查。规格、安全、突变三个视角分别独立评审，再由新上下文汇总。
- [x] 7. 准备走查：核对每条验收的证据。
- [x] 8. owner 验收 → 改 Status

## 交接

2026-12-24 · 代码都在 dev（c8b6954c）。没有剩下的工作。

## Open

（无）

## 验收矩阵

每行一条验收，说明最低在哪一层测、由哪个门禁拦、被哪个突变盯着。突变编号等评审登记后补。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 集成 | 复现：fix-broken-config 验收 1 | test | M2 | macOS、Linux |
| 2 | 集成 | 复现：fix-broken-config 验收 2 | test | — | macOS、Linux |
| 3 | 集成 | fix-broken-config 验收 3 | test | M1、M3 | macOS、Linux |
| 4 | 集成 | fix-broken-config 验收 4 | test | — | macOS、Linux |
| 5 | 集成 | fix-broken-config 验收 5 | test | M4 | macOS、Linux |
| 6 | 集成 | fix-broken-config 验收 6 | test | — | macOS、Linux |
| 7 | 集成 | fix-broken-config 验收 7 | test | — | macOS、Linux |
| 8 | 集成 | fix-broken-config 验收 8 | test | — | macOS、Linux |
| 9 | 集成 | fix-broken-config 验收 9 | test | — | macOS、Linux |
| 10 | 集成 | fix-broken-config 验收 10 | test | — | macOS、Linux |
| 11 | 集成 | fix-broken-config 验收 11 | test | — | macOS、Linux |
| 12 | 单元 | fix-broken-config 验收 12 | test | — | macOS、Linux |
| 13 | 集成 | fix-broken-config 验收 13 | test | M6 | macOS、Linux |
| 14 | 集成 | fix-broken-config 验收 14 | test | M5 | macOS、Linux |
