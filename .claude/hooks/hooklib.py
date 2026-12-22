"""Shared helpers for this project's Claude Code hooks.

Standard library only. Runs on Python 3.8+ on Windows (Git Bash), macOS and Linux.
"""
from __future__ import annotations

import json
import os
import re
import shlex
import subprocess
import sys
import time
from pathlib import Path

GRANT_NAMES = ("tests", "packages", "docs")
PROTECTED_BRANCHES = ("main", "master")


# ----------------------------------------------------------------------------- input and output

def read_payload() -> dict:
    """The hook's JSON input from stdin ({} when it is missing or invalid)."""
    try:
        raw = sys.stdin.buffer.read().decode("utf-8", errors="replace")
        data = json.loads(raw) if raw.strip() else {}
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def emit(obj: dict) -> None:
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


def clip(text: str, limit: int = 9000) -> str:
    """Hook output strings are capped at 10,000 characters."""
    return text if len(text) <= limit else text[: limit - 15] + "\n(truncated)"


def bullets(items) -> str:
    return "\n".join("- " + item for item in items)


def dedupe(items) -> list:
    return list(dict.fromkeys(items))


def pre_tool_decision(decision: str, reason: str) -> None:
    emit({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": decision,
        "permissionDecisionReason": clip(reason),
    }})


def add_context(event: str, text: str) -> None:
    emit({"hookSpecificOutput": {"hookEventName": event, "additionalContext": clip(text)}})


# ----------------------------------------------------------------------------- paths and environment

def project_root() -> Path:
    env = os.environ.get("CLAUDE_PROJECT_DIR")
    base = Path(env) if env else Path(__file__).resolve().parents[2]
    try:
        return base.resolve()
    except OSError:
        return base


def state_dir(root: Path) -> Path:
    path = root / ".claude" / "state"
    try:
        path.mkdir(parents=True, exist_ok=True)
    except OSError:
        pass
    return path


def to_rel(root: Path, file_path: str, cwd: str = "") -> str | None:
    """Project-relative POSIX path, or None when the path is outside the project."""
    if not file_path:
        return None
    path = Path(file_path).expanduser()
    if not path.is_absolute():
        path = Path(cwd or str(root)) / path
    try:
        path = path.resolve()
    except OSError:
        pass
    try:
        rel = path.relative_to(root).as_posix()
    except ValueError:
        return None
    return "" if rel == "." else rel


def _env(name: str) -> str:
    return os.environ.get(name, "").strip().lower()


def env_on(name: str) -> bool:
    return _env(name) in ("1", "true", "yes", "on")


def guards_disabled() -> bool:
    """HARNESS_GUARDS=off (owner-only, in .claude/settings.local.json) turns every guard off."""
    return _env("HARNESS_GUARDS") in ("0", "false", "no", "off")


# ----------------------------------------------------------------------------- session grants

def _grants_file(root: Path, session_id: str) -> Path:
    key = re.sub(r"[^A-Za-z0-9_.-]", "_", session_id or "unknown")[:80]
    return state_dir(root) / ("grants-" + key + ".json")


def session_grants(root: Path, session_id: str) -> set:
    try:
        data = json.loads(_grants_file(root, session_id).read_text(encoding="utf-8"))
        return {name for name in data.get("grants", []) if name in GRANT_NAMES}
    except (OSError, ValueError, AttributeError):
        return set()


def save_session_grants(root: Path, session_id: str, grants: set) -> None:
    data = {"grants": sorted(grants), "updated": time.strftime("%Y-%m-%d %H:%M:%S")}
    try:
        _grants_file(root, session_id).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    except OSError:
        pass


def effective_grants(root: Path, session_id: str) -> set:
    """Grants from the owner's messages this session, plus standing HARNESS_ALLOW_* settings."""
    standing = {name for name in GRANT_NAMES if env_on("HARNESS_ALLOW_" + name.upper())}
    return standing | session_grants(root, session_id)


def cleanup_grants(root: Path, max_age_days: float = 7.0) -> None:
    cutoff = time.time() - max_age_days * 86400
    for path in state_dir(root).glob("grants-*.json"):
        try:
            if path.stat().st_mtime < cutoff:
                path.unlink()
        except OSError:
            pass


# ----------------------------------------------------------------------------- git

def git(cwd, *args: str, timeout: float = 10.0) -> str:
    """git output with the trailing newline removed ("" on any failure, or outside a repository)."""
    try:
        proc = subprocess.run(
            ["git", *args], cwd=str(cwd), capture_output=True,
            encoding="utf-8", errors="replace", timeout=timeout,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return proc.stdout.rstrip("\n") if proc.returncode == 0 else ""


def current_branch(cwd) -> str:
    """The branch name, also before the first commit ("" outside a repository or when detached)."""
    return git(cwd, "symbolic-ref", "--short", "-q", "HEAD").strip()


# ----------------------------------------------------------------------------- shell parsing (best effort)

_HEREDOC_RE = re.compile(r"<<(-?)[ \t]*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\2")
_ASSIGN_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")
_WRAPPERS = {"sudo", "env", "time", "nice", "nohup", "command", "exec", "builtin", "stdbuf", "timeout", "xargs"}
_SEP_CHARS = set(";&|()\n")
_REDIR_CHARS = set("<>&|")


def strip_heredocs(command: str) -> str:
    """Drop here-document bodies so their text isn't read as commands."""
    parts, pos = [], 0
    while True:
        match = _HEREDOC_RE.search(command, pos)
        eol = command.find("\n", match.end()) if match else -1
        if not match or eol == -1:
            parts.append(command[pos:])
            return "".join(parts)
        parts.append(command[pos:eol + 1])
        end = re.compile(r"^[ \t]*" + re.escape(match.group(3)) + r"[ \t]*$", re.M).search(command, eol + 1)
        if not end:
            return "".join(parts)
        pos = end.end()


def tokenize(command: str) -> list:
    text = strip_heredocs(command.replace("\\\n", " "))
    try:
        lexer = shlex.shlex(text, posix=True, punctuation_chars=";&|<>()\n")
        lexer.whitespace = " \t\r"
        lexer.whitespace_split = True
        lexer.commenters = ""
        return list(lexer)
    except ValueError:
        return re.findall(r"[;&|<>()\n]+|[^\s;&|<>()]+", text)


def is_redirect(token: str) -> bool:
    return bool(token) and set(token) <= _REDIR_CHARS and ("<" in token or ">" in token)


def is_separator(token: str) -> bool:
    return bool(token) and set(token) <= _SEP_CHARS and not is_redirect(token)


def verb(token: str) -> str:
    name = token.replace("\\", "/").rsplit("/", 1)[-1].lower()
    return re.sub(r"\.(?:exe|cmd|ps1|bat)$", "", name)


def _strip_prefixes(seg: list) -> list:
    i = 0
    while i < len(seg):
        if _ASSIGN_RE.match(seg[i]):
            i += 1
            continue
        wrapper = verb(seg[i])
        if wrapper not in _WRAPPERS:
            break
        i += 1
        while i < len(seg) and (
            seg[i].startswith("-") or _ASSIGN_RE.match(seg[i])
            or (wrapper == "timeout" and seg[i][:1].isdigit())
        ):
            i += 1
    return seg[i:]


def segments(command: str, depth: int = 0) -> list:
    """The simple commands in a shell command line, as token lists."""
    raw, current = [], []
    for token in tokenize(command) + [";"]:
        if is_separator(token):
            if current:
                raw.append(current)
            current = []
        else:
            current.append(token)
    out = []
    for seg in map(_strip_prefixes, raw):
        if not seg:
            continue
        name = verb(seg[0])
        if depth < 3 and name in ("bash", "sh", "zsh", "dash") and "-c" in seg[1:-1]:
            out.extend(segments(seg[seg.index("-c") + 1], depth + 1))
        elif depth < 3 and name == "eval" and len(seg) > 1:
            out.extend(segments(" ".join(seg[1:]), depth + 1))
        else:
            out.append(seg)
    return out


def split_redirects(seg: list):
    """(arguments, redirect targets) of one simple command."""
    args, targets, skip = [], [], False
    for i, token in enumerate(seg):
        if skip:
            skip = False
            continue
        if is_redirect(token):
            if args and args[-1].isdigit():
                args.pop()
            if i + 1 < len(seg):
                targets.append(seg[i + 1])
            skip = True
            continue
        args.append(token)
    return args, targets
