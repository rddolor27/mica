# The look of Mica: requirements

Status: built on 24 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The owner said on 24 December 2026: "the engine looks so ugly can we just use the look of all existing engines no need to combine just create your own that will make it look flawless".

Mica gets one look of its own for every screen. Apps such as LM Studio, Ollama and T3 Code set the level, but nothing is copied from them.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Copy an existing look, or mix several? | No. Mica gets its own look | Owner |
| 2 | Which screens change? | All of them, not only the engines in Settings | Assumed |
| 3 | What do colours mean? | Buttons and text are black, white and grey. A colour always shows a state: yellow needs you, green works or is ready, red has a problem | Assumed |
| 4 | Light or dark? | Mica follows Windows | Assumed |
| 5 | Does the pixel art office change? | No. The same art also gives each agent a small portrait in the conversation | Assumed |

## Acceptance criteria

- [x] The window has one bar at the top, drawn by Mica, with the name of the open idea. It can be dragged, made larger, made smaller and closed like any other window.
- [x] Every screen uses the same colours, corners, spacing and buttons, in light and in dark.
- [x] The owner can see who said what: the owner's words are on the right, and each agent has a portrait.
- [x] Settings has four parts: engines, cloud models, team and spending limits. One part shows at a time.
- [x] Each engine shows its name, its state and one short text. The steps to start it open with a click, and engines that can't run here are in a closed list.
- [x] What needs the owner is yellow in the office and has a yellow dot in the list.
- [x] Every screen works with the keyboard, and in a small window.

## Out of scope

New art for the office, a choice of themes, and buttons that start or stop an engine.
