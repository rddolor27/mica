# Product: decisions and open questions

This file records what the owner decided. Only the owner changes it. An open question is not a decision: ask before building something that depends on it.

## The idea

Mica is a harness that can run every engine, or the one the owner chooses. The office is a map for watching the agents. It is off until the owner turns it on.

The agents are a company that the owner oversees. The owner gives a goal. A main orchestrator breaks it into tasks and hands them to roles such as business analyst and QA. The office shows each agent working, so the owner can see what is happening at a glance.

## Decided (22 to 26 December 2026)

| # | Decision | What it means for the build |
|---|---|---|
| 1 | We build our own app. We borrow ideas and MIT-licensed parts from T3 Code, Paperclip and Pixel Agents | No fork. Every borrowed part follows the borrow-code skill. See `.claude/docs/REFERENCES.md` |
| 2 | The owner is the overseer. A main orchestrator delegates to business roles | Claude, an OpenAI model or any other can lead. The owner sets it easily, on the main screen. See `.claude/docs/requirements/choose-lead.md` |
| 3 | An office view shows agents working | It is a view of real events, never a decoration that can disagree with them |
| 4 | Business work comes first: research, requirements, reports, planning | Roles, tools and prompts for documents and research come before coding tools |
| 5 | Cloud models lead; local models do simple jobs | Summaries, drafts, sorting and extraction can run locally. Orchestration doesn't |
| 6 | One user, with API keys or with the owner's own plan | Changed by the owner on 24 December 2026; before, it was API keys only. Claude, OpenAI, Gemini, DeepSeek and others by API key. Claude Code, Codex and other harnesses with the plan that the owner is signed in to there, where their makers allow it. Mica never touches those logins. No accounts or teams in Mica. See `.claude/docs/requirements/harnesses.md` |
| 7 | The office is a map in 2D pixel art: buildings with floors, big, on the right side of the screen. It is off at first | Changed by the owner on 24 December 2026; before, the building was always there. The owner turns it on in Settings, and can close and open it. Each project is a building. Each session (an idea) is a floor with its own team, and the orchestrator is on every floor. The office is big, scrolls and zooms, so the owner can see what the agents do. Agents without work stand up and walk around. It must not look generic. Pixel Agents is the closest reference. Record the licence of every piece of art. See `.claude/docs/requirements/office-building.md` |
| 8 | The owner approves the plan and the result | The orchestrator shows its plan and waits. After approval the agents work alone. The owner reviews the final result. Sending, buying and deleting always ask |
| 9 | A program with its own window, without a browser | Changed by the owner on 23 December 2026; before, it was a web app in the browser. The window is based on Rust, not on Electron. The owner can watch the office in a panel or in a browser. It runs on this computer. Phone access is not planned. See `.claude/docs/requirements/desktop-app.md` |
| 10 | Version 1 works when it finishes one job: idea to requirements | See the next section |
| 11 | The owner talks to the business analyst first. Its job is to understand the owner and turn that into requirements | The owner types or speaks freely. Planning starts only from approved requirements |
| 12 | TypeScript for the app, Rust for its window | See `.claude/docs/adr/0001-typescript.md` and `.claude/docs/adr/0003-tauri-window.md` |
| 13 | English only, for typing, speaking and documents | An English-only speech model is enough |
| 14 | The number of agents that work at the same time depends on the work | Tasks that don't need each other run side by side. See `.claude/docs/requirements/carry-out-plan.md` |
| 15 | The app is called Mica | A mineral made of thin layers, like the floors of the office. The name is on the page, in the README and in `package.json` |
| 16 | Mica looks like a mixture of Obsidian and Basalt: black, with one main colour. That is ice blue, and the owner can change it to gold, lilac or green | Ideas from both. The logo is an M made of thin sheets, and the background is our own: stacks of thin sheets with straight lines, nothing round. See `.claude/docs/requirements/look.md` |
| 17 | The owner can create agents, each with its own role | In every project ("global") or only in one ("local"), with a short form in Settings. See `.claude/docs/requirements/own-agents.md` |
| 18 | Mica can download the engines when the owner asks for it | Each download needs the owner's yes. See `.claude/docs/requirements/install-engines.md` |
| 19 | Mica has its own engine, on top of llama.cpp | It picks the model, starts by itself and stops without work. The other engines stay. See `.claude/docs/requirements/mica-engine.md` |
| 20 | Mica's own harness can do what normal harnesses do | One agent works in a folder that the owner chooses, next to the team. What it may do alone and what it asks first are assumed until the owner confirms them. See `.claude/docs/requirements/folder-work.md` |
| 21 | Mica is open source. The owner doesn't want to earn money with it | The README lists everything that Mica uses, with makers and licences. The app doesn't show that list. A new part goes on it in the same change |
| 22 | NOCA, the open computer agent from NVIDIA, is part of Mica by default | Who installs Mica gets NOCA too. How it works in Mica is proposed, not decided. See `.claude/docs/requirements/noca.md` |
| 23 | Mica tracks the tokens that the agents use, and can summarize them | The office map also gets a view like a warehouse, where the tokens are a data center. See `.claude/docs/requirements/token-usage.md` |
| 24 | Mica has a section for only a prompt, called Chat. AI usage is a page of its own | Decision 28 changed the other sections. How Chat works in detail is assumed until the owner confirms it. See `.claude/docs/requirements/chat-section.md` |
| 25 | Mica has the MIT licence | Everyone may use, change and share it. Parts from other projects keep their own licence |
| 26 | Files can be attached, Chat feels like other apps for talking to a model, and a chat can become an idea | The details are assumed until the owner confirms them. See `.claude/docs/requirements/attach-files.md`, `.claude/docs/requirements/chat-to-idea.md` and `.claude/docs/requirements/chat-section.md` |
| 27 | Models can be listed, started, stopped and used from a terminal | Mica must be open. The details are assumed until the owner confirms them. See `.claude/docs/requirements/terminal-commands.md` |
| 28 | Mica looks like a normal app for talking to a model when it opens. For more help there are two ways: a session with one agent, like Claude Code, and a team with a main agent that orchestrates | Changed by the owner on 26 December 2026; before, Mica opened with the team, in a section called Harness. The names Session and Team and the details are assumed until the owner confirms them. See `.claude/docs/requirements/ways-to-work.md` |
| 29 | Mica should be able to do all things, and it should be easy to have skills | Asked by the owner on 26 December 2026. Skills came first, in the open format of agentskills.io. The details are assumed until the owner confirms them. See `.claude/docs/requirements/skills.md`. What else "all things" needs is still open |
| 30 | Mica connects to other apps with MCP, the open standard, in the way Claude Code does it | Asked by the owner on 26 December 2026. The details are assumed until the owner confirms them. See `.claude/docs/requirements/connect-apps.md` |

## The first job: idea to requirements

1. The owner types or speaks an idea in their own words.
2. The business analyst says what it understood and asks about what is unclear.
3. The analyst writes the requirements on one short page.
4. QA compares the page with what the owner said. A fail goes back to the analyst with reasons.
5. The owner approves the page or says what is wrong.

It needs three roles: orchestrator, business analyst and QA. The orchestrator passes the work between them. Other roles come later. Details: `.claude/docs/requirements/business-analyst.md`.

## The computer it runs on

| Part | Value |
|---|---|
| Graphics card | NVIDIA RTX 5060 Ti, 8 GB. The desktop was using about 6 GB of it when checked |
| Memory | 48 GB |
| Processor | AMD Ryzen 5 3600, 6 cores |
| System | Windows 10 |
| Installed | Node.js, pnpm, Docker, Git, GitHub CLI, Rust, Python, Ollama with Granite 4.2 3B |

## Open questions

| # | Question | Why it matters |
|---|---|---|
| 1 | What are the spending limits per day and per goal? | The app uses $2 for one goal and $5 for one day until the owner chooses. Both can be changed in Settings |
| 2 | Which provider gets the first API key? The owner has none yet | Claude, OpenAI, Gemini and DeepSeek are built, but none was used with a real key. The first key decides which one we check first |
