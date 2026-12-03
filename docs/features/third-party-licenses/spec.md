# 第三方许可证汇总

Status: ready
Approved: ready · 2026-12-04 · 「third-party-licenses 改 ready」 · 对话
Tier: standard — 改包里装什么和怎么构建（打包配置、build 脚本、一个构建期依赖），owner 定；Mac 包的 apply-seccomp 这一版不动，不碰沙箱（D1、D5）
Changes: packaging §安装包怎么打（增补：第三方许可证汇总）；packaging §已知限制与代价（增补：汇总一句了结）

## 给你看的一页

做什么：两个安装包各带一份第三方许可证汇总，列出包里每个别人写的组件和它的许可证全文；许可证不在允许清单里、或手写补充漏了项，构建就失败。发 0.1.1，清掉「挡上线」那一条。

```
pnpm build
  ├─ main / preload / renderer 三个构建各挂许可证插件 ──► 三份清单（打进 JS 的依赖）
  │     许可证不在允许清单里、或没写许可证 → 构建失败
  └─ 生成脚本：三份清单 + 随包原样拷进去的依赖 + 手写补充（插件看不见的）
        核对：内联的、样式表引入的、原生模块都在补充里，补充没有多余的
        → out/licenses/THIRD-PARTY-LICENSES.txt（按名字排序，相同全文只放一份）
electron-builder 打包 ──► 资源目录 licenses/THIRD-PARTY-LICENSES.txt
冒烟：和构建出的那份逐字节相同；依赖都列全了；Electron 的两份许可文件在
```

例子：你推 v0.1.1，打开草稿里 Mac 包的 `Tenon.app/Contents/Resources/licenses/THIRD-PARTY-LICENSES.txt`：第一行 `Third-party software in Tenon 0.1.1 for macOS arm64`，下面约 180 行索引（名字@版本、许可证、在包里哪儿、第几份全文；node-forge 那行写选用 BSD-3-Clause），再往下七十来份全文。两个包都有两行 LGPL：apply-seccomp 里的 glibc（带上游源码位置）和 Electron 里的 FFmpeg（全文在 Chromium 的许可文件里）。

不做：法律意见；SBOM 文件；应用里的「开源许可」窗口；改 Tenon 自己的许可证；Windows 包；动 v0.1.0 那个 tag；核 Chromium 自带的许可文件全不全。

代价和已知限制：别的依赖把第三方代码打进自己的文件又不留标记时，会漏。原生二进制里有什么（SQLite、钥匙串模块的 Rust 库、glibc）是手抄的；宿主包一升版本构建就红，要人重核。Electron 与 Chromium 里的第三方代码只靠它们自带的两份许可文件交代，我们只单列 LGPL 的 FFmpeg，其余不逐项核。够不够法律要求没人核过（glibc、FFmpeg 只附 LGPL 全文和源码位置或文件指向；没有许可证文件的包用标准文本补）。多一个构建期依赖（带 lodash、moment 等 8 个直接依赖），本地跑打包配置的测试前要先 `pnpm build`。两个包的汇总不完全一样（原生模块各平台不同）；在不发布的平台上（如 Lima 里的 Linux arm64）也生成一份，但不核原生部分、首行注明不发布。Mac 包继续带着用不上的 Linux 程序 apply-seccomp，它的 LGPL 义务和 Linux 包一样靠汇总满足；拿掉它要改沙箱启动检查，进了「以后再说」。清单外的许可证一进来构建就红：宽松的 agent 加一行，其余等你点名；手写补充里不宽松的条目要写明哪次决定批过。v0.1.0 的草稿由你删掉、不发布；那个 tag 留着，它的包没有汇总。

要你定的：8 张卡，你 2026-12-04 都选了推荐项。glibc 那张卡我说「Mac 用不到」，说错了：启动检查按 CPU 架构查这个文件，Mac 包拿掉它沙箱就不可用；按更正后的事实重问一次，你选这一版先不拿（D4、D5）。谁能往允许清单加许可证也定了（D6）。评审后更正：包里的 LGPL 不止 glibc，Electron 带的 FFmpeg 也是，你选了照常发、汇总单列它、全文指向 Chromium 的许可文件（D7）。SQLite 的公有领域声明只批它这一条，不进允许清单（D8）。选错难退的 1 张：tag 推出去收不回（D2）。agent 自定 39 项，写在决策记录里，你不推翻就算认了。

怎么算做完：
1. 你翻装好的包 → 资源目录里有 `licenses/THIRD-PARTY-LICENSES.txt`，开头写着版本和平台（验收 1、12）
2. 打进 JS 的、原样拷进去的、别的包内联的、样式表引入的依赖，在索引里都有一行（验收 2、6、7、13）
3. 工具收来的依赖没有在用 GPL 一族的；node-forge 写明选用 BSD-3-Clause；LGPL 的只有 glibc 与 FFmpeg 两行（验收 3、10、14）
4. Electron 与 Chromium 的许可文件在包里（验收 4）
5. 一个依赖换成 GPL 或没写许可证 → `pnpm build` 失败、点名是哪个包（验收 5、8、15）
6. 同样的输入出同样的字节（验收 5）
7. 补充漏了内联的或样式表引入的包、原生模块的宿主包升了版本 → 构建失败（验收 7、13、16）
8. 在不发布的平台上构建照样过（验收 17）
9. 版本是 0.1.1，发布说明和 NOTICE 指向汇总（验收 9、11）

## 外部依据

出自调研笔记（私有，2026-12-04）与第 1 轮评审，括号里是核法；没核的标「未核」。

- 三个 electron-vite 构建把 desktop `dependencies` 以外的都打进 JS，共 155 个 `名@版本`；原样拷进 app.asar 的本机 20 个（对 sourcemap）。
- `@modelcontextprotocol/client` 2.3.1 的 dist 预先打进了别的包，只留 `//#region ../../node_modules/.pnpm/<目录>/node_modules/<名>/` 标记：代码文件里有 ajv 8.18.0、ajv-formats 3.0.1（目录带 peer 后缀 `_ajv@8.18.0`）、fast-uri 3.1.0、fast-deep-equal 3.1.3、json-schema-traverse 1.0.0、content-type 1.0.5 与 `@cfworker/json-schema` 4.1.1（目录写作 `@cfworker+json-schema`，main 的清单里本来就有它）；jose 6.2.2、json-schema-typed 8.0.2 只在 `.d.ts` 与 `.map` 里，assistant-stream 0.3.43 里的 `@types/json-schema` 也只在 `.d.ts` 里。打包后的 JS 里标记已被去掉（grep 依赖的 dist 与 `out/`）。
- rollup-plugin-license 3.7.2（MIT）在三个构建里列出的正好是那 155 个，要开 `multipleVersions`，有 `allow`、`failOnViolation`、`failOnUnlicensed`，默认不收 private 包；看不见随包拷的、内联的、样式表引入的（`src/styles/theme.css` 的 `@import`：tailwindcss、tw-animate-css、shadcn；`fonts.css` 的 `url()`：三个 `@fontsource-variable` 字体）与原生代码（读 `scanDependency`，实跑）。
- electron-builder 26.18.0 在 apps/desktop 跑 `pnpm list --prod --json --depth Infinity`，只走声明的 `dependencies`、`optionalDependencies`（读 `PnpmNodeModulesCollector`）；i18next 的 peer typescript 进不进 asar 未核。`retainElectronLicenseFiles` 在 macOS 把 `LICENSE.electron.txt`、`LICENSES.chromium.html` 放进资源目录，Linux 留在 `/opt/Tenon/`（读源码；真包未核）。打包配置顶层的 `extraResources` 两个平台都用。
- 随包 npm 组件约 174 个（含未核的 typescript 一对），MIT 为主，另有 Apache-2.0、BSD-3-Clause、ISC、BSD-2-Clause、Unlicense；node-forge 1.4.0 是 `(BSD-3-Clause OR GPL-2.0)`、可任选；7 个没有 LICENSE 文件（`pnpm licenses list --json -r`，读包目录）。kernel、contracts 是 `private: true`，只打进 JS。
- Electron 44.4.1 带 FFmpeg（macOS 的 `Electron Framework.framework/Versions/A/Libraries/libffmpeg.dylib`）；`LICENSES.chromium.html` 的 FFmpeg 一节写 LGPL 2.1 or later，全文里还有多处 LGPL、MPL 文本；Linux 的 `libffmpeg.so` 未实查（读 Electron 的 dist）。
- `apply-seccomp`（x64、arm64）是 Ubuntu 24.04、GCC 13.3.0 编的静态 ELF；`vendor/seccomp/build.ts` 只给生成 BPF 的程序链 `-lseccomp`，`apply-seccomp` 不链，所以不含 libseccomp；glibc 版本未核（`file`、`strings`、读 build.ts）。两个 helper 落在资源目录 `sandbox/`。Tenon 的 `sandbox-posture.ts` 的 `startup` 按 CPU 架构查它、不分系统（读源码）。
- better-sqlite3 13.0.3 内嵌 SQLite 3.53.4，SQLite 是公有领域（SPDX `blessing`）；随包依赖里带 `.node` 的只有 better-sqlite3 与本平台的 keyring 包（数文件）；keyring 的 `.node` 链了哪些 Rust crate 未核。

## 接口

都在 `apps/desktop/packaging/` 下。

```ts
// license-policy.mjs —— 允许清单与判法只在这里
export const ALLOWED_LICENSES: readonly string[] // 起始 6 个：Apache-2.0 BSD-2-Clause BSD-3-Clause ISC MIT Unlicense
export function chooseLicense(expr: string | null): string | null
// 回「在用的许可证」那一列，不过回 null。优先级 WITH > AND > OR；`X WITH Y` 看 X；AND 每支都要过、原样写；
// OR 取最左边过的那支，写 `<那支> (declared: <原表达式>)`；null、空、UNLICENSED、`SEE LICENSE IN …`、解析不了 → null
export function licensePlugin(target: Target, dir?: string): PluginOption // dir 默认 apps/desktop/out/licenses
// rollup-plugin-license：multipleVersions，不收 private，allow.test 用 chooseLicense，failOnViolation、failOnUnlicensed 开；
// 另带一个 apply: 'build' 的小插件，generateBundle 时写 <dir>/<target>.json（Entry[]）与 <dir>/<target>.modules.json
// （这次打进去、路径含 /node_modules/ 的模块文件：id 去掉开头的 \0 与 ? 之后的部分，只留磁盘上有的，相对仓库根）。都排好序
type Target = 'main' | 'preload' | 'renderer'
type Entry = { name: string; version: string; license: string | null; licenseText: string | null
  noticeText: string | null; author: string | null; repository: string | null } // 缺的是 null

// third-party-licenses.mjs
export function collectExternals(tree: PnpmNode[], readPackageJson: (dir: string) => object | null): PackageRef[]
// tree 是 apps/desktop 里 `pnpm list --prod --json --depth Infinity` 的输出；从根的 dependencies、optionalDependencies
// 起沿这两项走；private 的跳过；按 名@版本 去重、排序
type PnpmNode = { name: string; version: string; path: string
  dependencies?: Record<string, PnpmNode>; optionalDependencies?: Record<string, PnpmNode> }
type PackageRef = { name: string; version: string; dir: string }
export function findInlined(files: Iterable<{ path: string; text: string }>): Map<string, string> // 名@版本 → 宿主
// 只看 .js .mjs .cjs。<名> 取标记里 .pnpm/<目录>/node_modules/ 之后一段（@ 开头取两段）；版本取 <目录> 去掉
// 「<名>（/ 换成 +）@」后、第一个 _ 或 ( 之前。宿主从 path 按同样方法读
export function renderSummary(input: SummaryInput): string
type SummaryInput = { version: string; platform: string // 'macOS arm64'、'Linux x64' 或 '<platform>-<arch>'
  bundled: Entry[]; external: Entry[]; supplement: (Supplement & { version: string; licenseText: string | null })[]
  spdxText: (id: string) => string | null }
export function run(o: { desktopDir: string; platform: string; arch: string; tree: PnpmNode[] }): void
// 读清单、补充与样式表，做下面的核对，写 <desktopDir>/out/licenses/THIRD-PARTY-LICENSES.txt；不过就抛错并点名。
// 命令行入口：desktopDir 是脚本的上一级，平台取 process，tree 来自本机 pnpm；抛错时删旧汇总、原因进 stderr、退出码 1

// third-party/supplement.json 是 Supplement[]；全文放 third-party/texts/，SPDX 标准全文放 third-party/spdx/<id>.txt
type Supplement = { kind: 'inlined' | 'css' | 'font' | 'native' | 'electron'; name: string
  version?: string // css、font 不写，读装好的包
  license: string; approvedBy?: string // license 不在 ALLOWED_LICENSES 时必填，写批准它的决定
  host?: string // inlined、native、electron 必填：宿主 名@版本
  platforms?: string[] // 'macOS arm64' | 'Linux x64'；不写 = 哪个平台都有
  text?: string; see?: Where // 指向包里已有的文件
  where?: Where // 写了就代替按 kind 推出的「在包里哪儿」
  source?: string } // 上游源码位置；native 必填
type Where = string | { darwin: string; linux: string } // 相对资源目录；<arch> 换成这次的架构；别的系统取 linux 的
```

实现位置：apps/desktop/packaging/third-party-licenses.mjs → run

**`run` 的核对**：补充条目先按 platforms 筛：发布平台（macOS arm64、Linux x64）留不写 platforms 的与写了本平台的，别的平台只留不写 platforms 的；下面各条与输出都只看留下的。

- ① 三份清单与随包依赖都过 `chooseLicense`。
- ② 内联：三份 modules.json 列的文件与每个随包依赖目录里的文件交给 `findInlined`；找到的不在清单里、也不是补充的 inlined 条目 → 错；补充的 inlined 条目没找到、或找到它的宿主不是条目写的 host → 错。
- ③ 样式表：`apps/desktop/src/**/*.css` 去掉注释后，`@import` 与 `url()` 里的裸包名（不以 `.`、`/`、`#`、`<协议>:` 开头；取第一段，`@` 开头取两段）要正好等于补充里 css、font 条目的名字，且条目的 license 等于装好的包 package.json 的。
- ④ 补充每条：license 按 `chooseLicense` 判，选不出允许清单里的一支就要有 approvedBy；host 的版本等于这次随包依赖、清单或装好的 electron 里的；text 文件在；font 只用 see。
- ⑤ 只在发布平台：随包依赖里带 `.node` 的包，都是某条本平台 native 条目的宿主。

**汇总的格式**：UTF-8，无 BOM，只用 `\n`、末尾一个换行，没有日期时间、没有本机绝对路径。首行 `Third-party software in Tenon <版本> for <平台>`，不发布的平台后加 ` (not a release target)`；接固定的几行英文说明，再是 `== Index ==`、`== Texts ==` 两段。

索引每行 `<名>@<版本> | <在用的许可证> | <在包里哪儿> | <全文>`，native 再加 ` | source <位置>`：`<全文>` 是 `text <N>`、有 NOTICE 时 `text <N>, notice <M>`，或 `see <路径>`；「在包里哪儿」按 `bundled`、`node_modules`、`inlined in <宿主>`、`css`、`font`、`native in <宿主>`、`electron` 的次序用 `, ` 连，补充写了 where 的用它；行按 `<名>@<版本>` 码点序。electron 类三条：`electron@<版本>` MIT、`chromium@electron-<版本>` `LicenseRef-Chromium`（本体与它带的第三方代码）、`ffmpeg@electron-<版本>` LGPL-2.1-or-later，see 那两个文件（Mac `LICENSE.electron.txt`、`LICENSES.chromium.html`；Linux 前加 `../`）。

全文每份以 `-- text <N> --` 开头、份间一个空行，N 从 1 起按首次出现编号；换行统一、去掉行尾空白与首尾空行后相同的只放一份。包里没有 LICENSE（`LICENSE`、`LICENCE`、`COPYING`，可带 `.md`、`.txt`，不分大小写）的，用 `spdx/<id>.txt`，前一行 `Generated from the SPDX text of <id>. Copyright holder: <author 或 the <名> authors (<repository>)>`。

## 一直要成立的规矩

1. 允许清单与判法只在 `license-policy.mjs`，插件与生成脚本都用它的导出（由测试守）。
2. 包里的汇总和同一 runner 上这次构建的 `out/licenses/` 那份逐字节相同；`out/` 由 .gitignore 挡、不进仓库（由冒烟守）。
3. 生成与核对不联网，只读本机装好的包、仓库里的文件和本机 `pnpm list` 的输出（没自动化，靠评审）。
4. 字体条目只指向 `licenses/OFL-1.1.txt`，不带字体包自带的 LICENSE（NOTICE 的要求；由测试守）。
5. 工具收来的部分（打进 JS 的、随包拷的、内联的）不在用 GPL、AGPL、LGPL 一族，允许清单里也没有这一族（由测试守）。随包的 LGPL 组件在补充里点名：glibc 附全文与源码位置，FFmpeg 指向 Chromium 的许可文件；Electron 与 Chromium 里其余第三方代码只靠那两份文件交代（由测试与冒烟守）。
6. 往允许清单加许可证：MIT、BSD、ISC、Apache 一类宽松的，agent 可在 PR 里加，在那一项旁记一行注释（日期 · 哪个依赖带进来 · PR 号）；GPL、LGPL、MPL 这类有传染或额外义务的，以及自定义、认不出的，要 owner 点名批准（没自动化，靠评审；出处 D6）。

## 对 packaging 的增补

§安装包怎么打：许可证一条之后加：顶层 `extraResources` 加 `out/licenses/THIRD-PARTY-LICENSES.txt` → `licenses/THIRD-PARTY-LICENSES.txt`；`files` 加 `!out/licenses/**`；desktop 的 `build` 脚本是 `electron-vite build && node packaging/third-party-licenses.mjs`。helper 两条照原文。

§已知限制与代价：「包里没有第三方依赖的许可证汇总」一句由本 spec 了结。

## 验收标准

冒烟照现有包冒烟的做法：`PACKAGE_SMOKE_DIR` 里的包，Mac 用 ditto 解开、资源目录 `Tenon.app/Contents/Resources`，Linux 用 apt 装、资源目录 `/opt/Tenon/resources`；asar 按现有读头的办法读。

1. 资源目录里有 `licenses/THIRD-PARTY-LICENSES.txt`，与同一 runner 上 `apps/desktop/out/licenses/` 的那份逐字节相同；UTF-8、无 BOM、无 `\r`；首行 `Third-party software in Tenon <desktop 的版本> for macOS arm64`（Linux 包 `Linux x64`）；app.asar 里没有 `out/licenses/` 下的条目（平台：macOS、Linux）。
2. app.asar 与 app.asar.unpacked 里，任一层 `node_modules/` 直下的 `<名>/package.json` 与 `@作用域/<名>/package.json`（包内子目录里的不算，private 的除外）读出的 `名@版本`，和同一 runner 上三份 `<target>.json` 的每个 `名@版本`，在索引里都正好一行（平台：macOS、Linux）。
3. 「在包里哪儿」只有 `bundled`、`node_modules`、`inlined in …` 的行，在用的许可证都不属 GPL 一族（去掉 `(declared: …)` 后没有以 `GPL-`、`AGPL-`、`LGPL-` 开头的 id）；全索引属这一族的正好两行：`glibc@…` LGPL-2.1-or-later、带 source，`ffmpeg@electron-<版本>` LGPL-2.1-or-later、see `LICENSES.chromium.html`；node-forge 那行是 `BSD-3-Clause (declared: (BSD-3-Clause OR GPL-2.0))`（平台：macOS、Linux）。
4. 两份 Electron 许可文件（Mac 在资源目录，Linux 在 `/opt/Tenon/`）在且非空；FFmpeg 库在（Mac `Tenon.app/Contents/Frameworks/Electron Framework.framework/Versions/A/Libraries/libffmpeg.dylib`，Linux `/opt/Tenon/libffmpeg.so`）；electron、chromium、ffmpeg 三行的 see 按资源目录解析后正是那两份文件（平台：macOS、Linux）。
5. `renderSummary`（夹具）：每个 `名@版本` 正好一行、码点序，两处都有的写 `bundled, node_modules`；相同全文只一份；有 NOTICE 的写 `text <N>, notice <M>`；输入换顺序输出逐字节相同、不含输入里的路径前缀；没有 LICENSE 的用 SPDX 全文、前一行照格式写（author 是对象取 name）；许可证不过 `chooseLicense` 的抛错并点名。
6. `collectExternals`（夹具）：只收从根沿 dependencies、optionalDependencies 到得了的；只作为 peer 出现的、private 的不收；同名不同版本各一条。
7. `findInlined`（夹具）认出 `ajv@8.18.0`、带 peer 后缀的 `ajv-formats@3.0.1`、作用域的 `@cfworker/json-schema@4.1.1` 及其宿主，`.d.ts`、`.map` 里的不算；`run`（夹具）：找到的内联包不在清单也不在补充、补充的 inlined 条目没找到、或找到它的宿主不是条目写的 host → 抛错点名。真依赖：对装好的 `@modelcontextprotocol/client@2.3.1` 的 dist 跑出那 6 个加 `@cfworker/json-schema@4.1.1`；真补充的 inlined 条目正好那 6 个、宿主都是它。
8. 三个构建都挂着 `licensePlugin`、只在 build 时启用；夹具上的最小构建打进 GPL-3.0-only 或没写许可证的假包时失败、错误里有它的名字；MIT 的照常过，并写出 `<target>.json` 与 `<target>.modules.json`。
9. `apps/desktop/electron-builder.yml` 顶层 extraResources 有 `out/licenses/THIRD-PARTY-LICENSES.txt` → `licenses/THIRD-PARTY-LICENSES.txt`，`files` 有 `!out/licenses/**`；desktop 的 `build` 脚本逐字是 `electron-vite build && node packaging/third-party-licenses.mjs`，devDependencies 里 `rollup-plugin-license` 是 `3.7.2`。
10. 真补充：text 文件都在、非空；有 glibc（不分平台、host `@anthropic-ai/sandbox-runtime@0.0.79`、where `sandbox/seccomp/<arch>/apply-seccomp`、有 source）、`sqlite@3.53.4`（host better-sqlite3）、两个平台的钥匙串 Rust 库、electron、chromium、ffmpeg 与三个字体包；font 条目只有 `see: 'licenses/OFL-1.1.txt'`。
11. desktop 版本 0.1.1；`apps/desktop/packaging/release-notes.md` 不再有 `does not yet carry a summary`，写着汇总在两个平台上的路径；仓库根 NOTICE 有一句指向 `licenses/THIRD-PARTY-LICENSES.txt`，第二行仍以 `Copyright` 开头。
12. 推 v0.1.1 后草稿照 packaging 验收 8 建好；你下载两个包打开汇总翻一遍：版本与平台对，索引对得上全文，有 glibc 与 FFmpeg 两行（人工）。
13. 样式表（`run` 夹具）：`@import 'foo-css'` 而补充没有它、补充的 css 条目没被引用、或条目的 license 和装好的包的不同 → 抛错点名；注释里的不算。真仓库：扫出 tailwindcss、tw-animate-css、shadcn 与三个 `@fontsource-variable` 包，正好是真补充的 css、font 条目。
14. 补充的许可（夹具）：license 按 `chooseLicense` 选不出清单里的一支又没有 approvedBy → 抛错点名。真补充里不在清单的都有 approvedBy：glibc 是 `third-party-licenses D4`，chromium 是 `third-party-licenses D3`，ffmpeg 是 `third-party-licenses D7`，sqlite 是 `third-party-licenses D8`，字体是 `packaging §安装包怎么打`。ALLOWED_LICENSES 含起始 6 个，没有 GPL 一族，也没有 `blessing`。
15. 规矩 1：`chooseLicense` 按「接口」判（夹具含 OR 两支都过取左、AND、WITH、UNLICENSED）；`electron.vite.config.ts` 与 `packaging/*.mjs` 里，等于 ALLOWED_LICENSES 某项的引号字面量只出现在 `license-policy.mjs` 的 ALLOWED_LICENSES 里，各一次。
16. 宿主版本（`run` 夹具）：inlined、native 或 electron 条目的 host 版本和装的不同 → 抛错，写出两个版本。
17. 平台（`run` 夹具，补充里有一条只属于 macOS arm64、宿主没装的 native 条目）：linux x64、linux arm64、win32 x64 时都照常写出汇总、那条不在，后两者首行以 `(not a release target)` 结尾、electron 三行的 see 取 linux 的；darwin arm64 时有带 `.node` 的随包依赖不是本平台 native 条目的宿主 → 抛错点名。

## 开放问题

1. 真包 asar 的 node_modules 是否正好是 `collectExternals` 收的（typescript、`node-addon-api`），Linux 上两份 Electron 许可文件与 `libffmpeg.so` 是否在 `/opt/Tenon/`：第一次 CI 打包时由验收 2、4 的冒烟定；对不上照真包改并记修订。
2. apply-seccomp 里 glibc 的版本：推定是 Ubuntu 24.04 的 2.39，实现前在二进制里核；核不出就写推定值并在 source 旁注明。
3. 钥匙串模块两个平台的 `.node` 链了哪些 Rust crate：实现前按上游 2.1.0 标签的 Cargo.lock 列；有清单外的许可证（例如 libdbus 的 `AFL-2.1 OR GPL-2.0-or-later`）就停下出卡；多到逐个抄版权行不现实时，只列名字、版本、许可证与每种许可证一份全文，写进已知限制并告诉 owner。

## 修订记录

从 ready 起每次改动记一行：日期 · 哪一节 · 为什么 · 相关的提交号或 PR 号。
