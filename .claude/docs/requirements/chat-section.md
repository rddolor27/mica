# A section for the harness and a section for chat: requirements

Status: the owner asked on 25 December 2026 that AI usage gets its own page, and that Mica gets a section for the harness and a section for just a prompt. The same day the owner named that section "Chat", like the usual apps for talking to a model. Later that day the owner asked to "make it feel normal", like other apps for talking to a model. The answers marked "assumed" need the owner's yes.

## Goal

The owner can ask one model something without starting the team, and finds each part of Mica in its own place.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which sections are there? | Chat, Session and Team, in the bar at the left. AI usage is a page of its own, next to them. Changed on 26 December 2026; before, Session and Team were one section, called Harness. See `ways-to-work.md` | Owner; the place is assumed |
| 2 | What is outside Chat? | One agent in a folder or on the web is in Session. The ideas for the team are in Team. The office is in both | Assumed |
| 3 | What is in Chat? | The owner and one model. No team, no plan, no approvals and no web. Files can be attached, see `attach-files.md` | Assumed |
| 4 | Which model answers? | The owner chooses it next to Send. The first time it is the model of the lead, later the one of the newest chat | Assumed |
| 5 | Can the model change in the middle? | Yes, between two messages. The next model reads the same conversation | Assumed |
| 6 | What does the model get? | The owner's words as they are, and a short instruction from `roles/chat.md`. For a later message also the earlier ones, at most about 40,000 characters | Assumed |
| 7 | Are chats saved? | Yes, in the same event log as the ideas. They have their own list | Assumed |
| 8 | Do they count for the limits? | Yes: $2 for one chat with all its messages, and the limit for the day | Assumed |
| 9 | Where do their tokens show? | On the usage page, under "Your chats, without an agent", and in the data center | Assumed |
| 10 | Are they in the office? | No building and no floor, because no agent works on them | Assumed |
| 11 | What makes it feel normal? | Words that appear while the model writes, Enter to send, a box that stays, and a list where chats can be found, renamed and deleted | Owner asked; the details are assumed |
| 12 | Which models show their words at once? | Claude Code, Ollama and Strata. The others show the whole answer when it is ready | Assumed |
| 13 | What does Enter do during an answer? | Nothing. The text stays in the box, and the owner sends it later | Assumed |
| 14 | What happens to an answer that was stopped? | It stays, and the model knows that it was cut off | Assumed |
| 15 | What does "delete" remove? | All text of the chat, for good. The day, the model, the tokens and the cost stay, so that the limit of the day and the usage page are still right | Assumed |

## Acceptance criteria

- [x] The bar at the left has Chat, Session, Team and Usage, and marks the open one.
- [x] In Chat there is no team, no idea and no office. In Session and Team there is no chat.
- [x] A message gets an answer from the chosen model, and nothing asks for an approval.
- [x] The next message knows the earlier ones, also after the model was changed.
- [x] Lists, tables, bold words and code in an answer look right, and Copy copies the answer as it was written.
- [x] Stop ends the answer. After a problem, the owner can try again or choose another model.
- [x] AI usage is a full page, not a window over the work. Going back shows the same work as before.
- [x] Each section remembers what was open, and Back in the browser works.
- [x] After closing and opening Mica, the chats are still there.
- [x] Ideas and their work from before look and work the same.
- [x] The words of an answer appear one after another. A page that is opened in the middle shows the words so far.
- [x] Enter sends, Shift + Enter makes a new line, and the box has the focus again after sending.
- [x] The owner can type during an answer. Each chat keeps its own unsent text while Mica is open.
- [x] The page follows the answer. It stays still when the owner reads something higher up.
- [x] Stop keeps the part that was written, and Try again starts a new answer.
- [x] Search finds a chat by its name and by its text.
- [x] A chat can be renamed. A deleted chat is gone from the list, and its text is gone from the saved file.
- [x] After a delete, the tokens and the cost of the day are the same as before.

## Out of scope

Web search in a chat, asking several models at once, changing a message that was sent, and renaming or deleting an idea.
