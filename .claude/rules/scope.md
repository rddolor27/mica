# Scope: do the task in front of you

- **One feature at a time,** small enough for the owner to review next to a full-time job. If a request needs several, build the first and list the rest.
- **No "while I'm here" work:** no refactors, renames, reformatting or upgrades outside the task. Fix another bug only if it blocks the task; otherwise report it.
- **Single user, on the owner's PC.** Accounts, teams, billing, hosting and sharing are out until `.claude/docs/PRODUCT.md` says otherwise.
- **Business work first.** Coding agents, git worktrees and diff views come later.
- **Build the real thing in small steps.** A thin version that runs end to end beats a wide one with fake parts. Don't add a setting, a plugin system or a second implementation before something needs it.
- **Decide or ask:** when `PRODUCT.md` is silent, pick the simplest option that fits and list it under Decisions. Ask when the answer changes what gets built, costs money, or is one of the open questions.
- **Owner files:** `.claude/` and the product docs change only when the owner asks in this session. Notes in `.claude/docs/requirements/`, `.claude/docs/qa/` and `.claude/docs/adr/` are always allowed.
- **Never without the owner:** push to or merge into `main`, publish anything, add a dependency, install a program, download a model, or run something that spends API money beyond a short check.
- **Blocked by the guard?** Follow its message; don't work around it. If the rule seems wrong, tell the owner.
