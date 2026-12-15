# window-history · 记录

## 草稿独立复核 · 2026-12-15

基于 `8cc87577` 的未提交文档。首轮评审包摘要 `5f197fb0bdca`，修订后 `bfaa825d9697`（SHA-256 前 12 位）。以下问题经原评审窄复核，均已在草稿中处置。

- 验收 4 · 已补目标读取期间删除成功的交错顺序，核对当前位置、后退禁用和续跑零次。
- 验收 6 · 已补存在前进目标时取消后退，分别重放两个方向，核对分支保留。

仅核对文档和测试设计。未执行应用测试或突变，未作提交级评审与 owner 验收。

## 评审 · 2026-12-15 · 审过 0b832bd1

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

- [major] 已切走的会话仍可能被迟到查询触发续跑 · 证据：`docs/features/window-history/spec.md` §一直要成立的规矩、验收 9，`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.open`。只读模拟延迟 `approval.current`，卸载会话后放回结果，仍记录到一次 `approval.resume` 调用 · 补测消息已读回、待答查询尚未返回时再次切走的情况，明确续跑边界，若须改变现有续跑条件则按开放问题 1 重评 heavy。 · 已修 eb89f4ce
- [major] 等待停止返回期间的新导航可能被旧目标覆盖 · 证据：`docs/features/window-history/spec.md` §访问顺序、验收 7、9，`apps/desktop/src/renderer/src/App.tsx` 的 `App` 中 `onStop` 在停止返回后才执行原切换，而 `openById` 此时才取得移动序号。现有验收只覆盖延迟读取期间再次导航 · 补测停止请求在途时主动新建，断言旧目标不再打开、不续跑，历史保留新分支。 · 已修 eb89f4ce
- [建议] 禁用箭头缺少原因说明 · 证据：`docs/features/window-history/spec.md` §对 02 的增补、验收 1，`docs/ux/design-system/README.md` §每个能点的东西要求禁用控件旁说明原因，原型箭头只有方向名称 · 将这处差异列入开放问题，明确原因说明或待批例外。 · 已修 eb89f4ce

以上处置仅指草稿。只读核对 dev 的 `8cc87577`，两条 major 都有不经过历史箭头的现有路径，建议单独修复。以下为内存模拟与代码核对，未启动真实请求或工具。

- `apps/desktop/src/renderer/src/runtime/session-store.ts` → `SessionStore.open` 等待查询结束后仍按打开时的参数续跑。延迟待答查询，解除订阅前后分别记录到零次、一次续跑调用。`packages/kernel/src/loop/mailbox.ts` → `resumeFirst` 仍会核实该根会话能否续跑。验收 9 仅约束消息尚未读回、目标尚未打开的情形。
- `apps/desktop/src/renderer/src/App.tsx` → `App` 的停止回调先关框，收到答复才执行原切换。模拟运行状态已结束、停止答复尚未返回时新建，答复返回后原目标仍被打开。验收 7 只覆盖等待期间没有其他导航的正常切换。

## 评审 · 2026-12-15 · 审过 4facb958

结论：不通过。评审者为另一个只读的 Codex 会话，第二轮。

突变：0 个。spec 阶段不跑突变

- [major] 迟到续跑的“不放大”要求仍无验收覆盖 · 证据：`docs/features/window-history/spec.md` §一直要成立的规矩、验收 8、9；`apps/desktop/src/renderer/src/runtime/session-store.ts` 的 `SessionStore.open` 在待答查询结束后仍会调用续跑，修订后的验收 9 只覆盖消息读回前的切换 · 补测消息已读回、待答查询迟到时再次切走，对比箭头与点行的续跑次数，确保历史导航不增加调用。 · 已修 b4704bc0
- [major] 停止请求在途时的历史分支仍未验证 · 证据：`docs/features/window-history/spec.md` §访问顺序、验收 7、9；`apps/desktop/src/renderer/src/App.tsx` 的 `App` 在停止返回后才执行旧切换，修订后的验收 7 明确排除了期间另行导航的情形 · 补测等待停止返回期间主动新建，明确旧回调返回后的实际页面、历史位置和续跑次数，验证新增导航没有放大原有缺陷。 · 已修 b4704bc0

## 评审 · 2026-12-15 · 审过 9f17fee3

结论：通过。评审者为另一个只读 Codex 会话，第三轮，也是本 spec 的最后一轮；第二轮两条 major 复核已修。剩一条 major 按最后一轮规则交 owner。

突变：0 个。spec 阶段不跑突变。

- [major] 验收 11 的前进组允许回到已截断的历史目标 · 证据：`docs/features/window-history/spec.md` §访问顺序、§验收标准。乙→甲→后退到乙，等待停止期间主动新建后，甲已从前进段移除，但对照规则仍允许箭头随旧回调回到甲，与箭头只能沿原顺序移动的要求冲突。 · 交 owner，建议：前进组要求留在新对话、后退回乙、前进禁用，点行组保留既有行为作为对照。
