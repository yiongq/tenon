# 设置页 · 核对依据

2026-12-15 对照 Tenon 画面与提交 `8cc87577` 的源码、用例。未实测真实窗口、钥匙串或厂商服务，无需新增第三方探针。下文设置组件路径相对 `apps/desktop/src/renderer/src/components/settings/`。

### E1 · 设置行和例外

原型 13.1 的密码框用了 16 个演示字符，其他供应商行尚未接通切换。13.3 展示两项审批下拉和添加网站组合行，13.4 展开的实际是命令范围。尺寸取页面样式，行为另核对可点击窗口。现行 [SettingRow](../../ux/design-system/components/SettingRow/README.md) 只许一个控件，[TextField](../../ux/design-system/components/TextField/README.md) 未定义已存机密，[Select](../../ux/design-system/components/Select/README.md) 要求两三项使用分段选择。见[设计系统总说明](../../ux/design-system/README.md)「尺寸」和 [Button](../../ux/design-system/components/Button/README.md)。

什么时候重核：上述画面、设计系统导出或例外批准有变化时。

### E2 · 厂商隔离与保存

`ProviderSettings.tsx` 的 `read`、`ProviderSettings`、`chooseProvider`、`newDraft` 表明内置列表排除实例，切换时重建草稿，机密初始值为空，只有改过的字段才写。配置已写、选模型失败时会尝试重读。`CustomVendorSection.tsx` 的 `CustomVendorSection` 管实例。

2026-12-15 只读复核。提交 `e7c55123` 与 dev 的 `8cc87577` 应用代码相同。`ProviderSettings.tsx` 的 `clearing`、`secretStatusKey` 对已配置且编辑过的字段只认原值为空串，`apps/desktop/src/main/provider-routes.ts` 的 `configure` 则先做 `trim()`。在主机不变、写入校验通过的内存假凭据用例中，两个普通空格、一个全角空格均仍显示已存，保存却删除。空串会提示，含非空白正文的替换值不会删除。未访问真实钥匙串。

同一主进程文件的 `describeProvider` 逐字段检查来源和主机绑定。`apps/desktop/src/main/provider.ts` 的 `readProviderInputs`、`unboundSecrets` 允许开发环境回退，排除绑定主机不符的密钥。此时字段可为 `configured: false`，`clearing` 因此跳过提示，但 `configure` 仍会删除编辑后只剩空白的密钥。见 02「6 desktop 与 contracts 接线」。

新保存时，`apps/desktop/src/renderer/src/lib/provider-model-selection.ts` 的 `modelSelectionRequest` 提交去掉首尾空白的手填 ID，`apps/desktop/src/main/model-selection.ts` 的 `selectionOf` 仅给当前表外 ID 标手填来源。重开时，`provider-model-selection.ts` 的 `modelDraftOf` 按已存 `source: 'user'` 回填原 ID，即使 ID 已在表内且带有 `latestOf`。见 `apps/desktop/test/renderer-provider-model-selection.test.ts`「claude-5-5-models 验收 17」。

什么时候重核：内置注册表、草稿、实例分组或模型选择规则变更时。

### E3 · 默认档、撤销和白名单

`ApprovalDefaultSection.tsx` 的 `ApprovalDefaultSection` 只写配置，`FolderAccessSection.tsx` 的 `FolderAccessSection` 按返回列表刷新。`SandboxPane.tsx` 的 `SandboxPane`、`SandboxFields` 与 `apps/desktop/src/renderer/src/lib/sandbox-settings.ts` 的 `showsSandboxStatus`、`needsProxyWarning` 区分测试提示、降级、不可用和地址警告。参见 06「界面」及 04「界面」「网络白名单」。

会话快照可用不代表某次操作可还原。单个文件无法留底时 Write、Edit 仍可能免问，只有文件级快照时符合条件的 macOS 沙箱命令也可能免问。见 `packages/kernel/src/permission/decide.ts` 的 `decide` 对命令和文件两支的判断，以及 06「自动档的范围」和验收 40 对平台的限定。拒绝仍优先于询问。

什么时候重核：配置读写、授权撤销、自动档条件、沙箱状态或预设发生变化时。

### E4 · 现有限额

`packages/contracts/src/ipc/provider.ts` 的 `providerConfigure`、`modelIdSchema` 限字段值 4096、模型标识 1–200 个字符串码元。`packages/contracts/src/ipc/sandbox.ts` 的 `sandboxAllowedDomainsSchema` 限已存列表 256 条，`sandboxSetSettings` 允许提交待校验列表。`packages/contracts/src/ipc/session.ts` 的 `workspaceAccess` 不给列表另设界面上限。

什么时候重核：对应路由、校验规则或限制变更时。

### E5 · 审批菜单重开后的焦点

2026-12-16，基于 `7f382f71` 在无头 Chromium 中加载 `apps/desktop/src/renderer/src/components/settings/ApprovalDefaultSection.tsx` 的 `ApprovalDefaultSection` 和实际弹窗组件，用内存读写模拟配置。按验收 7、13 的顺序滚动、点自动、按 Enter 重开。原测试在自动项打勾后立即按 End，按键送到触发框，随后手动项才获焦，自动项获焦断言失败。勾选只反映已存的默认档，不能据此判断键盘焦点。

改为核对菜单关闭、重开后手动项获焦，再按 End，焦点移到自动项。Esc 只关菜单并回到触发框。用向下键重开，从手动项按 End 再按 Home，焦点先到自动再回手动，按 Enter 保存手动并关闭菜单。两种弹窗结构、中英文、1280 × 900 和 800 × 520、正常和减弱动效共 16 组均通过。此处只核对菜单操作，完整设置页仍由桌面 CI 检查。
