# Word and Excel files: requirements

Status: part of "go start building everything that is missing", which the owner asked for on 25 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

Business work lives in Word and Excel. An agent in a folder can read these files, and the owner can save a finished document of the team as a Word file.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which files can an agent read? | Word (`.docx`, `.docm`) and Excel (`.xlsx`, `.xlsm`), up to 20 MB, through the same tools as text files | Assumed |
| 2 | What does the agent see? | Plain text. Word: headings, lists with their numbers, and tables. Excel: one table for each sheet, with the column letters and row numbers | Assumed |
| 3 | What happens with things that are not shown? | The text says so, for example that a Word file has footnotes or that a sheet has charts | Assumed |
| 4 | What about PDF? | Not now. A PDF gets a clear refusal. A reader that gets a price wrong without anyone noticing is worse than no reader | Assumed |
| 5 | Can an agent change or make a Word or Excel file? | No, only read it. `write_file` refuses a name such as `plan.docx`, because plain text in it would not open | Assumed |
| 6 | How does the owner save a document? | "Save as Word" stands next to "Copy" in the documents of an idea | Assumed |
| 7 | Can a document of the team have tables? | Yes. The page shows them as tables, and the Word file has real tables | Assumed |
| 8 | Does this need a new package? | No. Node.js can unpack and pack the files | Assumed |

## Acceptance criteria

- [x] `read_file` and `search_files` open Word and Excel files made by Word, by Excel and by another program.
- [x] Headings, bullets, numbers such as "1) a) b) 2)", tables, dates, times, percent and money come out right.
- [x] A formula without a saved result says so. A hidden sheet is marked. A sheet that is too big is cut and says so.
- [x] Old files (`.doc`, `.xls`), PDF, PowerPoint and files with a password get a message that says what to do or what is wrong.
- [x] A broken file gives a clear message and Mica keeps running.
- [x] A small file that unpacks to something huge is refused. So are own definitions (entities) in a file and paths that lead out of it.
- [x] Links in a file to the internet or to other files are never opened, and macros are never run.
- [x] "Save as Word" gives a file with the title of the document as its name. Word opens it without a repair message.
- [x] The Word file has a title, headings, bullets and tables in Word's own styles, so the owner can change the look.
- [x] An unknown document is "not found", and another website can't fetch a document.
- [ ] "Save as Word" works in Mica's own window.

Checked on 25 December 2026 with files that were made for this, the fake model, a hidden browser, and Word and Excel without a window. No real model was used, so nobody has seen yet how well a real model writes tables.

Not checked: Mica's own window. Its code doesn't stop downloads, so the normal download of the window should appear.

## Limits

| What | Limit |
|---|---|
| Size of the file | 20 MB |
| Size after unpacking | 40 MB |
| Text that comes out | 10 million characters |
| Excel | 100,000 cells in a file, 20,000 rows and 100 columns in a sheet |

## Out of scope

- PDF, PowerPoint and OpenDocument files.
- Writing Word or Excel files in a folder.
- Pictures, charts, footnotes, comments, headers and footers in the text for the agent.

## Follow-ups for the owner

- **Add files to a new idea.** This needs more than a small change: a place for the text of the files outside the event log, a new field in the event, a larger upload, the text in every run of the analyst, a line in the conversation, and a rule for when the text is deleted.
- **PDF.** A good reader needs fonts, letter tables and the order of the text on the page. An existing package would be the honest way, and that needs the owner's yes.
- **A Word file as the result of work in a folder.** "Save as Word" is only there for documents of the team.
