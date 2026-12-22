#!/usr/bin/env python3
"""PreToolUse guard: denies file edits and shell commands that break the project's rules, and
asks before destructive git commands.

Owner grants (#allow-tests, #allow-packages, #allow-docs) are recorded per session by
user_prompt_submit.py. What the guard enforces is listed in .claude/README.md.
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hooklib as lib  # noqa: E402

# ----------------------------------------------------------------------------- messages

STATE_MSG = "`.claude/state/` holds hook state (owner grants). Only the hooks write it."
SECRET_MSG = ("`{rel}` looks like a secret (env file, keystore or key). The owner creates and fills these files. "
              "Put variable names without values in `.env.example` instead.")
KEY_MSG = ("This contains what looks like a real {kind}. Keys live only in the owner's `.env` file or the system's "
           "secret store, never in code, docs, logs or commands. Read the key from an environment variable, or write "
           "a placeholder such as `your-api-key`. If the key is real, tell the owner to rotate it.")
SECRET_CMD_MSG = ("This command reads or copies a secret file. Keep secrets out of the transcript; the owner "
                  "handles them.")
SECRET_COMMIT_MSG = "Never stage or commit secret files (env files, keystores, keys)."
DOCS_MSG = ("`{rel}` belongs to the owner. Change it only if the owner asked for this change in the current session; "
            "they can confirm with `#allow-docs`. Otherwise report the problem under Follow-ups. Always allowed: "
            "notes in .claude/docs/requirements/, .claude/docs/qa/ and .claude/docs/adr/.")
TESTS_MSG = ("Tests are off for this session: the owner hasn't asked for them. Check the change by running it "
             "(verify skill). If the owner wants tests, they reply `#allow-tests` or ask plainly.")
PACKAGES_MSG = ("New dependencies need the owner's approval: {what}. Ask the owner, naming the package, why it's "
                "needed and its licence; they reply `#allow-packages` to approve it for this session.")
MAIN_COMMIT_MSG = ("You're on `{branch}`. Don't commit to it: create a branch first "
                   "(`git switch -c feat/<description>`).")
BRANCH_NAME_MSG = ("Branch names are `<type>/<description>`: a Conventional Commits type, then lowercase words joined "
                   "by hyphens, at most 50 characters, e.g. `feat/office-view`. Got: `{name}`.")
COMMIT_FORMAT_MSG = ("Commit titles follow Conventional Commits: `type(scope): description`, with a lowercase, "
                     "imperative description. Types: feat, fix, refactor, perf, build, ci, docs, chore, style, test, "
                     "revert. Got: \"{subject}\".")
PUSH_MAIN_MSG = ("Don't push to {target}: `main` changes only through pull requests the owner merges. Push your "
                 "branch instead.")
RM_MSG = ("`{target}` is the project, a top-level folder or something outside the project. Delete specific files or "
          "generated folders instead.")
SCREEN_MSG = ("This captures the owner's screen, which can show private windows. Take pictures of the app only, "
              "through the browser tools or the app's own window capture.")

# ----------------------------------------------------------------------------- patterns

STATE_RE = re.compile(r"^\.claude/state(?:/|$)")
OWNER_FILES_RE = re.compile(r"^(?:CLAUDE\.md|\.claude/(?!docs/(?:requirements|qa|adr)/).+)$")
SECRET_RE = re.compile(r"(?:^|/)\.env(?:\.[^/]+)?$|\.(?:keystore|jks|p12|pfx|pem|key|p8)$", re.I)
SECRET_EXAMPLE_RE = re.compile(r"(?:^|/)\.env\.(?:example|sample|template)$", re.I)
TEST_PATH_RE = re.compile(
    r"(?:^|/)(?:tests?|__tests__|e2e)/|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|/)test_[^/]+\.py$|_test\.(?:py|go|rs)$")
SCREEN_RE = re.compile(
    r"CopyFromScreen|Windows\.Forms\.Screen\b|\bscreencapture\b|savescreenshot|\bscrot\b|gnome-screenshot"
    r"|ImageGrab\.grab|pyautogui\.screenshot|\bmss\s*\(|\bBitBlt\b|PrintWindow|snippingtool", re.I)

KEY_RULES = [
    ("Anthropic key", re.compile(r"\bsk-ant-[a-z]+\d{2}-([A-Za-z0-9_-]{80,})")),
    ("OpenAI key", re.compile(r"\bsk-(?:proj|svcacct|admin)-([A-Za-z0-9_-]{58,})")),
    ("OpenAI key", re.compile(r"\bsk-([A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20})\b")),
    ("OpenRouter key", re.compile(r"\bsk-or-v1-([a-f0-9]{64})\b")),
    ("DeepSeek key", re.compile(r"\bsk-([a-f0-9]{32})\b")),
    ("Google API key", re.compile(r"\bAIza([\w-]{35})(?![\w-])")),
    ("Google auth key", re.compile(r"\bAQ\.(Ab[\w-]{30,})")),
    ("Groq key", re.compile(r"\bgsk_([A-Za-z0-9]{52})\b")),
    ("xAI key", re.compile(r"\bxai-([A-Za-z0-9]{80})\b")),
    ("Hugging Face token", re.compile(r"\bhf_([A-Za-z]{34})\b")),
    ("GitHub token", re.compile(r"\b(?:gh[posu]_([A-Za-z0-9]{36})|github_pat_(\w{82}))\b")),
    ("AWS access key", re.compile(r"\b(?:AKIA|ASIA)([A-Z2-7]{16})\b")),
    ("private key", re.compile(r"-----BEGIN[ A-Z0-9]{0,40}PRIVATE KEY-----\s+([A-Za-z0-9+/=\s]{64,})")),
]
PLACEHOLDER_RE = re.compile(r"example|placeholder|your|xxxx|0000|1234567|abcdef", re.I)
MIN_DISTINCT_CHARS = 9


def find_key(text: str) -> str | None:
    """The kind of key in the text, or None. Repeated or word-like bodies are placeholders."""
    for kind, pattern in KEY_RULES:
        for match in pattern.finditer(text):
            body = next(group for group in match.groups() if group)
            if len(set(body)) >= MIN_DISTINCT_CHARS and not PLACEHOLDER_RE.search(body):
                return kind
    return None


def is_secret_path(path: str) -> bool:
    path = path.replace("\\", "/")
    return bool(SECRET_RE.search(path)) and not SECRET_EXAMPLE_RE.search(path)


# ----------------------------------------------------------------------------- edits

def written_texts(ti: dict) -> list:
    texts = [ti.get("content"), ti.get("new_string"), ti.get("new_source")]
    texts += [edit.get("new_string") for edit in ti.get("edits") or []]
    return [text for text in texts if text]


def text_after(ti: dict, current: str) -> str:
    if ti.get("content") is not None:
        return ti["content"]
    for edit in ti.get("edits") or [ti]:
        old, new = edit.get("old_string") or "", edit.get("new_string") or ""
        if old:
            current = current.replace(old, new) if edit.get("replace_all") else current.replace(old, new, 1)
    return current


def npm_dependencies(text: str) -> set:
    try:
        data = json.loads(text)
    except ValueError:
        return set()
    fields = ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies")
    return {name for field in fields for name in (data.get(field) or {})} if isinstance(data, dict) else set()


def check_edit(payload: dict, root: Path):
    ti = payload.get("tool_input") or {}
    file_path = ti.get("file_path") or ti.get("notebook_path") or ""
    rel = lib.to_rel(root, file_path, payload.get("cwd", ""))
    texts = written_texts(ti)
    reasons = []
    if rel != ".claude/hooks/pre_tool_use.py" and any(SCREEN_RE.search(text) for text in texts):
        reasons.append(SCREEN_MSG)
    kind = next(filter(None, map(find_key, texts)), None)
    if kind:
        reasons.append(KEY_MSG.format(kind=kind))
    if not rel:
        return ("deny", reasons) if reasons else None
    if STATE_RE.search(rel):
        reasons.append(STATE_MSG)
    if is_secret_path(rel):
        reasons.append(SECRET_MSG.format(rel=rel))
    if reasons:
        return "deny", reasons

    grants = lib.effective_grants(root, payload.get("session_id", ""))
    if OWNER_FILES_RE.search(rel) and "docs" not in grants:
        reasons.append(DOCS_MSG.format(rel=rel))
    if TEST_PATH_RE.search(rel) and not rel.startswith(".claude/") and "tests" not in grants:
        reasons.append(TESTS_MSG)
    if rel.rsplit("/", 1)[-1] == "package.json" and "packages" not in grants:
        path = root / rel
        current = path.read_text(encoding="utf-8", errors="replace") if path.is_file() else ""
        added = sorted(npm_dependencies(text_after(ti, current)) - npm_dependencies(current))
        if added:
            reasons.append(PACKAGES_MSG.format(what=", ".join(added)))
    return ("deny", reasons) if reasons else None


# ----------------------------------------------------------------------------- git

COMMIT_TYPES = r"(?:feat|fix|refactor|perf|build|ci|docs|chore|style|test|revert)"
BRANCH_NAME_RE = re.compile(COMMIT_TYPES + r"/[a-z0-9]+(?:-[a-z0-9]+)*|claude/.+")
SUBJECT_RE = re.compile(r"^" + COMMIT_TYPES + r"(?:\([\w.,&/+ -]+\))?!?: [a-z0-9`]")
GIT_SUBJECT_RE = re.compile(r"^(?:Merge\b|Revert\b|fixup!|squash!|amend!)")
HEREDOC_MSG_RE = re.compile(
    r"(?:-m|--message)[= ]\s*\"?\$\(\s*cat\s+<<-?\s*['\"]?(\w+)['\"]?[ \t]*\n(.*?)\n[ \t]*\1[ \t]*\n?\s*\)", re.S)
HERESTRING_MSG_RE = re.compile(r"(?:-m|--message)\s+@(['\"])\r?\n(.*?)\n\1@", re.S)
GIT_GLOBAL_WITH_VALUE = {"-c", "--git-dir", "--work-tree", "--namespace", "--exec-path"}
PUSH_VALUE_OPTS = {"-o", "--push-option", "--repo", "--receive-pack", "--exec"}
NEW_BRANCH_FLAGS = ("-b", "-B", "-c", "-C", "--create", "--orphan")


def first_line(text: str) -> str:
    return next((line.strip() for line in text.splitlines() if line.strip()), "")


def commit_subject(args: list, command: str, cwd: str) -> str | None:
    """The commit title, or None when it can't be told from the command."""
    match = HEREDOC_MSG_RE.search(command) or HERESTRING_MSG_RE.search(command)
    if match:
        return first_line(match.group(2))
    for i, arg in enumerate(args):
        following = args[i + 1] if i + 1 < len(args) else ""
        if arg in ("-F", "--file") or arg.startswith("--file="):
            name = arg.split("=", 1)[1] if "=" in arg else following
            try:
                return first_line(Path(cwd, name).read_text(encoding="utf-8", errors="replace"))
            except OSError:
                return None
        if arg.startswith("--message="):
            subject = arg.split("=", 1)[1]
        elif arg == "--message" or re.fullmatch(r"-[a-zA-Z]*m", arg):
            subject = following
        else:
            continue
        subject = first_line(subject)
        return None if subject.startswith("$(") else subject
    return None


def check_commit(args: list, command: str, cwd: str, deny: list, switched: bool) -> None:
    branch = lib.current_branch(cwd)
    has_history = bool(lib.git(cwd, "rev-parse", "--verify", "HEAD"))
    if branch in lib.PROTECTED_BRANCHES and has_history and not switched:
        deny.append(MAIN_COMMIT_MSG.format(branch=branch))
    subject = commit_subject(args, command, cwd)
    if subject and not GIT_SUBJECT_RE.match(subject) and not SUBJECT_RE.match(subject):
        deny.append(COMMIT_FORMAT_MSG.format(subject=subject[:100]))
    if any(is_secret_path(name) for name in lib.git(cwd, "diff", "--cached", "--name-only").splitlines()):
        deny.append(SECRET_COMMIT_MSG)
    diff = lib.git(cwd, "diff", "--cached", "-U0") + "\n" + lib.git(cwd, "diff", "-U0")
    kind = find_key("\n".join(line[1:] for line in diff.splitlines() if line.startswith("+")))
    if kind:
        deny.append(KEY_MSG.format(kind=kind))


def check_push(args: list, cwd: str, deny: list, ask: list) -> None:
    flags, positional, skip = [], [], False
    for arg in args:
        if skip:
            skip = False
        elif arg.startswith("-"):
            flags.append(arg)
            skip = arg in PUSH_VALUE_OPTS
        else:
            positional.append(arg)
    if "--dry-run" in flags or "-n" in flags:
        return
    if any(flag in ("--all", "--mirror", "--branches") for flag in flags):
        deny.append(PUSH_MAIN_MSG.format(target="every branch, `main` included"))
        return
    refspecs = [spec.lstrip("+") for spec in positional[1:]]
    if "--delete" in flags or "-d" in flags or any(spec.startswith(":") for spec in refspecs):
        ask.append("This push deletes a remote branch or tag.")
    branch = lib.current_branch(cwd)
    targets = [spec.rsplit(":", 1)[-1].replace("refs/heads/", "") for spec in refspecs]
    if not refspecs and "--tags" not in flags:
        targets = [branch]
    if any((branch if target in ("HEAD", "@") else target) in lib.PROTECTED_BRANCHES for target in targets):
        deny.append(PUSH_MAIN_MSG.format(target="`main`"))


def check_branch_name(name: str, deny: list) -> None:
    if len(name) > 50 or not BRANCH_NAME_RE.fullmatch(name):
        deny.append(BRANCH_NAME_MSG.format(name=name or "(none)"))


def value_after(args: list, flags: tuple) -> str:
    at = next(i for i, arg in enumerate(args) if arg in flags)
    return args[at + 1] if at + 1 < len(args) else ""


def check_git(rest: list, command: str, cwd: str, deny: list, ask: list, ctx: dict) -> None:
    i = 0
    while i < len(rest) and rest[i].startswith("-"):
        if rest[i] == "-C" and i + 1 < len(rest):
            cwd = os.path.join(cwd, rest[i + 1])
            i += 1
        elif rest[i] in GIT_GLOBAL_WITH_VALUE:
            i += 1
        i += 1
    if i >= len(rest):
        return
    sub, args = rest[i], rest[i + 1:]
    flags = [arg for arg in args if arg.startswith("-")]
    names = [arg for arg in args if not arg.startswith("-")]
    if sub in ("checkout", "switch") and any(flag in NEW_BRANCH_FLAGS for flag in flags):
        ctx["switched"] = True
        check_branch_name(value_after(args, NEW_BRANCH_FLAGS), deny)
    elif sub == "worktree" and args[:1] == ["add"] and any(flag in ("-b", "-B") for flag in flags):
        check_branch_name(value_after(args, ("-b", "-B")), deny)
    elif sub == "branch" and ("-D" in flags or ("--delete" in flags and "--force" in flags)):
        ask.append("`git branch -D` deletes a branch even if it isn't merged.")
    elif sub == "branch" and names and all(flag in ("-m", "-M", "--move") for flag in flags):
        new_name = names[-1] if flags else names[0]
        if new_name != "main":
            check_branch_name(new_name, deny)
    elif sub == "add":
        if "-f" in flags or "--force" in flags:
            ask.append("`git add --force` stages ignored files, which can include secrets.")
        if any(is_secret_path(name) for name in names):
            deny.append(SECRET_COMMIT_MSG)
    elif sub == "commit":
        check_commit(args, command, cwd, deny, ctx["switched"])
    elif sub == "push":
        check_push(args, cwd, deny, ask)
    elif sub == "reset" and "--hard" in flags:
        ask.append("`git reset --hard` throws away uncommitted work.")
    elif sub == "clean" and any(flag == "--force" or re.match(r"-[a-zA-Z]*f", flag) for flag in flags):
        ask.append("`git clean -f` deletes untracked files.")
    elif sub == "checkout" and ("--" in args or args == ["."]):
        ask.append("`git checkout -- <paths>` throws away uncommitted changes.")
    elif sub == "restore" and not any(flag in ("--staged", "-S") for flag in flags):
        ask.append("`git restore` throws away uncommitted changes.")
    elif sub == "stash" and args[:1] in (["drop"], ["clear"]):
        ask.append("`git stash " + args[0] + "` deletes stashed work.")


# ----------------------------------------------------------------------------- other commands

READ_VERBS = {"cat", "head", "tail", "less", "more", "bat", "type", "base64", "xxd", "od", "strings", "cp", "scp",
              "rsync", "curl", "zip", "tar", "7z", "grep", "rg", "awk", "sed", "get-content", "gc", "select-string",
              "copy-item"}
WRITE_VERBS = {"tee", "mv", "rm", "rmdir", "touch", "truncate", "ln", "unlink", "set-content", "add-content",
               "out-file", "new-item", "remove-item", "clear-content", "del", "ri", "move-item"}
DEST_ONLY_VERBS = {"cp", "rsync", "install", "copy-item", "copy"}
RM_VERBS = {"rm", "remove-item", "del", "erase", "rd", "rmdir", "ri"}
PYTHONS = {"python", "python3", "py"}
TEST_RUNNERS = {"vitest", "jest", "mocha", "ava", "pytest"}
JS_MANAGERS = {"npm", "pnpm", "yarn", "bun"}
ADD_COMMANDS = {
    "npm": {"install", "i", "add"}, "pnpm": {"add", "install", "i"}, "yarn": {"add"}, "bun": {"add", "install", "i"},
    "pip": {"install"}, "pip3": {"install"}, "uv": {"add"}, "poetry": {"add"}, "cargo": {"add", "install"},
}
MANAGER_VALUE_OPTS = {"--filter", "-F", "-C", "--dir", "--prefix", "--cwd", "--workspace"}
GENERATED_FOLDERS = {"node_modules", "dist", "build", "out", "coverage"}


def words_of(rest: list) -> list:
    """Arguments that are not options, nor the values of package-manager options."""
    words, skip = [], False
    for arg in rest:
        if skip:
            skip = False
        elif arg.startswith("-"):
            skip = arg in MANAGER_VALUE_OPTS
        else:
            words.append(arg)
    return words


def names_secret_file(arg: str, cwd: str) -> bool:
    """A secret-looking argument that names a real file or a glob, not search text like "\\.env"."""
    if not is_secret_path(arg):
        return False
    return any(char in arg for char in "*?[") or Path(cwd, os.path.expanduser(arg)).exists()


def runs_tests(name: str, rest: list) -> bool:
    if name in PYTHONS:
        return rest[:2] == ["-m", "pytest"]
    if name == "node":
        return "--test" in rest
    words = words_of(rest)
    if name in ("npx", "bunx", "uvx") and words:
        name, words = lib.verb(words[0]), words[1:]
    if name in JS_MANAGERS and words[:1] in (["run"], ["exec"], ["dlx"]):
        words = words[1:]
    first = words[0] if words else ""
    if name in JS_MANAGERS:
        return first in TEST_RUNNERS or re.match(r"test(?::|$)", first) is not None
    return name in TEST_RUNNERS or (name in ("playwright", "go", "cargo") and first == "test")


def added_packages(name: str, rest: list) -> list:
    if name in PYTHONS and rest[:2] == ["-m", "pip"]:
        name, rest = "pip", rest[2:]
    words = words_of(rest)
    if words[:1] == ["global"]:
        words = words[1:]
    if not words or words[0] not in ADD_COMMANDS.get(name, ()):
        return []
    if name.startswith("pip") and any(arg in ("-r", "-e", "--requirement", "--editable") for arg in rest):
        return []
    return words[1:]


def is_recursive(flags: list) -> bool:
    return any(flag == "--recursive" or (re.match(r"-[a-zA-Z]*[rR]", flag) and flag.lower() != "-force")
               for flag in flags)


def is_dangerous_delete(target: str, cwd: str, root: Path) -> bool:
    home = os.path.expanduser("~")
    target = target.replace("\\", "/").replace("${HOME}", home).replace("$HOME", home)
    target = home + target[1:] if target.startswith("~") else target
    if target in ("*", "./*", ".", "./", "..", "../", "/", "/*"):
        return True
    full = Path(os.path.normpath(os.path.join(cwd, target.rstrip("*").rstrip("/") or "/")))
    try:
        full = full.resolve()
    except OSError:
        pass
    if full in (root, Path(home)) or full in root.parents:
        return True
    return full.parent == root and full.is_dir() and full.name not in GENERATED_FOLDERS


def protect_owner_files(paths: list, cwd: str, root: Path, grants: set, deny: list) -> None:
    for path in paths:
        rel = lib.to_rel(root, path, cwd)
        if rel and STATE_RE.search(rel):
            deny.append(STATE_MSG)
        elif rel and OWNER_FILES_RE.search(rel) and "docs" not in grants:
            deny.append(DOCS_MSG.format(rel=rel))


def check_command(payload: dict, root: Path):
    command = (payload.get("tool_input") or {}).get("command") or ""
    if not command.strip():
        return None
    cwd = payload.get("cwd") or str(root)
    grants = lib.effective_grants(root, payload.get("session_id", ""))
    deny, ask, ctx = [], [], {"switched": False}
    if SCREEN_RE.search(command):
        deny.append(SCREEN_MSG)
    kind = find_key(command)
    if kind:
        deny.append(KEY_MSG.format(kind=kind))
    is_powershell = payload.get("tool_name") == "PowerShell"
    for seg in lib.segments(command.replace("\\", "/") if is_powershell else command):
        args, targets = lib.split_redirects(seg)
        protect_owner_files(targets, cwd, root, grants, deny)
        deny += [SECRET_MSG.format(rel=target) for target in targets if is_secret_path(target)]
        if not args:
            continue
        name, rest = lib.verb(args[0]), args[1:]
        flags = [arg for arg in rest if arg.startswith("-")]
        plain = [arg for arg in rest if not arg.startswith("-")]
        if name in ("cd", "pushd", "set-location"):
            if plain:
                cwd = os.path.normpath(os.path.join(cwd, os.path.expanduser(os.path.expandvars(plain[0]))))
            continue
        if name == "git":
            check_git(rest, command, cwd, deny, ask, ctx)
        if "tests" not in grants and runs_tests(name, rest):
            deny.append(TESTS_MSG)
        packages = [] if "packages" in grants else added_packages(name, rest)
        if packages:
            deny.append(PACKAGES_MSG.format(what=", ".join(packages)))
        if name in RM_VERBS and is_recursive(flags):
            deny += [RM_MSG.format(target=target) for target in plain if is_dangerous_delete(target, cwd, root)]
        if name in READ_VERBS and any(names_secret_file(arg, cwd) for arg in plain):
            deny.append(SECRET_CMD_MSG)
        if name in DEST_ONLY_VERBS:
            protect_owner_files(plain[-1:], cwd, root, grants, deny)
        elif name in WRITE_VERBS or (name == "sed" and any(flag.startswith("-i") for flag in flags)):
            protect_owner_files(plain, cwd, root, grants, deny)
    deny, ask = lib.dedupe(deny), lib.dedupe(ask)
    if deny:
        return "deny", deny + ["(This command would also need the owner's confirmation: " + a + ")" for a in ask]
    return ("ask", ask) if ask else None


# ----------------------------------------------------------------------------- entry point

def main() -> int:
    payload = lib.read_payload()
    if lib.guards_disabled():
        return 0
    root = lib.project_root()
    tool = payload.get("tool_name", "")
    if tool in ("Bash", "PowerShell"):
        result = check_command(payload, root)
    elif tool in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
        result = check_edit(payload, root)
    else:
        return 0
    if result:
        decision, reasons = result
        header = "Project guard:" if decision == "deny" else "Project guard (needs confirmation):"
        lib.pre_tool_decision(decision, header + "\n" + lib.bullets(reasons))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        sys.stderr.write("Guard error (the action was not checked): %r\n" % (exc,))
        sys.exit(1)
