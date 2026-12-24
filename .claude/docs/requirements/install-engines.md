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
| 6 | Who starts and stops an engine? | For Ollama, llama.cpp and Basalt, the owner in Settings. They stop when Mica closes. LM Studio and Strata are apps of their own, opened from the Start menu | Assumed |
| 7 | Does an engine come with a model? | Ollama, llama.cpp and Basalt do, because they do nothing without one. Granite 4.2 3B is the small model that was already tried here. Gemma 4 26B is the smallest file for Basalt that keeps most of its model in normal memory | Assumed |
| 8 | Which build of llama.cpp? | The one for Vulkan: 31 MB, and it works with NVIDIA, AMD and Intel cards. The build for NVIDIA only is 656 MB | Assumed |
| 9 | Which computers? | Windows on a normal processor (x64). On others, Settings shows the official page, as before | Assumed |
| 10 | Does an installer open? | No. Ollama has a version without an installer. LM Studio and Strata only have an installer, so Mica runs it with its own switch for "no window" | Owner |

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
- [x] After Start, the models of the engine are in the Team list without opening Settings again.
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

## Known limits

- Mica can't see if an engine was installed outside Mica. When it is not running, Settings still offers Install.
- A new version needs a new `install.json`. Mica doesn't look for updates.
- Mica gets one model for Ollama. For another one, the owner runs `ollama pull` in a terminal.
- After a restart, Mica doesn't remember that it installed LM Studio or Strata. It sees them again when they run.

## Follow-ups for the owner

- Download more models for Ollama from Mica, and choose other models for llama.cpp and Basalt.
- Start the other engines by themselves too. Mica Engine already does it: see `mica-engine.md`.
- Use a faster build of llama.cpp for NVIDIA cards.
