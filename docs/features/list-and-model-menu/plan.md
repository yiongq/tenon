# list-and-model-menu · plan

## 当前 / 需要你

当前：第 3–6 步已复审。#165 的旧步骤展开回归处于暂停状态，#172 已通过以 #165 为基线的 12 项检查，尚未合入 dev。
需要你：已批准一次性回焦标记。#165 步骤展开的继续处理待裁决。

## 步骤

- [x] 1. 核对画面 9.7–9.9、10.9、组件导出、现有行为与旧条款，整理草稿、决策和回链。
- [x] 2. 协调者核对外壳归属、局部令牌范围与公共索引，复核评审本次修订后请 owner 点名改 ready。实施前核对设计系统批准及重新导出的结果。
- [x] 3. 在 `apps/desktop/src/renderer/src/components/shell/SessionsPage.tsx` 的 SessionsPage 和 `SessionsPageRow.tsx` 的 SessionsPageRow 对齐页头与行，补验收 1、2、4。与 shell-chrome 按 `apps/desktop/src/renderer/src/App.tsx` 的 App 已有 pageOpen 联验第 3 条，不重复改外壳。
  - [x] 3.1 核对 `apps/desktop/e2e/helpers/sessions.ts` 的 currentKeys 与 `apps/desktop/e2e/session-basics-page.spec.ts` 的验收 20、24。页面打开时改用后台消息和返回后的会话核对未切换，同时检查侧栏唯一当前项，保留停止调用次数断言。改动旧期望时在 log.md 登记。
- [x] 4. 同目录 `SessionsSelectBar.tsx` 的 SessionsSelectBar 配合 SessionsPage 的 closeSearch 和 SessionsPageRow，补多选、搜索和焦点测试，覆盖验收 5–8。
- [x] 5. 在 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu、ModelRowItem 调整说明、档位与勾选，局部使用 `ui/dropdown-menu.tsx` 的 DropdownMenuSubContent，补双语文案和验收 9–13。与最高档提醒分开改动点击流程。
- [x] 6. 对照验收逐条核对，补验收 14。保留 `apps/desktop/e2e/text-fit-02.spec.ts` 的单行断言。若调整同目录 `model-menu.spec.ts` 的英文最高档整串期望，分别断言档名、两个标签及顺序，在 log.md 登记测试改动。
- [ ] 7. 清理，核对预算、门禁与评审，准备走查。走查并入最后的统一走查。按 1–14 分项现场核对，用假数据，保留纯搜索及多选搜索两组证据，执行前另核授权。
- [ ] 8. owner 验收 → 改 Status

## 交接

2026-12-16 · #165 的回焦和归档修复已过第 3 轮独立复审。#172 的 `c299268f` 在 CI 49747736878 通过，长模型名与对勾不重叠。#165 的步骤展开问题解决并合入后，核对 #172 改向 dev 的完整 CI，再与最高档提醒联验。

## Open

（无）
