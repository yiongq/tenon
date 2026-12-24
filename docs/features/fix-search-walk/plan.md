# fix-search-walk · plan

## 当前 / 需要你

当前：第 7、8 步。三个视角的评审已处理完，全量检查通过，还差汇总评审。基线评测跑了 43 条有效记录，因智谱余额不足中断。
需要你：给智谱账户充值；定要不要放宽规矩第 2 条（评审 S1）。

## 步骤

- [x] 1. 核对现有代码和条款，跑探针 P1、P2，写草稿、决策卡和依据。
- [x] 2. 挑刺评审和可测性试译，处理发现。owner 定 D1、D2 并点名改 ready。
- [x] 3. 依赖 2。先写验收 1、2、8 的失败用例，名字带「复现」。
- [x] 4. 依赖 3。改 `files.ts` 的 `walkFiles`，完成验收 3–5、9–11、15。`sensitive.test.ts`、`volfs.test.ts` 跟着改调用方式，在 log.md 记「测试改动」。
- [x] 5. 依赖 4。改 `glob.ts`、`grep.ts`，完成验收 1、2、6–8、13、16。
- [x] 6. 依赖 5。改工具说明和结果文字，升提示层版本，完成验收 12 的登记。核对 02、05 的回链。
- [ ] 7. 跑项目检查。规格、安全、突变三个视角分别独立评审，再由新上下文汇总。
- [ ] 8. 依赖 7，经 D1 批准。跑基线评测，结果放进同一个 PR。跑验收 14。
- [ ] 9. 准备走查：核对每条验收的证据。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-24 · 分支 `fix/search-skips`，已同步 dev 的 1380b216。代码已完成，工作区干净，`pnpm check` 通过。下一步：充值后补跑第 15–20 题（`TENON_EVAL_TASKS`，各 3 次，两次合计不超过 10 元），过 `pnpm evals:gate`；规矩第 2 条定了以后，请新上下文做汇总评审；再推送开草稿 PR，完整 CI 全过后合并（owner 已授权）。

## Open

（无）

## 验收矩阵

每行一条验收，说明最低在哪一层测、由哪个门禁拦、被哪个突变盯着。突变编号等评审登记后补。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 集成 | 复现：fix-search-walk 验收 1 | test | — | macOS、Linux |
| 2 | 集成 | 复现：fix-search-walk 验收 2 | test | — | macOS、Linux |
| 3 | 集成 | fix-search-walk 验收 3 | test | — | macOS、Linux |
| 4 | 集成 | fix-search-walk 验收 4 | test | — | macOS、Linux |
| 5 | 集成 | fix-search-walk 验收 5 | test | — | macOS、Linux |
| 6 | 集成 | fix-search-walk 验收 6 | test | — | macOS、Linux |
| 7 | 集成 | fix-search-walk 验收 7 | test | — | macOS、Linux |
| 8 | 集成 | 复现：fix-search-walk 验收 8 | test | — | macOS、Linux |
| 9 | 集成 | fix-search-walk 验收 9 | test | — | macOS、Linux |
| 10 | 集成 | fix-search-walk 验收 10 | test | — | macOS、Linux |
| 11 | 集成 | fix-search-walk 验收 11 | test | — | macOS、Linux |
| 12 | 单元、门禁 | fix-search-walk 验收 12 | test、evals:gate | — | macOS、Linux |
| 13 | 集成 | fix-search-walk 验收 13 | test | — | macOS、Linux |
| 14 | live | 手跑，记录进 log.md | — | — | macOS |
| 15 | 集成 | fix-search-walk 验收 15 | test | — | macOS、Linux |
| 16 | 集成 | fix-search-walk 验收 16 | test | — | macOS、Linux |
