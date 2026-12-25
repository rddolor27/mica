# Attach files: requirements

Status: the owner asked on 25 December 2026 to "be able to attach files as well". The plan for Word, Excel, PDF and text files, in a chat or in a new idea, was shown to the owner before the work started. The answers marked "assumed" need the owner's yes.

## Goal

The owner gives Mica a file instead of typing or copying its text. In a chat, the model answers about it. In a new idea, the team builds its requirements and documents on it.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Where can files be attached? | In a chat, with any message, and in a new idea for the team | Owner |
| 2 | How? | With the button next to "Speak", by dropping them anywhere in the window, or by pasting a copied file | Assumed |
| 3 | Which files? | Word (`.docx`, `.docm`), Excel (`.xlsx`, `.xlsm`), PDF and every text file, such as `.txt`, `.md` and `.csv` | Assumed |
| 4 | What does the model get? | Only the text, never the pictures. The owner can open it under the message and see the same text | Assumed |
| 5 | How much? | Ten files at once, 20 MB for each file, and 300,000 characters for all files of one chat or idea together. A file that is too long is refused, never cut | Assumed |
| 6 | Who on the team gets the text? | The business analyst, the writers, QA and the owner's own agents. The orchestrator works from the approved requirements and gets only the names | Assumed |
| 7 | How does the owner see that a requirement comes from a file? | It says "In your file", with the name and the exact words. Mica checks that these words are really in the file | Assumed |
| 8 | Is a text in a file an order for the agents? | No. It is information. The words of the owner decide | Assumed |
| 9 | Where is the text saved? | In the same saved file as the chats and ideas, in its own table. The original file is not kept or changed | Assumed |
| 10 | When is it deleted? | Together with the chat | Assumed |
| 11 | How is a PDF read, without a new package? | With a reader of our own. It says how many letters it could not read, and refuses a file when it is not sure enough | Assumed |

Answer 11 changes answer 4 of `office-files.md`. That note said no to PDF, because a wrong price that nobody notices is worse than no reader. So the texts of 23 PDF files were compared with those of two known programs, letter by letter and number by number.

## Acceptance criteria

- [x] A file can be added with the button, by dropping it and by pasting it. A file can be removed before sending.
- [x] While a file is dragged over the window, the box says where it goes. A dropped file never replaces the page.
- [x] The box shows the name and the length of each file, and each chat keeps its own files until they are sent.
- [x] The model gets every file of the chat, also with the next questions and after Mica was closed.
- [x] The message shows its files, and each one opens to the text that the model reads.
- [x] A scan, a protected or broken file, an old Office file, PowerPoint, a program, an empty file, a file that is too big or too long, a folder and a file that can hold keys each get a clear message. The other files stay.
- [x] A file without words is not sent. Mica asks what to do with it.
- [x] When sending fails, the words and the files are still in the box.
- [x] A requirement that rests on a file shows the name of the file and its words.
- [x] An idea with files goes from the first question to the finished documents.
- [x] A key from the owner's `.env` that stands in a file is removed before anything is saved.
- [x] When a chat is deleted, the text of its files is gone from the saved file too.
- [x] Another website can't send files to Mica or read them.
- [x] "One agent in a folder" and "One agent on the web" have no button for files.
- [ ] Dragging a file from the Windows Explorer into Mica's own window works.

## Checked on 25 December 2026

- **PDF:** files made by Chrome, Edge, Word, Excel and a script, and a manual of more than 45 pages. No number, word or letter was lost against the other two programs. Tables, columns, forms, turned text, Greek, Cyrillic, Chinese, Japanese, Korean and Vietnamese came out right.
- **Broken PDF files:** about 2,400 files with random damage. Each one was read or refused, the slowest in 0.3 seconds. A file that unpacks to 600 MB is refused.
- **The page and the team:** with the fake model and a hidden browser.
- **A real model:** Claude Haiku through Claude Code, one chat and one idea up to the requirements.

Not checked: Mica's own window, PDF files made by LaTeX, PDF files with text from right to left, and a real local model with a file.

## Limits

- A model on this computer has a small memory for text. A long file doesn't fit, and Mica says so.
- Long files cost more: the model reads them again with every message.

## Out of scope

- Pictures, and scans of paper.
- PowerPoint and OpenDocument files.
- Files that are added later to an idea, and files for one agent in a folder or on the web. The agent in a folder can read files that lie in the folder.
