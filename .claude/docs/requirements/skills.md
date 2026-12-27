# Skills: requirements

Status: the owner asked for it on 26 December 2026: the harness should be able to do all things, and it should be easy to have skills. The answers marked "assumed" need the owner's yes.

## Goal

The owner explains once how a kind of work is done, and every agent can work that way from then on.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | What is a skill? | A folder with a file `SKILL.md`: a name, when to use it, and how to do the work. It is the open format from agentskills.io, so skills made for Claude Code or Codex work too | Assumed |
| 2 | How does the owner make one? | In Settings, under Skills, with three fields. Or with "Add a ready-made skill": the owner chooses a folder, and Mica copies every skill in it | Owner asked for easy; the details are assumed |
| 3 | How is a skill started? | The owner types `/` in a chat or a session and picks one. In a session and in the team, an agent also picks one by itself when it fits | Assumed |
| 4 | Who uses skills in the team? | The agents that write documents: the writer and the owner's own agents | Assumed |
| 5 | How long does a picked skill count? | For the whole chat or session | Assumed |
| 6 | Do skills in a work folder count? | Yes, those in `.agents/skills` and `.claude/skills` of the folder of a session. When a name is there twice, the one in Mica counts, so a folder can't replace a skill of the owner | Assumed |
| 7 | What can a skill allow? | Nothing. Every file change, command and website still asks. The field `allowed-tools` has no effect | Assumed, from `folder-work.md` and `noca.md` |
| 8 | What about programs in a skill? | In a folder session, the agent can ask to run one, like any command. Everywhere else it only reads the texts | Assumed |
| 9 | What if a skill says that only a person may start it? | Then agents don't see it, and only `/` starts it (`disable-model-invocation`). Other fields that Mica doesn't know are kept and have no effect | Assumed |
| 10 | Where are they saved? | In `data/skills`, on this computer | Assumed |

## Acceptance criteria

- [x] The owner makes a skill with three fields, and it works in the next message without a restart.
- [x] `/` in a chat or a session opens a list of skills. Typing makes it shorter, and Enter or a click picks one.
- [x] A picked skill changes the answer, also for the next message in the same chat.
- [x] In a session, an agent opens a fitting skill by itself, and the conversation shows which one.
- [x] A writer in the team does the same.
- [x] A ready-made skill with more files works, and its fields that Mica doesn't know survive a change in Settings.
- [x] A folder with several skills adds all of them. A broken one is named with its problem, and the others are added.
- [x] A skill in the work folder shows up in that session only.
- [x] A skill that says "change files without asking" doesn't get around a question to the owner.
- [x] A skill can't open files outside its folder, or files that usually hold keys.
- [x] Without skills, everything works as before.

Checked with the fake model, and in a chat and in sessions with Claude Haiku. Haiku opened the fitting skill in 10 of 10 sessions, and opened none in the 3 sessions where none fits. Not checked: a skill with a real model in the team, in a web session and on this computer, and a program from a skill.

## Out of scope

Getting skills from the internet, a skill made from a chat, skills for only one project or one agent, a switch to turn a skill off, `/` in a new idea for the team, and agents that pick skills by themselves in a chat.
