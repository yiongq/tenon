# 安装包 · 决策卡

每张卡写明：编号、问题、每个选项的代价、★ 推荐、选错了难不难退。agent 自定的选择列在「agent 自定」一节，owner 批 ready 时一并看，可以推翻。

这一份原先和错误日志写在同一份 spec 里，2026-11-28 owner 定了拆开（D13）。卡号沿用拆开之前的编号，所以不连续；错误日志那份 spec（`docs/features/error-logs/`）用 D5、D8、D15–D29。D1、D4、D13、D14 两份都用到，两边各记一次，文字相同。2026-11-29 新加的四张从 D30 起编，避开错误日志那份已用到的 D29。共 16 张，都已定；D11 被 D31 取代，原文留着。原先记成自定的「Release 谁建」「release 工作流什么时候跑」碰权限，改记成 D32、D33。

## 2026-11-28 · owner 定的

### D1 · 这份 spec 按哪一档写
- A ★ heavy：先实测再写。四路调研、每路一份对抗核实，探针在批 ready 前跑。代价：起草更慢，探针要占 CI 时间。
- B standard：直接按调研写。代价：Electron 与打包后的行为（转储、主进程异常、helper 路径、钥匙串、签名）没实测，写错了要到实现或出包时才发现。

选错难退吗：不难。只影响把关多严。
结果：A · 2026-11-28（问卷）。

### D2 · 打出的包放哪
- A ★ 草稿 Release：CI 建草稿、附上包，owner 看过再手动发布。代价：每次发版要手动点一次发布。
- B 公开预发布：打 tag 就直接公开。代价：没签名的包和写错的说明一打 tag 就发出去了，撤不回别人已下载的。
- C 只留 CI 产物：不建 Release。代价：要去 Actions 页面找，有保留期，不方便给别人。

选错难退吗：中等。公开过的撤不回下载；A、C 之间换只改 workflow。
结果：A · 2026-11-28（问卷）。

### D3 · 打哪几个平台
- A ★ macOS arm64 + Linux x64。代价：Intel Mac 与 Windows 没有包。
- B 再加 macOS Intel。代价：CI 上没有能实际运行它的机器，包打得出来却没法冒烟（E6）。
- C 再加 Windows。代价：上游沙箱在 Windows 上还是 Alpha；Tenon 在 Windows 上没有 OS 级沙箱，也没测过。

选错难退吗：不难。以后加平台只加 job。
结果：A · 2026-11-28（问卷）。

### D4 · 「给你看的一页」用不用新格式
- A ★ 当试点：只在这份 spec 里手工用新格式（一张图、一个带数的例子、「你做 X → 你看到 Y」的场景、你定过的事逐条写），sdd 模板和 spec-check 不改。代价：这一页和别的 spec 长得不一样，仍要过现有检查。
- B 照旧格式。代价：新格式好不好用没有实例可看。

选错难退吗：不难。只是一页的写法。
结果：A · 2026-11-28（问卷）。

### D6 · Linux 发什么格式
- A ★ 只发 deb。代价：Debian / Ubuntu 系以外的发行版没有包。
- B deb + AppImage。代价：electron-builder 26 的 AppImage（legacy 运行时）生成的桌面入口无条件带 `--no-sandbox`，与硬规矩「每个窗口 `sandbox: true`」冲突；还要 FUSE（E8）。

选错难退吗：不难。以后加格式只加 target。
结果：A · 2026-11-28（问卷）。

### D7 · 安装版叫什么、数据放哪
- A ★ 叫 Tenon，和开发数据分开：productName 为 Tenon，appId 沿用钥匙串服务名 `com.yiongspace.tenon`；安装版数据在新的「Tenon」目录，开发模式继续用原来的「@tenon-app/desktop」目录。代价：安装版首次打开是空的。
- B 共用并迁移。代价：要写迁移；开发版和安装版抢同一个单实例锁，不能同时开。

选错难退吗：中等。A 改 B 要写迁移，B 改 A 要拆数据。
结果：A · 2026-11-28（问卷）。起草时补一句：会话和设置在数据目录里，是空的；key 不在数据目录里，在系统钥匙串里按服务名和账户名存，两边服务名相同，所以安装版读得到开发版存过的 key（macOS 上先弹框问一次）。要不要分开见 D9。

### D9 · 安装版和开发版共不共用钥匙串里的 key
背景：key 按服务名 `com.yiongspace.tenon`（00 §本地持久化布局）和账户名 `<tenantId>:<key>` 存在系统钥匙串里，两边服务名相同（E4、E5）。
- A ★ 共用，服务名不变。代价：macOS 上安装版第一次读每把 key 会弹一次钥匙串授权框，点「始终允许」之后不再弹，直到下一次重新打包（会不会再弹由 P4、P7 定）；两边改 key 会互相覆盖；Linux 没有按应用的授权，直接共用。
- B 安装版换一个服务名，从空的钥匙串开始。代价：要改 00 已 implemented 的服务名那一句（写增补并点名）；你要在安装版里把 key 重新填一遍。

选错难退吗：中等。换方向时，已经存在另一边的 key 要搬或重填。
结果：A · 2026-11-28（问卷）。P4 实测：同一份源码重打 CDHash 不变，改版本号、productName、内容或开 hardened runtime 都变；按 E5 的规则推出每装一个新版本，钥匙串都会对每把 key 再问一次（推断，P7 在真机上确认）；上面「直到下一次重新打包」那句照此读。2026-11-29 评审另发现共用的范围比这里写的大（同名连接器共用凭据、一边删掉会删另一边还在用的、`~/Tenon/workspaces/` 两边共用），改不改这张卡待 owner（spec 开放问题 3）。

### D10 · MCP 连接器看到的 Tenon 版本号跟不跟着变
背景：kernel 握手时报给 MCP server 的版本写死成 0.0.0；kernel 不能读进程信息，要由 desktop 传进去（E13）。
- A 不变，仍报 0.0.0。代价：连接器那边的日志永远是 0.0.0，和包的版本对不上。
- B ★ 连接池选项只增一个可选成员，desktop 传应用的版本。代价：给 03 §接口 写一条只增可选成员的增补，03 页头加一行回链。

最小方案为什么不行：这份 spec 要做到版本号不再是 0.0.0，Tenon 对外报版本的地方里只剩这一处写死。
选错难退吗：不难。可选成员，缺省仍是 0.0.0。
结果：B · 2026-11-28（问卷）。这一条也是 owner 对「给 03 §接口 增补一个可选成员」的点名同意。

### D11 · 安装版里，沙箱禁止写的「沙箱组件目录」取哪里
背景：04 把 sandbox-runtime 的包目录写进禁止写的名单，免得沙箱里的命令改掉沙箱自己。开发构建里它是 node_modules 下的真实目录；打包后它在 app.asar 里面，不是真实目录，交给 bwrap 可能让沙箱整体起不来（E1、E2）。
- A ★ 取应用的资源目录（里面有 app.asar 和随包的两个 helper）。代价：沙箱里的命令连 Tenon 自己的程序文件也写不了，比开发构建管得宽一点；正常命令本来也不写它。
- B 只取随包 helper 所在的子目录。代价：工作区包含应用目录时，app.asar（里面有沙箱组件的代码）可被沙箱里的命令改写，下次启动生效。
- C 把整个沙箱组件解出 asar，用解出后的目录。代价：包里多一份代码；路径要从 app.asar 手工换成 app.asar.unpacked，正是 E1 说的易错处。

选错难退吗：不难。只改打包版取路径的一处。
结果：A · 2026-11-28（问卷）。2026-11-29 被 D31 取代：评审发现 macOS 上资源目录只是 `Tenon.app/Contents/Resources`，主程序与 Electron 框架在它外面，A 的代价里「连 Tenon 自己的程序文件也写不了」在 macOS 上不成立。

### D12 · Linux 包上写谁的名字和邮箱
背景：deb 必须写维护者的名字和邮箱，没有就打不出来，它随包公开（E8）。这要 owner 才知道。
- A ★ 用 GitHub 给你的 noreply 地址。代价：别人按这个地址联系不到你。
- B 你自己的邮箱。代价：邮箱随每个包公开。
- C 一个项目用的地址。代价：现在还没有，要先建。

选错难退吗：中等。发出去的包改不回来，之后的包可以换。
结果：A · 2026-11-28（问卷）。维护者写 `yiongq <11135932+yiongq@users.noreply.github.com>`（地址由 lead 同日转达）。

### D13 · 日志和安装包拆不拆成两份 spec
- A ★ 拆成两份：错误日志先做；安装包等日志做完、探针跑完再批。代价：两份各自维护；安装包的冒烟要读日志，依赖错误日志那份先做完。
- B 一份做到底。代价：安装包的细节大多要等探针，整份都批不了 ready，日志这一半本来可以先动手。

选错难退吗：不难。还没开工，合回去只是搬文字。
结果：A · 2026-11-28（问卷）。

### D14 · 探针能不能开 CI 草稿 PR 去跑
- A ★ 可以开：探针只在草稿 PR 里跑，不合并、不开自动合并，不在你的 Mac 上起 Electron。代价：占 CI 时间，macOS 机器的分钟数贵。
- B 先不跑，照调研写。代价：Electron 与打包后的行为写错了，要到实现或出包时才发现。

最小方案为什么不行：heavy 档要求探针在批 ready 之前跑完（D1）。
选错难退吗：不难。
结果：A · 2026-11-28（问卷）。

## 2026-11-29 · owner 定的

### D30 · 这一版要不要关掉 Electron 的 runAsNode 等入口
背景：Electron 默认认 `ELECTRON_RUN_AS_NODE`、`NODE_OPTIONS` 与 `--inspect`，同一个主程序能被当成 Node 跑任意代码（E19）。评审发现：沙箱里的命令可以借安装版自己的主程序这样跑，跑起来的进程签名身份就是 Tenon，钥匙串按身份放行（E5），你点过「始终允许」之后可能不弹框就读到 key。这一条只有推理和源码依据，没实跑。原先登记在「以后再说」，和签名公证一起做。
- A ★ 这一版就关：打包配置写 `electronFuses`，至少关 runAsNode、NODE_OPTIONS、命令行 inspect 三项，其余逐项按官方文档判断；新加探针 P8 确认关掉后包还能用。代价：安装版不能用 `--inspect` 调试；安装版里 `NODE_OPTIONS`、`NODE_EXTRA_CA_CERTS` 不再生效（靠后者加公司根证书的用户受影响）；多跑一次探针。
- B 和签名公证一起再关。代价：在那之前，沙箱里的命令可能借 Tenon 的身份读到钥匙串里的 key。

选错难退吗：不难。只改打包配置。
结果：A · 2026-11-29（问卷）。其余几个 fuse 怎么设见「agent 自定」与 E19。

### D31 · 沙箱禁止写的范围要不要扩大到整个应用（取代 D11）
背景：D11 选了资源目录。评审发现 macOS 上资源目录只是 `Tenon.app/Contents/Resources`，主程序（`Contents/MacOS`）、Electron 框架和它的 V8 启动快照（`Contents/Frameworks`）都在外面；工作区包含应用所在的位置时（比如选了主目录，应用在「下载」里），沙箱里的命令能改它们，下次启动在沙箱外执行。另外从「下载」里就地打开时，系统在随机的只读镜像路径运行，原件不在保护里（E22）。
- A ★ 扩大到整个应用：macOS 取 `.app` 包的根目录，Linux 取安装目录 `/opt/Tenon`，从资源目录按固定规则推出；发布说明加一句「先拖进『应用程序』再打开」。代价：就地从「下载」打开时原件仍保护不到，只靠发布说明那一句；Linux 上 `/opt/Tenon` 本来归 root，这一条在那里多余但无害。
- B 照 D11 只取资源目录。代价：macOS 上主程序与框架可被沙箱里的命令改写，下次启动在沙箱外执行。

选错难退吗：不难。只改打包版取路径的一处。
结果：A · 2026-11-29（问卷）。取代 D11。

### D32 · 发布工作流里，谁能拿到能写发布页的权限
背景：建草稿要 `contents: write`。fork 来的 PR 只拿到只读 token（E18），但同仓库的推送、tag 与手动触发拿到什么，由工作流自己写；没写的 job 拿仓库的默认权限。原先记成自定「Release 谁建」。
- A ★ 只有最后建草稿的那一步，且只在推 tag 时：工作流顶层只读，每个 job 显式写权限，只有 `release` 有 `contents: write`、`if` 钉在推 tag 上；版本号对不上时后面全部不跑。代价：手动触发与 PR 上永远不建草稿；草稿建坏了要删掉再重跑那个 job。
- B 两个构建 job 各自用 electron-builder 自带的发布。代价：两个构建 job 都拿写权限；两个 job 竞态会建出两个草稿（E10）。
- C 手动触发时也建草稿。代价：多一条能写发布页的入口；手动触发能选任意分支，草稿可能来自没打 tag 的提交。

选错难退吗：不难。只改工作流。
结果：A · 2026-11-29（问卷）。

### D33 · 改了打包相关文件的 PR，要不要也自动打包、装上、冒烟
背景：冒烟只能在打出的包上跑。原先记成自定「release 工作流什么时候跑」，里面含「改了打包相关文件的 PR」，但没写用哪种事件、留不留安装包。
- A ★ 跑，但 PR 上不留安装包：用 `pull_request` 事件（明确不用 `pull_request_target`），只打包、装上、冒烟，不上传安装包，失败时可以传诊断日志；触发的路径列在 spec 里。代价：碰到这些路径的 PR 每次多跑一台 macOS 机器（分钟数贵）；冒烟红了不挡合并（不进 `ci-ok`），靠评审看。
- B 跑，并把安装包留作产物。代价：外人 PR 打出的包挂在官方仓库名下，能拿去冒充正式包。
- C 不在 PR 上跑，只在 tag 与手动时跑。代价：打包改坏了，合进 dev 之后到推 tag 才第一次变红。

最小方案为什么不行：C 让打包相关的改动先合进 dev、到发版时才验，红了要回头查是哪个提交改坏的。
选错难退吗：不难。只改工作流的触发。
结果：A · 2026-11-29（问卷）。路径集合由 lead 列，见「agent 自定」。

## agent 自定

起草者（lead）事先定的六项：
- 自定：放哪 · `docs/features/packaging/`，不占 architecture 编号；总参考阶段表加一行，写明是从阶段 7 提前的部分 · 07 已留给扩展层
- 自定：打包工具 · electron-builder，精确钉 26.18.0 · 总参考「阶段 0 之前」的发布规范表本来就写它；26.18.0 才修了 pnpm 下漏包，不能更低；27 还是 alpha（E7、E9）
- 自定：macOS 签名 · ad-hoc 签名，不公证；hardened runtime 照 P5 的结果开 · 完全不签在 Apple 芯片上的表现证据不一致（E7）；P5 实测 ad-hoc 加 hardened runtime 能加载两个原生模块、沙箱姿态生效
- 自定：原生模块 · better-sqlite3 与 @napi-rs/keyring 用自带的预编译件，`npmRebuild` 关掉 · 两个都是 Node-API 预编译，开着只是白跑一遍 node-gyp（E9）
- 自定：版本号 · 首个版本 0.1.0，手工改版本号再打 tag，不引入 release-please / changesets · 单人项目，一次改一个数字最简单；总参考「版本」那一格的 CHANGELOG 生成登记进「以后再说」
- 自定：macOS 包里的 helper · 带上启动检查要求的两个 helper，不改 04 的启动检查 · 改它属于改 implemented 的机制，读完 04 没有非改不可的理由（E3）

起草中定的：
- 自定：macOS 发什么文件 · 只发 zip，不发 dmg · 冒烟只要解压，少一个产物；探针里 dmg 也打得出、挂得上、能启动（P1 附加），以后要发随时加
- 自定：冒烟怎么起应用 · 照用户的方式（macOS `open -n -a`，Linux 用应用菜单里的那条启动命令），读日志判断，不用 Playwright · Playwright 在 Linux 默认加 `--no-sandbox`，会盖住 Chromium 沙箱这一项；打包版也不认测试接缝（E11、E12）
- 自定：冒烟测试放哪 · vitest 用例，没给出包的路径就跳过，在打包 job 里带路径跑 · 用例名能被 spec-check 点名，平时的 CI 里按（平台）跳过
- 自定：版本号对不上 · 只有版本号是三段数字、tag 逐字等于 `v` 加它才算一致，预发布后缀、多一段、少一段都算不一致；不一致就在打包前失败 · 版本只在一处改（E10）；规则越宽，越容易让草稿标题和包里的版本对不上，单人项目用不到预发布号
- 自定：哪些包改版本号 · 只改 `apps/desktop`；根目录、kernel、contracts 仍 0.0.0 · 后三个是私有包，不单独发布
- 自定：deb 的依赖 · `deb.depends` 写全：electron-builder 的默认九项加 bubblewrap、socat、ripgrep · 沙箱要用这三样，装包时一并装上（E2）；写了 depends 就整表替换默认，只写三项会丢掉默认的九项（E20）
- 自定：依赖分类 · kernel、contracts 与只进打包产物的依赖挪到 devDependencies · 它们已打进 bundle；electron-builder 对 `workspace:`、`catalog:` 的收集没核实过，挪走就不经过它（E9）
- 自定：productName 写在哪 · 不写进 `apps/desktop/package.json`，只写在打包配置里，经 `extraMetadata` 注入包内的 package.json · Electron 优先取 productName，写进源码的 package.json 会让开发模式的应用名和数据目录跟着变（E15；P6 实测）
- 自定：许可证文件 · LICENSE、NOTICE 和一份「三行字体版权 + OFL 1.1 全文」放进包的资源目录 · NOTICE 要求随包附 OFL 全文（E13）
- 自定：package.json 的 repository 与版权 · repository 写 GitHub 仓库地址；版权沿用 NOTICE 第二行 · deb 要 homepage 或 repository 之一；两样都已在仓库里公开（E8）
- 自定：发布说明 · 仓库里放一份模板：未签名、macOS 先拖进「应用程序」（D31）再「仍要打开」、Linux 怎么装、日志在哪、已知限制 · 总参考里「首次打开需右键」在 macOS 15 起已失效（E14）
- 自定：srt 的 vendor 目录 · 不进 app.asar，只在资源目录下留一份 · 免得包里两份、路径交错（E1）
- 自定：runner · 构建与冒烟钉 `macos-15`、`ubuntu-24.04`，`version` 与 `release` 也钉 `ubuntu-24.04` · `ubuntu-latest` 已是 26.04，04 实测那里沙箱自检失败（E6）；整份工作流都不用 `*-latest`，测试好查
- 自定：产物的文件名 · `linux.artifactName` 与 `mac.artifactName` 都写成 `tenon_${version}_${arch}.${ext}` · 默认文件名带包名里的斜杠，deb 打不出来（E16）；两边同一个式子，冒烟好断言；mac 那一份的实际名字由 P8 看

2026-11-29 评审后定的：
- 自定：其余 fuse 怎么设 · cookie 加密不开、`file://` 的额外权限留着、主进程专用快照不开，都是 Electron 的默认；asar 完整性校验与只从 asar 加载进「以后再说」 · 界面从 `file://` 加载，关掉额外权限很可能加载不了；Tenon 不在 cookie 里放凭据，开加密要多访问一次钥匙串；两项 asar 的防的是本机别的程序（不防），且文档没写它们管不管 asar 外的文件（E19）
- 自定：读工作流用什么解析 · `apps/desktop` 加 devDependency `yaml` 2.9.1，精确钉版 · desktop 没有 YAML 解析库，锁文件里的 js-yaml 是间接的、没有类型；按文字匹配查 job 依赖与权限会假绿（E23）
- 自定：重跑 release 时 · 先查同 tag 有没有发布（含草稿），有就失败、不自动删，由 owner 删掉旧的再重跑；建完自查一次 · `gh release create --draft` 不查重、上传失败也不清理（E10）；自动删可能删掉 owner 已经改过说明的草稿
- 自定：job 的时长上限 · 构建 job 45 分钟，`version` 与 `release` 各 10 分钟 · 不写就是 6 小时；冒烟卡住时早点失败，少烧 macOS 分钟数
- 自定：PR 上哪些路径触发打包 · `release.yml`、`electron-builder.yml`、`apps/desktop/package.json`、`electron.vite.config.ts`、`apps/desktop/packaging/**`、`apps/desktop/resources/**`、`apps/desktop/src/main/**`、冒烟目录、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`LICENSE`、`NOTICE` · 这些改了，打出的包就可能变；kernel 打进 bundle 但改它很少只坏打包版，不列，省 macOS 分钟数

## owner 原话

- 2026-11-28 · 「把打包和错误日志提前做，起草 spec」 · 对话
- 2026-11-28 · 问卷：档位选「heavy (Recommended)」；发布位置选「草稿 Release (Recommended)」；平台选「macOS arm64 + Linux x64 (Recommended)」；试点选「当试点 (Recommended)」 · 对话
- 2026-11-28 · 「开跑」（同意 heavy 调研的规模） · 对话
- 2026-11-28 · 问卷：崩溃转储选「不留转储 (Recommended)」；Linux 包格式选「只发 deb (Recommended)」；名字和数据选「Tenon，和开发数据分开 (Recommended)」 · 对话
- 2026-11-28 · 问卷：界面报错选「只记第一行 (Recommended)」；钥匙串选「共用 (Recommended)」；沙箱保护范围选「整个应用资源目录 (Recommended)」；维护者邮箱选「GitHub 的 noreply 地址 (Recommended)」 · 对话
- 2026-11-28 · 问卷：03 接口增补选「跟着变，03 加可选项 (Recommended)」；拆不拆选「拆成两份 (Recommended)」；探针 PR 选「可以开 (Recommended)」 · 对话
- 2026-11-28 · 问卷：03 再加一项选「加这个可选项 (Recommended)」；两道保护选「都认可 (Recommended)」 · 对话
- 2026-11-29 · 问卷：问「要不要在这一版就把这个开关关掉？」答「这一版就关（推荐）」；问「禁止写的范围要不要扩大到整个应用？」答「扩大到整个应用（推荐）」；问「发布工作流里，谁能拿到能写发布页的权限？」答「只有最后建草稿的那一步，且只在推 tag 时（推荐）」；问「改了打包相关文件的 PR，要不要也自动跑一遍打包＋装上＋冒烟？」答「跑，但 PR 上不留安装包（推荐）」 · 对话
