# Ready teams, and who reports to whom: requirements

Status: on 27 December 2026 the owner asked to "preload agents and teams and structure" and left the "how" to us. The answers marked "assumed" need the owner's yes.

## Goal

Mica comes with agents that are ready to work. They are grouped in teams, and every agent reports to somebody. The owner adds a team with one press and doesn't have to write roles.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Does Mica get ready agents, teams and a structure? | Yes | Owner |
| 2 | Who reports to whom? | The orchestrator reports to the owner. The business analyst, the Writer, QA, the team leads and agents without a team report to the orchestrator. The members of a team report to their lead | Assumed |
| 3 | What does that change in the work? | When a team has two or more tasks in a plan, its lead gets a task too. That task waits for the others, and the lead makes one document out of theirs. The app doesn't save a first plan without it. When the owner corrects the plan, the owner's words count, so then a plan may leave the lead out | Assumed |
| 4 | Which teams? | Marketing, Operations and Research. Each has a lead and two members | Assumed |
| 5 | Do they join by themselves? | No. The owner adds a team in Settings, for every project or for one. A team makes a plan longer, and the task of the lead costs extra model calls | Assumed |
| 6 | Can the owner change them? | Yes. After that they are own agents like all others. The owner can also add agents to a team and remove them. A team always keeps its lead | Assumed |
| 7 | Which model do they use? | The one that the Writer uses at that moment. Each agent can get another one | Assumed |

## Acceptance criteria

Checked on 27 December 2026 with the fake model. A real model has not worked with a team yet.

- [x] Settings, "Your agents", offers three ready teams and says who is in them. One press adds a team, and nothing changes until Save.
- [x] A team is one group: the lead first, the members below. One choice sets where the whole team works.
- [x] The owner can change every agent of a team, add one, remove a member and remove the team. The lead can't be removed alone.
- [x] The Team panel on the main page shows the members under their lead.
- [x] A plan gives tasks to the members, and a task to the lead that waits for them. The document of the lead builds on theirs.
- [x] A plan that forgets the lead goes back to the orchestrator with the reason.
- [x] In the office, the card of an agent says its team and who it reports to.
- [x] A team for one project never shows up in another one.
- [x] Settings and ideas from before this change still work.

## Out of scope

A new team from an empty form, moving an agent from one team to another, teams inside teams, and a lead that hands out tasks itself. The orchestrator plans, and the owner approves the plan.

## Follow-ups for the owner

- `PRODUCT.md`: decision 17 only knows single agents. If you agree with this note, it needs a line about teams and leads.
- An older version of the app can't read settings with teams. It then uses its standard settings until you save again.
