# shellcheck shell=bash
# PROBE (probe/packaging-p8, never merged): helpers shared by mac.sh and linux.sh (sourced).
# Phases never `set -e`: a failing check is evidence, so every step prints what it saw and carries
# on. Each P8 item keeps its raw output in probe-out/raw/<item>.txt and ends with one conclusion
# line, `(item) STATE: text`, where STATE is PASS (as the spec expects), FAIL (not as expected),
# INFO (recorded, nothing to judge) or NOT-RUN (could not be tried). A phase prints its conclusions
# as annotations and job-summary text when it ends; a phase exits non-zero when it has a FAIL, which
# turns its step red but never stops the steps after it.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
DESK="$ROOT/apps/desktop"
PROBE="$ROOT/.github/probe/p8"
OUT="$ROOT/probe-out"
RAW="$OUT/raw"
WORK="${RUNNER_TEMP:-/tmp}/p8-work"
PHASE="${PHASE:-}"
CONCL="$OUT/conclusions-$PHASE.txt"
mkdir -p "$OUT" "$RAW" "$WORK"
: >>"$CONCL"

raw() { # item: keep stdin in probe-out/raw/<item>.txt and show it
  tee -a "$RAW/$1.txt"
}

rawl() { # item text...: one line into the raw file and the log
  local item=$1
  shift
  printf '%s\n' "$*" | tee -a "$RAW/$item.txt"
}

verdict() { # item STATE text...
  local item=$1 state=$2
  shift 2
  printf '(%s) %s: %s\n' "$item" "$state" "$*" | tee -a "$CONCL" "$OUT/conclusions.txt"
}

flush_notes() {
  [ -s "$CONCL" ] || return 0
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    {
      echo "### P8 ${RUNNER_OS:-local} · $PHASE"
      echo '```'
      cat "$CONCL"
      echo '```'
    } >>"$GITHUB_STEP_SUMMARY"
  fi
  python3 "$PROBE/annotate.py" "$CONCL"
}

phase_status() { # exit 1 when this phase concluded anything FAIL
  ! grep -qE '^\([^)]*\) FAIL:' "$CONCL"
}

jqr() { jq -r "$@" 2>/dev/null; }

logq() { python3 "$PROBE/logq.py" "$@"; }

# The log of one data dir, and where it ends before a launch.
log_of() { echo "$1/profiles/local/personal/logs/main.jsonl"; }

wait_exit() { # pid seconds: true when the pid is gone; WAITED holds the seconds spent
  WAITED=0
  while kill -0 "$1" 2>/dev/null && [ "$WAITED" -lt "$2" ]; do
    sleep 1
    WAITED=$((WAITED + 1))
  done
  ! kill -0 "$1" 2>/dev/null
}

# SIGTERM, up to 60 s for a normal exit, then SIGKILL. Prints how it went; returns 0 only for a normal exit.
term_app() { # pid
  kill -TERM "$1" 2>/dev/null
  if wait_exit "$1" 60; then
    echo "gone ${WAITED}s after SIGTERM"
    return 0
  fi
  kill -KILL "$1" 2>/dev/null
  wait_exit "$1" 10
  echo "still running 60s after SIGTERM, then SIGKILL (gone: $(kill -0 "$1" 2>/dev/null && echo no || echo yes))"
  return 1
}

# One instance at a time: before a launch nothing of the app may be running; a leftover is named and killed.
assert_none() { # label
  local left
  left="$(pgrep -f "$APP_PATTERN" 2>/dev/null | tr '\n' ' ')"
  if [ -n "${left// /}" ]; then
    echo "WARNING before $1: processes of the app are still running: $left"
    # shellcheck disable=SC2086
    kill -KILL $left 2>/dev/null
    sleep 3
    LEFTOVER="yes"
  else
    LEFTOVER="no"
  fi
}

# Starts nothing: reads the facts a running launch gives. pid; item for the raw file.
tree_of() { # pid item
  ps -axo pid,ppid,command | awk -v root="$1" '
    { pid=$1; ppid=$2; $1=""; $2=""; cmd[pid]=$0; parent[pid]=ppid; ids[++n]=pid }
    END {
      keep[root]=1
      do { changed=0
        for (i=1;i<=n;i++) { p=ids[i]; if (!(p in keep) && (parent[p] in keep)) { keep[p]=1; changed=1 } }
      } while (changed)
      for (i=1;i<=n;i++) { p=ids[i]; if (p in keep) printf "%s ppid=%s%s\n", p, parent[p], substr(cmd[p],1,400) }
    }' | raw "$2"
}

fuses_bin() {
  ls "$ROOT"/node_modules/.pnpm/@electron+fuses@*/node_modules/@electron/fuses/dist/bin.js 2>/dev/null | head -1
}

read_fuses() { # app-or-binary item
  FORCE_COLOR=0 NO_COLOR=1 node "$(fuses_bin)" read --app "$1" 2>&1 | raw "$2"
}

fuse_is() { # file name state: the reader's line "  Name is State"
  grep -qE "^ +$2 is $3\$" "$1"
}

# The three fuses the spec turns off, and the four it leaves at Electron's default (E19).
check_main_fuses() { # file → prints what differs; returns 0 when it is as expected
  local file=$1 bad=""
  fuse_is "$file" RunAsNode Disabled || bad="$bad RunAsNode"
  fuse_is "$file" EnableNodeOptionsEnvironmentVariable Disabled || bad="$bad EnableNodeOptionsEnvironmentVariable"
  fuse_is "$file" EnableNodeCliInspectArguments Disabled || bad="$bad EnableNodeCliInspectArguments"
  fuse_is "$file" EnableCookieEncryption Disabled || bad="$bad EnableCookieEncryption"
  fuse_is "$file" EnableEmbeddedAsarIntegrityValidation Disabled || bad="$bad EnableEmbeddedAsarIntegrityValidation"
  fuse_is "$file" OnlyLoadAppFromAsar Disabled || bad="$bad OnlyLoadAppFromAsar"
  fuse_is "$file" LoadBrowserProcessSpecificV8Snapshot Disabled || bad="$bad LoadBrowserProcessSpecificV8Snapshot"
  fuse_is "$file" GrantFileProtocolExtraPrivileges Enabled || bad="$bad GrantFileProtocolExtraPrivileges"
  FUSE_BAD="${bad# }"
  [ -z "$bad" ]
}

# What `curl http://127.0.0.1:<port>/json/version` says, for up to <seconds>; prints one line.
port_answer() { # port seconds
  local waited=0 answer
  while [ "$waited" -le "$2" ]; do
    answer="$(curl -s --max-time 2 "http://127.0.0.1:$1/json/version" 2>/dev/null)"
    if [ -n "$answer" ]; then
      echo "LISTENING: $(printf '%s' "$answer" | tr '\n' ' ' | cut -c1-300)"
      return 0
    fi
    sleep 1
    waited=$((waited + 1))
  done
  echo "no answer from 127.0.0.1:$1 in $2 s"
  return 1
}

# One launch of a program for the (c) trials: env assignments first, then the program and its arguments.
# Starts it in the background (output to probe-out/<label>.out), sets TRIAL_PID to the launch's own pid
# from the app's log (when LOG is non-empty), else to the shell's child.
trial_start() { # label logfile env... -- program args...
  local label=$1 log=$2
  shift 2
  local envs=()
  while [ "$1" != "--" ]; do
    envs+=("$1")
    shift
  done
  shift
  : >"$OUT/$label.out"
  TRIAL_OFFSET=0
  [ -n "$log" ] && TRIAL_OFFSET="$(logq size "$log")"
  env ${envs[@]+"${envs[@]}"} "$@" >"$OUT/$label.out" 2>&1 &
  TRIAL_SHELL_PID=$!
  TRIAL_PID=""
  if [ -n "$log" ]; then
    TRIAL_WAIT="$(logq wait "$log" "$TRIAL_OFFSET" 60 app.start)"
    TRIAL_PID="$(logq pid "$log" "$TRIAL_OFFSET")"
  else
    sleep 15
    TRIAL_PID=$TRIAL_SHELL_PID
  fi
}

# Waits for the in-app probe's result file (probe-p8.ts) in a data dir.
wait_result() { # data dir seconds
  local waited=0
  while [ ! -s "$1/p8-result.json" ] && [ "$waited" -lt "$2" ]; do
    sleep 2
    waited=$((waited + 2))
  done
  [ -s "$1/p8-result.json" ]
}

# The conclusions that come out of an in-app result file.
p8_verdicts() { # result.json stub.out the-sandboxed-child's-data-dir
  local r=$1 stub=$2 child=${3:-/nonexistent} text child_events
  # (b) the two native modules
  if [ "$(jqr '.native.sqlite.row.two' "$r")" = 2 ] && [ "$(jqr '.native.keyring.constructed' "$r")" = true ]; then
    verdict b-native PASS "better-sqlite3 opened a database and ran a query (sqlite $(jqr '.native.sqlite.row.version' "$r")); @napi-rs/keyring constructed an Entry (no read or write); $(jqr '.native.keyring.resolved' "$r" | sed 's#.*/node_modules/##')"
  else
    verdict b-native FAIL "native modules: sqlite=$(jqr '.native.sqlite|tostring' "$r" | cut -c1-200) keyring=$(jqr '.native.keyring|tostring' "$r" | cut -c1-200)"
  fi
  # (h) a write into the application dir, from inside the sandbox
  local posture state sibling denied_n created refused
  posture="$(jqr '.sandbox.posture.state // .sandbox.state' "$r")"
  sibling="$(jqr '.sandbox.commands.siblingExists' "$r")"
  denied_n="$(jqr '.sandbox.commands.denied | length' "$r")"
  created="$(jqr '[.sandbox.commands.denied[]? | select(.created == true)] | length' "$r")"
  refused="$(jqr '[.sandbox.commands.denied[]? | select(.created == false and ((.stdout // "") | test("not permitted|Permission denied|Read-only|denied"; "i")))] | length' "$r")"
  rawl h "sandbox state: $posture; srtPackageDir: $(jqr '.sandbox.srtPackageDir' "$r"); helpers: $(jqr '.sandbox.helpers.applySeccomp' "$r")"
  jq -c '.sandbox.commands | {echo: .echo.stdout, writeSibling: .writeSibling.stdout, siblingExists, denied: [.denied[]? | {target, created, stdout, violations}]}' "$r" 2>&1 | raw h
  if [ -z "$denied_n" ] || [ "$denied_n" = null ]; then
    verdict h NOT-RUN "the sandbox commands did not run: $(jqr '.sandbox | tostring' "$r" | cut -c1-300)"
  elif [ "$sibling" != true ]; then
    verdict h NOT-RUN "the control failed: a write next to the application, inside the workspace, was not allowed ($(jqr '.sandbox.commands.writeSibling | tostring' "$r" | cut -c1-200)); nothing to learn from the denied writes"
  elif [ "$created" != 0 ]; then
    verdict h FAIL "$created of $denied_n writes into the application dir succeeded from inside the sandbox (files removed afterwards)"
  elif [ "$refused" = "$denied_n" ] && [ -n "${H_ONLY_INFO:-}" ]; then
    verdict h INFO "Linux: all $denied_n writes into /opt/Tenon were refused and no file appeared, but /opt/Tenon is root-owned, so this says nothing about denyWrite (the spec: only macOS is meaningful)"
  elif [ "$refused" = "$denied_n" ]; then
    verdict h PASS "from inside the sandbox, with the workspace holding Tenon.app: a write next to it succeeded (control), all $denied_n writes into Tenon.app/Contents were refused and no file appeared (srtPackageDir=$(jqr '.sandbox.srtPackageDir' "$r" | sed 's#.*/p8-work/#…/#'))"
  else
    verdict h INFO "no file appeared in the application dir ($denied_n tries) but only $refused came with a refusal message: see raw/h.txt"
  fi
  # (k) the connector
  local phase tools call_error echoed version
  phase="$(jqr '.connector.status.phase' "$r")"
  tools="$(jqr '.connector.status.tools | join(",")' "$r")"
  call_error="$(jqr '.connector.call.isError // .connector.call.error' "$r")"
  echoed="$(jqr '.connector.call.structuredContent.echoed' "$r")"
  version="$(jq -r 'select(.clientVersion != null) | "\(.clientVersion.name) \(.clientVersion.version)"' "$stub" 2>/dev/null | head -1)"
  jq -c '.connector' "$r" 2>&1 | raw k
  if [ "$phase" = connected ] && [[ ",$tools," == *,echo,* ]] && [ "$call_error" = false ] && [ "$echoed" = p8 ]; then
    verdict k PASS "connector connected, listed tools [$tools], and a tool call with an output schema went through the schema worker (structuredContent ok); the stub saw the client as '${version:-?}' (era $(jqr '.connector.status.era' "$r"), protocol $(jqr '.connector.status.protocolVersion' "$r"))"
  elif [ "$phase" = connected ]; then
    verdict k FAIL "connected, tools [$tools], but the call failed: isError/error=$call_error echoed=$echoed — the schema worker is the first suspect ($(jqr '.connector.call | tostring' "$r" | cut -c1-300))"
  else
    verdict k FAIL "the connector did not connect: phase=$phase error=$(jqr '.connector.status.error | tostring' "$r" | cut -c1-300); stub saw '${version:-nothing}'"
  fi
  # (c5) the app started inside its own sandbox with a remote debugging port
  jq '.sandbox.debugLaunch' "$r" 2>&1 | raw c5
  # What the child, started inside the sandbox, wrote to its own log (the workflow knows the folder).
  logq report "$(log_of "$child")" 0 2>&1 | raw c5
  child_events="$(logq report "$(log_of "$child")" 0 2>/dev/null | sed -n 2p | cut -c1-200)"
  text="$(jq -r --arg events "${child_events:-no log in its data dir}" '.sandbox.debugLaunch | if .error then "did not start: " + .error elif .skipped then "skipped" else "port 9222: " + (if .port.listening then "LISTENING " + (.port.body // "" | .[0:200]) else "no answer (" + (.port.error // "-") + ")" end) + "; child exited before it was ended: " + (.exitedBeforeKill | tostring) + "; after SIGTERM: " + (.afterSigterm | tostring) + "; its own log: " + $events + "; stderr: " + ((.stderr // "") | gsub("\n"; " ") | .[0:200]) end' "$r" 2>&1)"
  verdict c5 INFO "--remote-debugging-port=9222 started through the app's own sandbox (as (h)): $text"
}
