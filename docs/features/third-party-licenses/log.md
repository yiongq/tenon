# third-party-licenses · log

## 评审 · 2026-12-04 · 审过 460565b

结论：不通过    评审：新派子 agent，Opus，全面视角；读 spec、plan、decisions 与 460565b 的 diff，对照仓库代码与配置、已装依赖、现有构建产物和调研笔记；只读环境，未出评审包。报告原文在私有笔记（另记）。处置由起草者照 lead 的方向做，每条先对着代码核过。
突变：0 个：草稿阶段没有生产代码和测试，无可突变
发现：
- [blocker] 「只有 glibc 是 LGPL」是错事实：Electron 44.4.1 随包带 libffmpeg（FFmpeg，LGPL-2.1+），给你看的一页、规矩 5、验收 3 都建在它上面 · 证据：`node_modules/electron/dist/Electron.app/…/Libraries/libffmpeg.dylib` 存在，`LICENSES.chromium.html` 的 FFmpeg 一节写 LGPL 2.1 or later（核过） · 已修 e04a09b（外部依据、一页、规矩 5、验收 3、4 改正；FFmpeg 单列、指向 Chromium 的许可文件；不核 Chromium 那份文件全不全，进已知限制；更正由 lead 告诉 owner）
- [major] 允许清单管不管手写补充没写，两种读法都坏一处；glibc 例外怎么编码也没写 · 证据：验收 5、7、10 合读，字体 OFL-1.1、glibc LGPL、SQLite 都不在原来的六种里 · 已修 e04a09b（清单只管工具收来的条目；补充条目自写 license，不在清单的要 approvedBy，验收 14；SQLite 的 `blessing` 照 D6 作宽松一类加进清单）
- [major] findInlined 扫哪些文件没定，验收 7 在今天的依赖上自相矛盾；peer 后缀与作用域编码不在夹具形里 · 证据：client dist 里另有 `@cfworker+json-schema@4.1.1`、jose、json-schema-typed 的标记（核过：cfworker 在代码文件里、main 的清单里本来就有它；jose 与 json-schema-typed 只在 `.d.ts`、`.map` 里，不出代码） · 已修 e04a09b（扫这次打进去的模块文件与随包依赖目录，只认 .js/.mjs/.cjs；名字版本解码写进接口；清单里同名同版本的算已覆盖；验收 7 今天成立）
- [major] 只经 CSS 引入的组件没有验收，也没有门禁 · 证据：`src/styles/theme.css` 的三个 `@import`，验收 2、10 都不管它们（核过；`fonts.css` 的 `url()` 同理） · 已修 e04a09b（`run` 核对 ③ 扫样式表裸包名，与补充 css、font 条目两个方向对齐，验收 13）
- [major] 非发布平台上 `pnpm build` 怎么办没写 · 证据：Lima 是 Linux arm64，keyring 的 optionalDependencies 有 `keyring-linux-arm64-gnu`（核过） · 已修 e04a09b（照常生成、首行注明不发布，跳过本平台原生核对，验收 17；代价记在 decisions）
- [建议] 汇总格式缺几处：源码位置、noticeText、`see` 相对谁、AND 表达式、Chromium 版本 · 已修 e04a09b
- [建议] 规矩 1 没有验收、不会有人写它的测试 · 已修 e04a09b（验收 15）
- [建议] 原生与 glibc 条目不随宿主包版本校验 · 已修 e04a09b（host 钉版本，验收 16）
- [建议] 开放问题 2 的 libseccomp 一半现在就能定；helper 落在 `sandbox/`，「在包里哪儿」没这个取值 · 已修 e04a09b（build.ts 里 apply-seccomp 不链 libseccomp；glibc 条目 where 写 `sandbox/seccomp/<arch>/apply-seccomp`）
- [建议] 几处文字过期或不合写法（plan「还没提交」、decisions「13 条验收」、174 含未核的 typescript、规矩里代号放句中） · 已修 e04a09b
- [建议] 推 tag 前写明只在合并后的提交上、两个平台冒烟都绿之后推 · 已修 e04a09b（plan 第 9 步）

## 可测性试译 · 2026-12-04 · 审过 460565b

新派子 agent，只读 spec，译出 15 个骨架；清单原文在私有笔记（另记）。逐条处置：

- 验收 5、7、10 · `SummaryInput`、`PackageRef`、补充的字段没给 · 改了 spec：「接口」加了 Entry、PnpmNode、PackageRef、SummaryInput、Supplement 的形状，许可文件的文件名写进「汇总的格式」
- 验收 3、10 · 源码位置放哪、glibc 的键、怎么认 LGPL 全文 · 改了 spec：native 行末加 `source <位置>`；键 `glibc@<版本>`（版本见开放问题 2）；验收 3 按许可证列判，不比全文
- 验收 3、5、规矩 4、5 · 补充走不走允许清单 · 改了 spec：「run 的核对」④ 与验收 14（approvedBy）
- 验收 3、5、规矩 5 · GPL 一族怎么认 · 改了 spec：验收 3 写明去掉 `(declared: …)` 后以 `GPL-`、`AGPL-`、`LGPL-` 开头的 id
- 验收 2 与 5 · workspace 包两条打架、怎么认、在哪层丢 · 改了 spec：按 `private: true` 认，插件与 `collectExternals` 两处丢；验收 2 除开 private，验收 5 去掉那一句
- 验收 5、规矩 5 · OR 两支都过、AND、WITH、没写许可证 · 改了 spec：`chooseLicense` 的判法写进「接口」
- 验收 4 · electron 与 Chromium 两行的键、see 的基准 · 改了 spec：「汇总的格式」electron 类三条，see 相对资源目录、按系统分
- 验收 1、2、4 · 冒烟怎么拿包、解包、清单在哪 · 改了 spec：「验收标准」开头写明沿用现有包冒烟；清单在同一 runner 的 `out/licenses/`
- 验收 7 · 命令行入口怎么测、平台从哪来、失败删不删旧文件 · 改了 spec：加 `run` 可测入口；平台取 process，不发布的平台照写（验收 17）；抛错时删旧汇总
- 验收 7 · findInlined 的解码、宿主、扫哪些文件 · 改了 spec：「接口」写解码与返回宿主，「run 的核对」② 写扫哪些文件；真依赖改成读装好的 dist 的单元用例
- 验收 6 · `pnpm list` 的形状、起点、去重 · 改了 spec：PnpmNode 形状、从根两项起、private 跳过、按 名@版本 去重排序
- 验收 8 · 配置怎么读、只在 build 启用的写法、输出位置、缺字段 · 改了 spec：`licensePlugin` 加 dir 参数、小插件 `apply: 'build'`、缺的是 null、排好序；多份清单同一 名@版本 内容不一致：不改，同一 名@版本 来自同一个装好的目录
- 验收 5 · 格式缺口（空行、编号、生成行措辞、author 形状、位置次序） · 改了 spec：「汇总的格式」逐项写明；固定说明行的措辞不改：由实现定，验收不断言它
- 验收 10 · 条目名、glibc 一条还是两条、怎么判没拷字体 LICENSE · 改了 spec：验收 10 写明各条目与 host，字体只有 see；Rust crate 名字等开放问题 3
- 验收 9 · 配置路径、顶层还是平台段 · 改了 spec：`apps/desktop/electron-builder.yml` 顶层 extraResources、desktop 的 devDependencies
- 验收 11 · 发布说明路径、旧句子、NOTICE 的版权行 · 改了 spec：写明路径、旧句 `does not yet carry a summary`、NOTICE 在仓库根、第二行以 `Copyright` 开头
- 规矩 1 · 静态查还是行为查、正好 6 个还是至少 · 改了 spec：验收 15 静态查字面量；验收 14 只要求含起始 7 个、没有 GPL 一族
- 规矩 2 · 「对得上」对什么 · 改了 spec：逐字节相同（规矩 2、验收 1）
- 规矩 3 · `pnpm list` 子进程算不算联网 · 改了 spec：规矩 3 写明可读本机 `pnpm list` 的输出
- 验收 1 · 拒不拒 BOM 与 `\r` · 改了 spec：验收 1 写明都不许
- 验收 12 · 引用 packaging 验收 8 · 不改：人工项，试译按规则不读别的文档
- 开放问题 1–3 · 决定验收 10 的条目 · 不改：1 由第一次 CI 打包定，2、3 由 plan 第 2 步定；libseccomp 一半已由 build.ts 定

## 评审 · 2026-12-04 · 审过 e04a09b

结论：不通过    评审：新派子 agent，Opus；增量：只看 460565b..e04a09b，对照已装依赖与仓库文件；只读环境。报告原文在私有笔记（另记）。第 1 轮 F3 那条：评审原意就是扫描范围，起草者的事实与它一致，plan 交接里「评审说错了」的说法已改正。
突变：0 个：草稿阶段没有生产代码和测试，无可突变
发现：
- [major] 核对 ④ 的宿主版本检查不分平台，和 ⑤、验收 10、17 合起来，今天的 Linux x64 构建与 linux-arm64 夹具都会红 · 证据：本机 `.pnpm` 只有 `@napi-rs+keyring-darwin-arm64@2.1.0` 一个平台包（核过） · 已修 679fa94（补充条目先按 platforms 筛、再做全部核对；验收 17 加 linux x64、win32 x64 与宿主没装的单平台条目）
- [major] 验收 2 的 `node_modules/**/package.json` 会扫进 zod 等包内子目录里没有 name 的 package.json · 证据：zod 4.6.5 的 `v3`、`v4/core` 等 9 个子目录 package.json 都没有 name、version（核过） · 已修 679fa94（只认任一层 node_modules 直下的 `<名>/`、`@作用域/<名>/`）
- [major] SQLite 的 `blessing` 由 agent 加进全局允许清单，D6 把自定义许可证留给 owner · 证据：D6 结果与规矩 6 的原文 · 已修 679fa94（交 owner，定为 D8：只批 SQLite 这一条，approvedBy 引 D8，允许清单回到 6 个，验收 14 查清单里没有 `blessing`）
- [major] chromium、ffmpeg 的 approvedBy 引 D3，可 owner 选 D3 时不知道有 LGPL 的 FFmpeg，D3 结果行是事后追加的 · 证据：e04a09b 里 D3 结果行的追加句 · 已修 679fa94（交 owner，定为 D7：照常发、汇总点名；两条改引 D7，D3 结果行恢复原样）
- [major] 新加的两处核对没有验收能让它变红：③ 许可证与装好的包一致、② 宿主不符 · 证据：验收 13 只查名字、验收 7 只查「没找到」 · 已修 679fa94（验收 13、7 各加一句会红的夹具）
- [建议] chromium 一行的许可证没写 · 已修 679fa94（写 `LicenseRef-Chromium`，不含 LGPL，验收 3 的「正好两行」不受影响）
- [建议] 验收 15 的范围有两种读法，license-policy.mjs 自身也没查 · 已修 679fa94（配置与全部 `packaging/*.mjs` 里，这些字面量只在 ALLOWED_LICENSES 里各出现一次）
- [建议] Windows 上 `pnpm build` 的行为没写 · 已修 679fa94（see、where 在别的系统取 linux 的；验收 17 加 win32 x64）
- [建议] modules.json 记模块 id 时 `\0` 前缀和 `?` 后缀怎么去掉没写 · 已修 679fa94（写进 `licensePlugin` 的说明）

## 评审 · 2026-12-04 · 审过 679fa94

结论：通过    评审：同一评审 agent 续接，Opus；增量：只看 e04a09b..679fa94；只读环境。第 2 轮 5 条 major 与 4 条建议都已关闭，没有新的 blocker 或 major。「验收都有测试且全绿」要到实现后的评审（plan 第 8 步）才适用。报告原文在私有笔记（另记）。
突变：0 个：草稿阶段没有生产代码和测试，无可突变
发现：
- [建议] D7、D8 只抄了推荐项；D7 结果行把 chromium 也算进这张卡，卡面只讲 FFmpeg · 证据：decisions D7、D8 两节 · 已修 c82e624（补上两张卡的另一选项；chromium 一条改引 D3，验收 14 同步）
- [建议] 核对 ④「不在允许清单」按字符串比还是按 chooseLicense 判没写 · 证据：spec「run 的核对」④ · 已修 c82e624（写明按 chooseLicense 判，验收 14 同步）

## 测试作者 · 2026-12-04 · 依据 d85b725

测试作者提交：af170a5
测试改动：apps/desktop/test/packaging/packaging-config.test.ts · 「packaging 验收 3 and 6: every extraResources source is a file or folder that exists…」 · 汇总是构建时才写进 out/ 的文件，没构建过的检出里没有它；只跳过这一条来源的存在检查，其余各条照旧
说明：
- 两个模块还不存在，用例经 `test/support/licenses.ts` 用变量里的路径动态 import，类型检查照常绿，用例红在「does not exist yet」；配置、版本、发布说明、NOTICE、补充的用例红在现状不符。
- 冒烟 验收 1–4 四条在 `package-smoke.test.ts` 末尾，`readAsarFile` 留空桩（plan 4.5）；本地没有包，这四条只在 CI 打包时红绿。验收 12 是（人工），没有用例。
- 单元用例都对着一份丢弃的原型试过（不入库）：除配置那条外全绿，14 处突变各被至少一条用例抓住。
- spec 没写死、测试取的读法（实现者照此；觉得不合理就写进 plan 的 Open 后停）：
  - `run` 的仓库根取 `desktopDir/../..`，modules.json 的路径按它解；装好的 css、font、electron 包从 `<desktopDir>/node_modules/<名>` 读。
  - 补充的 `text` 在 `third-party/texts/` 下找（`third-party/` 下也认）；css 条目与 inlined、native 一样要有 `text`。
  - electron 三条：版本 `<electron 版本>`、`electron-<版本>`、`electron-<版本>`，host 是 `electron@<装好的>`；真补充的 `sqlite` 许可证写 `blessing`，`libdbus` 的 host 与钥匙串 Rust 库条目的名字不限（按 host 找）。
  - `licensePlugin` 返回的插件里至少一个 `apply: 'build'`；modules.json 的路径相对仓库根，夹具在仓库外时是 `../` 开头，测试用 `resolve(仓库根, 条目)` 查它在不在。
  - 抛错只测点名（和验收 16 的两个版本），不测措辞；命令行入口的「抛错时删旧汇总、退出码 1」不在 `run` 的接口里，没写用例。
  - `collectExternals` 的排序：用例只用按名字再按版本在任何排法下顺序都一样的名字；私有的非根节点不收也不往下走没有测（用例里私有节点都是叶子）。

## 实现 · 2026-12-04 · 依据 af170a5

实现提交：633bc19、cad10fb、978a19a、ed10f4a、fdb7407；文档同步与发布说明拆条在其后一次提交。测试作者的断言一条没改，`readAsarFile` 只补了这个帮手，用 `@electron/asar` 打了个小包对过它的读法。
测试改动：无。
本地结果：format、lint、typecheck、`pnpm build` 绿；整仓 vitest 6454 过、150 跳过、6 条红（stop-tree 4、file-bridge-fs 1、snapshot-git 1），都是沙箱里 `listen`/`spawn` EPERM 或看不见别的进程，沙箱外重跑这三个文件全绿；`spec-check` 只剩「没有评审记录」一条拦（第 8 步）。汇总 213 行、91 份全文、155 个打进 JS 的依赖。
读法（测试与 spec 都没写死，已落在代码里）：
- `chooseLicense` 的 OR 取最左一支，AND 每支都要过；WITH 只看主体。
- 每个 `.node` 条目的平台标签是 `macOS arm64`、`Linux x64`；其它平台是 `<平台>-<架构>` 加 ` (not a release target)`。
- 内联包靠 `.js/.mjs/.cjs` 里的 `//#region ../../node_modules/.pnpm/<目录>/node_modules/<名>/` 标记找。
- 发布说明最后一条拆成两条（spec-check 对超过 600 字的行警告），文字不变。
