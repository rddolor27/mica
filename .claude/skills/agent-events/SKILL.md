---
name: agent-events
description: "Design or change the event log that records everything agents do, and what reads it: the office, run history, costs, debugging and restart. Use when adding an event, saving or loading a run, or showing live activity."
---

# The event log

There is one list of facts: what happened, in order. The office, the run history, the cost page and restart all read it. If two screens disagree, one of them isn't reading the log.

## Steps

1. **Use one outer form for every event:**

   | Field | Meaning |
   |---|---|
   | `seq` | position in the log; order comes from this, not from the clock |
   | `id`, `time`, `version` | unique id, UTC time, version of the event's form |
   | `goalId`, `taskId`, `runId`, `agentId` | who and what it belongs to |
   | `parentRunId` | which run started this one |
   | `type`, `data` | what happened |

2. **Name events as finished facts:** `run.started`, `model.requested`, `model.responded`, `tool.requested`, `approval.requested`, `approval.answered`, `tool.finished`, `task.stateChanged`, `deliverable.saved`, `cost.recorded`, `run.ended`. Add one only when something reads it.
3. **Save first, then show, then act.** An event is stored before a screen hears about it, and `tool.requested` before the tool runs.
4. **Never change or delete an event.** To correct something, add a new one.
5. **Build each view from events:** a small function takes the last state and an event and returns the new state. A view that breaks can be rebuilt from the log.
6. **Send live updates with `seq`.** A screen that reconnects asks for everything after the last number it saw.
7. **Keep live text apart.** Words that stream in are shown but not saved one by one. Save the complete message.
8. **Keep events small.** Long prompts, results and files are saved separately, and the event holds the name and size.
9. **Remove secrets before saving,** in the one function that writes events.
10. **Plan for old events.** When a form changes, raise `version` and keep reading the old one.

## Pitfalls

- **Inventing activity.** The office shows "searching" only because a search tool started. Never use a timer or a guess.
- **Runs that never end.** A crash leaves a run open. At startup, close open runs with `run.ended` and the reason "interrupted".
- **The clock for order.** Two events can share a millisecond, and the clock can jump.
- **A log per part.** One for the interface and one for debugging will drift apart.
- **Private data everywhere.** The log holds the owner's business content. It stays on this computer and out of git. The owner can delete a goal and everything under it: that is the one allowed deletion, and it is complete.
- **Copying a tracing standard too early.** OpenTelemetry is useful when there is a tool that reads it. Our form can be exported later.

## Done when

- [ ] Closing and reopening the app shows the same office, history and costs.
- [ ] A finished run can be replayed step by step from the log alone.
- [ ] A screen that was offline catches up with nothing missing and nothing twice.
- [ ] Searching the log for a known key value finds nothing.
