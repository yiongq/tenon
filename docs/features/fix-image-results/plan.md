# fix-image-results · plan

## 当前 / 需要你

当前：第 12 步。图片修复在 PR yiongq/tenon#177，等完整 CI 全过后合并。空的失败结果和空白消息（验收 17、18）在分支 `fix/empty-failed-result`，已写完、实测过，还没推送。
需要你：合入后走一遍验收 16，再回「fix-image-results 改 implemented」。

## 步骤

- [x] 1. 核对厂商事实和现有条款，写草稿、决策卡、依据和验收矩阵。
- [x] 2. 挑刺评审和可测性试译，处理发现。owner 定 D1–D4 并点名改 ready。
- [x] 3. 依赖 2 和 D2。跑探针 P1，结果写进 evidence.md。返回 400 就停下，改规格再请 owner 确认。
- [x] 4. 依赖 3。先写验收 1–4、8 的失败用例，名字带「复现」。再写 `packages/kernel/src/provider/wire/image.ts` 和验收 6、7、9 的单测。
- [x] 5. 依赖 4。改 `openai-chat.ts` 的 `encodeMessages`，完成验收 1–5、9、10、12、13。`openai-chat.test.ts` 里「refuses an image anywhere a user message cannot carry it」的工具结果那一半改为新行为，在 log.md 记「测试改动」。
- [x] 6. 依赖 4。改 `anthropic-messages.ts` 的 `toolResult` 和 `resultBlocks`，完成验收 2、4、6–10。
- [x] 7. 依赖 4。改 `compaction.ts` 的 `estimateInput`，完成验收 11。
- [x] 8. 依赖 5、6。`WIRE_MODEL_FIELDS` 加字段，字段守护用例的样例加一张工具结果里的图片。三个版本各加一，`encoder-version.test.ts` 两条线路各开新样例表，含一张被拒的图片。同步 `definitions.test.ts`、`vendor-blocks.test.ts`、`version.test.ts` 里写死的版本号，逐条记「测试改动」（验收 14、15）。
- [x] 9. 经 D2 批准后跑基线评测，结果放进同一个 PR。
- [x] 10. 更新 `docs/reference/vendors.md` 的智谱、Anthropic 图片条目，核对 02 和 custom-vendors 的回链、入口页和总参考。
- [x] 11. 跑项目检查。对改动的文件跑 StrykerJS，只出报告。对照规格、安全、突变三个视角分别独立评审，再由新上下文汇总。
- [ ] 12. 对照验收逐条核对，跑验收 16 的真实接口验证。
- [ ] 13. 清理临时材料，核对预算、回链和检查结果。
- [ ] 14. owner 验收 → 改 Status

## 交接

2026-12-24 · 分支 `fix/empty-failed-result`，从 `fix/image-results` 的 9e368955 开出，工作区干净。下一步：#177 合并后同步 `dev`，重跑 `pnpm check`，请新上下文评审 9e368955 之后的改动并写评审记录，再推送开草稿 PR，完整 CI 全过后合并（owner 已授权）。图片修复还剩验收 16 的真实接口验证和 owner 验收。

## Open

（无）

## 验收矩阵

每行一条验收，说明最低在哪一层测、由哪个门禁拦、被哪个突变盯着。突变编号等评审登记后补。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 集成 | 复现：fix-image-results 验收 1 | test | — | macOS、Linux |
| 2 | 集成 | 复现：fix-image-results 验收 2 | test | — | macOS、Linux |
| 3 | 集成 | 复现：fix-image-results 验收 3 | test | — | macOS、Linux |
| 4 | 集成 | 复现：fix-image-results 验收 4 | test | — | macOS、Linux |
| 5 | 集成 | fix-image-results 验收 5 | test | — | macOS、Linux |
| 6 | 单元 | fix-image-results 验收 6 | test | — | macOS、Linux |
| 7 | 单元 | fix-image-results 验收 7 | test | — | macOS、Linux |
| 8 | 集成 | 复现：fix-image-results 验收 8 | test | — | macOS、Linux |
| 9 | 单元 | fix-image-results 验收 9 | test | — | macOS、Linux |
| 10 | 单元 | fix-image-results 验收 10 | test | — | macOS、Linux |
| 11 | 单元 | fix-image-results 验收 11 | test | — | macOS、Linux |
| 12 | 单元 | fix-image-results 验收 12 | test | — | macOS、Linux |
| 13 | 集成 | fix-image-results 验收 13 | test | — | macOS、Linux |
| 14 | 单元 | fix-image-results 验收 14 | test | — | macOS、Linux |
| 15 | 单元、门禁 | fix-image-results 验收 15 | test、evals:gate | — | macOS、Linux |
| 16 | live | 手跑，记录进 log.md | — | — | macOS |
| 17 | 集成 | 复现：fix-image-results 验收 17 | test | — | macOS、Linux |
| 18 | 集成 | 复现：fix-image-results 验收 18 | test | — | macOS、Linux |
