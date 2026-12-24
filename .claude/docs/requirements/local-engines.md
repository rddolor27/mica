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
| 5 | Does the app install or start an engine? | Yes. It installs one when the owner presses Install and says yes. An engine that it installed starts by itself when an agent needs it (changed on 25 December 2026). See `install-engines.md` | Owner |
| 6 | Which models can be chosen? | The ones that a running engine offers, and the ones that Mica installed, also while their engine sleeps | Assumed |
| 7 | When does the app check? | Each time Settings opens, and before each request to an engine | Assumed |
| 8 | What if the engine now has another model than the chosen one? | The work pauses with a clear message. The app never uses another model silently | Assumed |
| 9 | Which real engine comes first? | Ollama with Granite 4.2 3B, installed on 23 December 2026 | Owner |
| 10 | What if a small model answers with plain text and delivers nothing? | The app reminds it once to use its tools. The second time, the work pauses | Assumed |

## The list

Checked in the official documents on 23 December 2026. Each engine has its own folder in `src/server/engines/`, with its code and an `engine.json` that holds the rules and the sources.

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

Checked on 23 December 2026. Ollama 0.40.25 and the llama.cpp server that comes with it were checked for real. The others were not installed. For Basalt and Strata, a whole idea ran against a pretend engine that follows their source code. For LM Studio, it follows the official documents and user reports.

- [x] Settings shows this computer: system, processor, memory, graphics card and its free memory.
- [x] Every engine is in one of six states: running, ready, starting, asks for a key, not running, or can't run here with what it needs. "Ready" is an installed engine that starts when it is needed.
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
- Granite joined sentences of the owner into one quote, in the wrong order. The app refused that page three times, and the idea never got a page. A clearer instruction did not stop it. The app now accepts a joined quote when every sentence in it has at least three words and is exactly what the owner said.
- QA on Granite is not reliable. On a page with two planted mistakes it found one. It also passed a page with invented features.
- With the real llama.cpp server on the processor only, one idea took 557 seconds to the approved plan, next to an open game. It kept "no online payment".
- QA on Granite sometimes writes a long check in plain text before it reports: 387, 1,421 and more than 2,500 tokens in three runs. On the processor that takes minutes.
- Many models think before each answer, and that uses up the room for the answer. The app now asks llama.cpp for no thinking, Basalt for little, and LM Studio for none when its model list allows it. Strata thinks a little by default. On the real llama.cpp a short answer took 0.9 seconds instead of 3.5.
- Strata's desktop app gives up on an answer after 5 minutes, unless the answer comes in pieces. The app now asks Strata for pieces. An answer of 325 seconds arrived through the pretend engine, and the reading of pieces was also checked with the real llama.cpp server.
- The first start of a model took 51 seconds. Later answers came at about 80 tokens per second. With a game open on the same graphics card it was about 2 to 11 tokens per second.

## Known limits

- The app checks the system, the Apple chip and the NVIDIA card. It can't see AMD and Intel cards, so for Strata it checks the system only.
- LM Studio can cut a long text without an error when its context overflow setting allows it. The app can't see that setting.
- LM Studio's LM Link can run a model on another device of the owner. The app can't tell.
- An engine that asks for a key can't be used yet. For LM Studio, Settings says so and how to turn the key off. Another engine with a key can look like "not running".
- While Strata loads a model, its desktop app looks like "running, no model ready". With `strata launch`, the app says "not running" until the model is loaded.
- vLLM can run on Windows inside WSL2. The app doesn't look for it there.
- For Ollama, a downloaded model can be chosen when it runs on this computer, can use tools and can read at least 16,384 tokens. Settings says why another one is left out. The app always gives it 16,384 tokens, also when it can read more.

## Out of scope

Measuring speed, engines on another computer, and web search with a local model.
