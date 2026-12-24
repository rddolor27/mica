# The office is a map with buildings: requirements

Status: the owner described the buildings on 23 December 2026, and the map on 24 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The owner sees at a glance what every agent does, in every session, and can look at one floor or at everything.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | What is a floor? | One session. In the app a session is an idea. Each floor has its own team, and the orchestrator is on every floor | Owner |
| 2 | What is a building? | One project. Another project is another building | Owner |
| 3 | Where is it? | On the right side, and big | Owner |
| 4 | Can the owner see everything at once? | Yes. The office is a map with every building | Owner |
| 5 | Two sessions of one project at the same time? | Same building, one floor each. The owner also said "the same floor" once, so this needs a yes | Assumed |
| 6 | How does a building get its look? | All walls are the same dark stone, because the app has one colour. The roof comes from the project's name, so a project always looks the same | Assumed |
| 7 | Where do the requirements, the plan and the documents go? | Into a second tab in the middle, with the approval under them | Assumed |
| 8 | How does an idea get a project? | The owner chooses a project or types a new name when they start the idea. Ideas from before this change are in "General" | Assumed |
| 9 | Is the office there from the start? | No. It is off. The owner turns it on in Settings | Owner |
| 10 | Can the owner close it? | Yes, and open it again. Mica remembers it | Owner |
| 11 | What is on the map? | Each project is a building on a stack of thin mica sheets. A sign shows who needs the owner. The sheets under a building are green only while agents work there | Assumed |
| 12 | How does the owner see the agents? | A click on a building goes in and shows its floors. "Back to the map" goes out | Assumed |

## Acceptance criteria

- [x] After the first start there is no office and no button for it. Mica draws nothing for it.
- [x] The switch in Settings turns it on, and the map opens. The switch also turns it off again.
- [x] The map can be closed and opened again, and stays as it was after a restart.
- [x] A click on a building shows its floors. The open floor is in the middle.
- [x] A new idea adds a floor on top. Floor 1 is the oldest.
- [x] An idea in a new project gets its own building with another look.
- [x] Two ideas that work at the same time both move, each on its own floor.
- [x] The map shows every project, how many ideas it has and how many agents work there.
- [x] A floor that needs the owner stands out on the map and in the building.
- [x] The list on the left has the same projects, ideas and states, for the keyboard and a screen reader.
- [x] The owner can read the requirements, the plan or a document and approve it below, without leaving the page.
- [x] Ideas that were saved before this change still open.
- [x] A floor without work uses no processor time, and a floor outside the window is not drawn.

## Out of scope

Zooming and dragging the map, renaming, moving or deleting a project, sharing documents between ideas of one project, choosing the look of a building by hand, and agents that visit another floor.
