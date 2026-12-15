# settings-pages · 记录

## 评审 · 2026-12-15 · 审过 e7c55123

结论：不通过
评审：另一个只读 Codex 会话，第一轮。下列处置仅指草案修订，未修改产品代码。
突变：0 个。spec 阶段不跑突变
发现：

- [blocker] 纯空格会无提示删除已存密钥 · 证据：`docs/features/settings-pages/spec.md`「对 01 §desktop 接线的增补」、验收 5。只读复现 `ProviderSettings.tsx` 的 `clearing` 与 `provider-routes.ts` 的 `configure`，输入两个空格或全角空格均不提示删除，主进程却执行删除 · 按主进程去除首尾空白后的值判断待删除状态，补两种空白输入的验收。 · 已修 a5a03214
- [major] 已配置标志不能证明密钥已存入钥匙串 · 证据：`docs/features/settings-pages/spec.md`「对 01 §desktop 接线的增补」、验收 4–5，`docs/architecture/02-agent-loop/spec.md`「6 desktop 与 contracts 接线」。开发环境回落也会返回 `configured: true`，主机不匹配的已存密钥则返回 false · 明确占位和提示遵循现有配置标志，限定删除后显示未存的测试前提。 · 已修 a5a03214
- [major] 自动档说明承诺了实际没有的保护 · 证据：`docs/features/settings-pages/spec.md`「对 06 §界面的增补」、验收 7，`docs/architecture/06-approval-modes/spec.md`「自动档的范围」。单个文件拍不了快照时 Write、Edit 仍可免问，只有文件级快照时合规命令也可免问 · 写清免问不保证能还原，补这两个例外的文案验收。 · 已修 a5a03214
- [major] 手填模型与固定型号并非总能区分 · 证据：`docs/features/settings-pages/spec.md`「验收标准」第 3 条。只读复现 `model-selection.ts` 的 `selectionOf` 和 `provider-model-selection.ts` 的 `modelDraftOf`，手填内置 `qwen3:8b` 与直接选择它的保存及重开结果完全相同 · 将三态验收限定为手填表外 ID，另验手填内置 ID 按固定型号重开。 · 已修 a5a03214

## 评审 · 2026-12-15 · 审过 244464b7

结论：不通过
评审：另一个只读的 Codex 会话，第二轮。下列处置仅指草案修订，未修改产品代码。
突变：0 个。spec 阶段不跑突变
发现：

- [major] 手填模型重开规则与已有兼容测试冲突 · 证据：`docs/features/settings-pages/spec.md`「对 01 §desktop 接线的增补」新增「仅表外 ID 按手填项重开」，但 `apps/desktop/test/renderer-provider-model-selection.test.ts`「claude-5-5-models 验收 17」要求保留已存 `source: 'user'` 的表内 ID，只读复现亦如此 · 将等价规则限定为本次按当前目录新保存的选择，保留历史配置的读取行为。 · 已修 017e10ef
- [建议] 空白删除验收漏掉主机不匹配的已存密钥 · 证据：`docs/features/settings-pages/spec.md`「验收标准」第 4、5 条，内存凭据复现 `provider-routes.ts` 的 `configure`，字段 `configured: false` 时保存普通或全角空格仍会删除已存密钥，现有验收无法发现提示判断残留 `key.configured` 条件 · 补一例主机不匹配时编辑为空白，核对保存前警告、取消保留及保存后实际删除。 · 已修 017e10ef

## 评审 · 2026-12-15 · 审过 ef50032d

结论：通过。评审者为另一个只读 Codex 会话，第三轮，也是本 spec 的最后一轮；第二轮 major 与建议复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。
