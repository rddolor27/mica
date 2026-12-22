---
name: review
description: "Owner-run: senior-level review of the branch by the read-only reviewer."
argument-hint: "[base, default main]"
disable-model-invocation: true
context: fork
agent: reviewer
---

Review the changes on the current branch.

- **Base:** `$ARGUMENTS`. If empty, use `origin/main`, or `main` if there is no remote. If this isn't a git repository yet, review the files that were asked about and say that there was no diff.
- **Diff:** `git diff <base>...HEAD`, plus uncommitted changes (`git diff` and `git status --short`).
- **What was asked:** the matching file in `.claude/docs/requirements/`, the commit titles (`git log --oneline <base>..HEAD`), and `.claude/docs/PRODUCT.md`.

Check every item in your instructions, the rules in `.claude/rules/`, and the "Done when" list of each skill whose part of the harness changed. Report in the format your instructions define. Don't edit anything.
