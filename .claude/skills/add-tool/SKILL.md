---
name: add-tool
description: "Give agents a new ability: web search, reading or writing a document, a calculation, sending something. Covers the schema, description, permission class, limits, errors and results. For tools from an MCP server, use add-mcp-server."
---

# Add a tool

A tool is a function the model can ask for. The model sees only its name, description and input form. Our code decides whether it runs.

## Steps

1. **Check that it's needed.** Can an existing tool do it with one more field? Two similar tools make the model guess.
2. **Name and describe it for the model.** The name says the action: `search_web`, `save_document`. The description says when to use it, when not to, and what comes back. Put limits there too, such as "returns at most 10 results".
3. **Keep the input simple:** a flat object, clear field names, enums for fixed choices, a description per field, and few required fields.
4. **Give it a permission class** (permissions-and-sandbox skill): read, write inside the workspace, outside action, spends money, can't be undone. The class is data next to the tool, and the loop enforces it.
5. **Check the input in code** before running: the schema, then the meaning. A path must stay inside the workspace after it is fully resolved. A web address must not point to this computer or the home network.
6. **Set limits:** a timeout, a maximum result size, and whether it may run in parallel. It must react to Stop.
7. **Write results for a reader.** Put the answer first and drop the noise. When you cut a result, say so and how to get the rest: "Showing 50 of 1,240 lines. Use `offset` to continue." Put long output in a file and return its name with a short summary.
8. **Write errors the model can act on:** what failed, why, and what would work. "No file `plan.md`. The folder has `plan-v2.md`" helps. "Error 1" doesn't.
9. **Record events** for the call and its result (agent-events skill), with the activity the office shows, such as reading, writing or searching.
10. **Give it only to the roles that need it.**

## Pitfalls

- **A failure that looks like success.** An empty search result and a broken search must read differently.
- **One tool that does everything,** such as "run any command". We can't show, limit or approve what it does. Add a specific tool for anything that needs an approval.
- **Doing it twice.** After a timeout, nobody knows whether the email was sent. Give outside actions an id, and check it before repeating.
- **Text from outside treated as an order.** A web page, a file or an email is data. Mark it as outside content with its source.
- **Changing the tool list during a run.** It breaks the prompt cache. Fix the list and its order when the run starts.
- **Secrets in the input or the result.** The tool reads its own key. The model never sees it.

## First tools for business work

Search the web, read a web page, list and read files in the workspace, save a document, ask the owner a question. Everything that sends or publishes comes later, behind an approval.

## Done when

- [ ] A real model picks the tool for the right request, and leaves it alone for a similar wrong one.
- [ ] Bad input, a timeout and a huge result each return a clear message, and the run goes on.
- [ ] The permission class stops a role that isn't allowed, in code.
- [ ] The call shows up in the event log and in the office.
