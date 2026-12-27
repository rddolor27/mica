# Token usage: requirements

Status: the owner asked on 25 December 2026 to track the token usage, to summarize it, and for a view like a warehouse, where the tokens are a data center. The answers marked "assumed" need the owner's yes.

## Goal

The owner sees how many tokens the agents use: today, over time, and by which model, agent and idea. With a plan or a local model the cost is $0, so tokens are the only number that shows how much was used.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Track tokens? | Yes | Owner |
| 2 | Where is it shown? | On a page of its own, "AI usage". "Usage" in the bar at the left opens it, or a click on today's total in the line at the bottom | Owner; the two ways in are assumed |
| 3 | What can the owner choose there? | The time: today, 7 days, 30 days or all. The list: by model, by agent, or by idea or chat | Assumed |
| 4 | Which numbers? | All tokens, and how many were written, read, and read from the cache. Plus the cost and the number of answers | Assumed |
| 5 | Does it count work from before? | Yes. Mica already saved these numbers with every answer | Assumed |
| 6 | What about answers that failed or were stopped? | The provider sends no number for them. The page says how many there were, and doesn't guess | Assumed |
| 7 | Is there a limit on tokens? | No. The limits in dollars stay as they are | Assumed |
| 8 | Can it be summarized? | Yes: a few plain sentences for the chosen time, with a button to copy them | Owner; the form is assumed |
| 9 | Who writes the summary? | Mica itself, from the numbers. No model is called, so it costs nothing and can't invent a number | Assumed |
| 10 | What is the warehouse view? | A "Data center" on the office map. Inside, each model has a row of servers, and each server stands for the same number of tokens | Owner; the form is assumed |
| 11 | When do its lights blink? | Only while that model is really being called | Assumed |
| 12 | What do the numbers of Claude Code and Codex include? | Everything the program used for the answer: its own instructions, its steps, and for Claude Code also its helpers, such as a web search. Claude Code's numbers from before 25 December 2026 are too low, because Mica missed those steps | Assumed |
| 13 | How does the page look? | Like Claude's usage pages: boxes and a bar graph (26 December 2026). Only the layout is borrowed | Owner; the form is assumed |
| 14 | What is in the boxes? | One box for each limit of a plan, with a bar. One for each main number. One each for the graph, the summary and the list | Assumed |
| 15 | What does one bar of the graph show? | An hour, a day or a month, split into written, read, and read from the cache, in three shades of the main colour | Assumed |
| 16 | Are the tokens saved per hour? | Yes (27 December 2026) | Owner |
| 17 | How far back can the owner look? | Everything, because it is all on this computer. "All" has no limit of 30 days | Owner |
| 18 | How does the owner reach the hours of an older day? | A click on a month opens its days, and a click on a day opens its hours | Assumed |
| 19 | What about chats that were deleted before the hours were saved? | They count in the boxes. The page says how many tokens the graph by hour leaves out | Assumed |
| 20 | Can the owner look at some models only? | Yes: first the provider, such as Claude, ChatGPT or Grok, then the kind of model, such as Opus or Sonnet (27 December 2026) | Owner |
| 21 | Where does a model belong that runs through a plan or on this computer? | To the one who made it. Opus in Claude Code and Opus with an API key are both under Claude, and Qwen on Ollama is under Qwen. "Mica Engine (automatic)" has its own button, because Mica doesn't save which model answered | Assumed |
| 22 | What about a model that Mica can't place? | It is under "Other", so no token is lost | Assumed |

## Acceptance criteria

- [x] The line at the bottom shows the tokens of today, and it changes while agents work.
- [x] The page shows the totals, the graph, and the list by model, agent or idea.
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
- [x] The plans, the main numbers, the graph, the summary and the list each stand in a box.
- [x] The bars add up to the numbers in the boxes for each time. Pointing at a bar shows its parts.
- [x] Today shows 24 hours, and work from before this change has its hours too.
- [x] "All" starts with the first answer. After about three months, one bar is one month.
- [x] A click on a bar opens it, the boxes and the summary follow, and one click goes back.
- [x] A chat that is deleted now keeps its hours, and its text is still gone.
- [x] The boxes, the graph, the summary, the list and the copied text follow the chosen models, and say which ones they count.
- [x] The kinds of one provider add up to that provider, and all providers add up to all models.
- [x] The filter stays while new work comes in, and when a bar is opened.
- [x] With one model only, there is no filter to choose.
- [x] The three shades can be told apart in each of the four main colours.
- [x] The page fits a small window, also with very long names.

## Out of scope

A limit on tokens, a file to download, and the short messages of the Check button in Settings (they belong to no idea).

## Follow-ups for the owner

- How much of the Claude or ChatGPT plan is used has its own page: [plan-usage.md](plan-usage.md).
