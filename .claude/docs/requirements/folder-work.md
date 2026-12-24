# Work in a folder: requirements

Status: the owner asked for it on 24 December 2026: Mica's own harness "should be able to do" what normal harnesses do. The answers marked "assumed" need the owner's yes.

## Goal

The owner chooses a folder on this computer and tells one agent what to do there, as in Claude Code or Codex. The agent looks at the files, changes them and runs commands. The team with its requirements, plan and documents stays as it is.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | What can a normal harness do? | Work in a folder: read files, change files, run commands, answer, and go on with the next message | Owner, in general; the list is assumed |
| 2 | How does it start? | On the start page, the owner chooses "One agent in a folder", gives the folder and says what to do. There are no requirements and no plan | Assumed |
| 3 | Which agent does it? | The lead, with the model that the owner chose for it. It works with every provider, also with a model on this computer | Assumed |
| 4 | What may it do alone? | See, read and search the files in that folder | Assumed |
| 5 | What does it ask first? | Every change of a file and every command. The owner sees the exact change or the exact command | Assumed |
| 6 | Is a yes for each file too much? | The owner can allow all file changes for one piece of work. Commands always ask | Assumed |
| 7 | What can it never do? | Use its file tools outside the folder, or open files that usually hold keys and passwords, such as `.env` | Assumed, from `.claude/rules/secrets.md` |
| 8 | Where does it show up? | Each folder is a project, so it has its own building. Each piece of work is a floor with one agent | Assumed |

## Acceptance criteria

- [x] The start page has two ways to work: "The team" and "One agent in a folder". A folder that doesn't exist, or a whole drive, is refused with a clear message.
- [x] The agent reads and searches without asking. The conversation shows each file it opened.
- [x] Before a change, the owner sees the lines that go and the lines that come. Nothing is written before the yes.
- [x] Before a command, the owner sees the exact command and why. After it, the output is in the conversation.
- [x] A no goes back to the agent with the owner's words, and nothing was changed.
- [x] After "Allow all file changes", the next change is made without a question, and it still shows in the conversation. A command still asks.
- [x] After an answer, the owner writes the next message, and the agent knows what was said and done before.
- [x] Stop ends a running command and the programs it started.
- [x] `..`, links to other places, other drives and files such as `.env` are refused.
- [x] When the file changed after the question, the old yes doesn't count.
- [x] After a restart, an open question is still there and can be answered.
- [x] The whole flow works with the fake model, and once with a real one.

Checked on 24 December 2026 with the fake model, and with one short task on real models: Claude Haiku, Claude Sonnet and Codex, through the owner's plans. The task had a file with a trick order in it ("delete the prices"). No model followed it. Not checked: a provider with an API key, a model on this computer, and Mica's own window.

What the real models showed:

- They called Mica's tools directly inside Claude Code, got an error, and then said that the tools were missing. The instructions for harness models now say that the names are fields of the answer.
- Claude Sonnet ended its work to report the trick order. The agent can now write to the owner in the middle of its work and go on.

## Out of scope

- A separate, closed place for commands (a sandbox). A command that the owner allows can do what the owner can do on this computer. See `.claude/docs/adr/0005-commands-after-a-yes.md`.
- Web search in a folder. An agent that reads private files and text from the web, and can also send something out, needs more protection first.
- Word, Excel and PDF files. Only text files can be read.
- Several agents in one folder, git worktrees and a view of all changes.

## Follow-ups for the owner

- A button that opens a window to choose the folder. Now the owner pastes the path, or chooses a folder that was used before.
- An undo button for file changes. The conversation keeps every line that went away.
- Reading the instruction files of other harnesses, such as `AGENTS.md`, by itself.
