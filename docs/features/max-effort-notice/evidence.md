# 最高档用量提醒 · 核对依据

2026-12-15 核对仓库基线 `8cc87577` 与设计导出。只依赖应用内目录和既有交互，不以厂商实时能力、实际费用或速度作判断。

### E1 · 有无中档由模型行决定

[anthropic.ts](../../../packages/kernel/src/provider/definitions/anthropic.ts) 的 anthropicDefinition 中，Opus 5.5 和 Sonnet 5.5 都有 medium，默认分别为 medium 和 high。[zhipu.ts](../../../packages/kernel/src/provider/definitions/zhipu.ts) 的 zhipuDefinition 中，GLM-5.3 系为 low、high、max，默认 max，GLM-4.6 没有分档。界面按目录列档，不写死型号。

什么时候重核：目录的档位、顺序、默认值或模型选择投影变化时。

### E2 · 档位和主机确认原有路径

[ModelMenu.tsx](../../../apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx) 的 ModelMenu 从当前选择和默认档取得显示档。档位点击走 commit 和 choose，意图为 effort。待发消息可使菜单进入已有的确认页。只改档位不写新会话默认，见[谁写指针](../claude-5-5-models/spec.md#谁写指针)。

什么时候重核：开始接入提醒及合并其他 ModelMenu 改动时。

### E3 · 主进程要求补确认的依赖尚未落在基线

[PR #157](https://github.com/yiongq/tenon/pull/157) 的 `42fc53c5` 中，model-switch-confirm「对 02 的增补」与同一提交的 `apps/desktop/src/renderer/src/components/composer/ModelMenu.tsx` 的 ModelMenu 约定，收到 needs-confirm 后回到菜单显示主机，只有确认页的「切换」带回主机。该规格为 draft。当前 dev 基线没有这条兜底路径。

2026-12-15 只读核对同一提交。ModelMenu 的 commit 等 sentAndConfirmed 读取 `session.facts`。等待期间，heldSeq 对应的刷新可以先把确认页设为 `confirm`。旧预判返回需确认的主机时，commit 直接用原 choice 和 `effort` 覆盖同一页面，未复核待发确认。点「切换」会按覆盖后的参数调用 choose。

用 git show 读取上述函数及 `apps/desktop/src/renderer/src/lib/data-flow.ts` 的 confirmHostFor、heldConfirmHost，在内存中控制事实返回和待发刷新的先后，记录「切换」参数。同一公网主机、私网历史、无显式选择时，预判先到则待发确认最终保留。待发先打开则旧预判覆盖它。取消后才返回时只改内部页面，不会自行打开，但下次打开可见旧确认。未启动 Electron，未调用真实主进程。

换主机重问须分层验证。该提交 `apps/desktop/src/main/provider-routes.ts` 的 describeInstance 不提供分档。界面可控返回只验证提示和提交参数，真实主机复核另见 `apps/desktop/test/model-selection.test.ts` 的 model-switch-confirm 验收 2。

什么时候重核：该分支改契约、合入 dev 或本规格准备实施时，以最终合入行为为准。

### E4 · 提醒的形态和入口

原型 10.10 及交互窗口仅在非最高档主动选最高时提醒，给出「用最高」「用中」和关闭入口，常规宽 340px。[Dialog](../../ux/design-system/components/Dialog/README.md) 当前只列 440px 通用形态。

什么时候重核：紧凑变体获批重新导出时。

### P1 · 本地核对目录与两个版本的提交路径

若目录没有无中档且默认最高的行，则调整无中档测试样本。若基线已有补确认行为，则复核最终合入版本并更新依赖。若分支无法保留改档意图，则停在开放问题，不新增接口。

实际结果：2026-12-15 用 git show 分别读取上述两个提交并对照档位表和 ModelMenu。三条 GLM-5.3 行均无中档且默认最高。两个版本的档位点击都传 effort，仅依赖分支处理 needs-confirm、保留原意图并在「切换」时传主机。保留无中档用例和合入依赖。这是静态核对，未验证运行时先后顺序。无需密钥、外部请求或费用。
