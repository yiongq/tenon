#!/usr/bin/env bash
# PROBE (probe/packaging-p8, never merged): the macOS half of docs/features/packaging/evidence.md P8.
# usage: mac.sh <phase>   (the workflow runs the phases in this order: build static l1 c probe j summary)
set -o pipefail
PHASE="${1:-}"
# shellcheck source=common.sh
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

APP_PATTERN='Tenon\.app/Contents/|Electron\.app/Contents/'
MAIN_DIR="$WORK/main" # the main package, unzipped the way a user would
J_DIR="$WORK/j"       # the (j) package: asar integrity and only-load-from-asar on as well
APP="$MAIN_DIR/Tenon.app"
JAPP="$J_DIR/Tenon.app"
EXE="$APP/Contents/MacOS/Tenon"
JEXE="$JAPP/Contents/MacOS/Tenon"
STOCK="$DESK/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" # default fuses: the control
DATA="$HOME/Library/Application Support/Tenon" # the default data dir of the installed app
LOG="$(log_of "$DATA")"
ZIPS="$OUT/zips"
EXPECT_ZIP='tenon_0.1.0_arm64.zip'

have_package() {
  [ -d "$APP" ] || {
    verdict "$1" NOT-RUN "no unzipped package (the build or the unzip phase did not finish)"
    return 1
  }
}

phase_build() {
  local status zip jzip
  echo "::group::electron-builder: the main package"
  (cd "$DESK" && pnpm exec electron-builder --mac --arm64 --publish never) >"$OUT/build-main.log" 2>&1
  status=$?
  grep -vE 'duplicate dependency references|platform-specific optional' "$OUT/build-main.log" |
    cut -c1-300 | tail -n 30
  echo "::endgroup::"
  if [ "$status" -ne 0 ]; then
    verdict build FAIL "electron-builder (main package) exit $status: $(grep -vE 'duplicate dependency|optional' "$OUT/build-main.log" | tail -n 4 | tr '\n' ' ' | cut -c1-500)"
    return 1
  fi
  # (j): the same config with two more fuses on; a second config file so that no boolean has to
  # survive the command line.
  python3 - "$DESK/electron-builder.yml" "$DESK/electron-builder-j.yml" <<'PY'
import sys

source = open(sys.argv[1]).read()
needle = "  enableNodeCliInspectArguments: false\n"
output = "directories:\n  output: dist\n"
assert needle in source and output in source
source = source.replace(
    needle, needle + "  enableEmbeddedAsarIntegrityValidation: true\n  onlyLoadAppFromAsar: true\n"
)
source = source.replace(output, "directories:\n  output: dist-j\n")
open(sys.argv[2], "w").write(source)
PY
  echo "::group::electron-builder: the (j) package"
  (cd "$DESK" && pnpm exec electron-builder --mac --arm64 --publish never --config electron-builder-j.yml) \
    >"$OUT/build-j.log" 2>&1
  status=$?
  grep -vE 'duplicate dependency references|platform-specific optional' "$OUT/build-j.log" |
    cut -c1-300 | tail -n 30
  echo "::endgroup::"
  [ "$status" -eq 0 ] || verdict build-j FAIL "electron-builder ((j) package) exit $status: $(tail -n 4 "$OUT/build-j.log" | tr '\n' ' ' | cut -c1-400)"
  zip="$(ls "$DESK"/dist/*.zip 2>/dev/null | head -1)"
  jzip="$(ls "$DESK"/dist-j/*.zip 2>/dev/null | head -1)"
  rawl g-names "dist/: $(ls "$DESK/dist" 2>&1 | tr '\n' ' ')"
  rawl g-names "dist-j/: $(ls "$DESK/dist-j" 2>&1 | tr '\n' ' ')"
  mkdir -p "$ZIPS"
  if [ -n "$zip" ]; then
    cp "$zip" "$ZIPS/$(basename "$zip")"
    if [ "$(basename "$zip")" = "$EXPECT_ZIP" ]; then
      verdict g-names PASS "the zip is $(basename "$zip"), $(du -h "$zip" | cut -f1) (the spec writes $EXPECT_ZIP)"
    else
      verdict g-names FAIL "the zip is $(basename "$zip"); the spec writes $EXPECT_ZIP"
    fi
  else
    verdict g-names NOT-RUN "no zip in dist/"
  fi
  [ -n "$jzip" ] && cp "$jzip" "$ZIPS/tenon_0.1.0_arm64-j-asar-integrity.zip"
  if [ -n "$zip" ] && [ -n "$jzip" ]; then
    verdict l INFO "staged for the upload step below: $(basename "$zip") $(du -h "$zip" | cut -f1) and tenon_0.1.0_arm64-j-asar-integrity.zip $(du -h "$jzip" | cut -f1); kept 14 days. cmp of the two zips: $(cmp -s "$zip" "$jzip" && echo identical || echo different)"
  else
    verdict l NOT-RUN "a zip is missing: main '${zip##*/}', (j) '${jzip##*/}'"
  fi
  phase_status && [ "$status" -eq 0 ]
}

unzip_both() {
  rm -rf "$MAIN_DIR" "$J_DIR"
  mkdir -p "$MAIN_DIR" "$J_DIR"
  local main_zip
  main_zip="$(ls "$ZIPS"/*.zip 2>/dev/null | grep -v -- '-j-asar-integrity' | head -1)"
  ditto -x -k "$main_zip" "$MAIN_DIR" 2>&1 | tail -n 3
  ditto -x -k "$ZIPS/tenon_0.1.0_arm64-j-asar-integrity.zip" "$J_DIR" 2>&1 | tail -n 3
  ls "$MAIN_DIR" "$J_DIR"
}

phase_static() {
  unzip_both
  have_package a || return 1
  # (a) the fuses of both packages
  echo "== (a) fuses: main package" | raw a
  read_fuses "$APP" a >/dev/null
  cp "$RAW/a.txt" "$OUT/a-main.txt"
  if check_main_fuses "$RAW/a.txt"; then
    verdict a PASS "main package: RunAsNode, EnableNodeOptionsEnvironmentVariable, EnableNodeCliInspectArguments Disabled; cookie encryption, asar integrity, only-load-from-asar, V8 snapshot Disabled; file-protocol privileges Enabled"
  else
    verdict a FAIL "main package: not as the spec writes in: $FUSE_BAD (see raw/a.txt; if the three are not Disabled, check whether electronFuses took effect)"
  fi
  echo "== (a) fuses: (j) package" | raw a-j
  read_fuses "$JAPP" a-j >/dev/null
  if fuse_is "$RAW/a-j.txt" RunAsNode Disabled && fuse_is "$RAW/a-j.txt" EnableEmbeddedAsarIntegrityValidation Enabled &&
    fuse_is "$RAW/a-j.txt" OnlyLoadAppFromAsar Enabled; then
    verdict a-j PASS "(j) package: the three still Disabled, asar integrity and only-load-from-asar Enabled"
  else
    verdict a-j FAIL "(j) package: the two extra fuses are not both Enabled (see raw/a-j.txt), so (j)'s result below says nothing"
  fi

  # (f) where the two native modules are, and how the package is signed
  nodes_check "$APP/Contents/Resources" 'darwin-arm64\.node'
  {
    echo "== codesign of each .node"
    while IFS= read -r file; do
      echo "-- ${file#"$APP"/}"
      codesign -dvv "$file" 2>&1 | grep -E '^(Identifier|Format|CodeDirectory|Signature|TeamIdentifier|Authority)|not signed' | head -n 6
    done < <(find "$APP/Contents/Resources" -name '*.node')
    echo "== helpers in the resources dir"
    ls -l "$APP/Contents/Resources/sandbox/seccomp/arm64/apply-seccomp" "$APP/Contents/Resources/sandbox/java-proxy-agent/" 2>&1
    echo "== sandbox-runtime vendor in app.asar (the spec excludes it)"
    node "$PROBE/asar-list.cjs" "$(asar_dir)" "$APP/Contents/Resources/app.asar" 'sandbox-runtime/vendor' 2>&1 | sed -n '3,6p'
    echo "unpacked vendor: $(find "$APP/Contents/Resources/app.asar.unpacked" -path '*sandbox-runtime/vendor*' 2>/dev/null | wc -l | tr -d ' ') files"
  } 2>&1 | raw f
  if [ "$NODES_MODULES_OK" = yes ] && [ "$NODES_INSIDE" = 0 ]; then
    verdict f PASS "$NODES_TOTAL .node files, all unpacked (the asar header marks none as inside the archive), better-sqlite3 and keyring among them; per-.node signatures and helper files in raw/f.txt"
  else
    verdict f FAIL "$NODES_TOTAL .node files in the asar header, $NODES_INSIDE not marked unpacked (really inside the archive); better-sqlite3 and keyring both unpacked: $NODES_MODULES_OK; see raw/f.txt"
  fi
  # The signing of the whole package, on its own: electron-builder skips signing on a pull request
  # unless CSC_FOR_PULL_REQUEST is set, and then the app is only the linker-signed Electron.
  local skip_main skip_j id_main flags_main verify_main verify_j id_j flags_j
  skip_main="$(grep -c 'code signing will be skipped' "$OUT/build-main.log")"
  skip_j="$(grep -c 'code signing will be skipped' "$OUT/build-j.log")"
  codesign --verify --deep --strict --verbose=2 "$APP" >"$WORK/verify-main.txt" 2>&1
  verify_main=$?
  codesign --verify --deep --strict --verbose=2 "$JAPP" >"$WORK/verify-j.txt" 2>&1
  verify_j=$?
  id_main="$(codesign -dvvv "$APP" 2>&1 | sed -n 's/^Identifier=//p')"
  flags_main="$(codesign -dvvv "$APP" 2>&1 | sed -n 's/^CodeDirectory .*flags=\([^ ]*\) .*/\1/p')"
  id_j="$(codesign -dvvv "$JAPP" 2>&1 | sed -n 's/^Identifier=//p')"
  flags_j="$(codesign -dvvv "$JAPP" 2>&1 | sed -n 's/^CodeDirectory .*flags=\([^ ]*\) .*/\1/p')"
  {
    echo "== build logs: lines about code signing"
    grep -n -i 'signing' "$OUT/build-main.log" "$OUT/build-j.log" | cut -c1-300
    echo "== codesign --verify --deep --strict of the main package (exit $verify_main)"
    cat "$WORK/verify-main.txt"
    echo "== codesign --verify --deep --strict of the (j) package (exit $verify_j)"
    cat "$WORK/verify-j.txt"
    echo "== codesign -dvvv of the main package"
    codesign -dvvv "$APP" 2>&1 | grep -E '^(Identifier|CodeDirectory|CDHash|Signature|TeamIdentifier|Info.plist|Sealed)'
    echo "== codesign -dvvv of the (j) package"
    codesign -dvvv "$JAPP" 2>&1 | grep -E '^(Identifier|CodeDirectory|CDHash|Signature|TeamIdentifier|Info.plist|Sealed)'
  } 2>&1 | raw f-sign
  if [ "$skip_main" = 0 ] && [ "$skip_j" = 0 ] && [ "$verify_main" = 0 ] && [ "$verify_j" = 0 ] &&
    [ "$id_main" != Electron ] && [[ "$flags_main" == *runtime* ]]; then
    verdict f-sign PASS "signing ran (no 'code signing will be skipped' line in either build log); both packages pass codesign --verify --deep --strict; main package Identifier=$id_main flags=$flags_main; (j) package Identifier=$id_j flags=$flags_j"
  else
    verdict f-sign FAIL "the whole package is not signed as the spec writes: build log skip line main=$skip_main (j)=$skip_j (1 = signing was skipped); verify exit main=$verify_main (j)=$verify_j; main Identifier=${id_main:-none} flags=${flags_main:-none}; (j) Identifier=${id_j:-none} flags=${flags_j:-none}"
  fi

  # (g) the plist, and the file name (checked in the build phase)
  {
    for key in CFBundleName CFBundleDisplayName CFBundleIdentifier CFBundleShortVersionString CFBundleVersion; do
      echo "$key = $(/usr/libexec/PlistBuddy -c "Print :$key" "$APP/Contents/Info.plist" 2>&1)"
    done
    echo "ElectronAsarIntegrity present: $(/usr/libexec/PlistBuddy -c 'Print :ElectronAsarIntegrity' "$APP/Contents/Info.plist" >/dev/null 2>&1 && echo yes || echo no)"
    echo "(j) ElectronAsarIntegrity present: $(/usr/libexec/PlistBuddy -c 'Print :ElectronAsarIntegrity' "$JAPP/Contents/Info.plist" >/dev/null 2>&1 && echo yes || echo no)"
  } 2>&1 | raw g-plist
  verdict g-plist INFO "CFBundleShortVersionString=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$APP/Contents/Info.plist" 2>&1), CFBundleVersion=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$APP/Contents/Info.plist" 2>&1), CFBundleName=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleName' "$APP/Contents/Info.plist" 2>&1) (package.json version is 0.1.0)"
  phase_status
}

phase_l1() {
  have_package b-log || return 1
  local offset pid found posture quit_state exit_state before_term
  assert_none l1
  offset="$(logq size "$LOG")"
  rawl b-log "== launch the way a user does: open -n -a (log offset $offset, leftover processes: $LEFTOVER)"
  : >"$OUT/l1.stdout"
  : >"$OUT/l1.stderr"
  open -n -a "$APP" --stdout "$OUT/l1.stdout" --stderr "$OUT/l1.stderr" 2>&1 | raw b-log
  found="$(logq wait "$LOG" "$offset" 90 window.shown,sandbox.posture,sandbox.helpers)"
  rawl b-log "after start: $found"
  pid="$(logq pid "$LOG" "$offset")"
  if [ -z "$pid" ]; then
    verdict b-log FAIL "no app.start in the log within 90 s; stderr: $(tail -n 3 "$OUT/l1.stderr" | tr '\n' ' ' | cut -c1-300)"
    verdict e NOT-RUN "the app did not start"
    verdict g-psE NOT-RUN "the app did not start"
    pkill -f "$APP_PATTERN"
    phase_status
    return 1
  fi
  sleep 5
  # (e) command lines, (g) can ps -E read the environment
  rawl e "== the process tree of pid $pid"
  tree_of "$pid" e
  {
    echo "== ps -E of pid $pid (first 700 chars)"
    ps -E -ww -p "$pid" -o command= 2>&1 | head -c 700
    echo
  } | raw g-psE
  # shellcheck disable=SC2009
  if ps -E -ww -p "$pid" -o command= 2>/dev/null | grep -qE '(^| )(HOME|PATH)='; then
    verdict g-psE INFO "ps -E READS the app's environment (HOME= and PATH= seen) — rule 3 of the smoke cannot assert the environment on macOS if it is not readable; here it is"
  else
    verdict g-psE INFO "ps -E does NOT show the app's environment (no HOME= or PATH= in its output): rule 3 asserts only the command line on macOS"
  fi
  local main_cmd renderers rcount
  main_cmd="$(ps -ww -p "$pid" -o command= 2>&1)"
  renderers="$(ps -axww -o command= | grep -E -- '--type=renderer' | grep -F "$APP" | head -n 3)"
  rcount="$(printf '%s\n' "$renderers" | grep -c -- '--type=renderer')"
  rawl e "main: $main_cmd"
  rawl e "renderer lines found: $rcount"
  if printf '%s\n%s\n' "$main_cmd" "$renderers" | grep -q -- '--no-sandbox'; then
    verdict e FAIL "a command line carries --no-sandbox; main: ${main_cmd:0:200}"
  elif [ "$rcount" -ge 1 ]; then
    verdict e PASS "main command line is just the executable path (no --no-sandbox); $rcount renderer process(es) with --type=renderer, none with --no-sandbox; (macOS has no /proc: no seccomp or NoNewPrivs to read)"
  else
    verdict e INFO "no --no-sandbox anywhere, but no renderer process found by --type=renderer; main: ${main_cmd:0:200}"
  fi
  before_term="$(logq size "$LOG")"
  rawl b-log "== SIGTERM"
  exit_state="$(term_app "$pid")"
  rawl b-log "exit: $exit_state"
  sleep 2
  found="$(logq wait "$LOG" "$offset" 20 window.shown,sandbox.posture,sandbox.helpers,app.quit)"
  rawl b-log "after quit: $found"
  logq report "$LOG" "$offset" | raw b-log
  posture="$(logq field "$LOG" "$offset" sandbox.posture state)"
  quit_state="$(logq has "$LOG" "$offset" "$pid" app.quit && echo yes || echo no)"
  local missing
  missing="$(printf '%s' "$found" | jq -r '.missing | join(",")')"
  warn_split "$LOG" "$offset" "$before_term" "$pid"
  local helpers
  helpers="$(logq field "$LOG" "$offset" sandbox.helpers applySeccomp)"
  if [ -z "$missing" ] && [ "$posture" = active ] && [ "$quit_state" = yes ]; then
    verdict b-log PASS "app.start, window.shown, sandbox.posture(active), sandbox.helpers, app.quit all in this launch's log; SIGTERM: $exit_state; $ODD_TEXT; applySeccomp=$helpers"
  else
    verdict b-log FAIL "missing events: '${missing:-none}'; sandbox.posture state: '${posture:-none}'; app.quit: $quit_state; SIGTERM: $exit_state; $ODD_TEXT"
  fi
  assert_none after-l1
  rawl b-log "processes left after the launch: $LEFTOVER"
  phase_status
}

# One (c) trial: launch, wait, look, end. The program and its arguments come after --.
# usage: c_launch <label> <data dir or ""> <env...> -- <program> <args...>
c_launch() {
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

c_end() { # label pid: ends the launch and says how
  local label=$1 pid=$2
  if [ -n "$pid" ]; then
    C_END="$(term_app "$pid")"
  else
    C_END="no pid"
  fi
  # the stock Electron has no log to take a pid from: end whatever the trial started
  pkill -f "$APP_PATTERN" 2>/dev/null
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
  # ---- (c1) ELECTRON_RUN_AS_NODE=1 <main> -e '...'
  assert_none c1
  rawl c1 "== packaged app: ELECTRON_RUN_AS_NODE=1 $EXE -e 'process.stdout.write(\"node-mode\")'"
  python3 "$PROBE/run-timeout.py" 25 env ELECTRON_RUN_AS_NODE=1 "$EXE" -e 'process.stdout.write("node-mode")' \
    >"$OUT/c1.out" 2>&1
  rawl c1 "exit=$? (124 = it did not exit by itself: it came up as the app); output: $(head -c 300 "$OUT/c1.out" | tr '\n' ' ')"
  node_mode="$(grep -q 'node-mode' "$OUT/c1.out" && echo yes || echo no)"
  pkill -f "$APP_PATTERN" 2>/dev/null
  sleep 3
  rm -f "$DATA/profiles/local/personal/logs/running.json" # a killed app leaves its marker; keep later launches clean
  assert_none c1-control
  rawl c1 "== control, the stock Electron (default fuses)"
  python3 "$PROBE/run-timeout.py" 25 env ELECTRON_RUN_AS_NODE=1 "$STOCK" -e 'process.stdout.write("node-mode")' \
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

  # ---- (c2) NODE_OPTIONS=--require=<probe script> <main>, with a temp data dir (also answers (i))
  mark="$WORK/c2.mark"
  rm -f "$mark"
  c_launch c2 "$WORK/ud-c2" "NODE_OPTIONS=--require=$PROBE/node-options-probe.cjs" "P8_MARK=$mark" -- "$EXE" "--user-data-dir=$WORK/ud-c2"
  sleep 4
  rawl c2 "packaged app, NODE_OPTIONS=--require=...: started=$C_STARTED pid=$TRIAL_PID; marker file: $([ -e "$mark" ] && cat "$mark" || echo absent)"
  local c2_started="$C_STARTED" c2_marker
  c2_marker="$([ -e "$mark" ] && echo yes || echo no)"
  # (i) the log's userData against --user-data-dir
  local ud_logged
  ud_logged="$(logq field "$(log_of "$WORK/ud-c2")" 0 app.start userData)"
  rawl i "asked for --user-data-dir=$WORK/ud-c2; app.start.userData in the log: '$ud_logged'"
  c_end c2 "$TRIAL_PID"
  rm -f "$WORK/c2c.mark"
  c_launch c2c "" "NODE_OPTIONS=--require=$PROBE/node-options-probe.cjs" "P8_MARK=$WORK/c2c.mark" -- "$STOCK"
  rawl c2 "control, stock Electron: marker file: $([ -e "$WORK/c2c.mark" ] && cat "$WORK/c2c.mark" | head -n 2 || echo absent)"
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
  # (i)
  local want got
  want="$(tilde_of "$WORK/ud-c2")"
  got=""
  [ -n "$ud_logged" ] && got="$(tilde_of "$ud_logged")"
  if [ -n "$got" ] && [ "$got" = "$want" ]; then
    verdict i INFO "--user-data-dir IS honoured: the log's userData is '$ud_logged', the requested $WORK/ud-c2 with the home directory written as ~ (as the log does); open question 4's premise (another data dir can be started) holds, so the owner gets a card (spec: P8 (i))"
  elif [ -z "$got" ]; then
    verdict i NOT-RUN "no userData in the log of the --user-data-dir launch"
  else
    verdict i INFO "--user-data-dir is NOT honoured: the log's userData is '$ud_logged', the requested one is '$want' in the log's spelling; open question 4 is excluded (spec: P8 (i))"
  fi

  # ---- (c3) <main> --inspect=9229
  c_launch c3 "$WORK/ud-c3" -- "$EXE" --inspect=9229 "--user-data-dir=$WORK/ud-c3"
  sleep 3
  answer="$(port_answer 9229 5)"
  rawl c3 "packaged app, --inspect=9229: started=$C_STARTED; $answer"
  rawl c3 "lsof of 9229: $(lsof -nP -iTCP:9229 -sTCP:LISTEN 2>&1 | tr '\n' ' ' | cut -c1-200)"
  local c3_started="$C_STARTED" c3_answer="$answer"
  c_end c3 "$TRIAL_PID"
  c_launch c3c "" -- "$STOCK" --inspect=9229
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

  # ---- (c4) <main> --remote-debugging-port=9222 --user-data-dir=<tmp>, outside the sandbox
  c_launch c4 "$WORK/ud-c4" -- "$EXE" --remote-debugging-port=9222 "--user-data-dir=$WORK/ud-c4"
  answer="$(port_answer 9222 20)"
  rawl c4 "packaged app, outside the sandbox: started=$C_STARTED pid=$TRIAL_PID; $answer"
  rawl c4 "lsof of 9222: $(lsof -nP -iTCP:9222 -sTCP:LISTEN 2>&1 | tr '\n' ' ' | cut -c1-200)"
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

# The trigger file that makes the in-app probe run (probe-p8.ts), written into a data dir.
write_trigger() { # data dir, extra json for the connector and debug launch ("" for none)
  mkdir -p "$1"
  python3 - "$1/p8-trigger.json" "$APP" "$MAIN_DIR" "$2" <<'PY'
import json
import sys

path, app, workspace, with_extras = sys.argv[1:5]
trigger = {
    "workspace": workspace,
    "denied": [
        f"{app}/Contents/MacOS/p8-denied-macos.txt",
        f"{app}/Contents/Resources/p8-denied-resources.txt",
        f"{app}/Contents/p8-denied-contents.txt",
    ],
}
if with_extras:
    trigger["connector"] = "p8stub"
    exe = f"{app}/Contents/MacOS/Tenon"
    trigger["launches"] = [
        {"id": "c5", "exe": exe, "userDataDir": f"{workspace}/p8-sandboxed-ud-c5", "port": 9222},
        {"id": "c6", "exe": exe, "userDataDir": f"{workspace}/p8-sandboxed-ud-c6", "port": None},
    ]
json.dump(trigger, open(path, "w"), indent=2)
PY
}

phase_probe() {
  have_package k || return 1
  local offset pid stub_out result
  stub_out="$WORK/stub.out"
  result="$OUT/p8-result-main.json"
  rm -f "$stub_out" "$DATA/p8-result.json"
  # (k) the connector config goes into the data dir before the launch
  node "$PROBE/mk-config.mjs" "$ROOT/packages/kernel/dist/index.js" "$DATA/profiles/local/personal/config.json" \
    "$(command -v node)" "$ROOT/packages/kernel/test/support/fixtures/p8-stub.mjs" "$stub_out" 2>&1 | raw k
  write_trigger "$DATA" extras
  rm -rf "$MAIN_DIR/p8-sandboxed-ud-c5" "$MAIN_DIR/p8-sandboxed-ud-c6"
  assert_none probe
  offset="$(logq size "$LOG")"
  rawl k "== launch with the trigger file (open -n -a), log offset $offset"
  open -n -a "$APP" --stdout "$OUT/probe.stdout" --stderr "$OUT/probe.stderr" 2>&1 | raw k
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
  rm -f "$DATA/p8-trigger.json"
  rm -f "$DATA/profiles/local/personal/logs/running.json"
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
  p8_verdicts "$result" "$stub_out" "$MAIN_DIR/p8-sandboxed-ud"
  assert_none after-probe
  phase_status
}

phase_j() {
  [ -d "$JAPP" ] || {
    verdict j NOT-RUN "no (j) package"
    return 1
  }
  local data="$WORK/ud-j" result offset pid jlog
  jlog="$(log_of "$data")"
  rm -rf "$data"
  mkdir -p "$data"
  # the in-app probe only for its native-module section; the workspace is the (j) package's folder
  python3 - "$data/p8-trigger.json" "$J_DIR" <<'PY'
import json
import sys

json.dump({"workspace": sys.argv[2], "denied": []}, open(sys.argv[1], "w"))
PY
  assert_none j
  offset=0
  rawl j "== (j) package, asar integrity and only-load-from-asar on: $JEXE --user-data-dir=$data"
  "$JEXE" "--user-data-dir=$data" >"$OUT/j.out" 2>&1 &
  logq wait "$jlog" "$offset" 90 window.shown,sandbox.posture >/dev/null
  pid="$(logq pid "$jlog" "$offset")"
  if [ -z "$pid" ]; then
    rawl j "no app.start: output tail: $(tail -n 8 "$OUT/j.out" | cut -c1-300)"
    verdict j INFO "the (j) package did NOT start: no app.start in the log in 90 s; output: $(tail -n 3 "$OUT/j.out" | tr '\n' ' ' | cut -c1-300)"
    pkill -f "$APP_PATTERN" 2>/dev/null
    phase_status
    return 0
  fi
  wait_result "$data" 120
  result="$OUT/p8-result-j.json"
  cp "$data/p8-result.json" "$result" 2>/dev/null
  rawl j "== SIGTERM: $(term_app "$pid")"
  logq wait "$jlog" "$offset" 20 app.quit | raw j
  logq report "$jlog" "$offset" | raw j
  if [ -s "$result" ] && [ "$(jqr '.native.sqlite.row.two' "$result")" = 2 ] && [ "$(jqr '.native.keyring.constructed' "$result")" = true ]; then
    verdict j INFO "the (j) package STARTS and both native modules load (window.shown, posture $(logq field "$jlog" "$offset" sandbox.posture state), sqlite and keyring ok): asar integrity and only-load-from-asar do not stop the app, the unpacked .node files and the extraResources helper included"
  else
    verdict j INFO "the (j) package started (pid $pid) but the native modules are not both confirmed: $(jqr '.native | tostring' "$result" | cut -c1-300)"
  fi
  assert_none after-j
  phase_status
}

phase_summary() {
  # no probe-out/conclusions-summary.txt of its own: this phase only reads the others
  local file="$OUT/conclusions.txt"
  [ -s "$file" ] || {
    echo "no conclusions were written"
    return 1
  }
  {
    echo "### P8 macOS: all conclusions"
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
static) phase_static ;;
l1) phase_l1 ;;
c) phase_c ;;
probe) phase_probe ;;
j) phase_j ;;
summary) phase_summary ;;
*)
  echo "unknown phase: $PHASE"
  exit 2
  ;;
esac
status=$?
flush_notes
exit $status
