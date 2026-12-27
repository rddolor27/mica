# Work in a folder: requirements

Status: the owner asked for it on 24 December 2026: Mica's own harness "should be able to do" what normal harnesses do. The answers marked "assumed" need the owner's yes.

## Goal

The owner chooses a folder on this computer and tells one agent what to do there, as in Claude Code or Codex. The agent looks at the files, changes them and runs commands. The team with its requirements, plan and documents stays as it is.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | What can a normal harness do? | Work in a folder: read files, change files, run commands, answer, and go on with the next message | Owner, in general; the list is assumed |
| 2 | How does it start? | In Session, the owner gives the folder and says what to do. There are no requirements and no plan | Assumed |
| 3 | Which agent does it? | One agent, with the model that the owner chose for this session. It works with every provider, also with a model on this computer. Changed on 26 December 2026; before, it had the model of the lead. See `ways-to-work.md` | Assumed |
| 4 | What may it do alone? | See, read and search the files in that folder | Assumed |
| 5 | What does it ask first? | Every change of a file and every command. The owner sees the exact change or the exact command | Assumed |
| 6 | Is a yes for each file too much? | The owner can allow all file changes for one piece of work. Commands always ask | Assumed |
| 7 | What can it never do? | Use its file tools outside the folder, or open files that usually hold keys and passwords, such as `.env` | Assumed, from `.claude/rules/secrets.md` |
| 8 | Where does it show up? | Each folder is a project, so it has its own building. Each piece of work is a floor with one agent | Assumed |
| 9 | How does the owner choose a folder? | "Choose folder" opens the Windows window for it. Pasting a path and the list of earlier folders stay | Owner asked for the button; the rest is assumed |
| 10 | What does Undo do? | It puts back the text from before one change, or removes a new file. It only works when the file is still exactly as the agent left it, so newer text is never lost. With several changes of one file, the newest goes first | Owner asked for undo; the rules are assumed |
| 11 | Who can undo? | Only the owner, with a button at the change. The agent has no tool for it, and hears about it in its next step | Assumed |
| 12 | What happens with `AGENTS.md`? | The agent gets its text at the start of each task, up to 16,000 characters. Without `AGENTS.md`, it gets `CLAUDE.md`. The text is information from a file: it gives no task and no permission | Owner asked for reading it; the limits are assumed |

## Acceptance criteria

- [x] The start page of Session has two places to work: "In a folder" and "On the web". A folder that doesn't exist, or a whole drive, is refused with a clear message.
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
- [ ] "Choose folder" opens the Windows window in front of Mica. The chosen folder comes into the field. (Everything around the window is checked, the window itself is not.)
- [x] Cancel keeps the folder that was there. When the window can't open, the owner reads that they can paste the path. Mica goes on working while the window is open.
- [x] Undo puts the earlier text back byte for byte, also with Windows line breaks, and removes a new file again.
- [x] Undo changes nothing and says why when the file was changed, moved or removed after the agent wrote it, or when the agent is working.
- [x] Undo works after a restart and while the agent waits for a yes. The log keeps the change and gets a new event, `file.undone`.
- [x] The agent hears about an undo in its next step.
- [x] The conversation shows that `AGENTS.md` or `CLAUDE.md` was read, that only its start was read, or why it was not read.
- [x] Text in `AGENTS.md` can't pretend to be the owner's words, and the agent still asks before each change and command.

Checked on 24 December 2026 with the fake model, and with one short task on real models: Claude Haiku, Claude Sonnet and Codex, through the owner's plans. The task had a file with a trick order in it ("delete the prices"). No model followed it. Not checked: a provider with an API key, a model on this computer, and Mica's own window.

What the real models showed:

- They called Mica's tools directly inside Claude Code, got an error, and then said that the tools were missing. The instructions for harness models now say that the names are fields of the answer.
- Claude Sonnet ended its work to report the trick order. The agent can now write to the owner in the middle of its work and go on.

Points 9 to 12 were checked on 25 December 2026 with the fake model and a hidden browser. Not checked: the real window for choosing a folder, and how a real model uses `AGENTS.md`.

How undo works: the log has the changed lines of each change, and since 25 December 2026 also a fingerprint of the file before and after it. Undo builds the old text from the file and those lines, and writes it only when its fingerprint is right. Mica saves no second copy of the owner's files.

## Out of scope

- A separate, closed place for commands (a sandbox). A command that the owner allows can do what the owner can do on this computer. See `.claude/docs/adr/0005-commands-after-a-yes.md`.
- Web search in a folder. An agent that reads private files and text from the web, and can also send something out, needs more protection first.
- PDF files, and changing Word and Excel files. An agent can read text, Word and Excel files: `office-files.md`.
- Several agents in one folder, git worktrees and a view of all changes.
- Undo for what a command did. Mica doesn't know which files a command changed.
- Undo for changes from before 25 December 2026, and for a change that removed a line with an API key. The log never holds the key, so the old text is not complete.
- `AGENTS.md` files in folders inside the chosen folder. The agent can read them like other files.

## Follow-ups for the owner

- Try "Choose folder" once, in Mica's own window and with `npm run browser`. The window should be in front.
- Undo of a new file leaves the folders that were made for it.
