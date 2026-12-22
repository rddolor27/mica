---
name: local-models
description: "Run models on the owner's own computer (Ollama, LM Studio, llama.cpp): choose a model for 8 GB of graphics memory, set the context size, decide which jobs may run locally, and handle slow or failed local runs."
---

# Local models

Local models do the simple jobs: summaries, sorting, extraction, first drafts. They cost nothing per call and keep data on the computer. They don't lead (decision 5 in `.claude/docs/PRODUCT.md`).

## The limits of this computer

- **8 GB of graphics memory, shared with the desktop.** Windows and open apps were using about 6 GB when we checked. Look at the free amount first: `nvidia-smi --query-gpu=memory.total,memory.free --format=csv`.
- **48 GB of normal memory.** A bigger model can sit partly there, but each part outside the graphics card makes it slower. Mixture-of-experts models suffer less from this.
- **The model is not the only cost.** The context (the text it is reading) needs memory too, and it grows with length.

## Steps

1. **Installing the runner and downloading a model need the owner's yes.** Models are several gigabytes each. Give the size, the licence and the drive.
2. **Pick a job, then a model.** Look up current models and their sizes, because the good choices change every few months. Prefer one that fits the free graphics memory with room for the context.
3. **Set the context size on purpose.** Ollama starts at about 4,000 tokens on a card like this one, and longer input is cut. Its OpenAI-style endpoint has no field for this. Set `OLLAMA_CONTEXT_LENGTH` for the server, or `num_ctx` through Ollama's own API.
4. **Check what really happened:** `ollama ps` shows the context size and how much of the model runs on the graphics card.
5. **Save memory if needed:** `OLLAMA_KV_CACHE_TYPE=q8_0` halves the memory for the context, with little loss. It needs Flash Attention and applies to every model.
6. **Keep it private:** `OLLAMA_NO_CLOUD=1` turns off Ollama's cloud models. Keep the default address, which only this computer can reach.
7. **Queue local work.** Run one local job at a time. Loading a second model pushes out the first.
8. **Try the model on five real examples of the job** before a role depends on it. Compare the result with a cloud model's. This is a check, not an eval suite.

## Which jobs fit

| Fits | Doesn't fit |
|---|---|
| Summarise one document that fits the context | Plan a project or hand out tasks |
| Sort or label short items | Long runs with many tools |
| Pull fields into a fixed form | Judge another agent's work |
| A first draft that a stronger model improves | Anything sent outside without a check |

Give a local model one step, a fixed output form and few tools or none. Ollama's own docs advise at least 64,000 tokens of context for agents. That rarely fits here.

## Pitfalls

- **Cut input without an error.** The model answers as if it had read everything. Count the tokens first, and refuse the job or split it.
- **"It works" from one lucky answer.** Small models vary. Check the form of every answer in code and allow one retry. Then send the job to a cloud model, if the owner allows that for this data.
- **A cold start that looks like a hang.** Loading takes time. Show "loading model" and allow for it in the timeout.
- **Local fallback to the cloud for private data.** The owner decides this per role. Never do it silently.
- **Free is not unlimited.** Record time and tokens, so a slow job shows up.

## Done when

- [ ] The chosen model runs with the context size we set, confirmed by `ollama ps`.
- [ ] Input that is too long is refused or split, never cut.
- [ ] With the runner stopped, the app says so and the rest keeps working.
- [ ] The computer stays usable during a local job.
