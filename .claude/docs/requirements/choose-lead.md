# Choose the lead: requirements

Status: the owner asked for this on 24 December 2026 ("you should be easily able to set which agent is the lead or the orchestrator", for a Claude model, an OpenAI model or any other, and "you can use it normally"). The answers marked "assumed" need the owner's yes.

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Which models can lead? | Every model that is ready: Claude, OpenAI, a local one or any other | Owner |
| 2 | Where does the owner choose it? | On the main screen, above the team. It is still in Settings too | Assumed |
| 3 | When does a new lead start? | With the next task of the orchestrator. A task that has started keeps its model | Assumed, the same as in Settings |
| 4 | What about the other agents? | They keep their models. The owner changes them in Settings | Assumed |

Acceptance criteria:

- [x] The main screen shows who leads, and two clicks change it. There is no Save button.
- [x] The list has only models that are ready. It is in groups, such as Claude Code, Codex and Ollama.
- [x] Nothing else in the settings changes.
- [x] An idea goes from the first words to the finished document with Codex as the lead and Claude for the others.
- [x] The lead can change in the middle of an idea.
- [x] When it can't be saved, the old lead stays and the screen says why.

Out of scope: choosing the model of the other agents on the main screen; a different lead for each project.
