# settings-pages · plan

## 当前 / 需要你

当前：ready。第 4–6 步的页面和测试已写，在第 7 步等待协调者整合、独立评审和 CI。现场验收尚未进行。
需要你：无新增设计或接口决定。原授权见 log.md「owner 决定 · 2026-12-16 · 改 ready」。

## 步骤

- [x] 1. 核对调研、设计、旧条款、实现和测试，起草 spec、决策、依据及矩阵，给已实施规格补页头回链。
- [x] 2. 协调者核对设置内容区与 dialogs-turn-end 的边界、回链和两页的用值，按 spec「对 presentation-r1 §00 的两条的局部替换」落实已批准的修订，统一同步阶段表和入口页。
- [x] 3. 协调者对照 log 复核评审结论和本次决定的落点，由新上下文做可测性试译并逐项处理，再请 owner 点名批准 settings-pages 改为 ready。实施前核实设计系统逐项批准、重新导出及执行授权。
- [x] 4. 依赖 3。先写验收 5、15 的失败复现测试，主机匹配和不匹配时分别用普通空格、全角空格确认保存前缺少删除提示，再只修渲染端提示判断。补齐 1–6、14、15。用 `e2e/provider-settings.spec.ts` 核对编辑提示、取消不提交和保存时实际提交的字段。用 `test/provider-routes.test.ts` 核对开发回退、主机不匹配和删除后重读的字段标志，并用相同输入直接查内存凭据，验证未提交时原值仍在、提交后密钥已删除。主进程不改。补 `e2e/custom-vendor.spec.ts` 的实例隔离。仅对按当前目录新存的表内 ID 验证与固定型号等价，保留 `test/renderer-provider-model-selection.test.ts`「claude-5-5-models 验收 17」的历史手填回归。逐一核对原厂商下拉的使用处，包括模型菜单、重试、日志走查和窗口测试。
- [x] 5. 依赖 3。先写 7–12 的断言再调整审批下拉、文件夹和网络区。用 `test/renderer-06-mode.test.ts` 核对失败时默认档不变和两种可能免问却无法还原的说明，`test/renderer-sandbox.test.ts` 核对状态分支。与窗口规格对齐共用测试。
- [x] 6. 依赖 4、5。联调右栏内容、按钮与滚动，补 13 和两份语言目录回归，逐项复核既有保存及权限断言。
- [ ] 7. 过格式、lint、类型、相关单测、spec-check 和 CI。改写旧期望时按用例登记「测试改动」，不减弱原行为断言。按 heavy 做独立多视角评审和新突变核验，变更文件跑 StrykerJS 报告，评审登记后回填矩阵。历史重放交 CI。
- [ ] 8. 对照验收逐条核对 1–15，核实测试、版本与执行授权，走查并入最后的统一走查。全部现场，用内存凭据、假地址与隔离目录，不碰真实钥匙串，全程本机录制，按本份编号单记结果。真实窗口另核授权，不自行启动本机 Electron。
- [ ] 9. 清理临时材料，核对预算、回链、待办去向、索引和检查结果，保留规定的走查证据。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-16 · `docs/ui-settings` 基于 `5b709d0e`，工作树未提交。PR #161、#163 和 CI 未核实。先与 dialogs-turn-end 合并核对外框与单滚动区，再由协调者提交、回填试译处置提交号，按第 7 步做独立评审、突变及 CI。常规 spec-check 仍受评审记录阻断。第 8 步仍须逐项现场走查。

## Open

- 弹框路的 `apps/desktop/e2e/ux-foundation.spec.ts` 暗色控件对比度测试仍取已移除的 `provider-select`。请该路改查 `provider-config-apiKey`，保持原对比度阈值。合并 `apps/desktop/e2e/ux-craft.spec.ts` 时保留本路首字段定位及弹框路尺寸断言。

## 验收矩阵

路径相对 `apps/desktop/`。每行给出主验证用例的名称片段，其他层补充断言见步骤。伪对象在文件头说明复现的行为。突变列待汇总评审登记。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
| --- | --- | --- | --- | --- | --- |
| 1 | e2e | `e2e/settings-providers.spec.ts` · 当前厂商字段、说明与行尺寸，切换丢弃三项草稿 | test:e2e | — | macOS、Linux |
| 2 | e2e | `e2e/settings-providers.spec.ts` · 当前厂商字段、说明与行尺寸，切换丢弃三项草稿 | test:e2e | — | macOS、Linux |
| 3 | e2e | `e2e/provider-settings.spec.ts` · settings list pointers first, preserve untouched defaults, save pointers and pinned rows | test:e2e | — | macOS、Linux |
| 4 | e2e | `e2e/settings-providers.spec.ts` · 开发回退与双凭据单项占位，未编辑机密不提交 | test:e2e | — | macOS、Linux |
| 5 | e2e | `e2e/settings-providers.spec.ts` · 空白提示、取消与原值提交 | test:e2e | — | macOS、Linux |
| 6 | e2e | `e2e/settings-providers.spec.ts` · 加载禁用、写入失败保留页面和草稿 | test:e2e | — | macOS、Linux |
| 7 | e2e | `e2e/approval-mode.spec.ts` · 新任务采用自动档，当前任务仍为手动 | test:e2e | — | macOS、Linux |
| 8 | e2e | `e2e/approval-mode.spec.ts` · a kept default and kept folder show in settings, and revoking brings the dialog back | test:e2e | — | macOS、Linux |
| 9 | e2e | `e2e/sandbox.spec.ts` · 组合尺寸、去重、移除、拒绝及重开后的列表 | test:e2e | — | macOS、Linux |
| 10 | e2e | `e2e/sandbox.spec.ts` · 组合尺寸、去重、移除、拒绝及重开后的列表 | test:e2e | — | macOS、Linux |
| 11 | e2e | `e2e/sandbox.spec.ts` · permissions pane validates, saves and restores command settings | test:e2e | — | macOS、Linux |
| 12 | e2e | `e2e/sandbox.spec.ts` · permissions pane validates, saves and restores command settings | test:e2e | — | macOS、Linux |
| 13 | e2e | `e2e/settings-layout.spec.ts` · 两页滚动、长说明与键鼠选档 | test:e2e | — | macOS、Linux |
| 14 | e2e | `e2e/settings-providers.spec.ts` · 表外、固定与手填表内 ID，历史来源不改写 | test:e2e | — | macOS、Linux |
| 15 | e2e | `e2e/settings-providers.spec.ts` · 空白提示、取消与原值提交 | test:e2e | — | macOS、Linux |
