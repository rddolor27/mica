#!/usr/bin/env python3
"""SessionStart hook: branch, owner grants and proposed decisions, in a few lines.

Kept short because every line here is paid for in every session.
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hooklib as lib  # noqa: E402

PROPOSED_RE = re.compile(r"\*\*Status\*\*\s*\|\s*Proposed", re.I)


def branch_line(root: Path) -> str:
    if lib.git(root, "rev-parse", "--is-inside-work-tree") != "true":
        return "- Not a git repository yet: nothing here can be undone with git, so look before you overwrite or delete."
    branch = lib.current_branch(root)
    if branch in lib.PROTECTED_BRANCHES:
        return f"- Branch {branch}: don't commit here; create `<type>/<description>` first."
    return f"- Branch {branch or '(detached)'}."


def proposed_decisions(root: Path) -> list:
    folder = root / ".claude" / "docs" / "adr"
    return [path.name for path in sorted(folder.glob("[0-9]*.md"))
            if PROPOSED_RE.search(path.read_text(encoding="utf-8", errors="replace"))]


def main() -> int:
    payload = lib.read_payload()
    root = lib.project_root()
    lib.cleanup_grants(root)
    grants = sorted(lib.effective_grants(root, payload.get("session_id", "")))
    lines = ["Agent harness project:", branch_line(root),
             "- Owner grants: " + (", ".join(grants) or "none")
             + " (the owner unlocks with #allow-tests, #allow-packages, #allow-docs)."]
    proposed = proposed_decisions(root)
    if proposed:
        lines.append("- Decisions waiting for the owner, not settled: " + ", ".join(proposed) + ".")
    if lib.guards_disabled():
        lines.append("- HARNESS_GUARDS=off: the owner's local settings disable the guard.")
    lib.add_context("SessionStart", "\n".join(lines))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        sys.stderr.write("Session-start hook error: %r\n" % (exc,))
        sys.exit(1)
