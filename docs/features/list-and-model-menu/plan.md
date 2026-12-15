# list-and-model-menu · plan

## 当前 / 需要你

当前：draft。列表和模型菜单共 14 条验收，外壳负责页面标识。只起草，未改代码或原型。
需要你：核对开放问题及三种待批变体。协调者统一核对后，改 ready 需另行点名本规格。

## 步骤

- [x] 1. 核对画面 9.7–9.9、10.9、组件导出、现有行为与旧条款，整理草稿、决策和回链。
- [ ] 2. 协调者核对外壳归属、局部令牌范围与公共索引，完成独立评审。取得设计系统变体、画面差异及本规格 ready 的点名批准后再实施。
- [ ] 3. 在 `apps/desktop/src/renderer/src/components/shell/SessionsPage.tsx` 的 SessionsPage 和 `SessionsPageRow.tsx` 的 SessionsPageRow 对齐页头与行，补验收 1、2、4。与 shell-chrome 按 `apps/desktop/src/renderer/src/App.tsx` 的 App 已有 pageOpen 联验第 3 条，不重复改外壳。
  - [ ] 3.1 核对 `apps/desktop/e2e/helpers/sessions.ts` 的 currentKeys 与 `apps/desktop/e2e/session-basics-page.spec.ts` 的验收 20、24。页面打开时改用后台消息和返回后的会话核对未切换，同时检查侧栏唯一当前项，保留停止调用次数断言。改动旧期望时在 log.md 登记。
- [ ] 4. 同目录 `SessionsSelectBar.tsx` 的 SessionsSelectBar 配合 SessionsPage 的 closeSearch 和 SessionsPageRow，补多选、搜索和焦点测试，覆盖验收 5–8。
- [ ] 5. 在 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu、ModelRowItem 调整说明、档位与勾选，局部使用 `ui/dropdown-menu.tsx` 的 DropdownMenuSubContent，补双语文案和验收 9–13。与最高档提醒分开改动点击流程。
- [ ] 6. 对照验收逐条核对，补验收 14。保留 `apps/desktop/e2e/text-fit-02.spec.ts` 的单行断言。若调整同目录 `model-menu.spec.ts` 的英文最高档整串期望，分别断言档名、两个标签及顺序，在 log.md 登记测试改动。
- [ ] 7. 清理，核对预算、门禁与评审，准备走查。走查并入最后的统一走查。按 1–14 分项现场核对，用假数据，保留纯搜索及多选搜索两组证据，执行前另核授权。
- [ ] 8. owner 验收 → 改 Status

## 交接

2026-12-15 · `docs/ui-menus` 基于 `8cc87577`，未提交。本分支未查到 PR。从第 2 步接手。合稿时核对外壳测试和公共文档。检查器按顿号截断节名，顶栏标题回链用父节「渲染端」定位，范围只限「改名、归档、删除」里的显示条件。没有执行桌面测试或走查。

## Open

- 定稿前由 owner 对照 spec「开放问题」核对列表和菜单的画面差异，三种变体以批准后的设计系统导出为准。
- 协调者合稿时按外壳和 reply-parts 的最终条款核对页面标识与各自令牌范围。
