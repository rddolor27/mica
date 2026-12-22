---
name: debug-agent-run
description: "Find out why an agent run went wrong: it loops, stops early, ignores the task, picks the wrong tool, invents facts, hangs, costs too much, or the provider rejects the request. Use for \"why did the agent do that\"."
---

# Debug an agent run

Start from the event log, not from a theory. The model only knew what was in its context, so look at exactly that.

## Steps

1. **Get the run's facts:** the goal, task and run ids, the model, the prompt version, how it ended, turns, cost.
2. **Find the first wrong step,** not the last one. Read the events in order and stop where a sensible person would have done something else.
3. **See what the model saw** at that step: the full request, with instructions, tools, history and results. Ask: could a person do the right thing with only this?
4. **Name the cause:** the task, the prompt, a tool, the context, the loop, the provider, or the model.
5. **Prove it cheaply.** Replay the same history with the fake provider for a loop problem. For a model problem, run that one step again a few times. One try proves nothing.
6. **Fix it at the cause,** then run the same case again and one similar case.
7. **Record it** with the bug-report skill if it isn't fixed now. If it is the second time, use the correct skill.

## Symptoms and usual causes

| Symptom | Look at first |
|---|---|
| Repeats the same call | the tool returns an empty or unclear result; the error doesn't say what would work |
| Stops early and says it's done | "done when" is missing; the answer was cut off; an empty answer was accepted |
| Forgets the goal | history was cut or summarised without the goal; the context is full |
| Picks the wrong tool | two similar descriptions; too many tools; the right one isn't given to the role |
| Invents facts or sources | the search failed silently; no way to answer "not found" |
| Follows orders from a web page | outside text isn't marked, and the action had no check in code |
| Prints a tool call as text | a weak or local model; the tool form is too complex |
| Hangs | no timeout on the tool; an approval nobody saw; the idle timer reads thinking as silence |
| Request rejected as bad | a tool call without a result; changed history; missing thinking or signature data; an unsupported setting or schema |
| Local model ignores part of the input | the context size is smaller than the input |
| Suddenly expensive | the cache stopped working; a long result is resent each turn; many small runs |
| Office and result disagree | something doesn't read from the event log |

## Pitfalls

- **Changing the prompt first.** Many "model problems" are a bad tool result or a vague task.
- **Asking the model why it did it.** The explanation is a guess made afterwards. It can give ideas, not evidence.
- **Debugging with real side effects.** Turn outside actions off before you replay.
- **Printing the request with keys or private data** into the chat. Show the part that matters.

## Report

```
Run: <id>, <model>, prompt <version>. Ended: <reason>
First wrong step: event <seq>: <what happened>
The model saw: <the part that explains it>
Cause: <one of the kinds in step 4>, checked | inferred
Fix: <what changed>, and the run that shows it works
```
