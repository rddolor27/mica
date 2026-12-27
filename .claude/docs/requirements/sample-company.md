# Sample company: requirements

Status: on 27 December 2026 the owner chose a script, a button in Settings and new screenshots. The answers marked "assumed" need the owner's yes.

## Goal

See Mica at work before you give it work of your own: teams, plans, documents, chats and the office. It costs nothing.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | How does the owner open the sample? | With a script that fills a separate data folder, or with a button in Settings that loads it into the app | Owner |
| 2 | What is in it? | Two projects: "Sample flower shop" with the Marketing team and "Sample barber shop" with the Operations team. Each has two ideas. There are three chats | Assumed |
| 3 | Which model works on it? | Only the fake model. It plays texts that were written beforehand. A sample idea or chat never uses another model, also when the team does | Assumed |
| 4 | Who answers and approves? | Mica does it by itself, until each idea stops at a different point. From there the owner can go on by hand | Assumed |
| 5 | Can it be removed? | Yes, in the same place. The owner's own ideas and chats stay. A team stays too when the owner changed it, or when its project has an own idea | Assumed |
| 6 | Does it change settings? | It adds the two teams, only in their projects, and turns on the office. The office stays on after the sample is removed | Assumed |
| 7 | Where does the script put it? | In `sample-data/`, which git ignores. It runs on port 4701, so Mica itself can stay open | Assumed |
| 8 | Where do the screenshots go? | Outside the repo. They show the real app with the sample | Owner |

## Acceptance criteria

Checked on 27 December 2026 in the running app, never with the data of the owner. The last one is open: Mica starts from the files that the setup file would carry and loads the sample, but no new setup file was built.

- [x] "Load the sample" closes Settings and opens the first idea, and the owner can watch the team work on it.
- [x] After about 20 seconds, one idea is finished, and the others wait for answers, for a yes to the plan and for a yes to the documents.
- [x] A sample idea says that it is a sample and that no AI model works on it.
- [x] The owner can go on with each open sample idea by hand, up to its last document.
- [x] A sample idea uses only the fake model when the team uses a paid one.
- [x] "Remove the sample" takes away its ideas, chats and teams. Own ideas stay. A team stays when the owner changed it, or when its project has an own idea.
- [x] Unsaved changes in Settings are not lost: the button asks to save them first.
- [x] The script fills an empty folder, opens a filled one, and never touches `data/`.
- [ ] The setup file contains the sample.

## Out of scope

Deleting other ideas, a sample in another language, and a sample that a real model works on. For that, start a new idea in the project of the flower shop.

## Follow-ups for the owner

- `npm run sample` would be shorter than `node scripts/sample-company.ts`. It needs a line in `package.json`.
- After the sample was removed, an older version of the app can't open the saved work. Keep a copy of `data/` before you go back to one.
- When an update changes the texts of a ready team, a sample from before the update counts as changed by you. "Remove the sample" then leaves its team in Settings, and you can remove it there.
