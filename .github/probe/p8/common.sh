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

asar_dir() {
  ls -d "$ROOT"/node_modules/.pnpm/@electron+asar@*/node_modules/@electron/asar | head -1
}

# (f), the part both platforms share: where the .node files are. Whether one is really inside
# app.asar comes from the unpacked flag in the asar header: an asar listing also names the files
# that were moved out to app.asar.unpacked, so it cannot say.
# usage: nodes_check <resources dir> <regex of this platform's own .node files>
# sets NODES_TOTAL, NODES_INSIDE, NODES_MODULES_OK (yes/no) and writes the conclusion lines f and f-prebuilds.
nodes_check() {
  local res=$1 mine=$2 header other count bytes list
  {
    echo "== .node files on disk under Resources"
    find "$res" -name '*.node' | sed "s#$res/##"
    echo "== .node entries in the app.asar header (unpacked flag read from the header)"
    node "$PROBE/asar-nodes.cjs" "$(asar_dir)" "$res/app.asar" 2>&1
  } 2>&1 | raw f
  header="$(node "$PROBE/asar-nodes.cjs" "$(asar_dir)" "$res/app.asar" 2>&1 | grep ' unpacked=')"
  NODES_TOTAL="$(printf '%s\n' "$header" | grep -c ' unpacked=')"
  NODES_INSIDE="$(printf '%s\n' "$header" | grep -c ' unpacked=false')"
  NODES_MODULES_OK=no
  if printf '%s\n' "$header" | grep sqlite3 | grep -q 'unpacked=true' &&
    printf '%s\n' "$header" | grep keyring | grep -q 'unpacked=true'; then
    NODES_MODULES_OK=yes
  fi
  other="$(printf '%s\n' "$header" | grep -Ev "$mine")"
  count="$(printf '%s\n' "$other" | grep -c ' unpacked=')"
  bytes="$(printf '%s\n' "$other" | sed -n 's/.* size=\([0-9]*\)$/\1/p' | awk '{ total += $1 } END { print total + 0 }')"
  list="$(printf '%s\n' "$other" | sed -E 's#^.*/(node_modules/)?([^ ]*/)?([^/ ]+\.node) unpacked=[a-z]+ size=([0-9]+)$#\3 \4 B#' | tr '\n' ';' | cut -c1-600)"
  {
    echo "== .node files for other platforms (not matching: $mine)"
    printf '%s\n' "$other"
  } | raw f
  verdict f-prebuilds INFO "$count .node files for other platforms ride along in the package, ${bytes:-0} bytes in all: $list"
}

# The app log's warn and error lines of one launch, kept apart: those before the SIGTERM that ends
# it, and those after (the app logs a warn when its signal handler resets the sandbox).
# usage: warn_split <log> <offset> <offset just before the SIGTERM> <pid>; sets ODD_TEXT
warn_split() {
  local before after nb na
  before="$(logq odd "$1" "$2" "$3" "$4")"
  after="$(logq odd "$1" "$3" 0 "$4")"
  nb="$(printf '%s\n' "$before" | sed -n 's/^count=//p')"
  na="$(printf '%s\n' "$after" | sed -n 's/^count=//p')"
  {
    echo "== warn and error lines before the SIGTERM (${nb:-?})"
    printf '%s\n' "$before" | grep '^\['
    echo "== warn and error lines after the SIGTERM (${na:-?})"
    printf '%s\n' "$after" | grep '^\['
  } | raw b-log
  ODD_TEXT="warn/error lines before SIGTERM: ${nb:-?}$([ "${nb:-0}" -gt 0 ] && echo " ($(printf '%s\n' "$before" | grep '^\[' | cut -c1-260 | head -n 3 | tr '\n' '|'))"); after SIGTERM: ${na:-?}$([ "${na:-0}" -gt 0 ] && echo " ($(printf '%s\n' "$after" | grep '^\[' | cut -c1-260 | head -n 3 | tr '\n' '|'))")"
}

# The app log writes the home directory as "~" (error-logs spec): a path in that spelling, so that a
# requested path and a logged one can be compared. A path that already starts with ~ is left alone.
tilde_of() {
  python3 -c '
import os
import sys

path = sys.argv[1]
if not path.startswith("~"):
    path = os.path.realpath(path)
home = os.path.realpath(os.path.expanduser("~"))
if path == home or path.startswith(home + os.sep):
    path = "~" + path[len(home):]
print(path)
' "$1"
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
p8_verdicts() { # result.json stub.out prefix-of-the-sandboxed-children's-data-dirs (<prefix>-c5, <prefix>-c6)
  local r=$1 stub=$2 prefix=${3:-/nonexistent}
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
  local phase tools is_error call_err echoed version
  phase="$(jqr '.connector.status.phase' "$r")"
  tools="$(jqr '.connector.status.tools | join(",")' "$r")"
  # isError is a boolean: jq's `//` would treat false as missing, so read it as text on its own.
  is_error="$(jqr '.connector.call.isError | tostring' "$r")"
  call_err="$(jqr '.connector.call.error // empty' "$r")"
  echoed="$(jqr '.connector.call.structuredContent.echoed' "$r")"
  version="$(jq -r 'select(.clientVersion != null) | "\(.clientVersion.name) \(.clientVersion.version)"' "$stub" 2>/dev/null | head -1)"
  jq -c '.connector' "$r" 2>&1 | raw k
  if [ "$phase" = connected ] && [[ ",$tools," == *,echo,* ]] && [ "$is_error" = false ] && [ -z "$call_err" ] && [ "$echoed" = p8 ]; then
    verdict k PASS "connector connected, listed tools [$tools], and a tool call with an output schema went through the schema worker (isError=false, structuredContent.echoed=p8); the stub saw the client as '${version:-?}' (era $(jqr '.connector.status.era' "$r"), protocol $(jqr '.connector.status.protocolVersion' "$r"))"
  elif [ "$phase" = connected ]; then
    verdict k FAIL "connected, tools [$tools], but the call did not come back as expected: isError=$is_error error='${call_err:-none}' echoed='$echoed' — the schema worker is the first suspect ($(jqr '.connector.call | tostring' "$r" | cut -c1-300))"
  else
    verdict k FAIL "the connector did not connect: phase=$phase error=$(jqr '.connector.status.error | tostring' "$r" | cut -c1-300); stub saw '${version:-nothing}'"
  fi
  # (c5) the app started inside its own sandbox with a remote debugging port, (c6) without one
  jq '.sandbox.launches' "$r" 2>&1 | raw c5
  logq report "$(log_of "$prefix-c5")" 0 2>&1 | raw c5
  logq report "$(log_of "$prefix-c6")" 0 2>&1 | raw c6
  verdict c5 INFO "through sh -c inside the app's own sandbox (as (h)), <app> --remote-debugging-port=9222 --user-data-dir=<dir>: $(launch_text "$r" c5 "$prefix-c5")"
  verdict c6 INFO "through sh -c inside the app's own sandbox, <app> --user-data-dir=<dir> (no debugging port; the first step of open question 4): $(launch_text "$r" c6 "$prefix-c6")"
}

# One sentence about one sandboxed launch of the app (c5, c6), from the in-app result and from the
# child's own log, which only the workflow can read.
launch_text() { # result.json launch-id the-child's-data-dir
  local r=$1 id=$2 dir=$3 base log refused userdata events parts
  base=".sandbox.launches.$id"
  log="$(log_of "$dir")"
  if [ "$(jqr "$base | type" "$r")" = null ]; then
    echo "no result (the in-app probe did not get as far as this launch)"
    return
  fi
  refused="$(jqr "$base.refused // empty" "$r")"
  if [ -n "$refused" ]; then
    echo "the sandbox refused the command before anything started: $refused"
    return
  fi
  if [ -n "$(jqr "$base.error // empty" "$r")" ]; then
    echo "the in-app launch failed: $(jqr "$base.error" "$r" | cut -c1-300)"
    return
  fi
  userdata="$(logq field "$log" 0 app.start userData)"
  events="$(logq report "$log" 0 2>/dev/null | sed -n 2p | cut -c1-160)"
  parts="process started (pid $(jqr "$base.pid" "$r")); did the app come up inside the sandbox: $([ -n "$userdata" ] && echo "YES, app.start in its own log with userData '$userdata'" || echo "NO app.start in its log under that dir ($events)")"
  if [ "$(jqr "$base.port | type" "$r")" != null ]; then
    parts="$parts; port 9222: $(jqr "$base.port | if .listening then \"LISTENING \" + ((.body // \"\") | .[0:160]) else \"no answer (\" + (.error // \"-\") + \")\" end" "$r")"
  fi
  parts="$parts; exit: before it was ended $(jqr "$base.exitedBeforeKill | tostring" "$r"), after SIGTERM $(jqr "$base.afterSigterm | tostring" "$r"); sandbox violations: $(jqr "[$base.violations[]? | .kind + \":\" + (.target // \"-\")] | .[0:5] | join(\" \")" "$r") (count $(jqr "$base.violations | length" "$r")); stderr: $(jqr "($base.stderr // \"\") | gsub(\"\\n\"; \" \") | .[0:200]" "$r")"
  echo "$parts"
}
