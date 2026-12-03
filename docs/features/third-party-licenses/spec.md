# 第三方许可证汇总

Status: draft
Tier: standard — 改包里装什么和怎么构建（打包配置、build 脚本、一个构建期依赖），owner 定（D1）；Mac 包的 apply-seccomp 这一版不动（D5），不碰沙箱
Changes: packaging §安装包怎么打（增补：第三方许可证汇总）；packaging §已知限制与代价（增补：汇总一句了结）

## 给你看的一页

做什么：两个安装包各带一份第三方许可证汇总，列出包里每个别人写的组件和它的许可证全文；构建时碰到许可证不在允许清单里的依赖就失败。发 0.1.1，清掉「挡上线」那一条。

```
pnpm build
  ├─ main / preload / renderer 三个构建各挂许可证插件 ──► 三份清单（打进 JS 的依赖）
  │     许可证不在允许清单里、或没写许可证 → 构建失败
  └─ 生成脚本：三份清单 + 随包原样拷进去的依赖 + 手写补充（插件看不见的）
        → out/licenses/THIRD-PARTY-LICENSES.txt（按名字排序，相同全文只放一份）
electron-builder 打包 ──► 资源目录 licenses/THIRD-PARTY-LICENSES.txt
冒烟：文件在；依赖都列全了；没有 GPL 一族（glibc 除外）；Electron 的两份许可文件在
```

例子：你推 v0.1.1，打开草稿里 Mac 包的 `Tenon.app/Contents/Resources/licenses/THIRD-PARTY-LICENSES.txt`：第一行 `Third-party software in Tenon 0.1.1 for macOS arm64`，下面约 170 行索引（名字@版本、许可证、在包里哪儿、第几份全文；node-forge 那行写选用 BSD-3-Clause），再往下七十来份全文。两个包都有一行 glibc（在 apply-seccomp 里）：LGPL-2.1-or-later 和上游源码在哪。

不做：法律意见；SBOM 文件；应用里的「开源许可」窗口；改 Tenon 自己的许可证；Windows 包；动 v0.1.0 那个 tag。

代价和已知限制：别的依赖把第三方代码打进自己的文件又不留标记时，会漏；原生二进制里有什么（SQLite、钥匙串模块的 Rust 库、glibc）是手抄的，升这几个依赖要重核。够不够法律要求没人核过（glibc 只附 LGPL 全文和源码位置；没有许可证文件的包用标准文本补）。多一个构建期依赖（带 lodash、moment 等 8 个直接依赖），本地跑打包配置的测试前要先 `pnpm build`。两个包的汇总不完全一样（原生模块各平台不同）。Mac 包继续带着用不上的 Linux 程序 apply-seccomp，它的 LGPL 义务和 Linux 包一样靠汇总满足；拿掉它要改沙箱启动检查，进了「以后再说」。清单外的许可证一进来构建就红：宽松的 agent 加一行，其余等你点名。v0.1.0 的草稿由你删掉、不发布；那个 tag 留着，它的包没有汇总。

要你定的：6 张卡，你 2026-12-04 都选了推荐项。glibc 那张卡我说「Mac 用不到」，说错了：启动检查按 CPU 架构查这个文件，Mac 包拿掉它沙箱就不可用；按更正后的事实重问一次，你选这一版先不拿（D4、D5）。谁能往允许清单加许可证也定了（D6）。选错难退的 1 张：tag 推出去收不回（D2）。agent 自定 17 项，写在决策记录里，你不推翻就算认了。

怎么算做完：
1. 你翻装好的包 → 资源目录里有 `licenses/THIRD-PARTY-LICENSES.txt`，开头写着版本和平台（验收 1、12）
2. 包里原样拷进去的依赖、打进 JS 的依赖，在索引里都有一行（验收 2、6）
3. 没有在用 GPL 一族的组件；node-forge 写明选用 BSD-3-Clause；只有两个包都带的 apply-seccomp 里的 glibc 是 LGPL，附全文和源码位置（验收 3、10）
4. Electron 与 Chromium 的许可文件在包里（验收 4）
5. 一个依赖换成 GPL 或没写许可证 → `pnpm build` 失败、点名是哪个包（验收 5、8）
6. 同样的输入出同样的字节（验收 5）
7. 有依赖把别的包内联进自己的文件、补充里没登记 → 构建失败（验收 7）
8. 版本是 0.1.1，发布说明和 NOTICE 指向汇总（验收 9、11）

## 外部依据

出自调研笔记（私有，2026-12-04），括号里是核法；没核的标「未核」。

- 三个 electron-vite 构建把 desktop `dependencies` 以外的都打进 JS，共 155 个 `名@版本`；原样拷进 app.asar 的本机 20 个；另 6 个被 `@modelcontextprotocol/client` 2.3.1 预先打进它的 dist（ajv 8.18.0、ajv-formats 3.0.1、fast-uri 3.1.0、fast-deep-equal 3.1.3、json-schema-traverse 1.0.0、content-type 1.0.5），只能靠 `//#region ../../node_modules/.pnpm/<名>@<版本>/` 标记认出（临时构建读 sourcemap；扫依赖文件）。`pnpm licenses list` 加不加 `--prod` 都对不上（对算）。
- rollup-plugin-license 3.7.2（MIT）在三个构建里列出的正好是那 155 个，要开 `multipleVersions`，有 `allow`、`failOnViolation`、`failOnUnlicensed`；看不见随包拷的、内联的、只经 CSS 引入的（tailwindcss、tw-animate-css、shadcn）、字体与原生代码（读 `scanDependency`，实跑）。
- electron-builder 26.18.0 在 apps/desktop 跑 `pnpm list --prod --json --depth Infinity`，只走各包声明的 `dependencies`、`optionalDependencies`（读 `PnpmNodeModulesCollector`）；i18next 的 peer typescript 进不进 asar 未核。`retainElectronLicenseFiles` 在 macOS 留下 `Contents/Resources/LICENSE.electron.txt` 与 `LICENSES.chromium.html`，Linux 留在 `/opt/Tenon/`（读源码；真包未核）。
- 随包 174 个 npm 组件：MIT 156、Apache-2.0 10、BSD-3-Clause 3、ISC 2、BSD-2-Clause 1、Unlicense 1，node-forge 1.4.0 是 `(BSD-3-Clause OR GPL-2.0)`、可任选；没有 AGPL、只许 GPL、MPL。7 个没有 LICENSE 文件（`@cfworker/json-schema`、`standardwebhooks`、`use-composed-ref`、`@napi-rs/keyring-darwin-arm64` 与 3 个内联版本）（`pnpm licenses list --json -r`，读包目录）。
- `apply-seccomp`（x64、arm64）是静态链接 glibc 的 ELF，Ubuntu 24.04、GCC 13.3.0 编的，没见 libseccomp 的符号文字；glibc 版本、libseccomp 链没链未核（`file`、`strings`）。srt 0.0.79 只在 Linux 上查它（`sandbox-manager.js` 的 `checkDependenciesCommon`）；Tenon 的 `sandbox-posture.ts` 的 `startup` 按 CPU 架构（x64、arm64）查、不分系统，缺了记 `unavailable`，所以 Mac 包不能直接拿掉它（packaging E3；读源码）。
- better-sqlite3 13.0.3 内嵌 SQLite 3.53.4（overview §技术栈）；`@napi-rs/keyring` 的 `.node` 链了哪些 Rust crate 未核。

## 接口

只写新增与改动的部分。

```ts
// apps/desktop/packaging/license-policy.mjs —— 允许清单只在这里定义
export const ALLOWED_LICENSES: readonly string[] // 'Apache-2.0' 'BSD-2-Clause' 'BSD-3-Clause' 'ISC' 'MIT' 'Unlicense'
export function licensePlugin(target: 'main' | 'preload' | 'renderer'): import('vite').Plugin
// rollup-plugin-license，只在 build 时启用；multipleVersions，不收 private 包，allow 取上面的清单，
// failOnViolation、failOnUnlicensed 都开；写 out/licenses/<target>.json：[{ name, version, license, licenseText, noticeText }]

// apps/desktop/packaging/third-party-licenses.mjs —— desktop 的 build 脚本在 electron-vite build 之后跑它
export function collectExternals(prodTree: unknown, readPackageJson: (dir: string) => unknown): PackageRef[]
// prodTree 是 apps/desktop 里 `pnpm list --prod --json --depth Infinity` 的输出
export function findInlined(files: Iterable<{ readonly path: string; readonly text: string }>): Set<string>
export function renderSummary(input: SummaryInput): string
// SummaryInput：版本、平台与架构、三份清单、collectExternals 的结果、补充、找到的内联集合、读文件的函数
// （读不到回 null）。违规时抛错，message 点名 名@版本 与原因。命令行入口写 out/licenses/THIRD-PARTY-LICENSES.txt；
// 缺清单或任何违规：原因打到 stderr、退出码 1、不写文件
```

实现位置：apps/desktop/packaging/third-party-licenses.mjs → renderSummary

**汇总的格式**：UTF-8，`\n` 换行、末尾一个换行，没有日期时间、没有本机绝对路径。第一行 `Third-party software in Tenon <版本> for <macOS arm64 | Linux x64>`，接几行英文说明 Tenon、字体、Electron 与 Chromium 的许可文本在哪。`== Index ==` 下每个组件一行 `<名>@<版本> | <在用的许可证> | <在包里哪儿> | text <N>`：OR 写成 `<选用的那一支> (declared: <原表达式>)`；全文在包里别的文件时末段写 `see <路径>`；「在包里哪儿」取 `bundled`、`node_modules`、`inlined in <名>@<版本>`、`css`、`font`、`native in <名>@<版本>`、`apply-seccomp`、`electron`，几处用 `, ` 连；按 `<名>@<版本>` 码点序。`== Texts ==` 下每份全文以 `-- text <N> --` 开头；换行统一、去掉行尾空白与首尾空行后相同的只放一份，按索引里首次出现编号。

**手写补充**：`apps/desktop/packaging/third-party/supplement.json`，全文放同目录 `texts/`。`css`、`font` 只写名字，版本与全文由脚本从装好的包读，`font` 一律指向 `licenses/OFL-1.1.txt`；`inlined` 写名、版本、许可证、在哪个包里、全文文件；`native` 再加上游源码位置，只在一个平台的写明平台；`electron` 两条，指向 electron-builder 留下的两个文件。


## 一直要成立的规矩

- 允许清单只在 `license-policy.mjs` 定义，插件与生成脚本用同一个导出（由测试守）。
- 包里的汇总是那个平台的 runner 这次构建生成的，不提交进仓库（`out/` 由 .gitignore 挡；对得上由冒烟守）。
- 生成与核对不联网，只读本机装好的包与仓库里的文件（没自动化，靠评审）。
- 字体条目只指向 `licenses/OFL-1.1.txt`，不带字体包自带的 LICENSE（NOTICE 的要求；由测试守）。
- 在用许可证属 GPL、AGPL、LGPL 一族的，只能是 D4 批过的 glibc 一条（由测试与冒烟守）。
- 往允许清单加许可证（D6）：MIT、BSD、ISC、Apache 一类宽松的（如 0BSD、Zlib、CC0-1.0），agent 可以在 PR 里加，在 `license-policy.mjs` 那一项旁记一行注释（日期 · 哪个依赖带进来 · PR 号）；GPL、LGPL、MPL 这类有传染或额外义务的，以及自定义、认不出的许可证，要 owner 点名批准才加（没自动化，靠评审）。

## 对 packaging 的增补

§安装包怎么打：许可证一条之后加：`apps/desktop/out/licenses/THIRD-PARTY-LICENSES.txt` 随两个平台的 `extraResources` 落在资源目录的 `licenses/THIRD-PARTY-LICENSES.txt`；`files` 加 `!out/licenses/**`；desktop 的 `build` 脚本是 `electron-vite build && node packaging/third-party-licenses.mjs`。helper 两条照原文（D5）。

§已知限制与代价：「包里没有第三方依赖的许可证汇总」一句由本 spec 了结。

## 验收标准

1. 两个包的资源目录里都有 `licenses/THIRD-PARTY-LICENSES.txt`：UTF-8、非空，第一行是 `Third-party software in Tenon <apps/desktop/package.json 的版本> for macOS arm64`（Linux 包是 `Linux x64`）；app.asar 里没有 `out/licenses/` 下的文件（平台：macOS、Linux）。
2. app.asar 与 app.asar.unpacked 里每个 `node_modules/<名>/package.json`（含 `@作用域/名` 与任意层嵌套）读出的 `名@版本`，以及这次构建的 `apps/desktop/out/licenses/{main,preload,renderer}.json` 里的每个 `名@版本`，在包里汇总的索引里都正好一行（平台：macOS、Linux）。
3. 包里汇总的索引没有一行在用 GPL、AGPL、LGPL 一族；例外只有两个包里在 `apply-seccomp` 的 glibc 一行：LGPL-2.1-or-later，全文是 LGPL 2.1，写着上游源码位置。node-forge 那行是 `BSD-3-Clause (declared: (BSD-3-Clause OR GPL-2.0))`（平台：macOS、Linux）。
4. macOS 的 `Tenon.app/Contents/Resources/LICENSE.electron.txt`、`LICENSES.chromium.html`，Linux 的 `/opt/Tenon/LICENSE.electron.txt`、`/opt/Tenon/LICENSES.chromium.html` 都在、非空；索引里 electron 一行指向前者，Chromium 一行指向后者（平台：macOS、Linux）。
5. `renderSummary`（夹具）：每个 `名@版本` 正好一行、码点序，既打进 JS 又在 node_modules 的一行两处都写；相同全文只一份；输入换顺序，输出逐字节相同，且不含输入里的路径前缀；许可证不在清单、没写许可证、OR 两支都不在清单的抛错并点名，OR 有一支在的记那一支；包目录没有 LICENSE 的用 SPDX 标准全文，前一行写明是生成的、版权人取 package.json 的 author（没有就写 `the <名> authors` 加仓库地址）；Tenon 自己的 workspace 包不进汇总。
6. `collectExternals`（夹具）：只收从 desktop 的 dependencies 起、经声明的 dependencies 与 optionalDependencies 到得了的包；只作为 peer 装上的（如 i18next 的 typescript）不收；同名不同版本各算一个。
7. `findInlined`（夹具）从 `//#region ../../node_modules/.pnpm/<名>@<版本>/…` 读出 `名@版本`；命令行入口在打进包的依赖里找到不在补充里的内联包，或补充的 `inlined` 条目哪儿都找不到时，退出码 1 并点名；今天的依赖上 `pnpm build` 成功，补充列着「外部依据」那 6 个，各标在 `@modelcontextprotocol/client@2.3.1` 里。
8. 三个构建都挂着许可证插件、只在 build 时启用；夹具上的最小构建打进 GPL-3.0-only 或没写许可证的假包时失败、错误里有它的名字，MIT 的照常过。
9. 两个平台的 extraResources 都有一条从 `out/licenses/THIRD-PARTY-LICENSES.txt` 到 `licenses/THIRD-PARTY-LICENSES.txt`；`files` 有 `!out/licenses/**`；desktop 的 `build` 脚本逐字是 `electron-vite build && node packaging/third-party-licenses.mjs`；devDependencies 里 `rollup-plugin-license` 精确钉 3.7.2。
10. 补充里每条都有全文文件或指向包里已有的文件，文件都在；有 glibc（两个平台）、SQLite、钥匙串模块的 Rust 库、Electron、Chromium 与三套字体的条目；字体条目指向 `licenses/OFL-1.1.txt`，补充目录里没有字体包的 LICENSE。
11. `apps/desktop/package.json` 的版本是 0.1.1；发布说明模板不再说包里没有汇总，改写它在两个平台上的路径；NOTICE 有一句指向 `licenses/THIRD-PARTY-LICENSES.txt`，第二行仍是版权行。
12. 推 v0.1.1 后草稿照 packaging 验收 8 建好；你下载两个包打开汇总翻一遍：版本与平台对，索引对得上全文，两个包都有 glibc 一条和源码位置（人工）。

## 开放问题

1. 真包 asar 里的 node_modules 是否正好等于 `collectExternals` 收的（typescript、`node-addon-api`），Linux 上两份 Electron 许可文件是否在 `/opt/Tenon/`：第一次 CI 打包时由验收 2、4 的冒烟定；对不上就照真包改 `collectExternals` 或补一条 extraResources，记一行修订。
2. apply-seccomp 里 glibc 的版本、libseccomp 链没链：实现前读 sandbox-runtime 0.0.79 的构建脚本与二进制定；链了就照 glibc 加一条，D4 的做法照不照搬问 owner。
3. 钥匙串模块两个平台的 `.node` 链了哪些 Rust crate：实现前按上游 2.1.0 标签的 Cargo.lock 列；有清单外的许可证（例如 libdbus 的 `AFL-2.1 OR GPL-2.0-or-later`）就停下出卡；多到逐个抄版权行不现实时，只列名字、版本、许可证与每种许可证一份全文，写进已知限制并告诉 owner。

## 修订记录

从 ready 起每次改动记一行：日期 · 哪一节 · 为什么 · 相关的提交号或 PR 号。
