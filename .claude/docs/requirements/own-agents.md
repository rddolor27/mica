# Your own agents: requirements

Status: the owner answered questions 1 to 3 on 24 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The owner creates agents for the team, each with its own role, "so we can have many roles". An agent works in every project, or only in one.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | What does "locally" mean? | The agent works only in one project. "Globally" means in every project | Owner |
| 2 | What may an own agent do? | What its role says. There can be many roles | Owner |
| 3 | How does the owner create one? | With a short form in Settings: name, what it does, how it should work, model, and where it works | Owner |
| 4 | What does it deliver? | One document for each task, like the Writer. QA checks it. Mica has no other kind of result yet | Assumed |
| 5 | May it look things up on the web? | Yes, when the owner turns it on and its model can search. At most five searches for each task | Assumed |
| 6 | Who gives it work? | The orchestrator, when it plans. It reads what each agent does and chooses the best one. The owner approves the plan | Assumed |
| 7 | Can one agent do several tasks at once? | Yes, up to three. The office then shows it several times, with a number, like the writers | Assumed |
| 8 | What happens to old work when an agent is renamed or removed? | Finished work keeps the old name. Open work that needs the agent pauses and says why | Assumed |
| 9 | Does QA know the role of the agent? | Yes, since 27 December 2026. QA gets what the agent does and how the owner wants it to work, so it accepts a part that the role asks for. What the approved requirements leave out stays out | Assumed |

## Rules for names

- At most 40 characters: letters, numbers, spaces and `& ' . -`. It can't end with a hyphen and a number, because the app numbers the copies in that way.
- Not the name of a standard agent.
- Two agents that can meet in one project need different names. Two projects may each have their own "Researcher".

## Acceptance criteria

- [x] Settings has "Your agents". The owner can add, change and remove agents there, and nothing changes until Save.
- [x] A wrong or missing field is marked in red, with what to do.
- [x] An agent for every project can get a task in each project. An agent for one project never shows up in another one.
- [x] The plan names the agent for a task. When the work starts, the agent gets a desk, a face of its own, and does the task.
- [x] With web search on, its questions and sources show in the conversation under its name, and QA sees the same sources.
- [x] When a plan asks for a role that nobody has, the owner can choose an own agent for that task.
- [x] An idea whose agent was removed pauses with a clear message, and goes on after the agent is created again.
- [x] Settings that were saved before this change still work, and so do old ideas.

Checked on 24 December 2026 with the fake model, and once with Granite on this PC. On 27 December 2026 Claude Haiku worked as three own agents of one team: see `ready-teams.md`.

## Out of scope

Agents that send email, write code, use other programs or buy things. Mica has no tools for that yet. Sharing agents with other people, and importing them from a file.

## Follow-ups for the owner

- An older version of the app can't read settings with own agents. It then uses its standard settings until you save again.
