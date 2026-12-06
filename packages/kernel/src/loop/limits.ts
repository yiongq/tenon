/**
 * The loop's limits (spec 02 §上限、守卫与用量). The step limit, the no-progress repeats and the
 * machine-denial cap are counted from the Tape, never in memory, so a restart keeps them (F3); the
 * three STOP_* waits are the stop and Bash-timeout sequence's. Plan step 23 measured the first two
 * on two fork fixtures (apps/desktop/test/stop-tree.test.ts, which CI also runs on Linux); step 34
 * recorded nothing about the three, so they stay 待校准.
 * Child limits were approved in spec 02 Revisions (20). Step 34 kept `SUBAGENT_STEP_LIMIT` and
 * `SUBAGENT_TOKEN_LIMIT`, on child Runs far too small to reach either
 * (docs/evals/calibration-2026-09-28.md「步数与子 Run 用量口径」).
 */
export const STEP_LIMIT = 100 // 主会话，每条用户消息（H11 ownerNote）
export const SUBAGENT_STEP_LIMIT = 30
export const SUBAGENT_TOKEN_LIMIT = 500_000
export const SUBAGENT_DEADLINE_MS = 300_000
export const NO_PROGRESS_REPEATS = 4 // master-reference.md:900
export const MACHINE_DENIAL_CAP = 3 // F2
export const MACHINE_DENIAL_ROUND_CAP = 20 // 06 §熔断
export const RETRY_CAP = 2 // 02 全局重试上限（H12）；第 34 步保留：只有 1 次真实重试样本（成功）
export const STOP_TERM_GRACE_MS = 500 // SIGTERM 之后等多久发 SIGKILL（停止与 Bash 超时同用），待校准（2026-09-27 macOS 26.3 本机实测够用：两个 fork 夹具停止后约 502 ms 进程树清空；Linux 以 CI 上 stop-tree.test.ts 为准；第 34 步没给结论）
export const STOP_EXIT_CONFIRM_MS = 500 // SIGKILL 之后等 exited 的确认窗口，待校准（同上：exited 在 SIGKILL 后 1 ms 内到达）；与上一项之和 ≤ 1000（§13 的 1 秒）
export const STOP_WRITE_WAIT_MS = 2_000 // 进程内写操作的等待上限，待校准；desktop 退出等待取它加 STOP_TERM_GRACE_MS，从这里导入
