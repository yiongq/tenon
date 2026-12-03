# 安装包

Status: implemented
Approved: ready · 2026-12-01 · 「packaging 改 ready」 · 对话
Approved: implemented · 2026-12-02 · 「packaging 改 implemented」 · 对话
Tier: heavy — 沙箱 helper 在包里的路径、钥匙串在打包后的身份都要先实测，而且第一次对外发布安装包
Changes: 04 §依赖（增补：打包版的 helper 路径）；04 §档位到 srt 配置（增补：打包版的「srt 包目录」取整个应用目录）；03 §接口（增补：McpPoolOptions 只增可选成员 clientVersion）
Changed by: third-party-licenses（§安装包怎么打）；third-party-licenses（§已知限制与代价）

## 给你看的一页

做什么：打 tag 时让 CI 打出 Mac 和 Linux 安装包，照用户的方式装上、打开、确认能用，再建一个草稿发布，你看过再公开。

```
推版本 tag ──► 比对 tag 和版本号，对不上就停，后面都不跑
   ├─► Mac 机器：打包 ─► 解开 ─► 照用户的方式打开 ──────┐
   └─► Linux 机器：打包 ─► 装上 ─► 按应用菜单的命令打开 ─┤
             读日志：窗口出来了、沙箱生效、正常退出 ◄────┘
             建一个草稿发布，附两个包；你看过再公开
```

例子：你推 v0.1.0。几分钟后，发布页面多一个草稿，标题是 v0.1.0，附 2 个文件，Mac、Linux 各一个，文件名里都带 0.1.0；说明的第一句写着这是没签名的预览版。你点「发布」之前，只有对仓库有写权限的人看得见它。

怎么算做完：
- 你推一个版本 tag → 发布页面多一个草稿，附两个包，说明里写着未签名、先拖进「应用程序」和怎么打开（验收 2、4、8）
- 版本号和 tag 对不上 → 比对那一步失败，打包和建草稿都不跑（验收 1）
- 你在 Mac 上下载那个包、拖进「应用程序」，到「隐私与安全性」点「仍要打开」→ Tenon 打开，关于窗口写 0.1.0（验收 2、9）
- 你在安装版里点「帮助 → 打开日志文件夹」→ 访达打开安装版自己的日志文件夹（验收 9）
- 你在 Ubuntu 24.04 上装 Linux 包 → 一条命令连同沙箱要的三个工具一起装好，从应用菜单打开，沙箱生效（GitHub 的 24.04 机器上另装这三样时看过；别的机器看设置里的沙箱状态）（验收 4）
- 你打开安装版 → 会话和设置是空的，开发版的不受影响；开发版存过的 key，安装版第一次用时钥匙串弹框问你，允许之后能用（验收 5、10）
- 沙箱里的命令想改 Tenon 自己的程序文件，或让 Tenon 的主程序当普通 Node 去跑它给的脚本 → 做不到（验收 12、13）
- 你翻装好的包 → 里面有许可证和三套字体的许可文本（验收 6）

不做：签名和公证；自动更新；Windows 包；其他 Linux 格式和 Intel Mac 包；升级沙箱组件。

代价和已知限制：Mac 包没签名，第一次打开要去「隐私与安全性」放行；别人没法验证这个包真是你发的，包发布后被换掉也看不出来；能推 tag 的人就能发包。依赖或 CI 机器本身被动手脚，只靠钉版本兜一部分。电脑上已经在跑的别的程序能改装好的应用、看你的会话和日志、冒名向钥匙串要你存的 key，这一份不防。从「下载」里直接打开时，沙箱的保护到不了原件，所以要先拖进「应用程序」。
每装一个新版本，都要重新到「隐私与安全性」放行一次，钥匙串也会重新要你输登录密码；点「始终允许」才不再问，点「允许」只管一次，连弹两三次是正常的（你在自己的 Mac 上试过）。两边共用 key 的范围比原先想的大：名字相同的连接器共用凭据，在一边删掉连接器会删掉另一边还在用的凭据，会话专用文件夹两边也共用；你定了不因此改。外人的 PR 能改工作流文件，「PR 上不留安装包」只管得住正常的 PR；要挡住，得你在仓库设置里把外部贡献者的工作流都设成要你批准才跑。安装版不能挂调试器，靠环境变量加公司根证书的做法在安装版里不起作用。Ubuntu 26.04 上沙箱用不了，命令每条都问。Linux 没有钥匙串服务时，key 重启就丢，也不提示。包里还没有第三方依赖的许可证汇总，发给别人之前要补。

要你定的：这一份 20 张卡都已定（ready 之后加了 2 张，D36、D37），每张都标了推荐，你都选了推荐项（D11 后来被 D31 取代；D33 的代价写错过，改对后你重选了一次，仍是原来那项）；没有难退的，4 张选错不太好退（D2、D7、D9、D12）。lead 还替你定了 25 项，写在决策记录里，你不推翻就算认可；最要紧的列在最后一条。
- 你定了：打成草稿，你看过再公开；只打 Apple 芯片的 Mac 和 x64 的 Linux；Linux 只发 Ubuntu、Debian 用的那种包（不是再加 Intel Mac、Windows，或会关掉浏览器沙箱的便携格式）。
- 你定了：安装版叫 Tenon，数据和开发版分开；钥匙串里的 key 两边共用（不是安装版另起一份）。
- 你新定的：这一版就关掉能让别的代码借 Tenon 主程序运行的三个开关；沙箱禁止写的范围扩大到整个应用。
- 你新定的：发布工作流里只有最后建草稿的那一步、且只在推 tag 时能写发布页；改了打包相关文件的 PR 也打包、装上、冒烟，但不留安装包。另有 6 条见决策记录。
- lead 替你定的：Mac 包只做本机签名，不公证；首个版本 0.1.0，手工改版本号；打包工具用发布规范里早就写下的那一个；冒烟照用户的方式打开、读日志判断；重跑发布时先查有没有同名的草稿，有就停下等你删。

## 外部依据

- 依赖错误日志那一份（`docs/features/error-logs/`，2026-11-29 已 implemented）：冒烟读它 §接口「日志行」里的 `app.start`、`window.shown`、`sandbox.posture`、`sandbox.helpers`、`app.quit` 与运行标记，文件在 `<userData>/profiles/local/personal/logs/`；一律按 JSON 逐行解析、看 `event` 字段。
- SIGTERM 在 srt 装上信号监听之后、Tenon 登记之前只让 srt 复位、不退出（那一份 §日志怎么写「SIGTERM」）；`apps/desktop/src/main/index.ts` 里 `registerSandboxSignals` 的登记排在写沙箱状态与 helper 两行之前（2026-11-29 核过），所以冒烟等这两行都出来再发。打包版的启动失败弹框与登记值的替换由那一份测，这里不另测。
- helper 必须在 asar 外、按资源目录拼路径（E1、E2）；macOS 上 helper 路径错了姿态照样「生效」（E3、P2）；原生模块的 `.node` 由 electron-builder 放进 `app.asar.unpacked`（E21）。
- 关入口：Electron 默认认 `ELECTRON_RUN_AS_NODE`、`NODE_OPTIONS` 与 `--inspect`，electron-builder 在签名之前改写 fuse，界面从 `file://` 加载（E19）。
- 发布工作流：fork 来的 PR 只拿到只读 token、拿不到 secrets，`pull_request` 跑的是 PR 合并提交里的工作流；被跳过的 job 显示成功（E18）；`gh release create --draft` 不查重、上传失败也不清理（E10）。
- electron-builder 26.18：ad-hoc 要写 `identity: "-"`（E7）；deb 自带 AppArmor 配置、要维护者邮箱（E8），`deb.depends` 整表替换默认列表（E20）；依赖与原生模块（E9）；默认文件名带包名里的斜杠（E16）。
- 钥匙串按签名身份放行、ad-hoc 的身份随重新打包变化（E4、E5、P4）；从「下载」里就地打开会被搬到随机的只读路径运行（E22）；Gatekeeper（E14、P7）。
- runner：`ubuntu-latest` 已是 26.04，Linux job 钉 24.04（E6、P3、E17）。冒烟不用 Playwright（E11），打包版拒绝所有测试接缝（E12）。
- 仓库现状（E13）、应用名从哪来（E15、P6）、读工作流用的解析库（E23）。探针 P1–P6 跑完；P8（关掉 fuse 后包还能用）与人工的 P7 还没做。调研原文与核实在仓库外的私有笔记（另记）。

## 接口

只写新增与改动的部分。日志行的格式归 error-logs §接口，这里不改。

```ts
// apps/desktop/src/main/host/sandbox-config.ts —— helperPaths 只增一个参数，新增 sandboxPathsFor（§对 04 的增补）
export function helperPaths(arch: string = process.arch, resourcesPath: string | null = null): HelperPaths
// resourcesPath 非 null 时：packageDir = resourcesPath
//   applySeccomp = <resourcesPath>/sandbox/seccomp/<arch>/apply-seccomp
//   javaAgentJar = <resourcesPath>/sandbox/java-proxy-agent/srt-proxy-agent.jar
export function sandboxPathsFor(q: {
  readonly isPackaged: boolean
  readonly resourcesPath: string | undefined // 传 process.resourcesPath
  readonly platform: 'darwin' | 'linux'
  readonly arch: string
}): { readonly helpers: HelperPaths; readonly srtPackageDir: AbsolutePath }
// isPackaged 为假：helpers = helperPaths(arch)，srtPackageDir = helpers.packageDir，不看 resourcesPath
// isPackaged 为真：helpers = helperPaths(arch, resourcesPath)，srtPackageDir 是整个应用目录：
//   darwin 取 resourcesPath 往上两级（<x>/Tenon.app/Contents/Resources → <x>/Tenon.app）
//   linux 取往上一级（/opt/Tenon/resources → /opt/Tenon）；resourcesPath 没有值、不是绝对路径或形状不对时抛错、不往上推：
//   darwin 必须是 <名>.app/Contents/Resources，linux 必须以 /resources 结尾且上一级不是根目录
// createDesktopSandboxRuntime 的 helpers 与 paths.srtPackageDir 都改由它取

// packages/kernel/src/mcp/pool.ts —— 只增一个可选成员（§对 03 的增补）
export interface McpPoolOptions { /* 已有成员不动 */ readonly clientVersion?: string }
// packages/kernel/src/mcp/connection.ts —— 连接池把版本交给两种连接的通道，各只增一个可选成员（owner 2026-12-02 同意，D36）
export interface McpStdioServerSpec { /* 已有成员不动 */ readonly clientVersion?: string }
export interface McpHttpServerSpec { /* 已有成员不动 */ readonly clientVersion?: string }

// apps/desktop/packaging/check-tag.mjs —— release 工作流的 version job 调它
export function tagMatchesVersion(tag: string, version: string): boolean
// 只有 version 是三段数字 X.Y.Z、tag 逐字等于 `v` 加 version 时为真；命令行入口读环境变量 TAG
// 与 apps/desktop/package.json 的 version，不一致时把两者都打到 stderr、退出码 1
```

新增的配置与文件：`apps/desktop/electron-builder.yml`、`apps/desktop/packaging/release-notes.md`、`apps/desktop/packaging/check-tag.mjs`、`apps/desktop/resources/licenses/OFL-1.1.txt`、`.github/workflows/release.yml`、冒烟用例 `apps/desktop/test/package-smoke/package-smoke.test.ts`、读工作流与打包配置的测试 `apps/desktop/test/packaging/`；要点见 §安装包怎么打。

**迁移和回退**：安装版的数据目录是新的（系统应用数据目录下的 `Tenon`），不迁移开发版的数据（D7）；开发版的数据目录不动。钥匙串里的条目两边共用，不搬（D9）。回退就是删掉安装版，它在 `~/Tenon/workspaces/` 下留的会话文件夹要另删；开发版不受影响。没有回不去的点。

## 一直要成立的规矩

- `apps/desktop/package.json` 的 `name` 是 `@tenon-app/desktop`、没有 `productName`；productName 只写在打包配置里（由测试守）。
- 打包版交给沙箱的两个 helper 路径都在 `process.resourcesPath` 下、不含 `.asar`；`isPackaged` 为假时照 04 §依赖 不变，哪怕 `resourcesPath` 有值（由 `sandboxPathsFor` 的单元测试守，含「isPackaged 为假而 resourcesPath 有值」那一格）。
- 冒烟不给被起的应用设任何 `TENON_` 开头的环境变量，不用 Playwright，不传 `--no-sandbox`（由冒烟断言守：读被起的应用自己的环境与命令行，Linux 读 `/proc/<pid>/environ` 与 `cmdline`，macOS 用 `ps -E`；冒烟目录的源码不 import Playwright）。
- release 工作流每个 job 的 `runs-on` 都是字面量 `macos-15` 或 `ubuntu-24.04`，不用 `*-latest`，不用表达式（由测试守：用 `yaml` 解析工作流断言）。
- release 工作流的触发只有推 `v*` tag、手动与 `pull_request`（带 §安装包怎么打 列的路径），没有 `pull_request_target`；顶层 `permissions` 是 `contents: read`；每个 job 都显式写 permissions，`version` 与两个构建 job 逐字是 `contents: read`，只有 `release` 能写，逐字是 `contents: write` 与 `actions: write`（后一项只为删安装包产物，D37），且它的 `if` 钉在推 tag 上；安装包只在推 tag 时上传成产物（由测试守，同上）。
- release 工作流里 `run:` 的脚本不含 `${{`，tag 名这类外部输入只经 `env:` 进（由测试守，同上）。
- release 工作流在装 deb 之前不装 bubblewrap、socat、ripgrep，不改 sysctl 与 AppArmor（由冒烟断言守：装之前三样都没装，`kernel.apparmor_restrict_unprivileged_userns` 启动前后都是 1）。
- 改 `.github/workflows/**` 或测试运行配置的 PR 不开自动合并，等 owner 点名合并（AGENTS.md「Git」；没自动化，靠评审）。

## 防谁和怎么定级

- 保护什么：发布出去的包（怕被改）；装好的应用本体与里面的沙箱（怕被改、怕悄悄失效：下次在沙箱外运行的程序文件，显示生效而 helper 不可用）；发布权限与钥匙串里的 key（怕泄漏）。
- 边界：PR 里的代码与配置（不可信）进 release 工作流，由 GitHub 给 fork PR 的只读 token 把关；tag 名（外部输入）只经环境变量进脚本，先过 `version` job 的比对；沙箱里的命令（不可信）碰应用本体，由 denyWrite 里的整个应用目录与关掉的三个 fuse 把关。
- 防谁（一）提 PR 的外人：控制 PR 里的全部文件，包括 `release.yml` 本身；拿不到能写仓库的 token 和任何 secrets，推不了 tag。依据：GitHub 对 fork 来的 PR 只给只读 token、不给 secrets（E18）；工作流里写的 job 权限挡不住他（他能改那份文件），只约束同仓库的推送，那归不防（四）。
- 防谁（二）沙箱里被带偏的命令：控制沙箱内自己起的进程，能设任意环境变量、能执行沙箱里看得见的程序，包括 Tenon 自己的主程序；改不了应用目录里的文件，也没法让主程序当 Node 跑、加载它塞的脚本或开 Node 的调试端口（`--inspect`）。Chromium 自己的 `--remote-debugging-port` 不归 fuse 管，但沙箱里起不来第二份 Tenon（P8 第二轮，开放问题 4、7），沙箱外开它归不防（二）。依据：整个应用目录进 srt 的 denyWrite（§对 04 的增补，D31）；三个 fuse 关掉（D30、E19，P8 确认）。借 runAsNode 读钥匙串这条路只有推理与源码依据、没实跑（E19）。
- 不防（一）包发布之后被换掉，或别人冒充你发包：为什么不防：没签名、没公证，签名要付费的开发者账号；兜底：GitHub 的仓库权限与 HTTPS，签名公证登记在「以后再说」。
- 不防（二）本机上已经能以你的身份运行的别的程序：它能改装好的应用、读数据目录里的会话和日志、冒名向钥匙串要 key。为什么不防：它和 Tenon 同一个用户、同样的权限，应用这一层挡不住，04 也没写防它；兜底：操作系统与钥匙串弹框上你自己的判断（它先改了 Tenon 再借 Tenon 的名义要，框上写的也是 Tenon，分不出来）。
- 不防（三）依赖或 CI runner 镜像本身被动了手脚：为什么不防：验证上游的构建链超出单人项目能做的；兜底：锁文件钉版、runner 标签钉死、01 的构建脚本白名单，只挡一部分。
- 不防（四）你的 GitHub 账号或有写权限的人作恶：能推 tag、能改工作流的人就能发包。为什么不防：这正是仓库写权限的含义；兜底：草稿要你点「发布」才公开，账号的两步验证。
- 不防（五）从「下载」里就地打开：系统在随机的只读镜像路径运行它，denyWrite 盖的是镜像，原件不在里面（E22）。为什么不防：要在应用里另加检测与提示，这一版不做；兜底：发布说明第一步叫用户先拖进「应用程序」。
- 资源预算：运行时没有新的外部输入入口。CI 上：冒烟分两段等日志、各 60 秒，超时算失败、不重试；构建 job 上限 45 分钟，`version` 与 `release` 各 10 分钟；tag 名只和版本号做一次逐字比对，不等就停在打包之前。
- 定级 blocker：不用仓库写权限就能改变发布出的包、或让 PR 触发的 job 拿到写权限或任何密钥；沙箱里的命令能改应用目录里的文件，或能让安装版的主程序当 Node 跑、加载外来脚本、开 Node 调试端口；安装版沙箱状态写着生效而 helper 实际不可用；安装版把机密或没替换的路径写进日志；违反 AGENTS.md 的硬规则。
- 定级 major：违反任何一条验收或规矩；安装版起不来、或沙箱在装好即应生效的平台上降级；安装版读写了开发版的数据目录；包是坏的而冒烟仍然通过。
- 定级 建议：要先有仓库写权限或本机用户权限才做得到的（前提落在「不防」里）；只影响 CI 时长、发布说明措辞的；CI 没覆盖的更新系统上的行为（进已知限制，不挡）。

## 安装包怎么打

- 工具：electron-builder 26.18.0，devDependency，精确钉版（E7、E9）。配置在 `apps/desktop/electron-builder.yml`：`appId: com.yiongspace.tenon`，`productName: Tenon`，`extraMetadata.productName: Tenon`；`directories.output: dist`；`files` 只收 `out/**` 与 package.json，排除 sandbox-runtime 的 `vendor/**`；`asar: true`；`npmRebuild: false`；`publish: null`。
- fuse（D30、E19）：`electronFuses` 写 `runAsNode: false`、`enableNodeOptionsEnvironmentVariable: false`、`enableNodeCliInspectArguments: false`，其余不写、保持 Electron 默认：cookie 加密不开（Tenon 不在 cookie 里放凭据，开了要多访问一次钥匙串），`file://` 的额外权限留着（界面从 `file://` 加载），主进程专用快照不开；asar 完整性校验与只从 asar 加载两项进「以后再说」。
- 依赖：kernel、contracts 与只进打包产物的依赖挪到 devDependencies，`dependencies` 只留主进程运行时不打进 bundle 的包；P8 照挪好的分类打包。两个原生模块用自带预编译件，每个平台在自己的 runner 上装依赖后打（E9）。新依赖带构建脚本时只往 `pnpm-workspace.yaml` 的 `ignoredBuiltDependencies` 追加，`strictDepBuilds` 与 `onlyBuiltDependencies` 不动（01 §SQLite 实现约束）；P1 实测只有 `electron-winstaller` 一个。`apps/desktop` 另加 devDependency `yaml` 2.9.1（精确钉版），读工作流的测试用（E23）。
- helper：`extraResources` 把 sandbox-runtime 的 `vendor/seccomp/<arch>/apply-seccomp` 与 `vendor/java-proxy-agent/srt-proxy-agent.jar` 拷到资源目录的 `sandbox/` 下，保留执行位。两个原生模块的 `.node` 由 electron-builder 放进 `app.asar.unpacked`、随整包 ad-hoc 签名（E21）；01 §SQLite 实现约束 那一句的「公证」随「以后再说」里的签名公证走。
- 许可证：仓库根的 LICENSE、NOTICE 和 `apps/desktop/resources/licenses/OFL-1.1.txt` 随 `extraResources` 进资源目录，落在 `LICENSE`、`NOTICE`、`licenses/OFL-1.1.txt`；OFL 文件先列 NOTICE 里三套字体的版权行，后接 SIL 官方的 OFL 1.1 全文，原样不改（E13）。
- 名字与数据（D7）：安装版的应用名是 Tenon，数据在系统应用数据目录下的 `Tenon`；开发模式照旧是 `@tenon-app/desktop`，因为 productName 不写进 `apps/desktop/package.json`（E15、P6）。版本：`apps/desktop/package.json` 改成 0.1.0；日志每行的 `ver` 与 MCP 握手的版本都取 `app.getVersion()`。
- macOS：只打 arm64 的 zip，`mac.artifactName: tenon_${version}_${arch}.${ext}`；`mac.identity: "-"`；`hardenedRuntime: true`，entitlements 用 electron-builder 26 的默认三项（P5）；不公证。
- Linux：只打 x64 的 deb；`executableName: tenon`；`linux.artifactName: tenon_${version}_${arch}.${ext}`（E16）；维护者 `yiongq <11135932+yiongq@users.noreply.github.com>`（D12）；package.json 写 `repository`（GitHub 仓库地址）、版权沿用 NOTICE 第二行（E8），写在打包配置的 `copyright` 里（它进 macOS 的 Info.plist，关于窗口显示的就是这一行）。装到 `/opt/Tenon/`，桌面入口不带 `--no-sandbox`。
- deb 的依赖：`deb.depends` 写全十二项：electron-builder 26.18.0 的默认九项 `libgtk-3-0`、`libnotify4`、`libnss3`、`libxss1`、`libxtst6`、`xdg-utils`、`libatspi2.0-0`、`libuuid1`、`libsecret-1-0`，加 `bubblewrap`、`socat`、`ripgrep`。写了它就整表替换默认（E20），升 electron-builder 时照新版的默认列表重抄。
- 工作流（触发与权限）：新建 `.github/workflows/release.yml`（门禁文件），触发只有推 `v*` tag、手动与 `pull_request`（不用 `pull_request_target`，D33）。PR 只在改了这些路径时触发：`.github/workflows/release.yml`、`apps/desktop/electron-builder.yml`、`apps/desktop/package.json`、`apps/desktop/electron.vite.config.ts`、`apps/desktop/packaging/**`、`apps/desktop/resources/**`、`apps/desktop/src/main/**`、`apps/desktop/test/package-smoke/**`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`LICENSE`、`NOTICE`。顶层 `permissions: contents: read`；不进 `ci-ok`。
- 工作流（比对与构建）：`version`（`ubuntu-24.04`）不带 job 级 `if`、每次都跑：`github.ref_type` 是 tag 时跑 `check-tag.mjs`，tag 名经环境变量 `TAG`（取 `github.ref_name`）进脚本，不一致就失败；不是 tag 时打一行「不是 tag，不比对」后成功，免得构建被连带跳过却显示成功（E18）。`build-mac`（`macos-15`）与 `build-linux`（`ubuntu-24.04`）都 `needs: version`，`--publish never` 打包后跑冒烟；只在推 tag 时把那个包上传成产物（保留 1 天，只为传给 `release` job；诊断目录仍留 7 天），PR 与手动触发不上传安装包，失败时上传诊断目录。 `build-mac` 的打包步骤设环境变量 `CSC_FOR_PULL_REQUEST: 'true'`：electron-builder 发现是 PR 触发的构建会跳过签名（P8 第一轮实测，整包 `codesign --verify` 失败），不设的话 PR 上的冒烟测的不是签过名的包（读工作流的测试查这个变量在）。
- 工作流（建草稿）：`release`（`ubuntu-24.04`）`needs: [version, build-mac, build-linux]`，`if: github.event_name == 'push' && github.ref_type == 'tag'`，只有它能写：`contents: write`（D32）与 `actions: write`（D37）；自查通过后的最后一步用 `gh api` 删掉这次运行里两个安装包产物（诊断产物不删），删不掉这一步失败、打出一句话请 owner 手动删。先用 `gh release view "$TAG"` 查同 tag 有没有发布（含草稿），有、或查询出错（不是「找不到」）就失败、不自动删；再 `gh release create "$TAG" --draft --verify-tag --title "$TAG" --notes-file apps/desktop/packaging/release-notes.md <两个包>`；最后 `gh release view "$TAG" --json isDraft,name,assets` 自查：草稿、标题等于 tag、附件正好两个且都带版本号，不对就失败（E10）。
- 冒烟（组织）：一个文件 `apps/desktop/test/package-smoke/package-smoke.test.ts`，同一文件里的用例顺序执行（`{ concurrent: false }`；Vitest 5 没有 `describe.sequential`），没设 `PACKAGE_SMOKE_DIR` 时整组跳过；每个平台只起一次应用，所有断言读这一次。`PACKAGE_SMOKE_DIR` 是构建 job 新建的空目录的绝对路径，里面只放这次打出、要上传（或 PR 上本来要上传）的那一个 zip 或 deb；冒烟只从它出发，不碰 `dist/` 里的中间产物。用例上显式设超时，不改 vitest 配置；日志路径用 `e2e/helpers/logs-dir.ts` 的 `logsDirIn` 算，不 import 会带进 Playwright 的 `e2e/helpers/app-log.ts`。
- 冒烟（起之前）：macOS 用 `ditto -x -k` 把 zip 解到 `PACKAGE_SMOKE_DIR/unpacked/`，起的就是那里的 `Tenon.app`（绝对路径）。Linux 先断言 bubblewrap、socat、ripgrep 都没装、sysctl 是 1，再 `sudo apt-get update`，然后一条 `sudo apt-get install -y <deb>`；从 `dpkg -L tenon` 找出唯一的桌面入口文件，取 Exec、去掉 `%U` 这类字段码。两边都先断言安装版的数据目录还不存在，并在开发版的数据目录 `@tenon-app/desktop` 下放一个哨兵文件、记下目录内容的哈希。
- 冒烟（起与等）：macOS `open -n -a <绝对路径>`，Linux 在 `xvfb-run -a` 下按 Exec 起、输出落文件；都用默认数据目录，不加参数。第一段 60 秒从启动命令返回起算，等这次启动的 `app.start`、`window.shown`、state 为 active 的 `sandbox.posture` 与 `sandbox.helpers` 四行；见到 state 不是 active 就立刻失败并打出 reasons。「这次启动」是启动前日志文件长度（没有文件就是 0）之后的行；pid 取这次 `app.start` 那一行的 `pid`，此后只看这个 pid 的行。
- 冒烟（停与收尾）：四行都到之后，读那个 pid 的环境与命令行、Linux 上读它的渲染进程的 `/proc/<pid>/status`，再发 SIGTERM；第二段 60 秒，等 `app.quit`、运行标记被删、那个 pid 不在了。不论成败，`afterAll` 杀掉那个 pid 与按应用路径找到的残留进程；失败时把日志文件夹、Linux 应用的输出、`ps` 里 Tenon 的进程、macOS `~/Library/Logs/DiagnosticReports/Tenon*` 拷进 `PACKAGE_SMOKE_DIR/diagnostics/`，由 job 上传。
- 发布说明：模板 `apps/desktop/packaging/release-notes.md`，各项依次是：第一句写这是没签名的预览版；macOS 先把 Tenon.app 拖进「应用程序」再打开（E22），再经「系统设置 → 隐私与安全性 → 仍要打开」放行（E14）；Linux 怎么装（`sudo apt install ./<文件>`），Ubuntu 24.04 上沙箱在 GitHub 的镜像上装好即生效（别的机器看设置里的沙箱状态），26.04 上不可用、命令每条都问（P3、E17）；日志在 `~/Library/Application Support/Tenon/profiles/local/personal/logs`（Linux `~/.config/Tenon/…`），里面没有什么；钥匙串弹框（P7 的结果）；已知限制（§已知限制与代价）。
- 写明的字面量（测试照这些断言；2026-12-01 测试作者反馈后补，都是把原来的话写具体）：
  - 比对步骤：`if: github.ref_type == 'tag'`，`run: node apps/desktop/packaging/check-tag.mjs`，env `TAG: ${{ github.ref_name }}`；不是 tag 的那一步 `if: github.ref_type != 'tag'`，输出里有「不是 tag，不比对」。
  - 建草稿：`gh release create` 在 tag 之后恰好两个位置参数（两个包各一个）；之前有一次 `gh release view` 查重，之后一次 `gh release view --json isDraft,name,assets` 自查；release job 里不出现 `gh release delete`、`edit`、`upload` 与 `--draft=false`。
  - 产物文件名：`tenon_<版本>_arm64.zip` 与 `tenon_<版本>_amd64.deb`（P8 实测）。
  - OFL 正文：取 Google Fonts 与 Adobe source-serif 发布的那一份 OFL.txt，从 `-----` 分隔线起到末尾，sha256 `f05e84c3000faf09cf8e445d35018b01fc0d6026953840e9398aeab501b86da2`；`@fontsource-variable` 包里的 LICENSE 与 rsms/Inter 仓库的那份字节不同，不用。三行版权写不写字体名都可以。
  - fuse：Electron 44 有九个，第九个（WasmTrapHandlers）electron-builder 26.18 不管、保持默认开；三项关掉后的状态字节是 `000000011`。
  - desktop 的握手版本：`createDesktopMcp` 的选项里收 `clientVersion`，由 `index.ts` 传 `app.getVersion()`；`controller.ts` 不直接 import electron 的 `app`。除矩阵里的 e2e 外，再有一条单元用例守「选项里的版本原样交给连接池」。

## 对 04 的增补

04 §依赖 的 helper 一条只管开发构建；04 §档位到 srt 配置 的 denyWrite 里的「srt 包目录」也照它取。打包版（`app.isPackaged` 为真）另按下面取，开发构建不变，都由 `sandboxPathsFor` 定：
- 两个 helper 随包放在资源目录下：`<resourcesPath>/sandbox/seccomp/<arch>/apply-seccomp` 与 `<resourcesPath>/sandbox/java-proxy-agent/srt-proxy-agent.jar`，都是 asar 外的普通文件，apply-seccomp 有执行位。macOS 包同样带这两个文件，04 §启动、自检与姿态 第 2 步的检查不改（E3）。交给 srt 的 `seccomp.applyPath`、`javaAgentJarPath` 就是这两个绝对路径。
- denyWrite 里的「srt 包目录」在打包版里取整个应用目录（D31，取代 D11）：macOS 是 `.app` 包的根目录（资源目录往上两级），Linux 是安装目录（资源目录往上一级，即 `/opt/Tenon`）。主程序、Electron 框架与 app.asar 都在里面；04 那一节的其余条目与「链接」的解法不变。
- 打包版从不把 app.asar 里的路径交给 srt：那里「文件在」的回答不可信，bwrap 里也看不到它（E1、E2）。
- 随包的 helper 取自 node_modules 里精确钉版的 sandbox-runtime；升级 srt 时随包文件一起换，照 04 §依赖 重跑验收 10–16（E2）。

## 对 03 的增补

03 §接口 的 `McpPoolOptions` 只增一个可选成员 `clientVersion: string`。连接池建 MCP 客户端时，stdio 与 HTTP 两种连接的客户端信息的 version 都取它，缺省仍是 `0.0.0`，name 仍是 `tenon-kernel`；desktop 的 `createDesktopMcp`（`apps/desktop/src/main/mcp/controller.ts`）从选项里收 `clientVersion`、原样交给连接池，值由 `apps/desktop/src/main/index.ts` 传 `app.getVersion()`；连接池再经 `McpStdioServerSpec`、`McpHttpServerSpec` 新增的可选成员交给两种连接（D36）。03 §协议代际 的 `new Client(CLIENT_INFO, …)` 写法不变，只是 version 改从这个选项取。别的不变（D10）。

## 已知限制与代价

- Mac 包没签名：第一次要在系统设置里放行；签名身份每个版本都变（P4），每装一个新版本都要重新放行、钥匙串重新问（P7 实测）：要输登录钥匙串的密码；点 Always Allow 之后不再问，点 Allow 只放行一次；一把 key 实测弹过 1 次，也弹过 3 次，所以不写「每把一次」；做不了自动更新。
- 从「下载」里就地打开时，系统在随机的只读镜像路径运行，沙箱禁止写的是镜像，原件保护不到；只靠发布说明叫用户先拖进「应用程序」，应用里不检测、不提示（E22）。
- 安装版关了三个 fuse：不能用 `--inspect` 调试；`NODE_OPTIONS` 与 `NODE_EXTRA_CA_CERTS` 在安装版里不起作用，靠后者加公司根证书的用户要另想办法（E19）。
- Ubuntu 26.04：GitHub 的 26.04 镜像上三种系统设置都是 `userns-restricted`，先卸掉系统自带的 `bwrap-userns-restrict` 再装 bwrap 的配置才生效（E17）；04 在 Lima 的 arm64 26.04 上只装那份配置就是 active，两处结果相反，原因没查清，修法不归本 spec，登记进「以后再说」（E6、P3）。Ubuntu 24.04 上「装好即生效」只在 GitHub 的镜像上见过，很可能是 deb 自带的 AppArmor 配置连带放行了沙箱起的 bwrap，用户机器上不保证（P3）。
- Linux 没有 Secret Service 时 key 存进内核钥匙环，重启即失、不提示（E4）；Debian / Ubuntu 系以外没有包。包里没有第三方依赖的许可证汇总，草稿发给别人之前要补。
- 两边共用钥匙串的范围比 D9 写的大（owner 定了不改 D9，D34；照这里写进发布说明）：两边账户名相同，名字相同的连接器（名字由用户自取）共用环境变量、请求头里的机密与 OAuth 令牌；在一边删掉连接器，会删掉另一边配置里还在引用的凭据；两边能同时开，令牌存法只在各自进程里加锁。会话专用文件夹两边都在 `~/Tenon/workspaces/` 下，名字不会撞。
- CI 冒烟只在 `macos-15` 与 `ubuntu-24.04` 上跑，更新的 macOS 靠 P7 与走查；测不到 Gatekeeper、App Translocation（E14、E22）与有桌面的 Linux 上的钥匙串（E4）。
- 从第一个安装包上传到工作流把它们删掉之间（正常是几分钟，最长是这一轮跑多久），安装包作为运行产物，登录了 GitHub 的人能从 Actions 页下到（仓库是公开的）；建完并自查通过后工作流把它们删掉（D37）。删失败，或这一轮没走到删除那一步（一个构建失败而另一个已上传、已有同名发布、建草稿或自查失败），已上传的包留到保留期 1 天结束，除非手动删。`release` job 的 checkout 用的也是带两项写权限的 job 令牌（checkout 被换掉归不防（三））。删掉之后要重建草稿得整轮重跑。
- 冒烟不在 `ci-ok` 里：改打包的 PR 冒烟红了不挡合并；评审在开自动合并之前看这个 PR 上 release 工作流的结果，红的不开（没自动化，靠评审）。

## 文档同步

- `docs/architecture/overview.md` 的技术栈表加 electron-builder 一行：26.18.0、为什么选（含「不能低于 26.18.0」）、在本 spec 定。
- `SECURITY.md` 的已知限制加 26.04、keyutils、未签名、就地打开保护不到原件、安装版关掉的三个 fuse。
- 总参考：阶段表加一行；「以后再说」登记「不做」的各条；§13「签名与分发」那一格的「首次打开需右键」改成「系统设置 → 隐私与安全性 → 仍要打开」（E14）；「阶段 0 之前」发布规范表的「CI」一格改成：另起 `release.yml`，打 tag 时打 macOS arm64 与 Linux x64 两个包、建草稿 Release。
- 03、04 页头的 `Changed by` 起草与修订时已加；入口页 `docs/README.md` 随页头改动重新生成。

## 验收标准

1. tag 逐字等于 `v` 加 `apps/desktop/package.json` 的版本号、且版本号是三段数字 `X.Y.Z` 才算一致；预发布后缀、多一段或少一段、前后带空格、`refs/tags/` 前缀都算不一致。不一致时 `version` job 失败，两个构建与建草稿都不跑；一致时往下走；不是 tag 触发时 `version` 照常成功、不比对，构建照跑（比对脚本逐例测，工作流的 job 依赖由读工作流的测试查）。比对那一步真的会让 job 失败：`check-tag.mjs` 的命令行入口在不一致时退出码非 0（测试起子进程实跑）；工作流里这一步的 `if` 逐字等于 spec 写的条件，这一步与 `version` job 都不带 `continue-on-error`，这一步的 `run` 逐字等于那一条比对命令、不带 `shell:`（读工作流的测试查）。
2. macOS 包：CI 在 `macos-15` 上打出文件名带版本号与 arm64 的 zip，`ditto` 解开后是能过 `codesign --verify --deep --strict` 的 ad-hoc 签名的 Tenon.app，Info.plist 的 `CFBundleShortVersionString` 等于版本号；按解开处的绝对路径用 `open -n -a` 起，这次启动的日志里，启动（安装版、版本号对）是第一行（上次没正常退出时 `app.unclean-exit` 可以排在它前面），窗口出来了、沙箱生效（state 为 active）、交给沙箱的 helper 路径都出现；收到 SIGTERM 后正常退出是最后一行、运行标记被删、进程不在了；期间没有 warn 与 error 级的行（只点名放过一行：收到 SIGTERM 之后 `source` 为 `host` 的 `sandbox: reset by a signal; restricted commands are refused from now on`，P8 在两个平台上都见到、SIGTERM 之前一行都没有；别的 warn 不放过；Chromium 自己打到 stderr 的 runner 环境报错不进日志）；应用各进程的命令行里都没有 `--no-sandbox`，进程按命令行里的应用路径在全部进程里找、不只看主进程的直接子进程，至少找到主进程和一个 `--type=renderer` 的进程，找不到算失败（平台：macOS）。
3. 两个包里的两个沙箱 helper 都是 asar 外的普通文件（不是链接），apply-seccomp 有执行位；app.asar 里没有 sandbox-runtime 的 vendor 目录；两个原生模块的 `.node` 都在 `app.asar.unpacked` 下；这次启动日志里 `sandbox.helpers` 的三条路径是 `<app>`、`<app>/sandbox/seccomp/<架构>/apply-seccomp` 与 `<app>/sandbox/java-proxy-agent/srt-proxy-agent.jar`，架构是 arm64 或 x64，都不含 `.asar`（平台：macOS、Linux）。
4. Linux 包：CI 在 `ubuntu-24.04` 上打出 x64 的 deb，它的 Depends 含 bubblewrap、socat、ripgrep 与 §安装包怎么打 列的其余九项；装之前这三样都没装，一条 `apt-get install` 装成（前面可以先 `apt-get update`），装完三样都在；桌面入口的启动命令不带 `--no-sandbox`，照它启动、sysctl 与 AppArmor 都不改，日志的断言同验收 2；找进程的办法同验收 2，至少找到一个 `--type=renderer` 的进程，找不到算失败；找到的每个渲染进程的 `/proc/<pid>/status` 都是 `Seccomp: 2`、`NoNewPrivs: 1`，即 Chromium 沙箱开着（平台：Linux）。
5. 数据目录：`apps/desktop/package.json` 的 name 是 `@tenon-app/desktop`、没有 productName；冒烟里这次启动的 `app.start.userData` 逐字等于 `~/Library/Application Support/Tenon`（Linux `~/.config/Tenon`）；起包之前在开发版数据目录 `@tenon-app/desktop` 下放的哨兵，冒烟之后那个目录的内容哈希不变（平台：macOS、Linux）。
6. 两个包的资源目录里有 `LICENSE`、`NOTICE` 与 `licenses/OFL-1.1.txt`，与仓库里的 `LICENSE`、`NOTICE`、`apps/desktop/resources/licenses/OFL-1.1.txt` 逐字节相同；仓库那份 OFL 文件以 NOTICE 里三套字体的版权行开头（三行在测试里写成字面量），其后的正文与 SIL 官方的 OFL 1.1 全文逐字节相同（sha256 由独立脚本算出、写死在测试里）（平台：macOS、Linux）。
7. 版本号处处一致：两个平台上这次启动的每一行日志的 `ver` 都等于 `apps/desktop/package.json` 的版本；MCP 握手时报的版本，经 stdio 与 HTTP 两种连接都等于连接池收到的 `clientVersion`，不给时仍是 `0.0.0`；desktop 起的连接池拿到的是应用的版本（e2e 用版本取 package.json 的起法，接一个记下握手信息的 stdio 桩 server）。
8. 推 tag 后，发布页面多一个草稿：只有对仓库有写权限的人看得见，标题是 tag，附两个包（GitHub 自动列的两份源码不算），说明里有 §安装包怎么打「发布说明」列的各项（人工）。自动的部分：读工作流的测试断言建草稿的命令带 `--draft` 与 `--verify-tag`、附正好两个文件；release job 建完后自查是草稿、标题等于 tag、附件正好两个且都带版本号，不对就失败。
9. owner 在自己的 Mac 上用浏览器从草稿下载 zip，把解出的 Tenon.app 拖进「应用程序」，经「系统设置 → 隐私与安全性 → 仍要打开」打开；关于窗口里能读到 0.1.0（后面可能跟着括号里的构建号）；「帮助 → 打开日志文件夹」在访达里打开 `~/Library/Application Support/Tenon/profiles/local/personal/logs`，不是 `@tenon-app/desktop` 下的那个（人工）。
10. owner 在开发版里存过 key、建过会话后打开安装版：侧栏没有会话，设置里没选过厂商；不重新填 key，选同一个厂商发一句话（真调用），钥匙串的授权框写的是 Tenon，允许之后有回复；记下弹了几次、点「始终允许」后重开还弹不弹；关掉安装版再开开发版，会话与 key 都还在（人工）。
11. 安装版的日志里没有未替换的路径：冒烟跑完后，`main.jsonl` 的原文里找不到 runner 主目录的绝对路径，也找不到包的资源目录的绝对路径（两样都连同 realpath 后的写法一起查）；正向对照：`app.start.userData` 以 `~/` 开头、`sandbox.helpers.packageDir` 逐字等于 `<app>`，缺一样这条就算失败（平台：macOS、Linux）。
12. 两个包里 runAsNode、NODE_OPTIONS（连同 NODE_EXTRA_CA_CERTS）与命令行 inspect 参数三个 fuse 是关的，其余 fuse 是 Electron 的默认值：冒烟从包里的 Electron 二进制（macOS 是 `Electron Framework`，Linux 是 `/opt/Tenon/tenon`）读出 fuse 那一段，逐个比对测试里写死的期望值（平台：macOS、Linux）。
13. 打包版交给 srt 的 denyWrite 含整个应用目录：资源目录 `/x/Tenon.app/Contents/Resources` 在 macOS 上推出 `/x/Tenon.app`，`/opt/Tenon/resources` 在 Linux 上推出 `/opt/Tenon`；开发构建（isPackaged 为假，哪怕 resourcesPath 有值）照 04 不变，仍是 srt 的包目录。接线也要测：`createDesktopSandboxRuntime` 在 `isPackaged` 为真时交给 srt 的 denyWrite 里有应用根目录（照 `apps/desktop/test/sandbox/self-test-violation.test.ts` 的办法拿到交给 srt 的配置再断言），只留资源目录算失败。

## 开放问题

1. 已定（P7，2026-12-01，结果在 evidence P7，写进发布说明）。原问题：钥匙串弹框的实际样子。没看到的两样留作已知的空白：就地从「下载」打开时的 AppTranslocation 路径；多把 key 时是各问一次还是一次放行。
2. 打包冒烟进不进 `ci-ok`：owner 定（要改分支保护与 `ci.yml`），合并后至少跑过两次 tag 再定；改 implemented 时没定就进「以后再说」。
3. 已定（D34，2026-11-29，不改 D9，写进已知限制与发布说明）。原问题：共用钥匙串的范围比 D9 写的大：同名连接器共用凭据、一边删掉会删另一边还在用的、`~/Tenon/workspaces/` 两边共用（§已知限制与代价）。改不改 D9（比如安装版换服务名，或连接器的账户名带上应用名）由 owner 在批 ready 时定；不改就照已知限制写进发布说明。
4. 已排除（P8 第二轮，2026-12-01）：沙箱外带 `--user-data-dir` 能起第二份 Tenon（那是本机用户自己，归不防（二））；经沙箱里的 `sh -c` 起，两个平台上都起不来（macOS 被 SIGTRAP 结束，Linux 退出码 133，没有 `app.start`），所以沙箱里的命令借不了第二份 Tenon 拿凭据。原问题：沙箱里的命令能不能借正常启动的安装版间接拿到 key。
5. 已定（D35，2026-11-29，不改 01，公证随「以后再说」的签名公证走）。原问题：01 §SQLite 实现约束 写「随应用一起签名公证」，本 spec 只做 ad-hoc 签名、不公证：lead 读作「公证」随「以后再说」的签名公证走、不改 01；owner 批 ready 时认可，或要求页头 Changes 列上 01。
6. 还没排探针的未证实项：Linux 退到内核钥匙环时沙箱里的命令能不能读到 key；deb 自带的 AppArmor 配置会不会让 24.04 上沙箱里的命令也能建 user namespace；ad-hoc 包每换一版，访问文稿等文件夹的授权会不会也再问（P7 顺带记）；界面文件缺失、显示的是错误页时，`window.shown` 还会不会照发。增量复审时定排探针还是写进已知限制。
7. 已排除（P8 第二轮，2026-12-01）：沙箱外带 `--remote-debugging-port` 端口开得了（三个 fuse 不管这个开关；那是本机用户自己，归不防（二），写进已知限制）；经沙箱里的 `sh -c` 起，两个平台上应用都起不来、9222 没有监听。原问题：沙箱里的命令能不能借 Chromium 的远程调试端口在 Tenon 里执行代码。

## 修订记录

从 ready 起每次改动记一行：日期 · 哪一节 · 为什么 · 相关的提交号或 PR 号。

- 2026-12-01 · §安装包怎么打「冒烟（组织）」 · Vitest 5 没有 `describe.sequential`，改成写明顺序执行（澄清） · 段一 PR
- 2026-12-01 · §安装包怎么打 新增「写明的字面量」一条 · 测试作者写断言时规格没给出具体字面量（比对步骤、建草稿命令、文件名、OFL 取哪一份、第九个 fuse、握手版本怎么注入），照原意写具体（澄清与收紧，不放宽） · 段一 PR
- 2026-12-02 · §接口、§对 03 的增补 · 写明 kernel 的 `McpStdioServerSpec`、`McpHttpServerSpec` 各增一个可选成员 `clientVersion`（改已合入的对外类型，owner 2026-12-02 点名同意，D36）；「由谁传 `app.getVersion()`」两处说法对齐 · 段一 PR
- 2026-12-02 · §接口 `sandboxPathsFor` · 资源路径不是绝对路径或形状不对时抛错、不往上推（收紧，评审 S4） · 段一 PR
- 2026-12-02 · §安装包怎么打「工作流（比对与构建）」 · 推 tag 时上传的安装包产物保留期由 7 天改 1 天，缩短草稿公开之前能从 Actions 页下到安装包的时间（收紧，评审 S1；只是缩短，彻底的做法见下一行） · 段一 PR
- 2026-12-02 · §安装包怎么打「Linux」 · 版权行写在哪说具体（澄清；实现漏写，评审 major） · 段一 PR
- 2026-12-02 · §一直要成立的规矩、§安装包怎么打「工作流（建草稿）」、§已知限制与代价 · `release` job 加 `actions: write` 与「建完草稿删安装包产物」一步（新增权限与机制，owner 2026-12-02 点名定，D37） · 段一 PR
