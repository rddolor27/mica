---
name: verify
description: "Check a change by running it, without automated tests: build, start, use the feature, read the event log, try Stop and failures, check the cost. Use after implementing or for \"does it work\"."
---

# Verify by running it

The project has no automated tests unless the owner asks (`.claude/rules/testing-policy.md`). Never claim a check you didn't run.

## 1. Build and start

Find the commands in the project's own files, such as the scripts in `package.json`. If there are none yet, say so. Zero errors, including type errors. Then start the app and read its output for errors and warnings.

## 2. Use the feature

Do what the owner would do, for each acceptance criterion in `.claude/docs/requirements/` or each thing the request named. For the interface, use the browser tools or the app's own window. Never capture the desktop.

- **First with the fake provider,** if there is one. It is free and gives the same answer every time.
- **Then once with a real model,** if the change touches prompts, tools or a provider. Use a cheap model and a short input.

## 3. Read the event log

It must tell the same story as the screen: every tool call has a result, the run has an end, the cost is recorded, and no key or private text is where it shouldn't be.

## 4. Try to break it

Pick the ones this change can affect:

- Stop during an answer and during a tool;
- a tool that fails, hangs, or returns far too much;
- a wrong or missing key, no internet, the local model runner turned off;
- a turn limit or a money limit set very low;
- an approval that is refused or ignored;
- closing the app in the middle of a run, then opening it again;
- opening a run that was saved before the change.

Outside actions stay off, or go to a harmless target.

## 5. Report

```
Build: ✔ | ✘ … | not run (why)
Start: ✔ | ✘ …
Feature:
  1. <criterion> → works, seen in <event or screen> | ✘ … | for the owner: <how>
Event log: ✔ matches | ✘ …
Broken on purpose: <case> → <what happened>
Paid calls: <n> on <model>, about $<cost>
Not checked: …
```

For a fuller pass, give it to the `verifier` agent.
