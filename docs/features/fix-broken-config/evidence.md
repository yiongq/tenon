# 配置文件写坏后，保存前先留一份 · evidence

## 探针

### P1 · 各种写坏的文件，读出什么，保存一次后还剩什么
结果是「只写坏一条也会丢那一条」就改：规格不能只管整份解析不了的情形。
结果是「应用自己写的文件也被判成有内容没读出来」就改：不用逐项对比，改成在每个丢弃点记一笔。
做法：dev 的 0b517e13 加上 fix/empty-failed-result 的代码（`profile.ts` 与 dev 相同），用真实的 `DesktopFs`，临时目录里放两个厂商、两个连接器、一个文件夹授权、一个域名、语言 `en`，读一次，再保存一次 `sidebarCollapsed`。
实际结果（2026-12-24）：

| 文件 | 读出的厂商 / 连接器 | 保存后还剩：厂商 / 连接器 / 文件夹 / 域名 / 语言 | 对比是否判为没读全 |
|---|---|---|---|
| 正常 | 2 / 2 | 2 / 2 / 1 / 1 / en | 否 |
| 最后多一个逗号 | 0 / 0 | 0 / 0 / 0 / 0 / auto | 是 |
| 开头有 BOM | 0 / 0 | 0 / 0 / 0 / 0 / auto | 是 |
| 最外层是列表 | 0 / 0 | 0 / 0 / 0 / 0 / auto | 是 |
| 一个厂商名字为空 | 1 / 2 | 1 / 2 / 1 / 1 / en | 是 |
| 一个连接器名字为空 | 2 / 1 | 2 / 1 / 1 / 1 / en | 是 |
| 多一条不合格的域名 | 2 / 2 | 2 / 2 / 1 / 1 / en | 是 |
| `folderAccess` 不是列表 | 2 / 2 | 2 / 2 / 0 / 1 / en | 是 |
| 多一个不认识的键 | 2 / 2 | 那个键没了，其余都在 | 是 |
| 厂商条目里多一个不认识的字段 | 2 / 2 | 其余都在 | 是 |
| `providerConfig` 里有自定义厂商的条目 | 2 / 2 | 其余都在 | 是 |
| 域名写了大写 | 2 / 2 | 其余都在 | 是 |
| 只有一个键 | 0 / 0 | 语言 en | 否 |
| 空文件 | 0 / 0 | 默认值 | 是（规则 2 另外排除） |

每一种保存后的文件再读一次，对比都判为读全了。十四种情形保存后，文件夹里都只有 `config.json`，没有留下原文件。

## 事实

### E1 · agent 读不到 `profileDir`
结论：`packages/kernel/src/permission/workspace.ts` 的 `placeOf` 把 `profileDir` 里除本会话输出外的所有路径判为 `protected`。`apps/desktop/src/main/host/sandbox-config.ts` 的 `buildFilesystem` 把整个 `profileDir` 列入禁读和禁写。副本放在这里不用另加规则。
一手来源：上述两个函数的源码。
核查：核实，2026-12-24。
什么时候重核：这两个函数改动时。

### E2 · 条目从 `config.json` 里丢失，不会带走钥匙串里的 key
结论：custom-vendors §config.json 的 `customVendors`（T8）写明，条目丢失后钥匙串里会留下孤儿 key，`HostSecrets` 不能列举，所以没有代码会清理它们。会删或改写 key 的只有用户对这个厂商或连接器的操作：自定义厂商是删除它、给它保存空白的 key，新建失败时会回删刚写的；它的 id 不会重复使用。连接器是修改、删除和重新登录；连接器的 id 可以重名，丢失后重建同名的会改写原来的机密，再删掉就没有了。
一手来源：custom-vendors 规格的那一节；`apps/desktop/src/main/custom-vendors/store.ts` 的 `deleteCustomVendor`、`saveCustomVendorKeyHeld`、`createCustomVendor`；`apps/desktop/src/main/mcp/store.ts` 的 `save`、`delete`、`recordIssuer`。挑刺评审实测了重建同名连接器的两种结果。
核查：核实，2026-12-24。
什么时候重核：加上清理孤儿 key 的功能时。
