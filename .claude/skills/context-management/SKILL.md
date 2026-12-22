---
name: context-management
description: "Control what a model sees on each call: order for prompt caching, long tool results, long runs, compaction, memory between runs, shared documents. Use when a run gets too long, too expensive, slow, or forgets things."
---

# Context management

The context is everything sent to the model on one call. Every token in it is paid for again on each turn, and a full context makes answers worse. Keep in it what the next step needs.

## Steps

1. **Order it from stable to changing:** tools, role instructions, task, history, newest message. Providers cache the start of a request and charge much less for it. One changed character near the start loses the rest.
2. **Keep the start identical for the whole run.** No clock time, no random id, no "turns left" in the instructions. Tools always come in the same order. New facts go in a new message at the end.
3. **Know the numbers.** Read the context size from the model's data, and take the used size from the last response. For other text, use the provider's token counter. Counts differ between models.
4. **Handle big things outside the history.** Save long results and documents as files. Give the model the name, the size, a short summary and a tool to read a part.
5. **When the run gets long, choose one:**

   | Method | What it does | Use it when |
   |---|---|---|
   | Split the task | Fresh agents, small histories | the parts are independent; try this first |
   | Clear old tool results | Removes results that can be fetched again | many searches or file reads |
   | Compaction | A summary replaces older turns | the limit is close and the work must go on |
   | New run with a handover | A written brief starts a clean run | the goal changed, or the model changes |

   Use the provider's own version where it exists, because it keeps the history valid. For Claude, the `claude-api` skill has the details.
6. **Write a good summary:** the goal, the decisions and their reasons, what is done, what is open, the files with their names, and what was tried and failed. Keep the owner's own words for requirements.
7. **Memory between runs is files the owner can read,** per role and per project: preferences, facts, lessons. Load a short index and fetch the rest when needed. Every entry has a source and a date.

## Pitfalls

- **Cutting silently.** Text removed without a note makes the model sure of something false. Always say what was removed and where it is.
- **Splitting a tool call from its result.** Cut only between complete turns, or the next request fails.
- **Editing old turns in place.** It loses the cache, and some models then reject their own thinking.
- **Compacting too early.** Each compaction costs a call and loses detail. Set the point from the model's real size, and leave room for the summary itself.
- **Memory that keeps an attack alive.** Text from a web page saved to memory gives orders in every later run. Agents propose memory entries; outside content is never saved as an instruction.
- **Loading everything "to be safe".** All documents in every call cost money and hide the important ones.
- **A cache that never hits.** Look at the cached tokens in the usage. Zero on the second turn means something near the start changed, or the start is too short to cache.

## Done when

- [ ] From the second turn on, the usage shows cached tokens for providers that support it.
- [ ] A run longer than the context finishes and still follows the original goal.
- [ ] A long tool result is saved, shortened with a note, and can be read in parts.
- [ ] The owner can open, edit and delete every memory entry.
