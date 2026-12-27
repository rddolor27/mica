# Connect apps (MCP): requirements

Status: the owner asked for it on 26 December 2026: "it should be kinda like how claude code works now also implement MCP for it". The answers marked "assumed" need the owner's yes.

## Goal

The owner connects another app once, such as email, a calendar or a database. After that, agents can use it, and the owner stays in control.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | How does Mica talk to other apps? | With MCP, the open standard that Claude Code uses. A setup made for Claude Code works here too | Owner |
| 2 | How does the owner add one? | In Settings, under Apps: one box takes the address, the setup or the `claude mcp add` line from the website of the app. Or take the `.mcp.json` of a folder. The owner sees what Mica read, and can change the name before connecting. Or in a terminal: `mica mcp add`, with the same words as `claude mcp add` | Assumed, from "like Claude Code" |
| 3 | Which kinds of apps? | A program on this computer, and an address on the web. The old web way (SSE) is left out | Assumed |
| 4 | Where can agents use them? | In Chat and in a Session: every app that is on. In the team: the writer and the owner's own agents, and only tools that the owner set to "Don't ask" | Assumed |
| 5 | Does an agent ask first? | Yes, for each tool, with the exact input. The owner can say yes once, or for this tool in the whole chat or session. In Settings, each tool has: Ask, Don't ask, Off | Assumed, from `folder-work.md` |
| 6 | What about a tool that says it deletes or overwrites? | It asks every time. "Don't ask" is not offered | Assumed |
| 7 | Do apps from a folder start by themselves? | No. The owner sees what would start and presses Connect. Such an app only works in sessions in that folder | Assumed, Claude Code asks too |
| 8 | What if an app changes a tool later? | Mica closes that tool until the owner has looked at it in Settings | Assumed, from the skill `add-mcp-server` |
| 9 | Where do keys go? | In `.env`, by name, such as `${GITHUB_TOKEN}`. Mica never keeps a real key from a pasted setup. It writes a name in its place, and says which line to put in `.env`. An app never gets the keys of the model providers | Decided earlier, see the rule `secrets` |
| 10 | How does an app with a sign-in work? | The owner presses Sign in, and their own browser opens. Mica keeps the sign-in encrypted on this computer, and "Sign out" deletes it. In a terminal: `mica mcp login` and `mica mcp logout`, as in Claude Code. When the app wants a client ID, the owner sees which rights Mica asks for and can take some out | Assumed |
| 11 | When do the programs run? | They start when an agent needs them, and stop after 10 minutes without work or when Mica closes | Assumed, like the engines |

## Acceptance criteria

- [x] A pasted Claude Code setup connects, and Settings lists the tools of the app.
- [x] An agent in a session uses a tool of an app. The owner sees the exact input first.
- [x] The same works in Chat.
- [x] "Allow this tool here" stops the questions for that tool in this chat only.
- [x] A no goes back to the agent with the reason, and the app gets nothing.
- [x] A tool that is Off, or an app that is off, doesn't exist for agents.
- [x] In the team, a writer uses a tool that is set to "Don't ask". The orchestrator knows about it when it makes the plan.
- [x] A changed tool is closed until the owner allows it again.
- [x] The program of an app sees only a short list of variables and the keys that it needs.
- [x] Killing the program during a call gives a clear message, and the work goes on.
- [x] Nothing is left running after Mica closes.
- [x] A folder with a `.mcp.json` shows a hint in Session, and nothing starts by itself.
- [x] `mica mcp add`, `list`, `get` and `remove` work in a terminal.
- [x] An app with a sign-in works, also after the sign-in runs out and is renewed.
- [x] After a restart the owner is still signed in. The sign-in is in no event, no answer to the page and no readable file.
- [x] An app that shows its tools before the sign-in, as Google's apps do, still offers it.
- [ ] A real sign-in to a real app. Only the owner can do this.
- [x] Without apps, everything works as before.

## Out of scope

Pictures and files that a tool returns, the MCP parts "resources", "prompts", "sampling" and "elicitation", the old web way (SSE), a shop with ready apps, apps for only one agent, and turning Mica itself into an MCP server.
