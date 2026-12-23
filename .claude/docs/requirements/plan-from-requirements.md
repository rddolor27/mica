# A plan from approved requirements: requirements

Status: the owner asked for it on 23 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The orchestrator turns approved requirements into a plan that the owner can read in a minute: which tasks, who does each one, and what each one delivers. The owner approves it or says what should change.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Who makes the plan? | The orchestrator. It gets its own model in Settings | Owner (decisions 2 and 8 in `PRODUCT.md`) |
| 2 | When does planning start? | Only after the requirements are approved, when the owner presses "Make a plan". It can cost money, so it doesn't start by itself | Assumed |
| 3 | Who approves the plan? | The owner | Owner (decision 8) |
| 4 | What if nobody on the team can do a task? | The plan names a new role or gives the task to the owner. It never gives a role work that it can't do | Assumed |
| 5 | Does QA check the plan? | No. Code checks that every requirement has a task and that no tasks wait for each other in a circle. The owner checks the rest | Assumed |
| 6 | What happens after the approval? | The plan is saved. Carrying it out is the next part to build | Assumed |
| 7 | Does the plan show time or cost? | No. Nobody has measured them yet, so a number would be a guess | Assumed |

## What is in the plan

| Part | Content |
|---|---|
| How the work goes | Two or three sentences |
| Tasks | For each one: who does it, what it delivers, done when, which requirements it is for, and which tasks come first |
| Not on the team yet | The new roles that the plan needs |
| Risks | What can go wrong, and what the owner can do now |

## Acceptance criteria

Checked with the fake model on 23 December 2026: the points with a mark. The last one needs a real model and a key.

- [x] "Make a plan" appears only when the requirements are approved.
- [x] The office shows the orchestrator reading, thinking, writing and "needs you".
- [x] Every requirement is in at least one task. A plan that forgets one is refused with its number.
- [x] A plan where tasks wait for each other in a circle is refused.
- [x] The owner can say what should change and gets a new version. The old version can't be approved anymore.
- [x] Stop, Continue and a restart work during planning, and the requirements stay approved.
- [x] Requirements that were approved before this change can get a plan too.
- [ ] A real model makes a useful plan for a real idea.

## Out of scope

Carrying out the plan, adding the new roles, changing requirements after the approval, and changing the plan by hand.
