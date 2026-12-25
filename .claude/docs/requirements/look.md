# The look of Mica: requirements

Status: the second look, built on 24 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The owner said on 24 December 2026 that the first look was "SO GENERIC". Mica should look "LIKE OBSIDION OR BASALT OR A MIXTURE", with the look of all of them together, and use their open source code where it helps.

The same day the owner asked for another logo, and for "a single color maybe green" on a black background.

On 25 December 2026 the owner asked for another colour than green, saw pictures of gold, ice blue and lilac, and chose: "default is blue", and it can be changed to gold, lilac and the current green.

Then the owner liked the look, but not the round lines behind it, because they are Basalt's. Mica needs "our own": something similar, with shapes or lines.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which look? | A mixture of Obsidian and Basalt, with ideas from LM Studio | Owner |
| 2 | Which colours? | One main colour on black. Ice blue at first. Settings, then Colour, changes it to gold, lilac or green | Owner |
| 3 | Which logo? | A new one. The owner said "choose it": an M in the main colour, cut from a block of mica, with one thin sheet that lifts off | Owner asked, Claude chose |
| 4 | Is the office always there? | No. It is a map, off at first. The owner turns it on in Settings, and can close and open it. See `office-building.md` | Owner |
| 5 | May a second colour show? | Only red, and only when something went wrong. The characters keep natural hair and skin | Assumed |
| 6 | Light or dark? | Dark only. A black background was asked for, so the light version is gone | Assumed |
| 7 | What is behind the start screen and on the map? | Our own drawing, with shapes or lines, and nothing round | Owner |
| 8 | Which drawing? | Stacks of thin mica sheets with straight edges, like the logo | Claude chose |
| 9 | What does the main colour mean? | A solid area is the owner's turn, or the main button. Lines and a mark that blinks are agents at work | Assumed |
| 10 | What follows the main colour? | Everything: the buttons, the greys, the logo, the drawing behind the page and the office. Hair, skin and red stay | Assumed |
| 11 | When does a new colour show? | After Save, right away and without a restart. What the owner typed stays | Assumed |
| 12 | And the icon of the program in Windows? | It is part of the program file, so it stays ice blue | Assumed |

## What comes from where

| From | What | How |
|---|---|---|
| Basalt | The Geist fonts | Two font files (SIL OFL 1.1) |
| Basalt | Small labels in a typewriter font, hexagons as marks, the line at the bottom, the speaker's name beside the text | Idea |
| Obsidian | The narrow bar with icons at the left, projects as folders, tabs in the title bar, the path above the text, two panes side by side | Idea. Obsidian is not open source |
| LM Studio | The big text box in the middle of the start screen, settings with a list at the side and switches | Idea. LM Studio is not open source |

Names, logos and icons of these projects are not used. The licence of the fonts is in `THIRD_PARTY_NOTICES.md`.

## Acceptance criteria

- [x] Every screen is black with one main colour. Red shows only when something had a problem.
- [x] Mica opens in ice blue, also with settings from before. Settings, then Colour, offers ice blue, gold, lilac and green.
- [x] After Save, the page, the logo, the drawing behind it, the faces in a talk and the open office have the new colour. The words in the box stay.
- [x] After a restart the first thing on the screen already has the chosen colour.
- [x] Text is easy to read in all four colours: at least 4.5 to 1.
- [x] The background is made of straight lines. Nothing in it is round, and no line makes the words hard to read.
- [x] The new logo is in the window, in the browser tab, on the program and in the README.
- [x] The narrow bar at the left has New, Office and Settings. Office shows only when the office is on.
- [x] Projects are folders that open and close. A closed one stays closed until Mica starts again.
- [x] Conversation and Documents are tabs in the title bar. The window can be dragged, made larger, made smaller and closed like any other window.
- [x] Settings is a list of parts at the left, and one part at a time is open.
- [x] The line at the bottom says how many agents work, how many ideas need the owner, and what was spent.
- [x] Every screen works with the keyboard, and in a small window.

## Out of scope

A light version, a free choice of any colour, plugins, and buttons that start or stop an engine.
