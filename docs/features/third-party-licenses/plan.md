# third-party-licenses · plan

## 当前 / 需要你

当前：spec 是 ready。第 1–8 步做完：两个平台的打包冒烟在 f177931 上过了，实现评审第 1 轮不通过（2 major，已修）、第 2 轮（审 6d75c2c）通过，记在 log.md。下一步：ci-ok 绿后 owner 点名合并 PR #117，再推 v0.1.1 tag（第 9 步）。
需要你：ci-ok 绿后说一句合 #117；合并后推 `v0.1.1` tag；发布之前删掉 v0.1.0 的草稿。

## 步骤

- [ ] 1. 改 ready 之前
  - [x] 1.1 owner 定了 D5（C，这一版先不拿）、D6（A），spec、页头与总参考已按结果改；spec-check 已跑。
  - [x] 1.2 可测性试译（审 460565b）：清单逐条处置，记在 log.md 的「可测性试译」。
  - [x] 1.3 第 1 轮评审（审 460565b，不通过：1 blocker、4 major、6 建议）：全部按 lead 的方向改进 spec，记在 log.md。
  - [x] 1.4 第 2 轮评审（审 e04a09b，不通过：5 major、4 建议）：两条交 owner，定为 D7（FFmpeg 照常发、汇总点名）与 D8（只批 SQLite 这一条，`blessing` 不进允许清单）；其余照改，记 log.md。
  - [x] 1.5 第 3 轮评审（审 679fa94，通过：2 条建议，已修 c82e624），记在 log.md。
  - [x] 1.6 owner 批 ready（2026-12-04）。
- [x] 2. 动手前核实（不起 Electron、不打包；结果写进本目录的 evidence.md，原始输出进私有笔记）
  - [x] 2.1 apply-seccomp 里 glibc 的版本（读二进制；推定 2.39，spec 开放问题 2）。libseccomp 已由 `vendor/seccomp/build.ts` 定：不链。结果：2.39，见 evidence.md 2.1。
  - [x] 2.2 钥匙串模块两个平台 `.node` 链的 Rust crate 与许可证（上游 2.1.0 标签的 Cargo.lock）。有允许清单外的：停下出卡；太多：照 spec 开放问题 3 的退路，告诉 owner。结果：上游标签没有 Cargo.lock，改读二进制里的库路径加 crates.io 索引解依赖图；Rust 库都是宽松许可证，清单外只有 Linux 的静态 libdbus（`AFL-2.1 OR GPL-2.0-or-later`），见 evidence.md 2.2；owner 定为 D9、D10，spec 已修订。
  - [x] 2.3 六个内联包在那个版本的许可证全文取自哪里（各自上游仓库的标签），记来源。结果：六份都取到，fast-uri 要用 3.1.0 标签的文本、不能读装好的 3.1.8，见 evidence.md 2.3。
- [x] 3. 测试作者先提交：新上下文，只读 spec 与本 plan，按验收 1–11、13–17 写用例（名字带 `third-party-licenses 验收 N`）：打包配置与构建脚本、`chooseLicense`、`renderSummary`、`collectExternals`、`findInlined` 与 `run` 的夹具用例、插件的最小构建、真补充与真依赖、样式表、版本、NOTICE、发布说明；冒烟里加验收 1–4 的断言（asar 里读文件的支撑代码留给实现者）。预计不改弱已有用例；真要改，各记一行 `测试改动：` 进 log.md。单元用例在现有代码上要红；log.md 记 `测试作者提交：<提交号>`。结果：af170a5，记在 log.md「测试作者」；改了一条已有用例（packaging-config 里 extraResources 来源要存在那条，跳过生成的汇总）。
- [x] 4. 实现（不改测试作者的断言）
  - [x] 4.1 `rollup-plugin-license` 3.7.2 精确钉进 desktop devDependencies；新依赖带构建脚本时只往 `pnpm-workspace.yaml` 的 `ignoredBuiltDependencies` 追加；`license-policy.mjs`（清单、`chooseLicense`、`licensePlugin`）；`electron.vite.config.ts` 三个构建挂插件。
  - [x] 4.2 `third-party-licenses.mjs`（`run` 与命令行入口）与 `third-party/` 下的补充、`texts/`、`spdx/`；desktop 的 `build` 脚本接上它。
  - [x] 4.3 `electron-builder.yml`：顶层 extraResources 加汇总、`files` 加 `!out/licenses/**`；helper 两条不动（D5）。
  - [x] 4.4 版本改 0.1.1；`release-notes.md` 的最后一条；NOTICE 加一句。
  - [x] 4.5 冒烟的支撑代码（从 app.asar 读 `node_modules/**/package.json`，照现有读 asar 头的办法）。
- [x] 5. 文档同步（同一个 PR）：overview 技术栈表加 rollup-plugin-license 一行（3.7.2、devDependency、为什么、在本 spec 定）；`SECURITY.md` 不改（汇总不改变保护范围）；packaging 页头的 `Changed by` 已在起草的提交里加，核对与本 spec 的 `Changes` 成对。
- [x] 6. 本地检查：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm build`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`。不起 Electron、不打包。
- [x] 7. CI 打包（PR 改了 `apps/desktop/package.json` 等，release 工作流自动在 PR 上打包冒烟）：两个平台冒烟过；顺带回答 spec 开放问题 1（asar 实际内容、Linux 上 Electron 许可文件与 `libffmpeg.so` 的路径），对不上照开放问题 1 改并记修订。这份预计不改 `release.yml`；万一要改，它是门禁文件：推送由 owner 做，PR 只在 owner 点名后合并，不开自动合并。
- [x] 8. 新上下文独立评审（对照 spec、看补充是否漏项、看测试能不能被假实现骗过），带证据的问题按细则 8 处置，记 log.md。
- [ ] 9. owner 推 `v0.1.1` tag：只在合并后的提交上、第 7 步两个平台冒烟都绿之后推（tag 收不回，红了只能发 0.1.2）；CI 建草稿；owner 删掉 v0.1.0 的草稿（tag 留着）。把这次运行的运行号与两个构建 job 冒烟通过的用例名记进 log.md（冒烟在平时的 CI 里只被跳过，改 implemented 时 trace 以它为准）。
- [ ] 10. 对照验收逐条核对；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」（「从 Mac 包拿掉 apply-seccomp」起草时已登记）；总参考「以后再说」里挡上线那一行删掉，阶段表这一行的状态跟着改。
- [ ] 11. 清理：核实用的临时文件与分支不留在仓库里。
- [ ] 12. 准备走查：场景是草稿页、下载两个包、打开汇总（验收 12）；lead 先在 CI 产物上自己走一遍，不在 owner 的 Mac 上起应用。
- [ ] 13. owner 验收 → 改 Status

## 交接

2026-12-04：评审 r1 处置做完，没推送。每条都先红后绿：1 collectExternals 漏掉 pnpm 去重占位后面的子树（真树 17 个，应为 20）：红 d21484a，修 4a84d94；2 run 读随包依赖 LICENSE、NOTICE 没测试：补测试 a555634（含 font 只用 see 与 modules 长度 0 过滤两条）；命令行删旧汇总：00ef7cb；Rust 标准库一组补进两份 crates：红 4190e59，修 944ceae；汇总表头改一句 b4d463b。
本地结果：format、lint、typecheck、`pnpm build` 绿；汇总 221 行索引（原 213，加 8 条 Rust 标准库）、91 份全文、随包依赖 20 个、打进 JS 的依赖 155 个；整仓 vitest 6469 过、150 跳过，同样 6 条沙箱里的红（stop-tree 4、file-bridge-fs 1、snapshot-git 1），沙箱外全绿，与本改动无关；`spec-check` 的拦都是 review 一类：r1 结论不通过、审过之后又有提交；要第 2 轮评审（新上下文，审最后一个提交）通过才解开，别的检查没有拦。
测试改动：无（没有改测试作者的断言；support 里给 `PnpmNodeShape` 加了 `deduped` 两个字段）。
第 7 步要做的：lead 推分支，看两个平台冒烟（4 条）、核对开放问题 1；`readAsarFile` 与 Linux 汇总里 `../LICENSE.electron.txt` 路径只在 CI 上能验。

## Open

1. spec 开放问题 1 由第 7 步的 CI 打包定；2 已定（glibc 2.39）；3 已定（D9、D10）。
2. 已定，不改：libdbus 的 host 留在 `@napi-rs/keyring@2.1.0` 加手写 where；想挂平台包要改测试作者的「每个平台包宿主下正好一条 native 条目」那条断言，spec 两种写法都允许，汇总里这一行今天是对的。
3. 已定：Rust 标准库一组按 D10 的写法补进两份 crates（944ceae），compiler_builtins 二进制里没有证据，没列。
4. 已关：glibc 的 `source` 网址评审核过，页面列着 noble 的 2.39 系列。
5. lead 定：不改，进总参考「以后再说」（评审第 2 轮复核为建议级）。原情况：`findInlined` 只认 `.pnpm/<目录>/node_modules/<名>/` 这一种标记布局（spec 接口只写了它），`intl-messageformat.iife.js` 里还有 `.aspect_rules_js` 布局的标记，被静默跳过；今天这三个 @formatjs 包本来就有行，不缺条目。要不要加警告或报错是新行为，要 owner 点头，或写进已知限制。
6. modules.json 的长度 0 过滤在 Rollup 4 里碰不到（`chunk.modules` 不列长度 0 的模块），留着当防御，用手造的 bundle 守着。
