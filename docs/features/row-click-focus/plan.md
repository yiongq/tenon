# row-click-focus · plan

## 当前 / 需要你

当前：ready（2026-12-06 owner「row-click-focus 改 ready」）；第 1 步未开始，等聊天打磨第 1 批后一半落定后动代码。
需要你：无。

## 步骤

- [ ] 1. 先写失败测试：`renderer-composer-focus.test.ts` 加「指针点开」一例，`pageCloseFocus` 的单测加指针关页一例；e2e 改 session-basics 里点行后查焦点的断言（记「测试改动」），加键盘打开一例。
- [ ] 2. 实现：侧栏行与全部会话页行分辨指针与键盘，把「指针点开」传到 `composerMayTakeFocus` 与 `pageCloseFocus`。
- [ ] 3. 文档：`docs/ux/components.md` 的「输入框」「会话行」「全部会话页」各补一句带日期的补记，「## 修订」记一行；session-basics 页头加 `Changed by`。
- [ ] 4. 跑 format、lint、typecheck、相关 Vitest（`--maxWorkers=2`）与 `python3 .sdd/spec-check.py`；e2e 由 CI 跑。
- [ ] 5. 新上下文里独立评审，带证据的问题按细则分类处置。
- [ ] 6. owner 验收 → 改 Status

## 交接

2026-12-06：owner 在聊天打磨第 1 批时说「改成『点了就能直接打字』」，据此起草本 spec；与第 1 批同一个分支 `feat/chat-polish-1`，等第 1 批后一半（消息流）落定后再动代码，两者不同时写同一个工作区。

## Open

（无）
