# UX 规格

Tenon 的交互行为对齐 Claude Desktop（信息架构、状态机、快捷键、空 / 加载 / 错误态、动效降级），视觉是自己的。策略与边界见 [master-reference §8](../architecture/master-reference.md)。

## 先看哪份

1. **设计系统** 管零件：颜色、尺寸、图标、组件和它们的规则。看 [design-system](design-system/README.md)，它从 owner 的「Tenon 设计系统」导出，不手改。
2. **原型**（「Tenon 主对话页原型」）管页面：每个画面长什么样、怎么操作。它是 owner 的私有页面，不入库；owner 的电脑上有一份导出，在 `../<private-prototype>/`，先看里面的 `README.md`。
3. **本目录的其他文件**是给代码用的文字版。尺寸、颜色、图标和上面两份不一样时，以 owner 认可过的上面两份为准，并把这里改过来；改令牌时，`apps/desktop/src/styles/tokens.css` 和 `tokens.md` 在同一个 PR 里一起改。已是 `ready` 或 `implemented` 的 spec 定过的，照核心规则第 4 条走，不因为画得不一样就变。

原型两处都看不到，就依次看 spec、任务说明、本目录和现有组件，互相矛盾或缺数值时停下来问。动界面的顺序见 [AGENTS.md](../../AGENTS.md)「How we work」。

## 规格从哪来

交互规格来自一份**私有的 UX 拆解包**（实拍的交互状态机、DOM 快照、令牌表）。它含有第三方的样式表、品牌令牌值和字体名，**不进仓库**。本地约定路径：

```
../<private-material>/          # 与 tenon 平级，不在 git 里
  interactions.md        # 交互规格：状态机、点击行为、键盘、动效、空/加载/错误态（主规格）
  fixtures/index.html    # 状态快照浏览器，只用来看
  tokens.css             # 只抄键名与分层，不抄值
  css/                   # 不引用
```

代码 agent 需要时可以读 `../<private-material>/interactions.md`，但不得把其中任何文件、class 串、令牌值或字体名复制进本仓库。

## 仓库里放什么

`design-system/` 是导出的设计系统。其余是按阶段派生出来的、用 Tenon 自己的术语写的规格：

- `tokens.md` — 令牌的键名与分层（surface / text / border / fill / alpha / radius / h-control / weight / ease / dur / z，亮暗两套，壳层背景独立一层）以及 Tenon 自己的值。阶段 0。
- `components.md` — 每个界面到 shadcn/ui 组件的映射表。阶段 0。
- `shell.md` / `composer.md` / `message-stream.md` / `pages.md` — 各界面的状态机与验收点，在对应阶段从私有规格派生，去掉一切第三方标识。
- `parity-audit-2026-09-12.md`（已有）— UX 画板与私有 fixture 的结构对照、2026-09-13 简化决定、09-16 录屏对齐、09-17 Research 排期。里面说的画板是 2026-09 的旧稿：对话页相关的部分已由上面的原型取代，原型没画的页面（定时任务、项目、产物）仍看这份审计。

派生规则：**行为可以一致，标识必须自己的。** 写"侧栏折叠后左上角有悬停触发区，悬停浮出临时侧栏，移开即收"是规格；写它的 class 名或颜色值不是。
