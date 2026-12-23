# Web search for the business analyst: requirements

Status: the owner asked for it on 23 December 2026. The answers marked "assumed" need the owner's yes.

## Goal

The analyst can look up a fact that the requirements depend on, such as a rule, a price, a limit, or how an existing product works. The owner sees what was searched, what was found and where.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Does the analyst search the web? | Yes, when it needs a fact, and it gives the source | Owner |
| 2 | Who does the searching? | The provider of the model that the owner chose for the analyst. No extra key and no extra service | Assumed |
| 3 | What leaves this computer? | One short question of at most 200 characters, never the owner's whole text. A question with an email address or a phone number is refused | Assumed |
| 4 | How many searches? | At most three for each task. The number is in `roles/team.json` | Assumed |
| 5 | Does each search need the owner's yes? | No. It only reads. Each search is shown in the conversation, and the spending limits count it | Assumed |
| 6 | What if the chosen model can't search? | The analyst works without it, as before | Assumed |

## Which models can search

Checked on 23 December 2026.

| Provider | Search | Why |
|---|---|---|
| Claude | Yes | $10 for 1,000 searches, plus the text it reads. The number of searches can be limited ([docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)) |
| OpenAI | Yes | $10 for 1,000 searches, plus the text it reads. The number of searches can be limited ([docs](https://developers.openai.com/api/docs/guides/tools-web-search)) |
| Gemini | Not built | One request can run any number of paid searches, so the app can't promise the spending limit. Google's terms also allow keeping results only in some cases ([docs](https://aistudio.google.com/docs/google-search), [terms](https://aistudio.google.com/docs/terms)) |
| DeepSeek, local models | Not built | They need a separate search service with its own key |

## Acceptance criteria

Checked on 23 December 2026 with the fake model and with pretend answers from Claude and OpenAI. No real search was made, because there is no key yet.

- [x] With a model that can search, the office shows the analyst searching, and the conversation shows the question, the answer and links to the sources.
- [x] A requirement that comes from the web says "Found online" and links to a source that a search really returned. An invented address is refused.
- [x] QA gets the search results, so it can compare the page with them.
- [x] A search that finds nothing and a search that fails read differently, and the analyst goes on in both cases.
- [x] The fourth search in one task is refused.
- [x] Stop works during a search. The cost of a stopped search counts at its maximum.
- [x] A question with an email address or a phone number is not sent.
- [x] With a model that can't search, everything works as before.
- [ ] A real question to a real provider gives a useful answer with sources that open.

## A limit to know

Claude doesn't say how much text one search can add to a request. The app reserves the price of 100,000 tokens for it, which is our own guess. For Haiku it reserves 120,000 at the higher price, because Haiku costs five times more above 100,000. The real cost is recorded after the search. OpenAI states a limit of 128,000 tokens, and the app reserves that.

## Out of scope

Opening a web page that the owner names, searching by QA or the orchestrator, and a setting to turn search off.
