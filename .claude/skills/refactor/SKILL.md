---
name: refactor
description: "Change structure without changing behaviour: record what it does now, remove before adding, small working steps, keep it only if the code gets smaller and easier to follow. Use for \"simplify X\" and \"refactor X\"."
argument-hint: "[the code to reshape]"
---

# Refactor without changing behaviour

The structure changes. What the app does doesn't. If you find a bug or a missing feature, report it and finish the structure first.

1. **Record what it does now.** Run the feature with the fake provider and keep the event log of that run. For the interface, write down the steps and what they show. This is the comparison for later.
2. **Name what is missing.** Most mess is one decision spread over many places: a table, a list of states, one shared reader. The new shape must remove branches or layers. Boring code that is already clear stays.
3. **Remove first.** Delete dead code, wrappers with one caller and double checks. Commit that alone.
4. **Move in small steps.** After each one, the app builds and the same run gives the same events. When a function changes, move every caller and delete the old one in the same change. Look for its name in settings, prompts and docs too.
5. **Compare with step 1:** the same events in the same order (times and ids differ), and the same screens. Saved runs from before still open.
6. **Keep it only if reading got easier.** Count lines (`git diff --stat`), layers and places that decide the same thing. If nothing went down, undo it.
7. **Commit** the removal, then the new shape. Run the deslop skill before each.

**Report:** what changed in the structure, how the comparison went, lines before and after, what you undid, follow-ups.
