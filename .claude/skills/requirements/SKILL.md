---
name: requirements
description: "Confirm what to build before building a feature: find the open questions, get the owner's answers, write acceptance criteria in .claude/docs/requirements/. Use at the start of any feature that isn't fully described."
argument-hint: "<feature>"
---

# Confirm requirements

The product manager's job: make sure we build the right thing.

1. **Read what is known:** `.claude/docs/PRODUCT.md`, the decision records in `.claude/docs/adr/`, any earlier file in `.claude/docs/requirements/`, and the skill for the part of the harness this touches.
2. **Find the gaps:**
   - **The owner's view:** what they see, decide and get back.
   - **The agents:** which roles, what they receive, what they deliver.
   - **Limits and money:** what stops it, what it may cost.
   - **Permissions:** what happens alone, what needs a yes.
   - **When things go wrong:** Stop, a refusal, no connection, a restart in the middle.
   - **Data:** what is saved, for how long, what is private.
   - **Borders:** what is left for later.
3. **Ask only what changes the build.** At most four questions per round. Each one says why it matters and offers 2 to 4 options, with the recommended one first. Don't ask what the docs answer, or details that are ours to decide.
4. **Get the answers** with the AskUserQuestion tool, or in the chat. If the owner is away, use the recommended option for small things and mark it "assumed". Wait for an answer when a wrong guess would mean building it again.
5. **Record it** in `.claude/docs/requirements/<feature>.md`:

   ```markdown
   # <Feature>: requirements
   Status: confirmed by the owner, <date> | assumed defaults, confirm before merge

   | # | Question | Answer | Decided by |
   |---|---|---|---|
   | 1 | Can two researchers run at once? | Yes, up to three | Owner |

   Acceptance criteria:
   - [ ] While a task waits for approval, its character shows "needs you" and the other tasks go on.

   Out of scope: …
   Follow-ups for the owner: answers that change PRODUCT.md
   ```

   Write each criterion as something the owner can see happen.
6. **Hand over:** the main session builds to the criteria. The verify skill checks them.
7. **Product decisions stay with the owner.** If an answer changes `PRODUCT.md`, list it. Edit that file only when the owner asks.
