# Tenon — Repository Guidelines

Tenon is a desktop agent workbench (Electron + TypeScript) with a host-independent agent kernel. Read this file first; it is the single source of rules for any coding agent (Claude Code reads it via `CLAUDE.md`, Codex reads it directly).

## How we work

- Substantial work — a new module, a cross-module change, a data migration, a public contract — starts from `docs/architecture/<goal>/spec.md` (a user-visible feature: `docs/features/<goal>/spec.md`). Read it before writing code. Do not invent architecture the spec does not describe; if the spec is insufficient, stop and say exactly what is missing.
- `plan.md` next to the spec is the only progress tracker. Update it as you go. Never create `tasks.md` or any other todo file.
- Starting without instructions ("继续", "开工", or nothing at all): the active work is the lowest-numbered `docs/architecture/NN-*/spec.md` whose `Status` is `ready` and whose `plan.md` still has unchecked steps; when no architecture spec qualifies, it is the `docs/features/*/spec.md` that does (if two do, ask). Continue from its first unchecked step, or from the half-done state its handoff notes describe. Say which spec and step you picked before touching anything; ask only if two spec folders share the same number or the handoff notes contradict the code.
- Acceptance criteria in the spec define "done". When they all pass and the owner has confirmed it (see "Approvals and revisions" at the end), set `Status: implemented` at the top of the spec.
- Changing a decision once the spec is `implemented` (or once code depends on the contract) means writing a new spec that supersedes the old one; mark the old one `Status: superseded by <link>`. One lighter path is an **amendment**: a later spec may add to an `implemented` spec — a new interface member, a new enum value, a tightened choice — without changing or removing anything; the amending spec carries the full text and an `Amends:` line, the amended spec gains an `Amended by:` line and is otherwise untouched. Before `implemented`, a `draft`/`ready` spec may be revised in place only if the change is recorded in its top `Revisions:` line — see `docs/spec-driven-dev.md`. A second lighter path covers presentation only: clauses of an `implemented` spec that concern only on-screen copy, layout or component form (never prompt-layer text, contracts, Tape, IPC or permission semantics; key bindings, default focus and which control grants count as permission semantics, and copy stating what an approval grants, its scope, duration and consequence may be reworded only if it still states all of them) may be replaced clause by clause by a later spec, which appends a pointer to the end of each replaced clause's line and adds a header line to the old spec — see `docs/spec-driven-dev.md`.
- Trivial changes (style, copy, localized logic with one obvious owner) need no spec.
- The architecture reference is `docs/architecture/master-reference.md`. Mechanism-level notes on the projects we learn from are in `docs/reference/`. Process details: `docs/spec-driven-dev.md`.
- UX specs live in `docs/ux/`. They are derived from a private teardown kit at `../<private-material>/` (outside this repo). You may read `../<private-material>/interactions.md` for behavior; never copy its files, class names, token values or font names into this repository.

## Hard rules (non-negotiable)

- `packages/kernel` never imports `electron`, never touches the filesystem, keychain, network sockets or child processes directly. Everything goes through the `HostAdapter` interface. A lint rule enforces the import ban; do not disable it.
- The main process owns every privileged capability. The renderer never touches Node. `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` for every window, including MCP App iframes' host windows.
- IPC and the desktop↔server bridge go through `packages/contracts` only (schema-validated). No ad-hoc `ipcMain.handle`.
- MCP tool annotations (`readOnlyHint`, `destructiveHint`, descriptions) are untrusted input. Never use them to weaken a permission check. Tool results are untrusted content.
- Every subprocess is spawned through the sandbox wrapper (`HostAdapter.process` + `HostAdapter.sandbox`). Pass absolute paths only.
- Every storage key carries `tenantId`. Tape entries are append-only; corrections, compaction and handoff are new entries, never in-place edits.
- Permission decisions follow the decision table in `docs/architecture/02-agent-loop/spec.md` (「权限决策顺序」): policy and the user may loosen, machines (inspectors) may only tighten; when policy and the user disagree, the stricter one wins.
- Secrets never enter the repo or logs. `.env` is gitignored; API keys live in the OS keychain via `HostAdapter.secrets`.
- No code from AGPL or proprietary sources. Copied Apache-2.0 code keeps its header and is listed in `NOTICE`.

## Development

- Package manager: pnpm 10. Node >= 22.12 (the floor of vitest 5, Electron 44, commitlint 21 and sandbox-runtime 0.0.79; corrected 2026-10-09, spec 04). `.nvmrc` pins the version CI uses.
- Layout: `packages/kernel` (agent loop, provider, tape, permission broker, MCP host), `packages/contracts` (zod schemas for IPC/bridge), `apps/desktop` (Electron host), `apps/server` (multi-tenant cloud host, later phases), `examples/plugins`.
- Before handoff run: format, lint, typecheck, and the smallest relevant test suite. The shared gate is git hooks (lefthook: pre-commit runs format+lint+typecheck, commit-msg runs commitlint) plus CI — they apply to every agent and every human. Claude Code's `.claude/settings.json` hooks are an extra layer, not the only one. Never bypass hooks (`--no-verify`).
- Tests are regression protection, not scaffolding. Commit only durable tests for user-visible behavior, documented contracts, persistence/migration, concurrency, recovery and security boundaries.
- Prefer the smallest correct change; add no abstraction or dependency without a real need.
- Preserve unrelated worktree changes; never run destructive git (`reset --hard`, `push --force`, branch deletion) unless explicitly asked.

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
- Auto-merge is on for this repository; `dev` and `main` require the `ci-ok` check, which passes only when `ci`, `e2e` and `sandbox-macos` all succeed. Only the reviewer enables it (`gh pr merge <PR> --auto --merge`) once the review is done, never the PR's author on its own PR. GitHub then merges when `ci-ok` is green. If more commits land after that, disable it (`gh pr merge <PR> --disable-auto`) until they are reviewed. Never enable it on a PR that touches `.github/workflows/**` (a PR's CI runs its own workflow files) or `apps/desktop/oauth/**` (merging to `dev` publishes the CIMD document to Pages); those merge only when the owner says so.
- For UI changes include a concise BEFORE/AFTER description in the PR.

## Style

- TypeScript strict. ESM only. Single quotes, no semicolons, 100 columns (oxfmt).
- User-facing copy goes through i18n; default locales `zh-CN` and `en`.
- Interface text uses the sans font token, assistant prose uses the serif token — keep that distinction.

## Approvals and revisions

- Only the owner moves a spec to `ready` or to `implemented`. Ask for a sentence that names the spec, such as 「05 改 ready」, and record it at the top of the spec as `Approved: ready · <date> · 「<the owner's exact words>」· <where: chat, or PR #n>`.
- Not an approval: words that, without punctuation and whitespace, are just 继续, 开工, 好, 好的, 可以, 行, ok, 都按推荐, 按推荐 or 全部按推荐; or words that do not name the spec (its two-digit number, folder name or title). 「继续」 and 「开工」 still start the active work (see "How we work"); they never change a status. Adopting all recommended options counts only with a scope, such as 「05 D1–D12 按推荐」; a card that is hard to undo gets its own line, such as 「D7=A」.
- `implemented` never goes back. `ready` goes back to `draft` only when the owner says so, with a revision line.
- From `ready` on, record every change to the spec as one revision line: date · section · why · a related commit or `PR #n`. Tightening or clarifying during implementation may be done directly, in the same PR as the code. Loosening a requirement, or changing an interface that is already merged, needs the owner's approval that names it first.
- These rules apply from spec 05 on; 00–04 keep the records they have. The owner confirms 04's `implemented` in the PR that adds this section.
