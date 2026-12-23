# Mica has its own window: requirements

Status: the owner asked for it on 23 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

Mica is a program with its own window. It needs no browser. The office is a separate view for watching the workers, in a panel of Mica or in a browser.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | How does Mica open? | In its own window, without a browser | Owner |
| 2 | Where can the owner watch the workers? | In a panel of Mica, or in a browser | Owner |
| 3 | Is the panel open at the start? | Yes. The owner can hide it, and Mica remembers that | Assumed |
| 4 | What can the owner do in the office page in a browser? | Only watch: look at one floor, at all buildings, and at the facts of one agent. Answers, approvals and new ideas stay in Mica | Assumed |
| 5 | What happens when the owner closes the window? | Mica stops, and the office page in the browser stops too. Saved work can go on after the next start | Assumed |
| 6 | What if agents are still working then? | Mica asks first | Assumed |
| 7 | What if Mica is opened twice? | The window that is already open comes to the front | Assumed |
| 8 | Can another computer open the office page? | No. Only this computer | Decided earlier: one user, on this computer |

## Acceptance criteria

- [ ] `npm start` opens Mica in its own window, with its name and logo, and no browser opens.
- [ ] The office is a panel. The owner can hide it and show it, and Mica remembers the choice after a restart.
- [ ] Without the panel, the conversation uses the free space and stays easy to read.
- [ ] When the panel is hidden, Mica still shows which idea needs the owner.
- [ ] One button opens the office page in the owner's normal browser.
- [ ] The office page shows the same floors and states as the panel, live, and has no button that changes anything.
- [ ] A link to another website opens in the normal browser, never inside Mica.
- [ ] Closing the window while agents work asks first. After a yes, the work is saved and can go on after the next start.
- [ ] A second start brings the open window to the front.
- [ ] Voice input works in the window, or Mica says in plain words why it doesn't.

## Out of scope

An installer or an `.exe`, starting with Windows, an icon near the clock, updates by itself, the office on a phone, and buttons that start or stop an engine.
