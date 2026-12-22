---
name: deslop
description: "Clean a diff before each commit: comments, guards for states that can't happen, one-caller wrappers, dead code, copy-pasted blocks, vague names, unrelated edits. Use before every commit and for \"deslop it\"."
argument-hint: "[base, default the point where the branch left main]"
---

# Deslop a diff

The owner reviews every diff next to a full-time job. Each line that doesn't need to be there costs review time and hides the next bug.

1. **Read the diff:** `git diff $(git merge-base HEAD main)` plus uncommitted changes, or the base in `$ARGUMENTS`. Before the first commit, read the files you changed.
2. **Go through every part and remove:**
   - **Comments.** The owner allows none in code, except licence notices. Put what it would say into a clearer name or a smaller function.
   - **Guards for states that can't happen.** Check at the edges: model output, provider answers, tool input, files, the network. Trust our own types after that. Never remove a check on something a model wrote.
   - **Layers that only pass things on:** a wrapper with one caller, an interface with one implementation.
   - **Dead code:** unused functions, options, imports, debug output, old paths kept "just in case".
   - **The same decision in several places.** Put it in one function or one data entry.
   - **Copy-pasted blocks** that differ by a name or a number.
   - **Hard-coded settings:** model ids, prices, limits and prompts belong in data files.
   - **Provider names** outside the provider's adapter.
   - **Vague names:** `handle`, `process`, `data`, `manager`. Say what it does and to what.
   - **Swallowed errors:** a catch that logs and goes on as if it worked.
   - **Edits outside the task:** formatting, renames, reordering.
3. **Look for private things:** keys, real documents, names, and paths from the owner's computer.
4. **Run your earlier check again.**
5. **Report** what you removed, one line per kind.
