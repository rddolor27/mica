#!/usr/bin/env python3
"""UserPromptSubmit hook: records the owner's grants for this session.

Grants unlock guarded work for the rest of the session:
  tests     writing and running tests            (#allow-tests, or "write unit tests for ...")
  packages  adding dependencies                  (#allow-packages, or "add the X library")
  docs      editing owner docs and .claude       (#allow-docs, or "update the product doc ...")
#revoke clears them. Only the owner's own messages pass through this hook, so
Claude can't grant itself anything.
"""
from __future__ import annotations

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hooklib as lib  # noqa: E402

TOKENS = {
    "tests": re.compile(r"(?<![\w-])#allow-tests?\b", re.I),
    "packages": re.compile(r"(?<![\w-])#allow-packages?\b", re.I),
    "docs": re.compile(r"(?<![\w-])#allow-docs?\b", re.I),
}
REVOKE_RE = re.compile(r"(?<![\w-])#revoke\b", re.I)

# A match is ignored when a negation sits just before or inside it
# ("don't write tests", "huwag muna ng tests") or "later" follows it.
NEGATION_RE = re.compile(
    r"\b(?:no|not|don'?t|do\s+not|never|without|skip|avoid|stop|huwag|wag|walang|hindi|bawal|ayaw|ayoko)\b", re.I)
LATER_RE = re.compile(r"^\W*(?:[\w'-]+\W+){0,2}?(?:later|eventually|someday|next\s+time|sa\s+susunod)\b", re.I)
VERB_GAP = r"(?:\W+[\w.'@/-]+){0,4}?\W+"
ASKS = {
    "tests": [
        re.compile(r"\b(?:write|add|create|make|generate|run|rerun|set\s*up|setup|implement|gawa|gumawa|gawin"
                   r"|magsulat|isulat|patakbuhin|i-?run)\b" + VERB_GAP +
                   r"(?:(?:unit|integration|e2e|end-to-end|regression|smoke)\s+)?tests?\b", re.I),
        re.compile(r"\b(?:unit|integration|e2e|end-to-end)\s+tests?\s+(?:for|on|of|covering|para\s+sa)\b", re.I),
    ],
    "packages": [
        re.compile(r"\b(?:add|install|use|approve|approved|allow)\b" + VERB_GAP +
                   r"(?:packages?|librar(?:y|ies)|plugins?|dependenc(?:y|ies)|sdks?|frameworks?)\b", re.I),
    ],
    "docs": [
        re.compile(r"\b(?:update|edit|change|revise|rewrite|fix|amend|modify|add|remove|delete|replace|improve"
                   r"|reword|correct|ayusin|baguhin|palitan|dagdagan|i-?update|i-?edit)\b(?:\W+[\w.'-]+){0,6}?\W+"
                   r"(?:docs?|documentation|product\s+doc|references\s+doc|decisions?|readme"
                   r"|claude\.md|\.claude|hooks?|guards?|skills?|rules?|subagents?|settings)\b", re.I),
    ],
}
WHAT = {
    "tests": "writing and running tests, only for what the owner named",
    "packages": "adding the dependencies the owner approved (name each one in your report)",
    "docs": "editing the owner docs and .claude config the owner asked about (keep the edits to what was asked)",
}


def asked_for(prompt: str, name: str) -> bool:
    for pattern in ASKS[name]:
        for m in pattern.finditer(prompt):
            before = prompt[max(0, m.start() - 40):m.end()]
            if NEGATION_RE.search(before) or LATER_RE.search(prompt[m.end():m.end() + 30]):
                continue
            return True
    return False


def main() -> int:
    payload = lib.read_payload()
    prompt = payload.get("prompt") or ""
    if not prompt.strip():
        return 0
    root = lib.project_root()
    session_id = payload.get("session_id", "")
    if REVOKE_RE.search(prompt):
        lib.save_session_grants(root, session_id, set())
        lib.add_context("UserPromptSubmit", "The owner revoked all grants for this session: tests, new "
                        "dependencies and owner-doc/.claude edits are blocked again.")
        return 0
    current = lib.session_grants(root, session_id)
    found = {name for name in lib.GRANT_NAMES if TOKENS[name].search(prompt) or asked_for(prompt, name)}
    new = found - current
    if not new:
        return 0
    lib.save_session_grants(root, session_id, current | new)
    lines = ["Owner grant recorded for this session (from the owner's message):"]
    lines += ["- " + name + ": " + WHAT[name] for name in sorted(new)]
    lines.append("Grants last until the session ends or the owner types #revoke.")
    lib.add_context("UserPromptSubmit", "\n".join(lines))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        sys.stderr.write("Grant hook error: %r\n" % (exc,))
        sys.exit(1)
