#!/usr/bin/env python3
"""PROBE (probe/packaging-p8, never merged): read the app's own log (main.jsonl, error-logs spec
§接口) the way the packaging smoke will: by parsing each line as JSON and looking at `event`, never
by searching the text. "This launch" is every line after a byte offset taken before the launch; its
pid is the pid of the first `app.start` line after that offset.

usage:
  logq.py size <file>                        bytes in the file, 0 when it does not exist
  logq.py wait <file> <offset> <seconds> <events>
        wait until app.start and every comma-separated event are there for the launch's pid; print
        {"pid", "found", "missing"} as JSON; exit 0 when nothing is missing
  logq.py pid <file> <offset>                the launch's pid, or nothing
  logq.py has <file> <offset> <pid> <event>  exit 0 when that pid wrote that event
  logq.py field <file> <offset> <event> <field>   the field of the first such line
  logq.py report <file> <offset>             the launch as text: events in order, warn and error lines
  logq.py odd <file> <from> <to> <pid>       the warn and error lines of that pid between two byte
        offsets (to = 0 means the end of the file), one per line, then a count on the last line
"""
import json
import os
import sys
import time


def read_lines(path, offset):
    try:
        with open(path, "rb") as handle:
            handle.seek(offset)
            data = handle.read()
    except OSError:
        return []
    rows = []
    for raw in data.split(b"\n"):
        if not raw.strip():
            continue
        try:
            row = json.loads(raw.decode("utf-8", "replace"))
        except ValueError:
            row = {"event": "(not json)", "level": "?", "raw": raw[:200].decode("utf-8", "replace")}
        if isinstance(row, dict):
            rows.append(row)
    return rows


def read_range(path, start, end):
    """The rows between two byte offsets (end 0 = to the end of the file)."""
    try:
        with open(path, "rb") as handle:
            handle.seek(start)
            data = handle.read() if end == 0 else handle.read(max(0, end - start))
    except OSError:
        return []
    rows = []
    for raw in data.split(b"\n"):
        if not raw.strip():
            continue
        try:
            row = json.loads(raw.decode("utf-8", "replace"))
        except ValueError:
            continue
        if isinstance(row, dict):
            rows.append(row)
    return rows


def launch(rows):
    for row in rows:
        if row.get("event") == "app.start":
            return row.get("pid"), [r for r in rows if r.get("pid") == row.get("pid")]
    return None, []


def brief(row):
    keep = {k: v for k, v in row.items() if k not in ("v", "t", "ver")}
    return json.dumps(keep, ensure_ascii=False)[:400]


mode = sys.argv[1]
path = sys.argv[2]
if mode == "size":
    print(os.path.getsize(path) if os.path.exists(path) else 0)
    sys.exit(0)
offset = int(sys.argv[3])
if mode == "wait":
    deadline = time.time() + int(sys.argv[4])
    wanted = ["app.start"] + [e for e in sys.argv[5].split(",") if e]
    while True:
        pid, mine = launch(read_lines(path, offset))
        seen = {r.get("event") for r in mine}
        missing = [e for e in wanted if e not in seen]
        if not missing or time.time() >= deadline:
            print(json.dumps({"pid": pid, "found": sorted(seen), "missing": missing}))
            sys.exit(0 if not missing else 1)
        time.sleep(1)
elif mode == "pid":
    pid, _ = launch(read_lines(path, offset))
    print("" if pid is None else pid)
elif mode == "has":
    pid = int(sys.argv[4])
    rows = [r for r in read_lines(path, offset) if r.get("pid") == pid]
    sys.exit(0 if any(r.get("event") == sys.argv[5] for r in rows) else 1)
elif mode == "field":
    for row in read_lines(path, offset):
        if row.get("event") == sys.argv[4]:
            print(row.get(sys.argv[5], ""))
            break
elif mode == "odd":
    end, pid = int(sys.argv[4]), int(sys.argv[5])
    rows = [
        r
        for r in read_range(path, offset, end)
        if r.get("pid") == pid and r.get("level") in ("warn", "error")
    ]
    for row in rows:
        print(f"[{row.get('level')}] {brief(row)}")
    print(f"count={len(rows)}")
elif mode == "report":
    pid, mine = launch(read_lines(path, offset))
    print(f"launch pid: {pid}; {len(mine)} lines")
    print("events in order: " + " ".join(str(r.get("event")) for r in mine))
    for row in mine:
        if row.get("event") in ("app.start", "sandbox.posture", "sandbox.helpers", "app.unclean-exit"):
            print(f"{row.get('event')}: {brief(row)}")
    odd = [r for r in mine if r.get("level") in ("warn", "error")]
    print(f"warn and error lines: {len(odd)}")
    for row in odd:
        print(f"  [{row.get('level')}] {brief(row)}")
