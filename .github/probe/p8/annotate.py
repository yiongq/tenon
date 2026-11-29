#!/usr/bin/env python3
"""PROBE (probe/packaging-p8, never merged): print conclusions as GitHub annotations.

Annotations are readable without logging in (the check-runs annotations API), so the one-line
conclusion of each P8 item survives even when the log itself needs a login.

usage: annotate.py <results file>
Each non-empty line "(item) STATE: text" becomes one annotation titled "P8 (item) STATE"; a FAIL or
NOT-RUN line is a warning, anything else a notice. GitHub shows at most 10 of each kind per step.
"""
import re
import sys

with open(sys.argv[1], errors="replace") as handle:
    lines = [line.rstrip("\n") for line in handle if line.strip()]

for line in lines:
    match = re.match(r"^\((?P<item>[^)]*)\) (?P<state>[A-Z-]+): (?P<text>.*)$", line)
    item, state, text = (
        (match["item"], match["state"], match["text"]) if match else ("?", "INFO", line)
    )
    level = "warning" if state in ("FAIL", "NOT-RUN") else "notice"
    body = text[:900].replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    print(f"::{level} title=P8 ({item}) {state}::{body}")
