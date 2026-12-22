---
name: agent-loop
description: "Build or change the loop that runs one agent: model call, tool calls, results, repeat, stop. Covers stop reasons, limits, Stop button, retries, streaming and restart. Use when touching how a run starts, continues or ends."
---

# The agent loop

One run is: send the history to the model, run the tools it asks for, add the results, repeat until it is done. The model decides the steps. The loop decides when it must stop.

## Steps

1. **Turn every ending into one of our own end states** in the provider adapter, so the loop never reads a provider's names:

   | State | What the loop does |
   |---|---|
   | tool calls | run them, add the results, continue |
   | finished | check that there is an answer, then end the run |
   | cut off (output limit) | never run a half-written tool call; continue or fail with that reason |
   | refused | end the run and show the reason; don't resend the same request |
   | paused by the provider | send the history back unchanged and continue |
   | error | retry if step 5 allows it, otherwise fail with the cause |

   Read the end state before you read the content. An unknown value is an error, not "finished".
2. **Only add to the history.** Store the model's message exactly as it came, with its thinking, reasoning and signature fields. Providers check these or need them (add-provider skill).
3. **Give every tool call exactly one result,** in the order the provider expects, all in the next message. A failed, refused, timed-out or cancelled call gets a result that says so. One missing result makes the next request fail.
4. **Set limits in code:** turns, money, wall-clock time, and repeats of the same call with the same input. When a limit ends the run, record which one. Tell the agent its turn limit in the first message, so it can plan.
5. **Retry only what can succeed:** lost connection, timeout, rate limit, server error. Wait as long as the provider says, with a maximum. Official SDKs already retry, so don't add a second layer on top. Never retry a bad request, a wrong key or an empty balance. Never repeat a tool with outside effects automatically.
6. **Make Stop work everywhere.** One cancel signal reaches the model request, the running tool and every task below it. After Stop, write the missing results and the final event.
7. **Stream, but act on complete data.** Show text as it arrives. Parse a tool call only when it is complete, and check it against its schema. An idle timer resets on any stream event, because a model that is thinking may send no text for minutes.
8. **Save before you act.** Write the event for a tool call before running it, and its result right after. After a restart, a call with no result is "unknown": ask, or check the outside state. Don't run it again blindly.

## What breaks loops

- **"No tool call" read as success.** The model may have been cut off, refused, or returned nothing. An empty final answer is a failure, unless the deliverable was made with a tool.
- **Limits only in the prompt.** The model can't count its own turns or money reliably.
- **Editing old messages** to save space or fix a mistake. It breaks caching, and some models reject the history. Add a new message instead (context-management skill).
- **Two loops on one history.** One run has one owner. A message from the owner during a turn waits in a queue and is added at the next safe point.
- **Parallel tools that aren't safe together.** Run calls in parallel only when each tool says it is safe.
- **A generic "something went wrong".** The model can't fix what it can't see. Return the real error, without secrets.

## Done when

- [ ] Each end state above was seen, or forced with the fake provider, and ends correctly.
- [ ] Stop works during a model answer and during a tool, and nothing keeps running.
- [ ] A run stopped by a limit says which limit.
- [ ] Killing the app in the middle of a tool call and restarting repeats no outside action.
- [ ] The event log alone explains what happened.
