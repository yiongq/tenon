# settings-pages · plan

## 当前 / 需要你

当前：draft。第 3 步第一轮独立评审未通过，已按评审修订草案，待协调者提交和增量复审。第 2 步设计确认、正式试译及验收仍未完成。
需要你：现有版本只输入空白并保存会无提示删除密钥，实施时先写复现测试再修。设计系统例外和跨规格用值仍待确认，暂不申请 ready。

## 步骤

- [x] 1. 核对调研、设计、旧条款、实现和测试，起草 spec、决策、依据及矩阵，给已实施规格补页头回链。
- [ ] 2. 同协调者核对 dialogs-turn-end 和 reply-parts 的边界、令牌例外与回链，确认 owner 批准设计系统变体及缺失状态。公用阶段表和入口页由协调者统一同步。
- [ ] 3. 第一轮审过 `e7c55123`，见 log。协调者提交本轮修订后，复审原发现及修订影响，补记实际提交号和处置。再由新上下文做可测性试译，逐项处理后等 owner 点名批准 ready 和相应执行授权。
- [ ] 4. 依赖 3。先写验收 5 的失败复现测试，分别用普通空格、全角空格确认保存前缺少删除提示，再只修渲染端提示判断。补齐 1–6、14，核对表内手填与固定型号等价。用 `test/provider-routes.test.ts` 补验开发回退、主机不匹配及删除后重读的字段标志，主进程不改。补 `e2e/custom-vendor.spec.ts` 的实例隔离、`test/renderer-provider-model-selection.test.ts` 的默认模型回归。逐一核对原厂商下拉的使用处，包括模型菜单、重试、日志走查和窗口测试。
- [ ] 5. 依赖 3。先写 7–12 的断言再调整审批下拉、文件夹和网络区。用 `test/renderer-06-mode.test.ts` 核对失败时默认档不变和两种可能免问却无法还原的说明，`test/renderer-sandbox.test.ts` 核对状态分支。与窗口规格对齐共用测试。
- [ ] 6. 依赖 4、5。联调右栏内容、按钮与滚动，补 13 和两份语言目录回归，逐项复核既有保存及权限断言。
- [ ] 7. 过格式、lint、类型、相关单测、spec-check 和 CI。改写旧期望时按用例登记「测试改动」，不减弱原行为断言。按 heavy 做独立多视角评审和新突变核验，变更文件跑 StrykerJS 报告，评审登记后回填矩阵。历史重放交 CI。
- [ ] 8. 对照验收逐条核对 1–14，核实测试、版本与执行授权，走查并入最后的统一走查。全部现场，用内存凭据、假地址与隔离目录，不碰真实钥匙串，全程本机录制，按本份编号单记结果。真实窗口另核授权，不自行启动本机 Electron。
- [ ] 9. 清理临时材料，核对预算、回链、待办去向、索引和检查结果，保留规定的走查证据。
- [ ] 10. owner 验收 → 改 Status

## 交接

2026-12-15 · `docs/ui-settings`，HEAD `e7c55123`，远端 dev 为 `8cc87577`。未查到本分支 PR，对应 CI 未核实。设置页的四项处置均为规格修订，空白误删仍存在于产品代码。本轮仅文档，未提交。下一步由协调者提交后按第 3 步复审，矩阵是拟补用例。

## Open

- 既有空白误删缺陷待实施步骤 4 修复。以验收 5 先失败、修后通过和主进程写入语义不变为准。

- 定稿前按原型 13.1、13.3、13.4 和现有契约核对缺项，设计系统例外以 owner 的源头批准为准。
- 实施前由协调者确认 ready 规格的局部用值冲突已解决，外框与内容区不重复定义。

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
| 14     | e2e | `e2e/provider-settings.spec.ts` · settings-pages 验收 14: 手填表内 ID 与直接选择固定型号保存和重开一致 | test:e2e | —    | macOS、Linux |
