# The look of Mica: requirements

Status: the second look, built on 24 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The owner said on 24 December 2026 that the first look was "SO GENERIC". Mica should look "LIKE OBSIDION OR BASALT OR A MIXTURE", with the look of all of them together, and use their open source code where it helps.

The same day the owner asked for another logo, and for "a single color maybe green" on a black background.

Then the owner liked the look, but not the round lines behind it, because they are Basalt's. Mica needs "our own": something similar, with shapes or lines.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which look? | A mixture of Obsidian and Basalt, with ideas from LM Studio | Owner |
| 2 | Which colours? | One green on black | Owner |
| 3 | Which logo? | A new one. The owner said "choose it": a green M cut from a block of mica, with one thin sheet that lifts off | Owner asked, Claude chose |
| 4 | Is the office always there? | No. It is a map, off at first. The owner turns it on in Settings, and can close and open it. See `office-building.md` | Owner |
| 5 | May a second colour show? | Only red, and only when something went wrong. The characters keep natural hair and skin | Assumed |
| 6 | Light or dark? | Dark only. A black background was asked for, so the light version is gone | Assumed |
| 7 | What is behind the start screen and on the map? | Our own drawing, with shapes or lines, and nothing round | Owner |
| 8 | Which drawing? | Stacks of thin mica sheets with straight edges, like the logo | Claude chose |
| 9 | What does the green mean? | Solid green is the owner's turn, or the main button. Green lines and a green mark that blinks are agents at work | Assumed |

## What comes from where

| From | What | How |
|---|---|---|
| Basalt | The Geist fonts | Two font files (SIL OFL 1.1) |
| Basalt | Small labels in a typewriter font, hexagons as marks, the line at the bottom, the speaker's name beside the text | Idea |
| Obsidian | The narrow bar with icons at the left, projects as folders, tabs in the title bar, the path above the text, two panes side by side | Idea. Obsidian is not open source |
| LM Studio | The big text box in the middle of the start screen, settings with a list at the side and switches | Idea. LM Studio is not open source |

Names, logos and icons of these projects are not used. The licence of the fonts is in `THIRD_PARTY_NOTICES.md`.

## Acceptance criteria

- [x] Every screen is black with one green. Red shows only when something had a problem.
- [x] The background is made of straight lines. Nothing in it is round, and no line makes the words hard to read.
- [x] The new logo is in the window, in the browser tab, on the program and in the README.
- [x] The narrow bar at the left has New, Office and Settings. Office shows only when the office is on.
- [x] Projects are folders that open and close. A closed one stays closed until Mica starts again.
- [x] Conversation and Documents are tabs in the title bar. The window can be dragged, made larger, made smaller and closed like any other window.
- [x] Settings has five parts: engines, cloud models, team, spending limits and office.
- [x] The line at the bottom says how many agents work, how many ideas need the owner, and what was spent.
- [x] Every screen works with the keyboard, and in a small window.

## Out of scope

A light version, a choice of themes, plugins, and buttons that start or stop an engine.
