# Git workflow

The folder may not be a git repository yet. Run `git init` only when the owner asks. Until then, nothing can be undone with git: look before you overwrite or delete.

- **`main` always works.** The first commit goes on `main`. After that, never commit or push to it; the guard blocks both. Open or merge a pull request only when the owner asks.
- **Branches are `<type>/<description>`:** a commit type from the list below, then lowercase words joined by hyphens, at most 50 characters. Examples: `feat/office-view`, `fix/tool-timeout`. One feature per branch.
- **Commit titles follow Conventional Commits:** `type(scope): description`.
  - **Types:** `feat`, `fix`, `refactor`, `perf`, `build`, `ci`, `docs`, `chore`, `style`, `revert`, and `test` only when the owner asked for tests.
  - **Scope:** the part of the app, when it helps: `feat(office): show who is waiting for approval`.
  - **Description:** imperative and lowercase, no full stop. The whole title stays under 72 characters.
- **Stage only the task's files.**
- **Never commit** secrets, `.env` files, build output, `node_modules/`, databases, event logs or agent output. Logs and output can hold the owner's business data.
- **Destructive commands** (`reset --hard`, `clean -f`, `branch -D`) need the owner's yes. The guard asks.
