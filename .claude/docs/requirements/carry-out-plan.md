# The team carries out the plan: requirements

Status: the owner answered question 3 on 23 December 2026 and did not object to the suggestions for the others. The answers marked "assumed" need the owner's yes.

## Goal

After the owner approves a plan, the team does the work. Each task ends in a document. QA checks each document, and the owner approves all of them at the end.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Who writes the documents? | A new role, the Writer. The business analyst's job ends with the approved requirements | Assumed |
| 2 | What if a plan needs a role that we don't have? | The owner chooses for each such task before the start: the Writer, the owner, or leave it out | Assumed |
| 3 | How many agents work at once? | It depends on the work | Owner |
| 4 | What is the most that one idea may cost? | $2, as now. The work pauses there and the owner can raise it | Assumed |

## How the number of agents is chosen

- Code counts how many tasks can run side by side in the plan. That many writers join, at most three.
- One QA joins for every two writers, at most two.
- The most for each role is `maxAtOnce` in `roles/team.json`.
- Tasks that need the result of another task wait for it.
- A model on this computer does one job at a time, also across ideas. The other agents wait, and waiting does not use their time limit.
- The number is fixed when the work starts and is saved with it.

## Acceptance criteria

- [x] "Start the work" appears when the plan is approved. It says how many writers and QA agents join.
- [x] A plan with tasks that don't need each other shows several writers working at the same moment. A plan where each task needs the one before shows one writer.
- [x] The office has a desk for each agent in the work, and each desk shows what that agent does now.
- [x] A task starts only when every task it waits for is finished or left out.
- [x] QA checks each document. A document with problems goes back at most twice, then the owner decides.
- [x] The owner gets their own tasks when the agents can do nothing more without them.
- [x] The owner approves all documents together, or names one document and says what should change.
- [x] When one agent fails, the others finish their step. Then the idea pauses and says which task failed. The owner can try again or leave that task out.
- [x] Stop ends every agent within seconds. After a restart, finished documents stay, and Continue starts only what was not finished.
- [x] Agents that work side by side never pass the spending limit together.
- [x] Ideas that were saved before this change still open, and an approved plan can be started.
- [ ] A real model writes useful documents for a real idea. Not checked with a cloud model, because there is no API key yet. Granite 4.2 3B on this computer goes through every step, but it made up sources as the Writer and missed them as QA, so it is too weak for both.

## Out of scope

Web search for the Writer, files such as Word or PDF, changing the plan during the work, agents that talk to each other, and doing an owner's task while the agents work.

## Follow-ups for the owner

- `PRODUCT.md` says that the first job needs three roles. The Writer is a fourth role, for the next job.
- An older version of the app can't open ideas that have started work. Keep a copy of `data` before you go back to an older version.
