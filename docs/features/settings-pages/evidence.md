# 设置页 · 核对依据

2026-12-15 对照 Tenon 画面与提交 `8cc87577` 的源码、用例。未实测真实窗口、钥匙串或厂商服务，无需新增第三方探针。下文设置组件路径相对 `apps/desktop/src/renderer/src/components/settings/`。

### E1 · 设置行和例外

原型 13.1 的密码框用了 16 个演示字符，其他供应商行尚未接通切换。13.3 展示两项审批下拉和添加网站组合行，13.4 展开的实际是命令范围。尺寸取页面样式，行为另核对可点击窗口。现行 [SettingRow](../../ux/design-system/components/SettingRow/README.md) 只许一个控件，[TextField](../../ux/design-system/components/TextField/README.md) 未定义已存机密，[Select](../../ux/design-system/components/Select/README.md) 要求两三项使用分段选择。见[设计系统总说明](../../ux/design-system/README.md)「尺寸」和 [Button](../../ux/design-system/components/Button/README.md)。

什么时候重核：上述画面、设计系统导出或例外批准有变化时。

### E2 · 厂商隔离与保存

`ProviderSettings.tsx` 的 `read`、`ProviderSettings`、`chooseProvider`、`newDraft`、`clearing`、`secretStatusKey` 表明内置列表排除实例，切换时重建草稿，机密初始值为空，只有改过的字段才写。配置已写、选模型失败时会尝试重读。`CustomVendorSection.tsx` 的 `CustomVendorSection` 管实例。`apps/desktop/src/renderer/src/lib/provider-model-selection.ts` 的 `modelDraftOf`、`modelSelectionRequest` 区分跟随、固定和手填。

什么时候重核：内置注册表、草稿、实例分组或模型选择规则变更时。

### E3 · 默认档、撤销和白名单

`ApprovalDefaultSection.tsx` 的 `ApprovalDefaultSection` 只写配置，`FolderAccessSection.tsx` 的 `FolderAccessSection` 按返回列表刷新。`SandboxPane.tsx` 的 `SandboxPane`、`SandboxFields` 与 `apps/desktop/src/renderer/src/lib/sandbox-settings.ts` 的 `showsSandboxStatus`、`needsProxyWarning` 区分测试提示、降级、不可用和地址警告。参见 06「界面」及 04「界面」「网络白名单」。

命令能否免问还要看会话有无可用快照。见 `packages/kernel/src/permission/decide.ts` 的 `decide` 对命令和文件两支的判断，以及 06「给你看的一页」和验收 40 对平台的限定。拒绝仍优先于询问。

什么时候重核：配置读写、授权撤销、自动档条件、沙箱状态或预设发生变化时。

### E4 · 现有限额

`packages/contracts/src/ipc/provider.ts` 的 `providerConfigure`、`modelIdSchema` 限字段值 4096、模型标识 1–200 个字符串码元。`packages/contracts/src/ipc/sandbox.ts` 的 `sandboxAllowedDomainsSchema` 限已存列表 256 条，`sandboxSetSettings` 允许提交待校验列表。`packages/contracts/src/ipc/session.ts` 的 `workspaceAccess` 不给列表另设界面上限。

什么时候重核：对应路由、校验规则或限制变更时。
