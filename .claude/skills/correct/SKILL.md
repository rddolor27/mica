---
name: correct
description: "Make a mistake that keeps coming back impossible: find the kind of mistake, fix it at the highest level that works (structure, types, a guard, prose last), prove the check catches the real one. Use for /correct and whenever the owner corrects the same thing twice."
argument-hint: "[the mistake, or empty to search the history]"
---

# Correct a repeated mistake

A correction in the chat helps one session. Change the project so the next session can't make the mistake. Assume the next session sees only the files it opens, copies the nearest example and takes the shortest path.

## 1. Find the kind

Use `$ARGUMENTS`, or look at `fix` commits and reverts (`git log main --format=%s`), the owner's corrections, `.claude/docs/qa/bugs.md`, and guard messages that keep appearing. It counts once it has happened twice.

## 2. Fix it at the highest level that works

1. **Structure:** one owner for each piece of state, one supported way for each job. Delete the old way that people copy.
2. **Types and schemas:** make the wrong state impossible to write.
3. **A guard or a check** whose message names the fix: `.claude/hooks/pre_tool_use.py` for commands and edits, or the project's own build and lint step for code. Keep it precise, because a false block costs more than it saves.
4. **Visible behaviour:** an event or a warning in the app that shows the mistake at once.
5. **A rule in prose, last,** only for a judgment call. Nothing fails when someone skips it.

If an agent in our app repeats the mistake, and not Claude Code, use the debug-agent-run skill. The same order holds there: code, tool, task, and the prompt last.

No tests unless the owner asks (`.claude/rules/testing-policy.md`). Changing `.claude/` needs the owner's request.

## 3. Prove it

Show the new check failing on the real past mistake, such as a sample input for the guard. Then show it passing on correct work.

## 4. Record it

Add or change the row in the rule table in `.claude/CLAUDE.md`: the rule and what enforces it. Remove a row once its mistake can't happen.

**Reply:** each kind with its evidence, the level you chose, why a higher level didn't work, and the proof.
