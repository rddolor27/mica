# Agent harness

A small company of AI agents that you oversee. You say what you want in your own words. The business analyst turns it into requirements, QA checks them, and you approve them. An office shows what each agent is doing.

The app starts with a fake model. It is free and needs no API key, but it only repeats your sentences. Choose a real model in Settings when you are ready.

## Start

You need Node.js 24 or newer. There is nothing to install.

```
npm start
```

Then open http://localhost:4700. Press Ctrl+C in the terminal to stop the app. Work in progress is saved, and you can continue it after the next start.

## Use a real model in the cloud

1. Get an API key from one provider.
2. Make a file named `.env` in this folder. Write one line for each key you have, with your key after the `=`:

   ```
   ANTHROPIC_API_KEY=
   OPENAI_API_KEY=
   GEMINI_API_KEY=
   DEEPSEEK_API_KEY=
   ```

3. Start the app again and open **Settings**. The provider now says "Key set".
4. Press **Check connection**. It sends one very short request, which can cost a tiny amount.
5. Choose the model for the business analyst and for QA, then save.

Never share the `.env` file or paste a key into a chat. Git ignores the file, and the app never shows a key on the screen or saves it with your work.

## Use a model on this computer

Install [Ollama](https://ollama.com/download), download one of the models listed in Settings, and choose it there. It is free, and your text stays on this computer.

## Speak instead of typing

Speaking works in an up-to-date Chrome. Press **Speak**. The first time, Chrome downloads an English speech pack, and then asks to use the microphone. Your words appear in the text box, and nothing is sent until you press Send. Your voice stays on this computer.

## Spending limits

The app stops before it can spend more than $2 on one idea or $5 in one day. You can change both limits in Settings. Prices are in `models/`, with the source and the date they were checked.

## Other settings

Set these in `.env`, or as environment variables, before you start the app.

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
| `models/` | The models you can choose, with their prices and limits |
| `src/server/` | The event log, the agent loop, the tools, the workflow and the model providers |
| `src/shared/` | The events, and the view that the server and the screen both build from them |
| `src/web/` | The screen: the office, the conversation, the settings and the microphone |
| `data/` | Your saved work and settings. It stays on this computer and out of git |
