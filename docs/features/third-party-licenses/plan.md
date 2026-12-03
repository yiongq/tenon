# third-party-licenses · plan

## 当前 / 需要你

当前：spec 是 draft，四个文件与总参考的登记在分支 `docs/third-party-licenses` 上，还没提交。
需要你：D5、D6 已定（2026-12-04）。等 1.2 的可测性试译做完，读 spec 的「给你看的一页」，回一句「third-party-licenses 改 ready」。v0.1.0 的草稿什么时候删都行，发布 v0.1.1 之前删掉。

## 步骤

- [ ] 1. 改 ready 之前
  - [x] 1.1 owner 定了 D5（C，这一版先不拿）、D6（A），spec、页头与总参考已按结果改；spec-check 已跑。
  - [ ] 1.2 可测性试译：派一个没看过起草对话的子 agent，照 skill `references/modes/spec.md` 第 9a 步的提示只读 spec，交「翻不下去」的清单；逐条处置，记进 log.md 的 `## 可测性试译 · <日期> · 审过 <提交号>`。
  - [ ] 1.3 请 owner 批 ready。
- [ ] 2. 动手前核实（不起 Electron、不打包；结果写进本目录的 evidence.md，原始输出进私有笔记）
  - [ ] 2.1 apply-seccomp 里的 glibc 版本、有没有链 libseccomp（读 sandbox-runtime 0.0.79 的构建脚本与二进制）。链了：照 glibc 加一条，D4 的做法照不照搬问 owner（spec 开放问题 2）。
  - [ ] 2.2 钥匙串模块两个平台 `.node` 链的 Rust crate 与许可证（上游 2.1.0 标签的 Cargo.lock）。有允许清单外的：停下出卡；太多：照 spec 开放问题 3 的退路，告诉 owner。
  - [ ] 2.3 六个内联包在那个版本的许可证全文取自哪里（各自上游仓库的标签），记来源。
- [ ] 3. 测试作者先提交：新上下文，只读 spec 与本 plan，按验收 1–11 写用例（名字带 `third-party-licenses 验收 N`）：打包配置与构建脚本、`renderSummary`、`collectExternals`、`findInlined` 的夹具用例、插件的最小构建、补充与版本、NOTICE、发布说明；冒烟里加验收 1–4 的断言（asar 里读 package.json 的支撑代码留给实现者）。预计不改弱已有用例；真要改，各记一行 `测试改动：` 进 log.md。单元用例在现有代码上要红；log.md 记 `测试作者提交：<提交号>`。
- [ ] 4. 实现（不改测试作者的断言）
  - [ ] 4.1 `rollup-plugin-license` 3.7.2 精确钉进 desktop devDependencies；新依赖带构建脚本时只往 `pnpm-workspace.yaml` 的 `ignoredBuiltDependencies` 追加；`license-policy.mjs`；`electron.vite.config.ts` 三个构建挂插件。
  - [ ] 4.2 `third-party-licenses.mjs` 与 `third-party/` 下的补充和全文；desktop 的 `build` 脚本接上它。
  - [ ] 4.3 `electron-builder.yml`：extraResources 加汇总、`files` 加 `!out/licenses/**`；helper 两条不动（D5）。
  - [ ] 4.4 版本改 0.1.1；`release-notes.md` 的最后一条；NOTICE 加一句。
  - [ ] 4.5 冒烟的支撑代码（从 app.asar 读 `node_modules/**/package.json`）。
- [ ] 5. 文档同步（同一个 PR）：overview 技术栈表加 rollup-plugin-license 一行（3.7.2、devDependency、为什么、在本 spec 定）；`SECURITY.md` 不改（汇总不改变保护范围）；packaging 页头的 `Changed by` 已在起草的 PR 里加，核对与本 spec 的 `Changes` 成对。
- [ ] 6. 本地检查：`pnpm format:check && pnpm lint && pnpm typecheck`、`pnpm build`、`pnpm vitest run --maxWorkers=2`、`python3 .sdd/spec-check.py`。不起 Electron、不打包。
- [ ] 7. CI 打包（PR 改了 `apps/desktop/package.json` 等，release 工作流自动在 PR 上打包冒烟）：两个平台冒烟过；顺带回答 spec 开放问题 1（asar 实际内容、Linux 上 Electron 许可文件的路径），对不上照开放问题 1 改并记修订。这份预计不改 `release.yml`；万一要改，它是门禁文件：推送由 owner 做，PR 只在 owner 点名后合并，不开自动合并。
- [ ] 8. 新上下文独立评审（对照 spec、看补充是否漏项、看测试能不能被假实现骗过），带证据的问题按细则 8 处置，记 log.md。
- [ ] 9. owner 推 `v0.1.1` tag，CI 建草稿；owner 删掉 v0.1.0 的草稿（tag 留着）。把这次运行的运行号与两个构建 job 冒烟通过的用例名记进 log.md（冒烟在平时的 CI 里只被跳过，改 implemented 时 trace 以它为准）。
- [ ] 10. 对照验收逐条核对；spec 开放问题与本 plan 的 Open 要么写明已定，要么挪进总参考「以后再说」（「从 Mac 包拿掉 apply-seccomp」起草时已登记）；总参考「以后再说」里挡上线那一行删掉，阶段表这一行的状态跟着改。
- [ ] 11. 清理：核实用的临时文件与分支不留在仓库里。
- [ ] 12. 准备走查：场景是草稿页、下载两个包、打开汇总（验收 12）；lead 先在 CI 产物上自己走一遍，不在 owner 的 Mac 上起应用。
- [ ] 13. owner 验收 → 改 Status

## 交接

2026-12-04：起草完。spec、plan、decisions 写好，packaging 与 04 页头加了 `Changed by`，总参考阶段表登记了这一份、「以后再说」挡上线那一行改成指向本 spec，合并了三组已办的链接行腾出空间。同日 owner 定了 D5（这一版不从 Mac 包拿掉 apply-seccomp，两个包都列 glibc）与 D6（宽松的 agent 加）：spec 去掉了对 04 的增补与原验收 10（验收重编为 1–12），04 页头的 `Changed by` 撤掉，packaging 页头只剩两节，「以后再说」加了拿掉 Mac 包 apply-seccomp 一条。没提交。下一步：1.2 的可测性试译。

## Open

1. spec 开放问题 1–3：1 由第 7 步的 CI 打包定，2、3 由第 2 步核实定。
