---
name: add-agent-role
description: "Add or change a role in the agent company, such as orchestrator, business analyst, researcher, writer or QA: its job, deliverables, tools, model, budget and when it must ask. Use for \"add a marketing agent\" or \"change what QA does\"."
---

# Add a role

A role is a job description stored as data: what it delivers, what it may use, and when it must ask. Adding one should need no new code.

## Does it need its own agent?

A separate agent costs a handover, and handovers lose detail. Make a new role when at least one of these is true:

- it needs **different tools or permissions,** such as the only role that may send email;
- it needs a **fresh view,** such as QA, which must not see the writer's reasoning;
- it can **run at the same time** as others, such as three research questions;
- it can use a **cheaper or local model** for a simple job.

If only the title differs, give the existing role a new type of task instead. Tell the owner when a requested role falls in this group, and let them choose: a visible person in the office can be reason enough.

## Steps

1. **Fill in the role:**

   | Field | Example for a business analyst |
   |---|---|
   | `id`, `title` | `business-analyst`, Business Analyst |
   | `purpose` | Turns a goal into clear, checkable requirements |
   | `deliverables` | Requirements document in the agreed form |
   | `doneWhen` | Every requirement can be checked; open questions are listed |
   | `tools` | read files, search the web, save a document, ask the owner |
   | `model`, `effort` | a setting that names a model from the provider list |
   | `limits` | turns, money, time per task |
   | `reportsTo` | orchestrator |
   | `asksWhen` | the goal is unclear, sources disagree, the budget is nearly used |

2. **Write the instructions** with the agent-prompts skill.
3. **Give it the fewest tools** that let it finish. Add one when a real task shows the need.
4. **Choose the model by the job.** The orchestrator and QA need strong judgment. Sorting and summaries can run locally.
5. **Tell the orchestrator about it** in one or two lines: what to send it, what not to send it, what comes back.
6. **Give it a place in the office:** a desk, a name and a look (office-view skill).
7. **Run one real task** from goal to deliverable, and read the whole event log.

## A starting team for business work

| Role | Delivers | Note |
|---|---|---|
| Orchestrator | A plan, tasks, a final summary for the owner | Does no research or writing itself |
| Business analyst | Requirements, process descriptions, open questions | The first role the owner talks to. Says what it understood, then asks |
| Researcher | Findings with sources and dates | Can run several at once |
| Writer | The report or document | Gets findings, not raw web pages |
| QA | Pass or fail against the task's criteria, with reasons | Sees the task and the deliverable only |

Version 1 uses three of these: orchestrator, business analyst and QA. The analyst does the research itself (`.claude/docs/PRODUCT.md`). Add the others when a real job needs them.

## Pitfalls

- **A personality in place of a job.** "You are a world-class analyst with 20 years of experience" changes little. The deliverable and the "done when" list change a lot.
- **QA that wants to please.** Ask it to find what fails each criterion and to quote the place. "No problems found" is a valid answer.
- **Roles that overlap.** Then the orchestrator guesses. State the border in both roles.
- **Two roles that write the same document.** One document has one owner at a time.

## Done when

- [ ] The role is added by data and instructions only.
- [ ] It finishes one real task inside its limits, and its deliverable meets `doneWhen`.
- [ ] It asks when it should, and refuses work outside its job by reporting back.
- [ ] The orchestrator chooses it for the right tasks and not for its neighbour's.
