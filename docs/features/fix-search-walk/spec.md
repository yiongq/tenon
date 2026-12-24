# 搜索不再走进依赖目录

Status: draft
Tier: heavy — 改发给模型的固定文字（提示层），按「本项目补充」第 2 条升档
Changes: 02 §内置工具与参数（修改：Glob、Grep 的遍历范围，Glob 也有时间预算，Grep 的时间预算从遍历算起）；02 §提示层：范围、位置、版本与组装（增补：两个工具的说明和结果文字）
Related: [05-file-bridge](../../architecture/05-file-bridge/spec.md)（遍历另外跳过凭据，本次不变）

## 给你看的一页

做什么：Glob 和 Grep 搜索项目时，默认不走进 `node_modules` 和 `.git`，并且边走边搜，到 30 秒就带着已找到的结果停下。

你会看到：
- 在装过依赖的项目里，搜索从几十秒或超时变成几秒，结果里不再混进依赖里的文件。
- 模型要看某个依赖的源码时，把路径指到 `node_modules` 里面，照常能搜。
- 什么都没找到、而且跳过了这两种文件夹时，模型会收到一句说明，不会把「没搜」当成「没有」。
- 项目特别大、30 秒走不完时，两个工具都返回已找到的部分，并说明没有搜完。

不做：不照 `.gitignore` 跳过。不跳过 `dist`、`build`、`vendor` 这类文件夹，它们有时就是源码。不加设置项。不改界面。

代价和已知限制：
- 改了发给模型的固定文字，合并前要在基线模型上重跑评测，约 5 元，上限 10 元。
- 别的语言的依赖目录（比如 Python 的 `.venv`）和依赖缓存仍会走进去，靠 30 秒的上限兜底。
- 你自己的文件如果放在叫这两个名字的文件夹里，默认搜不到，要指明路径。
- 直接搜整个 `node_modules` 仍然可能走不完，只返回已找到的部分。

要你定的：D1，见 [decisions.md](./decisions.md)。

怎么算做完：默认搜索不碰这两种文件夹（验收 1、2、3）；指明路径时照常能搜（验收 4）；没找到时说明跳过了什么（验收 6）；到时间返回已找到的部分（验收 7、8）；没有这两种文件夹的项目，结果和以前一字不差（验收 9）；真实项目里几秒内搜完（验收 14）。

## 现象和根因

- 现象：在这个仓库里，不带路径的 Glob `**/*.ts` 用了 24.6 秒，Grep `createLoop` 用满 30 秒，回错误和部分结果（evidence P1）。
- 根因一：`packages/kernel/src/tools/builtin/files.ts` 的 `walkFiles` 走遍工作区的每个条目，逐个解真实路径、取状态，没有跳过依赖目录。02 只规定跳过受保护的位置和指向外面的链接。
- 根因二：`walkFiles` 走完整棵树才返回，Grep 在那之后才第一次看表。02 写明 Grep 的时间预算包括遍历，代码没有做到。Glob 没有时间上限。

## 外部依据

不依赖厂商或第三方的行为。现状和预计用时的实测见 [evidence.md](./evidence.md)。

## 接口

只改 kernel 的 `packages/kernel/src/tools/builtin/{files,glob,grep}.ts` 和提示层版本。不改工具的参数、IPC、Tape 和 `HostFs`。

```ts
// files.ts
/** Names a search does not go into, unless it starts inside one. */
export const UNWALKED: readonly string[] = ['node_modules', '.git']
/** How long one search may take, the walk included. `GREP_TIME_BUDGET_MS` keeps its name and is this. */
export const SEARCH_TIME_BUDGET_MS = 30_000
/** The files under `root`, one at a time, in the order of their whole paths. `tick` runs before each entry and may throw. */
export function walkFiles(
  fs: HostFs, root: AbsolutePath, scope: PathScope, signal: AbortSignal, tick?: () => void,
): AsyncGenerator<WalkedFile, { readonly passedOver: boolean }>
```

发给模型的文字，两个工具相同：
- 工具说明末尾加一句：`Folders named node_modules or .git are not searched unless path is inside one.`
- `passedOver`：`Folders named node_modules or .git were not searched. To search one, set path to it.`
- Glob 新增 `timeUp`、`foundBefore`，文字与 Grep 现有的相同。

### 规则

1. **跳过。** 遍历到一个条目，名字正好是 `UNWALKED` 里的一个（区分大小写），就跳过它，不管它是文件夹、文件还是链接。只看名字，不对它调用任何 `HostFs` 方法。任意深度都一样。
2. **从里面开始。** 起点的路径或起点的真实路径里，有一段正好是 `UNWALKED` 里的名字，这次遍历就一个都不跳过，里面嵌套的同名文件夹也照常走。省略 `path` 时起点是第一个工作区文件夹，同样按这条判断。
3. **链接。** 名字不在 `UNWALKED` 里的链接，真实路径在它所属的工作区文件夹之下有一段是 `UNWALKED` 里的名字，也跳过。规则 2 成立时不查。链接的其他规则不变。
4. **边走边给。** 每走到一个文件就交给工具，不等走完。顺序仍是完整路径的码元升序：同一个文件夹里的条目，文件夹按「名字加 `/`」参加排序。要先知道哪些是文件夹，所以先看完这一层的条目，再往下走。
5. **时间。** 从开始执行算起，超过 `SEARCH_TIME_BUDGET_MS` 就停。看每个条目之前查一次时间。两个工具都回 is_error、`completed`，内容是 `timeUp`；已有结果时，后面接 `foundBefore` 和结果。Glob 的结果仍最多 `GLOB_RESULT_LIMIT` 条，多了照旧附 `over`。Grep 在匹配时的计时、跳过长行的说明都不变。
6. **说明跳过了什么。** 正常走完、结果是空的、并且按规则 1 或 3 至少跳过了一个条目时，在 `none` 后面空一行加上 `passedOver`。有结果时不加。
7. **版本。** `PROMPT_LAYER_VERSION` 从 14 到 15，登记新哈希，重跑基线评测。

## 一直要成立的规矩

- 起点不在里面时，没有一次 `HostFs` 调用的路径落在被跳过的条目里，对条目本身也没有。
- 工作区里没有 `UNWALKED` 里的名字、也没有超时时，两个工具的结果与改动前逐字相同，顺序也相同。
- 受保护的位置、凭据、指向外面的链接、循环链接照旧跳过，本会话的落盘目录照旧能走进去。
- 停止信号在任意两次 `HostFs` 调用之间置位后，不再有新的调用，记 `aborted`。
- 两个工具用同一份名单、同一个时间上限、同一段说明。
- 超时返回的 Glob 结果，是完整结果里按顺序排在最前面的一段。

## 防谁和怎么定级

- 保护什么：主进程不被一次搜索占住几十秒；模型不把「没搜」当成「没有」。
- 边界：工作区里的文件名和链接不可信，可以是任意名字和任意多。
- 防谁：没有专门的攻击者。防的是大项目，和故意堆很多文件的项目。
- 不防什么：有人把想藏的内容放进叫 `node_modules` 的文件夹。模型收到说明后可以指明路径去搜，读文件的工具不受影响。30 秒以内占用磁盘也不防。
- 资源预算：一次搜索最多 30 秒，遍历算在内。遍历只在内存里留住当前这条路径上各层的条目名，不再留整棵树。
- 定级：走进被跳过的文件夹，或漏掉没被跳过的文件而不说明，属 blocker。超时后不返回已找到的部分，或停止信号置位后仍在读，属 major。顺序变了属 major。说明措辞属建议。

## 验收标准

用内存宿主，记录每次 `HostFs` 调用。工作区是 `/ws`，任务形态。

1. `/ws` 里有 `src/a.ts`、`node_modules/x/b.ts`、`.git/c.ts`。Glob `**/*.ts` 只回 `/ws/src/a.ts`；没有一次调用的路径在 `/ws/node_modules` 或 `/ws/.git` 上或里面。
2. 三个文件都含 `needle`。Grep `needle` 只回 `/ws/src/a.ts`，调用记录同验收 1。
3. `/ws/packages/p/node_modules/x/b.ts` 这样嵌套的也跳过；名字是 `node_modules` 或 `.git` 的文件、链接也跳过。`node_modules2`、`my.git`、`.github`、`.gitignore`、`Node_Modules` 照常搜。
4. `path` 是 `/ws/node_modules`、`/ws/node_modules/x`、`/ws/.git`，以及一个真实位置在 `/ws/node_modules/x` 的链接时，里面的文件都能找到，嵌套的 `node_modules` 里的也能。
5. `/ws/deps` 是指向 `/ws/node_modules/x` 的链接，`/ws/alias` 是指向 `/ws/src` 的链接。默认搜索只走进 `alias`。
6. 默认搜索没有匹配：有被跳过的条目时，两个工具都回 `none`、空行、`passedOver`；没有时只回 `none`。有匹配时没有 `passedOver`。
7. 时钟在走到第 3 个文件之后超过 30 秒：Glob 回 is_error、`completed`，内容是 `timeUp`、`foundBefore` 和前面已匹配的路径；之后没有新的 `HostFs` 调用。一个都没匹配时只有 `timeUp`。
8. 时钟在遍历中途超过 30 秒：Grep 回 is_error，带着已搜过的文件里的匹配。改动前同样的情形一条结果都没有。
9. 随机生成 500 棵没有这两个名字的目录树，名字里有 `-`、`.`、空格、`!`、大写和非英文字符，有工作区内的链接：两个工具的结果等于「走完所有文件、按完整路径排序」算出来的期望值。
10. 停止信号在遍历的每一次 `HostFs` 调用之后各置位一次：都记 `aborted`，之后没有新的调用。
11. 受保护的位置、凭据文件夹、指向 `/ws` 外面的链接和循环链接仍被跳过；本会话的落盘目录仍能搜。
12. 两个工具的说明都有新加的一句；`PROMPT_LAYER_VERSION` 是 15，哈希与登记的一致，15 版有通过门禁的基线评测结果。
13. 子任务里的 Glob、Grep 同样按规则 1 跳过。
14. （人工）在装过依赖的 Tenon 仓库里，用真实磁盘跑 Glob `**/*.ts` 和 Grep `createLoop`，都在 15 秒内正常返回，不是超时。用时记进 log.md。

## 开放问题

- 要不要再加别的依赖目录（比如 `.venv`、`.pnpm-store`）。等有真实的慢搜索例子时，由 owner 定。

## 修订记录
