# fix-search-walk · plan

## 当前 / 需要你

当前：第 2 步。挑刺评审和可测性试译的发现都已处置，等 owner 批准。
需要你：读 spec 的「给你看的一页」，定 D1、D2，回「fix-search-walk 改 ready，D1、D2 按推荐」。

## 步骤

- [x] 1. 核对现有代码和条款，跑探针 P1、P2，写草稿、决策卡和依据。
- [ ] 2. 挑刺评审和可测性试译，处理发现。owner 定 D1、D2 并点名改 ready。
- [ ] 3. 依赖 2。先写验收 1、2、8 的失败用例，名字带「复现」。
- [ ] 4. 依赖 3。改 `files.ts` 的 `walkFiles`，完成验收 3–5、9–11、15。`sensitive.test.ts`、`volfs.test.ts` 跟着改调用方式，在 log.md 记「测试改动」。
- [ ] 5. 依赖 4。改 `glob.ts`、`grep.ts`，完成验收 1、2、6–8、13、16。
- [ ] 6. 依赖 5。改工具说明和结果文字，升提示层版本，完成验收 12 的登记。核对 02、05 的回链。
- [ ] 7. 跑项目检查。规格、安全、突变三个视角分别独立评审，再由新上下文汇总。
- [ ] 8. 依赖 7，经 D1 批准。跑基线评测，结果放进同一个 PR。跑验收 14。
- [ ] 9. 准备走查：核对每条验收的证据。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-24 · 分支 `fix/search-skips`，从 dev 的 c8b6954c 开出，只有文档。下一步：owner 定 D1、D2 并点名改 ready，然后第 3 步。先同步 dev。代码没有动，owner 批准 ready 前不动。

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
