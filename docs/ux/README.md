# UX 规格

Tenon 的交互行为对齐 Claude Desktop（信息架构、状态机、快捷键、空 / 加载 / 错误态、动效降级），视觉是自己的。策略与边界见 [master-reference §8](../architecture/master-reference.md)。

## 规格从哪来

交互规格来自一份**私有的 UX 拆解包**（实拍的交互状态机、DOM 快照、令牌表）。它含有第三方的样式表、品牌令牌值和字体名，**不进仓库**。

代码 agent 只能读取行为说明（EV-005）中的交互行为。文件位置由本机 Git 公共目录（`git rev-parse --git-common-dir`）下 `sdd-private.json` 的 `paths.interactions` 指定。未配置时只用仓库内的规格。不得将私有材料的文件、class 串、令牌值或字体名复制进本仓库。

## 仓库里放什么

按阶段派生出来的、用 Tenon 自己的术语写的规格：

- `tokens.md` — 令牌的键名与分层（surface / text / border / fill / alpha / radius / h-control / weight / ease / dur / z，亮暗两套，壳层背景独立一层）以及 Tenon 自己的值。阶段 0。
- `components.md` — 每个界面到 shadcn/ui 组件的映射表。阶段 0。
- `shell.md` / `composer.md` / `message-stream.md` / `pages.md` — 各界面的状态机与验收点，在对应阶段从私有规格派生，去掉一切第三方标识。
- `parity-audit-2026-09-12.md`（已有）— UX 画板与私有 fixture 的结构对照、2026-09-13 简化决定、09-16 录屏对齐、09-17 Research 排期。画板本身在 owner 的 Claude Design 画布里，不入库；Tenon 与 Claude 相同的页面以 fixture 为规格，画板只画 Tenon 不同或特有的部分。

派生规则：**行为可以一致，标识必须自己的。** 写"侧栏折叠后左上角有悬停触发区，悬停浮出临时侧栏，移开即收"是规格；写它的 class 名或颜色值不是。

## 修订

- 2026-12-13 · 行为说明改由本机配置定位，移除私有目录清单 · 避免在公开仓库暴露本机资料路径 · `0fd35c2`
