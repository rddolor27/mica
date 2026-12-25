# A section for the harness and a section for chat: requirements

Status: the owner asked on 25 December 2026 that AI usage gets its own page, and that Mica gets a section for the harness and a section for just a prompt. The same day the owner named that section "Chat", like the usual apps for talking to a model. The answers marked "assumed" need the owner's yes.

## Goal

The owner can ask one model something without starting the team, and finds each part of Mica in its own place.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which sections are there? | Harness and Chat, in the bar at the left. AI usage is a page of its own, next to them | Owner; the place is assumed |
| 2 | What is in Harness? | Everything that was there before: the team, one agent in a folder, one agent on the web, and the office | Assumed |
| 3 | What is in Chat? | The owner and one model. No team, no plan, no approvals, no files and no web | Assumed |
| 4 | Which model answers? | The owner chooses it next to Send. The first time it is the model of the lead, later the one of the newest chat | Assumed |
| 5 | Can the model change in the middle? | Yes, between two messages. The next model reads the same conversation | Assumed |
| 6 | What does the model get? | The owner's words as they are, and a short instruction from `roles/chat.md`. For a later message also the earlier ones, at most about 40,000 characters | Assumed |
| 7 | Are chats saved? | Yes, in the same event log as the ideas. They have their own list | Assumed |
| 8 | Do they count for the limits? | Yes: $2 for one chat with all its messages, and the limit for the day | Assumed |
| 9 | Where do their tokens show? | On the usage page, under "Your chats, without an agent", and in the data center | Assumed |
| 10 | Are they in the office? | No building and no floor, because no agent works on them | Assumed |

## Acceptance criteria

- [x] The bar at the left has Harness, Chat and Usage, and marks the open one.
- [x] In Chat there is no team, no idea and no office. In Harness there is no chat.
- [x] A message gets an answer from the chosen model, and nothing asks for an approval.
- [x] The next message knows the earlier ones, also after the model was changed.
- [x] Lists, tables, bold words and code in an answer look right, and Copy copies the answer as it was written.
- [x] Stop ends the answer. After a problem, the owner can try again or choose another model.
- [x] AI usage is a full page, not a window over the work. Going back shows the same work as before.
- [x] Each section remembers what was open, and Back in the browser works.
- [x] After closing and opening Mica, the chats are still there.
- [x] Ideas and their work from before look and work the same.

## Out of scope

Words that appear while the model still writes, files and web search in a chat, asking several models at once, and making an idea out of a chat.
