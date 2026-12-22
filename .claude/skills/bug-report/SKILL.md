---
name: bug-report
description: "Write a bug report others can follow in .claude/docs/qa/bugs.md: steps, expected and actual, evidence from the event log, how often, severity. Use when a bug is found and not fixed right away."
---

# Report a bug

1. **Check that it's new:** search `.claude/docs/qa/bugs.md`.
2. **Make it happen again.** Find the shortest steps. If a model is involved, run it at least three times and count, because the same input can give different results. Try the fake provider: if the bug happens there too, it is our code and not the model.
3. **Write it** at the end of `.claude/docs/qa/bugs.md` with the next free number. Create the file with a `# Bugs` heading if it's missing.

   ```markdown
   ## BUG-007 · Stop leaves the web search running (major)
   - **Status:** open
   - **Version:** commit abc1234 on feat/stop-button · Windows 10
   - **Model:** <provider and model id, or "fake provider">
   - **Steps:**
     1. Start a research task.
     2. Press Stop while the search is running.
   - **Expected:** the search ends and the run closes.
   - **Actual:** the search goes on, and its result arrives after `run.ended`.
   - **How often:** 3 of 3
   - **Evidence:** run <id>, events 41 to 47
   - **Suspected cause:** optional, marked "inferred"
   ```
4. **Severity:**
   - **blocker:** lost data, a leaked key, an outside action nobody approved, money spent past a limit, or the app doesn't start;
   - **major:** a feature gives a wrong result or gets stuck;
   - **minor:** it works another way; small interface problems;
   - **cosmetic:** looks and text only.
5. **One problem per report,** with the exact error text. Leave out keys, private documents and names.
6. **A GitHub issue only when the owner wants one.**
7. **When it's fixed:** set `Status: fixed in <commit>` and add the check that showed it.
