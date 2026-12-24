# fix-search-walk · log

## 挑刺评审 · 2026-12-24 · 审过 6f845a21

结论：不通过    评审：一个没参与起草的子 agent（Opus 5.6），读 spec、decisions、evidence、plan、相关代码、02 与 05 的条款；写了两版新遍历，与现在的 `walkFiles` 对比
小程序：在本机 `/private/tmp/claude-501/s/116291505828/scratchpad/rv-search-probe/`，因为这一轮只许改 log.md，没有放进 `research/`。`rvwalk.ts` 放进 `packages/kernel/src/tools/builtin/`，`*.test.ts` 放进 `packages/kernel/test/tools/`，然后跑 `pnpm exec vitest run --maxWorkers=2 --project kernel --disableConsoleIntercept=true packages/kernel/test/tools/rv3.test.ts`（其余同理）
突变：无（审 spec）
发现：
- [major] C1 默认不搜 `.git` 改掉了 05 的条款，spec 却写「遍历另外跳过凭据，本次不变」，`Changes` 也没列 05 · 证据：05 §硬链接、保护名单与选文件夹 把任意深度的 `.git/**` 列为会被自动执行的位置，并规定 Glob、Grep 对这些位置「照常搜（点名 (g)，D46）」；`/ws/.git/hooks/pre-commit` 现在搜得到，按新规则搜不到 · 待处理
- [major] C2 02 的改法没写全：正文没有一节给出 02 改后的全文，`Changes` 漏列 02 §内置工具的默认档位（「Glob、Grep 的遍历」也被改了）；「修改」不在流程认的增补、替换、取代之内 · 证据：docs/spec-driven-dev.md 细则第 4 条，`.sdd/spec-check.py` 的 `parse_ref_entry` 只识别那三个词。「修改」有先例（fix-broken-config、fix-image-results），但 fix-image-results 正文写了「对 02 的增补」和「对 custom-vendors 的修改」两节 · 待处理
- [major] C3 规则 4 照字面实现（看完整层再交出文件），条目很多的文件夹超时时，已看过的文件一个都交不出来；保证顺序也不需要看完整层 · 证据：`/ws/a/x.ts` 加 2 000 个同层文件，看到第 1 501 个条目时超时，看完整层交出 0 个，边看边给交出 1 499 个；两种写法在 1 650 棵随机树上的顺序和调用都与现在相同 · 待处理
- [major] C4 停止信号置位后，现有代码有两处仍会再发一次 `HostFs` 调用，spec 没写要修；验收 10 只写「遍历的」调用，没要求树里有断掉的链接，会测不出来 · 证据：Glob 在起点 `stat` 之后停止，仍调用 `realpath /ws`；在断掉的链接的 `realpath` 抛错后停止，仍调用下一个条目的 `realpath`；断链是最后一个条目时记成 `completed` · 待处理
- [major] C5 第一条规矩与规则 3 矛盾，照字面无法成立：要知道链接指向哪里，必须先对这个链接调用 `realpath` · 证据：`/ws/deps` 指进 `node_modules` 时的调用记录是 `realpath /ws; readdir /ws; realpath /ws/deps` · 待处理
- [minor] C6 规则 2 的「起点的路径」在执行器里拿不到，`q.target` 已经是真实路径；pnpm 的 `packages/a/node_modules/@s/b` 指向 `packages/b` 时，照规则 2 应当什么都不跳过，实际会跳过 · 证据：`loop/batch.ts` 传的是 `located.real`；从写的路径走得到 1 个文件，从 `locatePath` 的结果走得到 0 个 · 待处理
- [minor] C7 规则 3 的「所属的工作区文件夹」在工作区文件夹互相嵌套时有两个答案 · 证据：工作区是 `/ws` 和 `/ws/node_modules/x`，链接 `/ws/deps` 指向后者里面；两个文件夹换个先后，结果从 0 个文件变成 1 个 · 待处理
- [minor] C8 `passedOver` 会说错或误导：只有 `.git` 时也提到 `node_modules`，所以 git 仓库里几乎每次空结果都带这句；`.git` 是文件时照它说的用 Glob 会得到「不是文件夹」；`offset` 超过总数时也是「结果是空的」 · 证据：只有 `/ws/.git` 的工作区 `passedOver` 为真；本 worktree 的 `.git` 就是文件；Grep 共 2 条、`offset` 为 5 时回 `No matches found.` · 待处理
- [minor] C9 `timeUp` 叫模型收窄模式，对 Glob 没用：走多少目录与模式无关，照做会再等 30 秒 · 证据：`walkFiles` 的签名不收模式 · 待处理
- [minor] C10 已有会话的工具表是冻结的，看不到新加的说明；有结果时又不附说明，这些会话不会知道依赖没搜，spec 没写 · 证据：02 §工具目录与冻结 与不变量 11，恢复和升级后 tools 都从 Tape 取原文 · 待处理
- [minor] C11 规则 5 没写 Glob 超过 1 000 条又超时时 `timeUp`、结果、`over` 的先后，也没写找到第 1 001 条时能不能直接返回 · 证据：规则 5 原文；`over` 的文字不需要总数，此时答案已经定了 · 待处理
- [minor] C12 验收 14 没写在哪个目录跑，不同目录结果可能相反；15 秒与「给你看的一页」的「几秒内」也不一致 · 证据：本 worktree 走目录 1.6–1.8 秒，连读文件 5.3–6.2 秒；主仓库的 `.claude/worktrees` 下有 27 个带 `.pnpm-store` 的 worktree，按同样规模估算光走目录就约 40 秒（估算，没有实跑） · 待处理
- [minor] C13 「结果与改动前逐字相同」在 `stat` 抛错时不成立 · 证据：`/ws/a/x` 与 `/ws/b` 的 `stat` 都抛错时，现在报前者，按规则 4 报后者；边看边给仍报前者 · 待处理
- [minor] C18 evidence P1 的「文件数约 7.4 万」不对，应当约 29.2 万；7.4 万接近旧 Grep 超时前读过的文件数 · 证据：同一个 worktree 里现在的 `walkFiles` 返回 292 009 个文件，解真实路径 319 450 次与 P1 一致；旧 Grep 超时前读了 77 714 个 · 待处理
- [minor] C19 「本会话的落盘目录照旧能走进去」与规则 1 冲突：profile 目录放在工作区的 `node_modules` 或 `.git` 下面时，默认搜索走不进去 · 证据：`/ws/node_modules/prof/tool-output/s1/out.txt` 现在能走到，按新规则走不到；从落盘目录开始搜仍能走到 · 待处理
- [minor] C20 「怎么算做完」没有对应验收 5、10、11、12、13，停止和受保护的位置都没提；验收 9 没写期望值怎么独立算（链接和循环也要算），容易用被测代码自己算 · 证据：「给你看的一页」最后一段与「验收标准」逐号对照 · 待处理
- [建议] C14 `walkFiles` 用返回值带 `passedOver`，`for await` 会丢掉返回值，实现时容易漏 · 无证据 · 待处理
- [建议] C15 内存的说法不准：一个平铺的大文件夹仍会整层留在内存，Glob 的匹配结果也没写上限 · 无证据 · 待处理
- [建议] C16 缺验收：工作区自己在 `node_modules` 里且省略 `path`；多个工作区文件夹；Grep 超时同时有 `skipped`。plan 也没提 `sensitive.test.ts`、`volfs.test.ts` 要跟着改 `walkFiles` 的调用 · 无证据 · 待处理
- [建议] C17 工具说明的 `unless path is inside one` 没说清 path 正好是那个文件夹算不算，可写成 `unless path is such a folder or inside one` · 无证据 · 待处理
