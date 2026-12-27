# Chat first, then a session or the team: requirements

Status: the owner asked for it on 26 December 2026. Mica should look like a normal app for talking to a model by default. When the owner wants more help, there are two ways: one works by session, like Claude Code, and the other can orchestrate and has a main agent. The answers marked "assumed" need the owner's yes.

## Goal

The owner opens Mica and can type at once, as in any chat app. Work by agents is one click away, in two clear places.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | What opens first? | Chat, every time Mica opens | Owner |
| 2 | Which ways are there for more help? | Two: a session with one agent, like Claude Code, and the team with a main agent that orchestrates | Owner |
| 3 | What are they called? | Session and Team. They take the place of Harness, in the bar at the left: Chat, Session, Team, Usage | Assumed |
| 4 | What can a session do? | What "one agent" could do before: work in a folder, or on the web | Assumed |
| 5 | Which model does a session use? | Its own. The owner chooses it next to Send, and can change it between two messages. The first time it is the model of the lead, later the one of the newest session | Assumed |
| 6 | What happens with older work of one agent? | It is in Session. It keeps using the model of the lead until the owner chooses another one | Assumed |
| 7 | What does a chat look like? | The words of the owner are in a box at the right, the answer is over the full width. A session stays a list of steps | Assumed |
| 8 | How does the owner find the two ways? | In the bar at the left, and as two links under the box of a new chat | Assumed |
| 9 | What does Enter do in a session? | It sends, as in a chat. In Team it makes a new line, because an idea is often longer | Assumed |
| 10 | Where is the office? | In Session and in Team, when it is turned on. Not in Chat | Assumed |

## Acceptance criteria

- [x] Mica opens in Chat, with an empty new chat and the box ready for typing.
- [x] A new chat shows two links, to Session and to Team, and each one opens the right start page.
- [x] The bar at the left has Chat, Session, Team and Usage, and marks the open one. Each remembers what was open.
- [x] Session lists only the work of one agent, by folder. Team lists only the ideas for the team, by project. Chat lists only chats.
- [x] A session starts in a folder or on the web, with the model that was chosen for it. The lead stays as it was.
- [x] The model of a session can change between two messages, and the next answer comes from the new one.
- [x] In a session, the agent is called "Agent" or has the name of its model, and not "Orchestrator".
- [x] Enter sends in a session, and Shift + Enter makes a new line.
- [x] The answer of a session shows lists, tables and code as in a chat, and can be copied.
- [x] Work from before this change opens in the right place and goes on.
- [x] "Make this an idea" opens Team with the chat in it.
- [x] The usage page shows chats, sessions and the agents of the team apart.

Checked on 26 December 2026 with the fake model, with a stand-in for Ollama, and with one real question to Claude Haiku in a folder. Not checked: a real session on the web, and a session with a real model on this computer.

## Out of scope

Files in a session, renaming or deleting a session, live words in a session, writing the next message while the agent works, turning a chat into a session, and several agents in one session.
