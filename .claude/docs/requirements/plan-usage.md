# How much of the plan is left: requirements

Status: a follow-up of the token usage. The owner asked on 25 December 2026 to build what is missing. The answers marked "assumed" need the owner's yes.

## Goal

The owner works through a Claude or ChatGPT plan. Mica shows how much of the plan is used and when it starts again, so the owner isn't surprised in the middle of the work.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Where is it shown? | On the Usage page, next to the numbers, or below them in a small window. Nowhere else | Assumed |
| 2 | Used or left? | "Used", in percent, for both programs. They count in different ways themselves | Assumed |
| 3 | Which limits? | Each one that the program names, with its length: 5 hours, 1 week, 30 days. Mica doesn't assume a length | Assumed |
| 4 | When does Mica ask? | When the Usage page opens, and at most once a minute. Never at the start | Assumed |
| 5 | Does asking use the plan? | No. Codex answers without a model. Claude Code isn't asked: it says it together with a normal answer | Assumed |
| 6 | What if a number is missing? | The page says "Not known" or "It did not say the percent". It never shows 0 instead | Assumed |
| 7 | What does Mica read and save? | Only the length, the percent, the restart time and the time of reading. It stays in memory, and is gone after closing Mica. No email, account or login | Assumed |

## How each program tells it

Checked on 25 December 2026:

| Program | How | What it gives |
|---|---|---|
| Codex 0.180.0 | `codex app-server`, the question [`account/rateLimits/read`](https://learn.chatgpt.com/docs/app-server). OpenAI calls it experimental | Percent, length and restart time |
| Claude Code 2.1.220 | `rate_limit_event` in the live output of each answer, described in the [Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript). So Mica now reads the live output for every answer | The restart time, and if the limit is reached. The percent is often missing |

## Acceptance criteria

- [x] The Usage page shows each limit of each program with a plan: its length, how much is used, when it starts again, and when it was read.
- [x] Codex gives real numbers on this computer.
- [x] Claude Code shows the restart time after its first answer. Before that, the page says why it isn't known.
- [x] A missing percent is never shown as 0, and a real 0 is shown as 0%.
- [x] After the restart time, an old number is not shown as if it were new.
- [x] Opening the page twice in a minute asks only once. Starting Mica and opening Settings ask nothing.
- [x] A program that fails or hangs doesn't block the page.
- [x] Without such a program, the page has no such part.
- [x] No email or account number reaches the page or the event log.
- [x] Claude Code shows the restart time after a real answer inside Mica (one short Haiku answer).

## Out of scope

A warning before the plan is used up, limits for a single model, bought credits, and stopping the work at a percent.

## Follow-ups for the owner

- Claude Code 2.1.273 and newer can give the full numbers with `/usage`, without waiting for an answer. This computer has 2.1.220. After `claude update`, Mica can learn it.
