# Agent harness

A small company of AI agents that you oversee. You say what you want in your own words. The business analyst turns it into requirements, QA checks them, and you approve them.

This first version uses a fake model. It is free and needs no API key, but it only repeats your sentences.

## Start

You need Node.js 24 or newer. There is nothing to install.

```
npm start
```

Then open http://localhost:4700. Press Ctrl+C in the terminal to stop the app. Work in progress is saved, and you can continue it after the next start.

## Settings

Set these as environment variables before you start the app.

| Name | What it does | Without it |
|---|---|---|
| `PORT` | The port of the app | `4700` |
| `HARNESS_DATA_DIR` | The folder for saved work | `data` |
| `FAKE_MODEL_SCENARIO` | Makes the fake model fail on purpose. The names are in `src/server/providers/fake.ts` | `normal` |

The agents' instructions are in `roles/`. Restart the app after you change them.

## Where things are

| Folder | Content |
|---|---|
| `roles/` | Who is on the team, their limits and their instructions |
| `src/server/` | The event log, the agent loop, the tools, the workflow and the model providers |
| `src/shared/` | The events, and the view that the server and the screen both build from them |
| `src/web/` | The screen |
| `data/` | Your saved work. It stays on this computer and out of git |
