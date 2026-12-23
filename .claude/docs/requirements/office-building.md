# The office is a building: requirements

Status: the owner described it on 23 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The owner sees at a glance what every agent does, in every session, and can look at one floor or at everything.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | What is a floor? | One session. In the app a session is an idea. Each floor has its own team, and the orchestrator is on every floor | Owner |
| 2 | What is a building? | One project. Another project is another building | Owner |
| 3 | Where is it? | On the right side, and big | Owner |
| 4 | Can the owner see everything at once? | Yes, there is a view of the whole office | Owner |
| 5 | Two sessions of one project at the same time? | Same building, one floor each. The owner also said "the same floor" once, so this needs a yes | Assumed |
| 6 | How does a building get its look? | The wall colour comes from the order in which the projects started and the roof from the project's name, so a project always looks the same | Assumed |
| 7 | Where do the requirements, the plan and the documents go? | Into a second tab in the middle, with the approval under them | Assumed |
| 8 | How does an idea get a project? | The owner chooses a project or types a new name when they start the idea. Ideas from before this change are in "General" | Assumed |

## Acceptance criteria

- [x] The building of the open project fills the right side of the screen. The open floor is in the middle of it.
- [x] A new idea adds a floor on top. Floor 1 is the oldest.
- [x] An idea in a new project gets its own building with another look.
- [x] Two ideas that work at the same time both move, each on its own floor.
- [x] "See all buildings" shows every building and floor next to each other. A click on a floor opens it.
- [x] A floor that needs the owner stands out in both views, and the bar above the building names it when it is not the open floor.
- [x] The list on the left has the same projects, floors and states, for the keyboard and a screen reader.
- [x] The owner can read the requirements, the plan or a document and approve it below, without leaving the page.
- [x] Ideas that were saved before this change still open.
- [x] A floor without work uses no processor time, and a floor outside the window is not drawn.

## Out of scope

Renaming, moving or deleting a project, sharing documents between ideas of one project, choosing the look of a building by hand, and agents that visit another floor.
