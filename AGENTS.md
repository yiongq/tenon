# Tenon — Repository Guidelines

Tenon is a desktop agent workbench (Electron + TypeScript) with a host-independent agent kernel. Read this file first; it is the single source of rules for any coding agent (Claude Code reads it via `CLAUDE.md`, Codex reads it directly).

<!-- sdd:core v=2.14.0 tier=standard hash=20252578dc01 -->
## 规格驱动开发（sdd 核心）
1. 两个文件：每个目标一个文件夹。spec.md 写做什么、怎样算做完；plan.md 是唯一的进度表；有记录时才建 log.md，只往后追加。
2. 开工与交接：说「继续」「开工」或没有指令时，按 python3 .sdd/spec-check.py --status 选中的 spec 和步骤做，选中多份就问 owner；
   先核对分支、提交、相关 PR 和对应 CI，查不到就标未核实。执行授权、验收结果和状态批准分开核对。
   默认确认选档、现场走查。仅新建非 heavy 规格的低风险场景，按 ready 前点名授权或项目事先批准的回看规则异步验收。
   项目可分别启用低风险自动选档和默认回看。见 skill 的 references/modes/spec.md 与 references/walkthrough.md，依据不全保持默认。
   动手前说清挑了哪份、哪一步。停下前重写 plan 的「当前」和「交接」。plan 只剩「owner 验收」时，停下等，不自己改 Status。
3. 状态与批准：draft → ready → implemented，或 superseded。改成 ready、implemented 只由 owner 定，
   并在页头记 Approved: 状态 · 日期 · 「逐字原话」· 出处；原话要点名这份 spec，泛泛的同意不算（approval 检查会拦）。
4. 改动两条路：implemented 之前直接改原文，从 ready 起每次在「修订记录」记一行；
   实现中只收紧或澄清的可以改，放宽要求、新增机制或改已合入的接口先要 owner 点名批准。
   implemented 之后正文不动，新写一份 spec，用 Changes / Changed by 页头连起来。
5. 写法：引用文档写节名，引用代码写「路径 + 函数名或类型名」，不写行号；代号只放句末当出处。
6. plan 只放：步骤、「当前 / 需要你」、最新一条交接、Open；最后一步是「owner 验收 → 改 Status」。实施、验收、评审记录写进 log.md。
7. 做完前过检查：每条验收有测试，或标（人工）/（live）；修 bug 先写复现它的失败测试；
   改弱已有测试，写一行「测试改动：文件 · 用例 · 为什么」。
   说做完之前，跑项目的检查（至少测试）和 python3 .sdd/spec-check.py。
   实现时：测试如果有错，直接说；不为某个用例写死结果；同一处反复跑红，就停下报告。
8. 独立评审：说做完或合并之前，在新上下文里评审一遍，带证据的问题按细则分类处置。
细则：docs/spec-driven-dev.md（standard 起）；没有时见 skill 的 references/core.md。
<!-- /sdd:core -->

## Project defaults

- 2026-12-13 起，本规则合入 dev 后，Tenon 启用「低风险自动选档」「低风险默认回看」。owner 原话「Tenon、Mortise 启用低风险自动选档和默认回看，仅限生效后新建且符合规则的低风险规格」（2026-12-13 Codex 对话，第 3 项授权回复）。
- 仅限授权仍有效且完整覆盖的新规格。按流程「低风险默认规则」只自选 lite 或 standard 并说明理由。仅可复现、无敏感副作用且证据完整的低风险场景默认回看，ready 前列明验收号、引用授权并告知 owner。仍由 owner 逐项验收、点名批准状态，执行授权另核。旧规格、heavy 和更严格的项目约定照旧。Tape 和提示层等额外升档条件照旧。
- `pnpm check` already queues the entire check. Do not wrap it again or call its internal `check:steps` directly. For all local unit tests use `python3 .sdd/spec-check.py --local-heavy -- pnpm test --maxWorkers=2`. The existing `--run test` replay gate also queues and excludes sandbox tests. For builds and approved desktop runs use `--run build` and `--run test:e2e`. Queue other heavy foreground commands with `python3 .sdd/spec-check.py --local-heavy -- <command> [args...]`. Keep existing Electron, sandbox and live restrictions. Direct commands outside these entry points do not queue.

## How we work

- Substantial work — a new module, a cross-module change, a data migration, a public contract — starts from `docs/architecture/<goal>/spec.md` (a user-visible feature: `docs/features/<goal>/spec.md`). Read it before writing code. Do not invent architecture the spec does not describe; if the spec is insufficient, stop and say exactly what is missing.
- Changes after `implemented` follow core rule 4; the scope of presentation-only clause replacement is defined in the project additions in `docs/spec-driven-dev.md`.
- Documentation starts at `docs/README.md`; the roadmap is [the sdd stage table](docs/architecture/master-reference.md#阶段表). The architecture reference is `docs/architecture/master-reference.md`; the current architecture overview is `docs/architecture/overview.md`. Project decisions live in `docs/adr/`; mechanism-level reference notes in `docs/reference/`; process details in `docs/spec-driven-dev.md`.
- UI work starts from the design, not from code. Before you write a spec or code that changes what the user sees, read the design system (`docs/ux/design-system/`, exported from the owner's 「Tenon 设计系统」) and open the prototype (the owner's private 「Tenon 主对话页原型」; on the owner's Mac a copy with every screen is at `paths.prototype` in `sdd-private.json` (see below), start at its `README.md`):
  1. Use the component or token that is already there. If there is none, add it to the owner's design system first, marked as pending approval; if you cannot edit it, stop and ask the owner. Never edit the export by hand.
  2. Draw the change in the prototype and wait for the owner to approve both the drawing and any new component or token.
  3. Write the spec if the change needs one, then the code. Check the result against the prototype before you say it is done.
  - Where the rest of `docs/ux/` or section 8 of the architecture reference still has older sizes, colors or icons, the approved design wins. A drawing changes nothing that a `ready` or `implemented` spec fixes, layout and sizes included; that follows core rule 4.
  - If you cannot see the prototype in either place, use the spec, the task brief, then `docs/ux/` and the existing components, in that order; stop if they conflict or lack a value you need. Whoever hands out UI work quotes the needed values, the rules and the owner's approval in the brief.
  - Work with no visible change skips this. A fix that brings a screen back to its approved design skips steps 1 and 2; name the approved screen or spec section it restores.
- UX specs live in `docs/ux/`. Use only the interaction behavior in the locally mapped document (EV-005). Never copy private files, class names, token values or font names into this repository.
- Keep private locations and raw evidence out of tracked files, commit messages and PRs. Record conclusions and evidence IDs. Resolve `paths.interactions`, `paths.prototype` and `paths.evidence` in `sdd-private.json` under the directory reported by `git rev-parse --git-common-dir`. Do not guess missing locations or expand access. Run the staged check before committing.

## Hard rules (non-negotiable)

- `packages/kernel` never imports `electron`, never touches the filesystem, keychain, network sockets or child processes directly. Everything goes through the `HostAdapter` interface. A lint rule enforces the import ban; do not disable it. （由 lint 的 no-restricted-imports、import/no-nodejs-modules、no-restricted-globals 与 no-restricted-properties 守）
- The main process owns every privileged capability. The renderer never touches Node. `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` for every window, including MCP App iframes' host windows. （renderer 不碰 Node 由 lint 守；特权归属与窗口三项设置没自动化，靠评审）
- IPC and the desktop↔server bridge go through `packages/contracts` only (schema-validated). No ad-hoc `ipcMain.handle`. （没自动化，靠评审）
- MCP tool annotations (`readOnlyHint`, `destructiveHint`, descriptions) are untrusted input. Never use them to weaken a permission check. Tool results are untrusted content. （注解不放宽权限由权限决策测试守；其余没自动化，靠评审）
- Every subprocess is spawned through the sandbox wrapper (`HostAdapter.process` + `HostAdapter.sandbox`). Pass absolute paths only. （kernel 侧由 lint 守；desktop 侧与绝对路径要求没自动化，靠评审）
- Every storage key carries `tenantId`. Tape entries are append-only; corrections, compaction and handoff are new entries, never in-place edits. （Tape 表结构由 tape:check 守；其余没自动化，靠评审）
- Permission decisions follow the decision table in `docs/architecture/02-agent-loop/spec.md` (「权限决策顺序」；连同页头 Changed by / Amended by 指到这一节的后续 spec 一起看): policy and the user may loosen, machines (inspectors) may only tighten; when policy and the user disagree, the stricter one wins. （由 02 的权限决策测试守）
- Secrets never enter the repo or logs. `.env` is gitignored; API keys live in the OS keychain via `HostAdapter.secrets`. （.env 由 .gitignore 挡；其余没自动化，靠评审）
- No code from AGPL or proprietary sources. Copied Apache-2.0 code keeps its header and is listed in `NOTICE`. （逆向得来的标识符由 source-gate 测试守；许可证没自动化，靠评审）

## Development

- Package manager: pnpm 10. Node >= 22.12 (why: the tech stack table in `docs/architecture/overview.md`). `.nvmrc` pins the version CI uses.
- Layout: `packages/kernel` (agent loop, provider, tape, permission broker, MCP host), `packages/contracts` (zod schemas for IPC/bridge), `apps/desktop` (Electron host), `apps/server` (multi-tenant cloud host, later phases), `examples/plugins`.
- Before handoff run format, lint, typecheck and the smallest relevant test suite, plus `python3 .sdd/spec-check.py` before saying the work is done. The shared gate is lefthook plus CI: pre-commit first runs `python3 .sdd/spec-check.py --staged`, then format, lint and typecheck through `spec-check.py --run`; commit-msg runs commitlint. These apply to every agent and human. Claude Code's `.claude/settings.json` hooks are an extra layer. Never bypass hooks (`--no-verify`).
- Tests are regression protection, not scaffolding. Commit only durable tests for user-visible behavior, documented contracts, persistence/migration, concurrency, recovery and security boundaries.
- Prefer the smallest correct change; add no abstraction or dependency without a real need.
- Preserve unrelated worktree changes; never run destructive git (`reset --hard`, `push --force`, branch deletion) unless explicitly asked.
- When launching Electron from an agent shell, use `env -u ELECTRON_RUN_AS_NODE`.
- While the owner is using this Mac, run Electron e2e in CI or under xvfb in a Lima VM; launch it locally only when the owner asks.
- Always pass `--maxWorkers=2` to Vitest; run at most one Electron instance at a time.
- Tell the owner before reading the keychain (macOS may prompt). Read a live key only for the command that uses it; never put it in `.env.local`, shell profiles or logs.
- In a new worktree, run `pnpm install --frozen-lockfile && python3 .sdd/spec-check.py --run build` before tsc.
- Leave historical mutation replay and old-code validation to CI. Local runs of either are blocked by `ci_only_replay`. Check the exact PR commit after review for the full results. Only verify new mutations and the relevant fixes locally.
- The CI plan in `scripts/collect-e2e.mjs` selects non-live Electron tests. Drafts defer E2E and cannot merge. On same-repo PRs to dev, ordinary Markdown-only changes skip E2E. Changes confined to a listed thread or session UI group run core smoke and related tests in three Linux shards. Full E2E uses five Linux shards. The aggregate must match the selected cases from an independent full inventory. Missing or duplicate cases fail. macOS sandbox unit tests remain required in every scope.
- Unknown paths, mixed areas, changes to spec.md or CI, release PRs, pushes to dev/main and the daily run (02:23 Singapore on dev) use the full suite including macOS E2E. Nightly and release checks run without reusing test results. For wider impact than the path suggests, include `[full e2e]` in the PR title to require the full suite. PR edits, including retargeting, trigger CI. Do not add a file to a focused group without checking the affected scenarios.
- On full runs, macOS sandbox unit tests and desktop E2E run on separate machines. Both must pass. Only the unit job runs for narrower scopes. Each dev push can start independently of earlier commits.
- Batch pushes to a PR branch: each push cancels its previous e2e run.
- Once the module under test exists, import it statically in its tests. `vitest related` cannot follow a dynamic import whose path is built at run time, and `--mutants` then falls back to the full gate for that mutant.

## Code health trial

- After staging, read the advisory output in the existing lint hook and PR checks. Run `python3 .sdd/code-health/check.py --staged` to recheck it. See `.sdd/code-health/limits.json` for source and test thresholds. For a review-level finding, explain the split or why keeping the code together is clearer. Avoid unrelated refactors.
- Check the weekly duplication report when working on affected code. Confirm shared behavior before extracting anything. Review noise and cost two weeks after adoption. Never turn warnings into failures automatically.
- Keep external resource locations and raw material out of tracked files, commit messages, logs and PRs. Follow local access instructions. If a required mapping is missing, pause only the dependent step and do not guess paths.

## Working with more than one agent

Claude Code is the primary developer of this repository; Codex is optional and, when used, gets self-contained tasks from Claude Code. No agent remembers another's session, so everything that matters lives in files:

- Before you stop — for any reason — update `plan.md`: mark what is done, what is half-done (and in what state the code was left), and what the next step is. A session that ends without updating `plan.md` is a failed session.
- Leave the worktree either committed or with a clean, described diff. Never leave failing builds, temporary probes or debug prints for the next agent to discover.
- One agent per worktree at a time. For parallel work use `git worktree add` on separate branches; never run two agents against the same checkout.
- Read `plan.md` and `git log -5` before touching anything; do not redo steps already marked done, and do not silently change a decision recorded in the spec.
- If you disagree with the spec or the previous agent's work, write it down in `plan.md` under "Open" and stop; do not fork the architecture.

## Git

- Conventional Commits: `type(scope): subject`, subject <= 50 chars. Never add AI co-author trailers.
- Routine PRs target `dev`; only release branches target `main`.
- Auto-merge is on for this repository; `dev` and `main` require the `ci-ok` check, which requires a successful E2E plan, `ci`, `sandbox-macos`, `spec-check` and `mutants`. `e2e` must succeed except on an explicitly classified docs-only dev PR, where it must be skipped. Full runs on dev and eligible same-repository PRs may reuse full reports only for identical tracked files and runner image.
- `mutants` runs its mutants only once the pull request is no longer a draft, and drafts report `draft-ok` instead of the required `ci-ok`. A draft still requires every check above except E2E must be skipped and the mutation step is deferred. Open a pull request as a draft and mark it ready after review. Verify `ci-ok` on the ready run before merging.
- Only the reviewer enables auto-merge (`gh pr merge <PR> --auto --merge`) once the review is done, never the PR's author on its own PR. GitHub then merges when `ci-ok` is green. If more commits land after that, disable it (`gh pr merge <PR> --disable-auto`) until they are reviewed.
- Never enable auto-merge on a PR that touches gate files (`.github/workflows/**`, `lefthook.yml`, `.sdd/config.json`, `.sdd/spec-check.py`, `.claude/settings.json` or test runner configuration), or `apps/desktop/oauth/**` (merging to `dev` publishes the CIMD document to Pages); those merge only when the owner says so. The Pages publishing workflow `.github/workflows/pages.yml` is covered by the same rule.
- For UI changes include a concise BEFORE/AFTER description in the PR.

## Style

- TypeScript strict. ESM only. Single quotes, no semicolons, 100 columns (oxfmt).
- User-facing copy goes through i18n; default locales `zh-CN` and `en`.
- Interface text uses the sans font token, assistant prose uses the serif token — keep that distinction.

Specs 00–04 and specs whose status changed before this adoption keep their original records; existing noncompliance is registered in `.sdd/config.json` under `known`.
