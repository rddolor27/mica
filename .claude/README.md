# `.claude/`: how Claude Code works in this project

**Rules** say what to do. **Hooks** check what Claude actually does. **Skills** are step-by-step guides that load when a task needs them. Three **helper agents** check or search. The rule table, with what enforces each rule, is in `.claude/CLAUDE.md`.

```
.claude/
├── CLAUDE.md        always loaded: what the project is, the rule table
├── settings.json    hooks, permissions, the pstack plugin
├── docs/            PRODUCT.md, REFERENCES.md, adr/ (and requirements/, qa/ once there are notes)
├── rules/           short instructions; most always load
├── skills/          guides for building the harness and for the workflow
├── agents/          reviewer, verifier, researcher
├── hooks/           the guard (Python 3.8+, standard library only)
└── state/           grants per session; git-ignored
```

The hooks need Python 3.8+ and a POSIX shell (Git Bash on Windows). Without Python, the guard is off and says so.

## Which skill for which part

| Part of the harness | Skill |
|---|---|
| The loop that runs one agent | `agent-loop` |
| Cloud models: Claude, DeepSeek, Gemini, others | `add-provider` |
| Models on your own GPU | `local-models` |
| Something an agent can do | `add-tool` |
| Tools from an MCP server | `add-mcp-server` |
| A new role in the company | `add-agent-role` |
| Instructions for a role | `agent-prompts` |
| The orchestrator, delegation, QA loops | `orchestration` |
| Long runs, memory, caching | `context-management` |
| The event log | `agent-events` |
| The office | `office-view` |
| Approvals, sandboxing, prompt injection | `permissions-and-sandbox` |
| Spending limits | `budgets-and-cost` |
| Measuring quality (only when you ask) | `agent-evals` |
| A run that went wrong | `debug-agent-run` |
| Reusing code or art from another project | `borrow-code` |

| Workflow | Skill |
|---|---|
| Decide what to build | `requirements` · `scope-check` · `decision-record` |
| Change code well | `refactor` · `deslop` · `verify` |
| Quality over time | `bug-report` · `correct` · `unslop` |
| Review the branch (you start it) | `/review` |

## What the guard denies

| Rule | Examples | You unlock it with |
|---|---|---|
| Secret files | writing `.env`, keys and keystores; reading, copying or committing them. `.env.example` is fine | — |
| API keys in text | a real-looking Anthropic, OpenAI, OpenRouter, DeepSeek, Google, Groq, xAI, Hugging Face, GitHub or AWS key in a file, a command or a commit. Placeholders pass | — |
| Tests only when asked | test files and folders, `vitest`, `pytest`, `pnpm test` | `#allow-tests` |
| Dependencies need approval | `pnpm add`, `pip install`, a new entry in `package.json` | `#allow-packages` |
| Owner files | `.claude/` and the product docs | `#allow-docs` |
| `main` is protected | commits on `main` after the first one, pushes to `main` | — |
| Names | branches not `<type>/<description>`; commit titles not `type: description` | — |
| Big deletes | `rm -r` of the project, a top-level folder or your home folder | — |
| Screen capture | commands or scripts that photograph the desktop | — |

**It asks you first** before `git reset --hard`, `git clean -f`, `git checkout -- <paths>`, `git restore`, `git stash drop`, `git branch -D`, `git add --force` and deleting a remote branch.

The guard reads commands as text, so it catches mistakes, not a determined attacker. A script can still do what a command may not.

## Grants

A grant lasts for one session. Only messages you type reach the grant hook, so Claude can't grant itself anything.

| Grant | Type | Or say, for example |
|---|---|---|
| tests | `#allow-tests` | "write unit tests for the loop" |
| packages | `#allow-packages` | "add the zod library" |
| docs | `#allow-docs` | "update the product doc", "fix the hook" |

`#revoke` clears every grant. "Don't write tests" and "tests later" are understood. Standing switches go in `.claude/settings.local.json` under `env`: `HARNESS_ALLOW_TESTS`, `HARNESS_ALLOW_PACKAGES` or `HARNESS_ALLOW_DOCS` set to `1`, `HARNESS_GUARDS=off` (emergency only), and `HARNESS_PYTHON`.

## Helper agents

| Agent | Model | Use it for |
|---|---|---|
| `reviewer` | Opus, max effort | A read-only review of the branch, only when you ask (`/review`) |
| `verifier` | Sonnet | Running a finished change and reporting what is broken |
| `researcher` | Sonnet | One question that needs many files, docs or web pages |

## pstack

The **pstack** plugin (from the `cursor-plugins` marketplace) stays enabled in `settings.json`. Where it and these rules differ, these rules win. Its skill descriptions cost tokens in every session; `claude plugin disable pstack@cursor-plugins --scope project` turns it off.

## Changing this folder

Claude edits it only after `#allow-docs` or a plain request. Changes to `settings.json` and the hooks apply at once, in running sessions too. Keep guard rules precise: a false block costs more than it saves.
