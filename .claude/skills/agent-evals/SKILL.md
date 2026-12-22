---
name: agent-evals
description: "Measure whether an agent, prompt or model does its job, and whether a change made it better: a small set of real tasks, checks, scores, cost. Only when the owner asks for an eval, a comparison or a benchmark, because it costs money."
---

# Evals for agents

An eval is a fixed set of tasks with a way to score the results. It answers "is the new version better?" with numbers and not with one lucky run.

**Owner first.** Evals count as tests and cost API money. Start only when the owner asks, and get a yes to the plan and the price before the first paid run.

## Steps

1. **Write the question down.** "Can a local model do the summaries?" or "Is the new analyst prompt better?" One question per eval.
2. **Collect 10 to 20 real tasks.** Take them from real runs, with failures and hard cases included. Remove private data that doesn't need to be there. Put a few aside and don't look at them while you improve things.
3. **Choose checks, the simplest that works:**

   | Check | Good for |
   |---|---|
   | Code | the form, required sections, links that work, numbers that add up, limits kept |
   | A known right answer | extraction, sorting |
   | The owner's judgment | tone, usefulness; a few cases, compared side by side without names |
   | A model as judge | many texts, against a written list of criteria |

4. **If a model judges,** give it the criteria one by one and ask for pass or fail with a quote. Use a different model from the one that wrote the text. First compare it with the owner's judgment on about ten cases. If they disagree often, fix the criteria.
5. **Estimate the price:** tasks × versions × repeats × the cost of one run. Show it to the owner.
6. **Run each task at least three times.** The same input gives different results. Start every run clean, with no memory from the last one.
7. **Compare against the current version** on the same tasks. Report passes out of the total, the cost per finished task, the time, and which tasks changed.
8. **Read the failures.** The number says that something is wrong. The run says what.
9. **Keep the tasks, scores and prompt versions** together, so the next change can use them.

## Pitfalls

- **A small difference taken as proof.** With 15 tasks, one or two more passes is chance. Say "no clear difference".
- **Scoring the path, not the result.** Agents find different good ways. Check the deliverable. Check steps only for safety and cost.
- **A judge that likes long texts** or its own style. Hide which version is which, and switch their order.
- **Tuning to the tasks.** If the score rises and real work doesn't get better, the set is worn out. Use the tasks you put aside.
- **Infrastructure errors counted as failures.** A rate limit is not a bad answer. Count them apart.
- **Real side effects.** Evals run with outside actions turned off.

## Done when

- [ ] The owner agreed to the question, the checks and the price before the run.
- [ ] The report gives the answer in one sentence, then passes, cost and time for each version.
- [ ] Someone else can run it again with the saved tasks and settings.
- [ ] It says how sure the result is.
