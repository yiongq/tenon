# fix-search-walk · plan

## 当前 / 需要你

当前：代码已合并（yiongq/tenon#182，b44cf034），场景 1–6 owner 都判为对，状态已改。收尾评审通过，留一条交 owner，答复前不合并收尾 PR。
需要你：走查方式算不算数。规则写明 heavy 规格「仍须现场」走查，这次是后台录制、你看截图判断。认可就回「fix-search-walk 这次看截图判断算数」；不认可就约时间现场重走 6 个场景。

## 步骤

- [x] 1. 核对现有代码和条款，跑探针 P1、P2，写草稿、决策卡和依据。
- [x] 2. 挑刺评审和可测性试译，处理发现。owner 定 D1、D2 并点名改 ready。
- [x] 3. 依赖 2。先写验收 1、2、8 的失败用例，名字带「复现」。
- [x] 4. 依赖 3。改 `files.ts` 的 `walkFiles`，完成验收 3–5、9–11、15。`sensitive.test.ts`、`volfs.test.ts` 跟着改调用方式，在 log.md 记「测试改动」。
- [x] 5. 依赖 4。改 `glob.ts`、`grep.ts`，完成验收 1、2、6–8、13、16。
- [x] 6. 依赖 5。改工具说明和结果文字，升提示层版本，完成验收 12 的登记。核对 02、05 的回链。
- [x] 7. 跑项目检查。规格、安全、突变三个视角分别独立评审，再由新上下文汇总。
- [x] 8. 依赖 7，经 D1 批准。跑基线评测，结果放进同一个 PR。跑验收 14。
- [x] 9. 准备走查：核对每条验收的证据。
- [x] 10. owner 验收 → 改 Status

## 交接

2026-12-26 · 代码都在 dev（b44cf034）。收尾分支 `docs/close-search-walk` 只有文档。下一步：owner 答复走查方式后，在 log.md 的收尾评审后面记「owner 回复」，清掉「需要你」，CI 全过后合并收尾 PR（owner 已授权）。

## Open

（无）

## 验收矩阵

每行一条验收，说明最低在哪一层测、由哪个门禁拦、被哪个突变盯着。突变编号等评审登记后补。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 集成 | 复现：fix-search-walk 验收 1 | test | M9 | macOS、Linux |
| 2 | 集成 | 复现：fix-search-walk 验收 2 | test | M9 | macOS、Linux |
| 3 | 集成 | fix-search-walk 验收 3 | test | M1 | macOS、Linux |
| 4 | 集成 | fix-search-walk 验收 4 | test | M2 | macOS、Linux |
| 5 | 集成 | fix-search-walk 验收 5 | test | M3 | macOS、Linux |
| 6 | 集成 | fix-search-walk 验收 6 | test | M4 | macOS、Linux |
| 7 | 集成 | fix-search-walk 验收 7 | test | M5 | macOS、Linux |
| 8 | 集成 | 复现：fix-search-walk 验收 8 | test | M6 | macOS、Linux |
| 9 | 集成 | fix-search-walk 验收 9 | test | M7 | macOS、Linux |
| 10 | 集成 | fix-search-walk 验收 10 | test | M8 | macOS、Linux |
| 11 | 集成 | fix-search-walk 验收 11 | test | — | macOS、Linux |
| 12 | 单元、门禁 | fix-search-walk 验收 12 | test、evals:gate | — | macOS、Linux |
| 13 | 集成 | fix-search-walk 验收 13 | test | — | macOS、Linux |
| 14 | live | 手跑，记录进 log.md | — | — | macOS |
| 15 | 集成 | fix-search-walk 验收 15 | test | M2 | macOS、Linux |
| 16 | 集成 | fix-search-walk 验收 16 | test | M6 | macOS、Linux |
