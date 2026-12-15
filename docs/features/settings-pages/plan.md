# settings-pages · plan

## 当前 / 需要你

当前：draft。落实 owner 12 月 16 日决定的修订已提交为 `8f140a88`，复核第 1 轮未通过，验收 7 已修 `d7691f8a`，第 2 轮复核通过（log.md「评审 · 2026-12-16 · 审过 d2e42c1b」）。
需要你：无。owner 2026-12-16 已点名改 ready（见 spec 页头），设计系统待批 1–20 已批；执行授权为同日原话「批准，开工」。下一步实施。 owner 已点名改 ready、设计待批已批；第 3 步的可测性试译 2026-12-16 补做中，处置后再开第 4 步。

## 步骤

- [x] 1. 核对调研、设计、旧条款、实现和测试，起草 spec、决策、依据及矩阵，给已实施规格补页头回链。
- [ ] 2. 协调者核对设置内容区与 dialogs-turn-end 的边界、回链和两页的用值，按 spec「对 presentation-r1 §00 的两条的局部替换」落实已批准的修订，统一同步阶段表和入口页。
- [ ] 3. 协调者对照 log 复核评审结论和本次决定的落点，由新上下文做可测性试译并逐项处理，再请 owner 点名批准 settings-pages 改为 ready。实施前核实设计系统逐项批准、重新导出及执行授权。
- [ ] 4. 依赖 3。先写验收 5、15 的失败复现测试，主机匹配和不匹配时分别用普通空格、全角空格确认保存前缺少删除提示，再只修渲染端提示判断。补齐 1–6、14、15。用 `e2e/provider-settings.spec.ts` 核对编辑提示、取消不提交和保存时实际提交的字段。用 `test/provider-routes.test.ts` 核对开发回退、主机不匹配和删除后重读的字段标志，并用相同输入直接查内存凭据，验证未提交时原值仍在、提交后密钥已删除。主进程不改。补 `e2e/custom-vendor.spec.ts` 的实例隔离。仅对按当前目录新存的表内 ID 验证与固定型号等价，保留 `test/renderer-provider-model-selection.test.ts`「claude-5-5-models 验收 17」的历史手填回归。逐一核对原厂商下拉的使用处，包括模型菜单、重试、日志走查和窗口测试。
- [ ] 5. 依赖 3。先写 7–12 的断言再调整审批下拉、文件夹和网络区。用 `test/renderer-06-mode.test.ts` 核对失败时默认档不变和两种可能免问却无法还原的说明，`test/renderer-sandbox.test.ts` 核对状态分支。与窗口规格对齐共用测试。
- [ ] 6. 依赖 4、5。联调右栏内容、按钮与滚动，补 13 和两份语言目录回归，逐项复核既有保存及权限断言。
- [ ] 7. 过格式、lint、类型、相关单测、spec-check 和 CI。改写旧期望时按用例登记「测试改动」，不减弱原行为断言。按 heavy 做独立多视角评审和新突变核验，变更文件跑 StrykerJS 报告，评审登记后回填矩阵。历史重放交 CI。
- [ ] 8. 对照验收逐条核对 1–15，核实测试、版本与执行授权，走查并入最后的统一走查。全部现场，用内存凭据、假地址与隔离目录，不碰真实钥匙串，全程本机录制，按本份编号单记结果。真实窗口另核授权，不自行启动本机 Electron。
- [ ] 9. 清理临时材料，核对预算、回链、待办去向、索引和检查结果，保留规定的走查证据。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-16 · `docs/ui-settings`，本轮决定已落实并提交为 `8f140a88`。PR #161 仍在 `9a6e0ba7`，未核实本轮提交的 CI。复核意见已修 `d7691f8a`，第 2 轮复核通过（log.md「评审 · 2026-12-16 · 审过 d2e42c1b」）。验收 7 分开验证档位不同时的显示和两档起初均为手动时的切换，测试仍归 `e2e/approval-mode.spec.ts`。协调者核对后按第 3 步继续，再请 owner 点名改 ready。

## Open

（无）

## 验收矩阵

路径相对 `apps/desktop/`。每行给出主验证用例，其他层补充断言见步骤。伪对象在文件头说明复现的行为。突变列待汇总评审登记。

| 验收号 | 层  | 测试用例名                                                                                             | 门禁命令 | 突变 | 平台         |
| ------ | --- | ------------------------------------------------------------------------------------------------------ | -------- | ---- | ------------ |
| 1      | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 1: 当前厂商字段、说明与行尺寸                    | test:e2e | —    | macOS、Linux |
| 2      | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 2: 切换丢弃未保存草稿且实例分列                  | test:e2e | —    | macOS、Linux |
| 3      | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 3: 跟随、固定、手填表外 ID 和会话隔离            | test:e2e | —    | macOS、Linux |
| 4      | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 4: 按字段配置标志占位，覆盖开发回退和主机不匹配  | test:e2e | —    | macOS、Linux |
| 5      | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 5: 复现普通与全角空格误删，核对提示、取消和重开  | test:e2e | —    | macOS、Linux |
| 6      | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 6: 加载、保存中与拒绝提示                        | test:e2e | —    | macOS、Linux |
| 7      | e2e | `e2e/approval-mode.spec.ts` · settings-pages 验收 7: 默认档、免问不保证还原及两种例外                  | test:e2e | —    | macOS、Linux |
| 8      | e2e | `e2e/approval-mode.spec.ts` · settings-pages 验收 8: 空态与逐项撤销仅影响后续选择                      | test:e2e | —    | macOS、Linux |
| 9      | e2e | `e2e/sandbox.spec.ts` · settings-pages 验收 9: 命令白名单行、增删及生效说明                            | test:e2e | —    | macOS、Linux |
| 10     | e2e | `e2e/sandbox.spec.ts` · settings-pages 验收 10: 地址、上限及本机和私网警告                             | test:e2e | —    | macOS、Linux |
| 11     | e2e | `e2e/sandbox.spec.ts` · settings-pages 验收 11: 沙箱状态、修法和包管理器详情                           | test:e2e | —    | macOS、Linux |
| 12     | e2e | `e2e/sandbox.spec.ts` · settings-pages 验收 12: 高级折叠与命令范围单选                                 | test:e2e | —    | macOS、Linux |
| 13     | e2e | `e2e/ux-craft.spec.ts` · settings-pages 验收 13: 两页双语宽窄布局和键盘操作                            | test:e2e | —    | macOS、Linux |
| 14     | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 14: 新存表内 ID 等同固定型号，历史手填保留原值   | test:e2e | —    | macOS、Linux |
| 15     | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 15: 主机不匹配时空白提示删除，取消保留、保存删除 | test:e2e | —    | macOS、Linux |
