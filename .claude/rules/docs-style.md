---
paths:
  - ".claude/**/*.md"
  - "**/README.md"
---

# Writing docs

- **Plain, short sentences** for a reader who isn't a native English speaker. The unslop skill has the details.
- **One name per thing,** the same everywhere: owner, orchestrator, role, agent, task, run, turn, tool call, event, deliverable, office.
- **Decided, proposed or open:** say which. Only `PRODUCT.md` records what the owner decided.
- **Date the facts that change,** such as prices, model names, limits and licences, and link the source.
- **Working notes:**
  - `.claude/docs/requirements/<feature>.md`: the owner's answers and the acceptance criteria;
  - `.claude/docs/qa/bugs.md`: bug reports;
  - `.claude/docs/adr/NNNN-title.md`: technical decisions, which the owner accepts or rejects.
