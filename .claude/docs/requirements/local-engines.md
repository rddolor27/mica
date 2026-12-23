# Local engines: requirements

Status: the owner asked for it on 23 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

An engine is a program that runs a model on this computer. The app knows the top engines, checks this computer, and shows which ones can run here. The owner chooses. An engine that can't run here is turned off, with the reason.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which engines are in the list? | The top ones, checked in their official documents | Owner |
| 2 | Who finds out what this computer can run? | The app. It reads the system, the processor, the graphics card and its driver | Owner |
| 3 | What happens with an engine for another kind of computer? | It stays visible but turned off, for example a Mac engine on Windows | Owner |
| 4 | Who chooses the engine? | The owner, for each role, in Settings | Owner |
| 5 | Does the app install or start an engine? | No. It shows the official page and says how to start it. Installing needs the owner's yes each time | Assumed |
| 6 | Which models can be chosen? | The ones that a running engine offers. The app asks the engine | Assumed |
| 7 | When does the app check? | Each time Settings opens, and before each request to an engine | Assumed |
| 8 | What if the engine now has another model than the chosen one? | The work pauses with a clear message. The app never uses another model silently | Assumed |

## The list

Checked in the official documents on 23 December 2026. The rules and the sources are in `engines/engines.json`.

| Engine | Runs on | On this computer |
|---|---|---|
| Ollama | Windows, macOS, Linux | Can run |
| LM Studio | Windows, macOS with an Apple chip, Linux | Can run |
| llama.cpp | Windows, macOS with an Apple chip, Linux | Can run |
| Basalt | NVIDIA RTX 50 cards, on Windows or Linux | Can run, and made for this card |
| Strata | NVIDIA, AMD and Intel cards, and macOS with an Apple chip | Can run |
| Splash | Macs with an M3 chip or newer | Off |
| vLLM | Linux, macOS with an Apple chip | Off |

Left out: Apple's MLX server, because it doesn't tell its name or its text limit, and SGLang, because it is made for servers, like vLLM.

## Acceptance criteria

Checked on 23 December 2026 with pretend engines that answer in the documented form: the points with a mark. No real engine is installed yet, so the last one is open.

- [x] Settings shows this computer: system, processor, memory, graphics card and its free memory.
- [x] Every engine is in one of three states: running, not running, or can't run here with what it needs.
- [x] On this Windows computer, the engines that need a Mac or Linux are turned off.
- [x] An engine made for this kind of graphics card is marked.
- [x] When an engine starts, its models can be chosen without a restart of the app.
- [x] Two engines that use the same port are not confused.
- [x] The full flow works with a running engine, tool calls included.
- [x] A stopped engine, another model, and a text that is too long each give a clear message.
- [x] The app sends text for an engine only to an address on this computer.
- [ ] A real engine with a real model finishes one idea.

## Known limits

- The app checks the system, the Apple chip and the NVIDIA card. It can't see AMD and Intel cards, so for Strata it checks the system only.
- LM Studio can cut a long text without an error when its context overflow setting allows it. The app can't see that setting.
- LM Studio's LM Link can run a model on another device of the owner. The app can't tell.
- An engine that asks for a key can't be used yet.

## Out of scope

Installing engines, downloading models, starting and stopping engines from the app, measuring speed, engines on another computer, and web search with a local model.
