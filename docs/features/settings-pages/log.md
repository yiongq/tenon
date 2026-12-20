# settings-pages · 记录

## 评审 · 2026-12-15 · 审过 e7c55123

结论：不通过
评审：另一个只读 Codex 会话，第一轮。下列处置仅指草案修订，未修改产品代码。
突变：0 个。spec 阶段不跑突变
发现：

- [blocker] 纯空格会无提示删除已存密钥 · 证据：`docs/features/settings-pages/spec.md`「对 01 §desktop 接线的增补」、验收 5。只读复现 `ProviderSettings.tsx` 的 `clearing` 与 `provider-routes.ts` 的 `configure`，输入两个空格或全角空格均不提示删除，主进程却执行删除 · 按主进程去除首尾空白后的值判断待删除状态，补两种空白输入的验收。 · 已修 a5a03214
- [major] 已配置标志不能证明密钥已存入钥匙串 · 证据：`docs/features/settings-pages/spec.md`「对 01 §desktop 接线的增补」、验收 4–5，`docs/architecture/02-agent-loop/spec.md`「6 desktop 与 contracts 接线」。开发环境回落也会返回 `configured: true`，主机不匹配的已存密钥则返回 false · 明确占位和提示遵循现有配置标志，限定删除后显示未存的测试前提。 · 已修 a5a03214
- [major] 自动档说明承诺了实际没有的保护 · 证据：`docs/features/settings-pages/spec.md`「对 06 §界面的增补」、验收 7，`docs/architecture/06-approval-modes/spec.md`「自动档的范围」。单个文件拍不了快照时 Write、Edit 仍可免问，只有文件级快照时合规命令也可免问 · 写清免问不保证能还原，补这两个例外的文案验收。 · 已修 a5a03214
- [major] 手填模型与固定型号并非总能区分 · 证据：`docs/features/settings-pages/spec.md`「验收标准」第 3 条。只读复现 `model-selection.ts` 的 `selectionOf` 和 `provider-model-selection.ts` 的 `modelDraftOf`，手填内置 `qwen3:8b` 与直接选择它的保存及重开结果完全相同 · 将三态验收限定为手填表外 ID，另验手填内置 ID 按固定型号重开。 · 已修 a5a03214

## 评审 · 2026-12-15 · 审过 244464b7

结论：不通过
评审：另一个只读的 Codex 会话，第二轮。下列处置仅指草案修订，未修改产品代码。
突变：0 个。spec 阶段不跑突变
发现：

- [major] 手填模型重开规则与已有兼容测试冲突 · 证据：`docs/features/settings-pages/spec.md`「对 01 §desktop 接线的增补」新增「仅表外 ID 按手填项重开」，但 `apps/desktop/test/renderer-provider-model-selection.test.ts`「claude-5-5-models 验收 17」要求保留已存 `source: 'user'` 的表内 ID，只读复现亦如此 · 将等价规则限定为本次按当前目录新保存的选择，保留历史配置的读取行为。 · 已修 017e10ef
- [建议] 空白删除验收漏掉主机不匹配的已存密钥 · 证据：`docs/features/settings-pages/spec.md`「验收标准」第 4、5 条，内存凭据复现 `provider-routes.ts` 的 `configure`，字段 `configured: false` 时保存普通或全角空格仍会删除已存密钥，现有验收无法发现提示判断残留 `key.configured` 条件 · 补一例主机不匹配时编辑为空白，核对保存前警告、取消保留及保存后实际删除。 · 已修 017e10ef

## 评审 · 2026-12-15 · 审过 ef50032d

结论：通过。评审者为另一个只读 Codex 会话，第三轮，也是本 spec 的最后一轮；第二轮 major 与建议复核已修，未发现新问题。

突变：0 个。spec 阶段不跑突变。

## owner 决定 · 2026-12-16

「#157 批准会话内存记住已确认主机；设计系统 16 项按推荐加为待批；reply-parts 令牌例外按推荐修订；window-history 交 owner 那条现在修；question-cards 加「重试」；两个时序缺陷单独修；九份 spec 的开放问题按推荐。」

- 开放问题 1 → 「对 01 §desktop 接线的增补」「不做」及验收 2。切换即重建，不隐式保存或缓存草稿。
- 开放问题 2 → 「对 01 §desktop 接线的增补」及验收 1–6。按注册字段显示，使用固定占位，保留各状态和独立实例区，说明只承诺不写入配置文件。
- 开放问题 3 → 「对 06 §界面的增补」「对 04 §界面的增补」及验收 7、12。仅独立的新任务默认档用两项下拉，命令范围留在高级区并保留单选和限制说明。
- 开放问题 4 → 「对 04 §网络白名单的增补」「对 04 §界面的增补」「需先进设计系统（待批）」及验收 9–11。保留现有提示和校验条件，添加网站组合行待批。
- 开放问题 5 → 「对 presentation-r1 §00 的两条的局部替换」及「接口」。两页内容区的令牌修订由协调者落实，搜索无结果及连接器入口归 dialogs-turn-end。
- 开放问题 6 → 「对 01 §desktop 接线的增补」及验收 5、15。实施时先分别用普通空格和全角空格写失败复现测试，再修删除提示。

## 评审 · 2026-12-16 · 审过 8f140a88

结论：不通过
评审：新上下文，只读，Codex。复核 owner 12-16 决定的落实。
突变：0 个（只改规格文字）
发现：

- [major] 验收 7 的默认审批档切换用例识别不了「错误同步到当前会话」：只有手动、自动两档，「让新任务默认档与当前会话档位不同」后再切换，新默认档必然等于当前会话原档位，错误同步也能通过「旧任务不变」。建议：保留「两者不同」时的显示检查；另以默认档和当前会话都是手动为起点，把默认档切为自动，断言新任务为自动、当前会话仍为手动。 · 证据：spec「验收标准」第 7 条 · 已修 d7691f8a

## 评审 · 2026-12-16 · 审过 d2e42c1b

结论：通过（复核第 2 轮，新上下文，只读，Codex；范围 8f140a88~1..d2e42c1b）。
突变：0 个。只改规格文字。

- [建议] plan.md 交接仍写待提交 · 证据：plan.md「当前」「交接」 · 已修：改为已提交并指向本节

## owner 决定 · 2026-12-16 · 改 ready

- 原话（对话）：「批准设计系统待批清单 1–20；shell-chrome、window-history、question-cards、approval-card-look、dialogs-turn-end、settings-pages、restore-dialog、list-and-model-menu 改 ready」。
- 执行授权：同日先前原话「批准，开工」，回答的是协调者「批完我就开 5 路同时写」。
- 设计系统待批清单 1–20 一并批准；实施照设计系统重新导出后的值。

## 评审 · 2026-12-16 · 审过 5b709d0e

结论：不通过（可测性试译：先澄清再开工）。Codex 只读，新上下文，审过 `5b709d0e`。
突变：0 个（本轮未跑）

- [major] 验收 1 按注册属性区分机密与普通字段 · 证据：`packages/kernel/src/provider/definitions/ollama.ts` 的 `CONFIG_KEYS` 和 `apps/desktop/src/main/provider-routes.ts` 的 `mergeSettings` · 已修 81841d6b
- [建议] 验收 2 逐一检查机密、地址、手填模型和旧错误 · 证据：`apps/desktop/src/renderer/src/components/settings/ProviderSettings.tsx` 的 `chooseProvider` 与 `newDraft` · 已修 81841d6b
- [建议] 验收 4 增加双凭据单项配置 · 证据：`apps/desktop/src/main/provider-routes.ts` 的 `describeProvider` 分开返回厂商与字段标志 · 已修 81841d6b
- [建议] 验收 5、7、15 补双语共用文案隔离 · 证据：`apps/desktop/src/renderer/src/components/settings/CustomVendorSection.tsx` 的 `InstanceCard` 和 `apps/desktop/src/renderer/src/components/composer/ApprovalModeMenu.tsx` 的 `ApprovalModeMenu` 复用原语言键 · 已修 81841d6b
- [建议] 验收 7、13 核对遮罩、长说明、键鼠和焦点 · 证据：`apps/desktop/src/renderer/src/components/ui/dropdown-menu.tsx` 的 `DropdownMenuContent` 默认菜单层低于弹框 · 已修 81841d6b
- [建议] 验收 10 按重开后的列表核对未写入 · 证据：`apps/desktop/src/main/sandbox-routes.ts` 的 `registerSandboxRoutes` 在主进程校验地址 · 已修 81841d6b

## 实施 · 2026-12-16 · 第 4–6 步

- 第 4 步。先用 `apps/desktop/test/renderer-settings-pages.test.ts` 复现验收 5、15。普通空格和全角空格在匹配、不匹配的字段标志下共四例，修前全部缺少删除提示，修后通过。仅对已编辑机密按去空白后的内容判断，原始提交值不变。按字段显示固定占位，其他供应商逐行切换，保留模型选择和自定义实例流程。
- 第 5 步。先写审批、文件夹、网络和高级区断言。设置审批菜单挂到弹框内，独立使用两档说明。逐项显示撤销后果、上传能力与本机和私网风险。保留既有验证、作用范围及保存路径。
- 第 6 步。两页使用右栏原有滚动区和页脚接口，补中英文、宽窄窗、键鼠操作与焦点回归。验收 1–15 的窗口用例见 plan「验收矩阵」，未启动本机 Electron。主进程、契约、共用弹框及会话菜单未改。
- 本地检查。改动文件格式化、`pnpm lint`、`pnpm exec tsc -b --force` 通过。相关 Vitest 10 文件 186 项通过。文件位于 `apps/desktop/test/`，包括 `renderer-settings-pages.test.ts`、`provider-routes.test.ts`、`renderer-provider-model-selection.test.ts`、`renderer-06-mode.test.ts`、`renderer-sandbox.test.ts`、`copy-coverage.test.ts`、`error-logs-static.test.ts`、`renderer-custom-vendor.test.ts`、`renderer-settings-sections.test.ts`、`provider-catalogue.test.ts`。标准排队入口无法以写模式打开共享锁，改用同一文件的只读描述符取排他锁，调用原 `call_heavy` 串行检查。重复代码报告未涉及设置页。
- 待协调者。常规 `python3 .sdd/spec-check.py` 未通过，涉及 reply-parts 旧评审后的变更及两份试译记录。试译按任务书保留「已修 81841d6b」，不代填提交号或实施评审结论。外框合并、暗色控件测试定位见 plan「Open」。独立实施评审、突变、CI 与现场走查留在第 7、8 步。

测试改动：apps/desktop/e2e/provider-settings.spec.ts · 厂商切换、拒绝、保存保护与模型指针 · 改用厂商行和字段配置状态，保留原请求、错误及模型断言。
测试改动：apps/desktop/e2e/model-menu.spec.ts · 变更默认厂商与会话隔离 · 改用其他供应商行，模型与会话期望不变。
测试改动：apps/desktop/e2e/retry.spec.ts · 无密钥后去设置 · 当前厂商已在标题中，从核对当前厂商开始录入。
测试改动：apps/desktop/e2e/error-logs-walkthrough.spec.ts · 保存密钥与日志脱敏 · 适配行入口及按字段配置提示，脱敏检查不变。
测试改动：apps/desktop/e2e/custom-vendor.spec.ts · 实例分列与内置拒绝 · 按标题与其他供应商列表检查排除实例，保留拒绝与新建检查。
测试改动：apps/desktop/e2e/ux-craft.spec.ts · 设置对话框焦点 · 改查首个实际输入框，仍要求初始焦点在弹框。
测试改动：apps/desktop/e2e/approval-mode.spec.ts · 默认档与撤销授权 · 在菜单内核对勾选，增加第二条授权和逐项撤销。
测试改动：apps/desktop/e2e/sandbox.spec.ts · 权限和网络配置 · 补用例编号和高级区单选数量，原持久化断言保留。
测试改动：apps/desktop/test/renderer-06-mode.test.ts · 默认档和文件夹授权 · 改用下拉事件，区分未读与已加载，按行后果另在双语渲染测试核对。
测试改动：apps/desktop/test/renderer-sandbox.test.ts · 沙箱状态、网络与高级区 · 补用例编号、上传与例外说明断言。

- 更正（协调者，2026-12-16）：上面「审过 5b709d0e」那节原标题写成「评审 · 2026-12-16 · 可测性试译」、结论写成「先澄清再开工」，是协调者任务说明给错了格式，检查器认不出；只改了标题和结论一行的写法，内容和处置不变。

## 实施 · 2026-12-16 · 设置页联验修复

- 验收 8、9、10、13。两个独立视角指出按钮未关联行内说明。先复现，文件夹中英文及网站三项单测均因没有描述而失败。现在 `FolderAccessSection` 的撤销按钮关联本行后果，`SandboxFields` 的移除按钮关联上传说明及适用的代理警告。用两行不同值核对关联目标，避免串行。桌面用例增加可访问描述断言。未改文案、授权或保存行为。
- 验收 15。原测试分别验证取消不提交和主进程删除，缺少同一内存宿主上的前后核对。将路由测试夹具原样移到 `apps/desktop/test/provider-harness.ts` 的 `providerHarness`。组件测试让真实表单关闭回调及重新打开后的提交使用同一个内存宿主，核对主机不匹配时普通与全角空白的取消保留、保存删除和原值提交。真实点击仍由桌面用例检查。只用假数据，无钥匙串访问。
- 测试改动：apps/desktop/e2e/ux-foundation.spec.ts · 暗色输入框对比度 · 已去掉厂商下拉框，改量当前厂商的输入框，保留对弹框背景至少 3∶1 的要求。
- 测试改动：apps/desktop/test/provider-routes.test.ts · 厂商路由 · 抽出同一内存夹具供真实表单回归复用，原用例及断言不变。
- 格式化、lint、类型检查与 3 文件 89 项单测通过。未运行本机 Electron。两份试译记录沿用 #170 的格式更正，尚待正式汇总评审。

## 评审 · 2026-12-16 · 审过 d945cfcf

结论：不通过    评审：#168 实施第 1 轮，heavy。对照规格（GPT-6）、安全、突变（后两者为独立 Codex 子会话，型号未核实），GPT-6 新上下文汇总。两项 major 待处置，桌面测试未核，不开自动合并。
突变：手工提出 15 项，隔离运行 13 项，首跑断言均失败，存活 0 项，登记 13 项供 CI 重放。桌面 2 项未跑。StrykerJS 另出报告。

机器评审包覆盖 `5b709d0e..b72c8670`，本份实施范围为 `5b709d0e..d945cfcf`。已核对两段 Git 差异及试译标题校正。原始单测输出未标提交号，突变视角在合并范围的隔离副本上确认基线 11 文件 226 项通过。下列 13 项的生产文件和检出用例文件与本份被审版本逐字相同。三视角原文另记。下文代码路径相对 `apps/desktop/`。

发现：

- [major] 撤销文件夹按钮没有关联该行的后果说明，网站移除按钮同样缺少关联。对照规格、安全两视角一致。涉及验收 8、9、10、13，违反「一直要成立的规矩」中「控件名称与说明可关联读取」，按定级表「其他违反验收和规矩」判定。 · 证据：`src/renderer/src/components/settings/FolderAccessSection.tsx` 的 `FolderAccessSection` 将 `folder.access.revokeHint` 放入无 id 的独立段落，按钮名称只含撤销和路径。`src/renderer/src/components/settings/SandboxPane.tsx` 的 `SandboxFields` 中，`sandbox.domainAccess` 和条件出现的 `sandbox.proxyWarning` 所在段落及外层容器均无 id，按钮名称只含移除和地址。三个说明均未与按钮关联。用两条长期授权、普通域名和 localhost:3000 逐个 Tab 聚焦，需在无障碍树核对当前任务仍可访问、下次重选要确认、可上传及代理端口风险。`test/renderer-settings-pages.test.ts` 的 folder list waits for data、`test/renderer-sandbox.test.ts` 的 the pane says the list 只查页面文字，`e2e/approval-mode.spec.ts` 和 `e2e/sandbox.spec.ts` 只核对列表或行内文本，`e2e/settings-layout.spec.ts` 的描述断言只检查密钥框。以上为静态证据，未在 Electron 中复跑，未见扩大授权。
- [major] 验收 15 指定的「取消后核对内存中原密钥未变」没有实际检查。对照规格视角按定级表「其他违反验收和规矩」判为验收证据缺口，未据此推断实际误删。 · 证据：`e2e/settings-providers.spec.ts` 的「主机匹配 false，空白提示、取消与原值提交」中，`check` 对两种空白点击取消后只比较 `recordEdits` 记录的配置请求，重开仍是未配置，保存后核对请求、状态和圆点。文件有两处 `provider-cancel`，没有 `secrets.get`。`test/provider-routes.test.ts` 的 clearing each kind of blank with $env 使用另一个内存宿主，`clear` 预置假密钥，读状态、列表与原值后直接调用 `provider.configure` 并查到 null。该用例两次读凭据，未触发取消。安全视角亦确认取消不写和后端清空各有测试。需在同一内存宿主按主机不匹配、地址不变的条件，分别输入两普通空格和一全角空格，真实取消后及重开保存后在测试进程内核对同一密钥。

其余核对：

- 规格和安全视角逐条核对了 1–15。厂商切换、未编辑机密省略、错误与忙碌保护、默认模型和历史来源、任务与默认审批档区分、授权撤销及网络列表持久化均有对应断言。只改密钥后的当前会话选项仍待走查。回退占位端到端用 authToken，长短值用 apiKey，apiKey 回退另由路由测试核对。未见新增持久化或特权通道。
- 三视角复核测试改动，原下拉改查标题、切换行或首字段，选档改在打开菜单后核对，旧常驻说明改由加载后的双语逐行测试承接。未见门禁或硬规则变更。验收 5、15 的 CI 旧码复现、跨平台桌面用例和现场走查未核。
- 突变视角逐项改动并复原，相关 Vitest 均因断言失败退出 1。验收 1 只覆盖机密提示，13 只覆盖双语说明，14 覆盖既有模型逻辑。桌面未验证项为验收 2 删除 `ProviderSettings.chooseProvider` 的清错操作、6 让保存按钮忽略未加载状态，均未计入存活或检出。
- StrykerJS 10.1.1 对两份改动共 7 个 TSX 文件的变更片段运行相关单测。本份 197 项中，检出 57 项，局部存活 84 项，未覆盖 56 项。保存按钮禁用、其他厂商筛选和审批下拉文本仍依赖桌面断言，CustomVendorSection 的改动行未生成自动突变。局部报告不能证明全量门禁存活。

### 突变 M1 · settings-pages 验收 1 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/ProviderSettings.tsx
测试：apps/desktop/test/renderer-settings-pages.test.ts
原文：
```
key.secret && (
```
改成：
```
!key.secret && (
```

### 突变 M2 · settings-pages 验收 3 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/ProviderSettings.tsx
测试：apps/desktop/test/renderer-settings-pages.test.ts
原文：
```
entry.models.length === 0 ? null : (
```
改成：
```
entry.models.length !== 0 ? null : (
```

### 突变 M3 · settings-pages 验收 4 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/ProviderSettings.tsx
测试：apps/desktop/test/renderer-settings-pages.test.ts
原文：
```
'•'.repeat(16)
```
改成：
```
'•'.repeat(12)
```

### 突变 M4 · settings-pages 验收 5 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/ProviderSettings.tsx
测试：apps/desktop/test/renderer-settings-pages.test.ts
原文：
```
(draft.values[key.name] ?? '').trim() === ''
```
改成：
```
(draft.values[key.name] ?? '') === ''
```

### 突变 M5 · settings-pages 验收 7 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/ApprovalDefaultSection.tsx
测试：apps/desktop/test/renderer-06-mode.test.ts
原文：
```
if (result?.ok) setMode(result.data.approvalMode)
```
改成：
```
setMode(next)
```

### 突变 M6 · settings-pages 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/FolderAccessSection.tsx
测试：apps/desktop/test/renderer-settings-pages.test.ts
原文：
```
folders.map((folder) => (
```
改成：
```
folders.slice(0, 1).map((folder) => (
```

### 突变 M7 · settings-pages 验收 9 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/SandboxPane.tsx
测试：apps/desktop/test/renderer-sandbox.test.ts
原文：
```
filter((_, at) => at !== index)
```
改成：
```
filter((_, at) => at === index)
```

### 突变 M8 · settings-pages 验收 10 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/SandboxPane.tsx
测试：apps/desktop/test/renderer-sandbox.test.ts
原文：
```
n: error.index + 1
```
改成：
```
n: error.index
```

### 突变 M9 · settings-pages 验收 11 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/SandboxPane.tsx
测试：apps/desktop/test/renderer-sandbox.test.ts
原文：
```
{showsSandboxStatus(view) ? (
```
改成：
```
{view.posture.state === 'degraded' ? (
```

### 突变 M10 · settings-pages 验收 12 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/SandboxPane.tsx
测试：apps/desktop/test/renderer-sandbox.test.ts
原文：
```
onChange={() => void onSave({ profile })}
```
改成：
```
onChange={() => void onSave({ profile: 'workspace-write' })}
```

### 突变 M11 · settings-pages 验收 13 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/ApprovalDefaultSection.tsx
测试：apps/desktop/test/renderer-06-mode.test.ts
原文：
```
'approvalMode.settings.defaultAuto'
```
改成：
```
'approvalMode.auto.description'
```

### 突变 M12 · settings-pages 验收 14 · 门禁 test
文件：apps/desktop/src/renderer/src/lib/provider-model-selection.ts
测试：apps/desktop/test/renderer-provider-model-selection.test.ts
原文：
```
saved?.id === entry.id && saved.source === undefined
```
改成：
```
saved?.id === entry.id
```

### 突变 M13 · settings-pages 验收 15 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/ProviderSettings.tsx
测试：apps/desktop/test/renderer-settings-pages.test.ts
原文：
```
if (clearing(key, draft)) return SECRET_STATUS.clearing
```
改成：
```
if (key.configured && clearing(key, draft)) return SECRET_STATUS.clearing
```

## 实施 · 2026-12-16 · 首轮处置对应提交

- 撤销文件夹及移除网站缺少关联说明 · 已修 937bb737，测试证据见「设置页联验修复」。
- 验收 15 没有核对取消后内存值 · 已修 937bb737，同一次组件测试串联关闭回调、内存宿主、重开和保存，点击另由桌面用例核对。以上两条等待独立复审。

## 实施 · 2026-12-16 · 设置审批菜单 Esc 焦点

- 恢复获批原型 13.3、13.4 与验收 7、13 的键盘行为。#168 的 `d8152d88` 在 macOS 桌面和 Linux 第 1 片重现，#170 合入 #166 后的 `abbd3ae2` 在 macOS 桌面同样重现。第一次 Esc 已关闭审批菜单，设置窗口仍开着，但触发框未获焦。
- 在 headless Chromium 使用实际审批菜单组件，从键盘进入菜单项后按 Esc。修复前菜单项失焦，外层设置弹窗先收走焦点，默认的菜单还焦随后又被外层焦点陷阱覆盖。现在 `apps/desktop/src/renderer/src/components/settings/ApprovalDefaultSection.tsx` 的 `ApprovalDefaultSection` 在 Esc 关闭回调里先把焦点交回触发框，再由菜单关闭。两种设置弹窗结构各验证了鼠标开菜单及键盘开菜单后用 End 进入选项。先按 Esc，设置窗口仍打开且触发框获焦，再按 Esc 才关闭设置。
- `apps/desktop/e2e/approval-mode.spec.ts` 保留新任务和当前任务的档位断言，现单独核对第一下 Esc 后菜单关闭、触发框获焦、设置窗口仍开着。`apps/desktop/e2e/settings-layout.spec.ts` 先核对菜单项已经获焦，再核对 Esc 归还焦点。相关三个单测文件 48 项、格式、lint 和类型检查通过。本机用浏览器复核焦点时序，桌面 E2E 待新提交的 macOS 和 Linux CI。
- 本地 spec-check 的 57 条拦截均来自评审门禁，涉及 restore-dialog 尚未通过及两份规格在评审后继续变更。#168 的突变 job 只拦 M6 片段过期，待评审处置。#170 Linux 第 3 片的还原弹窗失败另行处理。余下 Linux 分片在本次交接时未核实。

## 实施 · 2026-12-16 · 验收 8 突变定位更新

独立突变视角在 `1f4eab76` 的隔离副本核对，组件和检出用例到 `2d7a56f5` 均未变。基线 10 项通过（退出码 0）。只打入 M14 后，8 项通过，2 项失败（退出码 1）。验收 8、13 的 zh-CN 和 en 用例都要求两条授权有两个撤销按钮，实际只有一个。

撤销突变 M6：`FolderAccessSection` 为每行撤销按钮关联说明，在 `folders.map` 的回调中增加了 `index` 参数，原文已无法定位。由 M14 保留相同的“只显示第一条授权”突变。

### 突变 M14 · settings-pages 验收 8 · 门禁 test
文件：apps/desktop/src/renderer/src/components/settings/FolderAccessSection.tsx
测试：apps/desktop/test/renderer-settings-pages.test.ts
原文：
```
folders.map((folder, index) => (
```
改成：
```
folders.slice(0, 1).map((folder, index) => (
```

## 实施 · 2026-12-16 · 审批菜单重开后的键盘导航

- #168 的 Linux 桌面 CI（运行 49733306520，任务 153209182551）在验收 7、13 的四种语言和尺寸组合中均未通过 End 后自动项获焦断言。本机复现为测试过早发键，见 [E5](evidence.md#e5--审批菜单重开后的焦点)。
- `apps/desktop/e2e/settings-layout.spec.ts` 的「两页滚动、长说明与键鼠选档」补查两次选档后菜单关闭、两次重开后首项获焦。Home 前先移到末项并确认焦点，避免停在首项也能通过。原断言全部保留，未改组件或权限逻辑。
- 无头 Chromium 菜单操作 16 组通过，格式、lint、类型和相关三文件 48 项单测通过。未在本机运行 Electron，完整桌面用例待 CI。
- 本地 `python3 .sdd/spec-check.py` 的 85 条拦截均来自评审门禁。两份规格仍为不通过或有评审后改动，检查器未识别本份首轮两条发现的处置，待独立复核。

## 评审 · 2026-12-16 · 审过 0abe609e

结论：通过    评审：#168 实施第 2 轮，heavy。增量：只看 d945cfcf..0abe609e 的首轮处置、焦点修复及受影响的调用方。规格与测试、调用方与安全两个独立视角及新上下文汇总均为 GPT-6，M14 独立核验者的具体型号未核实。未开自动合并。
突变：本轮 1 个，M14 替换已撤销的 M6，首跑存活 0 个。隔离副本基线 10 项通过，改坏后两种语言各有 1 项因只显示首条授权而失败。原文、登记和验收 8 矩阵一致，组件与检出用例从 1f4eab76 到本次被审版本未变。运行 49737220626 的任务 153218513067 用指定测试检出 13/13，含 M14，过期 0 个。首轮未运行的两项桌面突变仍不计入统计。

发现：

- [major] 撤销文件夹按钮没有关联该行的后果说明，网站移除按钮同样缺少关联。两视角一致，按「其他违反验收和规矩」定级。 · 证据：验收 8、9、10、13。按行核对说明的测试修前失败 3 项，修后两文件 31 项通过。`apps/desktop/src/renderer/src/components/settings/FolderAccessSection.tsx` 的 `FolderAccessSection` 逐行关联撤销后果，`SandboxPane.tsx` 的 `SandboxFields` 逐行关联上传说明，仅适用行包含代理警告。两组标识与新增地址栏互异，不含路径或地址。原撤销对象、移除索引和忙碌保护不变。桌面用例同时检查可访问描述与撤销、移除操作。 · 已修 937bb737
- [major] 验收 15 指定的「取消后核对内存中原密钥未变」没有实际检查。两视角均确认已补齐，按「其他违反验收和规矩」定级。 · 证据：`apps/desktop/test/renderer-settings-pages.test.ts` 的 cancelling preserves the mismatched key before saving 分别用两普通空格和一全角空格，每例两次打开共用一个内存宿主、同一地址和键。两次均核对主机不匹配、未配置和删除提示。关闭回调后无写入且原值仍在，重开提交仅写一次原始空白，读回 null。夹具沿用原路由。预置草稿的组件测试查内存，`apps/desktop/e2e/settings-providers.spec.ts` 的 `check` 另验真实点击、重开及提交顺序。 · 已修 937bb737
- [major] Esc 关闭审批菜单后触发框未获焦，违反验收 7、13，按「其他违反验收和规矩」定级。 · 证据：任务 153197077947、153197078049 均在菜单已收起后等待触发框获焦失败。`apps/desktop/src/renderer/src/components/settings/ApprovalDefaultSection.tsx` 的 `ApprovalDefaultSection` 仅在 escape-key 关闭时归还焦点，不写入档位。两视角均核对了当前任务手动、新任务自动、第一次 Esc 关菜单并回焦、第二次才关设置。 · 已修 2d7a56f5

增量核对：

- 任务 153209182551 中英宽窄四例均在 End 后自动项未获焦。对照 E5 和 `apps/desktop/e2e/settings-layout.spec.ts` 的「两页滚动、长说明与键鼠选档」，ecc646c8 保留全部原断言，另查选档后菜单关闭、两次重开后首项获焦，先 End 到末项再 Home 回首项。E5 的 16 组浏览器操作只引用证据记录，未独立重跑。Linux 任务 153219502469 的四例均已通过。
- 运行 49737220626 对应 8f759e22。任务 153218512528 的路由、沙箱和设置页单测共 89 项通过。切换目标分支取消运行前，Linux 任务 153219502476、153219502399、153219502469 已通过审批、撤销、网络、两页键盘操作与厂商设置用例。三次断流后的「去设置」同时核对首个输入框和设置页地址。macOS 任务 153219502313 已通过本份选中的两条审批与文件夹用例，四组布局用例归 Linux。
- 另核运行 49733608318 的 Linux 任务 153208579655、153208579591，验收 3 双语默认型号、6 保存时阻止关闭和切页、1、13 暗色对比度均通过。该版本 22ffe4b4 的 `apps/desktop/e2e/provider-settings.spec.ts`、`apps/desktop/e2e/ux-foundation.spec.ts`、设置组件及厂商路由与被审版本一致。仅采用上述用例结果。
- 8f759e22 合入 dev 至 0abe609e 后，设置组件、上述用例和两份修订记录未变。模型菜单调用方保留四处新版厂商切换定位，新增会话模型确认与设置保存分开。验收 1–15 的自动断言已有通过证据。整条 CI 仍须在最新提交重跑，现场走查和 owner 验收另计。

## 整合复核 · 2026-12-20 · settings-pages

- 实施 PR #168 增加 1814 行、删除 408 行，15 项验收。按本批 #156 的 5425 行、15 项参照，均未超过 1.5 倍。合入后 49742898693 通过。后续单次切换到连接器页时滚动区域异常的记录见 shell-chrome 复核，走查时核对。
