# Other harnesses as models: requirements

Status: the owner asked for this on 24 December 2026 ("add Claude Code, Codex and all the others"). The answers marked "assumed" need the owner's yes.

## Goal

The owner already pays for a Claude plan and uses Claude Code. Mica's agents can work through such a program, with the plan that the owner has, and without an API key.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Can Mica use the owner's Claude plan? | Yes, through the Claude Code on this computer. This changes decision 6 | Owner |
| 2 | Which other harnesses? | Codex and the others like it, where it is possible and allowed. See the table below | Owner; the choice for each one is assumed |
| 3 | Who signs in? | The owner, in the program itself. Mica never sees, reads or saves the login | Assumed |
| 4 | Who installs it? | The owner. Mica only shows that it is missing and links to the official page | Assumed |
| 5 | What may the program do? | Only answer. Its own tools, settings and memory are off. Mica's tools, steps, approvals and event log stay in charge | Assumed |
| 6 | How does it count for the spending limits? | It doesn't. Its cost is $0 in Mica, and it counts for the limits of the owner's plan. The limits on steps, time and searches still work | Assumed |
| 7 | What if it is signed in with an account that pays for each use? | Mica refuses it, because it can't count that money | Assumed |
| 8 | Which models of Codex can the owner choose? | All that OpenAI offers, with their versions, not only one "Codex" | Owner |
| 9 | Where does that list come from? | From Codex itself, for the account that is signed in. No model name is written in the code, so new versions show up without a change in Mica | Assumed |
| 10 | What about models that the owner's plan doesn't have? | They are not in the list. Settings shows which ones the plan has | Assumed |
| 11 | Which models of Claude Code can the owner choose? | All versions, such as Opus 5.0 and Opus 5.6 | Owner |
| 12 | Where does that list come from? | From a file in Mica, because Claude Code lists only its newest models. Mica asks for the version of Claude Code and leaves out what it is too old for | Assumed |

## Which harnesses

What their makers say, read on 24 December 2026:

| Harness | State | Why |
|---|---|---|
| Claude Code | Built, and tried for real | One call for each answer, a fixed answer form, and its own tools can be turned off |
| Codex | Built, and tried for real with version 0.180.0 | The same as Claude Code. The owner asked to install it on 24 December 2026, and was already signed in |
| OpenCode | Later | It can do it, but has no fixed answer form, and it may use accounts that pay for each use |
| Grok Build, which replaced the Cursor program | Later | It is new, and important parts are not documented |
| GitHub Copilot CLI | Later | Its answers are not documented. One real run would show them |
| Antigravity CLI, which replaced Gemini CLI for personal plans | No | Its [terms](https://antigravity.google/terms/) forbid using it as the model behind the agents of another program. Google can close the access |
| Gemini CLI | No | It no longer works with a personal plan. Mica already has Gemini with an API key |
| Qwen Code | No | The terms of its [plans](https://help.aliyun.com/en/model-studio/coding-plan) forbid use from another program |

## Acceptance criteria

- [x] Settings has "Harnesses". Each one says if it is ready, not signed in or not installed, and what to do next.
- [x] Check sends one short message and says if it works. It names the plan and shows no price.
- [x] Under Team, and for each own agent, the owner can choose Claude Haiku, Sonnet or Opus in Claude Code.
- [x] The owner can choose each Claude version: Fable 5 to 5.2, Opus 4.6 to 5.6, Sonnet 4.6 to 5.6, Haiku 4.5 and 5.5. The choices that move to a newer version by themselves say "automatic".
- [x] When the installed Claude Code is too old for a version, it isn't in the list. Settings names it and says how to update.
- [x] An idea goes from the first words to finished documents with Claude Code only, and QA checks each result.
- [x] An own agent with web search finds facts through Claude Code, and the sources show in the conversation.
- [x] Stop ends the program and everything it started, within a second.
- [x] When the plan is used up, or nobody is signed in, the work pauses and says why.
- [x] No API key, login or email address reaches the program's input, the event log or the screen.
- [x] Codex does the same with a real account, web search included.
- [x] The lead list and Settings show each Codex model that the plan has, with its version, and one choice that follows OpenAI's recommendation.
- [x] The chosen version does the work. Two agents can use two different versions in one idea.
- [x] When OpenAI refuses a model for this account, the work pauses, says why, and asks for another model.
- [x] When Codex doesn't give its list, the recommended choice still works, and Settings says what happened.

## Out of scope

Letting a harness work with its own tools, such as changing files or running commands. A sign-in button in Mica. Showing how much of the plan is left.

## Follow-ups for the owner

- Some ChatGPT plans have only the Luna models. OpenAI then refuses the others, such as GPT-6.2 Sol (tried on 24 December 2026). Its [price page](https://learn.chatgpt.com/docs/pricing) lists Sol and Astra for Plus and the bigger plans.
- A new Claude version must be added to `src/server/harnesses/claude-code/harness.json`. The names come from the [list of Claude models](https://platform.claude.com/docs/en/about-claude/model-deprecations), and the needed versions of Claude Code from its [model page](https://code.claude.com/docs/en/model-config) and its own error messages.
- Opus 5.6 and Sonnet 5.6 worked with Claude Code 2.1.220, but the model page advises 2.1.354 or newer.
- Fable can use paid extra credits on some plans. Mica only says so in its note, because it can't see that money.
- OpenCode, Grok Build and Copilot need a real run on this computer. Each one must be installed and signed in first.
- Mica is a public project. Using your own plan on your own computer is your choice. If Mica is ever offered to other people as a product, Anthropic asks for API keys instead: see its [legal page](https://code.claude.com/docs/en/legal-and-compliance).
- The first lines of `.claude/CLAUDE.md` still say that Mica uses API keys for cloud models.
