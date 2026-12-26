# 搜索不再走进依赖目录

Status: implemented
Approved: ready · 2026-12-24 · 「fix-search-walk 改 ready」 · Claude Code 对话
Approved: implemented · 2026-12-26 · 「场景 1–6 都对，fix-search-walk 改完成」 · Claude Code 对话
Tier: heavy — 改发给模型的固定文字（提示层），按「本项目补充」第 2 条升档
Changes: 02 §内置工具与参数（增补：遍历范围、时间预算、执行期失败）；02 §内置工具的默认档位（增补：遍历另外跳过的名字）；02 §提示层：范围、位置、版本与组装（增补：两个工具的说明和结果文字）；05 §硬链接、保护名单与选文件夹（增补：默认搜索不再走进 `.git`）
Related: [05-file-bridge](../../architecture/05-file-bridge/spec.md)（遍历跳过凭据的规则不变）

## 给你看的一页

做什么：Glob 和 Grep 搜索项目时，默认不走进 `node_modules` 和 `.git`，并且边走边搜，到 30 秒就带着已找到的结果停下。

你会看到：
- 在装过依赖的项目里，搜索从几十秒或超时变成几秒，结果里不再混进依赖里的文件。
- 模型要看某个依赖的源码时，把路径指到 `node_modules` 里面，照常能搜。`.git` 也一样。
- 什么都没找到、而且跳过了这两种名字时，模型会收到一句说明，写明跳过了哪个，不会把「没搜」当成「没有」。
- 项目特别大、30 秒走不完时，两个工具都返回已找到的部分，并说明没有搜完。

不做：不照 `.gitignore` 跳过。不跳过 `dist`、`build`、`vendor` 这类文件夹，它们有时就是源码。不加设置项。不改界面。

代价和已知限制：
- 改了发给模型的固定文字，合并前要在基线模型上重跑评测，约 5 元，上限 10 元。
- 你在 05 定过「会被自动执行的位置照常搜」，`.git/hooks` 在其中。改完后默认搜不到，指明路径才行。
- 别的语言的依赖目录（比如 Python 的 `.venv`）和依赖缓存仍会走进去，靠 30 秒的上限兜底。放着几十份工作区副本的主仓库，直接搜根目录仍可能到上限。
- 你自己的文件如果放在叫这两个名字的文件夹里，默认搜不到，要指明路径。
- 升级前开始的会话，工具说明不会更新，但搜索范围会变。什么都没找到时仍会附说明；找到一部分时，模型不会知道依赖没搜。
- 直接搜整个 `node_modules` 仍然可能走不完，只返回已找到的部分。

要你定的：D1、D2 都已定为 A（2026-12-24），见 [decisions.md](./decisions.md)。

怎么算做完：默认搜索不碰这两种名字，指向里面的链接也不跟（验收 1、2、3、5）；指明路径时照常能搜（验收 4、15）；没找到时说明跳过了什么（验收 6）；到时间返回已找到的部分（验收 7、8、16）；没有这两种名字的项目，结果和以前一字不差（验收 9）；停止和各种保护照旧（验收 10、11、13）；真实仓库里 15 秒内搜完（验收 14）。

## 现象和根因

- 现象：在这个仓库的一份工作区里，不带路径的 Glob `**/*.ts` 用了 24.6 秒，Grep `createLoop` 用满 30 秒，回错误和部分结果（evidence P1）。
- 根因一：`packages/kernel/src/tools/builtin/files.ts` 的 `walkFiles` 走遍起点下的每个条目，逐个解真实路径、取状态，没有跳过依赖目录。
- 根因二：`walkFiles` 走完整棵树才返回，Grep 在那之后才第一次看表。02 写明 Grep 的时间预算包括遍历，代码没有做到。Glob 没有时间上限。
- 顺带修一处：停止信号在某次调用抛错之后置位时，现在会再多发一次 `HostFs` 调用；断链是最后一个条目时，停止会记成 `completed`。02 要求已置位就不再读。

## 外部依据

不依赖厂商或第三方的行为。现状和预计用时的实测见 [evidence.md](./evidence.md)。

## 接口

只改 kernel 的 `packages/kernel/src/tools/builtin/{files,glob,grep}.ts`、`packages/kernel/src/host/path.ts` 的 `joinPath` 和提示层版本。不改工具的参数、IPC、Tape 和 `HostFs`。

`joinPath` 的签名不变。以 `/` 开头的路径，只去掉末尾的 `/`，不再去掉末尾的反斜杠，因为在 macOS 和 Linux 上它是名字的一部分。盘符和 UNC 路径照旧两种都去掉。Delete 用它定位要删的文件，所以也跟着改对：以前 `foo\` 里的文件会定位到 `foo` 里的同名文件。

```ts
// files.ts
/** Names a search does not go into, unless it starts inside one. */
export const UNWALKED: readonly string[] = ['node_modules', '.git']
/** How long one search may take, the walk included. `GREP_TIME_BUDGET_MS` keeps its name and is this. */
export const SEARCH_TIME_BUDGET_MS = 30_000
export interface WalkOptions {
  readonly signal: AbortSignal
  /** Runs before each entry is looked at, and may throw to end the walk. */
  readonly tick?: () => void
  /** Collects the names passed over (rules 1 and 3), each once. */
  readonly passedOver?: Set<string>
}
/** The files under `root`, one at a time, in the order of their whole paths. */
export function walkFiles(
  fs: HostFs, root: AbsolutePath, scope: PathScope, options: WalkOptions,
): AsyncGenerator<WalkedFile, void>
```

发给模型的文字：
- 两个工具的说明末尾都加：`Anything named node_modules or .git is not searched unless path is such a folder or inside one.`
- `passedOver`，两个工具相同：`Not searched: {names}. To search there, set path to such a folder.`，`{names}` 按 `UNWALKED` 的顺序列出实际跳过的名字，用 `, ` 隔开。
- Glob 新增 `timeUp`：`The search took longer than {seconds} seconds and was stopped. Narrow the path.`，走多久与模式无关，所以不提模式。新增 `foundBefore`，与 Grep 的相同。Grep 的两句不变。

### 规则

1. **按名字跳过。** 条目的名字正好是 `UNWALKED` 里的一个（区分大小写），就跳过，不管它是文件夹、文件还是链接，任意深度都一样。只看 `readdir` 给的名字，不对这个条目调用任何 `HostFs` 方法。所以它自己是指向工作区外的链接时，也记进 `passedOver`。
2. **从里面开始。** 执行器拿到的起点已经是真实路径。它有一段正好是 `UNWALKED` 里的名字时，这次遍历规则 1、3 都不用，里面嵌套的同名文件夹也照常走。省略 `path` 时起点是第一个工作区文件夹，同样这样判断。写的路径经过 `node_modules`、真实位置却在外面时（比如 pnpm 指向同仓库另一个包的链接），按外面算。
3. **指向里面的链接。** 名字不在 `UNWALKED` 里的条目，解出的真实路径与「上一级的真实路径加名字」不同，就是链接。先照现在的规则跳过凭据和指向工作区外的链接，这两种不记进 `passedOver`；剩下的链接，真实路径里有一段是 `UNWALKED` 里的名字，就跳过，不再取状态。记进 `passedOver` 的是最前面那一段的名字。另一个工作区文件夹自己就在这两种名字下面时，指向它里面的链接也一样跳过。
4. **边走边给。** 每走到一个文件就交给工具，不等走完，也不等看完这一层。顺序仍是完整路径的码元升序：同一层按名字从小到大逐个看；文件看完就交出；文件夹先记下，等下一个名字大于「文件夹名加 `/`」，或这一层看完时，再走进去；几个都在等时，按「名字加 `/`」从小到大走。一个文件经几条路径都走得到时，每条路径各报一次，报走到它时的路径，和现在一样。
5. **时间。** 从执行器开始执行算起，看每个条目之前查一次时间，超过 `SEARCH_TIME_BUDGET_MS` 就停，回 is_error、`completed`：内容是 `timeUp`，已有结果时后面空一行接 `foundBefore`，换行后接结果，每行一条。Grep 在匹配时的计时、`head_limit`、`offset` 和跳过长行的说明都照现在的写法。
6. **Glob 找够就停。** 匹配到第 `GLOB_RESULT_LIMIT` 加 1 个时，立刻按成功返回前 `GLOB_RESULT_LIMIT` 个和 `over`，不再往下走。所以超时和 `over` 不会同时出现；第 1 001 个之后才会碰到的抛错，也不再报。
7. **说明跳过了什么。** 正常走完、匹配总数为 0、并且跳过了至少一个名字时，在 `none` 后面空一行加上 `passedOver`。Grep 另有跳过长行的说明时，它接在最后。Grep 的 `offset` 超过总数时，匹配总数不是 0，不加。
8. **停止。** 从执行器的第一次 `HostFs` 调用起，每次调用返回或抛错之后，都先查停止信号，再做别的。已置位就不再调用，工具结果的 `state` 是 `aborted`，内容为空，和现在一样。
9. **抛错。** 列不出来的子文件夹、断链和循环链接静默跳过；起点列不出来、任何条目取状态抛错，整次搜索报错结束，都和现在一样。Grep 读某个文件时出错，照旧跳过那个文件，不报。
10. **版本。** `PROMPT_LAYER_VERSION` 从 14 到 15，登记新哈希，重跑基线评测。

## 对 02 的增补

1. **内置工具与参数**。「Glob、Grep」一条，在「遍历不跟随指向工作区外的链接」之后加规则 1–3。「执行期失败」里的「Grep 超出时间预算」，改读作「Glob、Grep 超出时间预算」。「时限」里的「文件工具除 Grep 的时间预算外不设时限」，改读作「文件工具除 Glob、Grep 的时间预算外不设时限」；第 ② 界对两个工具都适用，遍历期间每个条目之前也查。Glob 结果按路径码元升序不变。
2. **内置工具的默认档位**。「Glob、Grep 的遍历」除跳过判为 `protected` 的子树和文件，另按规则 1、3 跳过，同样不问、不报错。本会话落盘目录仍能走进去；它自己就在这两种名字的文件夹里面时，要从里面开始搜。
3. **提示层：范围、位置、版本与组装**。工具说明和结果文字按「接口」一节增改。恢复和升级后的会话照旧用 Tape 里冻结的工具说明，不补发。

## 对 05 的增补

「硬链接、保护名单与选文件夹」写「会被自动执行的位置与有多个名字的文件照常搜」（D46）。`.git` 下的这些位置不再包含在默认搜索里，从 `.git` 里面开始搜时照旧。其余会被自动执行的位置、Read 和写入时的规则都不变。

## 一直要成立的规矩

- 按规则 1 跳过的条目，没有一次 `HostFs` 调用的路径是它或在它里面。按规则 3 跳过的链接，只有一次解真实路径。
- 起点下没有 `UNWALKED` 里的名字、没有指向里面的链接、也没有超时时，两个工具的结果与改动前逐字相同，顺序相同；抛错结束的搜索照样抛错结束。三处例外：有多个条目会抛错时，报的可以是另一个；规则 6 提前返回之后的抛错不再报；名字以反斜杠结尾的文件夹，里面的文件现在搜得到。
- 受保护的位置、凭据、指向外面的链接、循环链接照旧跳过。
- 停止信号在任意一次 `HostFs` 调用之后置位，都不再有新的调用，记 `aborted`。
- 两个工具用同一份名单、同一个时间上限、同一句 `passedOver`。
- 超时返回的 Glob 结果，是完整结果里按顺序排在最前面的一段。
- 没有超时、没有抛错、正常走完时，每种 `HostFs` 方法的调用次数都不比改动前多。

## 防谁和怎么定级

- 保护什么：主进程不被一次搜索占住几十秒；模型不把「没搜」当成「没有」。
- 边界：工作区里的文件名和链接不可信，可以是任意名字和任意多。
- 防谁：没有专门的攻击者。防的是大项目，和故意堆很多文件的项目。
- 不防什么：有人把想藏的内容放进叫 `node_modules` 或 `.git` 的文件夹。模型收到说明后可以指明路径去搜，读文件的工具不受影响。30 秒以内占用磁盘也不防。
- 资源预算：一次搜索最多 30 秒，遍历算在内。遍历只留住当前这条路径上各层的条目名，平铺的大文件夹仍会整层留在内存。Glob 最多留 `GLOB_RESULT_LIMIT` 加 1 条结果。
- 定级：走进该跳过的文件夹，或漏掉不该跳过的文件而不说明，属 blocker。超时后不返回已找到的部分，或停止信号置位后仍在读，属 major。顺序变了属 major。说明措辞属建议。

## 验收标准

除非另外写明：用内存宿主，记录每次 `HostFs` 调用；工作区是 `/ws`，任务形态；文件内容都是一行 `needle`；「默认搜索」是省略 `path`。Glob 的模式是 `**/*`，Grep 的模式是 `needle`、其余参数用默认值，所以两个工具的结果都是每行一个文件路径。参数 `path` 是链接时，报真实路径；遍历中经链接走到的文件，报走到它时的路径。

`none`、`over`、`foundBefore`、`timeUp`、`passedOver` 引用代码里的常量断言，另有一条用例把新增的几句写死。时钟用执行器收到的 `clock` 的替身，在指定那次 `HostFs` 调用返回时拨到 30 秒之后。「改动前」的对照，用测试里保留的一份旧 `walkFiles` 算。

1. `/ws` 里有 `src/a.ts`、`node_modules/x/b.ts`、`.git/c.ts`。默认搜索，Glob 只回 `/ws/src/a.ts`；没有一次调用的路径是 `/ws/node_modules`、`/ws/.git` 或在它们里面。
2. 同一个工作区，默认搜索，Grep 只回 `/ws/src/a.ts`，调用记录同验收 1。
3. 嵌套的 `/ws/packages/p/node_modules/x/b.ts` 也跳过；名字是 `node_modules` 或 `.git` 的普通文件、链接也跳过。`node_modules2`、`my.git`、`.github`、`.gitignore`、`Node_Modules` 照常搜。
4. `path` 是 `/ws/node_modules`、`/ws/node_modules/x`、`/ws/.git` 时，里面的文件都能找到，包括再嵌套一层 `node_modules` 里的。`path` 是指向 `/ws/node_modules/x` 的链接时也一样。`path` 写成 `/ws/packages/a/node_modules/b`、它是指向 `/ws/packages/b` 的链接时，找到 `packages/b` 自己的文件，不走进 `packages/b/node_modules`。
5. `/ws/deps` 是指向 `/ws/node_modules/x` 的链接，`/ws/alias` 是指向 `/ws/src` 的链接。默认搜索走进 `alias`，不走进 `deps`；对 `/ws/deps` 只有一次解真实路径，没有取状态。
6. 默认搜索一个不存在的词或名字：跳过了 `node_modules` 和 `.git` 时，两个工具都回 `none`、空行、列出两个名字的 `passedOver`；只跳过 `.git` 时只列 `.git`；没跳过时只回 `none`。有匹配时没有 `passedOver`。Grep 有 2 条匹配、`offset` 是 5 时也没有。
7. `/ws/a/` 下有 2 000 个文件，时钟在第 1 500 个文件取状态返回时拨过 30 秒。Glob `**/*x*`（全部文件里有 4 个匹配，3 个在前 1 500 个里）回 is_error、`completed`，内容是 `timeUp`、`foundBefore` 和这 3 条路径；之后没有新的 `HostFs` 调用。一个都没匹配时只有 `timeUp`。
8. 同一个文件夹，只有 4 个文件含 `needle`，3 个在前 1 500 个里。时钟在第 1 500 个文件读完时拨过 30 秒：Grep 回 is_error，内容是 `timeUp`、`foundBefore` 和前面读完的文件里的匹配；这 3 个都不是第 1 500 个。时钟改在第 1 500 个文件取状态返回时拨，回的仍是这 3 个匹配；旧写法这时一条结果都没有，所以「复现」用例断言这一半。
9. 随机生成 500 棵没有这两个名字的目录树，名字里有 `-`、`.`、空格、`!`、大写和非英文字符，有工作区内的链接、循环链接和断链。每棵树应当找到的路径不超过 200 条，经链接重复的也算在内。生成器自己记下这些路径，不调用被测代码：断链不算；链接指向走到它的这条路径上某一层的真实位置时不算；其他链接照它指向的内容算一遍。两个工具的结果与排好序的期望完全相同，每种 `HostFs` 方法的调用次数不比旧 `walkFiles` 的写法多。
10. 从执行器的第一次 `HostFs` 调用起，在每一次调用返回或抛错时各置位一次停止信号：`state` 都是 `aborted`，内容为空，之后没有新的调用。用两棵树：一棵有列不出来的子文件夹和两个断链，其中一个排在最后；另一棵有一个取状态会抛错的条目。
11. 受保护的位置、凭据文件夹、指向 `/ws` 外面的链接和循环链接仍被跳过，样例沿用 `files.test.ts` 和 `sensitive.test.ts`；`path` 指到本会话的落盘目录时仍能搜。指向工作区外 `/out/node_modules/x` 的链接，没有匹配时不附 `passedOver`。
12. 两个工具的说明都有新加的一句；`PROMPT_LAYER_VERSION` 是 15，哈希与登记的一致，15 版的基线评测结果放在 `docs/evals/results/`，`pnpm evals:gate` 通过。
13. 用脚本化的模型派一个子任务，子任务里默认搜索 Glob、Grep 各一次：两次的工具结果和 `HostFs` 调用记录同验收 1、2。其余规则走同一个执行器，不另测。
14. （人工）在只有一份工作区、装过依赖的 Tenon 仓库根目录，用真实磁盘跑 Glob `**/*.ts` 和 Grep `createLoop`，都在 15 秒内正常返回，不是超时；Glob 带 `over` 提前停也算正常。各连跑 3 次，取最慢的一次。另跑一次 Glob `**/*.nothing`，量走完整棵树的用时。机器、用时和文件数记进 log.md。
15. 工作区是 `/p/node_modules/ws`，默认搜索照常找到里面的全部文件，包括它自己的 `node_modules`。工作区有 `/ws` 和 `/ws2` 两个文件夹时，默认搜索只搜 `/ws`；`/ws` 里指向 `/ws2/node_modules/x` 的链接不走进去，指向 `/ws2/src` 的照常走进去。
16. `/ws` 有 1 500 个匹配的文件，最后还有一个取状态会抛错的条目：Glob 回前 1 000 个和 `over`，不是 is_error，找到第 1 001 个之后没有新的 `HostFs` 调用。Grep 超时之前有一个文件因为行太长被跳过：结果依次是 `timeUp`、`foundBefore`、已找到的匹配、那段跳过说明。

## 开放问题

（无）

## 修订记录

- 2026-12-24 · 规则 1 · 澄清：叫这两个名字的链接指向工作区外时，也记进 `passedOver`。行为不变 · 依据：安全视角评审的建议 S2
- 2026-12-24 · 一直要成立的规矩第 2 条 · 放宽：有多个条目会抛错时，报的可以是另一个。规则 4 先看完名字再走进文件夹，先碰到的抛错就可能不同 · owner 2026-12-24「同意放宽第 2 条」 · 依据：log.md 的 S1
- 2026-12-24 · 接口、一直要成立的规矩第 2 条 · 改动范围加上 `joinPath`：名字以反斜杠结尾的文件夹，里面的文件现在搜得到，删除也定位正确 · owner 2026-12-24「同意加进去」 · 依据：汇总评审（审过 367168e7）的 blocker
- 2026-12-24 · 开放问题 · 要不要再加别的依赖目录，挪进总参考「以后再说」 · PR yiongq/tenon#182 合并后收尾
