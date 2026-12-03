# third-party-licenses · 决策卡

每张卡写明：编号、问题、每个选项的代价、★ 推荐、选错了难不难退。agent 自定的选择列在「agent 自定」一节，owner 批 ready 时一并看，可以推翻。

D1–D4 是 2026-12-04 在对话里出的卡，这里按调研笔记（私有）重述选项，owner 选的都是推荐项，原话在末尾。D5、D6 是起草时新出的，D7、D8 是第 2 轮评审交给 owner 的，D9、D10 是动手前核实交给 owner 的，owner 都在同日的对话里定了。

### D1 · 这份 spec 按哪一档写
- A ★ standard：改的是包里装什么和怎么构建，跨 desktop 与发布，不碰权限与凭据。代价：不做先核实与挑刺评审，没核的几样（真包内容、Electron 许可文件路径、Rust crate）靠第一次 CI 打包与开放问题兜。
- B heavy：先打真包实测再写。代价：起草更慢，要多跑一轮 CI。

选错难退吗：不难，只影响把关多严。
结果：A「standard（推荐）」· 2026-12-04。D5 选了不动 Mac 包的 apply-seccomp，不碰沙箱，档位不变。

### D2 · 带汇总的第一个包用什么版本号
- A ★ 0.1.1：新 tag `v0.1.1`；没公开的 v0.1.0 草稿永不发布，由 owner 删掉；已推的 `v0.1.0` tag 不动。代价：v0.1.0 这个号码对外从没有过包。
- B 仍发 0.1.0：删掉草稿和已推的 tag，在新提交上重推。代价：要删一个推出去的 tag，别人手里已拉到的 tag 对不上。

选错难退吗：难退。tag 推出去就收不回。
结果：A「0.1.1（推荐）」· 2026-12-04。

### D3 · 汇总怎么生成
- A ★ 插件 + 小脚本 + 手写补充：rollup-plugin-license 挂在三个构建上（实测 155/155，要开 `multipleVersions`，自带 `allow` 与 `failOnViolation`）；一个不加依赖的小脚本收随包拷进 asar 的依赖；插件与脚本看不见的（MCP 客户端 dist 里内联的 ajv 等、只经 CSS 引入的、字体、SQLite、钥匙串模块里的 Rust 库、glibc、Electron 与 Chromium）写进手写补充。代价：多一个构建期依赖；补充要人维护，以后新内联的依赖可能漏掉。
- B 自己写一个约 40 行的 Rollup 插件代替 rollup-plugin-license。代价：覆盖面一样，要自己维护和测试。
- C 只用 `pnpm licenses list`。代价：打进 JS 的依赖大多是 devDependencies，它漏掉约九成。

选错难退吗：不难。生成方式换了，包里的文件格式可以不变。
结果：A「插件 + 小脚本 + 手写补充（推荐）」· 2026-12-04。

### D4 · apply-seccomp 里静态链接的 glibc 怎么办
背景：sandbox-runtime 带的 apply-seccomp 是静态链接 glibc 的 Linux 程序，glibc 是 LGPL；Mac 包里也夹带了 arm64 的那一份。出卡时 lead 还写了「Mac 用不到」，这句说错了，见结果。
- A ★ 写进汇总并附 LGPL 全文与上游源码位置，照常发；从 Mac 包里拿掉这个 Linux 程序。代价：够不够 LGPL 的要求没人核过，写进已知限制。
- B 发包前先请人做法律判断。代价：挡住发包，时间不定。
- C 换掉或自己编 apply-seccomp。代价：改沙箱组件，超出这份的范围。

选错难退吗：不难。汇总里的写法下一版就能改；已发出的包收不回。
结果：A「写进汇总并附来源，照常发（推荐）」· 2026-12-04。这张卡带了 lead 的一句错话「Mac 用不到」：srt 在 macOS 上确实不用它，但 Tenon 自己的启动检查按 CPU 架构查这个文件、不分系统，Mac 包拿掉它沙箱就不可用。前半句（写进汇总、附来源、照常发）照选；后半句「从 Mac 包里拿掉」按更正后的事实重问为 D5。

### D5 · 从 Mac 包里拿掉 apply-seccomp 要改沙箱启动检查，怎么做
背景（更正后的事实，重问 D4 的后半句）：Tenon 自己的启动检查按 CPU 架构查 apply-seccomp 在不在、不分系统，缺了沙箱记「不可用」（packaging E3）；srt 在 macOS 上根本不用它。所以光从打包配置里删掉，Mac 安装版的沙箱就不可用了。要拿掉，得同时让 macOS 上不查它：改 04 与 packaging 两份已 implemented 的条款（增补），改两条已有测试（记「测试改动」）。按选档规则，碰沙箱的改动是 heavy。
- A 照 D4 拿掉，连带改 macOS 上的启动检查，这一份仍按 standard 做。代价：碰了沙箱启动检查，却不走 heavy 的先核实与挑刺评审；靠单元测试与 Mac 冒烟（姿态要是 active）兜。
- B 同 A，这一份升 heavy。代价：多一份 evidence、一轮挑刺评审和验收矩阵，起草与评审多一两轮。
- C ★ Mac 包先照旧带着它，两个包的汇总都列 glibc（LGPL 全文与源码位置）；拿掉它进「以后再说」，跟下一份动沙箱的 spec 一起做。代价：Mac 包继续带一个用不上的 Linux 程序，它的 LGPL 义务和 Linux 包一样靠汇总满足；D4 的后半句这一版不做。

C 是最小的做法：不碰沙箱、档位不用变，挡上线那条照样清掉。
选错难退吗：不难。选 C 之后再做 A 或 B 只是一份小 spec；选 A、B 之后想放回，只是把打包配置那一条加回去。
结果：C「这一版先不拿（推荐）」· 2026-12-04。两个包都带 apply-seccomp，两份汇总都列 glibc；「从 Mac 包拿掉它」进总参考「以后再说」，跟下一份动沙箱的 spec 一起做。spec 去掉了对 04 的增补、packaging「对 04 的增补」「验收标准」两条 Changes 与原验收 10。

### D6 · 以后谁能往允许清单里加许可证
背景：允许清单现在是包里实有的六种（MIT、ISC、BSD-2-Clause、BSD-3-Clause、Apache-2.0、Unlicense）。升级依赖带进一种新许可证时构建会红，要有人往清单里加一行。
- A ★ 宽松的（如 0BSD、CC0-1.0、BlueOak-1.0.0、Zlib）由 agent 在 PR 里加、评审照常看；GPL、LGPL、AGPL、MPL、EPL、CC-BY-SA 这类有传染或额外义务的，要 owner 点名同意才加。代价：碰到后一类时要等你一句话。
- B 每加一种都要 owner 点名。代价：每次依赖升级带进新的宽松许可证，都要等你。
- C agent 自己定，评审把关。代价：有传染性的许可证可能在你不知道的时候进包。

最小方案（B，加一种问一次）为什么不行：宽松许可证义务只是附全文，等你点名不换来什么，只拖慢依赖升级。
选错难退吗：不难。只是一条做事规矩，随时改。
结果：A「宽松的 agent 加，其余你点名（推荐）」· 2026-12-04。规矩：MIT、BSD、ISC、Apache 一类宽松的，agent 在 PR 里加、记一行；GPL、LGPL、MPL，以及自定义或认不出的许可证，要 owner 点名批准。写进 spec「一直要成立的规矩」。

### D7 · Electron 自带的 FFmpeg 是 LGPL，怎么办
背景：第 1 轮评审发现 Electron 随包带 FFmpeg（动态库 libffmpeg，所有 Electron 应用都带），FFmpeg 是 LGPL-2.1-or-later。owner 选 D3 时，lead 还没告诉他这一点。卡面只讲 FFmpeg；chromium 一行指向自带许可文件的做法是 D3 原卡批的。
- A ★ 照常发，汇总里点名：FFmpeg 单独一条，全文指向包里 Chromium 的许可文件；那份文件全不全不核，够不够法律要求没人核过，进已知限制。
- B 先查清 Electron 的义务再发：再做一轮调研（LGPL 对分发 Electron 应用要求什么、别的开源 Electron 应用怎么做）；更稳妥，发布推后约半天到一天。

选错难退吗：不难。汇总的写法下一版就能改；已发出的包收不回。
结果：A「照常发，汇总里点名（推荐）」· 2026-12-04。补充里 ffmpeg 一条的 approvedBy 引这张卡；chromium 一条引 D3。

### D8 · SQLite 的公有领域声明（SPDX `blessing`）批不批
背景：SQLite 不用许可证，用一段公有领域声明，SPDX 记作 `blessing`，属规矩 6 里的「自定义」一类，要 owner 点名。
- A ★ 批，只批 SQLite 这一条：补充里 SQLite 那条 approvedBy 引这张卡；`blessing` 不进全局允许清单（仍是 6 个），以后别的依赖带它，停下问 owner。
- B 批，加进全局清单：以后任何依赖用它都自动放行；省一次打断，但放宽了构建那道门。

选错难退吗：不难。
结果：A「批，只批 SQLite 这一条（推荐）」· 2026-12-04。

### D9 · Linux 钥匙串模块静态链的 libdbus（`AFL-2.1 OR GPL-2.0-or-later`）批不批
背景：动手前核实（evidence 2.2）发现 Linux 包的钥匙串模块 @napi-rs/keyring 静态链了 libdbus 1.14.4，许可证是 AFL-2.1 与 GPL-2.0-or-later 任选。AFL-2.1 属宽松一类，但不在允许清单的 6 种里；Mac 包没有它。
- A ★ 批，选用 AFL-2.1，只批这一条：汇总里列出、写明选用 AFL-2.1、附全文；AFL-2.1 不进全局允许清单，以后别的依赖带它，停下问 owner。
- B 批，AFL-2.1 加进全局清单：以后自动放行；放宽了构建那道门。
- C 不批，先找替代：要改已实现的凭据存储，发包明显推迟。

选错难退吗：不难。
结果：A「批，选用 AFL-2.1，只批这一条（推荐）」· 2026-12-04。补充里 libdbus 一条只属 Linux x64，approvedBy 引这张卡，choose 写 `AFL-2.1`。

### D10 · 钥匙串模块链进的 Rust 库怎么写
背景：钥匙串模块链了很多 Rust 库（Mac 约 28 个、Linux 约 110 个，都是 MIT、Apache 一类）。上游不发锁文件，只有一部分版本能从二进制核实（Mac 6 个、Linux 39 个），其余是推定的（evidence 2.2）。
- A ★ 列名字和许可证，每种许可证附一份全文：每个库写名字、版本（推定的标明）、许可证；每种许可证一份标准全文；不抄各库的版权行。代价：不够严谨，部分版本可能不准，进已知限制。
- B 逐个抄版权行和全文：最严谨；约 110 个库，版本一半仍是推定的，多花半天到一天。
- C 只列钥匙串模块本身：一条 MIT，Rust 库的署名不交代。

选错难退吗：不难。汇总的写法下一版就能改；已发出的包收不回。
结果：A「列名字和许可证，每种许可证附一份全文（推荐）」· 2026-12-04。

## agent 自定

- 自定：汇总放哪、叫什么 · 资源目录 `licenses/THIRD-PARTY-LICENSES.txt`，一个 UTF-8 纯文本 · 和已有的 `licenses/OFL-1.1.txt` 放一起，谁都打得开。
- 自定：什么时候生成 · desktop 的 `build` 脚本在 electron-vite 之后跑生成脚本，写进 `out/licenses/`，不提交 · 每个平台在自己的 runner 上生成，列的就是那个包；ci job 本来就先 `pnpm build`，违规在 `ci-ok` 里就红；release 工作流不用改。
- 自定：汇总与清单不进 app.asar · `files` 加 `!out/licenses/**` · asar 里多一份没人读。
- 自定：输出确定 · 按 `名@版本` 码点序、同文合并、不带时间和绝对路径 · 同样的输入出同样的字节，能测。
- 自定：允许清单 · 只放今天包里实有的六种 · 新类型先过人眼（谁能加按 D6；SQLite 的 `blessing` 只在补充里批，见 D8）。
- 自定：D6 的「记一行」记在哪 · `license-policy.mjs` 那一项旁的注释：日期 · 哪个依赖带进来 · PR 号 · 和清单放在一起，spec 做完以后也找得到。
- 自定：OR 表达式 · 有一支在清单里就过，汇总写明选用哪一支；node-forge 选 BSD-3-Clause · 它的 LICENSE 原文说两者任选。
- 自定：其余 SPDX 写法 · 优先级 WITH > AND > OR；`X WITH Y` 看 X；AND 每支都要过；OR 两支都过取最左边；缺失、空、UNLICENSED、`SEE LICENSE IN`、解析不了都算没写 · 照 SPDX 的本义，例外条款只放宽不收紧；插件与生成脚本都用这一个 `chooseLicense`，两边判法一样（评审 r1 建议 1）。
- 自定：没有 LICENSE 文件的包 · 用 SPDX 标准全文，注明是生成的、版权人取 package.json 的 author · 不联网、可重复；够不够进已知限制。
- 自定：内联核对两个方向都拦 · 找到补充里没有的内联包、或补充的内联条目哪儿都找不到，都让构建失败 · 把「新内联的依赖漏掉」变成构建失败，补充也不会留下过期条目；只对带 `//#region` 标记的有效。
- 自定：CSS 与字体条目只写名字与许可证 · 版本与全文从装好的包读、许可证要和装好的包一致，字体指向 `licenses/OFL-1.1.txt` · 少一处手抄的版本号；NOTICE 不许拷字体包自带的 LICENSE。
- 自定：手写补充的格式 · 一份 JSON 加 `texts/` 下的全文，放 `apps/desktop/packaging/third-party/` · 不加依赖就能读；路径已在 release 工作流的 PR 路径过滤里。
- 自定：外部依赖照 electron-builder 的收法收 · 只走声明的 dependencies 与 optionalDependencies · 要和真 asar 对得上；对不上由第一次 CI 打包发现（开放问题 1）。
- 自定：插件版本 · rollup-plugin-license 精确钉 3.7.2 · 项目惯例精确钉版。
- 自定：发布说明 · 只把「Known limits」最后一条改成指向汇总，不加更新日志 · CHANGELOG 在「以后再说」里另有一条。
- 自定：不写「防谁和怎么定级」 · 只把依赖自带的文本原样拷进一个文本文件，不执行、不解析成指令。
- 自定：批 ready 前做一次可测性试译 · standard 可选，这份有 17 条验收、还有冒烟与构建两层，值得做。
- 自定：总参考腾行 · 把「以后再说」里 auto-tier-hardening、06、05 各自已办的链接行各并成一行，不删内容 · 总参考上限 1200 行，登记这一份前已到 1199。

第 1 轮评审与可测性试译之后（2026-12-04，lead 定方向）：

- 自定：包里的 LGPL 怎么交代 · 工具收来的部分由允许清单拦，清单里没有 GPL 一族；glibc 与 Electron 的 FFmpeg 在补充里点名（FFmpeg 的做法由 owner 定，见 D7）；Electron 与 Chromium 其余第三方代码只靠它们自带的两份文件，chromium 一行许可证写 `LicenseRef-Chromium` · 改正「只有 glibc 是 LGPL」的错事实，又不去替 Chromium 做它自己的许可清单；chromium 那行不写含 LGPL 的式子，免得和 FFmpeg 重数（评审 F1，第 2 轮建议 1）。
- 自定：允许清单只管工具收来的条目；补充每条自写许可证，不在清单里的要有 approvedBy 写明批准它的决定 · 补充不绕开清单、也不用为了字体和 glibc 把 OFL、LGPL 加进全局清单；D6 不变（评审 F2）。
- 自定：内联扫哪些文件 · 三个构建这次真打进去的 node_modules 模块文件（插件在 generateBundle 时记下），加每个随包依赖目录里的文件；只认 .js、.mjs、.cjs，.d.ts 与 .map 只有类型、不出代码 · 打包后的 JS 里标记已被去掉，只能扫依赖原文件；按真打进去的文件扫，不多报 jose 这类只有类型的（评审 F3）。
- 自定：内联包的名字与版本 · 名字取标记里内层 node_modules/ 之后的一段或两段，版本取 .pnpm 目录名去掉名字后、截到 `_` 或 `(` · 作用域写成 `+`、peer 后缀接在版本后，都是 pnpm 的目录写法（评审 F3）。
- 自定：内联包已在清单里同名同版本的算已覆盖 · `@cfworker/json-schema@4.1.1` 既被 main 直接打进、又内联在 MCP 客户端里，全文相同，不用补充再写一条（评审 F3）。
- 自定：样式表核对 · 扫 `apps/desktop/src/**/*.css` 里 `@import` 与 `url()` 的裸包名，和补充的 css、font 条目两个方向对齐 · 新加一个样式包或字体，构建就红；成本是多一段扫描（评审 F4）。
- 自定：不发布的平台 · 照常生成一份，首行注明不发布，跳过「带 .node 的包都要有本平台 native 条目」那一条，也不写只属于发布平台的条目 · Lima 里的 Linux arm64、Intel Mac、Windows 上 `pnpm build` 不能红；代价是那份汇总缺原生部分，它不会进任何发出去的包（评审 F5）。
- 自定：补充条目先按平台筛，再做全部核对 · 发布平台留不写 platforms 的与写了本平台的，别的平台只留不写 platforms 的 · 一个平台只装自己的钥匙串平台包，别的平台那条的宿主找不到，不筛就红（第 2 轮 N1）。
- 自定：see、where 在 darwin、linux 以外的系统上取 linux 的 · 只会出现在不发布的平台，那份汇总不进包，取哪个都不害人，构建不红就行（第 2 轮建议 3）。
- 自定：验收 2 认哪些 package.json · 任一层 `node_modules/` 直下的 `<名>/` 与 `@作用域/<名>/` 里的，包内子目录的不算 · zod、i18next 等包内子目录里的 package.json 没有 name，不是一个包（第 2 轮 N2）。
- 自定：modules.json 的模块 id 去掉开头的 `\0` 与 `?` 之后的部分，只留磁盘上有的文件 · Vite 的虚拟模块与带查询的 id 不是磁盘文件（第 2 轮建议 4）。
- 自定：宿主版本钉住 · inlined、native、electron 条目写 host 的 名@版本，和这次装的不同就红 · 升 better-sqlite3、keyring、sandbox-runtime 或 Electron 后不会悄悄沿用旧的手抄内容（评审 r1 建议 3）。
- 自定：汇总格式的几处 · native 行末加 `source <位置>`；有 NOTICE 的写 `text <N>, notice <M>`；see 的路径相对资源目录；补充可写 where 代替推出的位置（glibc 写 `sandbox/seccomp/<arch>/apply-seccomp`）；see、where 按系统（darwin、linux）分、不按架构分，`<arch>` 换成这次的架构；Chromium 与 FFmpeg 的版本写 `electron-<Electron 版本>` · 索引行要放得下源码位置和 NOTICE，glibc 真正落在资源目录 `sandbox/`；按系统分，不发布的架构上也有值；Chromium 版本从包外读不到，跟着 Electron 走最诚实（评审 r1 建议 1、4）。
- 自定：规矩 1 怎么测 · 静态查：配置与 `packaging/*.mjs` 里，允许清单里的字面量只在 `ALLOWED_LICENSES` 里出现、各一次；清单只测「含起始 6 个、没有 GPL 一族与 `blessing`」，不钉死个数 · D6 允许以后加宽松的，钉死个数每加一次都要改测试（评审 r1 建议 2、试译）。
- 自定：Tenon 自己的 workspace 包按 `private: true` 认，在插件（不收 private）与 `collectExternals` 两处丢 · 它们是 Tenon 自己的代码；验收 2 比对时也除开 private 的，和验收 5 不再打架（试译）。
- 自定：`run` 做可测入口 · 命令行只是 `run` 加读本机 pnpm 与 process；抛错时删掉旧汇总 · 夹具能直接测每条核对；旧文件不会被误打进包（试译）。
- 自定：规矩 2 的「对得上」 · 包里那份和同一 runner 上 `out/licenses/` 那份逐字节相同 · 最直接地证明包里的是这次生成的（试译）。
- 自定：汇总进顶层 `extraResources` · 和 LICENSE、NOTICE、OFL 放在一起，两个平台都生效 · 不用两个平台各写一条（读 `electron-builder.yml`）。
- 自定：冒烟照现有包冒烟取包、解包、读 asar · `PACKAGE_SMOKE_DIR`、ditto、apt、读 asar 头都已在 `package-smoke.test.ts` 里 · 不另造一套（试译）。
- 自定：SPDX 标准全文随仓库放在 `third-party/spdx/<id>.txt` · 生成不联网、可重复（试译、规矩 3）。
- 自定：推 tag 的时机 · 只在合并后的提交上、第 7 步两个平台冒烟都绿之后推 · tag 推出去收不回，冒烟红了只能发 0.1.2（评审 r1 建议 6）。

D9、D10 之后（2026-12-04）：

- 自定：Rust 库的颗粒 · 补充里钥匙串模块每个发布平台一条 native 条目，库列在它的 `crates` 里；汇总里每个库一行，条目自己不出行 · 宿主、平台、来源只写一处，宿主一升版本整条就红；库多也只是一张表，测试能逐项查。
- 自定：Rust 库的全文 · 用在用那支许可证的 `spdx/<id>.txt`，前一行注明各库版权行没抄，同一许可证只一份 · 照 D10「每种许可证一份全文」，汇总里说清缺了什么。
- 自定：推定的版本 · `crates` 项写 `inferred: true`，索引行末加 ` | version inferred` · 读汇总的人分得清哪些是核实的（D10 的代价）。
- 自定：Rust 库的许可证都要过 `chooseLicense`，库这一层不设 approvedBy · 今天都在 6 种里；以后有清单外的，构建就红、停下问 owner，不绕过 D6。
- 自定：批准选用的一支写在补充的 `choose` 里 · libdbus 的 OR 两支都不在清单里，`chooseLicense` 选不出；`choose` 必须是 OR 的一支，索引照 OR 的写法 `<那支> (declared: …)`，验收 3 的 GPL 一族判法不用改。
- 自定：非 SPDX 的 `Apache-2.0/MIT` 在补充里写成 `Apache-2.0 OR MIT` · crates.io 登记的旧写法，意思就是二选一；`chooseLicense` 只认 SPDX。

## owner 原话

- 2026-12-04 · 决策卡「档位」→「standard（推荐）」· 对话。
- 2026-12-04 · 决策卡「版本号」→「0.1.1（推荐）」· 对话。
- 2026-12-04 · 决策卡「做法」→「插件 + 小脚本 + 手写补充（推荐）」· 对话。
- 2026-12-04 · 决策卡「glibc」→「写进汇总并附来源，照常发（推荐）」· 对话。（这张卡带了 lead 的错话「Mac 用不到」，后半句按更正后的事实重问为 D5。）
- 2026-12-04 · 决策卡 D5（重问）→「这一版先不拿（推荐）」· 对话。
- 2026-12-04 · 决策卡 D6 →「宽松的 agent 加，其余你点名（推荐）」· 对话。
- 2026-12-04 · 决策卡 D7 →「照常发，汇总里点名（推荐）」· 对话。
- 2026-12-04 · 决策卡 D8 →「批，只批 SQLite 这一条（推荐）」· 对话。
- 2026-12-04 · 决策卡 D9 →「批，选用 AFL-2.1，只批这一条（推荐）」· 对话。
- 2026-12-04 · 决策卡 D10 →「列名字和许可证，每种许可证附一份全文（推荐）」· 对话。
