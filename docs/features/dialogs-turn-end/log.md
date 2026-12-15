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

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → 「局部设计令牌」。owner 2026-12-16 已批准修订 reply-parts「对旧规格的替换」，放宽到本份负责的区域；修订由协调者在 reply-parts 的修订记录里落实，本份不改 reply-parts。
- 开放问题 2 → 「设置窗口」「需先进设计系统（待批）」及验收 16。无匹配时左栏显示双语提示、隐藏孤立分隔线，右栏不动。外观随待批清单第 10 项核对。
- 开放问题 3 → 「设置窗口」及验收 6、8。保留账号菜单顺序、三个设置直达地址和连接器窗格，协调者跨 PR 核对 shell-chrome 入口表。
- 开放问题 4 → 「回合结束卡」「一直要成立的规矩」及验收 10–13。保留内容列同宽、最多一个有效动作与完整结果说明。
- 开放问题 5 → 「回合结束卡」「不做」及验收 11、13、15。保留同一请求最多三次尝试、最终失败卡和主会话百步上限，实窗复核小结与空白。倒计时另立规格。
- 开放问题 6 → 「回合结束卡」「不做」及验收 14、15。保留气泡下方独立错误行和原重试条件，「放弃」及草稿恢复另立规格。
- 开放问题 7 → 「不做」。14.10 沿用原生退出确认，14.12 按实际配置和数据去向确认选择候选，分别交对应规格核对。

## 评审 · 2026-12-16 · 审过 fa786a0e

结论：通过（新上下文，只读，Codex；复核 owner 12-16 决定的落实）。
突变：0 个。只改规格文字。

- [建议] plan.md「交接」仍写本轮修订尚未提交 · 证据：plan.md「交接」 · 已修：交接改为已提交 `fa786a0e` 并指向本节

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。
