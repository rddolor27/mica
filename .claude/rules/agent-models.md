# Helper agents: who does what

This is about Claude Code's own helpers, not the agents inside our app.

- **The main session builds.** It writes the code and notes itself, runs the checks and commits. It hands code to an agent only when the owner asks for that.
- **Three helpers, none of them writes code:**

  | Agent | Model | Effort | Use it for |
  |---|---|---|---|
  | `reviewer` | Opus | max | A review of the branch, only when the owner asks |
  | `verifier` | Sonnet | default | Running a finished change and reporting what is broken |
  | `researcher` | Sonnet | default | One question that needs a sweep of many files, docs or web pages |

  Model and effort live in each agent's frontmatter; keep them in line with this table.
- **At most two helpers at once.** A helper sees only its prompt: give it the goal, the files, and what you already ruled out. It reports as text.
- **Reviews only when the owner asks.** Never add a review step on your own.
