---
name: add-mcp-server
description: "Connect tools from an MCP (Model Context Protocol) server to our agents, or build the MCP client part of the app. Covers trust, versions, permissions, keys, tool lists and failures. For a tool written by us, use add-tool."
---

# Add an MCP server

MCP is a standard way for a program to offer tools to an AI app. A local server is a program that runs with the owner's full rights on this computer. Decide whether to trust it before it starts.

## Steps

1. **Check that it's worth it.** For one or two functions, our own tool is simpler and safer. If the service offers a remote server, that avoids running unknown code here.
2. **Check who made it:** the publisher, the source, the licence, recent activity, and exactly what it installs. Then ask the owner, because it's a new dependency.
3. **Fix the version.** A start command that always fetches the newest version runs code nobody has checked.
4. **Use the official MCP SDK** for the client. The protocol changes: version 2026-07-28 removed the opening handshake and sessions that older servers use. The SDK handles these differences. Read https://modelcontextprotocol.io before you write protocol code.
5. **Give it only what it needs:** its own key with the smallest rights, a short list of environment variables, and one folder. Run an unknown server in a container.
6. **Read its tool list yourself** before an agent sees it. Descriptions go straight to the model, so a bad one is an attack.
7. **Save the approved tool definitions.** If a name, description or input form changes later, stop using that tool until the owner approves it again.
8. **Give every tool one of our permission classes** (permissions-and-sandbox skill). The server's own hints, such as "read only", are claims and not proof. Unknown means "ask".
9. **Name tools with the server in front,** such as `crm__find_contact`, so two servers can't clash. Keep the order fixed.
10. **Choose tools per role.** Don't give every tool to every agent. If the definitions take more than a few percent of the context, let the agent search for tools and load them when needed.
11. **Treat results like any outside text:** marked with the source, limited in size, checked. The result's error flag becomes our tool error.

## Pitfalls

- **One bad server reaches the others.** All tools share the model's context, so a trick in one description can misuse another server's tools. Keep the list short.
- **Passing on the whole environment.** The server then sees every API key.
- **A server that hangs or dies.** Set timeouts for start and for each call. The run continues without it, and the agent is told that the tool is gone.
- **Left-over programs.** Stop the server's whole process tree when the app closes. On Windows, stopping the starter script alone leaves the real program running.
- **Changing tools in the middle of a run.** It breaks the prompt cache. Add or remove servers between runs.

## Done when

- [ ] An agent uses one of the tools in a real task, with the right permission class.
- [ ] The server sees only the variables on its list.
- [ ] A changed description blocks the tool until it's approved.
- [ ] Killing the server during a call gives a clear tool error, and the run goes on.
- [ ] After the app closes, nothing is left running.
