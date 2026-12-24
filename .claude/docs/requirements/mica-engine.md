# Mica Engine: requirements

Status: the owner asked on 24 December 2026 if Mica can have its own harness and engine, and said "okay" to an engine on top of llama.cpp. The answers marked "assumed" need the owner's yes.

## Goal

The owner presses Install once. After that, they never think about engines again: Mica Engine picks the model, starts, stops and gives the graphics memory back.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Written from zero, or on top of something? | On top of llama.cpp, which does the calculations | Owner |
| 2 | Which model? | It picks one that fits the free graphics memory | Owner |
| 3 | When does it start? | By itself, when an agent needs it | Owner |
| 4 | When does it stop? | After 5 minutes without work, when the owner presses Stop, and when Mica closes. The graphics card is also used for games | Assumed |
| 5 | Which models are in it? | Granite 4.2 3B and Granite 4.2 8B, from IBM's own files. The small one already worked in Mica. IBM names tools and code as strong points of the bigger one | Assumed |
| 6 | When does it take the big one? | When at least 6 GB of graphics memory is free. About a quarter of the model then stays in normal memory. This number is calculated, not measured | Assumed |
| 7 | What does the owner choose under Team? | "Mica Engine (automatic)", where Mica chooses the model. Each model that the owner added has its own entry | Assumed |
| 8 | What happens to the other engines? | Since 25 December 2026, the ones that Mica installed start and stop in the same way. See `install-engines.md` | Owner |
| 9 | Can the owner add a model? | Yes, under "More models": Qwen3.5 4B, Gemma 4 E4B, Ministral 3 8B and gpt-oss 20B. The last one needs a card with 16 GB | Owner; the list is assumed |
| 10 | What if an agent needs another model than the one that runs? | Mica waits until the running answers are finished, and then starts the engine again with the other model | Assumed |

## Acceptance criteria

Checked on 24 December 2026 with the real llama.cpp and the real Granite 4.2 3B, on the processor, because a game used the graphics card. A pretend internet gave the files from this computer.

- [x] Mica Engine is the first engine in Settings, with the logo of Mica.
- [x] Install shows the program and the models that suit this graphics card. A card with less than 8 GB gets only the small one.
- [x] After the download it says "Ready", and nothing runs yet.
- [x] It starts when an agent or the Check button needs it. Two requests at the same time start it once.
- [x] Settings shows which model it runs.
- [x] Without work it stops. The next request starts it again.
- [x] After a crash, Settings says so, and the next request starts it again.
- [x] When it isn't installed, or another program uses its port, the message says what to do.
- [x] Stop works while it is starting.
- [x] A business analyst worked with it and used a tool.
- [x] The three official addresses answer with the size in `install.json`.
- [x] An added model is downloaded, chosen, used and deleted (25 December 2026, with a copy of Granite 4.2 3B in place of the new model).
- [x] When an agent needs the added model, Mica changes the model, with one program at a time.
- [x] A model can't be deleted while the engine runs. The message says to stop the engine first.
- [ ] A real download from the internet.
- [ ] One of the added models answers.
- [ ] Granite 4.2 8B answers on this computer.
- [ ] It runs on the graphics card, with each of the two models.

## Known limits

- Mica can only read the memory of NVIDIA cards. With another card, or without one, it takes the small model.
- The history of an idea says "Mica Engine", not which of the two models answered.
- When agents use two different models of Mica Engine, it changes the model again and again. Each change takes some seconds or more.
- It doesn't choose the automatic model again while it runs. When a game starts in the middle of the work, it keeps its memory until the work is finished or the owner presses Stop.
- Only Windows on a normal processor (x64).

## Follow-ups for the owner

- Remove the plain llama.cpp from the list, because Mica Engine does the same and more.
