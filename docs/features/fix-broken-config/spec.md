# 配置文件写坏后，保存前先留一份

Status: implemented
Approved: ready · 2026-12-24 · 「fix-broken-config改ready」 · Claude Code 对话
Approved: implemented · 2026-12-24 · 「合并后 fix-broken-config 改完成」 · Claude Code 对话
Tier: heavy — 修的是用户设置丢了找不回来的问题，按「删了找不回的数据」升档
Changes: custom-vendors §config.json 的 `customVendors`（T8）（修改：「已知局限（接受）」里手改到解析不了就丢全部实例的一条）；00 §本地持久化布局（增补：`config.kept-*.json`）
Related: [custom-vendors](../custom-vendors/spec.md)（坏条目怎么读）；[03-mcp-host](../../architecture/03-mcp-host/spec.md)（连接器条目）；[04-sandbox](../../architecture/04-sandbox/spec.md)（域名条目）

## 给你看的一页

做什么：`config.json` 里有 Tenon 读不出来的内容时，下次保存设置之前，先把原文件原样留一份副本，再保存。

你会看到：
- 手改时多打一个逗号，整份文件读不出来。Tenon 照旧按默认设置运行。下次写设置之前，原来的文件会以 `config.kept-<16 位编号>.json` 留在同一个文件夹里。写设置多半是因为你改了一项，连接器第一次连上时也会自动写。
- 只写坏其中一条，比如一个自定义厂商，其余设置照常使用。下次保存时那一条会从 `config.json` 里消失，副本里还有。
- 从更新的版本退回来，这个版本不认识的设置同样会留在副本里。
- 副本写不下来，这次保存就失败，原文件不动。

想找回时，先退出 Tenon。副本在「帮助 → 打开日志文件夹」的上一层文件夹里。有几份时，以日志里最后一条 `config-kept` 写的文件名为准，修改时间只作参考。
- 只丢了一两条：从副本里把那一条抄回 `config.json`，改好写坏的地方。其余设置不受影响。
- 整份都要回来：先把现在的 `config.json` 改名留着，再复制一份副本，改好后命名为 `config.json`。
- 自定义厂商和连接器的 key 在钥匙串里，一般不用重填，例外见下面。

不做：不加界面提示。不自动修复，不自动恢复，不自动删除副本。不改变读不出来时按什么设置运行。

代价和已知限制：
- 设置变回默认时，界面不会说明原因，只有日志里有一行副本的文件名。
- 整份放回会把留副本之后改过的设置一起退回去，包括已经撤销的文件夹授权、改回手动的审批档和删掉的厂商。
- 留副本之后删除过的厂商，整份放回后会再出现，但 key 已经没有了，要重填。连接器丢失后又重建或删除了同名的，原来的 key 也一样。
- 有时只是写法不同，比如域名写了大写，也会多留一份小文件。每次写坏最多多一份。
- 手改时把 key 直接写进了 `config.json`，副本里也会有。副本只有你的系统账户能读写。agent 的文件工具和沙箱里的命令读不到它，沙箱没启动时的命令和连接器进程可以，和 `config.json` 一样。
- 同一个设置在文件里写了两遍，只认后一遍，前一遍不算读不出来，不会因此留副本。
- 在 Tenon 读完文件、写回之前的一瞬间，编辑器又存了一次，那一次的内容仍会被盖掉。
- 更早的版本没有这个保护。

要你定的：D1 已定为 A（2026-12-24），见 [decisions.md](./decisions.md)。批准这份规格，也就是同意改掉自定义厂商规格里「改坏后丢设置」那条已接受的局限。

怎么算做完：整份写坏和只写坏一条，原文件都能一字不差地找回（验收 1、2、3）；正常使用不会多出文件（验收 4）；副本留不下来就不保存（验收 5）；照上面两种办法都能找回丢的内容（验收 10）；副本别人读不到（验收 13）。

## 现象和根因

- 现象：手改 `config.json` 写错后，应用能打开，但设置都是默认的。之后改任何一项设置，原文件就被默认值盖掉，自定义厂商、连接器、文件夹授权、网络白名单都没了，也没有任何提示。
- 根因：`apps/desktop/src/main/host/profile.ts` 的 `readConfigHeld` 遇到解析不了的文件就返回默认值，遇到坏条目就丢掉那一条，只有返回值，没有告诉调用方「有内容没读出来」。`writeConfigHeld` 拿返回值合上改动，整份写回，没读出来的内容就此消失。
- 影响：实测见 [evidence.md](./evidence.md) 的 P1。读文件本身失败（比如句柄用尽）的情形已经修过，保存会拒绝，不在这里。

## 外部依据

不依赖厂商或第三方的行为。现有代码的实测见 [evidence.md](./evidence.md) 的 P1。

## 接口

只改主进程的 `apps/desktop/src/main/host/profile.ts` 和 `apps/desktop/src/main/host/fs.ts`。不改 IPC、配置的形状和 kernel。

```ts
/** What one read of the file under the lock says, and whether a save would lose something it holds. */
interface HeldConfig {
  readonly config: Config
  /** The file's bytes, when not everything in them came through the read; null otherwise. */
  readonly unread: Uint8Array | null
}
/**
 * Where a file about to be saved over is kept: `<profileDir>/config.kept-<16 hex of its SHA-256>.json`,
 * the first 16 in lower case. `nth` counts from 1, which adds nothing; 2 adds `-2` before `.json`.
 */
export function keptConfigPath(identity: HostIdentity, bytes: Uint8Array, nth?: number): AbsolutePath
/**
 * The copy could not be made, so nothing was saved. Its message is
 * `config.json was not saved: what it holds could not be kept (<code, or unknown>)`; what the system
 * said, paths included, is only in `cause`.
 */
export class ConfigNotKeptError extends Error {}

// apps/desktop/src/main/host/fs.ts: `mode` is what the file is created with; without it, as today.
replaceFile(path: AbsolutePath, data: Uint8Array | string, opts?: { mode?: number }): Promise<void>
```

`readConfig`、`readConfigHeld`、`writeConfig`、`writeConfigHeld` 的签名和返回值不变。

迁移和回退：只会多出文件，`config.json` 的格式不变。旧版本不认识副本，也不会动它。回退到旧版本后没有这个保护。

### 规则

1. **什么算没读出来。** 只读一次文件的字节，按桌面端现在的读法解出文字：文件开头的 BOM 留着，无效的字节换成 U+FFFD。所以桌面端读到的设置不变，带 BOM 的文件仍然解析不了。下面任何一条成立，就算有内容没读出来：
   - 字节不是有效的 UTF-8。
   - 文字解析不了，或解析出来不是一个对象。
   - 解析出来的内容和 `readConfigHeld` 返回的设置对比，有任何一处不在，或值不同。对象按自己的键逐个比，列表要长度相同并按位置逐个比，其余要完全相等。设置里多出来的默认值不算。
2. **空文件不算。** 没有字节，或只有空白字符和文件开头的 BOM 时，没有东西可丢，不留副本。
3. **什么时候留。** 只在 `writeConfigHeld` 里、持有配置锁时，写 `config.json` 之前。只读不写的路径不留。因为所有保存都经过这个函数，各处保存入口不用改。
4. **怎么留。** 文件名由内容决定，编号从 1 起。用不跟随链接的 `HostFs.identity` 看那个名字：
   - 没有被占用：把规则 1 读到的字节原样写进去。桌面端先写同目录的临时文件再改名，权限 0600。
   - 是普通文件，内容相同：就是同一份，不再写。
   - 是普通文件但内容不同，或没有权限读（`EACCES`）；是文件夹；是链接，不管指向什么：不动它，编号加一，再看下一个名字。
   - 看名字时出错，或读它时遇到 `EACCES` 以外的错误：按规则 5 处理，不再往下试。
5. **留不下来。** 写副本出错时，`writeConfigHeld` 抛出 `ConfigNotKeptError`，信息的写法见「接口」。`config.json` 不动，写入计数（`configGeneration`）不加，也不通知 `watchConfig` 的监听者。副本写好后，写 `config.json` 出的错照今天的样子抛出。先写钥匙串的入口，留下的状态和今天写 `config.json` 失败时一样。
6. **日志。** 每次留好副本，或确认已有同一份之后，用单独的来源记一行，即 `appLog.line('config-kept', 'warn')`。日志按来源限制每分钟 60 行，这样不和坏条目的日志抢。文字是：`[config] config.json holds something that could not be read; kept as <文件名> before saving over it`。不记内容，不记路径。

## 一直要成立的规矩

- 按规则 1、2 判为有内容没读出来的 `config.json`，被覆盖之前，同一个文件夹里已经有一份字节相同的副本。
- 这个版本写出的 `config.json`，再读再存都不产生副本。
- Tenon 不删除、不改写任何 `config.kept-*.json`，不管是谁写的。只在核对同名的那一份时读它，从不拿它当设置。
- 副本在 `profileDir` 里，和 `config.json` 受同样的保护：agent 的文件工具和沙箱里的命令都读不到。沙箱那一半由现有的 `profileDir` 禁读测试守着。桌面端新写的副本权限是 0600。
- 副本那一行日志和 `ConfigNotKeptError` 里没有 `config.json` 的内容，也没有任何路径。
- 桌面端读到的设置和改动前完全相同：同一份文件，`readConfig` 的结果不变。

## 防谁和怎么定级

- 保护什么：用户的设置，怕丢。副本里的内容，怕被 agent 或日志带出去。
- 边界：`config.json` 可能被用户、编辑器或别的版本的 Tenon 写成任何样子，读的时候逐项校验。
- 防谁：没有攻击者。防的是手误、编辑器存了一半、新旧版本混用。
- 不防什么：能以用户身份写这个文件夹的程序，它本来就能直接改 `config.json`。磁盘损坏。以上两种由系统和用户自己的备份兜底。同一个键写了两遍时丢掉的前一遍：解析器不报告，见「代价和已知限制」。
- 资源预算：文件只读一次。对比的深度不超过设置本身的层数，对比和算编号都只过一遍内容。不另设大小上限，文件是用户自己的，读取本来就没有上限。
- 定级：没读出来的内容被盖掉而没有副本，或副本与原文件不同，属 blocker。副本失败后仍然保存，属 blocker。日志带出文件内容，属 blocker。正常使用时反复多出副本，或一次写坏多出两份，属 major。副本能被同机的其他账户读到，属 major。日志措辞属建议。

## 验收标准

除非另外写明：
- 样例沿用 `apps/desktop/test/config-read-failure.test.ts` 的 `SEED`：两个自定义厂商、两个连接器、一个域名、两个文件夹授权。「整份写坏」是在它的 JSON 最后多一个逗号；「只写坏一条」是第二个厂商的 `displayName` 是空字符串。
- 「保存」是调用 `writeConfig`，把语言改成 `en`；「读」是调用 `readConfig`。钥匙串用宿主的替身。期望值直接写在测试里。

1. 整份写坏，保存一次：再读等于默认设置加上新语言；同一个文件夹里多出一个 `config.kept-*.json`，字节与原文件相同。写 `config.json` 的那一刻，副本已经在。
2. 只写坏一条，保存一次：再读，第一个厂商、两个连接器和其余设置都在；副本的字节与原文件相同，里面有第二个厂商。
3. 下面每一种都各留一份字节相同的副本：一个连接器的 `displayName` 是空字符串；白名单里多一条 `http://x`；白名单里写 `Example.com`；`folderAccess` 不是列表；多一个这个版本不认识的键；自定义厂商的条目里多一个不认识的字段；最外层是列表；文件开头有 BOM；文件不是有效的 UTF-8。用真实的 `DesktopFs` 测。
4. 下面每一种保存后都没有副本：内容都能读出来的文件；只写了一个键的文件；没有文件；空文件；只有换行的文件。每一种连续保存三次都没有。整份写坏的文件保存三次，只有第一次留下副本。验收 11 的每个入口保存之后，再保存一次也不多出副本。
5. 写副本时报磁盘已满：这次保存抛 `ConfigNotKeptError`，信息是「接口」里写的那句加 `ENOSPC`，错误没有错误码时是 `unknown`；经 `config.set` 保存时，界面收到的错误和日志里都没有路径和设置值；`config.json` 的字节不变；文件夹里没有多余的文件；监听者没有收到通知；`configGeneration` 不变。空间恢复后再保存一次，保存成功，副本在。
6. 副本写好后，写 `config.json` 失败：这次保存抛出原来的那个错误，不是 `ConfigNotKeptError`，原文件不变。再保存一次成功，副本仍只有一份。
7. 同一份写坏的文件，先后两次被放回再保存，副本只有一份。换一份内容不同的写坏文件，副本有两份，前一份的字节不变。
8. 留副本时，`main.jsonl` 里来源是 `config-kept` 的正好多一行，里面有副本的文件名，没有文件里的任何设置值，也没有文件夹路径。同一分钟里来源 `config` 已经写满 60 行时，这一行照样写进日志。没有副本时没有这一行。
9. 整份写坏和只写坏一条时，只读不写的路径都不产生副本，`config.json` 的字节不变：直接读、`config.get`、发送前组装请求时的那次读取。整份写坏读到默认设置，只写坏一条读到去掉那一条之后的设置。连接器连上后的写回不在这一条里，见验收 11。
10. 照页面上的两种办法找回。只丢了一条：验收 2 之后撤销 `/work/b` 的授权，把第二个厂商补上名字抄回 `config.json`，再读，两个厂商都在，`/work/b` 仍没有授权。整份都要：验收 1 之后授权 `/work/c`，把副本去掉多余的逗号放回去，再读，等于 `SEED`，`/work/c` 不在。两种做法之后，两个厂商和两个连接器预先存的 key 都能读到。
11. 下面每个入口写回时，写 `config.json` 的那一刻副本已经在。入口照 `config-read-failure.test.ts` 的办法调用，操作的都是没写坏的那一条。整份写坏时：改界面语言、保存内置厂商的地址、新建自定义厂商、添加连接器、改网络白名单、授权文件夹、选默认模型。只写坏一条时，上面这些再加上：改和删自定义厂商、保存探测结果、启停和删除连接器、撤销文件夹授权、连接器第一次连上时的自动写回（调用 `store.pin`）。
12. 副本的路径在 `profileDir` 里，kernel 的 `placeOf` 把它判为 `protected`。
13. （平台：macOS、Linux）用真实的 `DesktopFs`，原文件是 0600 或 0644，留下的副本都是 0600。
14. 用真实的 `DesktopFs`，副本的名字已经被占用，各试一次：内容被用户改过的副本；没有权限读的文件；文件夹；指向别的文件的符号链接；指向相同内容的符号链接；目标不存在的符号链接。保存成功，新副本是 `-2`，占用名字的东西和链接指向的文件都没有变，再放回同一份写坏的文件保存一次也不会有 `-3`。读同名文件时报 `EIO`：这次保存抛 `ConfigNotKeptError`，没有多出文件。

## 开放问题

（无）

## 修订记录

- 2026-12-24 · 开放问题 · 界面提示挪进总参考「以后再说」：这次不加，要加时先出设计稿、另开规格 · PR yiongq/tenon#179 合并后收尾
