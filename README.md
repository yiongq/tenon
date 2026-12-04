<div align="center">

# Tenon

**A desktop agent workbench where every change asks first, runs in a sandbox, and can be undone.**

[![CI](https://github.com/yiongq/tenon/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/yiongq/tenon/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/yiongq/tenon)](https://github.com/yiongq/tenon/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-macOS%20arm64%20%C2%B7%20Linux%20x64-lightgrey.svg)

**English** · [简体中文](README.zh-CN.md)

</div>

Point Tenon at a folder and a model-driven agent reads, edits and runs commands there. You bring your own model endpoint and key. Before anything changes, a permission engine decides whether it may run, must ask you, or is refused; shell commands run inside the OS sandbox; files are backed up before they are edited; and every step is appended to a local log that survives crashes and restarts.

It is an Electron + TypeScript app built on an agent kernel that does not depend on the host, so the same kernel can later run in a server.

> [!NOTE]
> Tenon is an early preview. `v0.1.1` is unsigned, has no automatic update, and still lacks a session list: after you start a new conversation, the earlier one cannot be reopened from the window. That is the work in progress now.

## Install

Download from the [latest release](https://github.com/yiongq/tenon/releases/latest). The release notes carry the full steps and known limits.

**macOS (Apple silicon)**

1. Unzip `tenon_<version>_arm64.zip` and drag **Tenon.app** into **Applications**. Open it from there, not from Downloads.
2. macOS refuses the first launch. Go to **System Settings → Privacy & Security** and click **Open Anyway**.

**Linux (Ubuntu or Debian, x64)**

```sh
sudo apt install ./tenon_<version>_amd64.deb
```

This also installs bubblewrap, socat and ripgrep for the command sandbox. The sandbox works on Ubuntu 24.04; on 26.04 it is not available and every command asks for approval.

Then open **Settings**, add a model endpoint and its key (stored in the OS keychain), and pick a folder to work in.

No builds for Intel Macs, Windows or other Linux distributions yet. To run from source, see [Development](#development).

## What it does

| | What | How |
|---|---|---|
| ✋ | **Asks before it changes anything** | A tool call that changes something shows an approval card first. Approving covers that one file, command or site for this session. Cards survive a restart, and approving resumes the same paused run. |
| ⚖️ | **Permission engine** | Eight layers are evaluated together and merged as deny > must-ask > allow. Policy and you may loosen a decision; automated checks may only tighten it. |
| 📦 | **Sandboxed commands** | Shell commands run in the OS sandbox (Seatbelt on macOS, bubblewrap on Linux): they can write to your working folders and reach no network until you allow a site. A blocked command shows a receipt of what was stopped. |
| ↩️ | **Undo** | Files are backed up before the agent edits them. When a turn is done, one click restores everything it changed. |
| ⚡ | **Auto mode** | Optional. Changes that can be restored and commands confined to the sandbox stop asking. Anything irreversible, outside your folders, or blocked by a rule still asks. |
| 🔌 | **MCP connectors** | stdio and Streamable HTTP servers, with OAuth sign-in and tokens in the OS keychain. A server's "read-only" hint never skips approval, and a changed tool definition cancels "always allow". |
| 🧾 | **Session tape** | Every fact goes into an append-only SQLite log. Conversations come back after a restart and interrupted runs recover at launch. |
| 🧠 | **Your own models** | Built-in providers plus custom vendors on either supported wire protocol, set up in Settings. |

The agent's tools: read, write, edit, delete, shell, glob, grep, web fetch, web search, sub-agents, and asking you a question. Stop ends a running command's whole process tree. The interface is available in English and Simplified Chinese.

## Life of a tool call

```mermaid
flowchart LR
    call["Model asks<br/>for a tool call"] --> engine{"Permission engine<br/>8 layers"}
    engine -->|deny| refused["Refused,<br/>model is told why"]
    engine -->|must ask| card["Approval card"]
    engine -->|allow| run
    card -->|you approve| run["Run"]
    card -->|you decline| refused
    run -->|file change| snap["Back up the file,<br/>then write"]
    run -->|shell command| box["OS sandbox:<br/>working folders only,<br/>no network by default"]
    snap --> tape[("Session tape<br/>append-only")]
    box --> tape
    refused --> tape
```

Each tool call ends with exactly one recorded result, whether it ran, was refused, was stopped, or the app crashed halfway.

## How it is tested

- **4,200+ unit and integration tests** (Vitest) and **300+ end-to-end tests** that drive the real Electron app with Playwright.
- **Fault injection**: 200 seeded stop points and 200 simulated crash points on each wire protocol. In every case each tool call still ends with exactly one result.
- **Agent evals**: 20 tasks run with a real model. Each is graded by a check script that reads only the workspace files and the tape, never the model's own account of what it did.
- **CI on every PR**: format, lint, typecheck, unit tests, build and the eval gate; end-to-end tests on Linux; the sandbox black-box suite on Linux and macOS. Releases are built by CI, installed the way a user would, and smoke-tested before a draft is created.
- **Spec first**: every piece of work has a spec with numbered acceptance criteria and a plan that tracks it step by step.

## Not there yet

- Session list, rename, archive and delete (in progress), then message flow and task progress.
- Extensions: skills, plugins, and apps or artifacts rendered from MCP servers.
- Memory, knowledge bases and research.
- A multi-tenant cloud host on the same kernel.
- Signing and notarization, automatic update, and builds for Windows and Intel Macs.

The full plan is in the [stage table](docs/architecture/master-reference.md#阶段表).

## Development

Requires Node 22.12 or later and pnpm 10.30 or later.

```sh
pnpm install                  # also installs git hooks and downloads Electron
pnpm dev                      # desktop app with hot reload
pnpm check                    # format, lint, typecheck, unit and integration tests
pnpm build && pnpm test:e2e   # end-to-end tests against the built app
```

Keys added in Settings go to the OS keychain. For development you can instead copy `.env.example` to `.env.local` (gitignored, ignored by packaged builds); `pnpm dev` picks it up. `pnpm test:live` and `pnpm eval` call a real endpoint and cost tokens, so CI never runs them. When starting Electron from inside an Electron-hosted terminal, unset `ELECTRON_RUN_AS_NODE` first.

| Path | Contents |
|---|---|
| `packages/kernel` | Agent loop, providers, tape, permission broker, MCP host. Host-independent: it never imports Electron or touches the filesystem directly. |
| `packages/contracts` | zod schemas for IPC and the desktop↔server bridge |
| `apps/desktop` | Electron host |
| `apps/server` | Multi-tenant cloud host (planned) |
| `examples/plugins` | Sample plugins for the planned extension layer |

## Documentation

The project is developed spec-first, and the design documents are written in Chinese.

| Document | What it covers |
|---|---|
| [Architecture overview](docs/architecture/overview.md) | Modules and their boundaries, data flow, tech stack |
| [Master reference](docs/architecture/master-reference.md) | Goals, non-goals and the stage plan |
| [Spec index](docs/README.md) | Every spec and its status |
| [Decision records](docs/adr/) | Why Electron, the license, the provider layer |
| [AGENTS.md](AGENTS.md) | Rules for people and coding agents working in this repository |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to send a change |

## Security

Please report vulnerabilities privately. [SECURITY.md](SECURITY.md) also lists the known limits of the sandbox and of file restore.

## License

Apache License 2.0. See [LICENSE](LICENSE). Code brought in from other repositories is listed in [NOTICE](NOTICE). The Tenon name and logo are not covered by the license.

## Name

A tenon is the part of a joint that holds by shape, not by glue. The kernel, contracts and permission gates are meant to fit that way.
