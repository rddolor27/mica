---
name: orchestration
description: "Build how agents work together: the orchestrator, handing out tasks, running agents in parallel, handing results back, QA and rework, asking the owner, stopping everything. Use when touching tasks, delegation or the company workflow."
---

# Orchestration

The orchestrator is an ordinary agent whose tools create and follow tasks. Code owns the task states and the limits. The model owns the plan.

## Steps

1. **Make the task a record, not a chat message:**

   | Field | Why |
   |---|---|
   | goal, and the bigger goal behind it | the agent sees why, not only what |
   | inputs, as links to files or earlier deliverables | nothing is retyped or lost |
   | done when, as a list that can be checked | QA checks the same list |
   | output: the form and where to save it | the next role can use it |
   | limits: turns, money, time | code stops it |
   | assignee, parent task, depends on, state | code can schedule it |

2. **Keep few states:** waiting, ready, running, needs the owner, in QA, done, failed, cancelled. Only code changes the state, and each change is an event.
3. **One agent per task.** Claim it in one step, so two agents can't take it.
4. **Give each agent a fresh history** with its task. It sees only what the task gives it, so the task must be complete. Don't paste the orchestrator's conversation.
5. **Return a short result and a file.** The deliverable is saved. The orchestrator gets a summary, the file's name, open problems, and what was not done.
6. **Limit the spread in code:** how many agents run at once, how deep tasks can nest, and how many tasks one goal may create. Start small: three at once, two levels.
7. **Use QA as a gate.** QA gets the task and the deliverable, not the author's reasoning. It answers pass or fail per criterion. A fail goes back with the reasons. After two failed rounds, ask the owner.
8. **Bring in the owner on purpose.** A question or an approval pauses that task only; the others go on. Put all questions in one list. No answer is never a yes.
9. **Handle failure where it happens.** The orchestrator hears what failed and why. It may retry once with a changed task, choose another role, or ask. The same task a third time is a loop.
10. **Stop means stop.** Stopping a goal stops every task under it and records what was finished.

## Pitfalls

- **A vague task.** "Research the market" returns a vague report. Most bad results start here, so read the task before you blame the agent.
- **Splitting work that belongs together.** If two agents must talk all the time, it is one task. Split where the work is independent.
- **The orchestrator does the work itself.** Its tools are for planning and tasks. Leave out the others.
- **It reports success that didn't happen.** The final summary uses task states and QA results from code, not the model's memory.
- **Agents that wait for each other.** Check for circles when a dependency is added.
- **Limits per agent only.** Ten agents within their limits can still empty the budget. Count the whole goal.
- **Rules that never reach the worker.** A rule in the orchestrator's prompt doesn't apply to the others. Put shared rules in every role.

## Done when

- [ ] One goal goes through analyst, researcher, writer and QA to a saved deliverable, and the event log shows each handover.
- [ ] Two independent tasks run at the same time; a dependent one waits.
- [ ] A forced QA fail comes back with reasons, is fixed, and stops after the limit.
- [ ] Stop ends every running task within seconds.
- [ ] After a restart, finished tasks stay finished and unfinished ones continue or wait for the owner.
