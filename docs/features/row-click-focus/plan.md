# row-click-focus · plan

## 当前 / 需要你

当前：第 1–4 步做完，未提交（在 `feat/chat-polish-1` 的工作区里，e2e 没跑）；下一步是第 5 步，在新上下文里独立评审。
需要你：无；e2e 由 CI 跑，红了先看 `e2e/row-click-focus.spec.ts` 里验收 4（「留在这里」后焦点回到那一行）与「停止任务」后落输入框两处，它们靠对话框的归还焦点与重画先后，本地没验证过。

## 步骤

- [x] 1. 先写失败测试：`renderer-composer-focus.test.ts` 加「指针点开」一例，`pageCloseFocus` 的单测加指针关页一例（在新文件 `renderer-row-click-focus.test.ts`）；e2e 改 session-basics 里点行后查焦点的断言（记「测试改动」，见 log.md），新写 `e2e/row-click-focus.spec.ts`（验收 1–4，含键盘打开）。
- [x] 2. 实现：侧栏行与全部会话页行分辨指针与键盘，把「指针点开」传到 `composerMayTakeFocus` 与 `pageCloseFocus`。
- [x] 3. 文档：`docs/ux/components.md` 的「输入框」「会话行」「全部会话页」各补一句带日期的补记，「## 修订」记一行；session-basics 页头的 `Changed by` 已在写 spec 时加好。
- [x] 4. 跑 format、lint、typecheck、相关 Vitest（`--maxWorkers=2`）与 `python3 .sdd/spec-check.py`；e2e 由 CI 跑。
- [ ] 5. 新上下文里独立评审，带证据的问题按细则分类处置。
- [ ] 6. owner 验收 → 改 Status

## 交接

2026-12-06：第 1–4 步做完，代码、测试、文档都在 `feat/chat-polish-1` 的工作区里，没提交，也没动 spec 正文。改动在：`lib/composer-focus.ts`（`openedBy`、`composerMayTakeFocus` 第二个入参）、`lib/session-page.ts`（`pageCloseFocus` 的 `pointer`）、`runtime/session-ui.ts`（`open(sessionId, by)`、`arrival` 取代 `arrived`）、`App.tsx`（`arriving` 带上 `by`，关页处读它）、`SessionRow`、`SessionsPageRow`、`SessionsPage`、`Composer`。e2e 没跑（派活说明）。第 5 步评审要看的：Composer 的取焦点与侧栏行的取焦点谁先谁后不影响结果（键盘打开输入框明确不取）；离开确认选「留在这里」时 `arriving` 被清掉；点页里一行时，页的关页焦点与新输入框取焦点两处一致。

## Open

（无）
