# Install engines from Mica: requirements

Status: the owner asked for it on 24 December 2026: "we can have it download all the inference engines we want on demand". Later that day the owner asked that no installer opens. The answers marked "assumed" need the owner's yes.

## Goal

The owner presses Install next to an engine, reads what will be downloaded, and says yes. Mica does the rest, and no installer window opens. One engine is enough, and none is needed with a cloud model or a plan.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which engines? | Every engine that can run on this computer: Ollama, LM Studio, llama.cpp, Basalt and Strata | Owner |
| 2 | When does a download start? | Only when the owner presses Install and then Download. Before that, Mica shows each file, its size, its website and its licence | Assumed |
| 3 | Where do the files come from? | From the official release of each engine. NVIDIA's part comes from NVIDIA, and the models from Hugging Face | Assumed |
| 4 | How does Mica know that a file is the right one? | `install.json` of each engine holds the exact version, size and checksum. A file that differs is deleted and never opened | Assumed |
| 5 | Where are they kept? | Ollama, llama.cpp and Basalt in `data/engines/`, one folder for each engine. Delete removes the whole folder. LM Studio and Strata go where Windows keeps apps, and are removed in the Windows settings | Assumed |
| 6 | Who starts and stops an engine? | Mica, for Ollama, llama.cpp, Basalt and Mica Engine. It starts one when an agent, the Check button or a model download needs it, and never before. It stops it after 5 minutes without work, when the owner presses Stop, and when Mica closes. An engine that was already running is used and left alone. LM Studio and Strata are apps of their own, opened from the Start menu | Owner; the 5 minutes are assumed |
| 7 | Does an engine come with a model? | Ollama, llama.cpp and Basalt do, because they do nothing without one. Granite 4.2 3B is the small model that was already tried here. Gemma 4 26B is the smallest file for Basalt that keeps most of its model in normal memory | Assumed |
| 8 | Which build of llama.cpp? | The one for Vulkan: 31 MB, and it works with NVIDIA, AMD and Intel cards. The build for NVIDIA only is 656 MB | Assumed |
| 9 | Which computers? | Windows on a normal processor (x64). On others, Settings shows the official page, as before | Assumed |
| 10 | Does an installer open? | No. Ollama has a version without an installer. LM Studio and Strata only have an installer, so Mica runs it with its own switch for "no window" | Owner |
| 11 | Can the owner get more models? | Yes, for Ollama and Mica Engine, under "More models" in Settings. Each download needs its own yes, after Mica shows the name, size, website and licence | Owner |
| 12 | Which models are in the list? | Six for Ollama and four for Mica Engine. All can use tools and have the Apache 2.0 licence. They come from the maker, or from the makers of llama.cpp. The facts are in `more-models.json` of each engine | Assumed |
| 13 | How does Mica know that a model fits? | It adds the files, the memory for 16,384 tokens, 0.5 GB to work and 1 GB for Windows, and compares that with the whole memory of the graphics card. This is calculated, not measured. A model that is too big says so, and can still be downloaded | Assumed |
| 14 | Who downloads a model for Ollama? | Ollama itself, because it keeps models in its own way. Mica stops the download when a part is not the one that it expects | Assumed |

## What Mica downloads

Checked on 24 December 2026.

| Engine | What | Size | After the download |
|---|---|---|---|
| llama.cpp | Program and Granite 4.2 3B | 2.28 GB | Mica starts and stops it |
| Basalt | Program, NVIDIA cuBLAS, uv, Gemma 4 26B, and Python | 18.9 GB | Mica starts and stops it |
| Ollama | Program and Granite 4.2 3B | 4.05 GB | Mica starts and stops it |
| LM Studio | Its installer. Not open source | 675 MB | Mica runs the installer without a window. The owner opens the app |
| Strata | Its installer. It gets more parts by itself | 103 MB | Mica runs the installer without a window. The owner opens the app |

## Acceptance criteria

Checked on 24 December 2026 with a pretend internet that gives files from this computer. For Ollama and llama.cpp, those files were the real programs, from the Ollama of this computer, and the real Granite model. They ran on the processor, because a game used the graphics card. For LM Studio and Strata, a small stand-in took the place of the installer.

- [x] Install first shows the files, sizes, websites and licences. Nothing is downloaded before the owner says yes.
- [x] A bar shows how far the download is. It goes on when Settings is closed.
- [x] Stop keeps what is there. Continue asks only for the rest, also after Mica was closed.
- [x] A lost connection goes on by itself. Without internet, or when the file is gone or changed, Settings says so.
- [x] A file with a wrong checksum is deleted and never opened.
- [x] After the download, the models of the engine are in the Team list without opening Settings again.
- [x] When the port is in use or the engine dies, Settings says why.
- [x] Delete removes everything or nothing. When another program still uses a file, Settings says so. Files left by a crash are deleted at the next start.
- [x] Stop, and closing Mica, end the engine and every program that it started.
- [x] An engine gets no keys from Mica.
- [x] All 13 official addresses answer with the size in `install.json`, and can continue a download.
- [x] No window opens for Ollama. An Ollama that was already on the computer keeps its own files and models.
- [x] The installers of LM Studio and Strata get their switch for "no window". When one fails, Settings says so, and Continue runs it again.
- [ ] The real installers of LM Studio and Strata run without a window.
- [ ] A real download from the internet, for each engine.
- [ ] Basalt runs on this computer. Its makers describe Gemma 4 26B for cards with 16 GB and 32 GB. This card has 8 GB.

Checked on 25 December 2026. For llama.cpp and Mica Engine, the real llama.cpp and Granite 4.2 3B ran on the processor. For Ollama and Basalt, a small stand-in took the place of the engine. Nothing was downloaded from the internet.

- [x] An installed engine starts when an agent or Check needs it. Opening Mica or Settings starts nothing.
- [x] The agent shows "Starting" with the name of the engine, and the history keeps it.
- [x] Three requests at the same time start an engine once.
- [x] When the port is in use or the engine dies, the message says why.
- [x] An Ollama that was already running is used, never stopped by Mica, and still runs after Mica closes.
- [x] Without work an engine stops. A long answer or a long model download is not cut off.
- [x] More models: the question, the bar, Stop, Continue and Delete work. A new model is in the Team list without opening Settings again.
- [x] A lost connection, a changed model, and an engine that closes during a download each give a clear message.
- [x] When an agent needs a model that was deleted, the message says where to download it.
- [x] The official addresses of the four models for Mica Engine answer with the size and checksum in `more-models.json`.
- [ ] A real download of one of these models, by Mica or by the real Ollama.
- [ ] An answer from one of these models, and how much graphics memory it really needs.

## Known limits

- Mica can't see if an engine was installed outside Mica. When it is not running, Settings still offers Install.
- A new version needs a new `install.json`. Mica doesn't look for updates.
- The lists of models are fixed. For another model in Ollama, the owner runs `ollama pull` in a terminal. Mica then finds it.
- With an Ollama from outside Mica, Delete under "More models" deletes the model from that Ollama.
- Stop keeps an unfinished model for Ollama. Ollama deletes it at its next start when it is older than one hour. Then the download begins again.
- llama.cpp and Basalt have one model each.
- After a restart, Mica doesn't remember that it installed LM Studio or Strata. It sees them again when they run.

## Follow-ups for the owner

- Choose other models for llama.cpp and Basalt.
- Use a faster build of llama.cpp for NVIDIA cards.
