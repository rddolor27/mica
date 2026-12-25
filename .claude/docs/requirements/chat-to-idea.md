# Turn a chat into an idea: requirements

Status: the owner asked on 25 December 2026 to "allow us to turn a chat into an idea". The answers marked "assumed" need the owner's yes.

## Goal

A thought often starts as a question to one model. When it becomes real work, the owner hands the whole chat to the team, without typing it again.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | How does it start? | With the button "Make this an idea", at the top right of a chat that has an answer | Assumed |
| 2 | What happens then? | The form for a new idea opens with the chat in it, like an attached file. The owner chooses the project, can add words and files, and presses Send. Nothing starts before that | Assumed |
| 3 | Must the owner write something? | No. The chat is enough. Without words, the idea gets the name of the chat | Assumed |
| 4 | What does the team get? | The whole chat and its files. In a very long chat, the oldest answers of the model are left out, and the text says so. The words of the owner are always complete | Assumed |
| 5 | Which words count as the owner's wish? | Only the owner's own lines. A suggestion of the model counts when the owner agreed to it | Assumed |
| 6 | Who reads the chat? | The business analyst and QA. After that, everything rests on the requirements that the owner approves | Assumed |
| 7 | What happens with the chat? | It stays as it is, and the owner can go on with it. The idea has its own copy, so later messages don't change the idea | Assumed |
| 8 | What if the chat is deleted later? | The copy in the idea stays. The question before the delete says so | Assumed |

## Acceptance criteria

- [x] The button is there after the first answer, and waits while the model answers.
- [x] It opens the form for a new idea, for the team, with the chat in the box. The chat can be taken out again.
- [x] Send works without words. The first message of the idea shows the chat, and it opens to the same text that the team reads.
- [x] The files of the chat go with it, and more files can be added.
- [x] The requirements quote the owner's words from the chat.
- [x] A suggestion that the owner refused in the chat does not become a requirement.
- [x] When sending fails, the chat and the files are still in the box.
- [x] When the chat goes on before Send, the box follows it. When the chat is deleted, it leaves the box.
- [x] After closing and opening Mica, and after the chat was deleted, the idea still has its copy.

Checked on 25 December 2026 with the fake model and a hidden browser, and once with Claude Haiku through Claude Code: a short chat with three suggestions, of which the owner chose one.

## Out of scope

- A chat for one agent in a folder or on the web, and a chat that goes into an idea that already exists.
- An idea that becomes a chat.
- Deleting an idea, and so the copy of the chat in it.
