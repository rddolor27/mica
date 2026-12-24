# Reference projects: what to borrow and the limits

We build our own app. These projects show solutions that already work. Checked against each repository on 22 December 2026; Basalt, Obsidian and LM Studio on 24 December 2026. Check again before you copy, because most of them change daily. How to borrow: the borrow-code skill.

| Project | Licence | Main language | Borrow | Don't borrow |
|---|---|---|---|---|
| [T3 Code](https://github.com/pingdotgg/t3code) | MIT, © 2026 T3 Tools Inc. | TypeScript | Provider adapters, event-based orchestration, approvals, phone access | Name, logos, icons, look |
| [Paperclip](https://github.com/paperclipai/paperclip) | MIT, © 2025 Paperclip AI | TypeScript | Company model: roles, tasks, budgets, approvals | Its cloud and multi-user parts |
| [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) | MIT, © 2026 Pablo De Lucca | TypeScript | Office view: how events become characters | The font, until its licence is checked |
| [OpenCode](https://github.com/anomalyco/opencode) | MIT, © 2025 opencode | Rust, then TypeScript | How one tool supports many providers and local models | Large parts: much of it is Rust now |
| [Basalt](https://github.com/jesdga95/basalt) | MIT, © 2026 Jesús Gulfo | JavaScript for its page | The look: fonts, small labels, hexagons | Name, the logo with seven hexagons, and the round height lines |
| [Obsidian](https://obsidian.md) | Not open source | - | Ideas for the layout: icon bar, folders, tabs, panes | Any code, icon or theme file of the app |
| [LM Studio](https://lmstudio.ai) | The app is not open source | - | Ideas: text box in the middle, settings with switches | Any code or art of the app |

## T3 Code

A control app for coding agents: one server, with desktop, web and phone clients.

- **Server owns everything that runs.** The clients only show state and send commands. Read [architecture](https://github.com/pingdotgg/t3code/blob/main/docs/internals/01_architecture.md).
- **Decide first, act after.** Commands become events, events are saved in one transaction, and only then do side effects run. A slow provider call can't block Stop.
- **Capabilities, not names.** Each provider adapter declares what it supports. The rest of the app reads the capabilities and never asks "is this Claude?". Read [providers](https://github.com/pingdotgg/t3code/blob/main/docs/internals/03_providers.md).
- **Honest permissions.** It never pretends a provider has a permission mode that the provider doesn't enforce.
- **Trademark:** the MIT licence covers the code only. Names, logos and visual identity are protected, and the company says it enforces that. Read the [trademark policy](https://github.com/pingdotgg/t3code/blob/main/TRADEMARK.md).
- **Different from us:** it drives coding agents that are already installed and signed in. We call models directly with API keys, so its adapters show the shape but not the calls.

## Paperclip

A server and web interface that run a company of agents. It is the closest to our company idea.

- **Org chart:** each agent has a role, a title, a manager and a budget.
- **One owner per task:** a task is claimed in one step, so two agents never do the same work.
- **Goals travel with tasks:** an agent sees the goal behind its task, not only the title.
- **Budgets with a hard stop:** spending is tracked per agent, project and company. Its README says that work already in progress can delay the stop.
- **Approval steps** for plans, hires and outside actions.
- **Watch out:** it is large and made for teams. Some bundled skills carry their own `NOTICE.md`, so check the folder you copy from.

## Pixel Agents

An office where each agent is an animated character.

- **Vocabulary worth reading:** its [CONTEXT.md](https://github.com/pixel-agents-hq/pixel-agents/blob/main/CONTEXT.md) names the states a character can have, such as active, waiting for input and done.
- **Events drive the office.** An adapter turns agent activity into events, and the office only draws them.
- **Layout editor** with floors, walls and furniture, saved as JSON.
- **Different from us:** it supports Claude Code only today. Our own event log takes the place of its adapter.
- **Art:** the README says the characters are based on [MetroCity by JIK-A-4](https://jik-a-4.itch.io/metrocity-free-topdown-character-pack), which is listed as CC0 (free for any use). Take that art from the artist's page. We found no separate licence note for the other furniture, pets and the bundled pixel font, so check those before copying them.

## OpenCode

An open-source coding agent with wide provider support, local models included. Read it to compare how it handles provider differences. Its main branch is `dev`.

## Basalt, Obsidian and LM Studio

The owner chose them on 24 December 2026 as the model for the look of Mica. What came from each is in `.claude/docs/requirements/look.md`. Only the Geist fonts are copied, and they are in `THIRD_PARTY_NOTICES.md`. The owner doesn't want the round height lines of Basalt, so the background is our own.
