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
| 8 | What if a first plan uses none of the owner's agents? | The app sends it back once, and the orchestrator looks again. When it still finds nobody who fits, its next plan is saved. This costs one more model call. It counts for every own agent, also for one without a team | Assumed |
| 9 | Which decisions of the owner does an agent get? | Every decision that its task builds on, also when another task stands in between. So the lead doesn't ask the owner again. It counts for every agent | Assumed |

## Acceptance criteria

Checked on 27 December 2026 in the running app with the fake model. The next section says what real models did.

- [x] Settings, "Your agents", offers three ready teams and says who is in them. One press adds a team, and nothing changes until Save.
- [x] A team is one group: the lead first, the members below. One choice sets where the whole team works.
- [x] The owner can change every agent of a team, add one, remove a member and remove the team. The lead can't be removed alone.
- [x] The Team panel on the main page shows the members under their lead.
- [x] A plan gives tasks to the members, and a task to the lead that waits for them. The document of the lead builds on theirs.
- [x] A plan that forgets the lead goes back to the orchestrator with the reason.
- [x] A first plan that uses none of the owner's agents goes back once. The next plan is saved, also when it still uses none of them.
- [x] In the office, the card of an agent says its team and who it reports to.
- [x] A team for one project never shows up in another one.
- [x] Settings and ideas from before this change still work.

## With real models

On 27 December 2026 Claude Haiku and Claude Sonnet worked through Claude Code, without API money. They had one idea for a made-up barber shop, and the Operations team.

- **Planning:** Haiku left the team out in two of four first plans. A new wording in the instructions made no clear difference, so answer 8 was built. With it, Haiku used the team and its lead in two of two repeats. Sonnet used the team at once but forgot the task of the lead. The app sent the plan back, and the next one was right.
- **Working:** with Haiku in every role, the team finished its plan in 8 minutes and 8 model calls. QA passed the documents of both members at the first check.
- **The lead:** it kept the finished texts and the numbers of its team. But it asked the owner to confirm a fee that the owner had already decided, and QA sent back a part that the role of the lead asks for. So answer 9 was built, and QA now gets the role of an own agent. After that, the lead asked nothing again in four of four repeats. With the final instructions, QA passed its document at the first check in two of two.
- **A sentence that did harm:** "follow what the owner wrote" when two documents don't agree. With it, Haiku once put the $15 fee into the table of lost income, where $30 was right. QA found it. The sentence is out again.
- **Weak point:** Haiku doesn't always do everything that the role asks for. In one of the last two repeats, the lead left out the steps and the check after two weeks.

- **With an app and a skill:** checked when skills and apps came together with the teams. The Marketing team had a made-up flower shop and a small app with made-up sales. At first, the rule about apps was only for the Writer. So in three of three plans, Haiku told the owner to look up a number that the team could get from the app. Now the rule counts for every agent that writes. After that, it happened in none of four plans by Haiku and not in one by Sonnet. In the work, both members used the app and copied the number correctly. The Copywriter and the lead opened the skill by themselves. QA passed the posts at the first check and the email at the third. The run ended after 20 model calls, before QA had checked the second version of the lead's document.

Not checked with a real model: the Research team, a team that searches the web, and a model with an API key.

## Out of scope

A new team from an empty form, moving an agent from one team to another, teams inside teams, and a lead that hands out tasks itself. The orchestrator plans, and the owner approves the plan.

## Follow-ups for the owner

- `PRODUCT.md`: decision 17 only knows single agents. If you agree with this note, it needs a line about teams and leads.
- An older version of the app can't read settings with teams. It then uses its standard settings until you save again.
