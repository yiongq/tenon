# UX 规格

Tenon 的交互行为对齐 Claude Desktop（信息架构、状态机、快捷键、空 / 加载 / 错误态、动效降级），视觉是自己的。策略与边界见 [master-reference §8](../architecture/master-reference.md)。

## 先看哪份

1. **设计系统** 管零件：颜色、尺寸、图标、组件和它们的规则。看 [design-system](design-system/README.md)，它从 owner 的「Tenon 设计系统」导出，不手改。
2. **原型**（「Tenon 主对话页原型」）管页面：每个画面长什么样、怎么操作。它是 owner 的私有页面，不入库；owner 的电脑上有一份导出，位置是本机 Git 公共目录下 `sdd-private.json` 的 `paths.prototype`，先看里面的 `README.md`。
3. **本目录的其他文件**是给代码用的文字版。尺寸、颜色、图标和上面两份不一样时，以 owner 认可过的上面两份为准，并把这里改过来；改令牌时，`apps/desktop/src/styles/tokens.css` 和 `tokens.md` 在同一个 PR 里一起改。已是 `ready` 或 `implemented` 的 spec 定过的，照核心规则第 4 条走，不因为画得不一样就变。

原型两处都看不到，就依次看 spec、任务说明、本目录和现有组件，互相矛盾或缺数值时停下来问。动界面的顺序见 [AGENTS.md](../../AGENTS.md)「How we work」。

## 规格从哪来

交互规格来自一份**私有的 UX 拆解包**（实拍的交互状态机、DOM 快照、令牌表）。它含有第三方的样式表、品牌令牌值和字体名，**不进仓库**。

代码 agent 只能读取行为说明（EV-005）中的交互行为。文件位置由本机 Git 公共目录（`git rev-parse --git-common-dir`）下 `sdd-private.json` 的 `paths.interactions` 指定。未配置时只用仓库内的规格。不得将私有材料的文件、class 串、令牌值或字体名复制进本仓库。

## 仓库里放什么

`design-system/` 是导出的设计系统。其余是按阶段派生出来的、用 Tenon 自己的术语写的规格：

- `tokens.md` — 令牌的键名与分层（surface / text / border / fill / alpha / radius / h-control / weight / ease / dur / z，亮暗两套，壳层背景独立一层）以及 Tenon 自己的值。阶段 0。
- `components.md` — 每个界面到 shadcn/ui 组件的映射表。阶段 0。
- `shell.md` / `composer.md` / `message-stream.md` / `pages.md` — 各界面的状态机与验收点，在对应阶段从私有规格派生，去掉一切第三方标识。
- `parity-audit-2026-09-12.md`（已有）— 2026-09 画板与私有拆解包对照后定下的处理规则和带日期的决定（09-13 简化决定、09-16 录屏对齐、09-17 Research 排期、09-25 按 02 对齐）。逐项对照表已移到私有笔记（EV-012）。画板是 2026-09 的旧稿，对话页相关的部分已由上面的原型取代；原型没画的页面（定时任务、项目、产物），开工时由能读私有笔记的人把要用的行为摘进任务说明或 spec。

派生规则：**行为可以一致，标识必须自己的。** 写"侧栏折叠后左上角有悬停触发区，悬停浮出临时侧栏，移开即收"是规格；写它的 class 名或颜色值不是。

## 修订

- 2026-12-13 · 行为说明改由本机配置定位，移除私有目录清单 · 避免在公开仓库暴露本机资料路径 · `9a8e647b`
- 2026-12-13 · parity-audit 的逐项对照表移到私有笔记，本目录说明跟着改 · 竞品逐项拆解不进公开仓库 · 本 PR
