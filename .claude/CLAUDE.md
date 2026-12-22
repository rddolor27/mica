# Agent harness: notes for Claude

We are building our own app where AI agents work as a small company. The user is the overseer. A main orchestrator (a strong cloud model) hands work to business roles such as business analyst and QA, and an office view shows every agent at work. The first work type is business work: research, requirements, reports and planning. It runs on the owner's Windows PC, for one user, with API keys for cloud models and local models for simple jobs.

**The first version runs with a fake model.** Start it with `npm start` (see `README.md`). What is decided and what is still open: `.claude/docs/PRODUCT.md`. Never treat an open question or a Proposed decision as settled.

In this folder, "the owner" is the user of this session. "Agent" and "role" mean the agents inside our app; "helper agents" are Claude Code's own, in `.claude/agents/`.

## Rules and what enforces them

| Rule | Enforced by |
|---|---|
| API keys and other secrets never appear in code, docs, logs, commands or the chat | guard (secret files, real key shapes, staged diffs); `permissions.deny` (reading `.env` files); judgment (the rest) |
| No tests unless the owner asks | guard; `#allow-tests` unlocks |
| No new dependency without the owner | guard for npm, pnpm, yarn, bun, pip, uv, poetry and cargo; judgment for others; `#allow-packages` unlocks |
| `.claude/` and the product docs belong to the owner. Notes in `docs/requirements/`, `docs/qa/` and `docs/adr/` are open | guard; `#allow-docs` unlocks |
| Work on a branch; never commit or push to `main` | guard |
| Branches are `<type>/<description>`; commit titles are Conventional Commits | guard |
| Destructive git commands need the owner's yes | guard asks |
| Never capture the owner's screen | guard |
| Build only what was asked; report the rest as follow-ups | judgment (`scope` rule) |
| The main session writes the code; helper agents only check or search | judgment (`agent-models` rule) |
| Reviews only when the owner asks | the review skill can't start itself; judgment |
| No comments in code: names and small functions say it | judgment; deslop skill |
| Model ids, prices and API details come from current official docs, never from memory | judgment; add-provider skill |
| Code or art borrowed from another project keeps its licence and is recorded | judgment; borrow-code skill |

The guard is `.claude/hooks/pre_tool_use.py`. A rule enforced only by judgment fails silently when skipped. When the owner corrects the same thing twice, run the correct skill.

## How to work

- **Before building a part of the harness, load its skill.** The table in `.claude/README.md` maps parts to skills.
- **New feature:** requirements skill, then build, then deslop and verify. An idea that isn't in `PRODUCT.md` gets a scope-check first.
- **A choice that is expensive to undo** gets a decision record (decision-record skill). The owner accepts it.
- **Say what you couldn't check.** Never claim a check you didn't run.
- **Keep reports short and plain.** The owner is not a native English speaker (unslop skill).

## Where things are

| What | Where |
|---|---|
| Decisions and open questions | `.claude/docs/PRODUCT.md` |
| T3 Code, Paperclip, Pixel Agents, OpenCode: what to borrow, licences | `.claude/docs/REFERENCES.md` |
| Technical decisions | `.claude/docs/adr/` |
| How this folder works, grants, the skill map | `.claude/README.md` |
