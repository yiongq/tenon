# fix-search-walk · log

## 挑刺评审 · 2026-12-24 · 审过 6f845a21

结论：不通过    评审：一个没参与起草的子 agent（Opus 5.6），读 spec、decisions、evidence、plan、相关代码、02 与 05 的条款；写了两版新遍历，与现在的 `walkFiles` 对比
小程序：在评审的临时副本里，因为这一轮只许改 log.md，没有放进 `research/`。`rvwalk.ts` 放进 `packages/kernel/src/tools/builtin/`，`*.test.ts` 放进 `packages/kernel/test/tools/`，然后跑 `pnpm exec vitest run --maxWorkers=2 --project kernel --disableConsoleIntercept=true packages/kernel/test/tools/rv3.test.ts`（其余同理）
突变：无（审 spec）
发现：
- [major] C1 默认不搜 `.git` 改掉了 05 的条款，spec 却写「遍历另外跳过凭据，本次不变」，`Changes` 也没列 05 · 证据：05 §硬链接、保护名单与选文件夹 把任意深度的 `.git/**` 列为会被自动执行的位置，并规定 Glob、Grep 对这些位置「照常搜（点名 (g)，D46）」；`/ws/.git/hooks/pre-commit` 现在搜得到，按新规则搜不到 · 已修 bc72ad35
- [major] C2 02 的改法没写全：正文没有一节给出 02 改后的全文，`Changes` 漏列 02 §内置工具的默认档位（「Glob、Grep 的遍历」也被改了）；「修改」不在流程认的增补、替换、取代之内 · 证据：docs/spec-driven-dev.md 细则第 4 条，`.sdd/spec-check.py` 的 `parse_ref_entry` 只识别那三个词。「修改」有先例（fix-broken-config、fix-image-results），但 fix-image-results 正文写了「对 02 的增补」和「对 custom-vendors 的修改」两节 · 已修 bc72ad35
- [major] C3 规则 4 照字面实现（看完整层再交出文件），条目很多的文件夹超时时，已看过的文件一个都交不出来；保证顺序也不需要看完整层 · 证据：`/ws/a/x.ts` 加 2 000 个同层文件，看到第 1 501 个条目时超时，看完整层交出 0 个，边看边给交出 1 499 个；两种写法在 1 650 棵随机树上的顺序和调用都与现在相同 · 已修 bc72ad35
- [major] C4 停止信号置位后，现有代码有两处仍会再发一次 `HostFs` 调用，spec 没写要修；验收 10 只写「遍历的」调用，没要求树里有断掉的链接，会测不出来 · 证据：Glob 在起点 `stat` 之后停止，仍调用 `realpath /ws`；在断掉的链接的 `realpath` 抛错后停止，仍调用下一个条目的 `realpath`；断链是最后一个条目时记成 `completed` · 已修 40a4a382
- [major] C5 第一条规矩与规则 3 矛盾，照字面无法成立：要知道链接指向哪里，必须先对这个链接调用 `realpath` · 证据：`/ws/deps` 指进 `node_modules` 时的调用记录是 `realpath /ws; readdir /ws; realpath /ws/deps` · 已修 bc72ad35
- [minor] C6 规则 2 的「起点的路径」在执行器里拿不到，`q.target` 已经是真实路径；pnpm 的 `packages/a/node_modules/@s/b` 指向 `packages/b` 时，照规则 2 应当什么都不跳过，实际会跳过 · 证据：`loop/batch.ts` 传的是 `located.real`；从写的路径走得到 1 个文件，从 `locatePath` 的结果走得到 0 个 · 已修 bc72ad35
- [minor] C7 规则 3 的「所属的工作区文件夹」在工作区文件夹互相嵌套时有两个答案 · 证据：工作区是 `/ws` 和 `/ws/node_modules/x`，链接 `/ws/deps` 指向后者里面；两个文件夹换个先后，结果从 0 个文件变成 1 个 · 已修 bc72ad35
- [minor] C8 `passedOver` 会说错或误导：只有 `.git` 时也提到 `node_modules`，所以 git 仓库里几乎每次空结果都带这句；`.git` 是文件时照它说的用 Glob 会得到「不是文件夹」；`offset` 超过总数时也是「结果是空的」 · 证据：只有 `/ws/.git` 的工作区 `passedOver` 为真；本 worktree 的 `.git` 就是文件；Grep 共 2 条、`offset` 为 5 时回 `No matches found.` · 已修 bc72ad35
- [minor] C9 `timeUp` 叫模型收窄模式，对 Glob 没用：走多少目录与模式无关，照做会再等 30 秒 · 证据：`walkFiles` 的签名不收模式 · 已修 bc72ad35
- [minor] C10 已有会话的工具表是冻结的，看不到新加的说明；有结果时又不附说明，这些会话不会知道依赖没搜，spec 没写 · 证据：02 §工具目录与冻结 与不变量 11，恢复和升级后 tools 都从 Tape 取原文 · 已修 bc72ad35
- [minor] C11 规则 5 没写 Glob 超过 1 000 条又超时时 `timeUp`、结果、`over` 的先后，也没写找到第 1 001 条时能不能直接返回 · 证据：规则 5 原文；`over` 的文字不需要总数，此时答案已经定了 · 已修 bc72ad35
- [minor] C12 验收 14 没写在哪个目录跑，不同目录结果可能相反；15 秒与「给你看的一页」的「几秒内」也不一致 · 证据：本 worktree 走目录 1.6–1.8 秒，连读文件 5.3–6.2 秒；主仓库的 `.claude/worktrees` 下有 27 个带 `.pnpm-store` 的 worktree，按同样规模估算光走目录就约 40 秒（估算，没有实跑） · 已修 bc72ad35
- [minor] C13 「结果与改动前逐字相同」在 `stat` 抛错时不成立 · 证据：`/ws/a/x` 与 `/ws/b` 的 `stat` 都抛错时，现在报前者，按规则 4 报后者；边看边给仍报前者 · 已修 bc72ad35
- [minor] C18 evidence P1 的「文件数约 7.4 万」不对，应当约 29.2 万；7.4 万接近旧 Grep 超时前读过的文件数 · 证据：同一个 worktree 里现在的 `walkFiles` 返回 292 009 个文件，解真实路径 319 450 次与 P1 一致；旧 Grep 超时前读了 77 714 个 · 已修 bc72ad35
- [minor] C19 「本会话的落盘目录照旧能走进去」与规则 1 冲突：profile 目录放在工作区的 `node_modules` 或 `.git` 下面时，默认搜索走不进去 · 证据：`/ws/node_modules/prof/tool-output/s1/out.txt` 现在能走到，按新规则走不到；从落盘目录开始搜仍能走到 · 已修 bc72ad35
- [minor] C20 「怎么算做完」没有对应验收 5、10、11、12、13，停止和受保护的位置都没提；验收 9 没写期望值怎么独立算（链接和循环也要算），容易用被测代码自己算 · 证据：「给你看的一页」最后一段与「验收标准」逐号对照 · 已修 bc72ad35
- [建议] C14 `walkFiles` 用返回值带 `passedOver`，`for await` 会丢掉返回值，实现时容易漏 · 无证据 · 已修 bc72ad35
- [建议] C15 内存的说法不准：一个平铺的大文件夹仍会整层留在内存，Glob 的匹配结果也没写上限 · 无证据 · 已修 bc72ad35
- [建议] C16 缺验收：工作区自己在 `node_modules` 里且省略 `path`；多个工作区文件夹；Grep 超时同时有 `skipped`。plan 也没提 `sensitive.test.ts`、`volfs.test.ts` 要跟着改 `walkFiles` 的调用 · 无证据 · 已修 bc72ad35
- [建议] C17 工具说明的 `unless path is inside one` 没说清 path 正好是那个文件夹算不算，可写成 `unless path is such a folder or inside one` · 无证据 · 已修 bc72ad35

复核 · 2026-12-24 · 审过 bc72ad35
结论：不通过，C4 剩半条，另有一条新的 major（R2），都只需改 spec 的文字。其余 19 条已处理好。
做法：同一个子 agent，按新规则写了完整的 Glob、Grep，与现在的两个工具对比。1 500 棵随机树（内存宿主，含链接、循环和断链）上，两个工具的结果全部逐字相同，调用次数都不多。小程序在上面那个目录的 `recheck/` 里，放法和跑法相同，测试文件是 `rv4.test.ts`。
新发现：
- [major] R1 验收 10 的树测不到「断链排在最后」：遍历中取状态抛错会结束整次搜索 · 证据：树里有会抛错的 `/ws/m` 和断链 `/ws/zz` 时，调用停在 `stat /ws/m`，走不到 `/ws/zz`；去掉 `/ws/m` 后能走到，新写法每个停止点都对 · 已修 40a4a382
- [major] R2 规矩「`HostFs` 的调用次数不比改动前多」与边走边搜矛盾，在验收 8 自己的场景里就不成立 · 证据：2 000 个文件、看第 1 501 个之前超时，Grep 改动前调用 4 006 次，按新规则 6 004 次；遍历途中抛错时也会变多（2 010 次变 4 012 次） · 已修 40a4a382
- [minor] R3 规则 6 的提前返回与「逐字相同，抛错时报的也是同一个条目」冲突 · 证据：找到 1 001 个之后才有条目取状态抛错时，改动前回错误，按规则 6 按成功返回 · 已修 40a4a382
- [minor] R4 验收 8 的期望值不对：Grep 默认 `head_limit` 是 250，不会带出前 1 500 个文件里的全部匹配 · 证据：同样的场景只带出 250 条路径 · 已修 40a4a382
- [minor] R5 规则 3 没写与「指向工作区外就跳过」「凭据」谁先判断，两种先后给模型的文字不同 · 证据：链接指向工作区外的 `/out/node_modules/x`、没有匹配时，先判规则 3 会多出 `Not searched: node_modules`，后判则没有 · 已修 40a4a382
- [minor] R6 规则 4 没写同时有几个文件夹在等时先走哪个；按记下的先后走，顺序会错 · 证据：`a`、`a-b` 两个文件夹应当先走 `a-b`；按先后走时 1 500 棵树里 103 棵顺序不对 · 已修 40a4a382
- [minor] R7 第二个工作区文件夹自己在 `node_modules` 里时，指向它里面的链接现在会跟，按规则 3 不再跟，spec 没提 · 证据：工作区是 `/ws` 和 `/q/node_modules/pkg`，链接 `/ws/lib` 指向后者里面，改动前能找到 `/ws/lib/a`，按新规则找不到 · 已修 40a4a382
- [建议] R8 plan 第 2 步还写「owner 定 D1」，漏了 D2；规则 3 没写真实路径里两种名字都有时记哪一个 · 无证据 · 已修 40a4a382

最后核对 · 2026-12-24 · 审过 40a4a382
结论：不通过，只差 R9 一处文字。C4、R1–R8 都已处理好，做法没有问题。这一轮只读代码，没有跑程序。
新发现：
- [major] R9 规则 9「Grep 边走边搜，所以先碰到哪个错就报哪个」和规矩第 2 条的例外「Grep 先读到的文件出错时先报它」不符合现在的行为：读文件时取状态或读内容出错，现在是静默跳过那个文件，从不报。照例外实现，会把一个读不了的文件变成整次搜索失败 · 证据：`packages/kernel/src/tools/builtin/grep.ts` 的 `searchable` 接住错误后返回 null，文件头也写明读不了的跳过 · 已修 ad2a6d1b
- [minor] R10 验收 8 的「复现」一半只写了旧写法的结果，没写新写法在同样的时钟下应当回那 3 个匹配；只断言旧写法的测试在 dev 上也是绿的，不算复现 · 证据：时钟在第 1 500 个文件读完时拨，旧写法已走完目录，也会带出 3 个匹配，所以只有取状态返回时拨的那一半能在 dev 上变红 · 已修 ad2a6d1b
- [minor] R11 验收总则「路径是链接时，报真实路径」与规则 4「报走到它时的路径」字面冲突，应写明只指参数 `path` · 证据：现有测试里 `/ws/alias` 指向 `/ws/src` 时，报的是 `/ws/alias/a.ts`（`files.test.ts`） · 已修 ad2a6d1b
- [建议] R12 验收 9 的「不超过 200 个文件」应按期望的路径条数算，经链接会重复计数，超过 250 条时 Grep 会截断；「指回自己上级」应按走到它的那条路径上各层的真实路径判断 · 无证据 · 已修 ad2a6d1b

最后结论：通过 · 2026-12-24 · 审过 ad2a6d1b。C1–C20、R1–R12 都已处理好，这一轮只核对文字，没有跑程序。

## 可测性试译 · 2026-12-24 · 审过 bc72ad35

新上下文的 agent 只读 spec，列出要靠猜的地方。

- 验收总则 · 「任务形态」怎么摆 · 不改：02 定义的会话形态，现有测试的写法
- 验收 2、5、8、9、16 · Grep 的输出方式和匹配的样子 · 改 spec：默认参数，每行一个文件路径
- 验收 6、7、8、16 · 几段文字的原文 · 改 spec：引用常量断言，新增的几句另写死一次
- 验收 7、8、16 · `foundBefore` 和结果之间怎么隔 · 改 spec：规则 5 写明换行
- 验收 4 · 路径是链接时报哪种路径 · 改 spec：报真实路径
- 验收 5、9、15 · 经链接走到的文件报哪个路径、报几次 · 改 spec：规则 4 写明
- 验收 6、11 · 指向工作区外的 `node_modules` 按哪条 · 改 spec：规则 3 写明先判凭据和工作区外
- 验收 6 · 两个名字都有时记哪一个 · 改 spec：最前面那一段
- 验收 6 · 跳过长行的说明排在哪 · 改 spec：规则 7 写明接在最后
- 验收 7、8 · 时钟从哪里接、什么时候拨 · 改 spec：执行器的 `clock`，在指定那次调用返回时拨
- 验收 7、8 · 「第 1 501 个」数的是什么 · 改 spec：改成第 1 500 个文件
- 验收 8 · 第 1 500 个文件自己的匹配算不算 · 改 spec：3 个匹配都不在它里面
- 验收 8 · `head_limit` 的影响 · 改 spec：只有 4 个文件含 `needle`
- 验收 8 · 改动前的情形要不要断言 · 改 spec：写明哪一半是「复现」
- 验收 9 · 循环链接和断链的期望 · 改 spec：写明三种怎么算
- 验收 9 · 树有多大 · 改 spec：不超过 200 个文件
- 验收 10 · 没有停止信号时抛错怎样 · 改 spec：新增规则 9
- 验收 10 · 「之后置位」的时刻 · 改 spec：调用返回或抛错时
- 验收 10 · 执行器之前的调用算不算 · 改 spec：规则 8 已写从执行器的第一次调用起
- 验收 10 · `aborted` 在哪里看、内容是什么 · 改 spec：结果的 `state`，内容为空
- 验收 11 · 受保护和凭据的样例 · 改 spec：沿用现有两份测试
- 验收 11 · 落盘目录怎么搜 · 改 spec：`path` 指到它
- 验收 12 · 评测结果放哪、标准是什么 · 改 spec：`docs/evals/results/` 和 `pnpm evals:gate`
- 验收 13 · 子任务怎么启动、看哪里 · 改 spec：脚本化的模型，看工具结果和调用记录
- 验收 13 · 其余规则要不要测 · 改 spec：同一个执行器，不另测
- 验收 14 · 带 `over` 算不算正常返回 · 改 spec：算，另跑一次走完整棵树的
- 验收 14 · 跑几次、取哪个 · 改 spec：各 3 次，取最慢
- 验收 16 · 正好还是至少 1 001 个 · 改 spec：1 500 个，后面还有条目
- 验收 16 · 跳过说明排在哪 · 改 spec：写明先后
- 规矩第 2 条 · 改动前的结果从哪来 · 改 spec：测试里保留一份旧 `walkFiles`
- 规矩第 2 条 · 和规则 6 的先后 · 改 spec：写成例外
- 规矩第 2 条 · Grep 先报哪个错 · 改 spec：读文件出错照旧跳过，会报的只有遍历中的错，新旧报的是同一个
- 规矩最后一条 · 和谁比、怎么比 · 改 spec：与旧写法同树比，按方法逐项比，验收 9 断言

## 实施 · 2026-12-24 · 分支 fix/search-skips

- owner 2026-12-24「fix-search-walk 改 ready」。先提交验收 1、2、8 的复现用例（e2cf93a4），再改 `files.ts`、`glob.ts`、`grep.ts`。
- 测试改动：`packages/kernel/test/permission/sensitive.test.ts` · 用到 `walkFiles` 的 4 处 · 遍历改成逐个交出，换了取结果的写法，断言没有改
- 测试改动：`apps/desktop/test/volfs.test.ts` · refuses a walk rooted at an alias spelling · 同上，断言没有改
- 测试改动：`packages/kernel/test/prompts/version.test.ts` · 写死 14 的两条用例 · 提示层升到 15，按版本门禁的要求登记新哈希
- 规格视角的评审（审过 8d81a85c，结论不通过）：
  - S1 两个条目都读不了状态时，报的可以是另一个 · 不改代码，owner 2026-12-24「同意放宽第 2 条」，已改规矩第 2 条
  - S2 `path` 是链接的两种情形没有用例 · 加经过循环的用例，在 `subagent-run.test.ts`
  - S3 Grep 遍历时查时间没有测试盯着 · 加用例
  - 建议 J1–J5 照改。J6 是检查器认不出用例名，等 CI 的测试报告确认
- 突变视角的评审（审过 8d81a85c，结论不通过）：120 处突变，21 处真缺口，生产代码没有发现错误。补成 `packages/kernel/test/tools/search-edges.test.ts` 的 15 组用例，加上 S3、J1 的用例，21 处逐一放回后都变红。
  - 照建议把排队文件夹的查找简化成直接追加（fa7d9e00），结果不变
- 健壮性和安全视角的评审（审过 8d81a85c，结论不通过）：
  - B1 文件夹名里带反斜杠时被误认成 `node_modules` 或 `.git` · 先加 4 条失败用例，再改用 `pathParts` 切路径
  - M1 和规格视角的 S1 是同一条
  - 建议 S1 时钟向前跳会提前超时，和 Grep 以前一样 · 不改。S2 规格规则 1 补一句。S3 单次磁盘调用卡住时停不下来，和以前一样 · 不改

## 验收 14 · 2026-12-24 · 真实磁盘

- 在一份装过依赖的 Tenon 工作区根目录，真实的执行器和 `DesktopFs`，Apple M5 的 Mac（Mac17,2），负载约 4。这一份里除了依赖和 `.git` 有 27 247 个文件（规格视角的评审重量时数的），多数是依赖缓存。
- Glob `**/*.ts`：2.2、1.4、1.6 秒，回 1 000 条和 `over`。改动前 24.6 秒。
- Grep `createLoop`：6.4、7.5、6.5 秒，正常返回。改动前用满 30 秒，回错误。
- Glob `**/*.nothing`，走完整棵树：1.4、1.5、1.6 秒，附 `passedOver`。
- 最慢 7.5 秒，不到 15 秒。结论：通过。

## 基线评测 · 2026-12-24 · 第 15 版

- owner「同意跑评测」（D1，上限 10 元）。在 4f286f54 上跑 `glm-5.3-flash`，20 题各 3 次，沙箱开着。
- 第 15 题第 2 次起接口回 429、1113「余额不足」，花费保护停下整次运行。共 49 条，花了 0.97 元。
- 6 条因余额不足失败的记录不是模型的结果，已从结果文件去掉：第 15 题 2 条、第 16 题 3 条、第 17 题 1 条。门禁只数条数，留着会被当成测过。其余 43 条原样保留。
- 43 条里过了 38 条。没过的 5 条，记录里的原因都不是搜索：第 2 题 1 条是连着 3 次被策略拦住，第 14 版也有 1 条；第 8、11、13 题共 4 条，答案检查都通过，因为多做一步被评测宿主拒绝而记 fail（第 8 题写错路径，第 11、13 题删自己写的脚本）。
- owner 充值后，同一天在 367168e7 上只补第 15–20 题，各 3 次：18 条都过，花了 3.63 元。两次之间发给模型的文字没有变，哈希都是 3bb56acd。
- 合计第 15 版 61 条（第 15 题 4 条，其余 3 条），过 56 条，沙箱都是开着的，花了 4.59 元。第 14 版是 60 条过 56 条。`pnpm evals:gate` 通过。
- 之后的 723b8e1f 只改路径拼接，不改发给模型的文字，没有重跑。

## 评审 · 2026-12-24 · 审过 367168e7
结论：不通过    评审：汇总评审由新派的子 agent 完成，模型是 Opus 5.6，没有参与实现和前面的评审。规格、安全、突变三个视角审的都是 8d81a85c，汇总评审拿到的是它们的发现摘要和作者声称的处置，不是回复原文。汇总评审逐条对着代码和测试核实，看了全部差异，重点是 8d81a85c..367168e7 这段增量。没有开自动合并。
突变：突变视角出了 120 处，21 处是测试缺口，已补用例。汇总评审在 367168e7 上另外出了 28 处：27 处变红；剩下 1 处（循环检查从写的起点算，不从真实起点算）只跑了 4 个测试文件，都是绿的，因为执行器拿到的起点已经是真实路径，行为不变，按等价处理。其中 8 处登记在后面。
发现：
- [blocker] 文件夹名以反斜杠结尾时，默认搜索仍会走进 `node_modules` 或 `.git`，也不说明（汇总评审）。它是安全视角那条反斜杠发现没修全的一种，违反规则 1 和规矩第 1 条；依据定级表「走进该跳过的文件夹」那一行，「边界」一行写明文件名可以是任意名字 · 证据：工作区里有 `a.ts`、`node_modules/x/b.ts` 和 `node_modules\/x/own.ts`，两个工具都回 `a.ts` 和 `node_modules/x/b.ts`，调用记录里有对 `/ws/node_modules/x` 的 `realpath`、`stat`、`readdir`；内存宿主和真实磁盘上的 `DesktopFs` 都一样；换成 `.git\` 也一样（只在内存宿主上试过）。原因是 `packages/kernel/src/host/path.ts` 的 `joinPath` 去掉了 POSIX 路径末尾的反斜杠，`node_modules\` 里的条目被拼成 `node_modules` 里的，真实路径又与拼出来的相同，不算链接，规则 3 也拦不住。试过让 `joinPath` 对以 `/` 开头的路径只去掉末尾的 `/`：上面的搜索变对，kernel 原有的 2 978 条测试全过 · 已修 723b8e1f，owner 2026-12-24「同意加进去」
- [major] 两个条目取状态都抛错时，报的可能是另一个，违反规矩第 2 条（规格视角；安全视角报了同一条） · 证据：规则 4 先看完名字再走进文件夹，先碰到的抛错不同。规矩第 2 条已写明这个例外，修订记录和 decisions.md 有 owner 原话「同意放宽第 2 条」 · 已修 367168e7
- [major] 验收 4 里 `path` 是链接的两种情形没有用例（规格视角） · 证据：`subagent-run.test.ts` 的「验收 4」经过循环测了两种链接、两个工具；去掉按名字跳过，或让每次都算从里面开始，它都变红 · 已修 ba1730ea
- [major] Grep 不传 `tick` 时没有测试发现（规格视角、突变视角） · 证据：去掉 `tick` 后，「规则 5」有 2 条变红 · 已修 ba1730ea
- [major] 从 `node_modules` 里面开始搜时跳过指向里面的链接，没有测试发现；规则 9 的三种抛错没有断言结果（突变视角） · 证据：起点在里面也查链接，「规则 2」2 条变红；起点列不出来不报、子文件夹列不出来就报、取状态抛错被吞掉，三处各有「规则 9」2 条变红 · 已修 5d43034c
- [建议] 其余约十五处较小的缺口（突变视角） · 证据：汇总评审没有拿到逐处清单，按 `search-edges.test.ts` 自己出突变，涉及正好 30 秒、空文件夹之后的计时、单个文件不受 `glob` 和 `type` 影响、条目中途消失、凭据先于规则 3、已批准的外部凭据文件夹里的链接，都变红；其余几条只读了断言 · 已修 5d43034c
- [blocker] `unwalkedIn` 把反斜杠当成路径分隔，文件夹名中间带反斜杠时误认成 `node_modules` 或 `.git`（安全视角） · 证据：改回按两种斜杠切，`search-edges.test.ts` 有 4 条变红，即下面的 M3。末尾是反斜杠的另见第一条 · 已修 b142d722
- [建议] 时钟用墙上时间，向前跳会提前超时；单次磁盘调用卡住时停不下来（安全视角） · 证据：`grepMeter` 和 `stoppable` 的代码；改动前的 Grep 也是这样 · 不修：只算建议，和以前一样
- [建议] 叫这两个名字的外部链接也记进 `passedOver`（安全视角） · 证据：规则 1 已补一句，与 `walkFiles` 一致 · 已修 4f286f54
- [建议] 挑刺评审那条记录写了本机临时文件夹的完整路径，公开仓库里没有用（汇总评审） · 证据：本文件「小程序：在本机」一行。路径里没有用户名，`public-paths` 也没有报 · 已改成「评审的临时副本」
- [建议] 入口页过期，这份 spec 的「需要你」还写着同意 D1 的花费（汇总评审） · 证据：`docs/README.md` 与 plan 的「需要你」不一致，`spec-check.py` 报「警」 · 已重新生成
既有问题：
- [既有] 名字以反斜杠结尾的文件夹，里面的文件搜不到，也不说明 · 证据：b906d74e 的 `walkFiles` 在 `/ws/foo\/c.ts` 上同样漏掉；原因也是 `joinPath`，这次没有改它。修第一条时改 `joinPath` 会连这条一起修好，搜索结果会比改动前多，要在规矩第 2 条里写明
核对过：
- fa7d9e00 把排队文件夹的查找改成直接追加，成立。看到名字 N 时，键不大于 N 的文件夹都已出队，还在等的键「M/」都大于 N，而 M 排在 N 前面，所以 M 小于 N、N 小于「M/」。M 若不是 N 的开头，两者在 M 的长度以内就分出大小，「M/」也会小于 N，矛盾；所以 N 是 M 后面接一段，而且接的第一个字符小于「/」（名字里没有「/」）。于是「N/」也小于「M/」，追加在末尾仍是从大到小。另用 399 个名字按这个顺序跑过，没有反例。
- 规则 1–10 都有对应的代码，除第一条发现外没有找到不符。验收 1–13、15、16 都有用例，读过断言，期望值没有用被测代码算；验收 9 的旧遍历与 dev 上的 `walkFiles` 逐字相同。检查器报验收 10 没有用例点名，实际有 4 条，用例名由参数拼出。
- 02 的三节和 05 的一节都有回链，02 里写到 Grep 时间预算的两处都在增补里改读。总览没有写搜索的范围，不用改。
- 改弱测试的标记：三个旧测试文件只换了取结果的写法和版本号，断言没有放宽，理由属实。
- 差异和提交说明里没有密钥，也没有未修复的安全问题。经末尾带反斜杠的文件夹走不进凭据和受保护的位置。评测记录里的系统临时路径，dev 上的同一个文件已有同样的写法。
跑过什么：kernel 全部 130 个测试文件 2 978 条（在试改 `joinPath` 的副本上）；没改过的代码上，工具、权限、提示层、子任务等 29 个文件 569 条全过；格式、lint 和类型检查通过。`pnpm evals:gate` 有 1 条不过，那时第 15 版只有 43 条记录。
没有覆盖：完整的 `pnpm check`、Electron 和 e2e、Linux、「复现」用例在旧代码上变红（留给 CI）、验收 14 没有重新测、突变视角 120 处的逐处重跑。
未完成：验收 12 的基线评测还差第 15–20 题。这一项不影响上面的结论，但合并前必须补完并通过 `pnpm evals:gate`，再用「单点核对」收口。

### 突变 M1 · fix-search-walk 验收 3 · 门禁 test
文件：packages/kernel/src/tools/builtin/files.ts
测试：packages/kernel/test/tools/search-walk.test.ts
原文：
```
if (!everywhere && UNWALKED.includes(name)) {
```
改成：
```
if (!everywhere && UNWALKED.some((unwalked) => name.includes(unwalked))) {
```

### 突变 M2 · fix-search-walk 验收 4 · 门禁 test
文件：packages/kernel/src/tools/builtin/files.ts
测试：packages/kernel/test/tools/search-walk.test.ts
原文：
```
const everywhere = unwalkedIn(approvedRoot) !== undefined
```
改成：
```
const everywhere = false
```

### 突变 M3 · fix-search-walk 验收 5 · 门禁 test
文件：packages/kernel/src/tools/builtin/files.ts
测试：packages/kernel/test/tools/search-edges.test.ts
原文：
```
return pathParts(path).segments.find(
```
改成：
```
return pathParts(path.replaceAll('\\', '/') as AbsolutePath).segments.find(
```

### 突变 M4 · fix-search-walk 验收 6 · 门禁 test
文件：packages/kernel/src/tools/builtin/grep.ts
测试：packages/kernel/test/tools/search-walk.test.ts
原文：
```
found.total === 0 ? nothingFound
```
改成：
```
found.kept.length === 0 ? nothingFound
```

### 突变 M5 · fix-search-walk 验收 7 · 门禁 test
文件：packages/kernel/src/tools/builtin/glob.ts
测试：packages/kernel/test/tools/search-walk.test.ts
原文：
```
      tick,
      passedOver,
```
改成：
```
      tick: () => void tick,
      passedOver,
```

### 突变 M6 · fix-search-walk 验收 8 · 门禁 test
文件：packages/kernel/src/tools/builtin/grep.ts
测试：packages/kernel/test/tools/search-walk.test.ts
原文：
```
    for await (const file of files) {
```
改成：
```
    const walked: WalkedFile[] = []
    for await (const file of files) walked.push(file)
    for (const file of walked) {
```

### 突变 M7 · fix-search-walk 验收 9 · 门禁 test
文件：packages/kernel/src/tools/builtin/files.ts
测试：packages/kernel/test/tools/search-walk.test.ts
原文：
```
key: `${name}/`
```
改成：
```
key: name
```

### 突变 M8 · fix-search-walk 验收 10 · 门禁 test
文件：packages/kernel/src/tools/builtin/files.ts
测试：packages/kernel/test/tools/search-walk.test.ts
原文：
```
  try {
    return await call
  } finally {
    checkSignal(signal)
  }
```
改成：
```
  const answer = await call
  checkSignal(signal)
  return answer
```

## 评审 · 2026-12-24 · 审过 9b7c98d4
结论：通过    评审：增量：只看 367168e7..9b7c98d4。第 2 轮，由写上一条记录的汇总评审复审，模型是 Opus 5.6。没有开自动合并。
突变：M1–M8 在 9b7c98d4 上逐个重放，原文都恰好一次，都以断言失败结束。为 `joinPath` 新登记 1 处（M9），变红。没有存活。
发现：
- [blocker] 文件夹名以反斜杠结尾时，默认搜索仍会走进 `node_modules` 或 `.git`，也不说明（汇总评审） · 证据：上次的复现现在回 `a.ts` 和两个文件夹自己的文件，没有一次调用落在 `node_modules` 或 `.git` 里，已写成 `search-edges.test.ts`「规则 1」两条；把 `joinPath` 改回两种斜杠都去掉，这两条变红，即 M9 · 已修 723b8e1f
- [blocker] `unwalkedIn` 把反斜杠当成路径分隔（安全视角） · 证据：M3 仍有 4 条变红 · 已修 b142d722
- [major] 两个条目取状态都抛错时，报的可能是另一个（规格视角、安全视角） · 证据：规矩第 2 条和修订记录，owner「同意放宽第 2 条」 · 已修 367168e7
- [major] 验收 4 里 `path` 是链接的两种情形没有用例（规格视角） · 证据：`subagent-run.test.ts`「验收 4」 · 已修 ba1730ea
- [major] Grep 不传 `tick` 时没有测试发现（规格视角、突变视角） · 证据：`search-walk.test.ts`「规则 5」 · 已修 ba1730ea
- [major] 从 `node_modules` 里面开始搜时跳过指向里面的链接，没有测试发现；规则 9 的三种抛错没有断言结果（突变视角） · 证据：`search-edges.test.ts`「规则 2」「规则 9」 · 已修 5d43034c
- [建议] 其余约十五处较小的测试缺口（突变视角） · 证据：见上一条记录 · 已修 5d43034c
- [建议] 时钟向前跳会提前超时；单次磁盘调用卡住时停不下来（安全视角） · 证据：见上一条记录 · 不修：只算建议，和以前一样
- [建议] 叫这两个名字的外部链接也记进 `passedOver`（安全视角） · 证据：规则 1 已写明 · 已修 4f286f54
- [建议] 挑刺评审那条记录写了本机临时文件夹的完整路径（汇总评审） · 证据：本文件里已没有这个路径 · 已修 9b7c98d4
- [建议] 入口页过期（汇总评审） · 证据：`docs/README.md` 的「需要你」已与 plan 一致 · 已修 9b7c98d4
既有问题：
- [既有] Grep 的 `glob` 不带 `/` 时只比文件名，而取文件名时把反斜杠也当成分隔：`q\a.ts` 用 `q*` 找不到，用 `a.ts` 反而找到 · 证据：`grep.ts` 的 `basename`，b906d74e 上是同一行代码；在 9b7c98d4 上跑过
- [既有] 凭据文件夹旁边名字像 `.ssh\z` 的文件夹，也按凭据处理，搜索时跳过、不说明 · 证据：`workspace.ts` 的 `sensitiveName` 比较前把反斜杠换成 `/`，b906d74e 上相同。只会多拦，不会少拦
核对过：
- 上一条记录里的既有问题（这类文件夹里的文件搜不到）随这次一起修好。
- `joinPath` 的使用者逐个看过：遍历、Delete 的定位、profile 和落盘目录、桌面端的工作区、配置、日志和数据库路径。它们要么拼的是真实路径，要么以应用自己的文件夹开头，没有依赖去掉反斜杠的。盘符和 UNC 的结果与改前相同。`/`、`//` 的结果也没变；`/\`、`/a\/`、`/a/\/` 现在保留反斜杠，只去掉末尾的 `/`。
- Delete 判定的路径和实际删除的路径一致：四个路径各跑一遍定位和执行，三个带反斜杠，一个是同名的普通文件；每次只删掉点名的那个。Read、Write、Edit、Delete 四种定位也都等于写的路径。
- 名字以反斜杠结尾的文件夹不会被当成旁边的 profile 文件夹；经这样命名的链接走到凭据，仍按凭据处理。
- 规格的「接口」、规矩第 2 条、修订记录与代码一致，在 owner 同意的范围内。Delete 跟着变对是同一个函数的结果，规格已写明。
- 总览不写路径拼接的细节，这次不用改。
跑过什么：kernel 130 个测试文件 2 982 条全过；桌面端配置、工作区、敏感路径相关的 8 个文件 244 条全过；构建、格式、lint 和类型检查通过。
没有覆盖：完整的 `pnpm check`、Electron 和 e2e、Linux、Windows、真实磁盘上的 Delete。
未完成：验收 12 的基线评测还在补跑第 15–20 题。合并前必须补完并通过 `pnpm evals:gate`，再用「单点核对」收口。

单点核对：34f677f2 · 只看 9b7c98d4..34f677f2，没有生产代码改动。结果文件只在末尾追加，第 14 版的记录逐字未动。第 15 版 61 条，20 题每题至少 3 条，版本、哈希、沙箱状态、过 56 条、没过的 5 条和 4.59 元都与本文件一致，没有密钥；去掉的 6 条与中断时的原始结果对过，结束原因都是额度用完。4f286f54 到 367168e7 只改了文档，723b8e1f 只改 `joinPath`，哈希仍是 3bb56acd，不用重跑。`pnpm evals:gate` 在 34f677f2 上通过。总参考「以后再说」那一行和 plan 属实，没有私有路径 · 通过

### 突变 M9 · fix-search-walk 验收 1 · 门禁 test
文件：packages/kernel/src/host/path.ts
测试：packages/kernel/test/tools/search-edges.test.ts
原文：
```
const trailing = base.startsWith('/') ? /\/+$/ : /[\\/]+$/
```
改成：
```
const trailing = /[\\/]+$/
```

## 验收 · 2026-12-24

- 形式：owner「可以走查」。照 owner 上次「不能后台运行吗 一直抢我窗口」的要求，全程隐藏在后台运行并录制，再把截图发给 owner 逐个场景判断。看截图是 agent 的安排，事先告诉了 owner。
- 版本：8e7a1a97 构建出的真实应用。它的文件和合并后的 dev（b44cf034）完全相同。
- 环境：macOS 26.3，Apple M5，全新的临时配置文件夹，机密放在进程内存。模型是本机脚本化的替身，没有联网和花费。场景 1、2 搜的是装过依赖的本仓库，其余是临时造的文件夹。
- 录制：本机 `.sdd/local/walkthrough/fix-search-walk/`，截图 `1.png` 到 `6b.png`、`steps.log`、可回放的 `trace-1.zip` 到 `trace-6.zip`，不进仓库。
- 预演时应用有一瞬间到了前台，运行随即被停掉。多半是关闭应用时弹出的「停止任务？」确认框带出来的。禁掉所有原生弹框后重录，没有再出现。
- owner 2026-12-26「场景 1–6 都对，fix-search-walk 改完成」。判断前收到的是全部 8 张截图：`1.png` 到 `4.png`、`5a.png`、`5b.png`、`6a.png`、`6b.png`。

| 场景 | 验收号 | 看到的 | 结论 |
|---|---|---|---|
| 1 在真实仓库里搜，不写路径 | 1、2、14 | Glob `**/*.ts` 3.8 秒，给出前 1 000 个；Grep `createLoop` 10.8 秒，找到 19 个文件；依赖里的都是 0 个。用时从模型发出调用算到收到结果 | 通过 |
| 2 路径指到 `node_modules/vitest` | 4 | 两个工具都找到里面的 `package.json`，报真实路径 | 通过 |
| 3 要找的只在依赖和 `.git` 里 | 6 | 都回没找到，并附 `Not searched: node_modules, .git.` | 通过 |
| 4 走不完的文件夹 | 7、8 | 两个工具都在 30.0 秒停下，给出已找到的 3 个；界面标「没做成」 | 通过 |
| 5 搜到一半按停止 | 10 | 界面 50 毫秒内停下，没有再请求模型 | 通过 |
| 6 删 `foo\` 里的文件 | 规格「接口」里 `joinPath` 一段 | 确认卡写的是 `foo\/x.txt`；允许后只删了它，`foo/x.txt` 内容没变 | 通过 |

没有演示、由自动测试守着的：验收 3、5、9、11、12、13、15、16，已告诉 owner。
