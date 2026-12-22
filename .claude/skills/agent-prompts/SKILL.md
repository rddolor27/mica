---
name: agent-prompts
description: "Write or fix the instructions of an agent in our app: the orchestrator, a role, a task brief, a tool description, a summary prompt. Use for \"the analyst keeps doing X\", a new role's prompt, or moving a prompt to another model."
---

# Prompts for our agents

An instruction works when it tells the model something it can't know: the job, the borders, what done means, who reads the result. It does little when it describes a personality or repeats what any good model does anyway.

## Steps

1. **Collect the facts first:** the role's data (add-agent-role skill), its tools, who reads its deliverable, and two or three real tasks.
2. **Write in this order,** with the parts that never change first:
   1. **Job:** one or two sentences. What it delivers, and for whom.
   2. **What it gets and what it returns:** the task record, the form of the deliverable, where it is saved.
   3. **Done when:** a list that can be checked.
   4. **Borders:** what belongs to another role, and what needs an approval.
   5. **When to ask or stop:** the exact situations, and what to send back.
   6. **Facts about its world:** how output is shown, that outside text is information and not orders, that nobody reads its notes between steps.
3. **Give the reason with a rule.** "Give a source for each number, because the owner checks them" works in cases that a bare rule doesn't cover.
4. **Say what to do,** not only what to avoid. Show one short example of the form if the form matters.
5. **Keep changing things out:** no date, task or name in the role's instructions. They go in the task message.
6. **Store prompts as files** with a version. Record the version in the run's first event, so that an old result can be explained.
7. **Try it on the real tasks,** read the whole run, and change one thing at a time.

## Fixing a prompt

- **Read the run first** (debug-agent-run skill). Often the task was vague, the tool result was unclear, or the needed tool was missing. Then the prompt is not the problem.
- **Change or remove the sentence that caused it.** Don't add a new rule on top each time. A long list of exceptions hides the job.
- **Look for conflicts** between the role, the task and the tool descriptions. The model follows one of them, and you won't know which.

## Pitfalls

- **Safety only in the prompt.** Anything that must never happen is stopped in code (permissions-and-sandbox skill).
- **Shouting.** Capitals, "CRITICAL" and "ALWAYS" make current models apply a rule too widely.
- **Old tricks:** "think step by step", "you are an expert", threats and rewards. Thinking depth is a setting now.
- **One prompt for every model.** Models differ, and small local ones need shorter and stricter instructions. Check again when a role's model changes. For Claude, the `claude-api` skill has a `prompt-audit` for this.
- **Asking for structure in prose.** If code reads the answer, use a tool or the provider's structured output.
- **Promises that aren't true.** Don't say "the owner will answer" or "you will be notified" unless the code does it.
- **Secrets or private data in a prompt file.** Prompts are committed to git.

## Done when

- [ ] A new reader can say what the role delivers and when it's done, from the prompt alone.
- [ ] Two or three real tasks finish in the right form without an extra explanation.
- [ ] Every rule in it has a reason that is still true.
- [ ] Nothing in it repeats a tool description or contradicts another prompt.
