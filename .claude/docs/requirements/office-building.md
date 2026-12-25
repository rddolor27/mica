# The office is a map with buildings: requirements

Status: the owner described the buildings on 23 December 2026, and the map, the big rooms, the zoom and the agents that stand up on 24 December 2026. The answers marked "assumed" need the owner's yes.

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
| 11 | What is on the map? | Each project is a building on a stack of thin mica sheets. A sign shows who needs the owner. The sheets under a building have the main colour only while agents work there | Assumed |
| 12 | How does the owner see the agents? | A click on a building goes in and shows its floors. "Back to the map" goes out | Assumed |
| 13 | What if the team is large? | The office is big and can be scrolled | Owner |
| 14 | How does the owner see what an agent does? | By zooming in | Owner |
| 15 | What do agents without work do? | They stand up and move. They don't only sit | Owner |
| 16 | How must it look? | Not generic | Owner |
| 17 | How does the zoom work? | Buttons, Ctrl and the mouse wheel, and the keys +, − and 0. Far away there are only names. Close by the label also shows the task | Assumed |
| 18 | How is a large team placed? | Rows of three to six desks, with a place to rest after every second row | Assumed |
| 19 | What makes a floor its own? | Four kinds of rooms with their own walls, floors and furniture. Each role has its own desk. The board on the wall shows the real tasks | Assumed |
| 20 | Can resting look like work? | No. An agent without work never types, reads or searches. Its label says "Resting" or the last thing it finished | Assumed |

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
- [x] A floor outside the window is not drawn, and agents without work use little processor time.
- [x] With 34 agents every label can be read, and the owner can scroll and drag to every desk.
- [x] Zooming keeps the place under the mouse where it is. The percent button fits the building again.
- [x] Agents without work stand, walk, drink coffee, talk or sleep. No two stand in the same place, and nobody walks through a desk.
- [x] When work comes, the label changes at once and the agent is at its desk within two seconds.
- [x] An agent that needs the owner goes before everything else, and the office scrolls to it.
- [x] A click on an agent opens its card, also when it walks around.
- [x] With "reduce motion" on in Windows, nobody moves.

Checked on 24 December 2026 with the fake model, in a hidden browser, with teams of 3 to 34 agents. With 34 agents in view the page used about 5% of one processor core. Not checked: a real mouse and a touch screen.

## Out of scope

Zooming the map with the buildings, renaming, moving or deleting a project, sharing documents between ideas of one project, choosing the look of a building by hand, and agents that visit another floor.
