# list-and-model-menu · plan

## 当前 / 需要你

当前：ready。第 3、4 步已写会话页实现与测试，待接入外壳跑验收 3 和相关回归。第 2 步的设计变体已核对，回链与公共索引仍由协调者处理。
需要你：PR #162 已有四条规格评审记录，超过「同一个 PR 的评审最多三轮」。请确认是否接受超轮次评审并允许最终提交评审。未确认前不再加评。第 5 步等 #157 合入后再做，验收 9–14 留到下一轮。

## 步骤

- [x] 1. 核对画面 9.7–9.9、10.9、组件导出、现有行为与旧条款，整理草稿、决策和回链。
- [ ] 2. 协调者核对外壳归属、局部令牌范围与公共索引，复核评审本次修订后请 owner 点名改 ready。实施前核对设计系统批准及重新导出的结果。
- [x] 3. 在 `apps/desktop/src/renderer/src/components/shell/SessionsPage.tsx` 的 SessionsPage 和 `SessionsPageRow.tsx` 的 SessionsPageRow 对齐页头与行，补验收 1、2、4。与 shell-chrome 按 `apps/desktop/src/renderer/src/App.tsx` 的 App 已有 pageOpen 联验第 3 条，不重复改外壳。
  - [x] 3.1 核对 `apps/desktop/e2e/helpers/sessions.ts` 的 currentKeys 与 `apps/desktop/e2e/session-basics-page.spec.ts` 的验收 20、24。页面打开时改用后台消息和返回后的会话核对未切换，同时检查侧栏唯一当前项，保留停止调用次数断言。改动旧期望时在 log.md 登记。
- [x] 4. 同目录 `SessionsSelectBar.tsx` 的 SessionsSelectBar 配合 SessionsPage 的 closeSearch 和 SessionsPageRow，补多选、搜索和焦点测试，覆盖验收 5–8。
- [ ] 5. 在 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu、ModelRowItem 调整说明、档位与勾选，局部使用 `ui/dropdown-menu.tsx` 的 DropdownMenuSubContent，补双语文案和验收 9–13。与最高档提醒分开改动点击流程。
- [ ] 6. 对照验收逐条核对，补验收 14。保留 `apps/desktop/e2e/text-fit-02.spec.ts` 的单行断言。若调整同目录 `model-menu.spec.ts` 的英文最高档整串期望，分别断言档名、两个标签及顺序，在 log.md 登记测试改动。
- [ ] 7. 清理，核对预算、门禁与评审，准备走查。走查并入最后的统一走查。按 1–14 分项现场核对，用假数据，保留纯搜索及多选搜索两组证据，执行前另核授权。
- [ ] 8. owner 验收 → 改 Status

## 交接

2026-12-16 · `docs/ui-menus` 基于 `ecd2bd59`，会话页改动未提交。协调者接手核对第 2 步剩余项、合入外壳并联验第 3 步，确认「查看全部」独占当前页、侧栏搜索打开页内搜索框，保留本路搜索及多选行为。验收 1–8 的桌面测试交 CI。PR #162 当前提交的 spec-check 未通过，需处理历史评审记录并对最终提交独立评审。详见 log.md「实施 · 2026-12-16 · 第 3、4 步」。

## Open

（无）
