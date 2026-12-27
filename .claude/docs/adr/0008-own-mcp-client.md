# ADR 0008: Mica has its own small MCP client

| | |
|---|---|
| **Status** | Proposed (2026-12-26) |
| **Decided by** | the owner, when accepted. The owner already decided: Mica connects to apps with MCP |

## Context

MCP is an open standard that lets an AI program use other programs. The newest version, 2026-07-28, removed the opening handshake and the sessions that older servers use. Many servers still speak the older versions. Mica has no npm packages so far (ADR 0002). Facts were read at modelcontextprotocol.io on 26 December 2026.

## Options

1. **Our own client.** Mica needs only a small part: say hello, list the tools, call a tool, stop. That is a few hundred lines, and we can see and limit everything it does. We must follow changes of the standard ourselves.
2. **The official package `@modelcontextprotocol/sdk`.** It covers the whole standard and follows its changes. It would be Mica's first package and brings others with it. They would run in the same program that holds the keys.
3. **Let Claude Code or Codex do it.** They already have MCP. But then apps work only with those models, and outside Mica's permission questions and event log.

## Decision

Option 1 is proposed.

- **Mica speaks both ways,** the older handshake and the newest version, over a program on this computer (stdio) and over the web (Streamable HTTP). The old web way with two addresses (HTTP+SSE) is left out.
- **Mica tries the older hello first.** The standard advises the other order. But a new server must answer an unknown hello with an error, while some old servers stay silent, and a program that starts slowly looks the same as one that stays silent.
- **Agents get two tools for all apps:** one that opens the description of an app's tool, and one that uses it. So the list of tools stays the same during the work, every model can use it, and the forms of other programs don't have to fit the rules of each provider. Claude Code does something similar with its tool search.
- **Every call goes through the same question to the owner** as in ADR 0005. The allowed description of each tool is saved. When it changes, the tool closes.

- **Mica does the sign-in to apps itself,** with OAuth and PKCE, as the standard asks. The owner's own browser opens, and the answer comes back to `http://localhost:<port>/callback` on this computer. Mica stops when the app names a sign-in for another address, or a sign-in without PKCE.
- **The sign-ins are saved in one file that Windows encrypts** for the owner's account (DPAPI, through PowerShell, so without a package). Mica removes them from events, logs and everything that the page gets.

## Risks

- **A connected program can do everything that the owner can do on this computer.** MCP has no walls. The owner sees the exact command before the first start.
- **The text of a tool goes straight to the model.** A bad description can try to trick it. The owner sees each description in Settings, and Mica marks results as information, not as orders.
- **An agent that reads private data, reads outside text and can send things could be tricked into leaking them.** So a tool asks first unless the owner turned that off for exactly this tool.

- **A program that runs under the owner's Windows account can open the locked file.** Windows gives no better wall without a password for each start.

## Consequences

- **Easier:** no package to keep safe, and the same rules for all models.
- **Harder:** a new version of the standard needs work from us. A model writes the input of an app's tool as text, which is a little harder for small models.
- **To undo it:** the client is one folder, `src/server/apps/mcp/`. The package can take its place behind the same functions.
