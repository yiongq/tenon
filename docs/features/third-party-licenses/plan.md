# third-party-licenses · plan

## 当前 / 需要你

当前：spec 是 draft。第 1 轮评审与可测性试译（审 460565b）、第 2 轮评审（审 e04a09b）的发现都已改进 spec，处置记在 log.md；D7、D8 你已定。下一步是第 3 轮评审，只看第 2 轮的改动。
需要你：第 3 轮评审过了之后，读 spec 的「给你看的一页」，回一句「third-party-licenses 改 ready」。v0.1.0 的草稿什么时候删都行，发布 v0.1.1 之前删掉。

## 步骤

- [ ] 1. 改 ready 之前
  - [x] 1.1 owner 定了 D5（C，这一版先不拿）、D6（A），spec、页头与总参考已按结果改；spec-check 已跑。
  - [x] 1.2 可测性试译（审 460565b）：清单逐条处置，记在 log.md 的「可测性试译」。
  - [x] 1.3 第 1 轮评审（审 460565b，不通过：1 blocker、4 major、6 建议）：全部按 lead 的方向改进 spec，记在 log.md。
  - [x] 1.4 第 2 轮评审（审 e04a09b，不通过：5 major、4 建议）：两条交 owner，定为 D7（FFmpeg 照常发、汇总点名）与 D8（只批 SQLite 这一条，`blessing` 不进允许清单）；其余照改，记 log.md。
  - [ ] 1.5 第 3 轮评审：新上下文，只看第 2 轮的改动；带证据的问题照细则 8 处置，记 log.md。这是最后一轮，再不过就停下交 owner。
  - [ ] 1.6 请 owner 批 ready。
- [ ] 2. 动手前核实（不起 Electron、不打包；结果写进本目录的 evidence.md，原始输出进私有笔记）
  - [ ] 2.1 apply-seccomp 里 glibc 的版本（读二进制；推定 2.39，spec 开放问题 2）。libseccomp 已由 `vendor/seccomp/build.ts` 定：不链。
  - [ ] 2.2 钥匙串模块两个平台 `.node` 链的 Rust crate 与许可证（上游 2.1.0 标签的 Cargo.lock）。有允许清单外的：停下出卡；太多：照 spec 开放问题 3 的退路，告诉 owner。
  - [ ] 2.3 六个内联包在那个版本的许可证全文取自哪里（各自上游仓库的标签），记来源。
- [ ] 3. 测试作者先提交：新上下文，只读 spec 与本 plan，按验收 1–11、13–17 写用例（名字带 `third-party-licenses 验收 N`）：打包配置与构建脚本、`chooseLicense`、`renderSummary`、`collectExternals`、`findInlined` 与 `run` 的夹具用例、插件的最小构建、真补充与真依赖、样式表、版本、NOTICE、发布说明；冒烟里加验收 1–4 的断言（asar 里读文件的支撑代码留给实现者）。预计不改弱已有用例；真要改，各记一行 `测试改动：` 进 log.md。单元用例在现有代码上要红；log.md 记 `测试作者提交：<提交号>`。
- [ ] 4. 实现（不改测试作者的断言）
  - [ ] 4.1 `rollup-plugin-license` 3.7.2 精确钉进 desktop devDependencies；新依赖带构建脚本时只往 `pnpm-workspace.yaml` 的 `ignoredBuiltDependencies` 追加；`license-policy.mjs`（清单、`chooseLicense`、`licensePlugin`）；`electron.vite.config.ts` 三个构建挂插件。
  - [ ] 4.2 `third-party-licenses.mjs`（`run` 与命令行入口）与 `third-party/` 下的补充、`texts/`、`spdx/`；desktop 的 `build` 脚本接上它。
  - [ ] 4.3 `electron-builder.yml`：顶层 extraResources 加汇总、`files` 加 `!out/licenses/**`；helper 两条不动（D5）。
  - [ ] 4.4 版本改 0.1.1；`release-notes.md` 的最后一条；NOTICE 加一句。
  - [ ] 4.5 冒烟的支撑代码（从 app.asar 读 `node_modules/**/package.json`，照现有读 asar 头的办法）。
- [ ] 5. 文档同步（同一个 PR）：overview 技术栈表加 rollup-plugin-license 一行（3.7.2、devDependency、为什么、在本 spec 定）；`SECURITY.md` 不改（汇总不改变保护范围）；packaging 页头的 `Changed by` 已在起草的提交里加，核对与本 spec 的 `Changes` 成对。
- [ ] 6. 本地检查：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm build`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`。不起 Electron、不打包。
- [ ] 7. CI 打包（PR 改了 `apps/desktop/package.json` 等，release 工作流自动在 PR 上打包冒烟）：两个平台冒烟过；顺带回答 spec 开放问题 1（asar 实际内容、Linux 上 Electron 许可文件与 `libffmpeg.so` 的路径），对不上照开放问题 1 改并记修订。这份预计不改 `release.yml`；万一要改，它是门禁文件：推送由 owner 做，PR 只在 owner 点名后合并，不开自动合并。
- [ ] 8. 新上下文独立评审（对照 spec、看补充是否漏项、看测试能不能被假实现骗过），带证据的问题按细则 8 处置，记 log.md。
- [ ] 9. owner 推 `v0.1.1` tag：只在合并后的提交上、第 7 步两个平台冒烟都绿之后推（tag 收不回，红了只能发 0.1.2）；CI 建草稿；owner 删掉 v0.1.0 的草稿（tag 留着）。把这次运行的运行号与两个构建 job 冒烟通过的用例名记进 log.md（冒烟在平时的 CI 里只被跳过，改 implemented 时 trace 以它为准）。
- [ ] 10. 对照验收逐条核对；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」（「从 Mac 包拿掉 apply-seccomp」起草时已登记）；总参考「以后再说」里挡上线那一行删掉，阶段表这一行的状态跟着改。
- [ ] 11. 清理：核实用的临时文件与分支不留在仓库里。
- [ ] 12. 准备走查：场景是草稿页、下载两个包、打开汇总（验收 12）；lead 先在 CI 产物上自己走一遍，不在 owner 的 Mac 上起应用。
- [ ] 13. owner 验收 → 改 Status

## 交接

2026-12-04：第 1 轮评审（1 blocker、4 major、6 建议）与可测性试译都改进了 spec。主要改动有四处。一是 LGPL 不止 glibc，Electron 的 FFmpeg 也单列。二是补充条目自写许可证，不在允许清单里的要 approvedBy。三是写明了内联扫哪些文件、样式表核对、不发布平台的行为和宿主版本钉住。四是接口补上了数据形状和可测入口 `run`，验收增到 17 条。第 1 轮 F3 指的是扫描范围（jose 与 json-schema-typed 只在 `.d.ts` 里，扫整个目录会多报），现在只扫代码文件，正是它要的修法。同日第 2 轮评审：补充条目先按平台筛再核对（Linux x64 与不发布的平台不再红）；验收 2 只认 node_modules 直下的包目录；两处新核对补了会变红的验收；FFmpeg、SQLite 交 owner 定为 D7、D8，`blessing` 退出允许清单。下一步：1.5 第 3 轮评审。

## Open

1. spec 开放问题 1–3：1 由第 7 步的 CI 打包定，2、3 由第 2 步核实定。
