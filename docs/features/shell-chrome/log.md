# shell-chrome · 记录

## 草稿独立复核 · 2026-12-15

基于 `8cc87577` 的未提交文档。首轮评审包摘要 `5f197fb0bdca`，修订后 `bfaa825d9697`（SHA-256 前 12 位）。以下问题经原评审窄复核，均已在草稿中处置。

- 验收 7 · 已补跨会话提问、子任务转到根会话的审批，以及三种信号叠加和依次移除。按 02「会话、识别与工具集」，子会话工具表没有提问工具，提问用另一根会话验证。

仅核对文档和测试设计。未执行应用测试或突变，未作提交级评审与 owner 验收。

## 评审 · 2026-12-15 · 审过 0b832bd1

结论：不通过。评审者为另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

- [blocker] 顶栏默认标题被意外改成与侧栏一致 · 证据：`docs/features/shell-chrome/spec.md` §对旧规格的替换，`docs/features/session-basics/spec.md` §渲染端。只读复现同一长首句，侧栏为 199 字符，顶栏保留完整 410 字符，已有 `session-basics-topbar-title.test.ts` 验收 12 明确保护此区别 · 保留原有标题取值规则，仅替换菜单触发钮，并将长首句纳入验收 11。 · 已修 eb89f4ce
- [建议] 遗漏归档当前会话时的原型差异 · 证据：原型 `window/index.html` 的 `archive` 会跳到新对话，`docs/features/session-basics/spec.md` §改名、归档、删除要求原会话留在屏幕且任务继续，`docs/features/shell-chrome/spec.md` §开放问题未明确这项差异 · 补记差异，并明确归档当前会话不新增历史站点。 · 已修 eb89f4ce

验收 11 回归 session-basics 的长首句、只载入会话尾部与用户改名。归档当前会话沿用原行为，访问顺序的验证见 window-history 验收 4。
