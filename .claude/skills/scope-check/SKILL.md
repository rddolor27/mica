---
name: scope-check
description: "Place a new idea before anyone builds it: already decided or built? now, later or never; size, running cost, and the simplest version. Use when the owner says \"what if we also…\" or a task starts to grow."
argument-hint: "<the idea>"
---

# Scope check

An app like this can grow without end. Each idea gets a place and a price before work starts.

1. **Is it already there?** Search `.claude/docs/PRODUCT.md`, `.claude/docs/requirements/`, `.claude/docs/adr/` and the code.
2. **Does it fit what was decided?** One user, API keys, business work first, cloud leads. If it goes against a decision, say which one.
3. **What does it need first?** The office needs the event log. Sending email needs approvals. Name what is missing.
4. **Does a reference project have it?** See `.claude/docs/REFERENCES.md`. Seeing it there may settle whether it's worth it.
5. **Price it:**
   - **Size:** S fits in the current feature; M is a feature of its own; L is several features.
   - **Running cost:** API money, local model time, a new dependency, something to maintain.
6. **Find the smallest version** that would show whether the idea is good.
7. **Recommend, in one line:** do it now, do it after X, keep it as a note, or drop it.

```
Idea: <one line>
Already there: <where> | no
Fits the decisions: yes | conflicts with decision <n>
Needs first: <what> | nothing
Size: S | M | L · Running cost: <what>
Smallest version: <one line>
Recommendation: after the event log, because the office has nothing true to show before it
```

The check changes nothing and starts no work. The owner decides.
