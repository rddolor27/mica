---
name: decision-record
description: "Propose a technical decision record (ADR) in .claude/docs/adr/ for a choice that is expensive to undo: language, framework, database, event format, provider interface, security model."
---

# Record a technical decision

Small local choices go under "Decisions" in your report. Write a record when the choice:
- shapes more than one part of the app;
- fixes a data format, such as events or task records;
- adds a main dependency;
- or would be expensive to undo.

1. **File:** `.claude/docs/adr/NNNN-short-title.md`. `ls .claude/docs/adr` gives the next number.
2. **Check the facts** each option depends on, in current docs, and note the date.
3. **Template:**

   ```markdown
   # ADR 0002: Where events are stored

   | | |
   |---|---|
   | **Status** | Proposed (2026-12-23) |
   | **Decided by** | the owner, when accepted |

   ## Context
   What has to be decided, and why now.

   ## Options
   1. **<Option>:** what it gives, what it costs.
   2. **<Option>:** …

   ## Decision
   The proposed option, and why it is the simplest one that fits.

   ## Consequences
   What gets easier, what gets harder, how we would undo it.
   ```

   Keep the Status row in this form: the session start lists every record that is still Proposed.
4. **Status:** Proposed, then Accepted, Rejected, or Superseded by NNNN. Only the owner accepts. Until then, build on it only if it's cheap to undo; otherwise ask first.
5. **Explain it to the owner in plain words** in your report: the choice, your suggestion, and what it means for them.
