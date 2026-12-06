# row-click-focus · plan

## 当前 / 需要你

当前：第 1–5 步做完。第 1–4 步在 b44ae2b 里已提交，随 PR #137；第 5 步独立评审 2026-12-06 做完，没有拦路问题（记录见 log.md「评审」）。下一步是等 CI 绿，再做第 6 步 owner 验收。
需要你：CI 绿了之后做第 6 步验收；e2e 本地没跑，红了先看 `e2e/row-click-focus.spec.ts` 里验收 4（「留在这里」后焦点回到那一行）与「停止任务」后落输入框两处，它们靠对话框的归还焦点与重画先后。

## 步骤

- [x] 1. 先写失败测试：`renderer-composer-focus.test.ts` 加「指针点开」一例，`pageCloseFocus` 的单测加指针关页一例（在新文件 `renderer-row-click-focus.test.ts`）；e2e 改 session-basics 里点行后查焦点的断言（记「测试改动」，见 log.md），新写 `e2e/row-click-focus.spec.ts`（验收 1–4，含键盘打开）。
- [x] 2. 实现：侧栏行与全部会话页行分辨指针与键盘，把「指针点开」传到 `composerMayTakeFocus` 与 `pageCloseFocus`。
- [x] 3. 文档：`docs/ux/components.md` 的「输入框」「会话行」「全部会话页」各补一句带日期的补记，「## 修订」记一行；session-basics 页头的 `Changed by` 已在写 spec 时加好。
- [x] 4. 跑 format、lint、typecheck、相关 Vitest（`--maxWorkers=2`）与 `python3 .sdd/spec-check.py`；e2e 由 CI 跑。
- [x] 5. 新上下文里独立评审，带证据的问题按细则分类处置。
- [ ] 6. owner 验收 → 改 Status

## 交接

2026-12-06：第 1–5 步做完，代码、测试、文档在 b44ae2b（`feat/chat-polish-1`，PR #137），没动 spec 正文。第 5 步在新上下文里独立评审过一遍（Opus），没有拦路问题；唯一一条落在本 spec 文件上的发现是这份 plan 的交接还写着「没提交」，已改。改动在：`lib/composer-focus.ts`（`openedBy`、`composerMayTakeFocus` 第二个入参）、`lib/session-page.ts`（`pageCloseFocus` 的 `pointer`）、`runtime/session-ui.ts`（`open(sessionId, by)`、`arrival` 取代 `arrived`）、`App.tsx`（`arriving` 带上 `by`，关页处读它）、`SessionRow`、`SessionsPageRow`、`SessionsPage`、`Composer`。下一步：CI 绿 → 第 6 步 owner 验收 → 改 Status（只由 owner 定）。

## Open

（无）
