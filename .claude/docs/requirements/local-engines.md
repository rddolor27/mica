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
| 9 | Which real engine comes first? | Ollama with Granite 4.2 3B, installed on 23 December 2026 | Owner |
| 10 | What if a small model answers with plain text and delivers nothing? | The app reminds it once to use its tools. The second time, the work pauses | Assumed |

## The list

Checked in the official documents on 23 December 2026. The rules and the sources are in `engines/`, one file per engine. Each engine also has its own code file in `src/server/engines/`.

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

Checked on 23 December 2026. Ollama 0.40.25 and the llama.cpp server that comes with it were checked for real. The others were compared with their source code and checked with pretend engines that answer in the same form.

- [x] Settings shows this computer: system, processor, memory, graphics card and its free memory.
- [x] Every engine is in one of five states: running, starting, asks for a key, not running, or can't run here with what it needs.
- [x] On this Windows computer, the engines that need a Mac or Linux are turned off.
- [x] An engine made for this kind of graphics card is marked.
- [x] When an engine starts, its models can be chosen without a restart of the app.
- [x] Two engines that use the same port are not confused.
- [x] The full flow works with a running engine, tool calls included.
- [x] A stopped engine, another model, and a text that is too long each give a clear message.
- [x] The app sends text for an engine only to an address on this computer.
- [x] A real engine with a real model finishes one idea.

## What the first real model showed

- One idea took 62 seconds from the owner's words to the approved plan, with Granite 4.2 3B on Ollama.
- Granite follows the form but loses content. On the test idea it forgot "no online payment" and mixed up who may see the bookings. QA on the same model did not notice. Use it to try the app, not for real requirements.
- With llama.cpp on the processor only, the analyst asked its question and saved a good page. QA wrote more than 2,500 tokens without an end, so the test was stopped. The same QA request sent again ended correctly, twice. A whole idea in one run on llama.cpp is not checked yet.
- On llama.cpp, Granite thinks before each answer. With `--reasoning off` a short answer took 0.7 seconds instead of 3.5.
- The first start of a model took 51 seconds. Later answers came at about 80 tokens per second. With a game open on the same graphics card it was about 2 to 11 tokens per second.

## Known limits

- The app checks the system, the Apple chip and the NVIDIA card. It can't see AMD and Intel cards, so for Strata it checks the system only.
- LM Studio can cut a long text without an error when its context overflow setting allows it. The app can't see that setting.
- LM Studio's LM Link can run a model on another device of the owner. The app can't tell.
- An engine that asks for a key can't be used yet. For LM Studio, Settings says so and how to turn the key off. Another engine with a key can look like "not running".
- Strata opens its address only after its model is loaded, so the app says "not running" while it loads.
- vLLM can run on Windows inside WSL2. The app doesn't look for it there.
- For Ollama, only the models in `models/ollama.json` can be chosen.

## Out of scope

Installing engines, downloading models, starting and stopping engines from the app, measuring speed, engines on another computer, and web search with a local model.
