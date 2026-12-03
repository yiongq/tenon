# 第三方许可证汇总 · 动手前核实

这里放 plan 第 2 步（2.1–2.3）的实测结果，回答 spec 的开放问题 2、3 和「六个内联包的许可证全文取自哪里」。原始输出在仓库外的私有笔记 `../<private-notebook>/2026-12-04-third-party-licenses/evidence-raw/`（文件名以 `2.1-`、`2.2-`、`2.3-` 开头）。没起 Electron、没打包；联网只读 GitHub raw、npm 与 crates.io 的公开页面，下载的包只用 `strings` 看、没执行。核实日期 2026-12-04。

## 2.1 · apply-seccomp 里的 glibc 版本

- 结论：上游版本是 2.39，x64、arm64 两份一样。由 Ubuntu 24.04 的 libc6-dev 静态链进来是由编译器串推定的，发行版补丁号（`2.39-0ubuntu8.x` 的 x）读不出。
- 怎么核的：二进制里没有 `GNU C Library … release version` 那句，版本串不在里面。两处旁证合起来定到 2.39。其一，二进制里有 `GCC: (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0`，glibc 报错文本里的网址是 `bugs.launchpad.net/ubuntu/+source/glibc`。其二，二进制里 `glibc.*` 调优项的名字集合，对照上游 glibc 各标签的 `elf/dl-tunables.list`、`sysdeps/x86/dl-tunables.list`：`glibc.mem.decorate_maps`、`glibc.cpu.plt_rewrite` 在 2.39 才出现（2.38 没有），而 2.40 新增的 `glibc.rtld.enable_secure` 在二进制里没有；2.39 的 `elf/dl-tunables.list` 里每一项二进制里都有，二进制多出来的是 `nptl/`、`sysdeps/x86/` 里的项。
- 一手来源：包里 `vendor/seccomp/{x64,arm64}/apply-seccomp`（`strings`）；https://github.com/bminor/glibc 的 `glibc-2.38`、`glibc-2.39`、`glibc-2.40` 标签。
- 对 spec 的影响：开放问题 2 可以关闭：glibc 条目写 `glibc@2.39`，源码位置写 Ubuntu 的 glibc 2.39 源码包（实现时选定具体网址）。

## 2.2 · 钥匙串模块两个平台链进的 Rust 库

- 结论一（方法变了）：上游 `Brooooooklyn/keyring-node` 的 `v2.1.0` 标签里没有 `Cargo.lock`（仓库只提交 `yarn.lock`），plan 写的「按 2.1.0 标签的 Cargo.lock 列」做不了。改用两样替代：已装的 `keyring.darwin-arm64.node` 与按锁文件摘要核过的 `keyring.linux-x64-gnu.node`（npm 包 2.1.0，sha512 与 `pnpm-lock.yaml` 一致）里残留的 `registry/src/.../<名>-<版本>/` 路径，给出确实链进去的库和版本；再用 crates.io 的索引按 `Cargo.toml` 的依赖与 cfg 解一遍依赖图，补上不留路径的库，版本取符合要求的最高版（没有锁文件，这些版本是估计）。解出来的图对路径逐项核过：路径里的库全在图里，唯一例外是 `async-executor@1.14.0`，二进制里是它，现在已被撤回（yanked），图里是 1.14.1。
- 结论二（规模）：不含 Rust 标准库自带的几个，macOS arm64 链进去的约 28 个库（路径证实 6 个：anyhow 1.0.104、apple-native-keyring-store 1.0.2、core-foundation 0.10.1、keyring-core 1.0.0、napi 3.12.4、security-framework 3.7.0），Linux x64 约 110 个（路径证实 39 个；含 zbus 5.19.0、zvariant 5.15.0、rustix 1.1.4、RustCrypto 一族且 aes、cipher 各有两个版本）。声明的依赖图更大（macOS 38 个、Linux 137 个；多出来的是只在编译期用的过程宏一族：syn、quote、proc-macro2、napi-derive 等，不进 `.node`）。标准库自带的 addr2line 0.25.1、gimli 0.32.3、hashbrown 0.17.1、rustc-demangle 0.1.27（macOS 另有 object 0.37.3，Linux 另有 miniz_oxide 0.8.9）也在二进制里，许可证都是 MIT 或 Apache-2.0 二选一。
- 结论三（许可证）：这些库按 crates.io 登记的许可证，全是 MIT、Apache-2.0、BSD-3-Clause（只有 Linux 的 subtle 2.6.1 一个）、ISC（libloading 0.9.1）、`Unlicense OR MIT`（memchr 2.8.3）或它们的 OR 组合（rustix 是 `Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT`）。写法上有 `Apache-2.0/MIT`（dbus 0.9.12、libdbus-sys 0.2.7，非 SPDX，`chooseLicense` 判不了，补充里要写成 `Apache-2.0 OR MIT`）。唯一不在这一类的 Rust 库是 `unicode-ident`（`(MIT OR Apache-2.0) AND Unicode-3.0`），它只被过程宏用，不进 `.node`，不算。
- 结论四（清单外的，要 owner 定）：Linux x64 的 `.node` 里静态链进了 C 写的 libdbus 1.14.4，许可证写成 SPDX 是 `AFL-2.1 OR GPL-2.0-or-later`；macOS 的 `.node` 里没有它。
  - 证据一：二进制里有 `dbus-message.c`、`dbus-pending-call.c`、`_dbus_check_is_valid_path`、`DBUS_FATAL_WARNINGS` 等 libdbus 自己的字符串，`NEEDED` 里没有 `libdbus-1.so`。
  - 证据二：`Cargo.toml` 里 `dbus-secret-service-keyring-store` 开了 `vendored` 特性，经 `dbus/vendored` 到 `libdbus-sys/vendored`，用 `cc` 编 crate 里带的 libdbus 源码（`libdbus-sys-0.2.7/vendor/dbus`，`build_vendored.rs` 写 `DBUS_VERSION` 1.14.4）。
  - 许可证：`vendor/dbus/COPYING` 开头写在 Academic Free License 2.1 与 GNU GPL 2（或更高）之间任选，源文件头同样写 AFL 2.1 加 GPL 2 或更高。它不在允许清单里，也不是明显的 MIT、BSD、ISC、Apache，`chooseLicense` 判不过，补充里要有 `approvedBy`。
- 对 spec 的影响：开放问题 3 触发了它自己写的「有清单外的许可证（例如 libdbus 的 `AFL-2.1 OR GPL-2.0-or-later`）就停下出卡」。出卡要定三件事，实现要等它们定下：
  - 这一条批不批：批的话选用 AFL-2.1 一支，附 AFL-2.1 全文（`COPYING` 里有，约一页）；允许清单仍不加它，同 D8 的做法只批这一条。
  - Rust 库的写法：逐个抄版权行不现实（约 110 个，各仓库版权行不同，又没有锁文件固定版本）；是否走退路，「只列名字、版本、许可证与每种许可证一份全文，写进已知限制」。
  - 补充条目的颗粒：一个库一条，还是钥匙串模块每个平台一条、库名列在条目里；spec「接口」的 `Supplement` 是一库一条的形状。
- 一手来源：`apps/desktop` 已装的 `@napi-rs/keyring-darwin-arm64@2.1.0`；https://registry.npmjs.org/@napi-rs/keyring-linux-x64-gnu/-/keyring-linux-x64-gnu-2.1.0.tgz ；https://github.com/Brooooooklyn/keyring-node 的 `v2.1.0` 标签（`Cargo.toml`、文件树）；https://index.crates.io 与 https://crates.io/api/v1/crates/<名>/<版本>（索引与各版本的登记许可证）；https://static.crates.io/crates/libdbus-sys/libdbus-sys-0.2.7.crate （`build_vendored.rs`、`vendor/dbus/COPYING`）。
- 效力说明：路径证实的库一定在；其余是依赖图推出来的上界，没有跑 `cargo tree`（本机没有 cargo，没装）。许可证取自 crates.io 登记，没逐个核仓库里的许可证文件。

## 2.3 · 六个内联包的许可证全文取自哪里

- 结论：六个都取各自上游仓库在那个版本标签上的 `LICENSE`，原文拷进 `third-party/texts/`；`@cfworker/json-schema@4.1.1` 不用补，main 的清单里本来就有它（装好的包目录里没有 LICENSE 文件，走 `spdx/MIT.txt` 那条路；上游标签 `@cfworker/json-schema@4.1.1` 的 `LICENSE.md` 是 MIT、版权人 Jeremy Danyow，可以拿来对版权行）。
- 内联的六个与出处：
  - ajv 8.18.0，MIT，https://github.com/ajv-validator/ajv 标签 `v8.18.0` 的 `LICENSE`；
  - ajv-formats 3.0.1，MIT，https://github.com/ajv-validator/ajv-formats 标签 `v3.0.1` 的 `LICENSE`；
  - fast-uri 3.1.0，BSD-3-Clause，https://github.com/fastify/fast-uri 标签 `v3.1.0` 的 `LICENSE`；
  - fast-deep-equal 3.1.3，MIT，https://github.com/epoberezkin/fast-deep-equal 标签 `v3.1.3` 的 `LICENSE`；
  - json-schema-traverse 1.0.0，MIT，https://github.com/epoberezkin/json-schema-traverse 标签 `v1.0.0` 的 `LICENSE`；
  - content-type 1.0.5，MIT，https://github.com/jshttp/content-type 标签 `v1.0.5` 的 `LICENSE`。
- 怎么核的：六份都取到了。其中 content-type、fast-deep-equal、json-schema-traverse、ajv-formats 与本机装的同版本包里的 LICENSE 逐字节相同；ajv 的标签文本与本机装的 8.20.0 相同；fast-uri 本机装的是 3.1.8，文字与 3.1.0 的标签不同（3.1.0 多一行「The Fastify team members are listed at …」，版权行少一个网址），补充里要用 3.1.0 标签的那份，不能拿装好的 3.1.8 的。
- 对 spec 的影响：验收 7、10 照原文；实现者拷文本时 fast-uri 取标签文本、不要从 `node_modules` 里读。
