# Commands for the terminal: requirements

Status: the owner asked on 25 December 2026 "can we instantiate models via our terminal", saw the list of commands, and said to build it. On 27 December 2026 the owner asked for a short form that also chooses the engine: `mica qwen -model=basalt`. The answers marked "assumed" need the owner's yes.

## Goal

The owner can start, stop and use a model from a terminal, without the window of Mica in front.

## Commands

| Command | What it does |
|---|---|
| `mica <model>` | Loads the model and opens a chat with it |
| `mica <model> -model=<engine>` | The same, in the engine that the owner chooses |
| `mica models` | Shows all models that are ready, and which ones are in memory now |
| `mica start <model>` | Loads a model on this computer |
| `mica stop <model>` | Stops it and gives the memory back |
| `mica chat <model>` | Chats in the terminal |
| `mica ask <model> "question"` | Gives one answer, for example for a script |

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Must Mica be open? | Yes, in the first version. Without it, the command says so | Owner, by saying yes to the list |
| 2 | Are these chats saved? | Yes. They are normal chats in Mica, and count for AI usage and the limits | Owner, by saying yes to the list |
| 3 | How is a model named? | With its name from `mica models`, or a part of it. When a part fits more than one, the command lists them and does nothing, because a wrong guess can cost money | Assumed |
| 4 | How long does a started model stay? | As always: it stops after 5 minutes without work, or with `mica stop` | Assumed |
| 5 | What if the model is working when the owner types `mica stop`? | The command refuses. Stopping would break the work of an agent | Assumed |
| 6 | What if Mica did not start the engine? | In Ollama, Mica can still load and unload the model. Other engines are closed in their own window | Assumed |
| 7 | What does Ctrl+C do? | During an answer it stops the answer. In a chat that waits, it leaves the chat | Assumed |
| 8 | Can it be typed in every folder? | Only when the owner adds the folder `bin` to the PATH of Windows. Mica does not change that by itself | Assumed |
| 9 | What does `mica qwen -model=basalt` do? | It loads Qwen in Basalt and opens a chat with it | Owner; the chat is assumed |
| 10 | Is the name of the engine always typed with `-model=`? | No. `-engine=` means the same and says it more clearly. The two names can also change places: `mica basalt -model=qwen` | Assumed |
| 11 | What if Basalt is not there, or has no Qwen? | Nothing starts. The command says why, what Basalt has, and which ready models fit "qwen". It downloads nothing | Assumed |

## Acceptance criteria

- [x] `mica models` shows the ready models by provider, marks the ones in memory, and says what the others need.
- [x] `mica start` returns when the model is loaded. `mica models` then shows it as loaded.
- [x] `mica stop` frees the memory, and refuses while the model works.
- [x] A cloud model gives a clear answer to `start` and `stop`.
- [x] In `mica chat`, the words appear while the model writes, and the next message knows the ones before.
- [x] Text with several lines that is pasted into the chat goes out as one message.
- [x] `mica ask` prints only the answer, so a script can use it. A problem goes to the error output, with exit code 1.
- [x] Ctrl+C stops an answer, in the terminal and in Mica.
- [x] The chats show up in Mica.
- [x] A model can't control the terminal with hidden codes in its answer.
- [x] When Mica is closed, or closes during an answer, the command says so.
- [x] `mica qwen -model=basalt` opens a chat with Qwen in Basalt, in PowerShell and in `cmd`.
- [x] `-engine=` and `-model=` also work after `start`, `stop`, `chat`, `ask` and `models`.
- [x] `mica qwen` with Qwen in two engines shows both and starts nothing.
- [x] An engine that is not there, an engine without that model, and an unknown name each get their own answer.
- [x] A wrong command, such as `mica strat qwen`, starts nothing.

Checked on 25 December 2026 with the fake model and with stand-ins for Ollama and for Mica Engine, in PowerShell and in `cmd`. Checked with real models: Granite 4.2 3B in Ollama was loaded into the normal memory and unloaded again, and Claude Haiku answered one question through Claude Code. Not checked: loading a model onto the graphics card with these commands, and a real Mica Engine.

The short form was checked on 27 December 2026 with stand-ins for Basalt and Ollama. Not checked: a real Basalt. Basalt can run Qwen4 35B and Qwen3.8 27B, says its own page, but Mica installs it with Gemma 4 26B only.

## Out of scope

- Starting Mica from the terminal, and commands for ideas, folder work and websites.
- Files in a terminal chat, and going on with an older chat.
- Installing engines and models from the terminal.
- A Qwen model for Basalt that Mica downloads. Basalt's makers have a Qwen4 35B file for cards with 8 GB, of about 25 GB.
- Changing the PATH of Windows.
