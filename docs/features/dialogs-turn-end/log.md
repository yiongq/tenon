# dialogs-turn-end · 记录

## 评审 · 2026-12-15 · 审过 923b5ead

结论：不通过

评审：另一个只读的 Codex 会话，第一轮。

突变：0 个。spec 阶段不跑突变

发现：

- [blocker] 缺少不可信内容的定级规则 · 证据：`docs/features/dialogs-turn-end/spec.md`「回合结束卡」、验收 13 涉及模型提供的工具参数和路径，`docs/architecture/overview.md`「信任边界」明确其不可信，`docs/spec-driven-dev.md`「spec 的节」要求 standard 写明后三项，草稿缺失 · 补写「防谁和怎么定级」中的不防范围、资源预算和定级表，沿用已有处理边界。 · 已修 e0b405d4
- [major] 保存中防误关的验收范围超出现状 · 证据：`docs/features/dialogs-turn-end/spec.md`「一直要成立的规矩」、验收 8 要求保存中禁止关闭和切页，但 `apps/desktop/src/renderer/src/components/settings/sections.tsx` 的 `VIEWS` 仅向模型与密钥页传递保存状态，`SandboxPane` 的保存状态由页面自行管理 · 将验收限定为已有的保存保护，避免要求其他页面新增跨组件锁定机制。 · 已修 e0b405d4
- [major] 发送失败的呈现差异与验收未对齐 · 证据：`docs/features/dialogs-turn-end/spec.md`「回合结束卡」「开放问题」、验收 14、15，原型 14.7 和 `docs/ux/design-system/components/UserMessage/README.md` 将错误及重试放在用户气泡内，草稿采用内容列同宽的独立错误行，开放问题只说明放弃操作的差异，验收 14 也未核对新增样式 · 明列保留独立错误行的依据和预期差异，明确其文字、按钮和布局要求并补入验收 14。 · 已修 e0b405d4

## 评审 · 2026-12-15 · 审过 e16ed45c

结论：通过。评审者为另一个只读 Codex 会话，第二轮；第一轮的 blocker 与两条 major 复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。
