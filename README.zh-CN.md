<div align="center">

# Tenon

**桌面端 agent 工作台：改动先问你，命令关在沙箱里跑，改错了能还原。**

[![CI](https://github.com/yiongq/tenon/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/yiongq/tenon/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/yiongq/tenon)](https://github.com/yiongq/tenon/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-macOS%20arm64%20%C2%B7%20Linux%20x64-lightgrey.svg)

[English](README.md) · **简体中文**

</div>

给 Tenon 指定一个文件夹，由大模型驱动的 agent 就在里面读文件、改文件、跑命令。模型端点和 key 用你自己的。每次改动之前，权限引擎先判定：放行、要问你、还是拒绝；命令在操作系统的沙箱里跑；改文件之前先留底；每一步都追加写进本地日志，崩溃或重启后还在。

它是一个 Electron + TypeScript 应用，底下的 agent 内核不依赖宿主，以后同一份内核可以跑在服务端。

> [!NOTE]
> Tenon 还是早期预览版。`v0.1.1` 没有签名，不会自动更新，也还没有会话列表：点「新对话」之后，之前的会话在窗口里找不回来。这一块正在做。

## 安装

到[最新发布](https://github.com/yiongq/tenon/releases/latest)下载。完整步骤和已知限制写在发布说明里。

**macOS（Apple 芯片）**

1. 解压 `tenon_<版本>_arm64.zip`，把 **Tenon.app** 拖进「应用程序」，从那里打开，不要在「下载」里直接打开。
2. 第一次打开会被 macOS 拦下。到「系统设置 → 隐私与安全性」点「仍要打开」。

**Linux（Ubuntu 或 Debian，x64）**

```sh
sudo apt install ./tenon_<版本>_amd64.deb
```

这一步会顺带装上命令沙箱要用的 bubblewrap、socat 和 ripgrep。沙箱在 Ubuntu 24.04 上可用；26.04 上不可用，每条命令都会问你。

装好后打开「设置」，添加模型端点和 key（存进系统钥匙串），再选一个工作文件夹。

暂时没有 Intel Mac、Windows 和其他 Linux 发行版的包。想从源码跑，见[开发](#开发)。

## 它做什么

| | 做什么 | 怎么做 |
|---|---|---|
| ✋ | **改动之前先问** | 会改东西的工具调用先弹一张审批卡。同意只管这一个文件、这一条命令或这一个站点，只在本次会话有效。审批卡重启后还在，同意后接着原来暂停的那次运行往下走。 |
| ⚖️ | **权限引擎** | 八层一起判，再按「拒绝 > 必须问 > 放行」合并。策略和你可以放宽，自动检查只能收紧。 |
| 📦 | **命令关在沙箱里** | 命令在操作系统沙箱里跑（macOS 用 Seatbelt，Linux 用 bubblewrap）：只能写你的工作文件夹，默认不能联网，要你放行站点才行。被拦下时给一张回执，写明拦了什么。 |
| ↩️ | **还原** | agent 改文件之前先留底。一轮任务做完，一键还原它改过的全部内容。 |
| ⚡ | **自动档** | 可选。能还原的改动、关在沙箱里的命令不再问。撤不回的、越出文件夹的、被规则拦下的照样问。 |
| 🔌 | **MCP 连接器** | 支持 stdio 和 Streamable HTTP 两种 server，带 OAuth 登录，令牌存系统钥匙串。server 自称「只读」不会跳过审批；工具定义变了，「总是允许」自动作废。 |
| 🧾 | **会话记录** | 每个事实追加写进 SQLite，只增不改。重启后对话还在，中断的运行在启动时恢复。 |
| 🧠 | **用你自己的模型** | 内置几家厂商，也可以在设置里添加自定义厂商，两种线路协议都支持。 |

agent 的工具：读、写、编辑、删除、命令行、glob、grep、抓网页、搜索、子 agent、向你提问。点停止会结束命令的整棵进程树。界面有简体中文和英文。

## 一次工具调用怎么走

```mermaid
flowchart LR
    call["模型要调用<br/>一个工具"] --> engine{"权限引擎<br/>八层"}
    engine -->|拒绝| refused["不执行，<br/>把原因告诉模型"]
    engine -->|必须问| card["审批卡"]
    engine -->|放行| run
    card -->|你同意| run["执行"]
    card -->|你拒绝| refused
    run -->|改文件| snap["先留底，<br/>再写入"]
    run -->|命令| box["系统沙箱：<br/>只能写工作文件夹，<br/>默认不联网"]
    snap --> tape[("会话记录<br/>只追加")]
    box --> tape
    refused --> tape
```

每次工具调用最后都恰好记下一个结果，不管是执行了、被拒了、被停了，还是应用中途崩了。

## 怎么测的

- **4200 多个单元和集成测试**（Vitest），**300 多个端到端测试**，用 Playwright 驱动真实的 Electron 应用。
- **故障注入**：每种线路协议各 200 个带种子的停止点、200 个模拟崩溃点。每种情况下，每次工具调用仍然恰好有一个结果。
- **Agent 评测**：20 道题用真实模型跑。每道题由检查脚本判分，脚本只看工作区文件和会话记录，不看模型自己怎么说。
- **每个 PR 都过 CI**：格式、lint、类型检查、单元测试、构建和评测门禁；Linux 上跑端到端测试；Linux 和 macOS 上跑沙箱黑盒测试。安装包由 CI 打出，照用户的方式装上、冒烟通过后才建发布草稿。
- **先写规格**：每项工作都有一份 spec，验收标准逐条编号，另有一份 plan 逐步跟进度。

## 还没做的

- 会话列表、改名、归档、删除（正在做），之后是消息流和任务进度。
- 扩展：skills、插件，以及 MCP server 提供的应用和 artifacts。
- 记忆、知识库和 research。
- 用同一份内核的多租户云端宿主。
- 签名与公证、自动更新、Windows 和 Intel Mac 的包。

完整计划见[阶段表](docs/architecture/master-reference.md#阶段表)。

## 开发

需要 Node 22.12 或更高、pnpm 10.30 或更高。

```sh
pnpm install                  # 同时装好 git hooks、下载 Electron
pnpm dev                      # 桌面应用，带热更新
pnpm check                    # 格式、lint、类型检查、单元和集成测试
pnpm build && pnpm test:e2e   # 对构建好的应用跑端到端测试
```

在设置里添加的 key 存进系统钥匙串。开发时也可以把 `.env.example` 复制成 `.env.local`（已被 git 忽略，安装包不读它），`pnpm dev` 会读。`pnpm test:live` 和 `pnpm eval` 会调用真实端点、花 token，所以 CI 不跑。在由 Electron 托管的终端里启动 Electron 时，先取消 `ELECTRON_RUN_AS_NODE`。

| 路径 | 内容 |
|---|---|
| `packages/kernel` | agent 循环、provider、会话记录、权限、MCP host。不依赖宿主：不引入 Electron，不直接碰文件系统。 |
| `packages/contracts` | IPC 和桌面端↔服务端桥接用的 zod schema |
| `apps/desktop` | Electron 宿主 |
| `apps/server` | 多租户云端宿主（规划中） |
| `examples/plugins` | 给规划中的扩展层用的示例插件 |

## 文档

项目按「先写规格」开发，设计文档是中文的。

| 文档 | 内容 |
|---|---|
| [架构概览](docs/architecture/overview.md) | 模块和边界、数据流、技术栈 |
| [总参考](docs/architecture/master-reference.md) | 目标、不做什么、阶段计划 |
| [规格索引](docs/README.md) | 每份 spec 和它的状态 |
| [决策记录](docs/adr/) | 为什么选 Electron、许可证、provider 层 |
| [AGENTS.md](AGENTS.md) | 人和编码 agent 在这个仓库里干活的规则 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 怎么提交改动 |

## 安全

发现漏洞请私下报告。[SECURITY.md](SECURITY.md) 里还列了沙箱和文件还原的已知限制。

## 许可证

Apache License 2.0，见 [LICENSE](LICENSE)。从其他仓库带进来的代码列在 [NOTICE](NOTICE)。Tenon 的名字和 logo 不在许可证范围内。

## 名字

榫头（tenon）是榫卯里靠形状咬合、不靠胶水的那一块。内核、接口约定和权限关卡就是照这个意思做的。
