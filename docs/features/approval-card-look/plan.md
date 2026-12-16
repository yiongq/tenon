# approval-card-look · plan

## 当前 / 需要你

当前：第 6 步。第二轮独立复审通过，突变已登记。草稿 #174 以 #167 为基线，合入 dev 前需核对对应提交的完整 CI。
需要你：走查时留意越界删除。既有请求缺工具名时标题仍为「修改这个文件？」，只看标题不能区分编辑与删除。按验收 2、3 保留原标题、完整路径和实际后果。若要改标题，另核动作来源和规格修订。现场走查与 implemented 另核。

## 步骤

- [x] 1. 全文核对调研、原型、设计系统、实现与旧条款，按 C1–C4 起草 spec、决策卡、依据和计划，补旧规格页头回链。只改文档。
- [x] 2. 依赖 1。协调者核对折叠与窄版设计、令牌例外、权限边界和各路回链，合并时同步总参考、索引并核对总览。新上下文做挑刺评审，至少含安全和测试视角，核对换卡、焦点、降档时序。处置后另派未参与起草者做可测性试译。按审过的提交将各轮结论和处置追加到 log.md。
  - [x] 2.1 第一轮草稿修订。保留原审批标题和完整参数，补齐两类命令的期限对照及单测矩阵。评审原文和处置见 log.md。
  - [x] 2.2 第二轮草稿修订。收紧新请求归顶和防误点起点，验收 11 单列重判换卡用例，见 log.md。
  - [x] 2.3 已记录第三轮结论，落实 owner 对六条开放问题的决定。去处见 log.md「owner 决定 · 2026-12-16」。
- [x] 3. 依赖 2。核对设计批准、owner 点名 ready 和执行授权。先在 `apps/desktop/e2e/composer-card.spec.ts` 复现长命令重判后警告留在视口外，再按验收 11 修正换卡滚动位置并核对防误点。改旧断言逐条记「测试改动」。下列组件路径相对 `apps/desktop/src/renderer/src/components/`。`composer/ComposerSlots.tsx` → `CardSlot`、`thread/ApprovalCard.tsx` → `ApprovalCard` 和 `ObjectLine` 做外壳、标题旁开合和事实分块，保留标题原文，对照重跑与沙箱不可用的真实授权，覆盖验收 1–6。
- [x] 4. 依赖 3。在 `thread/ApprovalCard.tsx` → `ApprovalCard` 核对连接器参数默认完整可读，其他 `ui/clamped-pre.tsx` → `ClampedPre` 用途保持不变，`ui/button.tsx` → `buttonVariants` 核对现有按钮，保留 `apps/desktop/src/renderer/src/lib/approval-card.ts` → `keyAnswer`、`keyHints`、`defaultButton` 和 `lib/approval-keys.ts` → `scopeKey` 的行为，覆盖 7–11。
- [x] 5. 依赖 3。`thread/StepGroup.tsx` → `GroupLine`、`thread/StepRow.tsx` → `ToolStepRow` 调等待签和前缀，`composer/ComposerBanner.tsx` → `DowngradeLine` 调降档条。更新 `apps/desktop/src/i18n/locales/{zh-CN,en}/common.json`，覆盖 12–14。
- [ ] 6. 依赖 4、5。按仓库入口跑格式、lint、类型、相关单测、spec-check。桌面测试在 CI 跑，核对准确提交。只对改过的文件跑 StrykerJS 出报告。新上下文分别按规格、安全、突变评审，独立汇总，矩阵回填突变编号。历史重放交 CI，桌面和 macOS 专属突变只记手跑数。伪对象文件头写明复现的真实行为。
- [ ] 7. 对照验收逐条核对 1–15。走查并入最后的统一走查，先核对启动授权，用隔离假数据现场录制，逐项记录 owner 结论，不读取真实凭据。核对 README 和预算。
- [ ] 8. 清理临时材料，保留走查记录，核对测试改动、未决事项去处、索引和检查结果。
- [ ] 9. owner 验收 → 改 Status

## 交接

2026-12-16 · 经核准的五项样例已纳入验收。测试 `cbe9f57e` 复现重判后仍滚到 696px，补测 `5d2e512e` 后由另一作者实施。修复 `6f811934` 后，282 项相关单测、41 项 Linux 桌面测试通过。新增测试 `eba4d681` 核对标签、色彩和箭头，92 项单测通过。第二轮独立复审通过。草稿检查 49754625814 在 `fb3e5bdf` 通过，待 #167 合入后核对 dev 目标的完整 CI 与 M1–M12 重放，再进行统一走查。

## Open

（无）

## 验收矩阵

列出各层的代表用例名，参数化用例按标题模板列出，其余用例按相同的规格名和验收号查找。同一行的单元与桌面用例从上到下对应门禁与平台。只登记可由 CI 重放的单元突变，桌面手跑数见 log.md。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
| --- | --- | --- | --- | --- | --- |
| 1 | 单元<br>e2e | approval-card-look 验收 1、4、6: %s 灰格按原值分列，命令不留空标签<br>approval-card-look 验收 1、7 · stream-progress 验收 12、27: at 800×520 a 2000-character command and a connector call with 2000 characters of arguments each wait above the composer with their buttons reachable | test<br>test:e2e | — | 任意<br>Linux、macOS |
| 2 | 单元<br>e2e | approval-card-look 验收 2: 编辑箭头和改动随展开状态同步（%s）<br>approval-card-look 验收 2: 每种卡的双语标题逐字不变，不呈现模型理由或额外反馈入口<br>approval-card-look 验收 2、10: 标题不变，箭头只折辅助详情 · presentation-r1 验收 3: the Write asks once for this session and an Edit still asks | test<br>test:e2e | M1 | 任意<br>Linux、macOS |
| 3 | 单元<br>e2e | 06 验收 39: each autoAsk reason has its sentence; Delete has its title > titles a Delete card 「删除这个文件？」, other file cards as before<br>approval-card-look 验收 3: 两类删除显示真实路径、后果和允许样式 | test<br>test:e2e | M2 | 任意<br>Linux、macOS |
| 4 | 单元<br>e2e | approval-card-look 验收 4: 普通命令的沙箱警告和撤回提示均在完整命令与目录之前<br>04 验收 18 / approval-card-look 验收 4: the elevated risk is followed by the complete command and its directory<br>approval-card-look 验收 4、9 · 04 验收 18 (e2e): with `off`, a command card shows the unavailable line (${locale})<br>approval-card-look 验收 4、9 · 04 验收 32: 允许这条命令下次不受限制地运行一次 runs nothing by itself; the resent command shows the elevated card, runs full-access once, then the next is back in the sandbox (${locale}) | test<br>test:e2e | M3 | 任意<br>Linux、macOS |
| 5 | 单元<br>e2e | 05 验收 25、26、27: sensitive %s cards render the actual sentence in both locales<br>approval-card-look 验收 5: 凭据与普通同名路径 | test<br>test:e2e | M4 | 任意<br>Linux、macOS |
| 6 | 单元<br>e2e | approval-card-look 验收 6 · presentation-r1 验收 1: policy and inspector-failed WebFetch cards, and a policy WebSearch card, carry the online consequence<br>approval-card-look 验收 6: 搜索后端与规范化主机 | test<br>test:e2e | M5 | 任意<br>Linux、macOS |
| 7 | 单元<br>e2e | approval-card-look 验收 7: %s 连接器、工具和参数各有标签，参数直接可读<br>approval-card-look 验收 7、10: 连接器身份、短与九行参数、不可逆连接器的键鼠答复 | test<br>test:e2e | M6 | 任意<br>Linux、macOS |
| 8 | 单元<br>e2e | approval-card-look 验收 8、9: 普通说明用次色小字，拒绝用灰底、允许用强调色<br>approval-card-look 验收 6、8 · presentation-r1 验收 1 / presentation-r1 不变量 3: no scale; why and undo follow the tables for every reason, kind and reversibility<br>approval-card-look 验收 8: 四种组合的检查失败句与后果颜色 | test<br>test:e2e | M7 | 任意<br>Linux、macOS |
| 9 | 单元<br>e2e | approval-card-look 验收 9: 五种授权期限的双语映射 · scopeKey (§最小审批卡「期限」)<br>approval-card-look 验收 9: 子任务和子任务域名的实际待批期限 (${locale}) | test<br>test:e2e | M8 | 任意<br>Linux、macOS |
| 10 | 单元<br>e2e | approval-card-look 验收 10: 不可逆连接器焦点与回车拒绝<br>approval-card-look 验收 7、10: 连接器身份、短与九行参数、不可逆连接器的键鼠答复 | test<br>test:e2e | M9 | 任意<br>Linux、macOS |
| 11 | 单元<br>e2e | approval-card-look 验收 11: 防误点时长为 400ms<br>approval-card-look 验收 11: 复现重判归顶、警告可见与重新防误点 | test<br>test:e2e | M10 | 任意<br>Linux、macOS |
| 12 | 单元<br>e2e | approval-card-look 验收 12: %s 组箭头不缩小，收起向右、展开向下<br>approval-card-look 验收 1、12: 卡、横幅、输入框顺序与拒绝后的单步及组摘要间距 (${locale}) | test<br>test:e2e | M11 | 任意<br>Linux、macOS |
| 13 | 单元<br>e2e | approval-card-look 验收 13 · 06 验收 34: the downgrade line says consecutive or round, can close, without the banner<br>approval-card-look 验收 13: 横幅、降档提示、知道了和重开 (${path}) | test<br>test:e2e | M12 | 任意<br>Linux、macOS |
| 14 | e2e | approval-card-look 验收 9、14: 卡内可用宽度低于 448px 时键帽可见、期限完整 (${locale} ${colorScheme}) | test:e2e | — | Linux、macOS |
| 15 | 你用 | approval-card-look 验收 15（人工） | — | — | macOS |
