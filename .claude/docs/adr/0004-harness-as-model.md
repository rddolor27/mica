# ADR 0004: Another harness is used as a model, one call for each answer

| | |
|---|---|
| **Status** | Proposed (2026-12-24) |
| **Decided by** | the owner, when accepted. The owner already decided: Mica can use Claude Code, Codex and others like them, with the owner's own plan |

## Context

Claude Code and Codex are harnesses: they have their own agent loop, tools and memory. Mica has these too, with approvals, limits, QA and an event log that the office reads. Both can't lead at the same time. The facts below were read in the official documents and in the source of Codex 0.180.0 on 24 December 2026. Claude Code 2.1.220 and Codex 0.180.0 were tried on this computer.

## Options

1. **One call for each answer.** Mica starts the program, gives it the instructions and the work so far, and gets one answer in a fixed form. The program's own tools are off. No new package is needed. It costs about one second more for each answer, and the program reads the work again each time.
2. **The makers' packages,** such as the Claude Agent SDK. T3 Code does it this way for Claude. They keep a conversation open, so they are faster in long work. They are new dependencies, one for each maker.
3. **The harness does a whole task with its own tools.** It is strong for writing code. But Mica could not show, limit or approve its steps.
4. **Take the login of the program and call the service directly.** The makers forbid it, and Mica would hold the owner's login.

## Decision

Option 1 is proposed. A harness is one more model provider, so the rest of Mica doesn't change.

- Each harness has its own folder in `src/server/harnesses/`, with its code, its facts and its models.
- Mica's tools become an answer form: one field for each tool. The answer fills in one of them, and Mica runs that tool.
- The program is started directly, without a command shell. It gets a short list of the computer's variables, never an API key. It runs in an empty folder that is deleted afterwards. The owner's words go in through its input, not through the command.
- Stop ends the program and all programs that it started.
- Mica asks the program only if somebody is signed in, and with which kind of account. It never opens the login files.

## Consequences

- **Easier:** the owner can use real models today, without an API key.
- **Harder:** a new version of a program can change its options or its answers. Then its module needs a repair. The Check button shows it.
- **Money:** Mica can't see how much of a plan is used. A program that is signed in with a paid account is refused.
- **Codex** keeps a small code tool that can't be removed, and it often tries to reach Mica's tools with it before it answers. That costs about two seconds. We asked it to read, change and create a file with this tool: all of it failed, because its shell is off and its sandbox may only read. So Mica accepts an answer after such a try, and throws the answer away when Codex used any other tool of its own. A personal `AGENTS.md` in the settings of Codex is still read. That is from its source and was not tried.
- **Web search:** both programs return the list of pages that their search found. Mica only shows a source from that list.
- **Rules can change.** The makers allow these programs to be used from scripts. None of the two pages speaks about our exact case. OpenAI recommends API keys for automatic work.
- **To undo it:** delete `src/server/harnesses/` and the "Harnesses" part of Settings.

## Sources

[Claude Code options](https://code.claude.com/docs/en/cli-reference), [Claude Code legal page](https://code.claude.com/docs/en/legal-and-compliance), [Claude plan and other programs](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), [Codex without a screen](https://learn.chatgpt.com/docs/non-interactive-mode), [Codex sign-in](https://learn.chatgpt.com/docs/auth), [Codex source](https://github.com/openai/codex/tree/rust-v0.180.0), [T3 Code](https://github.com/pingdotgg/t3code).
