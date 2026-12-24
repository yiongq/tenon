# fix-broken-config · log

## 挑刺评审 · 2026-12-24 · 审过 6fe0f04d

结论：不通过    评审：新上下文的独立评审，按规则 1–6 写了原型实测，原型和临时测试已删
突变：无（审 spec）
发现：

- [major] 照恢复步骤改名回去，会盖掉留副本之后改的全部设置，且不留副本；撤销的文件夹授权、关掉的自动档会恢复，已删的厂商会回来 · 证据：实测恢复后 `folderAccess` 从 `/a` 变回 `/a`、`/b`，`approvalMode` 从 `manual` 变回 `auto`，之后新建的厂商消失 · 已修 d8b81704
- [major] 「连接器和 key 都还在」不总成立：连接器 id 可以重名，丢失后重建同名连接器会改写钥匙串里的旧机密，再删掉就没有了 · 证据：实测恢复后 `TOKEN` 分别是新值和 null · 已修 d8b81704
- [major] 「副本和原文件权限相同」不成立 · 证据：原文件 0600，`replaceFile` 写出的副本是 0644（umask 022，文件夹 0755） · 已修 d8b81704
- [major] 规则 5 原样抛错，与「日志和错误信息里没有它的路径」冲突，错误信息这一半也没有验收 · 证据：文件夹只读时抛 `EACCES: permission denied, open '<完整路径>/.config.kept-….tmp'`；`registerRoute` 把它交给界面，`logRouteFailures` 把它写进日志 · 已修 d8b81704
- [major] 规则 4「再写一遍」与规矩「不改写、不读取副本」冲突，恢复步骤又让用户直接改副本 · 证据：同名副本内容已改过时，再遇到同一份坏文件，改好的内容被坏内容盖掉，保存照样成功 · 已修 d8b81704
- [minor] 规则 1 没写解码时怎样处理 BOM 和坏字节，`TextDecoder` 默认去掉 BOM；两个宿主今天就不一样 · 证据：同一份带 BOM 的文件，`DesktopFs` 解析不了，内存宿主读得出 `en` · 已修 d8b81704
- [minor] 副本日志可能写不出来，而它是唯一的提示 · 证据：同一分钟 `config` 来源先写满 60 行，这一行不进 `main.jsonl`；每次读坏条目都会各记一行 · 已修 d8b81704
- [minor] 副本文件名被文件夹占用时，每次保存都失败，规格没写 · 证据：连续两次保存都抛 `EISDIR` · 已修 d8b81704
- [minor] 「覆盖前没读出来的内容已经在副本里」没有把重复键除外，按定级属 blocker，与「给你看的一页」的已知限制冲突 · 证据：`mcpServers` 写两遍，前一遍丢失，没有副本 · 已修 d8b81704
- [minor] 「给你看的一页」写「agent 的工具读不到」，说宽了 · 证据：overview「信任边界」写明沙箱起不来时命令以用户权限运行，MCP server 进程不进沙箱 · 已修 d8b81704
- [minor] evidence E2「只有删除这个厂商时才按名字删」不准，也没覆盖连接器的机密 · 证据：`saveCustomVendorKeyHeld` 收到空白 key 也删，新建失败会回删；连接器见 `mcp/store.ts` 的 `save`、`delete`、`recordIssuer` · 已修 d8b81704
- [minor] 验收 11 写「每个入口」，却没列删除厂商、改厂商、探测保存、连接器的自动写入等；「你改任何一项设置后」也漏了自动写入 · 证据：`mcp/store.ts` 的 `pin`、`recordIssuer` 不经用户改设置就写回 · 已修 d8b81704
- [minor] 这个提交改了 fix-image-results 评审过的范围内的文件，`spec-check` 因此多拦 5 条 · 证据：`审过 e27a9ce 之后，提交 6fe0f04 又改了 …` · 仍待处理：等 #178 合并、同步 dev 后重跑 `spec-check` 确认
- [建议] 验收 8「正好多一行」写明只数以 `kept as` 标识的那一行，坏条目本来就有 dropped 行 · 已修 d8b81704
- [建议] 写明副本所在文件夹怎么找，几份副本时怎么认 · 已修 d8b81704
- [建议] 02「本地持久化布局」的目录清单在实现时同步 `config.kept-*.json` · 已修 d8b81704（改为增补 00 的同名一节）

复核：2026-12-24 · 只看 6fe0f04d..d8b81704 的文档 · 5 条 major 都已处理好，没有新的 blocker 或 major，可以进可测性试译。按新规则 4 写了小程序实测，临时测试已删。新发现：

- [minor] 验收 10 的「整份都要回来」做不出前提：整份读不出来时 `folderAccess` 是空的，没有授权可撤销 · 证据：`workspace.ts` 的 `workspaceRevokeAccess` 在列表里没有这个文件夹时直接返回，不写配置 · 已修 1e194ff3
- [minor] 规则 4 把「读不了」也算占用，临时读失败时同一份会多出副本，与验收 7 和定级「一次写坏多出两份」冲突；查名字本身失败时怎么办也没写 · 证据：读副本一直报 `EIO` 时，同一份字节连留 4 次得到 4 份 · 已修 1e194ff3
- [minor] 「权限 0600」没写只对 `DesktopFs` 成立 · 证据：内存宿主没有 `replaceFile`，`writeFile` 不收权限，写出的文件报 0644；规格又写不改 kernel · 已修 1e194ff3
- [minor] 「有几份时看修改时间」会认错最近一份：同一份不再写，时间停在第一次 · 证据：依次留 A、B、A，修改时间最新的是 B · 已修 1e194ff3
- [建议] 验收 14 的链接加上目标不存在、目标内容相同两种，并写明用 `HostFs.identity` 查名字；用 `stat` 时前者的链接会被换掉，后者会被当成已有副本 · 已修 1e194ff3
- [建议] 「丢失期间删除了那个厂商」改成「留副本之后删除了某个厂商」：丢失的厂商不在界面上，删不了 · 已修 1e194ff3

## 可测性试译 · 2026-12-24 · 审过 d8b81704

新上下文的 agent 只读 spec，列出 31 处要靠猜的地方。

- 验收 1、2、3、10 · 造文件缺字段名和结构 · 改 spec：验收开头写明样例沿用 `SEED`，两种写坏各是什么样
- 验收 1 · 「默认值加上新语言」在哪里看 · 改 spec：再读等于默认设置加上新语言
- 验收 3 · 「连接器缺名字」怎么造 · 改 spec：`displayName` 是空字符串
- 验收 3 · 「不合格的域名」没有例子 · 改 spec：`http://x`
- 验收 4 · 连续保存的起点和「没有」指什么 · 改 spec：两种起点分开写
- 验收 5 · 错误信息的准确样子 · 改 spec：「接口」写明整句
- 验收 5 和规矩 · 没有内容和路径，检查范围多大 · 改 spec：信息、界面收到的错误和日志；系统原话只在 `cause`
- 验收 5 · 错误没有错误码时写什么 · 改 spec：`unknown`
- 验收 5 · 临时文件留不留 · 改 spec：文件夹里没有多余的文件
- 验收 5 · 写入计数和监听者从哪里看 · 改 spec：规则 5 写明 `configGeneration`、`watchConfig`
- 验收 6 · 抛的是哪种错 · 改 spec：原来的那个错误，不是 `ConfigNotKeptError`
- 验收 8 · 来源在哪里看 · 改 spec：`appLog.line('config-kept', 'warn')`，看 `main.jsonl`
- 验收 8 · 上限是多少，新来源有没有上限 · 改 spec：每个来源每分钟 60 行
- 验收 9 · 指哪种写坏，和连接器自动写回是否冲突 · 改 spec：两种都测，写回归验收 11
- 验收 9 和规矩 · 改动前的对照值从哪来 · 改 spec：期望值直接写在测试里
- 验收 9 · 发送前的读取怎么触发 · 改 spec：组装请求时的那次读取
- 验收 10 · 撤销授权用在哪种做法上 · 改 spec：两种做法各用不同的中间改动
- 验收 10 · 「再读」是哪种读 · 改 spec：调用 `readConfig`
- 验收 10 · key 怎么准备、怎么断言 · 改 spec：宿主的钥匙串替身，预先存好
- 验收 11 · 各入口从哪一层触发 · 改 spec：照现有测试的办法调用
- 验收 11 · 「再加上」的范围 · 改 spec：只写坏一条时，前七个和后面几个都测
- 验收 11 · 坏的是哪一条，和操作对象的关系 · 改 spec：坏的是第二个厂商，操作没写坏的那一条
- 验收 11 · 连接器自动写回怎么触发 · 改 spec：调用 `store.pin`
- 验收 11 和规矩 · 「之前」怎么看 · 改 spec：写 `config.json` 的那一刻副本已经在
- 验收 12 · 「受保护的位置」断言什么 · 改 spec：`placeOf` 判为 `protected`
- 验收 14 · `nth` 从几算起 · 改 spec：从 1 起，2 是 `-2`
- 验收 14 · 取哪 16 位、大小写 · 改 spec：前 16 位小写
- 验收 14 · 哪种链接 · 改 spec：三种符号链接都测
- 规矩第 1 条 · 空文件算不算 · 改 spec：按规则 1、2 判
- 规矩第 2 条 · 「自己」指哪个版本，覆盖哪些值 · 改 spec：这个版本；验收 11 的每个入口存完再存一次
- 规矩第 3、4 条 · 「只在核对时读」和沙箱那一半怎么测 · 前者不改：靠评审看代码，验收 14 已覆盖不改写；后者改 spec：由现有的禁读测试守着

## 实施 · 2026-12-24 · 分支 fix/broken-config

- owner 2026-12-24「fix-broken-config改ready」。先提交验收 1、2 的复现用例（f07a6451），再改 `profile.ts` 和 `fs.ts`。
- 判断没读全用一次对比，不在每个丢弃点记账。保存入口的代码没有改。
- 测试改动：`apps/desktop/test/config-read-failure.test.ts` · a file that does not parse is read as the defaults and saved over · 这条固定的是被本规格改掉的行为，删除；「读作默认」由验收 1、9 接着守，「改一个读不到的连接器回 not-found」挪到 `config-kept.test.ts`
- 测试改动：`apps/desktop/test/config-read-failure.test.ts` · 其余用例 · 断言没有改，样例和保存入口的表挪到 `config-support.ts`，给两份测试共用
- 三个视角的评审看的是 1760cb68。规格、突变两位没给通过，安全通过。处理：
  - 超过约 512 MB 的文件，`readConfig` 从默认设置变成抛错：解码挪回同一个 `try`，补了用例。
  - 突变漏掉的 17 处真缺口都补了断言，逐处放回去核对过，都变红。
  - 探测结果的保存补了先后断言；副本没留成时断言没有 `config-kept` 日志。
  - 看过名字到改名之间的几毫秒里，别的程序恰好建了同名文件会被盖掉：不修。名字由内容的 SHA-256 算出，Tenon 自己写的同名文件内容必然相同，别的程序没有理由用这个名字；为它给 `replaceFile` 加一种落名方式不值得。
- `pnpm check` 在 1760cb68 上通过：7658 条通过，149 条跳过。之后的改动只有上面几条，合并前由 CI 全量再跑。

## 评审 · 2026-12-24 · 审过 bea9aaa1
结论：通过    评审：汇总评审由新派的子 agent 完成，模型是 Opus，没有参与实现和前面的评审。规格、安全、突变三个视角审的都是 1760cb68，汇总评审拿到的是它们的发现摘要和作者声称的处置，不是回复原文。汇总评审逐条对着代码和测试核实，并看了 1760cb68..bea9aaa1 这段增量。没有开自动合并。
突变：突变视角出了 82 处，17 处是测试缺口，已在 38764597 补断言。汇总评审在 bea9aaa1 上另外出了 19 处，全部变红，每次跑 `config-kept.test.ts` 和 `custom-vendor-routes.test.ts` 共 115 条。其中 6 处登记在后面。
发现：
- [major] 超过约 512 MB 的文件，`readConfig` 从默认设置变成抛错，违反「`readConfig` 的结果不变」（规格视角；安全视角原级 minor，按底线取 major） · 证据：用 600 MB 的真实文件测，1760cb68 抛「Cannot create a string longer than 0x1fffffe8 characters」，dev 和 bea9aaa1 都读作默认设置；保存都被拒绝，bea9aaa1 上文件大小不变、没有副本。把解码挪回 `try` 外面，「规则 1: a file too long for one string」变红 · 已修 38764597
- [major] `cameThrough` 里「类型不同就算没读出来」改反后没有用例发现，验收 3 会不成立（突变视角） · 证据：改反后「half a provider」和「one entry where a list goes」两条变红，即下面的 M1 · 已修 38764597
- [建议] 其余 16 处测试缺口（突变视角） · 证据：汇总评审没有拿到逐处清单，按 38764597 新增的断言自己出突变，涉及 BOM、U+FFFD、文件名取哪 16 位、只比长度、`EPERM`、`cause`、只读一次、`config.json` 的权限、日志来源，都变红 · 已修 38764597
- [建议] 看名字时出错没有用例（规格视角，原级 minor） · 证据：把这个错误当成名字没被占用，「a name that cannot be looked at」变红 · 已修 38764597
- [建议] 探测结果的保存没有断言先后（规格视角，原级 minor） · 证据：不等副本写完就写 `config.json`，`custom-vendor-routes.test.ts` 的「验收 11」变红 · 已修 38764597
- [建议] 副本没留成时没有断言没有日志（规格视角，原级 minor） · 证据：失败时也记一行 `config-kept`，「验收 5」两条变红 · 已修 38764597
- [建议] 看过名字到改名之间，别的程序建了同名文件会被盖掉（安全视角，原级 minor） · 证据：在 `identity` 返回后立刻写入同名文件，保存成功，那个文件的内容被换成副本 · 不修：要多假设有别的程序恰好在这几毫秒里写这个由内容算出的名字，属于「不防什么」里能以用户身份写这个文件夹的程序。被盖的是那个程序的文件，用户的 `config.json` 仍有完整副本，所以不按「会丢数据」交 owner
- [建议] 上一条「不修」没有记进总参考的「以后再说」，细则第 8 条要求记（汇总评审） · 证据：总参考的差异里只加了 `image/jpg` 一条 · 不修：只算建议，合并前补一行即可
- [建议] 这个分支让总览超过行数上限（汇总评审） · 证据：dev 上 200 行，bea9aaa1 上 201 行，`spec-check.py` 报「警」 · 不修：只算建议，合并变更记录里的两行即可
- [建议] `replaceFile` 的注释说只有写 `config.json` 和副本的代码用它，不对（汇总评审） · 证据：`packages/kernel/src/mcp/pool.ts` 的 `writeCache` 也调用它。dev 上的旧注释已有同样的错，这次改写时留了下来 · 不修：只算建议，不影响行为
核对过：总览新增的一句和变更记录与代码一致。custom-vendors 和 00 的 `Changes` 与 `Changed by` 成对，入口页也列了。保存入口都经过 `writeConfigHeld`；没有代码把 `ConfigNotKeptError` 的 `cause` 写进日志或交给界面。差异和提交说明里没有发现私有路径、钥匙内容或未修复的安全问题。
跑过什么：配置、自定义厂商、宿主和图片相关的 23 个测试文件 634 条全过；格式、lint（只跑 oxlint）和类型检查通过。
没有覆盖：完整检查、Electron 和 e2e、Linux、旧代码上复现用例变红（留给 CI）、突变视角 82 处的逐处重跑。

单点核对：714768ee · 只看 bea9aaa1..714768ee：除两份评审记录外只动了三份文档。总览把 2026-12-15 的两行并成一行，内容没有丢，回到 200 行；总参考「以后再说」补了那条「不修」，说法与评审记录一致；plan 勾了第 6 步，突变列与登记的 M1–M6 对得上 · 通过

更正：M2 的「改成」换了写法。原来用 `void`，写副本失败的用例会留下没人接的 rejection，vitest 报 Unhandled Errors，PR yiongq/tenon#179 的 CI 重放判不出结果；汇总评审登记时漏看了这个报错。现在接住 rejection，抓的仍是「不等副本写完就写 `config.json`」。在 d37af194 上重跑 `config-kept.test.ts`，71 条里 44 条变红，含「验收 1」，没有 Unhandled Errors。生产代码没有改。

### 突变 M1 · fix-broken-config 验收 3 · 门禁 test
文件：apps/desktop/src/main/host/profile.ts
测试：apps/desktop/test/config-kept.test.ts
原文：
```
if (typeof read !== 'object' || read === null || Array.isArray(read)) return false
```
改成：
```
if (typeof read !== 'object' || read === null || Array.isArray(read)) return true
```

### 突变 M2 · fix-broken-config 验收 1 · 门禁 test
文件：apps/desktop/src/main/host/profile.ts
测试：apps/desktop/test/config-kept.test.ts
原文：
```
if (unread !== null) await keepConfig(fs, identity, unread)
```
改成：
```
if (unread !== null) keepConfig(fs, identity, unread).catch(() => undefined)
```

### 突变 M3 · fix-broken-config 验收 3 · 门禁 test
文件：apps/desktop/src/main/host/profile.ts
测试：apps/desktop/test/config-kept.test.ts
原文：
```
unread: whole ? null : bytes }
```
改成：
```
unread: whole ? null : Buffer.from(text) }
```

### 突变 M4 · fix-broken-config 验收 5 · 门禁 test
文件：apps/desktop/src/main/host/profile.ts
测试：apps/desktop/test/config-kept.test.ts
原文：
```
throw new ConfigNotKeptError(error)
```
改成：
```
return void error
```

### 突变 M5 · fix-broken-config 验收 14 · 门禁 test
文件：apps/desktop/src/main/host/profile.ts
测试：apps/desktop/test/config-kept.test.ts
原文：
```
if (there === null) {
```
改成：
```
if (there === null || there.kind === 'file') {
```

### 突变 M6 · fix-broken-config 验收 13 · 门禁 test
文件：apps/desktop/src/main/host/profile.ts
测试：apps/desktop/test/config-kept.test.ts
原文：
```
await replaceConfigFile(fs, path, bytes, 0o600)
```
改成：
```
await replaceConfigFile(fs, path, bytes)
```

## 评审 · 2026-12-24 · 审过 c89749ab
结论：不通过    评审：收尾评审，由写上一条记录的同一个子 agent 完成，模型是 Opus，没有参与实现。范围是 c8b6954c..c89749ab，只有文档。不通过只因为下面的 blocker，文档本身没有写错的地方。没有开自动合并。
突变：无（只改文档）
发现：
- [blocker] 没有走查记录，也没有 owner 对各条验收的判断，就改成了 implemented · 证据：核心细则第 2 条写「默认现场走查」「每个场景都要 owner 明确判断」「自动报告不代替走查」「heavy……仍须现场」；本文没有任何走查记录，plan 第 7 步「准备走查」打了勾，写的只是核对证据。owner 的原话点名了改状态，没有提到走查或免走查 · 已修 d704e950：补了走查，owner 逐项判断，见下面「验收 · 2026-12-24」
- [建议] 验收矩阵少「平台」一列 · 证据：「本项目补充」第 4 条要求 heavy 的矩阵有这一列，验收 13 正好标了平台 · 已修 d704e950
核对过：
- 开放问题在 cd23ac4a 挪进总参考「以后再说」，四栏齐全；plan 的 Open 是空的。
- c89749ab 对规格只动了页头的 Status 和 Approved，之后正文没有再动。原话点名了这份规格，条件是合并后；PR yiongq/tenon#179 先合并，状态后改。
- 页头、plan、入口页和总参考一致，plan 的 8 步都勾了。
- 14 条验收都有点名的用例。PR 合并前最后一次提交的 CI 全过，含 `mutants`、`spec-check` 和 `ci-ok`。
- 差异里没有发现私有路径、钥匙内容或未修复的安全问题。
没有覆盖：没有重跑测试；owner 的原话由派评审的会话转述，没有另外的来源可核对。

## 验收 · 2026-12-24

- 形式：owner 答「可以走查」后安排现场走查。试跑时窗口抢了 owner 的焦点，owner「不能后台运行吗 一直抢我窗口」，改成在后台隐藏运行、全程录制，再把截图发给 owner 逐项判断。后台运行是 owner 要的，看截图是 agent 的安排，owner 随后点名了全部场景。只限这一次，不改 heavy 默认现场的规则。
- 环境：dev 的 c8b6954c 构建出的真实应用，macOS 26.3，全新的临时配置文件夹，机密放在进程内存，没有用真实设置和钥匙串。
- 录制：本机 `.sdd/local/walkthrough/fix-broken-config/`，截图 `1a.png` 到 `6b.png`、`steps.log`、可回放的 `trace-1.zip` 到 `trace-5.zip`。只有假数据，不进仓库。
- owner 2026-12-24「场景 1、2、3、4、5、6 都对」。
- owner 判断前看到的是 1c、2a、2c、3b、3c、4a、4b、5、6a 这 9 张和一张对照表；2b、6b 在判断之后补发。

| 场景 | 验收号 | 看到的 | 结论 |
|---|---|---|---|
| 1 整份写坏，打开后加一个网站 | 1、8、9、13 | 打开时设置都是默认的，没有副本；保存后副本与原文件一字不差，权限 0600，`config-kept` 日志一行 | 通过 |
| 2 只写坏厂商乙，加一个网站 | 2、3（缺名字的条目） | 厂商甲和两个连接器都在；副本里两个厂商都有 | 通过 |
| 3 把乙抄回去 | 10（只丢了一条） | 乙回来了；之后加的网站还在，撤销的文件夹授权没有恢复 | 通过 |
| 4 整份放回 | 10（整份都要） | 厂商、网站、文件夹授权回到写坏前；后来加的网站一起退掉 | 通过 |
| 5 正常使用，再改两次 | 4 | 副本没有变多 | 通过 |
| 6 文件夹只读，副本写不进去 | 5 | 界面提示「设置未能保存，请重试。」，原文件不动；恢复可写后保存成功 | 通过 |

没有在窗口里演示、由自动测试守着的：验收 3 的其余写坏方式、6、7、11、12、14，以及验收 10 里 key 仍能读到。请 owner 判断时一并说明了。

## 评审 · 2026-12-24 · 审过 b0c83722
结论：通过    评审：复审，由写上一条记录的同一个子 agent 完成，模型是 Opus，没有参与实现。增量：只看 c89749ab..b0c83722，这是收尾 PR 的第 2 轮，只有文档。另外只读核对了本机的走查截图、`steps.log` 和走查脚本。没有开自动合并。
突变：无（只改文档）
发现：
- [blocker] 没有走查记录，也没有 owner 对各条验收的判断（上一条） · 证据：「验收 · 2026-12-24」有 6 个场景、验收号和 owner 点名全部场景的原话；场景里写的结果与截图、`steps.log` 一致 · 已修 d704e950
- [建议] 验收矩阵少「平台」一列（上一条） · 证据：14 行都补了 · 已修 d704e950
- [建议] 「这是 owner 对这次走查的要求」说得略满 · 证据：owner 的原话要的是后台运行、不抢窗口，改成看截图判断是 agent 据此的安排；owner 随后按这个形式点名了 6 个场景，等于接受了它 · 不修：只算建议，以这一条为准。这是 owner 对这一次的例外，不能当成 heavy 可以回看的先例
- [建议] 有几条验收只演示了一部分，「没有演示的」里没有列 · 证据：验收 4 没演示没有文件、空文件等几种；5 用的是只读文件夹，不是磁盘已满，也没看日志、监听者和写入计数；8 没演示同一分钟写满 60 行；9 只看了启动后的读取；13 的原文件只试了 0644 · 不修：只算建议，这些部分都有点名的自动测试，补在这里即可
- [建议] 环境一栏没有写明沙箱用的是测试替身 · 证据：截图的权限页写着「这是测试接缝，命令直接运行，不提供真实隔离」 · 不修：只算建议，走查没有运行命令，不影响这 6 个场景
核对过：c89749ab 之后只动了 log.md 和 plan.md，规格正文和页头没有再动。走查脚本断言了副本与原文件逐字相同、`config-kept` 日志正好一行。plan 的 8 步都勾了。没有发现私有路径或钥匙内容。
没有覆盖：没有重跑走查和测试，没有逐帧回放 trace。owner 的原话，以及当时给 owner 看了哪几张截图，由派评审的会话转述，没有另外的来源可核对。
