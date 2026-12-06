# row-click-focus · plan

## 当前 / 需要你

当前：全部做完。2026-12-06 owner 在真实窗口里看过点行后直接打字，点名改成 implemented。
需要你：无。

## 步骤

- [x] 1. 先写失败测试：`renderer-composer-focus.test.ts` 加「指针点开」一例，`pageCloseFocus` 的单测加指针关页一例（在新文件 `renderer-row-click-focus.test.ts`）；e2e 改 session-basics 里点行后查焦点的断言（记「测试改动」，见 log.md），新写 `e2e/row-click-focus.spec.ts`（验收 1–4，含键盘打开）。
- [x] 2. 实现：侧栏行与全部会话页行分辨指针与键盘，把「指针点开」传到 `composerMayTakeFocus` 与 `pageCloseFocus`。
- [x] 3. 文档：`docs/ux/components.md` 的「输入框」「会话行」「全部会话页」各补一句带日期的补记，「## 修订」记一行；session-basics 页头的 `Changed by` 已在写 spec 时加好。
- [x] 4. 跑 format、lint、typecheck、相关 Vitest（`--maxWorkers=2`）与 `python3 .sdd/spec-check.py`；e2e 由 CI 跑。
- [x] 5. 新上下文里独立评审，带证据的问题按细则分类处置。
- [x] 6. owner 验收 → 改 Status

## 交接

2026-12-06：6 步全部做完，代码随 PR #137 合入 dev（e9c68df）。owner 看过演示（鼠标点侧栏另一行，字直接进输入框）后点名「row-click-focus 改 implemented」，Status 已改。之后这份 spec 正文不再动，要改就新写一份。

## Open

（无）
