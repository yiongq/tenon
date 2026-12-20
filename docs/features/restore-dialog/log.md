# restore-dialog · 记录

## 评审 · 2026-12-15 · 审过 e7c55123

结论：不通过
评审：另一个只读 Codex 会话，第一轮。下列处置仅指草案修订，未修改产品代码。
突变：0 个。spec 阶段不跑突变
发现：

- [major] 冲突选择缺少从实际控件到提交路径的验证 · 证据：`docs/features/restore-dialog/plan.md`「验收矩阵」第 4 条及步骤 5。`renderer-snapshots.test.ts` 直接调用 `RestoreFlow.select`，组件测试通过预置状态检查显示。只读模拟两条经 `visible` 转换后同名的路径，若控件误传显示文本，会把还原选择变成另一条删除授权，两层分测均可能漏掉 · 增加实际点击冲突选项并核对 `snapshot.restore.overwrite` 原路径的集成或端到端用例。 · 已修 a5a03214
- [建议] 区分还原流程刷新与后台刷新 · 证据：`docs/features/restore-dialog/spec.md`「结果」、验收 6，`SnapshotProvider.tsx` 的 `SnapshotProvider` 仍会在窗口获焦及每 30 秒刷新 · 明确仅延后还原流程主动触发的刷新，并验证后台刷新移除入口时结果框仍可读。 · 已修 a5a03214

## 评审 · 2026-12-15 · 审过 244464b7

结论：通过。评审者为另一个只读 Codex 会话，第二轮；第一轮 major 复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → 「对 05 §一键还原的增补」的「框与按钮」、「需先进设计系统（待批）」及验收 1。仅清单型还原框宽 480，普通框仍宽 440，外观待批。
- 开放问题 2 → 「对 05 §一键还原的增补」的「读清单」「冲突与确认」「结果」及验收 3–5、7、8。同框补齐状态，保留三组计数、逐项选择和有条件的冲突动作。
- 开放问题 3 → 「不做」「结果」及验收 6、7。本轮保留结果页，不自动关闭，改动条上线后另定。
- 开放问题 4 → 「对 presentation-r1 §00 的两条的局部替换」。还原框和遮罩的令牌修订由协调者落实。

## 评审 · 2026-12-16 · 审过 d2e42c1b

结论：通过（复核第 2 轮，新上下文，只读，Codex；范围 8f140a88~1..d2e42c1b）。
突变：0 个。只改规格文字。

- [建议] plan.md 交接仍写待提交 · 证据：plan.md「当前」「交接」 · 已修：改为已提交并指向本节
- [建议] 普通框 440 的验收依赖共用弹框宽度先改（现为 384，本份「不做」不改共用弹框） · 证据：验收 1、「不做」 · 已修：plan「交接」写明依赖 dialogs-turn-end

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。

## 评审 · 2026-12-16 · 审过 5b709d0e

结论：不通过（可测性试译：先澄清再开工）。Codex 只读，新上下文，审过 `5b709d0e`。
突变：0 个（本轮未跑）

- [major] 验收 1 限定 440 对照为改名框和删除确认框，修正实施依赖 · 证据：dialogs-turn-end「改名和删除确认框」及验收 1，共用默认宽度不变 · 已修 81841d6b
- [建议] 验收 1、2 明确各阶段无 × 及关闭方式 · 证据：设计系统 Dialog「已批变体」的清单型 · 已修 81841d6b
- [建议] 验收 5、6 分开统计首次取消与过期取消刷新次数 · 证据：`apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` 与 `RestoreFlow.cancel` · 已修 81841d6b
- [建议] 验收 6 用获焦事件与 30 秒定时器观察后台请求 · 证据：`apps/desktop/src/renderer/src/runtime/SnapshotProvider.tsx` 的 `SnapshotProvider` 与组件测试的模拟差异 · 已修 81841d6b
- [建议] 验收 7 补执行阶段五种业务拒绝 · 证据：`packages/contracts/src/ipc/snapshot.ts` 的 `snapshotRestore` 和 `apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` · 已修 81841d6b

- 更正（协调者，2026-12-16）：上面「审过 5b709d0e」那节原标题写成「评审 · 2026-12-16 · 可测性试译」、结论写成「先澄清再开工」，是协调者任务说明给错了格式，检查器认不出；只改了标题和结论一行的写法，内容和处置不变。

## 评审 · 2026-12-16 · 审过 0abe609e

结论：通过    评审：#168 所含 restore-dialog 可测性试译复核，heavy。增量：只看 5b709d0e..0abe609e 的试译处置、验收文字与修订出处。规格与测试、调用方与安全两个独立视角及新上下文汇总均为 GPT-6。未开自动合并。
突变：0 个，仅复核规格文字。本记录不评 #170 的还原实现，不计入其实施评审轮次，不代表现场验收。

发现：

- [major] 验收 1 限定 440 对照为改名框和删除确认框，修正实施依赖 · 证据：dialogs-turn-end「改名和删除确认框」及验收 1，共用默认宽度不变 · 已修 81841d6b
- [建议] 验收 1、2 明确各阶段无 × 及关闭方式 · 证据：设计系统 Dialog「已批变体」的清单型 · 已修 81841d6b
- [建议] 验收 5、6 分开统计首次取消与过期取消刷新次数 · 证据：`apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` 与 `RestoreFlow.cancel` · 已修 81841d6b
- [建议] 验收 6 用获焦事件与 30 秒定时器观察后台请求 · 证据：`apps/desktop/src/renderer/src/runtime/SnapshotProvider.tsx` 的 `SnapshotProvider` 与组件测试的模拟差异 · 已修 81841d6b
- [建议] 验收 7 补执行阶段五种业务拒绝 · 证据：`packages/contracts/src/ipc/snapshot.ts` 的 `snapshotRestore` 和 `apps/desktop/src/renderer/src/lib/snapshots.ts` 的 `RestoreFlow.confirm` · 已修 81841d6b
- [blocker] restore-dialog 试译修订记录缺少版本出处并引用旧标题，按「违反成文规则」定级。 · 证据：细则「4. 改动两条路」要求 ready 后每条修订注明相关提交或 PR。修订行原先未注明版本，所引「可测性试译」节已更名。现已指向 log.md「评审 · 2026-12-16 · 审过 5b709d0e」并注明 81841d6b（PR #168）。 · 已修 1f4eab76

两视角核对一致。验收 1 的普通框对照限于改名和删除确认框各宽 440，清单框宽 480。验收 1、2 覆盖五阶段的关闭方式。验收 2、5、6 明确初次取消零刷新，过期重读中或新预览后取消一次，结果关闭前零次、关闭后一次，获焦和 30 秒后台刷新另计。验收 7 的五种业务拒绝均须逐码检查，不重试、不显示假成功。未放宽冲突默认保留或确认要求。

## 实施 · 2026-12-16 · 第 4–6 步

- 依本次任务与 #166 并行。按设计系统 Dialog「已批变体」在 `apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx` 的 `RestoreLink` 组合现有弹框原语，局部纯压暗、480 宽、内距 24、圆角 18、各阶段无 ×，仅中段滚动。清单逐行展示等宽路径和动作，冲突选择跟随对应行，按原路径提交。两份 common.json 仅新增本框动作。共用弹框、快照流程及接口未动。
- 先在旧组件上核对新断言，双语动作和冲突条件说明共 3 项失败。实现后 `apps/desktop/test/` 的 `renderer-restore-components.test.ts`、`renderer-snapshots.test.ts`、`renderer-snapshot-views.test.ts`、`renderer-snapshot-refresh.test.ts`、`copy-coverage.test.ts` 共 106 项通过。覆盖空组及跳过原因、冲突改选、执行锁、初次及过期取消刷新次数、再次确认、结果与执行拒绝五码。
- 测试改动：apps/desktop/e2e/restore.spec.ts · 05 验收 15、29、33 的 restoreFile · 行内新增动作，原整行仅等于路径的期望改为精确核对唯一一行内的完整路径与还原动作，保留实际文件、权限、历史和结果检查。
- `apps/desktop/e2e/restore.spec.ts` 使用临时 Git 仓库与假文件，手动档触发窗口获焦事件，自动档推进 30 秒定时器，分别统计真实 SnapshotProvider 的后台请求和关框刷新。另用模拟预览与执行回复检查长清单和同名冲突的实际点击、唯一请求。对照框单列在 `apps/desktop/e2e/restore-controls.spec.ts`，依赖 #166。核对原 `approval-mode.spec.ts` 自动档用例，未修改该文件。
- 格式、lint、强制类型检查通过。共享锁无法以写方式打开，申请提权未成功，改为只读打开原锁并取排他锁，经仓库 call_heavy 串行运行。Playwright 只收集，未启动 Electron。spec-check 被 review 拦截，涉及本份和 settings-pages 的试译标题及结论格式、reply-parts 评审处置与审后改动。保持原记录，未改 Status。待协调者核对评审轮次、安排第 7 步独立评审、突变、CI 及后续现场走查。

- 测试改动：apps/desktop/test/renderer-history-refresh.test.ts · 05 验收 18 两条 · 还原框改用底层弹框的 Popup 和 DialogPortal、DialogOverlay，测试替身补上这几个导出（与 renderer-restore-components.test.ts 的替身一致），断言不变。CI 在 400e2432 上发现，协调者补。

## 评审 · 2026-12-16 · 审过 b72c8670

结论：不通过    评审：#170 实施第 1 轮，heavy。对照规格（GPT-6）、安全、突变（后两者为独立 Codex 子会话，型号未核实），GPT-6 新上下文汇总。缺少桌面验收用例全绿证据，不开自动合并。
突变：手工提出 8 项，隔离运行 6 项，首跑断言均失败，存活 0 项，登记 6 项供 CI 重放。桌面 2 项未跑。StrykerJS 另出报告。

机器评审包覆盖 `5b709d0e..b72c8670`，本份实施范围为 `d945cfcf..b72c8670`。已核对两段 Git 差异及试译标题校正。原始单测输出未标提交号，突变视角在合并范围的隔离副本上确认基线 11 文件 226 项通过。三视角原文另记。下文代码路径相对 `apps/desktop/`。

发现：

三视角未发现有证据的 blocker 或 major。下列未核项没有实测失败记录。

- 规格与安全视角核对验收 1–4、8。`src/renderer/src/components/thread/RestoreDialog.tsx` 的 `RestoreList` 按预览计数，`ConflictChoice` 以 `useId` 分组，用原路径选择。`test/renderer-restore-components.test.ts` 查三组含零、条件动作和承诺区别，跳过原因的期望来自同一语言目录，译文准确性待走查。`test/renderer-snapshots.test.ts` 查改回保留后仅提交另一条原路径。`e2e/restore.spec.ts` 有各阶段尺寸、长清单、焦点、取消和显示同名路径真实点击后唯一请求的断言。`e2e/restore-controls.spec.ts` 的两种普通框宽 440 对照依赖 #166。
- 验收 5–7 中，`RestoreLink` 执行时阻止关闭并锁住选择，结果取实际数量及失败路径。上述流程测试覆盖过期重读、清空选择、新标识、迟到回复及取消刷新。组件测试直接注入部分和全部失败结果，执行拒绝等错误通过 `RestoreFlow` 检查调用顺序及关闭刷新。手动与自动还原、文件字节和权限、重启后历史还原、获焦与定时刷新后入口消失而结果仍在均有桌面用例。未见修改主进程判定、文件操作或 IPC 契约。
- 三视角复核测试改动，路径和动作拆开核对，结果核对五项实数，执行锁同时检查已选路径，历史与还原组件补 Portal 测试替身。未见门禁或硬规则变更。对应提交的 CI、真实文件还原、跨平台窗口用例、#166 联调及现场走查未核。
- 突变视角逐项改动并复原，相关 Vitest 均因断言失败退出 1。验收 2 覆盖既有取消逻辑。桌面未验证项为验收 1 将还原框宽从 480 改为 440、8 将 `ConflictChoice` 的选择参数从原路径换成显示文本，均未计入存活或检出。
- StrykerJS 10.1.1 对两份改动共 7 个 TSX 文件的变更片段运行相关单测。本份 95 项中，检出 72 项，局部存活 17 项，未覆盖 6 项。确认动作和单选回调仍需真实点击核验。局部报告不能证明全量门禁存活。

### 突变 M1 · restore-dialog 验收 2 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/snapshots.ts
测试：apps/desktop/test/renderer-snapshots.test.ts
原文：
```
this.#epoch++
    const refresh
```
改成：
```
const refresh
```

### 突变 M2 · restore-dialog 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx
测试：apps/desktop/test/renderer-restore-components.test.ts
原文：
```
item.promised ? 'promisedSkip' : 'skip'
```
改成：
```
'skip'
```

### 突变 M3 · restore-dialog 验收 4 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx
测试：apps/desktop/test/renderer-restore-components.test.ts
原文：
```
overwrite={selected.has(path)}
```
改成：
```
overwrite={!selected.has(path)}
```

### 突变 M4 · restore-dialog 验收 5 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx
测试：apps/desktop/test/renderer-restore-components.test.ts
原文：
```
<fieldset
      disabled={applying}
```
改成：
```
<fieldset
      disabled={false}
```

### 突变 M5 · restore-dialog 验收 6 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx
测试：apps/desktop/test/renderer-restore-components.test.ts
原文：
```
{state.done === null ? null : (
```
改成：
```
{state.done === null || !state.done.failed.length ? null : (
```

### 突变 M6 · restore-dialog 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/components/thread/RestoreDialog.tsx
测试：apps/desktop/test/renderer-restore-components.test.ts
原文：
```
state.done.failed.map((path) => (
```
改成：
```
state.done.failed.slice(0, 1).map((path) => (
```

## 实施 · 2026-12-16 · 第 7 步焦点断言

- #170 的 `abbd3ae2` 在 CI 49730508123 中，Linux 第 3 分片仅中文长清单在按 Tab 后立即读取焦点时失败。同分片两条普通框宽度及其余 6 项还原用例通过，macOS 全部 7 项还原用例通过。其余失败属于 settings-pages。现场验收未做。
- 以真实 `RestoreLink`、Dialog 和样式在无头 Chromium 中挂载假预览。双语各按 25 次真实 Tab，立即读取可能落在弹框相邻的 Base UI 焦点守卫，下一动画帧均回到取消键，未发现框外控件获得焦点。暂缓该帧可稳定复现原断言返回 false。
- 测试改动：apps/desktop/e2e/restore.spec.ts · restore-dialog 验收 1、2，纯压暗、双语长清单、焦点与取消 · 改为核对确认键起始焦点、Tab 最终落到取消键，并监听过程中的框外焦点，仅放行本框左右相邻的焦点守卫。取消、请求次数和清单断言照旧。未改产品实现。
- 修订后的断言在真实 renderer 探针中两种语言各通过 10 次。另将焦点短暂移到框外按钮，随后仍回到取消键，两种语言均能检出这次越界。格式、lint、类型检查及还原相关 6 文件 108 项单测通过，Playwright 收集到 9 项对应桌面用例。修订后的 Electron 执行待 CI 验证。
- spec-check 在默认基线和 #170 实际目标分支上均因 review 项退出 1。本份首轮汇总仍是不通过，合入 #166 及本次测试改动均在原审阅提交之后。未追加评审结论，留协调者按相应评审和 CI 结果处理。

## 评审 · 2026-12-16 · 审过 932505f4

结论：通过    评审：#170 实施第 2 轮，heavy，增量：只看 b72c8670..932505f4。规格与桌面测试、安全与调用方两个独立视角均为 GPT-6，GPT-6 新上下文汇总。仅限 restore-dialog，不含 #168 的可测性试译与设置页评审。未开自动合并。
突变：本轮不新增。首轮手工突变中 6 项首跑存活 0 项，CI 49733608318 任务 153206555288 按指定测试重放 M1–M6，全部检出。另 2 项桌面突变仍未执行，首轮 StrykerJS 局部报告另计。

发现：

- 首轮没有待处置的 blocker 或 major。两视角核对至 `22ffe4b4`，均未发现新增 blocker 或修复造成的退化。当时仅有 CI 49730508123 的旧版结果，Linux 中文长清单失败，两视角均未判通过。汇总时补核 CI 49733608318 的原始日志，测试合并提交 `e24a3458` 对应 `22ffe4b4` 合入 `7f382f71`。本份验收 1–8 对应测试均有通过记录。
- 验收 1、2 的焦点断言已修 `3206c5da`。旧日志只表明按 Tab 后瞬时焦点在框外。Chromium 探针复现停在相邻守卫后回到取消键，短暂聚焦背景按钮再返回也会被新断言检出。`apps/desktop/e2e/restore.spec.ts` 的双语长清单从确认键开始记录焦点，只豁免紧邻本框且有标记的守卫，要求最终落在取消键，保留取消、零提交及无额外刷新检查。
- Linux 任务 153208579708 和 macOS 任务 153208579540 的 `restore.spec.ts` 各通过 7 项，含中英文长清单、手动和自动档还原、重启后历史还原及同名冲突。验收 6 用隔离仓库核对文件和结果刷新。验收 8 用模拟回复，实际点击并核对唯一请求只含原路径。验收 1 的改名和删除框宽 440 对照在 Linux 两项通过，macOS 任务未选该文件。
- 任务 153206555602 的相关 6 文件 108 项单测通过。`apps/desktop/test/renderer-restore-components.test.ts` 和 `renderer-snapshots.test.ts` 覆盖验收 2–7 的取消、跳过原因、冲突选择、执行锁、过期重读、结果刷新和错误。未见还原授权、文件操作或 IPC 改动。
- 汇总另核 `22ffe4b4..932505f4`，仅有 #168 的设置页导航测试和文档变动，还原实现和测试未变。上述 CI 整体未通过。Linux 第 3 分片的 `redraw-groups.spec.ts` 在 `openToolRow` 等待第 4 行详情超时，旧轮该项通过，尚无证据归因于本次焦点测试修订。`932505f4` 的完整 CI 和 owner 现场走查仍待核实。

既有问题：

- [既有] 设置页重开菜单后按 End，自动项未获焦 · 证据：任务 153208579642 的中文窄窗失败在目标分支 `7f382f71` 的 #168 运行 49733306520、任务 153209182551 同样复现。由 #168 跟进。

## 整合复核 · 2026-12-20 · restore-dialog

- 实施 PR #170 增加 951 行、删除 121 行，8 项验收。按本批 #156 的 5425 行、15 项参照，均未超过 1.5 倍。合入后 49746146149 通过。
