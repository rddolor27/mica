---
name: budgets-and-cost
description: "Record what agents spend and stop them at a limit: token usage per provider, price data, limits per run, task, goal and day, warnings, the cost page. Use when adding a model price, a limit, or anything that shows or controls money."
---

# Budgets and cost

Every model call is real money from the owner's API accounts. A loop that goes wrong at night must stop itself.

## Steps

1. **Record usage for each call** in one form: new input, cache write, cache read, output with thinking included, and paid extras such as searches. Providers name and count these differently. Some include cached tokens in the input total and some don't, so check the docs before you add numbers up.
2. **Keep prices as data:** provider, model id, price for each kind of token, currency, rules by hour or size, the source link and the date. Copy them from the official price page, never from memory.
3. **Work out the cost when the call ends** and save it in the event. A later price change must not rewrite the past.
4. **Set limits at four levels:** run, task, goal, and day for everything. A month limit also helps. The owner sets the values; until then, use low ones and say so.
5. **Check before each call, not after.** Estimate the worst case: the input tokens plus the output limit. Reserve that amount, make the call, then replace it with the real cost. Agents that run at the same time share one count.
6. **Warn at 80 percent, stop at 100.** Stop means no new calls. The agent saves what it has, and the owner sees what it would take to continue.
7. **Show it where decisions happen:** on the agent, the task and the goal, and today's total on the main screen. Compare it with the provider's own page now and then.
8. **Set a spending limit at the provider too,** where that exists. It still works when our code has a bug. The owner does this in the provider's console.

## Lower the cost, in this order

1. Fix caching (context-management skill). It saves money and loses nothing.
2. Send less: shorter tool results, only the documents that are needed.
3. Stop wasted turns: repeated calls, vague tasks, QA loops without an end.
4. Use a smaller or local model, or a lower thinking level, for simple jobs. Check the result on real tasks.

Judge the cost of a finished task, not of one call. A cheap model that needs four tries isn't cheap.

## Pitfalls

- **An unknown price counted as zero.** A model without a price entry can't run until someone adds it.
- **Forgetting failed and stopped calls.** Many are still billed. If the usage is missing, record an estimate and mark it.
- **Only a limit per run.** An orchestrator can start fifty cheap runs.
- **Prices by the hour.** DeepSeek charges double at peak hours (checked 22 December 2026). Work out the price from the time of the call, in UTC.
- **Rounding too early.** Store small fractions of a cent, and round only on the screen.
- **Local models look free.** Record their time, because they block the queue and the computer.

## Done when

- [ ] A small goal's total matches the provider's page within a few percent.
- [ ] A goal with a very low limit stops before going over it, also with several agents running.
- [ ] The owner can see which agent and which task cost the most today.
- [ ] Every price entry has a link and a date.
