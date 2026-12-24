# ADR 0005: Commands run on this computer after the owner's yes, without a sandbox

| | |
|---|---|
| **Status** | Proposed (2026-12-24) |
| **Decided by** | the owner, when accepted. The owner already decided: Mica's own harness can do what normal harnesses do |

## Context

Normal harnesses read files, change files and run commands in a folder. Until now, no agent in Mica could touch the computer. A model can be wrong, and a file it reads can contain text that tries to trick it. So the protection has to be in the code around the model.

## Options

1. **Ask for every command, and run it like the owner would.** Nothing needs to be installed, and the owner's own programs work, such as Node.js, Git or Python. An allowed command can do everything the owner can do.
2. **Run commands in a container with only that folder.** An allowed command can't reach the rest of the computer. It needs Docker to be running, a container with the right programs for each kind of project, and it is slow to start.
3. **No commands, only files.** Safe, but then it isn't what normal harnesses do.

## Decision

Option 1 is proposed.

- **One place asks.** Every tool that changes a file or runs a command goes through `src/server/folderWork/askingTool.ts`. No answer means no.
- **The owner sees the real thing:** the exact command, or the lines that go and come. Mica runs that and nothing else. When the file changed after the question, Mica doesn't use the old yes.
- **File tools stay in the folder.** Mica looks up the real place of each path first, so `..`, links and other drives don't work. Files that usually hold keys are closed, and so is the `.git` folder, because a file in it can start a program later.
- **The owner can allow all file changes for one piece of work, but never all commands.**
- **Commands get a short list of the computer's variables, never an API key.** They stop after five minutes or when the owner presses Stop, together with the programs they started.

## Consequences

- **Easier:** agents can do real work on the owner's files today.
- **Harder:** the owner must read each command. A command can also read a file that is closed for the file tools, and its output goes to the model.
- **The owner can undo a change of a file, but not what a command did.** Undo works only while the file is as the agent left it. The conversation keeps every line that was removed.
- **To move to option 2 later:** only `src/server/folderWork/runCommand.ts` changes.
- **To undo it:** delete `src/server/folderWork/`, the way "One agent in a folder" on the start page, and its event types.
