# Token usage: requirements

Status: the owner asked on 25 December 2026 to track the token usage, to summarize it, and for a view like a warehouse, where the tokens are a data center. The answers marked "assumed" need the owner's yes.

## Goal

The owner sees how many tokens the agents use: today, over time, and by which model, agent and idea. With a plan or a local model the cost is $0, so tokens are the only number that shows how much was used.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Track tokens? | Yes | Owner |
| 2 | Where is it shown? | Today's total in the line at the bottom. A click, or "Usage" in the bar at the left, opens a page with the details | Assumed |
| 3 | What can the owner choose there? | The time: today, 7 days, 30 days or all. The list: by model, by agent or by idea | Assumed |
| 4 | Which numbers? | All tokens, and how many were read, read again from the cache, and written. Plus the cost and the number of answers | Assumed |
| 5 | Does it count work from before? | Yes. Mica already saved these numbers with every answer | Assumed |
| 6 | What about answers that failed or were stopped? | The provider sends no number for them. The page says how many there were, and doesn't guess | Assumed |
| 7 | Is there a limit on tokens? | No. The limits in dollars stay as they are | Assumed |
| 8 | Can it be summarized? | Yes: a few plain sentences for the chosen time, with a button to copy them | Owner; the form is assumed |
| 9 | Who writes the summary? | Mica itself, from the numbers. No model is called, so it costs nothing and can't invent a number | Assumed |
| 10 | What is the warehouse view? | A "Data center" on the office map. Inside, each model has a row of servers, and each server stands for the same number of tokens | Owner; the form is assumed |
| 11 | When do its lights blink? | Only while that model is really being called | Assumed |
| 12 | What do the numbers of Claude Code and Codex include? | Everything the program used for the answer: its own instructions, its steps, and for Claude Code also its helpers, such as a web search. Claude Code's numbers from before 25 December 2026 are too low, because Mica missed those steps | Assumed |

## Acceptance criteria

- [x] The line at the bottom shows the tokens of today, and it changes while agents work.
- [x] The page shows the totals, one bar for each day, and the list by model, agent or idea.
- [x] The totals are the same in each list, and the same as the sum in the event log.
- [x] Work that was saved before this change is counted.
- [x] A failed or stopped answer is named, and not counted as zero without saying so.
- [x] A second agent of the same role, an agent of the owner and a model that is gone still have a name.
- [x] Without any work, the page says so.
- [x] The summary says the total, who used the most, which model did the most, and how it compares with the time before. Its numbers are the numbers of the page.
- [x] Copy puts the summary and the lists in the clipboard as plain text.
- [x] The data center stands on the map as soon as there are tokens. Each model has a row, and the biggest use has the most servers.
- [x] The tokens of today are bright in the data center, and the older ones dim.
- [x] The names and numbers in the data center are real text, for a screen reader too.
- [x] After closing and opening Mica, the numbers are the same.

## Out of scope

A limit on tokens, a file to download, and the short messages of the Check button in Settings (they belong to no idea).

## Follow-ups for the owner

- Show how much of the Claude or ChatGPT plan is left. Both programs have an official way to ask, without reading login files (checked on 25 December 2026):
  - Codex: `codex app-server`, the question `account/rateLimits/read`. It is marked as experimental.
  - Claude Code: `rate_limit_event` in its live output, which doesn't always say the percentage. From version 2.1.273 on, `/usage` gives the full numbers.
