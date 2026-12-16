# 审批卡外观与自动档提示 · 核对依据

2026-12-15 · 核对 Tenon 原型、导出、已生效的规格和 `8cc87577` 源码。渲染端相对 `apps/desktop/src/renderer/src/`。下列为静态结论，未启动桌面、未读取真实凭据、未做第三方探针。

### E1 · 样式和操作的边界

原型 4.1、4.2、6.1–6.7、7.4 与可点击窗口给出卡间距 8px、圆角 14px、长参数预览 100px 和左右分开的按钮。其中 100px 只是原型取值，审批参数不采用。原型折叠会隐藏整个卡身，旗标只有占位动作。设计系统 [ApprovalCard](../../ux/design-system/components/ApprovalCard/README.md) 明示其按键与范围方案尚未生效。[Button](../../ux/design-system/components/Button/README.md) 已有灰钮、危险按钮与键帽。

什么时候重核：owner 批准折叠态或更新上述画面、组件导出时。

### E2 · 当前卡的事实与键位

`components/composer/ComposerSlots.tsx` → `CardSlot` 仅给内层卡设置请求键，限制半窗高度的外层滚动容器可被复用。旧卡滚到底后换卡不能靠内层重建保证归顶。`components/thread/ApprovalCard.tsx` → `ApprovalCard`、`ObjectLine` 分别渲染说明、完整对象、改动与按钮。`lib/approval-card.ts` → `keyAnswer`、`keyHints`、`defaultButton` 区分卡本身、允许钮和其他控件。`lib/approval-keys.ts` → `scopeKey` 有五种期限，`APPROVAL_CLICK_GUARD_MS` 为 400。`runtime/session-store.ts` → `SessionStore.refreshPending` 按新请求更新 `pendingSince`，同卡重复投递保留原起点。危险与否只看可逆性。见 [02 §最小审批卡](../../architecture/02-agent-loop/spec.md#最小审批卡)。

什么时候重核：这些函数、审批契约、键位或期限规则变化时。

### E3 · 原因、后果与预览各有来源

`lib/approval-card.ts` → `titleKey`、`whyKey`、`undoKey`、`changeView` 分别选标题、原因、后果和改动。检查失败不推出撤不回，命令说明还看主任务整树快照。写与改默认收起。连接器参数区虽默认展开，现有 `components/ui/clamped-pre.tsx` → `ClampedPre` 仍会在 240px 后渐隐。按 02 §最小审批卡⑤、验收 36，审批时应默认给出完整参数。标题受 command-undo-copy §一直要成立的规矩约束，保留中英原文。见 03「连接器卡」、04「界面」、05「硬链接、保护名单与选文件夹」、06「界面」和 command-undo-copy「对 presentation-r1 §审批卡 的替换」。

04 §不变量第 18 条和 `packages/kernel/src/permission/grants.ts` → `answerScope` 区分绑定重跑与普通命令。前者只允许一次，沙箱不可用本身不构成仅一次条件。

什么时候重核：原因分类、保护名单、快照覆盖、命令后果或连接器身份来源变化时。

### E4 · 等待与降档

`components/thread/StepGroup.tsx` → `GroupLine`、`components/thread/StepRow.tsx` → `ToolStepRow` 分别负责组行与单步。原型 7.5–7.6 只示范了连续拦截。06「熔断」「界面」另含整轮累计和子任务情形。`lib/approval-mode.ts` → `downgradeOf` 依赖自动转手动的前后事实和结束原因，`components/composer/ComposerBanner.tsx` → `DowngradeLine` 在输入框上方，`runtime/session-store.ts` → `SessionStore.dismissDowngrade` 清除本次提示。

什么时候重核：审批档、熔断计数、重开恢复、关闭逻辑或步骤组设计变更时。

### E5 · 尚缺同状态画面的部分

原型 6.1、6.3、6.5、6.7、7.4、7.5 与调研中的应用画面未能逐一匹配。已有分支和 `apps/desktop/e2e/` 下的 `approval.spec.ts`、`sandbox.spec.ts`、`write-card.spec.ts`、`approval-mode.spec.ts` 可供设计复核用例，不能据此判定界面验收通过。

什么时候重核：统一走查取得隔离假数据下的同状态画面时。

### E6 · 换卡和键盘焦点

2026-12-16，用隔离的假请求在 Linux 桌面核对。旧卡滚到末尾，重判换卡后仍停在距顶部 696px，警告不在首屏。改为按请求重建卡面后，新卡从顶部展示，399ms 仍拦住误触，400ms 才能答复。窄卡按键切入时原先没有可见外框，恢复实线后中英文均有 2px 焦点框。110% 缩放下 28px 高度量得 27.9972px，几何比较保留小数容差，仍检查完整文字、遮挡和按键。
