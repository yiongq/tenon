#!/usr/bin/env bash
# PROBE (probe/packaging-p8, never merged): the Linux half of docs/features/packaging/evidence.md P8.
# usage: linux.sh <phase>   (the workflow runs the phases in this order: build install static l1 c probe summary)
set -o pipefail
PHASE="${1:-}"
# shellcheck source=common.sh
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

APP_PATTERN='/opt/Tenon/|node_modules/electron/dist/electron'
EXE=/opt/Tenon/tenon
STOCK="$DESK/node_modules/electron/dist/electron" # default fuses: the control
DATA="$HOME/.config/Tenon"
LOG="$(log_of "$DATA")"
SYSCTL=/proc/sys/kernel/apparmor_restrict_unprivileged_userns
EXPECT_DEB='tenon_0.1.0_amd64.deb'
DEPENDS=(libgtk-3-0 libnotify4 libnss3 libxss1 libxtst6 xdg-utils libatspi2.0-0 libuuid1 libsecret-1-0 bubblewrap socat ripgrep)
H_ONLY_INFO=yes # /opt/Tenon is root-owned: a refused write there says nothing about denyWrite (the spec says so)

have_package() {
  [ -x "$EXE" ] || {
    verdict "$1" NOT-RUN "$EXE is not installed (the build or install phase did not finish)"
    return 1
  }
}

# The tools the sandbox needs, one line: "bwrap=/usr/bin/bwrap socat=none rg=none".
tools_line() {
  local name path out=""
  for name in bwrap socat rg; do
    path="$(command -v "$name" 2>/dev/null || true)"
    out="$out $name=${path:-none}"
  done
  echo "${out# }"
}

phase_build() {
  local status deb
  echo "::group::electron-builder: the deb"
  (cd "$DESK" && pnpm exec electron-builder --linux --x64 --publish never) >"$OUT/build-deb.log" 2>&1
  status=$?
  grep -vE 'duplicate dependency references|platform-specific optional' "$OUT/build-deb.log" |
    cut -c1-300 | tail -n 30
  echo "::endgroup::"
  if [ "$status" -ne 0 ]; then
    verdict build FAIL "electron-builder (deb) exit $status: $(grep -vE 'duplicate dependency|optional' "$OUT/build-deb.log" | tail -n 4 | tr '\n' ' ' | cut -c1-500)"
    return 1
  fi
  deb="$(ls "$DESK"/dist/*.deb 2>/dev/null | head -1)"
  rawl g-names "dist/: $(ls "$DESK/dist" 2>&1 | tr '\n' ' ')"
  if [ -z "$deb" ]; then
    verdict g-names NOT-RUN "no deb in dist/"
  elif [ "$(basename "$deb")" = "$EXPECT_DEB" ]; then
    verdict g-names PASS "the deb is $(basename "$deb"), $(du -h "$deb" | cut -f1)"
  else
    verdict g-names INFO "the deb is $(basename "$deb"), $(du -h "$deb" | cut -f1); the spec writes tenon_\${version}_\${arch}.deb (expected here: $EXPECT_DEB)"
  fi
  phase_status
}

phase_install() {
  local deb status depends missing name pre post before after
  deb="$(ls "$DESK"/dist/*.deb 2>/dev/null | head -1)"
  [ -n "$deb" ] || {
    verdict d-depends NOT-RUN "no deb"
    verdict d-install NOT-RUN "no deb"
    return 1
  }
  # (d) before anything is installed: the three tools are not there, and nothing here installs them
  pre="$(tools_line)"
  before="$(cat "$SYSCTL" 2>/dev/null || echo absent)"
  {
    echo "tools before the install: $pre"
    echo "dpkg status before: $(dpkg -s bubblewrap socat ripgrep 2>&1 | grep -E '^(Package|Status)' | tr '\n' ' ' | cut -c1-300)"
    echo "kernel.apparmor_restrict_unprivileged_userns before: $before"
    echo "== dpkg-deb -I"
    dpkg-deb -I "$deb" 2>&1 | grep -E '^ (Package|Version|Architecture|Depends|Maintainer|Installed-Size)' | cut -c1-400
  } 2>&1 | raw d
  depends="$(dpkg-deb -f "$deb" Depends 2>&1)"
  rawl d "Depends: $depends"
  missing=""
  for name in "${DEPENDS[@]}"; do
    [[ ", $depends," == *", $name,"* || ", $depends," == *", $name "* || ", $depends," == *", $name |"* ]] || missing="$missing $name"
  done
  if [ -z "$missing" ]; then
    verdict d-depends PASS "Depends has all twelve names: $depends"
  else
    verdict d-depends FAIL "Depends lacks:${missing}; it reads: $depends"
  fi
  sudo apt-get update -qq 2>&1 | tail -n 2
  sudo apt-get install -y "$deb" >"$OUT/apt-install.log" 2>&1
  status=$?
  tail -n 12 "$OUT/apt-install.log" | cut -c1-240 | raw d
  post="$(tools_line)"
  after="$(cat "$SYSCTL" 2>/dev/null || echo absent)"
  rawl d "apt-get install exit=$status; tools after: $post; sysctl after: $after"
  rawl d "dpkg status of tenon: $(dpkg -s tenon 2>&1 | grep -E '^Status' | head -1)"
  if [ "$pre" = 'bwrap=none socat=none rg=none' ] && [ "$status" -eq 0 ] && [[ "$post" != *=none* ]] && [ "$before" = "$after" ]; then
    verdict d-install PASS "before the install: $pre (nothing installed them); apt-get install of the deb exit 0; after: $post; sysctl $before before and after"
  else
    verdict d-install FAIL "before: $pre; apt exit $status; after: $post; sysctl $before -> $after (apt tail: $(tail -n 3 "$OUT/apt-install.log" | tr '\n' ' ' | cut -c1-300))"
  fi
  # (g) where the deb puts the desktop entry
  local entries entry
  entries="$(dpkg -L tenon 2>&1 | grep '\.desktop$' | tr '\n' ' ')"
  entry="$(dpkg -L tenon 2>&1 | grep '\.desktop$' | head -1)"
  {
    echo "desktop files in the deb: $entries"
    cat "$entry" 2>&1 | head -n 20
    echo "== /opt/Tenon"
    ls -l /opt/Tenon 2>&1 | head -n 20
    echo "== apparmor"
    ls -l /etc/apparmor.d 2>&1 | grep -i tenon
  } 2>&1 | raw g-desktop
  verdict g-desktop INFO "desktop entry: ${entries:-none}; $(grep -m1 '^Exec=' "$entry" 2>&1); installed at /opt/Tenon: $(ls /opt/Tenon 2>&1 | head -n 3 | tr '\n' ' ')…"
  phase_status
}

phase_static() {
  have_package a || return 1
  echo "== (a) fuses: /opt/Tenon/tenon" | raw a
  read_fuses "$EXE" a >/dev/null
  if check_main_fuses "$RAW/a.txt"; then
    verdict a PASS "RunAsNode, EnableNodeOptionsEnvironmentVariable, EnableNodeCliInspectArguments Disabled; cookie encryption, asar integrity, only-load-from-asar, V8 snapshot Disabled; file-protocol privileges Enabled"
  else
    verdict a FAIL "not as the spec writes in: $FUSE_BAD (see raw/a.txt; if the three are not Disabled, check whether electronFuses took effect)"
  fi
  {
    echo "== .node files in the package"
    find /opt/Tenon/resources -name '*.node' | sed 's#/opt/Tenon/##'
    echo "== .node entries inside app.asar (must be none)"
    local asar_dir
    asar_dir="$(ls -d "$ROOT"/node_modules/.pnpm/@electron+asar@*/node_modules/@electron/asar | head -1)"
    node "$PROBE/asar-list.cjs" "$asar_dir" /opt/Tenon/resources/app.asar '\.node$' 2>&1 | head -n 20
    echo "== helpers in the resources dir"
    ls -l /opt/Tenon/resources/sandbox/seccomp/x64/apply-seccomp /opt/Tenon/resources/sandbox/java-proxy-agent/ 2>&1
    echo "== chrome-sandbox"
    stat -c '%a %U:%G %n' /opt/Tenon/chrome-sandbox /opt/Tenon/tenon 2>&1
    echo "== sandbox-runtime vendor in app.asar (the spec excludes it)"
    node "$PROBE/asar-list.cjs" "$asar_dir" /opt/Tenon/resources/app.asar 'sandbox-runtime/vendor' 2>&1 | sed -n '3,6p'
    echo "unpacked vendor: $(find /opt/Tenon/resources/app.asar.unpacked -path '*sandbox-runtime/vendor*' 2>/dev/null | wc -l | tr -d ' ') files"
  } 2>&1 | raw f
  local nodes unpacked inasar
  nodes="$(find /opt/Tenon/resources -name '*.node' | wc -l | tr -d ' ')"
  unpacked="$(find /opt/Tenon/resources/app.asar.unpacked -name '*.node' 2>/dev/null | wc -l | tr -d ' ')"
  inasar="$(awk '/inside app.asar/{on=1} on && /entries matching/{print $NF; exit}' "$RAW/f.txt")"
  if find /opt/Tenon/resources/app.asar.unpacked -name '*sqlite3*.node' 2>/dev/null | grep -q . &&
    find /opt/Tenon/resources/app.asar.unpacked -name '*keyring*.node' 2>/dev/null | grep -q . &&
    [ "$nodes" = "$unpacked" ] && [ "${inasar:-x}" = 0 ]; then
    verdict f PASS "$nodes .node files, all in app.asar.unpacked (better-sqlite3 and keyring among them); none inside app.asar (no signing on Linux)"
  else
    verdict f FAIL ".node files: $nodes in the package, $unpacked outside the asar, $inasar listed inside it; see raw/f.txt"
  fi
  phase_status
}

phase_l1() {
  have_package b-log || return 1
  local offset pid found posture exit_state exec_line missing odd quit_state
  exec_line="$(grep -m1 '^Exec=' "$(dpkg -L tenon | grep '\.desktop$' | head -1)" | sed 's/^Exec=//; s/ %[UuFf]//g')"
  assert_none l1
  offset="$(logq size "$LOG")"
  rawl b-log "== launch the way the desktop entry does, under xvfb: $exec_line (log offset $offset, leftover processes: $LEFTOVER)"
  case "$exec_line" in *--no-sandbox*) rawl b-log "WARNING: the desktop entry passes --no-sandbox" ;; esac
  xvfb-run -a bash -c "$exec_line" >"$OUT/l1.out" 2>&1 &
  found="$(logq wait "$LOG" "$offset" 90 window.shown,sandbox.posture,sandbox.helpers)"
  rawl b-log "after start: $found"
  pid="$(logq pid "$LOG" "$offset")"
  if [ -z "$pid" ]; then
    verdict b-log FAIL "no app.start in the log within 90 s; output: $(tail -n 3 "$OUT/l1.out" | tr '\n' ' ' | cut -c1-300)"
    verdict e NOT-RUN "the app did not start"
    verdict g-psE NOT-RUN "the app did not start"
    verdict d-sandbox NOT-RUN "the app did not start"
    pkill -f "$APP_PATTERN"
    phase_status
    return 1
  fi
  sleep 5
  # (e) command lines and the renderers' seccomp and no-new-privs
  rawl e "== the process tree of pid $pid"
  tree_of "$pid" e
  local renderers pids bad="" rpid status_line
  renderers="$(python3 "$PROBE/proc.py" renderers "$pid")"
  rawl e "main cmdline: $(tr '\0' ' ' </proc/"$pid"/cmdline | cut -c1-300)"
  for rpid in $pid $renderers; do
    status_line="$(grep -E '^(Seccomp|NoNewPrivs):' /proc/"$rpid"/status | tr '\n\t' '  ')"
    rawl e "pid $rpid: $status_line userns=$(readlink /proc/"$rpid"/ns/user) cmdline: $(tr '\0' ' ' </proc/"$rpid"/cmdline | cut -c1-200)"
  done
  for rpid in $renderers; do
    grep -qE '^Seccomp:\s*2$' /proc/"$rpid"/status && grep -qE '^NoNewPrivs:\s*1$' /proc/"$rpid"/status || bad="$bad $rpid"
  done
  pids="$pid $renderers"
  if grep -qa -- '--no-sandbox' $(for rpid in $pids; do echo /proc/"$rpid"/cmdline; done) 2>/dev/null; then
    verdict e FAIL "a command line carries --no-sandbox (see raw/e.txt)"
  elif [ -z "$renderers" ]; then
    verdict e FAIL "no renderer process found under pid $pid (see raw/e.txt)"
  elif [ -n "$bad" ]; then
    verdict e FAIL "renderer(s)$bad: Seccomp is not 2 or NoNewPrivs is not 1 (see raw/e.txt); the spec says to stop and ask the owner, not to bypass with --no-sandbox"
  else
    verdict e PASS "renderer(s) $renderers: Seccomp 2 and NoNewPrivs 1; no --no-sandbox on any command line; main: $(tr '\0' ' ' </proc/"$pid"/cmdline | cut -c1-120)"
  fi
  verdict g-psE INFO "Linux: /proc/$pid/environ is readable by the same user ($(tr '\0' '\n' </proc/"$pid"/environ 2>/dev/null | wc -l | tr -d ' ') variables); the smoke can assert the environment here (ps -E is a macOS question)"
  rawl b-log "== SIGTERM"
  exit_state="$(term_app "$pid")"
  rawl b-log "exit: $exit_state"
  sleep 2
  found="$(logq wait "$LOG" "$offset" 20 window.shown,sandbox.posture,sandbox.helpers,app.quit)"
  rawl b-log "after quit: $found"
  logq report "$LOG" "$offset" | raw b-log
  posture="$(logq field "$LOG" "$offset" sandbox.posture state)"
  quit_state="$(logq has "$LOG" "$offset" "$pid" app.quit && echo yes || echo no)"
  missing="$(printf '%s' "$found" | jq -r '.missing | join(",")')"
  odd="$(logq report "$LOG" "$offset" | grep -c '^  \[')"
  if [ -z "$missing" ] && [ "$posture" = active ] && [ "$quit_state" = yes ]; then
    verdict b-log PASS "app.start, window.shown, sandbox.posture(active), sandbox.helpers, app.quit all in this launch's log; SIGTERM: $exit_state; $odd warn/error line(s)$([ "$odd" -gt 0 ] && echo ": $(logq report "$LOG" "$offset" | grep '^  \[' | cut -c1-260 | head -n 3 | tr '\n' '|')")"
  else
    verdict b-log FAIL "missing events: '${missing:-none}'; sandbox.posture state: '${posture:-none}'; app.quit: $quit_state; SIGTERM: $exit_state; $odd warn/error line(s)"
  fi
  if [ "$posture" = active ]; then
    verdict d-sandbox PASS "bubblewrap, socat and ripgrep came only from the deb's Depends, and the sandbox posture is active at first start (no sysctl or AppArmor change)"
  else
    verdict d-sandbox FAIL "sandbox posture '${posture:-none}' after installing the deb: reasons $(logq field "$LOG" "$offset" sandbox.posture reasons); the spec says to rewrite §安装包怎么打 and acceptance 4"
  fi
  assert_none after-l1
  rawl b-log "processes left after the launch: $LEFTOVER"
  phase_status
}

c_launch() { # label data-dir-or-"" env... -- program args...
  local label=$1 data=$2
  shift 2
  assert_none "c-$label"
  if [ -n "$data" ]; then
    rm -rf "$data"
    trial_start "$label" "$(log_of "$data")" "$@"
  else
    trial_start "$label" "" "$@"
  fi
  C_STARTED="$([ -n "$TRIAL_PID" ] && kill -0 "$TRIAL_PID" 2>/dev/null && echo yes || echo no)"
}

c_end() { # label pid
  local label=$1 pid=$2
  if [ -n "$pid" ]; then C_END="$(term_app "$pid")"; else C_END="no pid"; fi
  pkill -f "$APP_PATTERN" 2>/dev/null
  pkill -f 'Xvfb' 2>/dev/null
  sleep 2
  # What the launched process itself exited with (the shell started it in the background; 128+N is a signal).
  kill -KILL "$TRIAL_SHELL_PID" 2>/dev/null
  wait "$TRIAL_SHELL_PID" 2>/dev/null
  C_EXIT=$?
  rawl "$label" "ended: $C_END; exit status of the launched process: $C_EXIT (128+N = killed by signal N, 127 = not a child of this shell)"
}

phase_c() {
  have_package c1 || return 1
  local node_mode c_node_mode mark answer
  # ---- (c1)
  assert_none c1
  rawl c1 "== packaged app: ELECTRON_RUN_AS_NODE=1 $EXE -e 'process.stdout.write(\"node-mode\")'"
  python3 "$PROBE/run-timeout.py" 25 xvfb-run -a env ELECTRON_RUN_AS_NODE=1 "$EXE" -e 'process.stdout.write("node-mode")' \
    >"$OUT/c1.out" 2>&1
  rawl c1 "exit=$? (124 = it did not exit by itself: it came up as the app); output: $(head -c 300 "$OUT/c1.out" | tr '\n' ' ')"
  node_mode="$(grep -q 'node-mode' "$OUT/c1.out" && echo yes || echo no)"
  pkill -f "$APP_PATTERN" 2>/dev/null
  sleep 3
  rm -f "$DATA/profiles/local/personal/logs/running.json"
  assert_none c1-control
  rawl c1 "== control, the stock Electron (default fuses)"
  python3 "$PROBE/run-timeout.py" 25 xvfb-run -a env ELECTRON_RUN_AS_NODE=1 "$STOCK" --no-sandbox -e 'process.stdout.write("node-mode")' \
    >"$OUT/c1c.out" 2>&1
  rawl c1 "exit=$?; output: $(head -c 300 "$OUT/c1c.out" | tr '\n' ' ')"
  c_node_mode="$(grep -q 'node-mode' "$OUT/c1c.out" && echo yes || echo no)"
  pkill -f "$APP_PATTERN" 2>/dev/null
  sleep 3
  if [ "$node_mode" = yes ]; then
    verdict c1 FAIL "ELECTRON_RUN_AS_NODE=1 still runs the packaged main program as Node (printed node-mode); the control: $c_node_mode"
  elif [ "$c_node_mode" = yes ]; then
    verdict c1 PASS "the packaged main program does not run as Node under ELECTRON_RUN_AS_NODE=1 (no node-mode output); the control (stock Electron) does"
  else
    verdict c1 INFO "no node-mode from the packaged app, but not from the control either: the control is inconclusive (see raw/c1.txt)"
  fi

  # ---- (c2), also (i)
  mark="$WORK/c2.mark"
  rm -f "$mark" "$WORK/c2c.mark"
  c_launch c2 "$WORK/ud-c2" "NODE_OPTIONS=--require=$PROBE/node-options-probe.cjs" "P8_MARK=$mark" -- xvfb-run -a "$EXE" "--user-data-dir=$WORK/ud-c2"
  sleep 4
  rawl c2 "packaged app, NODE_OPTIONS=--require=...: started=$C_STARTED pid=$TRIAL_PID; marker file: $([ -e "$mark" ] && cat "$mark" || echo absent)"
  local c2_started="$C_STARTED" c2_marker ud_logged
  c2_marker="$([ -e "$mark" ] && echo yes || echo no)"
  ud_logged="$(logq field "$(log_of "$WORK/ud-c2")" 0 app.start userData)"
  rawl i "asked for --user-data-dir=$WORK/ud-c2; app.start.userData in the log: '$ud_logged'"
  c_end c2 "$TRIAL_PID"
  c_launch c2c "" "NODE_OPTIONS=--require=$PROBE/node-options-probe.cjs" "P8_MARK=$WORK/c2c.mark" -- xvfb-run -a "$STOCK" --no-sandbox
  rawl c2 "control, stock Electron: marker file: $([ -e "$WORK/c2c.mark" ] && head -n 2 "$WORK/c2c.mark" || echo absent)"
  local c2c_marker
  c2c_marker="$([ -e "$WORK/c2c.mark" ] && echo yes || echo no)"
  c_end c2 ""
  if [ "$c2_started" != yes ]; then
    verdict c2 NOT-RUN "the packaged app did not start (see raw/c2.txt)"
  elif [ "$c2_marker" = yes ]; then
    verdict c2 FAIL "NODE_OPTIONS=--require=... was honoured: the probe script was loaded in the packaged app"
  elif [ "$c2c_marker" = yes ]; then
    verdict c2 PASS "the app started and did not load the NODE_OPTIONS probe script; the control (stock Electron) did"
  else
    verdict c2 INFO "the packaged app did not load the script, but the control did not either: inconclusive"
  fi
  local want got
  want="$(python3 -c 'import os,sys; print(os.path.realpath(sys.argv[1]))' "$WORK/ud-c2")"
  got="$(python3 -c 'import os,sys; print(os.path.realpath(sys.argv[1]) if sys.argv[1] else "")' "$ud_logged")"
  if [ -n "$got" ] && [ "$got" = "$want" ]; then
    verdict i INFO "with --user-data-dir=<tmp> the log's userData IS that directory ($ud_logged): open question 4's premise (another data dir can be started) holds, so the owner gets a card (spec: P8 (i))"
  elif [ -z "$got" ]; then
    verdict i NOT-RUN "no userData in the log of the --user-data-dir launch"
  else
    verdict i INFO "the log's userData is '$ud_logged', NOT the requested '$WORK/ud-c2': --user-data-dir is not honoured, so open question 4 is excluded (spec: P8 (i))"
  fi

  # ---- (c3)
  c_launch c3 "$WORK/ud-c3" -- xvfb-run -a "$EXE" --inspect=9229 "--user-data-dir=$WORK/ud-c3"
  sleep 3
  answer="$(port_answer 9229 5)"
  rawl c3 "packaged app, --inspect=9229: started=$C_STARTED; $answer"
  rawl c3 "listeners on 9229: $(ss -ltnp 2>&1 | grep ':9229 ' | tr '\n' ' ' | cut -c1-200)"
  local c3_started="$C_STARTED" c3_answer="$answer"
  c_end c3 "$TRIAL_PID"
  c_launch c3c "" -- xvfb-run -a "$STOCK" --no-sandbox --inspect=9229
  answer="$(port_answer 9229 5)"
  rawl c3 "control, stock Electron --inspect=9229: $answer"
  local c3c_answer="$answer"
  c_end c3 ""
  if [ "$c3_started" != yes ]; then
    verdict c3 NOT-RUN "the packaged app did not start (see raw/c3.txt)"
  elif [[ "$c3_answer" == LISTENING* ]]; then
    verdict c3 FAIL "--inspect=9229 opened the debug port on the packaged app: $c3_answer"
  elif [[ "$c3c_answer" == LISTENING* ]]; then
    verdict c3 PASS "no debug port on 9229 for the packaged app; the control (stock Electron) listens"
  else
    verdict c3 INFO "no debug port on the packaged app, and none on the control either: inconclusive"
  fi

  # ---- (c4) --remote-debugging-port=9222, outside the sandbox
  c_launch c4 "$WORK/ud-c4" -- xvfb-run -a "$EXE" --remote-debugging-port=9222 "--user-data-dir=$WORK/ud-c4"
  answer="$(port_answer 9222 20)"
  rawl c4 "packaged app, outside the sandbox: started=$C_STARTED pid=$TRIAL_PID; $answer"
  rawl c4 "listeners on 9222: $(ss -ltnp 2>&1 | grep ':9222 ' | tr '\n' ' ' | cut -c1-200)"
  local c4_started="$C_STARTED" c4_answer="$answer"
  c_end c4 "$TRIAL_PID"
  rawl c4 "port after the app is gone: $(port_answer 9222 1)"
  if [ "$c4_started" != yes ]; then
    verdict c4 NOT-RUN "the packaged app did not start (see raw/c4.txt)"
  else
    verdict c4 INFO "--remote-debugging-port=9222 outside the sandbox: $c4_answer; end: $C_END; exit status $C_EXIT (a LISTENING answer means the three fuses do not cover this Chromium switch)"
  fi
  assert_none after-c
  phase_status
}

write_trigger() { # data dir
  mkdir -p "$1" "$HOME/p8-ws"
  python3 - "$1/p8-trigger.json" "$HOME/p8-ws" <<'PY'
import json
import sys

path, workspace = sys.argv[1:3]
json.dump(
    {
        "workspace": workspace,
        "denied": ["/opt/Tenon/p8-denied-opt.txt", "/opt/Tenon/resources/p8-denied-resources.txt"],
        "connector": "p8stub",
        "debug": {"exe": "/opt/Tenon/tenon", "userDataDir": f"{workspace}/p8-sandboxed-ud", "port": 9222},
    },
    open(path, "w"),
    indent=2,
)
PY
}

phase_probe() {
  have_package k || return 1
  local offset pid stub_out result exec_line
  stub_out="$WORK/stub.out"
  result="$OUT/p8-result-main.json"
  rm -f "$stub_out" "$DATA/p8-result.json"
  rm -rf "$HOME/p8-ws"
  node "$PROBE/mk-config.mjs" "$ROOT/packages/kernel/dist/index.js" "$DATA/profiles/local/personal/config.json" \
    "$(command -v node)" "$ROOT/packages/kernel/test/support/fixtures/p8-stub.mjs" "$stub_out" 2>&1 | raw k
  write_trigger "$DATA"
  exec_line="$(grep -m1 '^Exec=' "$(dpkg -L tenon | grep '\.desktop$' | head -1)" | sed 's/^Exec=//; s/ %[UuFf]//g')"
  assert_none probe
  offset="$(logq size "$LOG")"
  rawl k "== launch with the trigger file (desktop entry under xvfb), log offset $offset"
  xvfb-run -a bash -c "$exec_line" >"$OUT/probe.out" 2>&1 &
  logq wait "$LOG" "$offset" 90 window.shown,sandbox.posture >/dev/null
  pid="$(logq pid "$LOG" "$offset")"
  if [ -z "$pid" ]; then
    verdict k NOT-RUN "the app did not start with the connector config"
    phase_status
    return 1
  fi
  if wait_result "$DATA" 400; then rawl k "in-app result written"; else rawl k "NO in-app result in 400 s"; fi
  cp "$DATA/p8-result.json" "$result" 2>/dev/null
  rawl k "stub handshake notes: $(cat "$stub_out" 2>&1 | head -n 6 | tr '\n' ' ' | cut -c1-600)"
  rawl k "== SIGTERM with the connector up: $(term_app "$pid")"
  sleep 2
  logq wait "$LOG" "$offset" 20 app.quit | raw k
  logq report "$LOG" "$offset" | raw k
  rm -f "$DATA/p8-trigger.json" "$DATA/profiles/local/personal/logs/running.json"
  if [ ! -s "$result" ]; then
    verdict k NOT-RUN "the in-app probe wrote no result (see raw/k.txt and the app log)"
    verdict h NOT-RUN "no in-app result"
    verdict b-native NOT-RUN "no in-app result"
    verdict c5 NOT-RUN "no in-app result"
    assert_none after-probe
    phase_status
    return 1
  fi
  jq . "$result" >"$RAW/p8-result-main.json"
  p8_verdicts "$result" "$stub_out" "$HOME/p8-ws/p8-sandboxed-ud"
  assert_none after-probe
  phase_status
}

phase_summary() {
  local file="$OUT/conclusions.txt"
  [ -s "$file" ] || {
    echo "no conclusions were written"
    return 1
  }
  {
    echo "### P8 Linux: all conclusions"
    echo
    echo '```'
    cat "$file"
    echo '```'
  } >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
  cat "$file"
  echo "FAIL lines: $(grep -c ') FAIL:' "$file"); NOT-RUN lines: $(grep -c ') NOT-RUN:' "$file")"
  ! grep -q ') FAIL:' "$file"
}

case "$PHASE" in
build) phase_build ;;
install) phase_install ;;
static) phase_static ;;
l1) phase_l1 ;;
c) phase_c ;;
probe) phase_probe ;;
summary) phase_summary ;;
*)
  echo "unknown phase: $PHASE"
  exit 2
  ;;
esac
status=$?
flush_notes
exit $status
