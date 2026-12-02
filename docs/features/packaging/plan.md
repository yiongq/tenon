# packaging · plan

## 当前 / 需要你

当前：段一的代码、测试、文档同步都做完了，在分支 `feat/packaging-seg1`（本地，没推）；独立评审两轮加两次单点核对，结论通过，记录在 log.md。冒烟与 e2e 还没在 CI 上跑过。20 张卡都已定（ready 之后加了 D36、D37）。
需要你：一、推分支（含 `.github/workflows/release.yml`，要你来推）：`git push origin feat/packaging-seg1`；PR 由 lead 开。二、PR 上 release 工作流的冒烟跑绿之后，请点名合并（改了门禁文件，不开自动合并）。三、合并后推 `v0.1.0`。四、仓库设置里把 fork 来的 PR 的工作流批准范围设成「所有外部贡献者」（D33）。五、log.md 里那份「不用问就能定」清单你还没表态，没认之前不生效。

## 分段

| 段 | 状态 | 这一段做完你能看到什么 | 守哪些验收 | 等 owner 做什么 |
|---|---|---|---|---|
| 一 · 安装包与草稿发布 | 未开工，已批 ready | 推 tag 后发布页面有一个草稿，附 Mac、Linux 两个包；装上能开，沙箱生效，数据和开发版分开，沙箱里的命令改不了应用 | 1–13 | 推 P8 的 workflow；P7；批 ready；点名合并改 workflow 的 PR；推 `v0.1.0`；走查 |

## 步骤

- [x] 1. 改 ready 之前（2026-12-01 owner 批 ready）
  - [x] 1.1 lead 把四个文件放进仓库的那个 PR 里：总参考阶段表加一行（目录 `docs/features/packaging`，一句话「安装包与草稿发布，从阶段 7 提前的部分」，状态 draft，关键决策「草稿 Release、ad-hoc 签名、只发 zip 与 deb（D2、D6）」）；跑 `python3 .sdd/spec-check.py` 与 `python3 .sdd/spec-check.py --index`。总参考有行数上限 1200，加完这一行是 1168 行。
  - [x] 1.2 挑刺评审（heavy）：第一轮已做（2026-11-29，审过 09a7c97：「规则与证据」「机制与安全」「测试」三个视角，加两路可测性试译；处置见 log.md）。待增量复审：新上下文，只给这次修订的差异、log.md 的处置清单与四个文件，不给起草者的结论；核对每条「已改进」是否属实、新加的 D30–D33 与 P8 有没有带出新问题。同一份 spec 的挑刺评审超过三轮就停，交 owner。（2026-11-29 增量复审与单点核对都过了，三位评审结论都是通过；记录在 log.md）
  - [x] 1.3 探针 P1–P6（四轮 CI 跑完，2026-11-28；结论在 evidence.md）：在 CI 草稿 PR 里跑（owner 已同意，D14；草稿 PR 只放探针用的 workflow 与脚本，不合并、不开自动合并；不在 owner 的 Mac 上起 Electron）。原始输出进私有笔记。
  - [x] 1.4（2026-12-01 做完，结果在 evidence P7）P7（人工，等 1.7 的产物）：owner 在自己的 Mac 上用 P8 的两个 zip 做（做法见 evidence P7），批 ready 之前做完，结果写进 evidence.md、发布说明与已知限制。
  - [x] 1.5（2026-11-29 核完：五种事件与运行标记都在、名字没变；「上次没正常退出」那一行叫 `app.unclean-exit`；登记信号排在写沙箱状态之前，等那一行再发 SIGTERM 是对的；helper 路径在日志里写成 `<app>/…`）对照 error-logs 最后的 §接口「日志行」与验收 17，核一遍冒烟要读的事件与 SIGTERM 的时机。
  - [x] 1.6 再跑 spec-check；请 owner 批 ready。
  - [x] 1.7（2026-12-01 两轮跑完，全部通过，结果在 evidence P8）P8（CI，等 owner 推临时工作流）：lead 在探针分支上照 evidence P8 的「做什么」备好 workflow 与脚本（照 §安装包怎么打 改好的打包配置，含挪好的依赖分类）；草稿 PR 不合并、不开自动合并。跑完按「结果是 X 就改什么」改 spec，结论写进 evidence，原始输出进私有笔记；见到的 warn 行逐条定去向。
- [ ] 2. 段一 · 安装包与草稿发布（守验收 1–13）
  - [x] 2.10（2026-12-01 测试作者提交 12630fa；冒烟的手跑挪到 2.3 填完支撑代码之后）（段一最先做）测试作者先提交：新上下文的测试作者，只读 spec 与本 plan 的验收矩阵，按矩阵写用例并提交：版本比对的逐例用例（字面量见验收 1）、读工作流与打包配置的用例（用 `yaml` 解析）、`sandboxPathsFor` 与 denyWrite 的用例、两种连接的 `clientVersion` 用例、desktop 接线的 e2e、冒烟文件的全部断言（fuse 的期望字节、OFL 的 sha256 与三行版权都写成字面量，sha256 的推导脚本一起提交）。单元与 e2e 用例在现有代码上要红；冒烟用 P8 的包在草稿 PR 上手跑一次，红在版本号与许可证文件的断言上，运行号记进 log.md。log.md 记一行 `测试作者提交：<提交号>`。
  - [x] 2.1 打包配置（实现者，不改测试作者的断言）：electron-builder 26.18.0 与 `yaml` 2.9.1 精确钉版；`apps/desktop/electron-builder.yml`（含 `electronFuses`、写全十二项的 `deb.depends`、两个 `artifactName`）；依赖分类调整；`apps/desktop/package.json` 改 0.1.0，加 `repository`（deb 的维护者写在打包配置里，D12）；`licenses/OFL-1.1.txt`。`pnpm-workspace.yaml` 只在需要时往 `ignoredBuiltDependencies` 追加（它在 architecture_paths 里，按架构改动评审）。
  - [x] 2.2 §对 04 的增补：`helperPaths` 加 `resourcesPath` 参数，新增 `sandboxPathsFor`，`createDesktopSandboxRuntime` 改由它取 helper 与 `srtPackageDir`。§对 03 的增补：`McpPoolOptions.clientVersion` 接进 stdio 与 HTTP 两种连接，`createDesktopMcp` 传 `app.getVersion()`。
  - [x] 2.3 `apps/desktop/packaging/check-tag.mjs`；冒烟文件里测试作者留给实现者的支撑代码（解包、安装、启动、找 pid、按偏移读日志、收尾与诊断），断言不动。要改 vitest 配置的话，那也是门禁文件，同 2.4。
  - [x] 2.4 `.github/workflows/release.yml` 与发布说明模板 `apps/desktop/packaging/release-notes.md`。这一步的 PR 改门禁文件：评审通过也不开自动合并，等 owner 点名合并；推送成批，免得互相取消 e2e。
  - [x] 2.5 文档同步：照 spec §文档同步 各条（overview 技术栈表加 electron-builder 与 `yaml` 两行；`SECURITY.md`；总参考 §13「签名与分发」与「阶段 0 之前」的「CI」两格）。
  - [x] 2.6 「以后再说」登记下面这些，每条一行：
    - macOS 签名与公证（要 Apple 开发者账号；01 §SQLite 实现约束 的「公证」随这一条） · owner · 决定给别人用时，阶段 7 · packaging §给你看的一页「不做」
    - 自动更新 · lead · 签名之后（macOS 上依赖签名） · packaging §给你看的一页「不做」
    - Windows 安装包 · lead · 上游沙箱在 Windows 上稳定之后，与阶段 7 的 Windows 签名一起 · packaging D3
    - AppImage 等其他 Linux 格式、macOS Intel 包 · lead · 有人要时；AppImage 先解决桌面入口带 `--no-sandbox` · packaging D3、D6
    - 升级 sandbox-runtime 0.0.79 到 0.0.83（0.0.80 起 Linux 沙箱里不能再建命名空间，随包的 helper 每版都变） · lead · 另走依赖升级，照 04 重跑验收 10–16 · packaging §给你看的一页「不做」
    - 包里补第三方依赖的许可证汇总 · lead · 挡上线：草稿发给别人之前 · packaging §已知限制与代价
    - Linux 没有 Secret Service 时 key 存进内核钥匙环、重启即失、不提示 · lead · 给别人发 Linux 包之前 · packaging E4
    - CHANGELOG 由提交生成（总参考「版本」那一格的 release-please 或 changesets） · lead · 有外部用户之后 · packaging 决策卡「agent 自定」
    - 再开两项 asar 相关的 fuse（完整性校验、只从 asar 加载）；三项入口 fuse 已在本 spec 关掉 · lead · 和签名公证一起，先看 P8 的 (j) · packaging E19
    - 应用里检测「从下载里就地打开」并在沙箱状态里提示（现在只靠发布说明） · lead · 给别人发包之前 · packaging E22
    - 安装版配 Tenon 自己的图标（现在是 Electron 默认图标） · owner · 把包发给别人之前 · packaging P7
    - 保存默认模型后输入框仍停在原来的模型，要再点一次切换 · lead · 下一次动模型选择时 · packaging P7
    - 去掉包里别的平台的原生模块预编译件（macOS 包约 15 MB、Linux 包约 20 MB 用不上） · lead · 下一次动打包配置时 · packaging P8 (f)
    - asar 完整性校验与只从 asar 加载两项 fuse（P8 (j) 实测开着也能起、签名校验通过） · lead · 和签名公证一起，或更早 · packaging P8 (j)
    - Ubuntu 26.04 上 04 的「写一份 bwrap 的 AppArmor 配置」在 GitHub 镜像上不够，要先卸掉系统自带的 `bwrap-userns-restrict`（这一步削弱系统自带的防护，另写 spec 前先查清和 04 在 Lima 上相反的结果） · lead · 有人在 26.04 上用 Tenon 之前 · packaging E17
  - [ ] 2.7 段一收尾：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`。多视角评审：「对照 spec」「安全」「突变」三个视角各派一个新上下文子 agent，只返回发现；只有复现步骤的发现另派反驳者；汇总评审写 log.md 的评审记录并决定开不开自动合并。StrykerJS 只对改动过的文件跑、只出报告（本项目补充第 5 条）。冒烟层的突变由评审手跑：把突变推到改了打包路径的草稿 PR 上，看 release 工作流的冒烟变红，运行号与个数记在评审记录的「突变：」一行，不登记给机器重跑。
  - [ ] 2.8 owner 推 `v0.1.0` tag；CI 出草稿 Release，冒烟在两个平台上都过。
  - [ ] 2.9 把 2.8 那次运行的运行号、两个构建 job 的冒烟报告（通过的用例名）记进 log.md：冒烟用例在平时的 CI 里只被跳过，改 implemented 时 trace 以这一条为准。
- [ ] 3. 对照验收逐条核对；spec 的开放问题与本 plan 的 Open 要么写明已定，要么挪进「以后再说」；数验收条数与改动行数（本项目补充第 6 条「预算检查点」）。
- [ ] 4. 清理：探针用的草稿 PR 关掉，探针 workflow 不留在仓库里。
- [ ] 6. 准备走查：照 `docs/spec-driven-dev.md` 核心细则第 2 条与 skill 的 `references/walkthrough.md`，lead 操作真的产物，owner 看着，全程录制（录制放 `.sdd/local/walkthrough/packaging/`，不进仓库）。先列场景并标验收号（草稿 Release 页面、在 owner 的 Mac 上下载、拖进「应用程序」、放行与打开、关于窗口与日志文件夹、安装版与开发版的数据和钥匙串，即「怎么算做完」与验收 8–10）；lead 先自己完整走一遍；在 owner 的 Mac 上起应用要 owner 当次同意。每个场景 owner 明确说对或不对，记进 log.md 的 `## 验收 · 日期`。
- [ ] 5. owner 验收 → 改 Status

## 交接

2026-12-02：段一实现完，在本地分支 `feat/packaging-seg1`（HEAD 见 `git log`），评审通过（log.md「评审 · 2026-12-02」）。顺序是：测试作者先提交（12630fa）、实现四个提交、文档同步、三视角评审、先测试后修复（37a209d、c325ae4）、owner 定 D36 与 D37、D37 的实现（1e7c3c7、d3d7091）。下一步：owner 推分支，lead 开 PR；看 PR 上 release 工作流的冒烟（Linux 那几步没在本机试过，可能要修一两轮，修完只请评审核改动）；冒烟绿了做冒烟层的突变（plan 2.7），再请 owner 点名合并；之后 2.8 推 tag、2.9 记运行号。

## Open

- 评审留下、没修的（都不影响行为或只会多拦）：第三方 action 没钉到提交（和 `ci.yml` 一起改）；发布说明只有英文；`java-proxy-agent/build.ts` 进了包；Linux 上个别形状的资源路径会多拦一层；`Tenon.App` 这种扩展名大小写会被拒；产物删掉后要重建草稿得整轮重跑。实现完成时要么改掉，要么挪进「以后再说」（总参考只剩 4 行余量，先清理再登记）。
- 冒烟层的突变（plan 2.7）与 Linux 上 deb 自带的 AppArmor 配置会不会让沙箱里的命令也能建 user namespace（spec 开放问题 6，安全评审给了验证办法）：等 PR 上有 release 工作流的运行后做。
- P8 待 owner 推临时工作流；P7 待 P8 的产物（spec 开放问题 1）。
- 冒烟进不进 `ci-ok`（spec 开放问题 2）：owner 定，合并后至少跑过两次 tag 再定。
- 第 6 步「准备走查」排在倒数第二，是 2026-11-29 交代的做法；本项目补充第 8 条写的尾部是「对照验收核对、清理、owner 验收」三项，两者不一致，批 ready 时请 owner 定按哪个。
- 开发版的 Electron 同样认 `ELECTRON_RUN_AS_NODE`，沙箱里的命令可能借它读开发版存的 key：评审列为未证实、属既有问题，没复现，碰安全，请 owner 看要不要另起一份（关 fuse 只管安装版）。
- 总参考行数余量：上限 1200，现在 1196，只剩 4 行（1.1 的一行已加）；2.6 要加约 11 行，够用，之后的 spec 余量更小。

## 验收矩阵

每行一条验收，写它最低在哪一层测（一格里有几条用例时，门禁与平台按用例的顺序用「；」隔开）、由哪个门禁拦、被哪个突变盯着。门禁用 `.sdd/config.json` 的通用名写（test、test:e2e）；突变写 log.md 里评审登记的编号，评审还没出时写 `—`。「平台」一列照本项目补充第 4 条。

冒烟用例（2–7、11、12 里写「冒烟」的那几条）不在 `test` 门禁里跑：平时的 CI 没有包，整组跳过；它们在 release 工作流的 build-mac、build-linux 里带包跑。这个工作流不在 `ci-ok` 里，所以这些行的门禁写「—（release 工作流）」。谁在什么时候拦：改了打包路径的 PR 上，release 工作流跑一遍，红了不挡合并，评审开自动合并之前看它，红的不开；推 tag 时它红了就不建草稿。spec-check 的 trace：这些验收标了（平台），平时 CI 报告里点名的用例都被跳过，只警不拦；改 implemented 时以 2.9 记下的那次运行为准。冒烟层的突变照 2.7 手跑，不登记。

| 验收号 | 层 | 测试用例名 | 门禁命令 | 突变 | 平台 |
|---|---|---|---|---|---|
| 1 | 单元 | packaging 验收 1: only a tag equal to v plus a three-part version passes, and every other literal fails<br>packaging 验收 1: the version job always runs, both builds need it and the release job needs all three<br>packaging 验收 1: the tag check exits non-zero on a mismatch and nothing in the workflow swallows it | test | — | 任意 |
| 2 | e2e | packaging 验收 2: the unzipped app opened with open -n -a logs start, window, active sandbox and helpers, then quits cleanly with no warn or error（冒烟） | —（release 工作流） | — | macOS |
| 3 | e2e | packaging 验收 3: helpers are plain files outside the asar, native modules sit in app.asar.unpacked and the logged helper paths are under <app>（冒烟） | —（release 工作流） | — | macOS、Linux |
| 4 | e2e | packaging 验收 4: the deb depends on bubblewrap, socat and ripgrep, installs in one go on a clean runner and runs with the Chromium sandbox on（冒烟） | —（release 工作流） | — | Linux |
| 5 | 单元 | packaging 验收 5: the desktop package.json keeps its name without productName<br>packaging 验收 5: the packaged userData is Tenon and the development data folder is unchanged（冒烟） | test；—（release 工作流） | — | 任意；macOS、Linux |
| 6 | 单元 | packaging 验收 6: the repository OFL file starts with the three font copyrights and its body matches the SIL text<br>packaging 验收 6: both packages carry LICENSE, NOTICE and licenses/OFL-1.1.txt identical to the repository（冒烟） | test；—（release 工作流） | — | 任意；macOS、Linux |
| 7 | 单元 | packaging 验收 7: stdio and HTTP handshakes report clientVersion and fall back to 0.0.0<br>packaging 验收 7: the app started from package.json reports its version to a stub stdio MCP server<br>packaging 验收 7: every packaged log line carries the package version（冒烟） | test；test:e2e；—（release 工作流） | — | 任意；Linux；macOS、Linux |
| 8 | 单元 | packaging 验收 8: the release job creates a draft with --draft and --verify-tag and two files, then checks it with gh release view；说明读起来对不对（人工） | test | — | 任意 |
| 9 | 你用 | （人工） | — | — | macOS |
| 10 | 你用 | （人工） | — | — | macOS |
| 11 | e2e | packaging 验收 11: the packaged log has no raw home or resources path and does show ~ and <app>（冒烟） | —（release 工作流） | — | macOS、Linux |
| 12 | e2e | packaging 验收 12: the packaged Electron binary has the runAsNode, NODE_OPTIONS and inspect fuses off and the rest at their defaults（冒烟） | —（release 工作流） | — | macOS、Linux |
| 13 | 集成 | packaging 验收 13: packaged builds deny writes to the whole app folder and development builds ignore resourcesPath<br>packaging 验收 13: the packaged runtime hands srt a denyWrite that holds the app root | test | — | 任意 |
