# error-logs · log

## 挑刺评审 · 2026-11-28 · 审过 未提交的草稿（基于 fedc419）

- 被审的内容：`docs/features/error-logs/` 的 spec、decisions、evidence、plan，当时只暂存、没有提交号；放进仓库之后在下面补一行「被审内容随 <提交号> 入库」（plan 1.1）。
- 被审内容随 daae933 入库（三轮评审审的都是这一版之前的草稿，处置后的结果在这个提交里）。
- 视角：两份，各在新上下文里审。一份看能不能测、范围、和代码对不对得上、owner 读不读得懂；一份看机密与硬规矩，每条 major 带一段可跑的小程序。
- 原文：`../<private-notebook>/2026-11-28-packaging-and-logs/reviews/error-logs-critique-testability.md`、`error-logs-critique-security.md`，小程序在同目录 `error-logs-security/` 下（另记）。
- 结论：blocker 0；测试视角 major 13、minor 16、建议 4；安全视角 major 7、minor 5、建议 6。两份有重叠，合并处置。
- 突变：无（审 spec）。
- 处置（都在提交之前改进四个文件，等复审核对）：
  - 「对话不进日志」与已知限制矛盾、写入口没列、哨兵测空（测试 M1、安全 M1、M6）：已修。验收拆成机密（验收 3，硬保证，哨兵经每个登记点的真实路径进来）与对话（验收 4，只保证真实路径），列出写入口表与哨兵表，自由文字字段写进已知限制。
  - 先截断后脱敏留下半截机密（测试 M3、安全 M3）：已修。规矩写死先脱敏再截断、按长度从长到短，验收 3 加跨截断点的哨兵。
  - MCP 日志同在一个文件夹（测试 M2、安全 M5）：已修。范围收窄到 Tenon 自己的日志；owner 定 D18（只改权限），加 §对 03 的增补与验收 18。
  - OAuth 令牌与开发期环境变量登记不到（安全 M2）、脱敏方案该出卡（测试 M9）：已修。owner 定 D16，登记点列全；kernel 交出令牌要改 03 的接口，出 D19 交 owner。
  - 刷屏挤掉证据（安全 M4）：已修。按来源限量、关键行不限量并在轮转后重写，验收 16；lead 定为给 D8 的 B 补上限。
  - 文件保护只到最后一级（安全 M7）：已修。打开时检查目录、硬链接、属主，运行标记先写临时文件再改名，挡不住的写进已知限制，验收 13。
  - 单例拉进 Electron（测试 M4）、验收 10、11 没有可测入口（测试 M5）：已修。`appLog` 不 import electron，抽出 `reportStartupFailure`、`openLogsFolder`。
  - 验收 15 与 P1 测空（测试 M6）：已修。直接 spawn、真崩溃、先做正对照。
  - 矩阵的层与用例名盖不住验收（测试 M7）：已修，逐行对齐。
  - 安装包冒烟要读的几行没有验收、SIGTERM（测试 M8）：已修。验收 17，SIGTERM 写实。
  - 验收 10、11 指不回原话（测试 M10）：已修。owner 定 D15。
  - 一页的「调用失败」（测试 M11）：已修，改叫「界面向后台的请求失败」。
  - plan 现在就请批 ready（测试 M12）、没有测试作者一步（测试 M13）：已修。
  - minor 与建议：除测试 s2（未加载、卡死两种白屏）、s3（`process.on('warning')`）外都已改；s2 记进「以后再说」，s3 不改：没有证据表明它们今天丢了有用的信息。

## 挑刺评审 · 2026-11-28 · 审过 未提交的草稿（复审，基于 fedc419）

- 被审的内容：上一条记录之后改过的 error-logs 四个文件与 log，连带 packaging 同步改的部分；03、04 只看页头。仍未提交。
- 视角：一份新上下文的复审，只读两份挑刺评审原文和改后的文件，没看作者的对话；带小程序的几条按新写法重写再跑。
- 原文：`../<private-notebook>/2026-11-28-packaging-and-logs/reviews/error-logs-recheck.md`，小程序在同目录 `recheck/` 下（另记）。
- 结论：第一轮 20 条 major 没有「没修」的；部分修 5 条（测试 M8、M5，安全 M4、M6、M7）；新 major 2 条（N3、N4）；新 minor 13 条（N1、N2、N5–N15）。上一条记录把安全 M4、M6、M7 写成「已修」，复审判为部分修；安全 s3 取的是「写明只靠评审」那一种。
- 突变：无（审 spec）。复审对验收 3 出了 11 个设计层面的突变（另记），活下来的 4 个在下面的处置里逐个堵上。
- 处置（都在提交之前改进文件，等第三轮复查核对）：
  - N3（只在写入时登记测不出）：已修。登记点写成「主进程每次读到密钥值的地方」，验收 3 加「包上之前就在钥匙串里、只经 `get` 读出」的哨兵，并加规矩「`get` 的每一次读出都登记」。另外三个活下来的突变：500 字截断点、互为前缀的两个哨兵、三种写法要注入进去，都写进验收 3。
  - N4（限量该出卡）：已修。owner 定 D20（两道保护都要）；D8 的代价恢复成 owner 当时看到的文字，结果里补一句后来加了限量。
  - 安全 M4 剩下的：已修。来源逐个列进限量表（含 `sandbox-unattributed`、`ipc`、`renderer`、`main.uncaught`），不同来源互不占额度；不给别的行留保底（要保底得超出 D20），持续刷屏约 11 分钟后旧证据被挤掉，写进已知限制；`app.unclean-exit` 加进轮转后抄写的名单。
  - 安全 M7、N6：已修。临时文件排他创建、不跟随链接；MCP 日志改权限不跟随链接、先验类型与属主；MCP 日志写入不做链接检查写进限制。
  - 测试 M8、N1、N8：已修。SIGTERM 改成三种情形；重复的沙箱行两行都留、只看 `sandbox.posture`；验收 17 的 SIGTERM 分成 e2e 那一支和单元测试那一支。
  - 测试 M5、N7：已修。启动失败的 e2e 改成把 `<profileDir>/mcp` 换成同名文件；「日志也写不进去」由单元测试守。
  - N2：已修。`<app>` 定义为安装版的 `process.resourcesPath`、开发构建的 `app.getAppPath()`，先换应用目录再换主目录；packaging 验收 11 跟着改。
  - N9：已修。D19 已定（A）。N10：并进安全 M4。N11：一页四处改了。N12：并进安全 M4，抄写的行带 `carried`，合并的界面报错何时写出写明了。N13：packaging 的卡号说明改了。N14：本条记录更正。N15：验收 1 与一页收窄到 Tenon 自己的代码，「不做」加了 Node、Chromium 的 stderr。
  - 建议：b1（`main.uncaught` 每窗 600 行）、b2（`gh[opusr]_`、参数名不分大小写）、b3（按 JSON 解析）、b4（单行超长的截法）、b5（`open` 时传入是不是安装版）、b6（`envs` 按 8 个字符登记写一句）、b7（一页提到 `xdg-open`）都已采纳。
- 探针：第一、二轮的 P1、P2 结果写进 evidence.md，并照各自事先写好的分支改了 spec（P2 加 `unhandledRejection` 监听，P1 的验收只查 `.dmp`）。

## 挑刺评审 · 2026-11-28 · 审过 未提交的草稿（第二次复审，第三轮，基于 fedc419）

- 被审的内容：上一条记录之后改过的 error-logs 四个文件与 log，连带 packaging 同步改的部分；只核对上一次复审列出的条目与这次新写的内容，没有重做完整评审。仍未提交。
- 视角：一份新上下文的复审，带小程序（另记）。
- 原文：`../<private-notebook>/2026-11-28-packaging-and-logs/reviews/error-logs-recheck2.md`，小程序在同目录 `recheck2/` 下（另记）。
- 结论：上一轮 20 条里 17 条已修，3 条（安全 M7、N6、N11）的改法带出新问题；本轮新问题没有 major，minor 11 条（R1–R11），建议 4 条（R12–R15）。
- 突变：无（审 spec）。复审照验收 3 出了 13 个设计层面的突变（另记），按片段去查时都会变红，见 R3 的处置。
- 处置（都在提交之前改进文件）：
  - R1（残留临时文件让以后都不写日志）：已改。写运行标记前先删同名旧名字再排他创建；运行标记写不出来不关整份日志；验收 13 改了。
  - R2（MCP 改权限没查硬链接）：已改。规矩第 8 条加「只有一个硬链接」，验收 18 写明只管改权限那一步，写入照已知限制。
  - R3（「找不到」没写怎么查）：已改。验收 3 写明要查截断点前的片段与长哨兵的尾巴，短的先登记。
  - R4（运行中新加的 server 的 `envs` 没登记）：已改。登记点 ④ 改在把 MCP 配置交给连接池时；验收 3 的哨兵经 `mcp.add` 进来。
  - R5（刷屏的数字与出处）：已改。改了出处，补上路由原样带出输入与 `main.uncaught` 两种情形；另把界面报错的来源文件名截到 200 字。
  - R6（一页的刷屏场景）：已改。写明每窗最多 60 行、跨窗最多 120 行，丢了几条的那一句在关掉 Tenon 后能看到；走查步骤写了怎么让它出现。
  - R7（加监听后 stderr 与退出码没测、类型写错）：已改。写成开放问题 1，定在实现前的第一步（plan 2.0）验，不写成保证；`watchUncaught` 的两个事件分开写，来源按事件定。
  - R8（D20 卡面没写的细节）：已改。D20 下补一段「选定之后补的实现细节」，自定里各记一行（600 行、九种不限量、抄五种、来源截 200 字）。
  - R9（「需要你」只提 P1）：已改。探针都跑完了，改成请 owner 读一页。
  - R10（E4 的核查栏过时）：已改，引 P2。
  - R11（验收 17 的「依次」）：已改。只要求启动第一行、退出最后一行，其余都出现；packaging 验收 2、4 同步去掉「依次」。
  - 建议 R12（读旧标记会被管道卡住）、R13（正对照不在主进程源码里留接缝）、R15（写清哪一轮）：都已采纳。R14（渲染进程那一支的崩溃方式）：第三轮的正对照里，`forcefullyCrashRenderer` 与外部 `SIGSEGV` 开着收集时都写出了 `.dmp`，已被覆盖，写进 evidence P1。
- 探针：P1–P3 全部跑完（四轮 CI，另记），结果写进 evidence.md，照各自事先写好的分支改了 spec；P1、P3 原先的两条开放问题关掉。
- 按核心细则 8 不再起第四轮评审。遗留交 owner 知悉的：没有未处置的发现；剩一条开放问题（加 `unhandledRejection` 监听后终端那一行与退出码会不会变），定在实现前第一步验，结果属收紧就直接改并记修订，要改行为就先问 owner。

## 新格式试点 · 记数

- 2026-11-28 · owner 读「给你看的一页」约 5 分钟（owner 自述）；批 ready 前问了 1 个问题（要不要用日志库）。
- ready 之后的修订条数、走查时「这不是我以为的」次数：做到那一步再记。

## 评审 · 2026-11-28 · 审过 0b3707e

- 范围：PR #98 能不能合进 dev（两份 spec 的文档；设计不重审）。新上下文，Opus，只读。原文在私有笔记（另记）。
- 结论：改完再合。1 blocker、1 major、8 minor、4 建议。
- 处置：
  - B1（入口页与最新 dev 冲突）：已改，合入最新 dev 后重新生成。
  - M1（两份 plan 的进度过期）：已改。
  - m1（packaging 1.1 的总参考一行没加）：已加。m2（D18 把卡面写成 owner 点名）：改成照实写。m3（引号里的话不是 owner 原话）：去掉引号。m4（一页没写 60 行上限的两处例外）：补上，记修订。m5（`open -a` 与 `open -n -a` 不一）：统一成 `open -n -a`。m6（几条证据没跟上探针结果）：已更新。m7（「启动是第一行」）：两份 spec 都澄清，error-logs 记修订。m8（验收 17 的 SIGTERM 一支在段二）：分段表里写明。
  - 建议「三轮挑刺评审的标题没绑提交号、第三轮处置没人复核」：段一评审时抽查。其余两条建议知悉，不改。
- 没发现问题的：owner 批准记录、公开仓库边界、03/04 只改页头、没有行号引用、plan 尾部。

## 实施 · 段一

- 测试作者提交：3e36885（2026-11-28；新子 agent，只读 spec、evidence、plan，没看实现）。
- 现在就绿的两条：`error-logs-static.test.ts` 的两条静态扫描（今天只有 `mcp/log-sink.ts` 写 `logs/`、只有 `host/index.ts` new 钥匙串）；测试作者先对造出来的违规文件列表确认扫描会报错。它们守的是以后不退步。
- 测试改动：apps/desktop/test/error-logs-watch.test.ts、apps/desktop/e2e/error-logs.spec.ts · error-logs 验收 14 · 收紧：`repeats` 原先放宽成「0 或 1」「2 或 3」，spec 澄清为第一条 1、补写行是总次数后改成精确值（lead 改，实现之前）。
- 测试作者指出 spec 说不清的十处：七处已澄清进 spec（修订记录 2026-11-28）；其余三处照测试的理解不改 spec：MCP 日志收紧的入口时机、多行密钥按整段登记、`ErrorSummary` 的 cause 只保证 message 不进。
- 留给实现者：`test/support/error-logs.ts` 的 5 行与 `pool-on-secret.test.ts` 的 1 行 `@ts-expect-error` 在模块出现后删掉（只删这 6 行不算削弱）。
- 测试改动：apps/desktop/test/profile.test.ts · 「logs a dropped entry through console.warn when the caller gives no log, without its address」改名为「…through the app log…」 · `readConfig` 不传 log 时的回落按 spec §记什么改成 `appLog.line('config', 'warn')`，不再走 `console.warn`；用例改成 spy `appLog.line`，仍断言恰一行、含 `customVendors[0]`、不含 `secret-host`，另加一句断言来源与级别是 `config`、`warn`（E2、plan 2.4）。
- 测试改动：scripts/lint-gate.test.mjs · 「still bans reading main's cwd outside dev-env.ts」 · 评审后的修复（安全 m3、对照 spec m1）要求 `dev-env.ts` 的 override 只放开 cwd、不再把 `process.stderr` 的禁令一起关掉，并把 `process.stdout` 也加进禁令；原先断言 dev-env 的 `no-restricted-properties` 是 `'off'`，与此直接冲突。改成：它是 `error`、只禁 `process.stderr` 与 `process.stdout`（不含 cwd），`no-restricted-imports` 仍是 `'off'`——放开的范围没变，禁的范围更大。
- 实现者提交：5022747、cd87c5b、1a07167（2026-11-28；另一个新子 agent）。删掉 7 行 `@ts-expect-error`（测试作者数成 6 行，实际 7 行；只删指令行）；lead 随后删掉 `test/support/error-logs.ts` 文件头讲这些指令的过期注释，断言没动。
- 评审后补测试提交：3720511（2026-11-28；又一个新子 agent，只写测试）。14 条复现（12 条先红）、23 个突变缺口逐个验证能杀。
- 测试改动：apps/desktop/test/error-logs-app-log.test.ts · error-logs 验收 2、16 · 收紧：把「保留数小于总数」「长度不超过上限」这类宽松断言换成精确值（留下的是第 0–999 条、丢弃计数 49000、换窗口时的 `log.dropped` 在 close 之前就在），一条精确断言顶替了几条宽松的，所以删的条数比加的多。
- 修复者提交：2cab2ec、698f3f0、2f863e0、b9bbff0（2026-11-28；另一个新子 agent）。
- 探针（plan 2.0）：第一轮（run 46122329302）探针自己加载太早没测到；修好后第二轮（run 46126942154，Linux）：有、没有空的 `unhandledRejection` 监听，退出码都是 0；没监听时 stderr 有两行 `UnhandledPromiseRejectionWarning`，有监听时没有。走「照现稿」那一支，spec 开放问题 1 关掉。
- 复审（审 f5a1784，原文另记）：不通过，1 blocker、1 major、6 minor、6 建议；上一轮的 major 都已修对。blocker 是「ready 之后四项新增机制没有 owner 点名」，已补问，owner 四项都定了（D21–D24）；其余交下一轮修复。这是第二轮，按细则 8 再有一轮就停。
- 测试改动：apps/desktop/test/error-logs-registry.test.ts · 文件头与「the table holds 10 000 values…」的用例名、一句注释 · spec 改了（D21，丢最久没用的）：原先的「丢最早登记的」「重复登记不改先后」改成「丢最久没被读到的」「重复登记排到最新」，只改了措辞；该用例的断言原样保留（新规则下仍成立），「重复登记排到最新」另加两条新用例。
- 测试改动：scripts/lint-gate.test.mjs · 「still bans reading main's cwd outside dev-env.ts」 · 收紧（复审 m3）：dev-env.ts 也不能从 node:process 取 stderr、stdout、默认导出，也不能经 globalThis 写终端。原先断言它的 no-restricted-imports 是 `off`、no-restricted-properties 只有 process.stderr 与 process.stdout；改成断言前者是 error、只禁那三个名字（cwd 仍放开），后者再多 globalThis.console 与 globalThis.process 两项。
- 第二轮修复的提交：测试 926abb8、040982f（log.md 的测试改动另在 9048ed8）；修复 74b75c9、d21d088、4e6ead4、a1e3a9a（2026-11-28；又一个新子 agent，先交测试再改）。
- 第三轮复审（审 98aeecd，原文另记）：不通过，0 blocker、1 major、6 minor、6 建议；上一轮各条都已修。major 是登记值查找按「字段长 × 登记值长」退化（4096 字的值加 1 MB 文字卡 7.7 秒）。按细则 8 不再起第四轮；owner 2026-11-28 选「修完，只验这一处 (Recommended)」：修 major 与标了「合并前要改」的几条，再派新 agent 只核对这几处。
- 第三轮修复的提交：测试 70343d3、a61fcaa；修复 dda3443（2026-11-28；又一个新子 agent，先交测试再改）。没有「测试改动」。实测 4096 字的登记值加 1 MB 文字：修复前 3.6–8.5 秒，修复后 40–100 毫秒。
- 收尾核对（审 7bae8ed，原文另记）：第三轮的 major 与各条都修对、突变 6 个全红、测试没削弱；但指出「先截到 16 384 字、超长值不登记」是新增机制且放宽了验收 3（超长的 base64 写法会漏出最多 2000 字），还有一种登记值互为开头的形状要 0.94 秒。owner 2026-11-28 定 D25：截到 4096 字、超长的按开头 4096 字登记。
- 测试改动：apps/desktop/test/error-logs-bounds.test.ts · 「the …(+N) of a field counts the whole text, not what was left after the cut to 16 384…」「复现 the text that redact is given is cut to 16 384 characters first…」「复现 a value of 16 384 characters is registered and one of 16 385 is not」「复现 a value of 1 MB is not registered, and says no more than 2000 characters of itself…」 · spec 改了（D25：上界 4096，超长的按开头 4096 字登记，不再有不登记）：边界从 16 384 / 16 385 改成 4096 / 4097，「超长值不登记」改成「超长值按开头 4096 字登记、照样被换掉」，断言的期望值都跟着改，没有删断言。
- D25 修复的提交：测试 5547033（log.md 的测试改动在 bbf52d2）；修复 e737d7b（2026-11-28；又一个新子 agent，先交测试再改）。实测：超长写法与 1 MB 登记值修复前各漏出 40–2000 字，修复后 0；4089 个互为开头的值加 1 MB 文字从 0.6–1.3 秒降到 33–62 毫秒。

## 评审 · 2026-11-28 · 审过 916d8b9

结论：通过    评审：段一的独立评审共三轮加一次收尾核对与一次复验，每路都是新上下文的子 agent、只读，报告原文在私有笔记（另记）。第一轮审 53b8165，三路：对照 spec（Opus，不通过，1 major / 8 minor）、安全（Opus，不通过，2 major / 4 minor）、突变（Opus）。第二轮复审审 f5a1784（Opus，不通过，1 blocker / 1 major / 6 minor）。第三轮复审审 98aeecd（Opus，不通过，1 major / 6 minor）；按细则 8 不再起第四轮，owner 选「修完，只验这一处」。收尾核对审 7bae8ed（1 blocker / 3 minor），复验审 32ebb8f（剩 3 条 minor），最后核对只有文档的 916d8b9：没有 blocker 与 major，剩下的 minor 处置见下。每轮修复都是先交只含测试的提交、确认红，再交修复，提交号在「实施 · 段一」。
突变：四轮合计出了 241 个（111、60、50、6 加复验 14），最后各轮点名的缺口都已有用例杀掉。复验这一轮 14 个：红 9 个，存活 5 个，其中等价 4 个（登记时不截、写法不截、关掉单边快路径、拆边时缓存置空：输出不变，只差内存或速度），缺口 1 个（长于 4096 字的值重复登记时不排到最新、计数会涨，偏安全的方向），登记在 plan 的 Open，段二第一步补用例并修。CI 时限内不登记成能重跑的小块，手跑的表在私有笔记。
发现：
- [major] 压缩（compaction）的摘要请求失败不记日志，验收 7 漏了一处（对照 spec） · 证据：探针让摘要请求返回 401，Run 结束而 `attempt failed` 行为 0 · 已修 2cab2ec，复现用例在 `packages/kernel/test/loop/attempt-failed-log.test.ts`
- [major] 登记值在整行 JSON 上替换，一个长得像日志格式的值能把之后每一行打碎（安全） · 证据：登记 `"level":` 后每行只剩 `dropped` · 已修 698f3f0，按字段脱敏
- [major] 轮转改名失败后回到已满的文件接着写，上限失效（安全） · 证据：上限 4 KiB 的 `main.jsonl` 长到 326 KB · 已修 698f3f0（另 4e6ead4），owner 定 D22
- [blocker] ready 之后往 spec 加了四项新增机制，记成了「澄清」，没有 owner 点名（第二轮复审） · 证据：f702e92、5520679 两行修订 · 已修 c851c89（补问 owner，D21–D24 已定并照实改了修订记录）
- [major] 登记值前 8 个字符相同时查找退化，写一行卡几秒到一分钟（第二轮复审） · 证据：一万个同前缀的值配 2 万字 59 594 ms · 已修 74b75c9，前缀树，7 ms
- [major] 查找代价是「字段长 × 登记值长」，脱敏之前字段没有长度上限（第三轮复审） · 证据：4096 字的值加 1 MB 界面报错，主进程卡 7.7 秒 · 已修 dda3443（另 e737d7b），owner 定 D25，94 ms
- [blocker] 「字段先截到 16 384 字、超长值不登记」记成了收紧，实际放宽了验收 3，且让超长的 base64 写法漏出最多 2000 字（收尾核对） · 证据：探针 L2–L5 · 已修 e737d7b（补问 owner，D25），复验 15 种形状与 10 万组模糊都不漏
- [minor] spec 写的「最坏形状 200 毫秒以内」不成立：每层都分叉的四千多个登记值，一个长字段 210–255 ms，两个长字段的一行 450–580 ms（复验） · 证据：复验的实测表 · 已修 916d8b9（交过 owner，D26 选照实写进已知限制）；`REDACT_INPUT_LIMIT` 上那句不实的注释段二第一步改；「限量挪到脱敏之前」登记进「以后再说」（plan 第 4 步）
- [minor] 32ebb8f 改了 spec 正文三处措辞，没进修订记录（复验） · 证据：`git diff 7bae8ed 32ebb8f -- docs/features/error-logs/spec.md` · 已修 916d8b9
- [minor] 长于 4096 字的值重复登记时「排到最新、计数不涨」没有用例，实现也不对（复验的突变 N2） · 证据：存活突变 N2 · 不修：这一段不改，登记在 plan 的 Open，段二第一步先写红的用例再修（偏安全的方向）
- 其余 minor 与建议（lint 的洞、抄写上限、镜像丢行、行分隔符、登记表上限、计数守恒、`closeSync` 抛错、`write` 抛错、文档归位等二十余条）都已改，逐条的证据与处置在各轮报告里；没改的三条登记如下：OAuth 令牌存进钥匙串之后才登记（要动 kernel `mcp/oauth.ts`，不在本 spec 批准的范围）、`kernel` 来源的行级别混着提示与错误、一个 8 位以上的纯数字登记值落在 `…(+N)` 里时截断标记被吞——都进 plan 第 4 步的「以后再说」。
- 没发现问题的：kernel 只动了批准的两处；没有新的 IPC 通道；生产代码没有嗅探测试环境；各轮修复都没有削弱测试，`.oxlintrc.json` 禁的范围只增不减。
- e2e：PR #101 的 CI 上验收 14、17 的三条用例通过（run 46122329302、46126942154、46132337133）。
- [minor] D26 说要登记「把限量挪到脱敏之前」，plan 第 4 步的清单里还没有（最后核对） · 证据：plan 第 4 步 · 已修 916d8b9 之后的 plan 提交（第 4 步清单加了这一条及另外三条）
- [建议] spec「一万个开头相同的值…仍在毫秒级」偏松，每层都分叉的形状实测 35–50 ms（最后核对） · 不修：段二文档同步压字数时把这句改成实测的数

## 走查 · 段一 · 2026-11-28

- 怎么起的：owner 说「现在走查」后，在 owner 的 Mac 上直接用 Electron 跑构建产物（`out/main/index.js`），数据目录是全新的临时目录，`TENON_SECRETS=memory`、`TENON_DEV_ENV=off`，不碰钥匙串和平时的数据。
- 场景一（owner 存一把假 key，发一句「你好」）：日志里有一行 error 级的 `attempt failed`（provider、model、`code=auth status=401`、`retryable=false`、厂商回显的 detail）；搜假 key 的两段 0 处；搜「你好」0 处。owner 回答：「三条都对」。
- 场景二、三（owner 按 Cmd+Q 退出）：共 8 行，`app.start` 第一行，`sandbox.posture`、`sandbox.helpers`、`window.shown` 都在，`app.quit` 最后一行；退出后 `running.json` 没了；文件夹 0700、文件 0600；没有对话内容。给 owner 列成 6 条并给了自己打开日志的命令；owner 问「在哪看呢」，之后回「继续」——没有逐条回答对或不对，按试点的规矩不算通过，这 6 条记「看过，待明确回答」。
- 场景四（连接器日志只有本人能读）：临时环境没配连接器，`mcp` 文件夹是空的，这次没看到，只有验收 18 的测试在守。
- 走查里看到、事先没料到的两处（问了 owner，owner 没有偏好，lead 按推荐定；评审记录之后不能再动 decisions.md，段二开工时补记进「agent 自定」）：① 每次正常启动都有一行 warn 级的沙箱自检被拦（`sandbox-unattributed`），看着像出了问题——段二改成自检按预期被拦时不记警告；② 这种启动方式下 `ver` 与运行标记里的版本是 Electron 的 `44.4.1`——段二走查用正常的开发启动方式确认显示的是 Tenon 的版本。
- 试点记数：走查时「这不是我以为的」0 次（owner 明确回答的 3 条都对）；lead 自己看到没料到的 2 处；owner 问了 1 次「在哪看」——段二有了「打开日志文件夹」菜单项之后再看这一问还会不会出现。
- 走查补记（2026-11-28）：owner 自己 `cat` 了日志原文，先说「好像不太一样」——lead 给看的是整理过的表（去掉了 `v`、`ver`、`pid` 和转义的反斜杠），和文件里一行一条 JSON 的样子对不上；对照讲清之后，owner 对场景二、三的 6 条回答：「对」。段一走查的 9 条都有了明确回答，全部是对；场景四留到段二走查补看。
- 试点记数更新：「这不是我以为的」1 次（展示的样子和真实文件不一样，不是功能不对）。以后走查先给原始的一行，再给整理过的表。
- 走查方式改了（2026-11-28）：owner「这一步是否能做成回归测试啥的呢 用playwright 我这样去看太累了」，之后回「做，段二一起」。段二起走查由 Playwright 在 CI 跑并出一页报告，owner 只读报告逐条回答（plan 3.2.1、3.2.2、3.6）。

## 实施 · 段二

- 第 3.0 步（2026-11-28；新子 agent，先交测试再改）：测试 eb83866；修复 060cb84（沙箱自检按预期被拦时不记那一行）；注释 1f6eab3；删探针 63f59ec。没有削弱测试，只追加了用例和一句断言。
- 更正上面段一评审记录里的一句：N2（长值重复登记）那条写了「实现也不对」，不成立——e737d7b 之后查重和存放用的都是截过的值，HEAD 上没有缺陷；那个存活的突变只说明当时没有用例盯着。这一步补了 3 条用例（重做的 N2 突变会让其中两条红），没改 `registry.ts`。
- 自检那一行的做法：每次启动生成的自检 id 既交给沙箱、也记在启动结果上，「对不上命令的违规」里 key 与它完全相等的不记（不用前缀匹配，免得沙箱里的程序伪造 key 把自己的行压掉）。代价：自检因别的原因失败时，它名下的违规行也不记，但失败本身仍报 `unavailable (self-test-failed)`。
- 测试作者提交：063cc60（2026-11-28；新子 agent，只读 spec、evidence、plan，没看段二的实现）。验收 8、9、11、12 的单元用例红在找不到模块或函数；验收 9、15 的静态扫描与验收 17 登记之后那一支的用例现在就绿（守已有行为）；e2e（验收 8–11、15、走查）只写了文件，等 CI。走查报告的生成代码在 `apps/desktop/e2e/helpers/walkthrough-report.ts`，十个场景各一节，页面写到 `apps/desktop/reports/walkthrough/index.html`，随 CI 的 e2e-report 产物带出。
- 测试作者指出 spec 说不清的八处（`openLogsFolder` 的 `dir` 为 null、「日志也没能写下」的英文文案、失败框里的路径写不写成 `~`、`zh-TW` 与混排的优先级、`showErrorBox` 抛错时退不退、Help 项的键名、`process.gone` 没有 `name` 时、渲染进程 `clean-exit`）：测试都没把它们写死；实现时按最保守的做，做完连同别的小决定一起列给 owner。
- 测试改动：apps/desktop/test/menu-template.test.ts · 「packaged, … no Reload, no Toggle Developer Tools, no Help」改名为「…Help holds only Open Logs Folder」，「development, … keeps Reload, Toggle Developer Tools and Help」改名为「…and the Learn More placeholder」 · spec §打开日志文件夹、验收 12 要求菜单模板在两种构建下都带「打开日志文件夹」：打包构建的 Help 原先断言没有，现改成断言有且只有 `help.openLogs`；开发构建的 Help 原先只有 `help.learnMore`，现在是 `help.openLogs` 在前、`help.learnMore`（仍不可点）在后。只改与新菜单项冲突的断言；其余断言没动，`build` 助手多传一个 `onOpenLogs`（`MenuOptions` 多了这个成员）。
- 测试改动：apps/desktop/test/menu.test.ts · 「a packaged app gets the user menu: full screen only under View, no Help」改名为「…Help holds only Open Logs Folder」，「an unpackaged app keeps Reload, Toggle Developer Tools and Help」改名为「…and the Learn More placeholder」 · 同上：`buildApplicationMenu` 多了 `onOpenLogs` 参数（调用多传一个空函数），打包构建的 Help 原先断言没有，现改成断言只有 `help.openLogs`；开发构建多断言 Help 里是 `help.openLogs`、`help.learnMore`。`viewRoles` 与 View 菜单的断言没动。
- 测试改动：apps/desktop/e2e/probe-unhandled-rejection.spec.ts · probe (temporary): an unhandled rejection in the main process, as it is and with an empty listener · 临时探针（plan 2.0），结果已记进本文件、开放问题 1 已关，段二第一步按计划删除（63f59ec）。
- 测试改动：apps/desktop/e2e/helpers/probe-unhandled-rejection-preload.cjs · （探针的预加载脚本，没有断言） · 随上一条一起删除（63f59ec）。
- 实现者提交：ee6be10（2026-11-28；另一个新子 agent；中途因网络断线重启过一次，重启时工作区是干净的），菜单两条测试改动记在 05a1ea1。lead 随后删掉两个测试辅助文件头里讲 `@ts-expect-error` 的过期注释，断言没动。
- 文档同步（plan 3.4）：`SECURITY.md` 加「Error log」一段；overview 模块表加一行、§信任边界「密钥」一句改写；`docs/ux/components.md` 应用菜单一行与修订一行。
- 段二第一轮评审（审 9f4b0ba，原文另记）：安全（Opus）通过，0 blocker / 0 major / 1 minor / 2 建议 / 2 既有问题；对照 spec（Opus）不通过，1 major（验收 19 的走查不全）/ 5 minor / 10 建议 / 1 既有问题。两条交了 owner：没有日志时点菜单没反应（放宽验收 12）、自检不记那一行改了 04 已验收的行为。owner 2026-11-29 定 D27、D28、D29。CI（run 46151546583）上段二的 16 条 e2e 全过，走查报告十节都有结果。
- 试新的复审做法（owner 2026-11-29「试新做法：只审改动的部分」，依据是私有笔记里的五路调研汇总）：段二从这一轮修复起，复审只看修复改动的代码与它带来的新风险；只拦挡合并的问题，小问题与既有问题登记；过的标准是验收全绿且没有新的挡合并问题。第一轮的定级规矩（已写进已知限制的不报；要先攻破界面进程、只造成暂时变慢的最高 minor）已经在用。和段一对照的四个数做完再记。
- 实现者在 ee6be10 删掉的 `// @ts-expect-error`：`test/support/error-logs-seg2.ts` 1 行、`test/support/error-logs-startup.ts` 1 行、`test/error-logs-menu.test.ts` 2 行，只删指令行；它们是测试作者留的、写明「落地后删掉」，断言没动。
- 测试改动：apps/desktop/test/sandbox/self-test-violation.test.ts · 夹具与用例「复现 a self-test that the sandbox stops as meant leaves no line…」 · spec 改了（D28）：原先的事件只带自检 id、时间固定 `new Date(0)`、行是写死的 `/private/tmp/tenon-sandbox-self-test-0123456789abcdef`，只认 id；新规则要 key 完全相等、行里有本次自检写的随机路径、30 秒内三样都对上才不记，所以夹具从自检交给 srt 的脚本里读出目标路径、行改成带这条路径、事件带自己的时间（默认是「现在」，`Date` 由假计时器定住）。该用例与「晚到的同一条」的断言原样保留（仍是没有任何一行）；另加 5 条用例。
- 测试改动：apps/desktop/test/error-logs-menu.test.ts · 「Open Logs Folder gives the folder to the system as it is…」「when the system cannot open the folder a box names its path…」 · 安全评审建议 1：`openLogsFolder` 交给系统之前再看一眼那是不是自己的真文件夹，原先用的 `/srv/tenon-e2e/…` 磁盘上没有，现在会被当成打不开；路径换成用例自己建的真文件夹（`beforeAll` 建、`afterAll` 删），断言原样（交给系统的正是这个路径且不弹框；弹框里有这个路径，三种语言）。
- 测试改动：apps/desktop/e2e/error-logs-restart.spec.ts · 「error-logs 验收 11: a file in place of the mcp folder fails the start and app.startup-failed is written」 · 对照 spec 评审 minor-4（D29）：原检查「提示框弹出后进程停在框里（被我们结束），或者没有显示器时自己以退出码 1 结束」在两种情形都成立，而「被结束的进程信号是 SIGKILL」是我们自己杀出来的，什么也证明不了。改成：整屏截到了图才记一条「提示框弹出后进程停在框里」；截不到时不记检查，写一行「这台机器上看不到真的提示框，框里的文字来自记录」（`unseen`，不算检查）；进程两秒内自己以 1 退出的情形另记一条「没有地方显示提示框时自己以退出码 1 结束」。其余检查与断言没动；该检查的文字里「码（文件已存在）」按实际接受的 EEXIST、ENOTDIR 改写，断言不变。
- 段二第一轮修复的提交（2026-11-29；新子 agent，先交测试再改）：搬移 b585cfe；测试 efd1bed；修复 3e01358（D27 与打开前重查文件夹）、1f150a2（D28 收窄）、e66f40e（走查报告与刷屏 e2e）；log.md 的测试改动在 46f50fa、bb4d853。交回时带了改动的函数、逐条新风险与边界验证（时间窗 29.999 / 30.000 / 30.001 秒、路径在行里的位置、id 对路径不对、链接与别人的文件夹；9 个突变 8 红 1 等价）。lead 在 spec §对 04 的增补 里补了一句：只增的成员是三个（含自检开始的时间），30 秒含第 30 秒整。
- 留意：自检的目标路径按整条路径的子串匹配；macOS 上报出来的路径可能带 `/private` 前缀，通常是超串能对上，没法在这台机器上验。owner 合并后看真应用时，顺带看一眼正常启动的日志里还有没有那行 warn。

## 评审 · 2026-11-29 · 审过 a9af80a

结论：通过    评审：段二两轮，每路都是新上下文的子 agent、只读，报告原文在私有笔记（另记）。第一轮审 9f4b0ba，两路：安全（Opus，通过，0 blocker / 0 major / 1 minor / 2 建议）、对照 spec（Opus，不通过，1 major / 5 minor / 10 建议）；两条交了 owner，owner 定 D27–D29。第二轮按 owner 2026-11-29 定的新做法只审修复改动的部分并补做突变（Opus，审 39a7699，通过，这次改动里 0 blocker / 0 major / 4 minor / 7 建议），再核对只有文档的 a9af80a：没有 blocker 与 major。修复先交只含测试的提交（efd1bed）再交修复，交回时带了改动的函数、逐条新风险与边界验证。CI（run 46184462016）上 error-logs 的 17 条 e2e 全过，含刷屏一条（写下 60 条、丢掉 2940 条、合计 3000 条）；同一轮 sandbox-macos 红在一条没碰过的 05 用例超时（`snapshot-preview-boundaries.test.ts`「05 验收 39: B4」，限时 5000 ms、跑了 5629 ms），下一次推送重跑。
突变：第二轮出了 44 个，红 27 个，存活 17 个，其中等价 4 个；13 个是测试缺口（自检放行 3 个、打开文件夹与启动失败的防御分支 4 个、进程退出记录缺字段时的 5 个、段一文件夹错误文字 1 个），对应的代码行为都是对的，登记在 plan 的 Open，合并后另开只加测试的 PR 补。修复者自己对这一轮的改动另出了 15 个，14 红 1 等价。不登记成能重跑的小块（CI 时限），手跑的表在私有笔记。
发现：
- [major] 验收 19 的走查不全：报告里没有刷屏的演示，真的报错框会不会卡住窗口没有任何手段看到，plan 只给 owner 留了「打开日志文件夹」（对照 spec） · 证据：`e2e/helpers/walkthrough-report.ts` 的场景表与 plan 3.2.2、3.6 · 已修 e66f40e（交过 owner，D29：刷屏做成 e2e 并进报告；真框与打开文件夹由 owner 合并后各看一次）
- [建议] 日志没开时点「打开日志文件夹」没有任何反应，放宽了验收 12（对照 spec 的 minor-1，交 owner） · 证据：`openLogsFolder` 里 `dir === null` 直接返回 · 已修 3e01358（D27：弹框说明这次没有日志）
- [建议] 「沙箱自检按预期被拦时不记那一行」改了 04 已合入的接口与行为，spec 里查不到，owner 的「没有偏好」不算点名（对照 spec 的 minor-2，交 owner）；放行只认 id、整个进程生命周期有效（安全的 minor-1） · 证据：`host/sandbox.ts` 的 `DesktopSandbox.take` · 已修 1f150a2（D28：owner 点名；id、路径、30 秒三样都对上才不记；spec 加 §对 04 的增补，04 页头记 `Changed by`）
- [建议] 走查报告把没跑的显示成空、把半数用例显示成全过；启动失败真框那一勾在框弹没弹出时都成立（对照 spec 的 minor-3、4） · 证据：`walkthrough-report.ts` 的 `section` / `run`，`e2e/error-logs-restart.spec.ts` · 已修 e66f40e
- [建议] 交给系统打开之前不再查一次文件夹（安全的建议 1） · 已修 3e01358
- [建议] 自检放行的单元用例缺三个形状（真机的 `/private` 写法、只以 id 开头的 key、别的文件夹里的同名文件），突变 S1、S7、S11 存活（第二轮的 minor-1） · 不修：这一轮不动测试，登记在 plan 的 Open，随合并后的补测试 PR 做
- [建议] spec 正文「打开日志文件夹」没跟上 D27 与重查（第二轮的 minor-2） · 已修 a9af80a
- [建议] 页头 `Changes` 与 04 的 `Changed by` 只写了 §afterExit、清理与违规，带顿号的节名 spec-check 认不出（警告）；`SandboxStartupRun` 在 04 §启动、自检与姿态（第二轮的 minor-3） · 不修：正文已在 a9af80a 写全，页头的写法等 spec-check 能认带顿号的节名再改，登记在 plan 的 Open
- [建议] plan 3.6 与验收矩阵 19 行没跟上 D29（第二轮的 minor-4） · 不修：plan 在本记录之后的提交里改（plan 不在「审过」的限制里）
- 其余建议（两轮合计十几条：注释不准、报告用词、刷屏等式改用主进程自己数的总数、`SECURITY.md` 可补三句、只有「看不到」时导航点仍是绿色等）：已改的在 e66f40e，没改的登记在 plan 的 Open。
- 既有问题（不计入结论）：srt 在 macOS 上一块输出只解析一条违规，`classify` 会静默丢掉个别行（推理，没有复现）；Electron 默认的主进程报错框把没脱敏的 message 与 stack 显示在屏幕上（spec 选择保留这个框，内容不落盘）；decisions.md 写开日志之前缓存「最多 200 行」而 spec 是 1000 行；段一 `prepareFolder` 的三句错误文字没有用例钉住。都进 plan 第 4 步或 Open。
- 没发现问题的：没有调 `crashReporter.start`；`uncaughtException` 只用 monitor 式监听；`log/` 之外没有直接写终端；没有新的 IPC 通道；kernel、contracts、preload、renderer 没动；文案 zh-CN 与 en 都有；测试没有被削弱；这一轮没有把新增机制写成澄清。

## 新旧做法对照 · 记数（2026-11-29）

- 段一（旧做法）：全面评审 3 轮，外加收尾核对 1 次、复验 2 次；重要或挡合并的问题 7 个，其中 4 个是修复带出来的；从实现交回到评审通过约 5 小时；ready 之后 owner 补定 6 张卡，被问 6 次；走查 owner 亲手操作十几分钟。
- 段二（试新做法：第一轮写明定级规矩、修复交回时带风险与边界验证、第二轮只审改动、只拦挡合并的）：全面评审 1 轮，只审改动的复审 1 轮，外加文档核对 1 次；重要问题 1 个，修复带出来的 0 个；从实现交回到评审通过约 1.5 小时（不含等 CI）；owner 补定 3 张卡，被问 2 次；走查 owner 读一页报告。
- 不可比的地方：段二的代码比段一简单（段一是脱敏的核心）；段一是同一份 spec 的前半，很多歧义已经在段一清掉；「批准前的可测性试译」与「不用问的清单」两条没试到。13 个突变缺口按新做法没挡这一轮，改成登记，这是新做法的代价。

## 走查 · 段二 · 2026-11-29

- 怎么走的：owner 不动手。Playwright 在 CI（run 46184462016）里跑完走查的场景并生成一页报告（十一节：存错的 key 再发消息、正常启动与退出、界面报错、连接器日志只有本人能读、开发启动的版本号、窗口崩溃、主进程没接住的错、被强杀后再开、启动失败的提示框、打开日志文件夹、刷屏），每节是做了什么、截图、日志原始的一行、整理后的表、逐条检查；lead 把页面取下来发给 owner。
- owner 的回答：问「新走查报告里的十一个场景，是你以为的样子吗」，答「都对」。
- 还没看的两样（D29，要 owner 合并后亲手看）：点「帮助 → 打开日志文件夹」；真的报错框会不会卡住窗口。报告里启动失败那一节写着「这台机器上看不到真的提示框，框里的文字来自记录」。
- 试点记数：这一次走查「这不是我以为的」0 次；owner 没有再问「在哪看」。和段一那次（亲手操作，1 次对不上、1 次问在哪看）相比，owner 的回答是一句话；它是对整页回的一句「都对」，不是逐条回的，按「笼统的通过不算」的规矩这一点要记下——报告里没有做逐条作答的地方，是报告的缺口。

## spec 修订记录（原文）

2026-11-29 从 spec.md 的「修订记录」原样挪来（spec 超过 heavy 档的字数上限，正文各节没动，spec 里每条留了一句）。


- 2026-11-28 · 给你看的一页「要你定的」 · 澄清：补上 60 行上限的两处例外（600 行、九种不限量），原先只写在决策记录里 · PR #98
- 2026-11-28 · 验收 17 · 澄清：「启动是第一行」指这次启动的第一行，`app.unclean-exit` 可以在它前面 · PR #98
- 2026-11-28 · §脱敏、§记什么「界面报错」、§日志怎么写、§接口、验收 3 · 澄清（测试作者指出说不清的地方）：`mcp.add` 更正为 `mcp.save`；`repeats` 第一条是 1、补写行是总次数；来源取路径最后一段；截断标记不算在上限里；`open` 的 `dir` 是日志文件夹本身、不存在就建；开日志前的缓存最多 1000 行、超出的丢后来的；运行标记的临时文件名是 `running.json.tmp` · PR #98
- 2026-11-28 · §日志怎么写、§接口、§已知限制与代价 · 段一评审指出的收紧与澄清：脱敏与截断按字段做、结尾残段也换；多转义几种换行字符；放不下的行改写成 `log.dropped`；轮转失败不回写已满的文件；镜像排在限量之前；抄写每种只抄最近一条；登记表上限 10 000；`ErrorSummary` 不读 cause 链；已知限制补三条 · PR #101
- 2026-11-28 · §一直要成立的规矩 第 4 条、§日志怎么写 · 澄清（补测试时指出的）：第 4 条与「按字段脱敏」对齐；结尾残段的形状、轮转重试从哪一刻算、放不下的行当场改写、重复登记不改先后 · PR #101
- 2026-11-28 · §日志怎么写、§已知限制与代价 · owner 点名定的四项新增规则（段一复审指出前两行修订里有四项是新增机制、不是澄清，补问 owner；decisions.md D21–D24）：登记表上限 1 万、丢最久没用的（原先写的「丢最早登记的」改掉）；轮转失败丢行计数、一分钟后重试；结尾残段换掉；抄写每种只抄最近一条 · PR #101
- 2026-11-28 · §脱敏 第 3 层 · 澄清：通用格式各带最短长度（如 `sk-` 后至少 20 个字符），太短的不当令牌换 · PR #101
- 2026-11-28 · 开放问题 1 · 已定：探针（PR #101 的 CI，run 46126942154）实测加监听前后退出码都是 0，只是 `UnhandledPromiseRejectionWarning` 那两行没了，照现稿，验收 9 不改 · PR #101
- 2026-11-28 · §一直要成立的规矩 第 1 条 · 澄清：守这一条的是 lint 加静态扫描测试，禁的范围加上 `process.stdout` · PR #101
- 2026-11-28 · §日志怎么写「轮转失败」、§脱敏 第 3 层 · c851c89 加的几句补记（第三轮复审指出没进修订记录）：丢掉的行一条算一条、抄写行不算丢；改名成功但新文件打不开也按轮转失败处理、等一分钟（这一句改了行为，属 D22 的范围）；退出时再试一次轮转；通用格式带最短长度 · PR #101
- 2026-11-28 · 给你看的一页「要你定的」 · 卡数从 12 改成 16 · PR #101
- 2026-11-28 · §日志怎么写 · 收紧（第三轮复审的 major：脱敏之前字段没有长度上限，长登记值加长文字能让主进程卡几秒）：字段先截到 16 384 字再脱敏，超过 16 384 字的值不登记；开放问题 1 的正文改成已定 · PR #101
- 2026-11-28 · §已知限制与代价 · 澄清：补一条「超过 16 384 字的值不登记」的后果 · PR #101
- 2026-11-28 · §日志怎么写、§已知限制与代价、给你看的一页 · owner 点名定的新增规则（收尾核对指出上一行「字段先截到 16 384 字、超长值不登记」不是收紧：它放宽了验收 3，且让超长的 base64 写法漏出来；补问 owner，D25）：改成先截到 4096 字、超长的值与写法按开头 4096 字登记，不再有「不登记」；卡数改成 17 · PR #101
- 2026-11-28 · §日志怎么写「结尾残段」 · 澄清：残段按登记值的原文和各种写法的开头认（D23 的范围内；D25 的实现需要） · PR #101
- 2026-11-28 · §日志怎么写、§已知限制与代价、给你看的一页 · owner 点名（D26）：「最坏形状 200 毫秒以内」做不到，改成实测的数并写进已知限制；卡数改成 18 · PR #101
- 2026-11-28 · §日志怎么写 · 补记 32ebb8f 没记的三处措辞改动（为压字数）：登记表那条删掉「查找的耗时不随…变坏」、「开头 8 个字符都相同」写成「开头相同」；D25 那条的耗时句改写；抄写那条删掉括号里的理由 · PR #101
- 2026-11-28 · §日志怎么写「登记表」 · 澄清：「仍在毫秒级」改成实测的「50 毫秒以内」（段一最后核对的建议） · PR #106
- 2026-11-28 · §接口 `watchProcessExits` · 澄清：参数类型按两个事件各写一个重载（原写法 Electron 的 `app` 和测试用的 EventEmitter 都过不了类型检查），行为不变 · PR #106
- 2026-11-29 · 页头 Changes、§对 04 的增补（新节）、验收 12、验收 19、给你看的一页 · owner 点名定的三项（段二第一轮评审指出：没有日志时点菜单没反应是放宽验收 12；自检不记那一行改的是 04 已验收的行为、「没有偏好」不算点名；验收 19 的走查不全）：D27、D28、D29；卡数改成 21 · PR #106
- 2026-11-29 · §日志怎么写「打开日志文件夹」、§对 04 的增补、§已知限制与代价 · 澄清（段二复审指出正文没跟上）：写明 D27 的框与打开前的重查（重查是安全评审的建议，收紧）；`SandboxStartupRun` 所在的节名写全；已知限制补一条重查的空档 · PR #106

## 亲手验看 · 2026-11-29（验收 19，D29）

- 怎么起的：PR #106 合入 dev（f60c329）之后，owner 说「现在看」，lead 在 owner 的 Mac 上用正常的开发启动方式（`electron .`）起开发版，全新的临时数据目录、内存钥匙串；用一个不进仓库的预加载脚本在启动 8 秒后往主进程抛一个没人接住的错。
- owner 看的两样：① 真的报错框弹出来时窗口有没有卡住、点掉之后应用有没有退出；② 点「帮助 → 打开日志文件夹」访达有没有打开。owner 的回答：「没卡，两样都对」。
- lead 读日志核对：6 行，`app.start` 第一行，`sandbox: active` 是 info，没有那行沙箱自检的 warn（段一走查时有；D28 在真的 Mac 上生效，路径对得上）；`main.uncaught` 一行 error，来源 `uncaughtException`；每行的 `ver` 是 `0.0.0`（Tenon 的版本，不是 Electron 的）；文件夹 0700、文件 0600。
- 到这里验收 19 的各样都有了：报告里的十一节 owner 回「都对」，这两样 owner 亲手看过。

## 收尾 · 2026-11-29

- 第 4 步：总参考「以后再说」登记了九条（plan 列的四条，加评审留下的五条）。
- 第 5 步：验收 19 条，18 条有点名它的用例（单元、集成与 e2e，CI 的 spec-check `trace` 通过），验收 19 是（人工），已由走查与亲手验看完成。改动行数：PR #101 增 9478 删 58（66 个文件），PR #106 增 4778 删 236（49 个文件），合计约 1.43 万行，其中测试、e2e 与文档占大头；生产代码在 `apps/desktop/src/main/log/` 与几处接线。spec 压到 24 808 字符（上限 25 000）：逐条的修订说明挪到本文件「spec 修订记录（原文）」。开放问题 1 已定；decisions.md 里开日志前缓存的「200 行」更正为 1000 行。
- 第 6 步：探针用的草稿 PR #93 已关、远端分支已删（2026-11-28）；临时探针 e2e 已删（63f59ec）；仓库里没有探针 workflow。
- 留给合并后的补测试 PR（不挡验收，见 plan 的 Open）：段二复审的 13 个突变缺口、走查报告每节加作答位、几条没改的建议。
- 第 7 步：owner 2026-11-29 回「error-logs 改 implemented」，页头 Status 与 Approved 已改（此前 ready 的批准是 2026-11-28「error-logs 改 ready」，记在 decisions.md「owner 原话」）。

## 验收之后的补测试 · 2026-11-29

- owner「补测试和作答位」。新子 agent 在 `test/error-logs-gaps` 上：4f1951a（13 个突变缺口的用例，逐个临时改坏生产代码确认会红，再还原）；9be6870（刷屏等式改用主进程自己数的总数）；3e3867f（走查报告的作答位：每节「对 / 不对 / 有疑问」与输入框、汇总、复制、本地保存；另出 24 个突变，22 红 2 等价）；7f4b090（`SECURITY.md` 三句）。生产代码与 644332c 无差异；没有哪条用例照 spec 写出来是红的。lead 在真浏览器里打开样例页试过选择、汇总与复制文字。e2e 只过了 lint 与类型检查，等 CI。

## 评审 · 2026-11-29 · 审过 a6ababf

结论：通过    评审：PR #108（验收之后的补测试与走查报告的作答位）合并前的独立评审，新上下文的子 agent（Opus）、只读，只审这次改动，报告原文在私有笔记（另记）。0 blocker / 0 major / 3 minor / 5 建议 / 1 既有问题。确认：`apps/desktop/src` 与 `packages` 相对 644332c 没有改动；测试没有被削弱，删掉的只有刷屏等式、一行 import、一句注释；页面新加的那段脚本注不进去（用带 `</script>`、`<!--`、引号与 `<img onerror>` 的日志行生成一页验过）；`SECURITY.md` 的三句与 spec 的已知限制一致。CI（run 46202182142）上 error-logs 的 17 条 e2e 全过，真报告十一节都有作答位。
突变：评审打了 22 个，红 21 个，存活 1 个（缺口）：去掉页面脚本恢复回答时对说明类型的检查，没有用例变红。13 个对应上一轮的缺口，全红。补测试的 agent 自己另出 24 个，22 红 2 等价。不登记成能重跑的小块，手跑的表在私有笔记。
发现：
- [建议] 「读进程退出详情的 reason 抛错时一行都不记」被新用例钉成了期望，方向上与验收 8「记一行」相反（minor-1） · 证据：`apps/desktop/test/error-logs-process-gone.test.ts` 用例「details that throw when they are read do not make a listener throw」 · 不修：Electron 给的详情是普通对象、读它不会抛，这是防御分支；改成「读不出也记一行、原因记 unknown」要动生产代码，登记在 plan 的 Open，下一次动 `log/watch.ts` 时改并把这条用例的期望一起改
- [建议] 页面脚本恢复回答时对说明类型的检查没有用例守（minor-2，存活的突变） · 不修：登记在 plan 的 Open
- [建议] plan 的「当前 / 需要你」与「交接」还把补测试 PR 写成以后的事（minor-3） · 不修：plan 在本记录之后的提交里改
- 其余建议（刷屏等式红了先查什么、PR 上的提交短号是合并提交、标题里的换行、页面脚本经 Playwright 转译后没有用例守、上一轮两条没做的建议）与既有问题（一节既没有检查也没有「看不到」时仍显示「全部通过 · 0 条」）：登记在 plan 的 Open。
